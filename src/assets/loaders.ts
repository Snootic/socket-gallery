import {
  Box3,
  Group,
  Mesh,
  SRGBColorSpace,
  Texture,
  Vector3,
  LoadingManager,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { LIMITS } from "../constants/world";
import { publicUrl } from "../lib/url";
import type { Vec3 } from "../world/types";

export interface ParsedModel {
  root: Group;
  dims: Vec3;
  triangles: number;
}

const BLANK_IMAGE = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";

let loader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (loader) return loader;

  const dracoBase = new URL(publicUrl("draco/"), location.href).href;

  const manager = new LoadingManager();
  manager.setURLModifier((url) => {
    if (url.startsWith("blob:") || url.startsWith("data:") || url.startsWith(dracoBase)) return url;
    return BLANK_IMAGE;
  });

  const draco = new DRACOLoader(manager);
  draco.setDecoderPath(dracoBase);
  draco.setDecoderConfig({ type: "wasm" });

  loader = new GLTFLoader(manager);
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

function countTriangles(root: Object3D): number {
  let triangles = 0;
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry as BufferGeometry;
    const count = geometry.index ? geometry.index.count : (geometry.attributes.position?.count ?? 0);
    triangles += count / 3;
  });
  return triangles;
}

export async function parseModel(buffer: ArrayBuffer): Promise<ParsedModel> {
  const gltf = await getLoader().parseAsync(buffer, "");
  const scene = gltf.scene;

  const triangles = countTriangles(scene);
  if (triangles === 0) throw new Error("The model contains no geometry.");
  if (triangles > LIMITS.maxTriangles) {
    throw new Error(`The model has ${Math.round(triangles / 1000)}k triangles; the limit is ${LIMITS.maxTriangles / 1000}k.`);
  }

  scene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(scene);
  const size = box.getSize(new Vector3());
  const longest = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(longest) || longest <= 0) throw new Error("The model has no measurable size.");

  const center = box.getCenter(new Vector3());
  scene.position.set(-center.x, -box.min.y, -center.z);

  const k = 1 / longest;
  const root = new Group();
  root.add(scene);
  root.scale.setScalar(k);
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  return { root, dims: [size.x * k, size.y * k, size.z * k], triangles };
}

export async function decodeImage(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: "flipY", premultiplyAlpha: "none" });
}

export async function imageTexture(blob: Blob): Promise<Texture> {
  const bitmap = await decodeImage(blob);
  const texture = new Texture(bitmap);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function disposeObject(root: Object3D): void {
  const materials = new Set<Material>();
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value && (value as Texture).isTexture) (value as Texture).dispose();
    }
    material.dispose();
  }
}
