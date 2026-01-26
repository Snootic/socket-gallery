import { useEffect, useMemo, useRef } from "react";
import { Raycaster, Vector2, type Object3D } from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { INTERACT_LAYER, PICK_LAYER } from "../constants/world";
import { useInput } from "../input/input";
import { useSession } from "../net/sessionContext";
import { interactionTarget, sameTarget, type InteractionTarget } from "../world/interaction";
import { startMovingObject } from "../world/placement";

const CENTER = new Vector2(0, 0);
const REACH = 6;

function targetOf(object: Object3D): InteractionTarget {
  for (let o: Object3D | null = object; o; o = o.parent) {
    const interact = o.userData?.interact as InteractionTarget | undefined;
    if (interact) return interact;
  }
  return null;
}

export function InteractionProbe() {
  const session = useSession();
  const input = useInput();
  const { camera, scene } = useThree();
  const raycaster = useMemo(() => {
    const r = new Raycaster();
    r.layers.set(PICK_LAYER);
    r.layers.enable(INTERACT_LAYER);
    r.far = REACH;
    return r;
  }, []);
  const frame = useRef(0);

  useFrame(() => {
    if (++frame.current % 3 !== 0) return;
    raycaster.setFromCamera(CENTER, camera);
    const hit = raycaster.intersectObjects(scene.children, true)[0];
    const next = hit ? targetOf(hit.object) : null;
    if (!sameTarget(interactionTarget.get(), next)) interactionTarget.set(next);
  });

  useEffect(() => {
    const ownTarget = () => {
      const target = interactionTarget.get();
      if (target?.kind !== "placed") return null;
      const obj = session.world.get(target.key);
      return obj && obj.owner === session.selfId ? obj : null;
    };
    const offRemove = input.onPress("KeyX", () => {
      const obj = ownTarget();
      if (obj) session.removeObject(obj.key);
    });
    const offMove = input.onPress("KeyF", () => {
      const obj = ownTarget();
      if (obj) startMovingObject(obj);
    });
    return () => {
      offRemove();
      offMove();
      interactionTarget.set(null);
    };
  }, [input, session]);

  return null;
}
