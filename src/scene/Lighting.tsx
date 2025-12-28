import { useMemo } from "react";
import { Object3D } from "three";
import { Environment, Lightformer } from "@react-three/drei";
import { LOW_POWER } from "../lib/device";
import { ROOM } from "../constants/world";

export function Lighting() {
  const target = useMemo(() => new Object3D(), []);
  return (
    <>
      <ambientLight intensity={0.5} />
      <hemisphereLight args={["#fff6e8", "#9a8a78", 0.75]} />

      <Environment resolution={128} background={false} environmentIntensity={0.5}>
        <Lightformer form="rect" intensity={4} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
        <Lightformer form="rect" intensity={2} position={[-6, 2, 0]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={2} position={[6, 2, 0]} rotation-y={-Math.PI / 2} scale={[8, 3, 1]} />
      </Environment>

      <primitive object={target} position={[0, 0, 0]} />
      <spotLight
        position={[0, ROOM.height - 0.1, 0]}
        target={target}
        angle={1.05}
        penumbra={0.9}
        intensity={90}
        decay={1.4}
        distance={16}
        castShadow={!LOW_POWER}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  );
}
