import { randomId } from "../lib/id";
import { starterItems } from "../constants/starterItems";
import { publicUrl } from "../lib/url";
import { Store } from "../lib/store";
import type { AssetKind, Vec3 } from "../world/types";
import { analyzeFile } from "./analyze";

export interface InventoryItem {
  id: string;
  name: string;
  kind: AssetKind;
  mime: string;
  size: number;
  hash: string;
  dims: Vec3;
  addedAt: number;
  blob: Blob;
}

export interface InventoryState {
  items: InventoryItem[];
  loaded: boolean;
  busy: boolean;
  error: string | null;
}

const DB_NAME = "socket-gallery";
const STORE = "inventory";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open browser storage."));
  });
}

function wrap<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new DOMException("Storage write was aborted.", "AbortError"));
  });
}

class Inventory {
  readonly state = new Store<InventoryState>({ items: [], loaded: false, busy: false, error: null });
  #db: Promise<IDBDatabase> | null = null;
  #seeding = false;

  #open() {
    return (this.#db ??= openDb());
  }

  async load(): Promise<void> {
    try {
      const db = await this.#open();
      const items = (await wrap(db.transaction(STORE).objectStore(STORE).getAll())) as InventoryItem[];
      items.sort((a, b) => b.addedAt - a.addedAt);
      this.state.patch({ items, loaded: true, error: null });
      void this.#seedStarterItems();
    } catch (err) {
      this.state.patch({ loaded: true, error: `Browser storage is unavailable: ${message(err)}` });
    }
  }

  async #seedStarterItems(): Promise<void> {
    const flag = "socket-gallery:starter-v1";
    if (localStorage.getItem(flag) || this.#seeding) return;
    this.#seeding = true;
    this.state.patch({ busy: true });
    try {
      for (const { name, file } of starterItems) {
        const res = await fetch(publicUrl(`starter/${file}`));
        if (!res.ok) continue;
        const blob = await res.blob();
        await this.importFile(new File([blob], `${name}${file.slice(file.lastIndexOf("."))}`), true);
      }

      localStorage.setItem(flag, "1");
    } finally {
      this.#seeding = false;
      this.state.patch({ busy: false });
    }
  }

  findByHash(hash: string): InventoryItem | undefined {
    return this.state.get().items.find((item) => item.hash === hash);
  }

  async importFile(file: File, quiet = false): Promise<InventoryItem | null> {
    this.state.patch({ busy: true, error: null });
    try {
      const asset = await analyzeFile(file);
      const existing = this.findByHash(asset.hash);
      if (existing) {
        if (!quiet) this.state.patch({ error: `"${existing.name}" is already in your inventory.` });
        return existing;
      }

      const item: InventoryItem = {
        id: randomId(16),
        name: file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "Untitled",
        kind: asset.kind,
        mime: asset.mime,
        size: asset.blob.size,
        hash: asset.hash,
        dims: asset.dims,
        addedAt: Date.now(),
        blob: asset.blob,
      };

      const db = await this.#open();
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(item);
      await done(tx);
      void navigator.storage?.persist?.();

      this.state.patch({ items: [item, ...this.state.get().items] });
      return item;
    } catch (err) {
      if (!quiet) this.state.patch({ error: message(err) });
      return null;
    } finally {
      if (!quiet) this.state.patch({ busy: false });
    }
  }

  async remove(id: string): Promise<void> {
    try {
      const db = await this.#open();
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(id);
      await done(tx);
      this.state.patch({ items: this.state.get().items.filter((item) => item.id !== id) });
    } catch (err) {
      this.state.patch({ error: message(err) });
    }
  }

  dismissError() {
    this.state.patch({ error: null });
  }
}

function message(err: unknown): string {
  if (err instanceof DOMException && err.name === "QuotaExceededError") {
    return "Not enough browser storage space for this file.";
  }
  return err instanceof Error ? err.message : String(err);
}

export const inventory = new Inventory();
