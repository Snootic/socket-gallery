import type { Texture } from "three";
import { interactive } from "./common";

interface PictureFrameProps {
  width: number;
  height: number;
  texture: Texture | null;

  interact?: { kind: "artwork"; id: string } | { kind: "placed"; key: string };
}

const FRAME_DEPTH = 0.07;
const BORDER = 0.06;

export function PictureFrame({ width, height, texture, interact }: PictureFrameProps) {
  return (
    <group>
      <mesh position={[0, 0, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[width + BORDER * 2, height + BORDER * 2, 0.04]} />
        <meshStandardMaterial color="#1d130c" roughness={0.6} />
      </mesh>
      <mesh ref={interactive} position={[0, 0, 0.0415]} userData={{ interact }}>
        <planeGeometry args={[width, height]} />

        {texture ? (
          <meshStandardMaterial key="textured" map={texture} emissiveMap={texture} emissive="#ffffff" emissiveIntensity={0.12} roughness={0.9} />
        ) : (
          <meshStandardMaterial key="pending" color="#6b6b6b" roughness={1} />
        )}
      </mesh>
      {[
        [0, height / 2 + BORDER / 2, width + BORDER * 2, BORDER],
        [0, -height / 2 - BORDER / 2, width + BORDER * 2, BORDER],
        [width / 2 + BORDER / 2, 0, BORDER, height],
        [-width / 2 - BORDER / 2, 0, BORDER, height],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, FRAME_DEPTH / 2]} castShadow>
          <boxGeometry args={[w, h, FRAME_DEPTH]} />
          <meshStandardMaterial color="#3a2616" roughness={0.45} metalness={0.15} />
        </mesh>
      ))}
    </group>
  );
}
