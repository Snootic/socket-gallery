import { useEffect, useMemo, useRef } from "react";
import { Euler, MathUtils, Quaternion, Raycaster, Vector3, type Group } from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { NET, PICK_LAYER, PLAYER, ROOM } from "../constants/world";
import { SPAWN } from "../gallery/layout";
import { useInput } from "../input/input";
import { useSession } from "../net/sessionContext";
import { stepBody, type Body, type BodyShape } from "../physics/body";
import { Avatar, type Motion } from "./Avatar";
import { localPlayer } from "../world/localPlayer";
import { useCollisionWorld } from "./common";

const SHAPE: BodyShape = {
  radius: PLAYER.radius,
  height: PLAYER.height,
  stepHeight: PLAYER.stepHeight,
  gravity: PLAYER.gravity,
  ceiling: ROOM.height,
};
const MAX_PITCH = Math.PI / 2 - 0.05;
const THIRD_PERSON_OFFSET = new Vector3(0, 0.6, 3.2);

export function PlayerRig() {
  const session = useSession();
  const world = useCollisionWorld();
  const input = useInput();
  const camera = useThree((s) => s.camera);
  const motion = useRef<Motion>({ speed: 0 }).current;
  const bodyMesh = useRef<Group>(null!);

  const sim = useRef({
    body: { x: (Math.random() * 2 - 1) * SPAWN.spreadX, y: 0, z: SPAWN.z, vy: 0, grounded: true } as Body,
    yaw: 0,
    pitch: 0,
    thirdPerson: false,
    sendAccumulator: 0,
  });

  const probe = useMemo(() => {
    const raycaster = new Raycaster();
    raycaster.layers.set(PICK_LAYER);
    return raycaster;
  }, []);
  const scratch = useMemo(
    () => ({ euler: new Euler(0, 0, 0, "YXZ"), quaternion: new Quaternion(), head: new Vector3(), offset: new Vector3(), dir: new Vector3() }),
    [],
  );

  useEffect(() => input.onPress("KeyV", () => (sim.current.thirdPerson = !sim.current.thirdPerson)), [input]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 30);
    const s = sim.current;
    const { body } = s;

    const [lookX, lookY] = input.takeLook();
    s.yaw -= lookX * PLAYER.lookSensitivity;
    s.pitch = MathUtils.clamp(s.pitch - lookY * PLAYER.lookSensitivity, -MAX_PITCH, MAX_PITCH);

    const forward = (input.down("KeyW") || input.down("ArrowUp") ? 1 : 0) - (input.down("KeyS") || input.down("ArrowDown") ? 1 : 0);
    const strafe = (input.down("KeyD") || input.down("ArrowRight") ? 1 : 0) - (input.down("KeyA") || input.down("ArrowLeft") ? 1 : 0);
    const sin = Math.sin(s.yaw);
    const cos = Math.cos(s.yaw);
    const f = forward + input.moveAxis.y;
    const st = strafe + input.moveAxis.x;
    let mx = -sin * f + cos * st;
    let mz = -cos * f - sin * st;
    const length = Math.hypot(mx, mz);
    if (length > 0) {
      const speed = PLAYER.walkSpeed * (input.down("ShiftLeft") || input.down("ShiftRight") ? PLAYER.sprintMultiplier : 1);
      mx = (mx / Math.max(length, 1)) * speed * dt;
      mz = (mz / Math.max(length, 1)) * speed * dt;
    }

    if (input.down("Space") && body.grounded) body.vy = PLAYER.jumpSpeed;
    stepBody(body, mx, mz, dt, world, SHAPE);

    localPlayer.x = body.x;
    localPlayer.y = body.y;
    localPlayer.z = body.z;

    const mesh = bodyMesh.current;
    mesh.position.set(body.x, body.y, body.z);
    motion.speed = Math.hypot(mx, mz) / dt;
    mesh.rotation.y = s.yaw;
    mesh.visible = s.thirdPerson;

    scratch.euler.set(s.pitch, s.yaw, 0);
    camera.quaternion.setFromEuler(scratch.euler);
    scratch.head.set(body.x, body.y + PLAYER.eyeHeight, body.z);
    if (!s.thirdPerson) {
      camera.position.copy(scratch.head);
    } else {
      scratch.offset.copy(THIRD_PERSON_OFFSET).applyQuaternion(camera.quaternion);
      const distance = scratch.offset.length();
      scratch.dir.copy(scratch.offset).divideScalar(distance);
      probe.set(scratch.head, scratch.dir);
      probe.far = distance;
      const hit = probe.intersectObjects(state.scene.children, true)[0];
      const clear = hit ? Math.max(0.3, hit.distance - 0.25) : distance;
      camera.position.copy(scratch.head).addScaledVector(scratch.dir, clear);
    }

    s.sendAccumulator += rawDelta;
    if (s.sendAccumulator >= 1 / NET.stateHz) {
      s.sendAccumulator = 0;
      session.sendPlayerPose(body.x, body.y, body.z, s.yaw);
    }
  });

  return (
    <group ref={bodyMesh} name="player_body">
      <Avatar look={session.look} motion={motion} />
    </group>
  );
}
