import { useRef } from "react";
import type { Group } from "three";
import { useFrame } from "@react-three/fiber";
import { useStore } from "../lib/store";
import { useSession } from "../net/sessionContext";
import { DEFAULT_LOOK, type Look } from "../world/appearance";
import { Avatar, type Motion } from "./Avatar";

export function RemotePlayers() {
  const session = useSession();
  const { peers } = useStore(session.state);
  return (
    <>
      {peers
        .filter((p) => p.link === "connected")
        .map((p) => (
          <RemoteAvatar key={p.id} id={p.id} look={p.look ?? DEFAULT_LOOK} />
        ))}
    </>
  );
}

function RemoteAvatar({ id, look }: { id: string; look: Look }) {
  const session = useSession();
  const group = useRef<Group>(null!);
  const snapped = useRef(false);
  const motion = useRef<Motion>({ speed: 0 }).current;

  useFrame((_, dt) => {
    const pose = session.remotePlayers.get(id);
    const g = group.current;
    g.visible = pose !== undefined;
    if (!pose) return;

    const targetY = pose.y;
    if (!snapped.current) {
      g.position.set(pose.x, targetY, pose.z);
      g.rotation.y = pose.yaw;
      snapped.current = true;
      return;
    }
    const k = 1 - Math.exp(-dt * 16);
    const px = g.position.x;
    const pz = g.position.z;
    g.position.x += (pose.x - g.position.x) * k;
    g.position.y += (targetY - g.position.y) * k;
    g.position.z += (pose.z - g.position.z) * k;
    const measured = dt > 0 ? Math.hypot(g.position.x - px, g.position.z - pz) / dt : 0;
    motion.speed += (measured - motion.speed) * Math.min(1, dt * 10);

    const delta = Math.atan2(Math.sin(pose.yaw - g.rotation.y), Math.cos(pose.yaw - g.rotation.y));
    g.rotation.y += delta * k;
  });

  return (
    <group ref={group} visible={false}>
      <Avatar look={look} motion={motion} />
    </group>
  );
}
