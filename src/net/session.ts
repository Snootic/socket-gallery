import { assetRuntime } from "../assets/runtime";
import type { InventoryItem } from "../assets/inventory";
import { iceServers, signalingServer } from "../constants/server";
import { randomLook, type Look } from "../world/appearance";
import { LIMITS, NET } from "../constants/world";
import { randomId } from "../lib/id";
import { Store } from "../lib/store";
import type { Room } from "../shared/protocol";
import { objectKey, type PlacedObject, type Vec3, type WireObject } from "../world/types";
import { WorldStore } from "../world/worldStore";
import { AssetTransfer } from "./assetTransfer";
import { Peer, type PeerLinkState } from "./peer";
import { RoomRequestError, SignalingClient } from "./signaling";
import { decodePose, encodePose, parseReliable, type ReliableMsg } from "./wire";

export type SessionStatus = "connecting" | "ready" | "error" | "closed";

export interface PeerView {
  id: string;
  color: string;
  link: PeerLinkState;
  look: Look | null;
}

export interface SessionState {
  status: SessionStatus;
  error: string | null;
  room: Room | null;
  selfId: string | null;
  peers: PeerView[];

  signalingLost: boolean;
}

export interface RemotePlayer {
  x: number;
  y: number;
  z: number;
  yaw: number;
  seq: number;
}

export type PlaceResult = { ok: true; object: PlacedObject } | { ok: false; error: string };

export function colorFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360}, 65%, 55%)`;
}

export class GallerySession {
  readonly state = new Store<SessionState>({
    status: "connecting",
    error: null,
    room: null,
    selfId: null,
    peers: [],
    signalingLost: false,
  });
  readonly world = new WorldStore();
  readonly remotePlayers = new Map<string, RemotePlayer>();
  readonly look: Look = randomLook();
  readonly #looks = new Map<string, Look>();
  readonly transfers: AssetTransfer;

  readonly #roomId: string | undefined;
  readonly #signaling = new SignalingClient(signalingServer);
  readonly #peers = new Map<string, Peer>();
  #seq = 0;
  #lastPose = { x: NaN, y: NaN, z: NaN, yaw: NaN, at: 0 };
  #closed = false;

  constructor(roomId?: string) {
    this.#roomId = roomId;
    this.transfers = new AssetTransfer({
      link: (id) => {
        const peer = this.#peers.get(id);
        return peer?.link === "connected" ? peer : undefined;
      },
      candidates: (hash) => this.#assetCandidates(hash),
      canServe: (hash) => this.world.hasAsset(hash),
      getBlob: (hash) => assetRuntime.getBlob(hash),
    });
  }

  get selfId(): string | null {
    return this.state.get().selfId;
  }

  async start(): Promise<Room | null> {
    const signaling = this.#signaling;
    signaling.events.on("signal", (from, data) => this.#onSignal(from, data));
    signaling.events.on("peer-joined", (peerId, room) => {
      this.state.patch({ room });

      if (!this.#peers.has(peerId)) this.#createPeer(peerId, false);
    });
    signaling.events.on("peer-left", (peerId, room) => {
      this.state.patch({ room });
      this.#dropPeer(peerId);
    });
    signaling.events.on("disconnect", () => {
      if (!this.#closed) this.state.patch({ signalingLost: true });
    });

    try {
      let room: Room;
      let you: string;
      let peers: string[] = [];
      if (this.#roomId) {
        ({ room, you, peers } = await signaling.join(this.#roomId));
      } else {
        ({ room, you } = await signaling.create("Gallery"));
      }
      if (this.#closed) return null;
      this.state.patch({ status: "ready", room, selfId: you });
      for (const peerId of peers) this.#createPeer(peerId, true);
      return room;
    } catch (err) {
      if (this.#closed) return null;
      const message = err instanceof RoomRequestError ? err.message : "Something went wrong while connecting.";
      this.state.patch({ status: "error", error: message });
      signaling.close();
      return null;
    }
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    this.#signaling.close();
    for (const peer of this.#peers.values()) peer.close();
    this.#peers.clear();
    this.transfers.close();
    this.remotePlayers.clear();
    this.world.clear();

    assetRuntime.clear();
    this.state.set((s) => ({ ...s, status: "closed", peers: [] }));
  }

  sendPlayerPose(x: number, y: number, z: number, yaw: number, now = performance.now()): void {
    const last = this.#lastPose;
    const unchanged = last.x === x && last.y === y && last.z === z && last.yaw === yaw;
    if (unchanged && now - last.at < NET.stateKeepaliveMs) return;
    this.#lastPose = { x, y, z, yaw, at: now };

    const data = encodePose({ seq: ++this.#seq, x, y, z, yaw });
    for (const peer of this.#peers.values()) {
      if (peer.link === "connected") peer.sendPose(data);
    }
  }

  placeObject(item: InventoryItem, position: Vec3, yaw: number, scale: number): PlaceResult {
    const selfId = this.selfId;
    if (!selfId) return { ok: false, error: "Not connected yet." };
    if (this.world.countOwned(selfId) >= LIMITS.maxObjectsPerPeer) {
      return { ok: false, error: `You can have at most ${LIMITS.maxObjectsPerPeer} objects in a room.` };
    }

    const wire: WireObject = {
      id: randomId(),
      asset: { hash: item.hash, kind: item.kind, mime: item.mime, size: item.size, name: item.name },
      position,
      yaw,
      scale,
      dims: item.dims,
    };

    assetRuntime.put(item.hash, item.blob);

    const object: PlacedObject = { ...wire, key: objectKey(selfId, wire.id), owner: selfId };
    this.world.upsert(object);
    this.#broadcast({ t: "add", obj: wire });
    return { ok: true, object };
  }

  moveObject(key: string, position: Vec3, yaw: number, scale: number): void {
    const obj = this.world.get(key);
    if (!obj || obj.owner !== this.selfId) return;
    this.world.update(key, { position, yaw, scale });
    this.#broadcast({ t: "move", id: obj.id, position, yaw, scale });
  }

  removeObject(key: string): void {
    const obj = this.world.get(key);
    if (!obj || obj.owner !== this.selfId) return;
    this.world.remove(key);
    this.#broadcast({ t: "del", id: obj.id });
  }

  retryFailedAssets(): void {
    for (const obj of this.world.objects.get()) {
      if (assetRuntime.status.get()[obj.asset.hash] === "failed") this.#ensureAsset(obj);
    }
  }

  #createPeer(id: string, initiator: boolean): Peer {
    const peer = new Peer(id, initiator, iceServers, (data) => this.#signaling.signal(id, data));
    this.#peers.set(id, peer);

    peer.events.on("link", (link) => this.#onLink(peer, link));
    peer.events.on("pose", (data) => this.#onPose(id, data));
    peer.events.on("reliable", (raw) => this.#onReliable(id, raw));
    peer.events.on("bulk", (data) => this.transfers.handleBulk(id, data));

    this.#publishPeers();
    void peer.start();
    return peer;
  }

  #onSignal(from: string, data: Parameters<Peer["handleSignal"]>[0]): void {
    let peer = this.#peers.get(from);
    if (!peer) {
      if (data.kind !== "offer") return;
      peer = this.#createPeer(from, false);
    }
    void peer.handleSignal(data);
  }

  #onLink(peer: Peer, link: PeerLinkState): void {
    if (this.#closed) return;
    if (link === "connected") {
      peer.sendReliable(JSON.stringify({ t: "hello", look: this.look } satisfies ReliableMsg));
      const own = this.world.objects.get().filter((o) => o.owner === this.selfId);
      if (own.length > 0) peer.sendReliable(JSON.stringify({ t: "objs", objs: own.map(toWire) } satisfies ReliableMsg));
      this.retryFailedAssets();
    } else if (link === "failed" || link === "closed") {
      this.#forget(peer.id);
    }
    this.#publishPeers();
  }

  #forget(peerId: string): void {
    this.remotePlayers.delete(peerId);
    this.#looks.delete(peerId);
    this.world.removeOwner(peerId);
    this.transfers.peerLeft(peerId);
  }

  #dropPeer(peerId: string): void {
    const peer = this.#peers.get(peerId);
    this.#peers.delete(peerId);
    peer?.close();
    this.#forget(peerId);
    this.#publishPeers();
  }

  #publishPeers(): void {
    const peers: PeerView[] = [...this.#peers.values()].map((p) => ({
      id: p.id,
      color: this.#looks.get(p.id)?.shirt ?? colorFor(p.id),
      link: p.link,
      look: this.#looks.get(p.id) ?? null,
    }));
    this.state.patch({ peers });
  }

  #onPose(peerId: string, data: ArrayBuffer): void {
    const pose = decodePose(data);
    if (!pose) return;
    const known = this.remotePlayers.get(peerId);
    if (known && pose.seq <= known.seq) return;
    if (known) Object.assign(known, pose);
    else this.remotePlayers.set(peerId, pose);
  }

  #onReliable(peerId: string, raw: string): void {
    const msg = parseReliable(raw);
    if (!msg) return;

    switch (msg.t) {
      case "hello":
        this.#looks.set(peerId, msg.look);
        this.#publishPeers();
        break;
      case "objs":
        for (const wire of msg.objs) this.#acceptObject(peerId, wire);
        break;
      case "add":
        this.#acceptObject(peerId, msg.obj);
        break;
      case "move":

        this.world.update(objectKey(peerId, msg.id), { position: msg.position, yaw: msg.yaw, scale: msg.scale });
        break;
      case "del":
        this.world.remove(objectKey(peerId, msg.id));
        break;
    }
  }

  #acceptObject(owner: string, wire: WireObject): void {
    const key = objectKey(owner, wire.id);
    if (!this.world.get(key) && this.world.countOwned(owner) >= LIMITS.maxObjectsPerPeer) return;
    const object: PlacedObject = { ...wire, key, owner };
    this.world.upsert(object);
    this.#ensureAsset(object);
  }

  #ensureAsset(obj: PlacedObject): void {
    const { hash, size, mime } = obj.asset;
    if (assetRuntime.has(hash)) {
      assetRuntime.setStatus(hash, "ready");
      return;
    }
    if (assetRuntime.status.get()[hash] === "loading") return;

    assetRuntime.setStatus(hash, "loading");
    this.transfers.fetch(hash, { size, mime }).then(
      (blob) => {
        if (!this.#closed) assetRuntime.put(hash, blob);
      },
      () => {
        if (!this.#closed) assetRuntime.setStatus(hash, "failed");
      },
    );
  }

  #assetCandidates(hash: string): string[] {
    const owners = this.world.objects
      .get()
      .filter((o) => o.asset.hash === hash)
      .map((o) => o.owner);
    const everyone = [...this.#peers.keys()];
    return [...new Set([...owners, ...everyone])].filter((id) => this.#peers.get(id)?.link === "connected");
  }

  #broadcast(msg: ReliableMsg): void {
    const data = JSON.stringify(msg);
    for (const peer of this.#peers.values()) {
      if (peer.link === "connected") peer.sendReliable(data);
    }
  }
}

function toWire(obj: PlacedObject): WireObject {
  return { id: obj.id, asset: obj.asset, position: obj.position, yaw: obj.yaw, scale: obj.scale, dims: obj.dims };
}
