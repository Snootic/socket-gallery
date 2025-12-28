import { artworks, type Artwork } from "../constants/artworks";
import { ROOM } from "../constants/world";
import type { BoxCollider } from "../physics/collisionWorld";
import type { Vec3 } from "../world/types";

export const PAINTING_CENTER_Y = 1.95;
export const PAINTING_MAX_WIDTH = 2.4;
export const PAINTING_MAX_HEIGHT = 1.7;
export const PLAQUE_CENTER_Y = 0.95;
export const WALL_LAMP_HEIGHT = 3.7;
export const WALL_LAMP_DISTANCE = 1.6;

export interface PaintingSlot {
  id: string;

  position: Vec3;

  yaw: number;
  artwork: Artwork;
}

export interface Partition {
  id: string;
  x: number;
  z: number;

  length: number;
  thickness: number;
  height: number;
}

export type SculptureKind = "knot" | "icosa" | "column" | "vase" | "orbit" | "gem";

export interface Pedestal {
  id: string;
  x: number;
  z: number;

  size: Vec3;
  sculpture: SculptureKind;
  sculptureScale: number;

  vitrine?: { height: number };
}

export interface Bench {
  id: string;
  x: number;
  z: number;
  yaw: number;
  size: Vec3;
}

export const PARTITIONS: Partition[] = [
  { id: "partition-west", x: -6.5, z: 0, length: 5, thickness: 0.2, height: 3 },
  { id: "partition-east", x: 6.5, z: 0, length: 5, thickness: 0.2, height: 3 },
];

export const DAIS = { x: 0, z: 0, size: [3.2, 0.12, 3.2] as Vec3 };

export const PEDESTALS: Pedestal[] = [
  { id: "plinth-center", x: 0, z: 0, size: [0.9, 1.0, 0.9], sculpture: "knot", sculptureScale: 1.6 },
  { id: "plinth-nw", x: -3.5, z: -3.5, size: [0.7, 1.0, 0.7], sculpture: "icosa", sculptureScale: 1 },
  { id: "plinth-ne", x: 3.5, z: -3.5, size: [0.7, 1.0, 0.7], sculpture: "column", sculptureScale: 1 },
  { id: "plinth-sw", x: -3.5, z: 3.5, size: [0.7, 1.0, 0.7], sculpture: "vase", sculptureScale: 1 },
  { id: "plinth-se", x: 3.5, z: 3.5, size: [0.7, 1.0, 0.7], sculpture: "orbit", sculptureScale: 1 },
  { id: "case-west", x: -3.4, z: 0, size: [0.8, 0.9, 0.8], sculpture: "gem", sculptureScale: 1, vitrine: { height: 0.7 } },
  { id: "case-east", x: 3.4, z: 0, size: [0.8, 0.9, 0.8], sculpture: "gem", sculptureScale: 1, vitrine: { height: 0.7 } },
];

export const pedestalBase = (p: Pedestal) => (p.id === "plinth-center" ? DAIS.size[1] : 0);

export const BENCHES: Bench[] = [
  { id: "bench-north", x: 0, z: -7, yaw: 0, size: [2.6, 0.45, 0.6] },
  { id: "bench-south", x: 0, z: 7, yaw: 0, size: [2.6, 0.45, 0.6] },
];

const wallInset = 0;
const picture = (index: number) => artworks[index % artworks.length];

export const PAINTING_SLOTS: PaintingSlot[] = (() => {
  const slots: Omit<PaintingSlot, "artwork" | "id">[] = [

    ...[-6, 0, 6].map((x) => ({ position: [x, PAINTING_CENTER_Y, -ROOM.halfDepth + wallInset] as Vec3, yaw: 0 })),

    ...[-6, 6].map((x) => ({ position: [x, PAINTING_CENTER_Y, ROOM.halfDepth - wallInset] as Vec3, yaw: Math.PI })),

    ...[-5, 5].map((z) => ({ position: [-ROOM.halfWidth + wallInset, PAINTING_CENTER_Y, z] as Vec3, yaw: Math.PI / 2 })),

    ...[-5, 5].map((z) => ({ position: [ROOM.halfWidth - wallInset, PAINTING_CENTER_Y, z] as Vec3, yaw: -Math.PI / 2 })),

    ...PARTITIONS.flatMap((p) => [
      { position: [p.x + p.thickness / 2, PAINTING_CENTER_Y, p.z] as Vec3, yaw: Math.PI / 2 },
      { position: [p.x - p.thickness / 2, PAINTING_CENTER_Y, p.z] as Vec3, yaw: -Math.PI / 2 },
    ]),
  ];
  return slots.map((slot, i) => ({ ...slot, artwork: picture(i), id: `painting-${i}` }));
})();

export function paintingSize(artwork: Artwork): { width: number; height: number } {
  const aspect = artwork.width / artwork.height;
  const height = Math.min(PAINTING_MAX_HEIGHT, PAINTING_MAX_WIDTH / aspect);
  return { width: height * aspect, height };
}

export const SPAWN = { z: 8.6, spreadX: 3 };

function boxCollider(id: string, cx: number, cz: number, size: Vec3, yaw: number, y0 = 0): BoxCollider {
  return { id, cx, cz, hx: size[0] / 2, hz: size[2] / 2, yaw, y0, y1: y0 + size[1] };
}

export function buildStaticColliders(): BoxCollider[] {
  const w = ROOM.halfWidth;
  const d = ROOM.halfDepth;
  const slab = 2;
  const colliders: BoxCollider[] = [

    { id: "wall-north", cx: 0, cz: -d - slab / 2, hx: w + slab, hz: slab / 2, yaw: 0, y0: -10, y1: 20 },
    { id: "wall-south", cx: 0, cz: d + slab / 2, hx: w + slab, hz: slab / 2, yaw: 0, y0: -10, y1: 20 },
    { id: "wall-west", cx: -w - slab / 2, cz: 0, hx: slab / 2, hz: d + slab, yaw: 0, y0: -10, y1: 20 },
    { id: "wall-east", cx: w + slab / 2, cz: 0, hx: slab / 2, hz: d + slab, yaw: 0, y0: -10, y1: 20 },
  ];

  for (const p of PARTITIONS) colliders.push(boxCollider(p.id, p.x, p.z, [p.thickness, p.height, p.length], 0));
  colliders.push(boxCollider("dais", DAIS.x, DAIS.z, DAIS.size, 0));
  for (const p of PEDESTALS) {
    const top = p.size[1] + (p.vitrine?.height ?? 0);
    colliders.push(boxCollider(p.id, p.x, p.z, [p.size[0], top, p.size[2]], 0, pedestalBase(p)));
  }
  for (const b of BENCHES) colliders.push(boxCollider(b.id, b.x, b.z, b.size, b.yaw));
  return colliders;
}
