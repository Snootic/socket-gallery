import { useMemo } from "react";
import { Object3D, SRGBColorSpace } from "three";
import { useTexture } from "@react-three/drei";
import {
  PAINTING_CENTER_Y,
  PAINTING_SLOTS,
  PLAQUE_CENTER_Y,
  WALL_LAMP_DISTANCE,
  WALL_LAMP_HEIGHT,
  paintingSize,
  type PaintingSlot,
} from "../gallery/layout";
import { LOW_POWER } from "../lib/device";
import { publicUrl } from "../lib/url";
import { useLabelTexture } from "./common";
import { PictureFrame } from "./PictureFrame";

export function Paintings() {
  return (
    <group name="Paintings">
      {PAINTING_SLOTS.map((slot, i) => (
        <Painting key={slot.id} slot={slot} index={i} />
      ))}
    </group>
  );
}

function Painting({ slot, index }: { slot: PaintingSlot; index: number }) {
  const { artwork } = slot;
  const texture = useTexture(publicUrl(artwork.file), (t) => {
    const loaded = Array.isArray(t) ? t[0] : t;
    loaded.colorSpace = SRGBColorSpace;
    loaded.anisotropy = 8;
  });
  const { width, height } = paintingSize(artwork);
  const target = useMemo(() => new Object3D(), []);

  const plaque = useLabelTexture(
    [
      { text: artwork.title, font: "600 34px system-ui, sans-serif", color: "#1b1b1b" },
      { text: `${artwork.artist}, ${artwork.year}`, font: "28px system-ui, sans-serif", color: "#444" },
    ],
    640,
    200,
    "#f1ede4",
  );

  return (
    <group position={slot.position} rotation={[0, slot.yaw, 0]}>
      <PictureFrame width={width} height={height} texture={texture} interact={{ kind: "artwork", id: artwork.id }} />

      <mesh position={[0, PLAQUE_CENTER_Y - PAINTING_CENTER_Y, 0.012]} castShadow>
        <boxGeometry args={[0.64, 0.2, 0.024]} />
        <meshStandardMaterial map={plaque} roughness={0.7} />
      </mesh>

      <primitive object={target} />
      <group position={[0, WALL_LAMP_HEIGHT - PAINTING_CENTER_Y, WALL_LAMP_DISTANCE]}>
        <mesh>
          <cylinderGeometry args={[0.05, 0.12, 0.2, 16]} />
          <meshStandardMaterial color="#1a1a1a" metalness={0.7} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.101, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.1, 16]} />
          <meshStandardMaterial color="#fff4d6" emissive="#fff0c8" emissiveIntensity={3} />
        </mesh>
        {!LOW_POWER || index % 2 === 0 ? <spotLight target={target} angle={0.55} penumbra={0.6} intensity={28} distance={9} decay={2} color="#fff1d8" /> : null}
      </group>
    </group>
  );
}
