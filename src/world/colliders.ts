import { PAINTING_SLOTS, paintingSize } from "../gallery/layout";
import { circlePush, type BoxCollider } from "../physics/collisionWorld";
import type { PlacedObject, Vec3 } from "./types";

export function boxFor(id: string, position: Vec3, yaw: number, dims: Vec3, scale: number): BoxCollider {
  return {
    id,
    cx: position[0],
    cz: position[2],
    hx: (dims[0] * scale) / 2,
    hz: (dims[2] * scale) / 2,
    yaw,
    y0: position[1],
    y1: position[1] + dims[1] * scale,
  };
}

export const objectCollider = (obj: PlacedObject): BoxCollider => boxFor(obj.key, obj.position, obj.yaw, obj.dims, obj.scale);

export function boxTouchesCylinder(box: BoxCollider, x: number, z: number, radius: number): boolean {
  return circlePush({ ...box, cos: Math.cos(box.yaw), sin: Math.sin(box.yaw) }, x, z, radius) !== null;
}

interface WallRect {
  center: Vec3;
  yaw: number;
  width: number;
  height: number;
}

const TWO_PI = Math.PI * 2;
const angleDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function rectsOverlap(a: WallRect, b: WallRect): boolean {
  if (angleDiff(a.yaw, b.yaw) > 0.1) return false;
  const dx = a.center[0] - b.center[0];
  const dy = a.center[1] - b.center[1];
  const dz = a.center[2] - b.center[2];
  const nx = Math.sin(a.yaw);
  const nz = Math.cos(a.yaw);
  if (Math.abs(dx * nx + dz * nz) > 0.15) return false;
  const along = Math.abs(dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw));
  return along < (a.width + b.width) / 2 && Math.abs(dy) < (a.height + b.height) / 2;
}

export function pictureOverlaps(candidate: WallRect, others: PlacedObject[], ignoreKey?: string | null): boolean {
  for (const slot of PAINTING_SLOTS) {
    const { width, height } = paintingSize(slot.artwork);

    const rect: WallRect = { center: [slot.position[0], slot.position[1] - 0.5, slot.position[2]], yaw: slot.yaw, width: width + 0.2, height: height + 1.1 };
    if (rectsOverlap(candidate, rect)) return true;
  }
  for (const obj of others) {
    if (obj.asset.kind !== "image" || obj.key === ignoreKey) continue;
    const rect: WallRect = { center: obj.position, yaw: obj.yaw % TWO_PI, width: obj.dims[0] * obj.scale + 0.12, height: obj.dims[1] * obj.scale + 0.12 };
    if (rectsOverlap(candidate, rect)) return true;
  }
  return false;
}
