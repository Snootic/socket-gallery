export type Vec3 = [number, number, number];

export type AssetKind = "model" | "image";

export interface AssetRef {
  hash: string;
  kind: AssetKind;
  mime: string;
  size: number;
  name: string;
}

export interface WireObject {
  id: string;
  asset: AssetRef;

  position: Vec3;
  yaw: number;

  scale: number;

  dims: Vec3;
}

export interface PlacedObject extends WireObject {
  key: string;
  owner: string;
}

export const objectKey = (owner: string, id: string) => `${owner}:${id}`;
