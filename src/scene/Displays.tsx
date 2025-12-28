import { useMemo, useRef } from "react";
import { DoubleSide, EdgesGeometry, BoxGeometry, Vector2, type Group } from "three";
import { useFrame } from "@react-three/fiber";
import { ROOM } from "../constants/world";
import {
  BENCHES,
  DAIS,
  PARTITIONS,
  PEDESTALS,
  pedestalBase,
  type Pedestal,
  type SculptureKind,
} from "../gallery/layout";
import { pick, useLabelTexture } from "./common";

export function Displays() {
  return (
    <group name="Displays">
      <mesh ref={pick} position={[DAIS.x, DAIS.size[1] / 2, DAIS.z]} castShadow receiveShadow>
        <boxGeometry args={DAIS.size} />
        <meshStandardMaterial color="#cfc8ba" roughness={0.5} />
      </mesh>

      {PARTITIONS.map((p) => (
        <mesh key={p.id} ref={pick} position={[p.x, p.height / 2, p.z]} castShadow receiveShadow>
          <boxGeometry args={[p.thickness, p.height, p.length]} />
          <meshStandardMaterial color="#ece8df" roughness={0.9} />
        </mesh>
      ))}

      {PEDESTALS.map((p) => (
        <PedestalDisplay key={p.id} pedestal={p} />
      ))}

      {BENCHES.map((b) => (
        <group key={b.id} position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
          <mesh ref={pick} position={[0, b.size[1] - 0.04, 0]} castShadow receiveShadow>
            <boxGeometry args={[b.size[0], 0.08, b.size[2]]} />
            <meshStandardMaterial color="#5a3a22" roughness={0.5} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} ref={pick} position={[side * (b.size[0] / 2 - 0.12), (b.size[1] - 0.08) / 2, 0]} castShadow>
              <boxGeometry args={[0.1, b.size[1] - 0.08, b.size[2] - 0.1]} />
              <meshStandardMaterial color="#222" roughness={0.5} metalness={0.6} />
            </mesh>
          ))}
        </group>
      ))}

      <WelcomeSign />
    </group>
  );
}

function PedestalDisplay({ pedestal: p }: { pedestal: Pedestal }) {
  const base = pedestalBase(p);
  const top = base + p.size[1];
  return (
    <group position={[p.x, 0, p.z]}>
      <mesh ref={pick} position={[0, base + p.size[1] / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={p.size} />
        <meshStandardMaterial color="#e9e5dc" roughness={0.55} />
      </mesh>
      <group position={[0, top, 0]} scale={p.sculptureScale}>
        <Sculpture kind={p.sculpture} />
      </group>
      {p.vitrine && <Vitrine width={p.size[0]} depth={p.size[2]} height={p.vitrine.height} y={top} />}
    </group>
  );
}

function Vitrine({ width, depth, height, y }: { width: number; depth: number; height: number; y: number }) {
  const edges = useMemo(() => new EdgesGeometry(new BoxGeometry(width, height, depth)), [width, depth, height]);
  return (
    <group position={[0, y + height / 2, 0]}>
      <mesh>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#cfe8f0" transparent opacity={0.14} roughness={0.05} side={DoubleSide} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color="#9fb7c0" />
      </lineSegments>
    </group>
  );
}

function Sculpture({ kind }: { kind: SculptureKind }) {
  const spin = useRef<Group>(null!);
  useFrame((_, dt) => {
    if (kind !== "vase") spin.current.rotation.y += dt * 0.35;
  });

  switch (kind) {
    case "knot":
      return (
        <group ref={spin} position={[0, 0.42, 0]}>
          <mesh castShadow>
            <torusKnotGeometry args={[0.24, 0.075, 180, 20]} />
            <meshStandardMaterial color="#d4a62a" metalness={0.85} roughness={0.28} />
          </mesh>
        </group>
      );
    case "icosa":
      return (
        <group ref={spin} position={[0, 0.38, 0]}>
          <mesh castShadow>
            <icosahedronGeometry args={[0.32, 1]} />
            <meshStandardMaterial color="#b9c7d6" metalness={0.2} roughness={0.35} flatShading />
          </mesh>
        </group>
      );
    case "column":
      return (
        <group ref={spin}>
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i} position={[0, 0.1 + i * 0.13, 0]} rotation={[0, i * 0.35, 0]} castShadow>
              <boxGeometry args={[0.26 - (i % 2) * 0.05, 0.12, 0.26 - (i % 2) * 0.05]} />
              <meshStandardMaterial color="#cfd3d8" metalness={0.8} roughness={0.25} />
            </mesh>
          ))}
        </group>
      );
    case "vase":
      return <Vase />;
    case "orbit":
      return (
        <group ref={spin} position={[0, 0.4, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.16, 32, 24]} />
            <meshStandardMaterial color="#b8643a" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh rotation={[Math.PI / 2.4, 0, 0]} castShadow>
            <torusGeometry args={[0.3, 0.012, 12, 64]} />
            <meshStandardMaterial color="#e0c9a6" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh rotation={[Math.PI / 2.4, Math.PI / 2.2, 0]} castShadow>
            <torusGeometry args={[0.24, 0.012, 12, 64]} />
            <meshStandardMaterial color="#e0c9a6" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      );
    case "gem":
      return (
        <group ref={spin} position={[0, 0.3, 0]}>
          <mesh castShadow>
            <octahedronGeometry args={[0.18, 0]} />
            <meshStandardMaterial color="#38c6c6" emissive="#1b7b86" emissiveIntensity={0.6} metalness={0.3} roughness={0.1} flatShading />
          </mesh>
        </group>
      );
  }
}

function Vase() {
  const profile = useMemo(() => {
    const points: Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      points.push(new Vector2(0.06 + 0.17 * Math.sin(Math.PI * Math.pow(t, 0.8)) + 0.03 * t, t * 0.62));
    }
    return points;
  }, []);
  return (
    <mesh castShadow>
      <latheGeometry args={[profile, 40]} />
      <meshStandardMaterial color="#a4512d" roughness={0.6} side={DoubleSide} />
    </mesh>
  );
}

function WelcomeSign() {
  const texture = useLabelTexture(
    [
      { text: "SOCKET GALLERY", font: "700 92px system-ui, sans-serif", color: "#f3efe6" },
      { text: "Walk around, then press I to hang your own art", font: "38px system-ui, sans-serif", color: "#cfc6b4" },
    ],
    1600,
    400,
    "#2a2622",
  );
  return (
    <mesh position={[0, 2.2, ROOM.halfDepth - 0.02]} rotation={[0, Math.PI, 0]}>
      <planeGeometry args={[4, 1]} />
      <meshStandardMaterial map={texture} roughness={0.8} />
    </mesh>
  );
}
