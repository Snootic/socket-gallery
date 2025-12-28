import { createContext, useContext, useEffect, useMemo } from "react";
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Object3D, type Texture } from "three";
import { useTexture } from "@react-three/drei";
import { INTERACT_LAYER, PICK_LAYER } from "../constants/world";
import type { CollisionWorld } from "../physics/collisionWorld";

export const CollisionContext = createContext<CollisionWorld>(null!);
export const useCollisionWorld = () => useContext(CollisionContext);

export const pick = (object: Object3D | null) => {
  object?.layers.enable(PICK_LAYER);
};

export const interactive = (object: Object3D | null) => {
  object?.layers.enable(INTERACT_LAYER);
};

export function useTiledTextures<K extends string>(urls: Record<K, string>, repeat: [number, number]) {
  const loaded = useTexture(urls) as Record<K, Texture>;
  const tiled = useMemo(() => {
    const out = {} as Record<K, Texture>;
    for (const key of Object.keys(loaded) as K[]) {
      const texture = loaded[key].clone();
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.repeat.set(repeat[0], repeat[1]);
      if (key === "map") texture.colorSpace = SRGBColorSpace;
      texture.needsUpdate = true;
      out[key] = texture;
    }
    return out;
  }, [loaded, repeat]);

  useEffect(
    () => () => {
      for (const texture of Object.values<Texture>(tiled)) texture.dispose();
    },
    [tiled],
  );
  return tiled;
}

export interface TextLine {
  text: string;
  font: string;
  color: string;
}

export function useLabelTexture(lines: TextLine[], width: number, height: number, background: string | null) {
  const key = JSON.stringify(lines);
  const texture = useMemo(() => {
    const parsed = JSON.parse(key) as TextLine[];
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lineHeight = height / (parsed.length + 1);
    parsed.forEach((line, i) => {
      ctx.font = line.font;
      ctx.fillStyle = line.color;
      ctx.fillText(line.text, width / 2, lineHeight * (i + 1), width * 0.92);
    });
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [key, width, height, background]);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}
