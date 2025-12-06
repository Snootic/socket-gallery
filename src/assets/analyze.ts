import { LIMITS } from "../constants/world";
import { sha256Hex } from "./hash";
import { decodeImage, parseModel, disposeObject } from "./loaders";
import { sniffFormat } from "./format";
import type { AssetKind, Vec3 } from "../world/types";

export interface AnalyzedAsset {
  kind: AssetKind;
  mime: string;
  hash: string;

  dims: Vec3;
  blob: Blob;
}

export async function analyzeFile(file: File): Promise<AnalyzedAsset> {
  if (/\.gltf$/i.test(file.name)) {
    throw new Error("Only self-contained .glb files are supported (a .gltf references extra files). Export as GLB.");
  }
  if (file.size === 0) throw new Error("The file is empty.");
  if (file.size > LIMITS.maxAssetBytes) {
    throw new Error(`The file is larger than ${LIMITS.maxAssetBytes / 1024 / 1024} MB.`);
  }

  const buffer = await file.arrayBuffer();
  const format = sniffFormat(new Uint8Array(buffer, 0, Math.min(16, buffer.byteLength)));
  if (!format) throw new Error("Unsupported file. Use a .glb model or a PNG, JPEG, WebP or GIF image.");

  let dims: Vec3;
  if (format.kind === "model") {
    try {
      const parsed = await parseModel(buffer);
      dims = parsed.dims;
      disposeObject(parsed.root);
    } catch (err) {
      throw new Error(`Could not read the model: ${err instanceof Error ? err.message : String(err)}`);
    }
  } else {
    let bitmap: ImageBitmap;
    try {
      bitmap = await decodeImage(new Blob([buffer], { type: format.mime }));
    } catch {
      throw new Error("Could not decode the image.");
    }
    const { width, height } = bitmap;
    bitmap.close();
    if (width * height > LIMITS.maxImagePixels) {
      throw new Error(`The image is larger than ${Math.sqrt(LIMITS.maxImagePixels)} x ${Math.sqrt(LIMITS.maxImagePixels)} pixels.`);
    }
    dims = [width / height, 1, 0.04];
  }

  return {
    kind: format.kind,
    mime: format.mime,
    hash: await sha256Hex(buffer),
    dims,
    blob: new Blob([buffer], { type: format.mime }),
  };
}
