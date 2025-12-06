import type { AssetKind } from "../world/types";

export interface AssetFormat {
  kind: AssetKind;
  mime: string;
}

export const ALLOWED_MIMES: Record<string, AssetKind> = {
  "model/gltf-binary": "model",
  "image/png": "image",
  "image/jpeg": "image",
  "image/webp": "image",
  "image/gif": "image",
};

export const ACCEPT_ATTRIBUTE = ".glb,image/png,image/jpeg,image/webp,image/gif";

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((value, i) => bytes[offset + i] === value);

export function sniffFormat(bytes: Uint8Array): AssetFormat | null {
  if (startsWith(bytes, [0x67, 0x6c, 0x54, 0x46])) return { kind: "model", mime: "model/gltf-binary" };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: "image", mime: "image/png" };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { kind: "image", mime: "image/jpeg" };
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return { kind: "image", mime: "image/gif" };
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return { kind: "image", mime: "image/webp" };
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
