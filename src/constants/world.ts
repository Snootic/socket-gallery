export const ROOM = {
  halfWidth: 10,
  halfDepth: 10,
  height: 4,
} as const;

export const PLAYER = {
  radius: 0.35,

  height: 1.5,
  eyeHeight: 1.4,
  walkSpeed: 4,
  sprintMultiplier: 1.6,
  jumpSpeed: 6.2,
  gravity: 20,

  stepHeight: 0.25,

  lookSensitivity: 0.0025,
} as const;

export const LIMITS = {
  maxAssetBytes: 25 * 1024 * 1024,
  maxImagePixels: 4096 * 4096,
  maxTriangles: 400_000,
  maxObjectsPerPeer: 12,
  minObjectScale: 0.1,
  maxObjectScale: 8,
} as const;

export const NET = {
  stateHz: 20,

  stateKeepaliveMs: 1000,
  assetChunkBytes: 16 * 1024,

  assetStallMs: 15_000,
} as const;

export const PICK_LAYER = 1;
export const INTERACT_LAYER = 2;
