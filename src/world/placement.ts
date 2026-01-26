import type { InventoryItem } from "../assets/inventory";
import { LIMITS } from "../constants/world";
import { Store } from "../lib/store";
import type { AssetKind, PlacedObject, Vec3 } from "./types";

export interface PlacementState {
  kind: AssetKind;
  name: string;
  dims: Vec3;

  item: InventoryItem | null;

  editKey: string | null;
  yaw: number;
  scale: number;
}

export const placement = new Store<PlacementState | null>(null);

export const DEFAULT_MODEL_SCALE = 1.5;
export const DEFAULT_IMAGE_HEIGHT = 1.2;

export function startPlacingItem(item: InventoryItem): void {
  placement.set({
    kind: item.kind,
    name: item.name,
    dims: item.dims,
    item,
    editKey: null,
    yaw: 0,
    scale: item.kind === "model" ? DEFAULT_MODEL_SCALE : DEFAULT_IMAGE_HEIGHT,
  });
}

export function startMovingObject(obj: PlacedObject): void {
  placement.set({
    kind: obj.asset.kind,
    name: obj.asset.name,
    dims: obj.dims,
    item: null,
    editKey: obj.key,
    yaw: obj.yaw,
    scale: obj.scale,
  });
}

export function cancelPlacement(): void {
  placement.set(null);
}

export const clampScale = (scale: number) => Math.min(LIMITS.maxObjectScale, Math.max(LIMITS.minObjectScale, scale));
