import { useRef } from "react";
import type { Group } from "three";
import { useFrame } from "@react-three/fiber";
import { PLAYER } from "../constants/world";
import type { Look } from "../world/appearance";

const U = PLAYER.height / 32;

export interface Motion {
  speed: number;
}

interface PartProps {
  size: [number, number, number];
  position: [number, number, number];
  color: string;
}

function Part({ size, position, color }: PartProps) {
  return (
    <mesh position={[position[0] * U, position[1] * U, position[2] * U]} castShadow>
      <boxGeometry args={[size[0] * U, size[1] * U, size[2] * U]} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  );
}

function Hair({ look }: { look: Look }) {
  const c = look.hair;
  return (
    <>
      <Part size={[8.8, 2, 8.8]} position={[0, 32.2, 0]} color={c} />
      <Part size={[8.8, look.hairStyle === 1 ? 10 : 6, 1.2]} position={[0, look.hairStyle === 1 ? 27 : 29, 4.2]} color={c} />
      <Part size={[1.2, look.hairStyle === 1 ? 8 : 3, 8.8]} position={[-4.2, look.hairStyle === 1 ? 28 : 30.5, 0]} color={c} />
      <Part size={[1.2, look.hairStyle === 1 ? 8 : 3, 8.8]} position={[4.2, look.hairStyle === 1 ? 28 : 30.5, 0]} color={c} />
      <Part size={[8.8, 1.5, 1.2]} position={[0, 31, -4.2]} color={c} />
      {look.hairStyle === 2 &&
        [-3, 0, 3].map((x) => <Part key={x} size={[2, 3, 2]} position={[x, 34.5, 0]} color={c} />)}
    </>
  );
}

export function Avatar({ look, motion }: { look: Look; motion: Motion }) {
  const phase = useRef(0);
  const legL = useRef<Group>(null!);
  const legR = useRef<Group>(null!);
  const armL = useRef<Group>(null!);
  const armR = useRef<Group>(null!);

  useFrame((_, dt) => {
    const amount = Math.min(motion.speed / PLAYER.walkSpeed, 1.6);
    phase.current += dt * (4 + motion.speed * 1.6);
    const swing = Math.sin(phase.current) * 0.75 * Math.min(amount, 1);
    legL.current.rotation.x = swing;
    legR.current.rotation.x = -swing;
    armL.current.rotation.x = -swing;
    armR.current.rotation.x = swing;
  });

  return (
    <group>
      <group ref={legL} position={[-2 * U, 12 * U, 0]}>
        <Part size={[4, 12, 4]} position={[0, -6, 0]} color={look.pants} />
        <Part size={[4.2, 2, 4.4]} position={[0, -11, -0.2]} color="#2a2a2a" />
      </group>
      <group ref={legR} position={[2 * U, 12 * U, 0]}>
        <Part size={[4, 12, 4]} position={[0, -6, 0]} color={look.pants} />
        <Part size={[4.2, 2, 4.4]} position={[0, -11, -0.2]} color="#2a2a2a" />
      </group>
      <Part size={[8, 12, 4]} position={[0, 18, 0]} color={look.shirt} />
      <group ref={armL} position={[-6 * U, 24 * U, 0]}>
        <Part size={[4, 5, 4]} position={[0, -2.5, 0]} color={look.shirt} />
        <Part size={[4, 7, 4]} position={[0, -8.5, 0]} color={look.skin} />
      </group>
      <group ref={armR} position={[6 * U, 24 * U, 0]}>
        <Part size={[4, 5, 4]} position={[0, -2.5, 0]} color={look.shirt} />
        <Part size={[4, 7, 4]} position={[0, -8.5, 0]} color={look.skin} />
      </group>
      <Part size={[8, 8, 8]} position={[0, 28, 0]} color={look.skin} />
      <Part size={[2, 1.2, 0.3]} position={[-2, 28.6, -4.1]} color="#ffffff" />
      <Part size={[2, 1.2, 0.3]} position={[2, 28.6, -4.1]} color="#ffffff" />
      <Part size={[1, 1.2, 0.35]} position={[-2.5, 28.6, -4.15]} color={look.eyes} />
      <Part size={[1, 1.2, 0.35]} position={[2.5, 28.6, -4.15]} color={look.eyes} />
      <Part size={[3, 0.8, 0.3]} position={[0, 26, -4.1]} color="#8a4a3a" />
      <Hair look={look} />
    </group>
  );
}
