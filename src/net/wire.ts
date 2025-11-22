import { ALLOWED_MIMES } from "../assets/format";
import { LIMITS, ROOM } from "../constants/world";
import { parseLook, type Look } from "../world/appearance";
import type { AssetRef, Vec3, WireObject } from "../world/types";

export type ReliableMsg =
  | { t: "hello"; look: Look }
  | { t: "objs"; objs: WireObject[] }
  | { t: "add"; obj: WireObject }
  | { t: "move"; id: string; position: Vec3; yaw: number; scale: number }
  | { t: "del"; id: string };

export type BulkMsg =
  | { t: "get"; h: string }
  | { t: "meta"; h: string; size: number; mime: string }
  | { t: "none"; h: string };

const HASH = /^[0-9a-f]{64}$/;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_JSON_LENGTH = 64 * 1024;
const MAX_OBJECTS_PER_BATCH = LIMITS.maxObjectsPerPeer;
const MAX_DIMENSION = 12;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function num(v: unknown, min: number, max: number): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null;
}

function vec3(v: unknown, min: Vec3, max: Vec3): Vec3 | null {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const x = num(v[0], min[0], max[0]);
  const y = num(v[1], min[1], max[1]);
  const z = num(v[2], min[2], max[2]);
  return x === null || y === null || z === null ? null : [x, y, z];
}

const POSITION_MIN: Vec3 = [-ROOM.halfWidth - 1, -1, -ROOM.halfDepth - 1];
const POSITION_MAX: Vec3 = [ROOM.halfWidth + 1, ROOM.height + 2, ROOM.halfDepth + 1];

export function parseAssetRef(v: unknown): AssetRef | null {
  if (!isRecord(v)) return null;
  const { hash, kind, mime, size, name } = v;
  if (typeof hash !== "string" || !HASH.test(hash)) return null;
  if (typeof mime !== "string" || ALLOWED_MIMES[mime] !== kind) return null;
  const s = num(size, 1, LIMITS.maxAssetBytes);
  if (s === null || typeof name !== "string") return null;
  const cleanName = Array.from(name).filter((c) => c.charCodeAt(0) > 31 && c.charCodeAt(0) !== 127).join("").slice(0, 80);
  return { hash, kind: kind as AssetRef["kind"], mime, size: s, name: cleanName || "Untitled" };
}

function parseMotion(v: Record<string, unknown>) {
  const position = vec3(v.position, POSITION_MIN, POSITION_MAX);
  const yaw = num(v.yaw, -1e4, 1e4);
  const scale = num(v.scale, LIMITS.minObjectScale, LIMITS.maxObjectScale);
  return position && yaw !== null && scale !== null ? { position, yaw, scale } : null;
}

export function parseWireObject(v: unknown): WireObject | null {
  if (!isRecord(v)) return null;
  if (typeof v.id !== "string" || !ID.test(v.id)) return null;
  const asset = parseAssetRef(v.asset);
  const motion = parseMotion(v);
  const dims = vec3(v.dims, [0.01, 0.01, 0.01], [MAX_DIMENSION, MAX_DIMENSION, MAX_DIMENSION]);
  if (!asset || !motion || !dims) return null;

  if (dims.some((d) => d * motion.scale > MAX_DIMENSION)) return null;
  return { id: v.id, asset, dims, ...motion };
}

export function parseReliable(raw: unknown): ReliableMsg | null {
  if (typeof raw !== "string" || raw.length > MAX_JSON_LENGTH) return null;
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(msg)) return null;

  switch (msg.t) {
    case "hello": {
      const look = parseLook(msg.look);
      return look ? { t: "hello", look } : null;
    }
    case "objs": {
      if (!Array.isArray(msg.objs) || msg.objs.length > MAX_OBJECTS_PER_BATCH) return null;
      const objs: WireObject[] = [];
      for (const candidate of msg.objs) {
        const obj = parseWireObject(candidate);
        if (obj) objs.push(obj);
      }
      return { t: "objs", objs };
    }
    case "add": {
      const obj = parseWireObject(msg.obj);
      return obj ? { t: "add", obj } : null;
    }
    case "move": {
      const motion = parseMotion(msg);
      return motion && typeof msg.id === "string" && ID.test(msg.id) ? { t: "move", id: msg.id, ...motion } : null;
    }
    case "del":
      return typeof msg.id === "string" && ID.test(msg.id) ? { t: "del", id: msg.id } : null;
    default:
      return null;
  }
}

export function parseBulk(raw: string): BulkMsg | null {
  if (raw.length > 1024) return null;
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(msg) || typeof msg.h !== "string" || !HASH.test(msg.h)) return null;
  switch (msg.t) {
    case "get":
      return { t: "get", h: msg.h };
    case "none":
      return { t: "none", h: msg.h };
    case "meta": {
      const size = num(msg.size, 1, LIMITS.maxAssetBytes);
      return size !== null && typeof msg.mime === "string" ? { t: "meta", h: msg.h, size, mime: msg.mime } : null;
    }
    default:
      return null;
  }
}

export interface PlayerPose {
  seq: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export const POSE_BYTES = 5 * 4;

export function encodePose(pose: PlayerPose): ArrayBuffer {
  const buffer = new ArrayBuffer(POSE_BYTES);
  new Float32Array(buffer).set([pose.seq, pose.x, pose.y, pose.z, pose.yaw]);
  return buffer;
}

export function decodePose(data: unknown): PlayerPose | null {
  if (!(data instanceof ArrayBuffer) || data.byteLength !== POSE_BYTES) return null;
  const [seq, x, y, z, yaw] = new Float32Array(data);
  const inRoom =
    Math.abs(x) <= ROOM.halfWidth + 1 &&
    Math.abs(z) <= ROOM.halfDepth + 1 &&
    y >= -1 &&
    y <= ROOM.height + 2 &&
    Number.isFinite(yaw) &&
    Number.isFinite(seq);
  return inRoom ? { seq, x, y, z, yaw } : null;
}
