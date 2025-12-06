import type { Texture } from "three";
import { Store } from "../lib/store";
import { disposeObject, imageTexture, parseModel, type ParsedModel } from "./loaders";
import { inventory } from "./inventory";

export type AssetStatus = "loading" | "ready" | "failed";

class AssetRuntime {
  readonly status = new Store<Record<string, AssetStatus>>({});
  readonly #blobs = new Map<string, Blob>();
  readonly #models = new Map<string, Promise<ParsedModel>>();
  readonly #textures = new Map<string, Promise<Texture>>();

  has(hash: string): boolean {
    return this.#blobs.has(hash) || inventory.findByHash(hash) !== undefined;
  }

  getBlob(hash: string): Blob | null {
    return this.#blobs.get(hash) ?? inventory.findByHash(hash)?.blob ?? null;
  }

  put(hash: string, blob: Blob): void {
    this.#blobs.set(hash, blob);
    this.setStatus(hash, "ready");
  }

  setStatus(hash: string, status: AssetStatus): void {
    this.status.set((prev) => (prev[hash] === status ? prev : { ...prev, [hash]: status }));
  }

  model(hash: string): Promise<ParsedModel> {
    let promise = this.#models.get(hash);
    if (!promise) {
      const blob = this.#blobs.get(hash) ?? inventory.findByHash(hash)?.blob;
      if (!blob) return Promise.reject(new Error("asset not available"));
      promise = blob.arrayBuffer().then(parseModel);
      this.#models.set(hash, promise);
    }
    return promise;
  }

  texture(hash: string): Promise<Texture> {
    let promise = this.#textures.get(hash);
    if (!promise) {
      const blob = this.#blobs.get(hash) ?? inventory.findByHash(hash)?.blob;
      if (!blob) return Promise.reject(new Error("asset not available"));
      promise = imageTexture(blob);
      this.#textures.set(hash, promise);
    }
    return promise;
  }

  clear(): void {
    for (const promise of this.#models.values()) promise.then((m) => disposeObject(m.root), () => {});
    for (const promise of this.#textures.values()) promise.then((t) => t.dispose(), () => {});
    this.#models.clear();
    this.#textures.clear();
    this.#blobs.clear();
    this.status.set({});
  }
}

export const assetRuntime = new AssetRuntime();
