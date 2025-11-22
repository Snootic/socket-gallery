import { Store } from "../lib/store";
import type { PlacedObject } from "./types";

export class WorldStore {
  readonly objects = new Store<PlacedObject[]>([]);
  readonly #byKey = new Map<string, PlacedObject>();

  get(key: string): PlacedObject | undefined {
    return this.#byKey.get(key);
  }

  countOwned(owner: string): number {
    let count = 0;
    for (const obj of this.#byKey.values()) if (obj.owner === owner) count++;
    return count;
  }

  hasAsset(hash: string): boolean {
    for (const obj of this.#byKey.values()) if (obj.asset.hash === hash) return true;
    return false;
  }

  upsert(obj: PlacedObject): void {
    this.#byKey.set(obj.key, obj);
    this.#publish();
  }

  update(key: string, patch: Partial<Pick<PlacedObject, "position" | "yaw" | "scale">>): void {
    const current = this.#byKey.get(key);
    if (!current) return;
    this.#byKey.set(key, { ...current, ...patch });
    this.#publish();
  }

  remove(key: string): void {
    if (this.#byKey.delete(key)) this.#publish();
  }

  removeOwner(owner: string): void {
    let changed = false;
    for (const [key, obj] of this.#byKey) {
      if (obj.owner === owner) {
        this.#byKey.delete(key);
        changed = true;
      }
    }
    if (changed) this.#publish();
  }

  clear(): void {
    this.#byKey.clear();
    this.#publish();
  }

  #publish(): void {
    this.objects.set([...this.#byKey.values()]);
  }
}
