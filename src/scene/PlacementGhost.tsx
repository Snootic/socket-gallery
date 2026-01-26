import { useEffect, useMemo, useRef } from "react";
import { MathUtils, Raycaster, Vector2, Vector3, type Group, type MeshBasicMaterial } from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { PICK_LAYER, PLAYER, ROOM } from "../constants/world";
import { isTouch } from "../lib/device";
import { useInput } from "../input/input";
import { useStore } from "../lib/store";
import { useSession } from "../net/sessionContext";
import { notify } from "../ui/notices";
import { boxFor, boxTouchesCylinder, pictureOverlaps } from "../world/colliders";
import { localPlayer } from "../world/localPlayer";
import { cancelPlacement, clampScale, placement, type PlacementState } from "../world/placement";
import type { Vec3 } from "../world/types";
import { useCollisionWorld } from "./common";

const REACH = 10;
const CENTER = new Vector2(0, 0);
const WALL_OFFSET = 0.002;
const MAX_FOOTPRINT = 6;

export function PlacementGhost() {
  const state = useStore(placement);
  return state ? <Ghost state={state} /> : null;
}

function Ghost({ state }: { state: PlacementState }) {
  const session = useSession();
  const world = useCollisionWorld();
  const input = useInput();
  const { camera, scene, gl } = useThree();
  const group = useRef<Group>(null!);
  const material = useRef<MeshBasicMaterial>(null!);

  const live = useRef({ yaw: state.yaw, scale: state.scale, position: [0, 0, 0] as Vec3, valid: false });
  const raycaster = useMemo(() => {
    const r = new Raycaster();
    r.layers.set(PICK_LAYER);
    r.far = REACH;
    return r;
  }, []);
  const normal = useMemo(() => new Vector3(), []);
  const isImage = state.kind === "image";

  useEffect(
    () =>
      input.onClick((button) => {
        if (button === 2) return cancelPlacement();
        const target = live.current;
        if (button !== 0 || !target.valid) return;

        if (state.editKey) {
          session.moveObject(state.editKey, target.position, target.yaw, target.scale);
        } else if (state.item) {
          const result = session.placeObject(state.item, target.position, target.yaw, target.scale);
          if (!result.ok) notify(result.error);
        }
        cancelPlacement();
      }),
    [input, session, state],
  );

  useEffect(() => {
    if (isTouch || document.pointerLockElement) return;
    void gl.domElement.requestPointerLock?.()?.catch?.(() => {});
  }, [gl]);

  useEffect(() => {
    if (isTouch) return;
    const onChange = () => {
      if (!document.pointerLockElement) cancelPlacement();
    };
    document.addEventListener("pointerlockchange", onChange);
    return () => document.removeEventListener("pointerlockchange", onChange);
  }, []);

  useFrame((_, dt) => {
    const L = live.current;

    if (!isImage) L.yaw += ((input.down("KeyE") ? 1 : 0) - (input.down("KeyQ") ? 1 : 0)) * 2.2 * dt;
    const wheel = input.takeWheel();
    if (wheel !== 0) {
      const maxByFootprint = MAX_FOOTPRINT / Math.max(state.dims[0], state.dims[1], state.dims[2]);
      L.scale = Math.min(clampScale(L.scale * Math.exp(-wheel * 0.0012)), maxByFootprint);
    }

    const [w, h, d] = [state.dims[0] * L.scale, state.dims[1] * L.scale, state.dims[2] * L.scale];
    raycaster.setFromCamera(CENTER, camera);
    const hit = raycaster.intersectObjects(scene.children, true)[0];

    let valid = false;
    if (hit?.face) {
      normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
      if (!isImage && normal.y > 0.7) {
        L.position = [hit.point.x, hit.point.y, hit.point.z];
        const box = boxFor("ghost", L.position, L.yaw, state.dims, L.scale);
        valid =
          Math.hypot(hit.point.x, hit.point.z) < 50 &&
          !world.overlapsBox(box, state.editKey ?? undefined) &&
          !boxTouchesCylinder(box, localPlayer.x, localPlayer.z, PLAYER.radius + 0.05);
      } else if (isImage && Math.abs(normal.y) < 0.3) {
        L.yaw = Math.atan2(normal.x, normal.z);
        const y = MathUtils.clamp(hit.point.y, h / 2 + 0.2, ROOM.height - h / 2 - 0.2);
        L.position = [hit.point.x + normal.x * WALL_OFFSET, y, hit.point.z + normal.z * WALL_OFFSET];
        valid = !pictureOverlaps(
          { center: L.position, yaw: L.yaw, width: w + 0.12, height: h + 0.12 },
          session.world.objects.get(),
          state.editKey,
        );
      }
    }
    L.valid = valid && hit !== undefined;

    const g = group.current;
    g.visible = hit !== undefined && (isImage ? Math.abs(normal.y) < 0.3 : normal.y > 0.7);
    g.position.set(...L.position);
    g.rotation.y = L.yaw;
    g.scale.set(w, h, isImage ? 0.08 : d);
    material.current.color.set(L.valid ? "#4ade80" : "#f87171");
  });

  return (
    <group ref={group} visible={false}>
      <mesh position={isImage ? [0, 0, 0.04] : [0, 0.5, 0]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial ref={material} transparent opacity={0.45} depthWrite={false} />
      </mesh>
    </group>
  );
}

