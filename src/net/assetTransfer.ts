import { sha256Hex } from "../assets/hash";
import { NET } from "../constants/world";
import { Store } from "../lib/store";
import { parseBulk, type BulkMsg } from "./wire";

export interface TransferLink {
  readonly id: string;
  sendBulk(data: string | ArrayBuffer): boolean;
  bulkWritable(): Promise<void>;
}

export interface TransferDeps {
  link(peerId: string): TransferLink | undefined;

  candidates(hash: string): string[];

  canServe(hash: string): boolean;
  getBlob(hash: string): Blob | null;
}

export interface TransferProgress {
  received: number;
  total: number;
  from: string;
}

interface Incoming {
  hash: string;
  expectedSize: number;
  expectedMime: string;
  size: number | null;
  chunks: ArrayBuffer[];
  received: number;
  resolve(blob: Blob): void;
  reject(err: Error): void;
  stall: ReturnType<typeof setTimeout>;
}

const MAX_QUEUED_REQUESTS = 8;

export class AssetTransfer {
  readonly progress = new Store<Record<string, TransferProgress>>({});
  readonly #deps: TransferDeps;
  readonly #incoming = new Map<string, Incoming>();
  readonly #requestChains = new Map<string, Promise<unknown>>();
  readonly #serveChains = new Map<string, Promise<void>>();
  readonly #serveQueued = new Map<string, number>();
  readonly #fetches = new Map<string, Promise<Blob>>();
  #lastProgressAt = 0;
  #closed = false;

  constructor(deps: TransferDeps) {
    this.#deps = deps;
  }

  fetch(hash: string, expected: { size: number; mime: string }): Promise<Blob> {
    let pending = this.#fetches.get(hash);
    if (!pending) {
      pending = this.#fetchFromAny(hash, expected).finally(() => {
        this.#fetches.delete(hash);
        this.#clearProgress(hash);
      });
      this.#fetches.set(hash, pending);
    }
    return pending;
  }

  handleBulk(peerId: string, data: string | ArrayBuffer): void {
    if (this.#closed) return;
    if (typeof data === "string") {
      const msg = parseBulk(data);
      if (msg) this.#onControl(peerId, msg);
    } else {
      this.#onChunk(peerId, data);
    }
  }

  peerLeft(peerId: string): void {
    const incoming = this.#incoming.get(peerId);
    if (incoming) this.#finishIncoming(peerId, incoming, new Error("peer left"));
    this.#serveChains.delete(peerId);
    this.#serveQueued.delete(peerId);
    this.#requestChains.delete(peerId);
  }

  close(): void {
    this.#closed = true;
    for (const [peerId, incoming] of [...this.#incoming]) {
      this.#finishIncoming(peerId, incoming, new Error("closed"));
    }
    this.#serveChains.clear();
    this.progress.set({});
  }

  async #fetchFromAny(hash: string, expected: { size: number; mime: string }): Promise<Blob> {
    const tried = new Set<string>();
    for (;;) {
      if (this.#closed) throw new Error("closed");
      const peerId = this.#deps.candidates(hash).find((id) => !tried.has(id));
      if (!peerId) throw new Error("no peer could provide the asset");
      tried.add(peerId);
      try {
        return await this.#requestFrom(peerId, hash, expected);
      } catch (err) {
        console.warn(`[assets] ${hash.slice(0, 8)} from ${peerId} failed:`, err instanceof Error ? err.message : err);
      }
    }
  }

  #requestFrom(peerId: string, hash: string, expected: { size: number; mime: string }): Promise<Blob> {
    const previous = this.#requestChains.get(peerId) ?? Promise.resolve();
    const run = previous.catch(() => {}).then(() => this.#doRequest(peerId, hash, expected));
    this.#requestChains.set(peerId, run);
    return run;
  }

  #doRequest(peerId: string, hash: string, expected: { size: number; mime: string }): Promise<Blob> {
    const link = this.#deps.link(peerId);
    if (!link) return Promise.reject(new Error("peer not connected"));

    return new Promise<Blob>((resolve, reject) => {
      const incoming: Incoming = {
        hash,
        expectedSize: expected.size,
        expectedMime: expected.mime,
        size: null,
        chunks: [],
        received: 0,
        resolve,
        reject,
        stall: setTimeout(() => this.#finishIncoming(peerId, incoming, new Error("stalled")), NET.assetStallMs),
      };
      this.#incoming.set(peerId, incoming);
      if (!link.sendBulk(JSON.stringify({ t: "get", h: hash } satisfies BulkMsg))) {
        this.#finishIncoming(peerId, incoming, new Error("channel closed"));
      }
    });
  }

  #onControl(peerId: string, msg: BulkMsg): void {
    if (msg.t === "get") {
      this.#enqueueServe(peerId, msg.h);
      return;
    }
    const incoming = this.#incoming.get(peerId);
    if (!incoming || incoming.hash !== msg.h) return;

    if (msg.t === "none") {
      this.#finishIncoming(peerId, incoming, new Error("peer does not have the asset"));
    } else if (msg.t === "meta") {
      if (incoming.size !== null || msg.size !== incoming.expectedSize || msg.mime !== incoming.expectedMime) {
        this.#finishIncoming(peerId, incoming, new Error("asset metadata mismatch"));
        return;
      }
      incoming.size = msg.size;
      this.#armStall(peerId, incoming);
    }
  }

  #onChunk(peerId: string, chunk: ArrayBuffer): void {
    const incoming = this.#incoming.get(peerId);
    if (!incoming || incoming.size === null) return;

    incoming.received += chunk.byteLength;
    if (incoming.received > incoming.size) {
      this.#finishIncoming(peerId, incoming, new Error("peer sent more data than announced"));
      return;
    }
    incoming.chunks.push(chunk);
    this.#armStall(peerId, incoming);
    this.#reportProgress(incoming, peerId);

    if (incoming.received === incoming.size) void this.#verify(peerId, incoming);
  }

  async #verify(peerId: string, incoming: Incoming): Promise<void> {
    const blob = new Blob(incoming.chunks, { type: incoming.expectedMime });
    try {
      const digest = await sha256Hex(blob);
      if (digest !== incoming.hash) throw new Error("hash mismatch");
      this.#finishIncoming(peerId, incoming, null, blob);
    } catch (err) {
      this.#finishIncoming(peerId, incoming, err instanceof Error ? err : new Error(String(err)));
    }
  }

  #armStall(peerId: string, incoming: Incoming): void {
    clearTimeout(incoming.stall);
    incoming.stall = setTimeout(() => this.#finishIncoming(peerId, incoming, new Error("stalled")), NET.assetStallMs);
  }

  #finishIncoming(peerId: string, incoming: Incoming, error: Error | null, blob?: Blob): void {
    if (this.#incoming.get(peerId) !== incoming) return;
    clearTimeout(incoming.stall);
    this.#incoming.delete(peerId);
    incoming.chunks = [];
    if (error) incoming.reject(error);
    else incoming.resolve(blob!);
  }

  #reportProgress(incoming: Incoming, peerId: string): void {
    const now = performance.now();
    if (now - this.#lastProgressAt < 100 && incoming.received !== incoming.size) return;
    this.#lastProgressAt = now;
    this.progress.set((prev) => ({
      ...prev,
      [incoming.hash]: { received: incoming.received, total: incoming.size ?? incoming.expectedSize, from: peerId },
    }));
  }

  #clearProgress(hash: string): void {
    this.progress.set((prev) => {
      if (!(hash in prev)) return prev;
      const rest = { ...prev };
      delete rest[hash];
      return rest;
    });
  }

  #enqueueServe(peerId: string, hash: string): void {
    const queued = this.#serveQueued.get(peerId) ?? 0;
    if (queued >= MAX_QUEUED_REQUESTS) return;
    this.#serveQueued.set(peerId, queued + 1);

    const chain = (this.#serveChains.get(peerId) ?? Promise.resolve())
      .then(() => this.#serve(peerId, hash))
      .catch(() => {})
      .finally(() => this.#serveQueued.set(peerId, Math.max(0, (this.#serveQueued.get(peerId) ?? 1) - 1)));
    this.#serveChains.set(peerId, chain);
  }

  async #serve(peerId: string, hash: string): Promise<void> {
    const link = this.#deps.link(peerId);
    if (!link) return;

    const blob = this.#deps.canServe(hash) ? this.#deps.getBlob(hash) : null;
    if (!blob) {
      link.sendBulk(JSON.stringify({ t: "none", h: hash } satisfies BulkMsg));
      return;
    }

    const buffer = await blob.arrayBuffer();
    if (!link.sendBulk(JSON.stringify({ t: "meta", h: hash, size: buffer.byteLength, mime: blob.type } satisfies BulkMsg))) return;

    for (let offset = 0; offset < buffer.byteLength; offset += NET.assetChunkBytes) {
      await link.bulkWritable();
      if (this.#closed || !this.#deps.link(peerId)) return;
      if (!link.sendBulk(buffer.slice(offset, offset + NET.assetChunkBytes))) return;
    }
  }
}
