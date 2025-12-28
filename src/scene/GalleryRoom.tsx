import { ROOM } from "../constants/world";
import { publicUrl } from "../lib/url";
import { pick, useTiledTextures } from "./common";

const FLOOR = {
  map: publicUrl("textures/floor/wood_floor_diff_1k.jpg"),
  aoMap: publicUrl("textures/floor/wood_floor_arm_1k.jpg"),
  roughnessMap: publicUrl("textures/floor/wood_floor_arm_1k.jpg"),
  metalnessMap: publicUrl("textures/floor/wood_floor_arm_1k.jpg"),
  normalMap: publicUrl("textures/floor/wood_floor_nor_gl_1k.jpg"),
};

const WALL = {
  map: publicUrl("textures/wall/painted_plaster_wall_diff_1k.jpg"),
  aoMap: publicUrl("textures/wall/painted_plaster_wall_arm_1k.jpg"),
  roughnessMap: publicUrl("textures/wall/painted_plaster_wall_arm_1k.jpg"),
  metalnessMap: publicUrl("textures/wall/painted_plaster_wall_arm_1k.jpg"),
  normalMap: publicUrl("textures/wall/painted_plaster_wall_nor_gl_1k.jpg"),
};

const W = ROOM.halfWidth * 2;
const D = ROOM.halfDepth * 2;
const H = ROOM.height;
const FLOOR_REPEAT: [number, number] = [W / 4, D / 4];
const CEILING_REPEAT: [number, number] = [W / 4, D / 4];
const WALL_REPEAT: [number, number] = [W / 4, H / 4];

export function GalleryRoom() {
  const floor = useTiledTextures(FLOOR, FLOOR_REPEAT);
  const ceiling = useTiledTextures(WALL, CEILING_REPEAT);
  const walls = useTiledTextures(WALL, WALL_REPEAT);

  const wallPlanes: { position: [number, number, number]; yaw: number }[] = [
    { position: [0, H / 2, -ROOM.halfDepth], yaw: 0 },
    { position: [0, H / 2, ROOM.halfDepth], yaw: Math.PI },
    { position: [-ROOM.halfWidth, H / 2, 0], yaw: Math.PI / 2 },
    { position: [ROOM.halfWidth, H / 2, 0], yaw: -Math.PI / 2 },
  ];

  return (
    <group name="GalleryRoom">
      <mesh ref={pick} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial {...floor} />
      </mesh>
      <mesh position={[0, H, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial {...ceiling} emissive="#ffffff" emissiveIntensity={0.12} />
      </mesh>
      {wallPlanes.map(({ position, yaw }, i) => (
        <mesh key={i} ref={pick} position={position} rotation={[0, yaw, 0]} receiveShadow>
          <planeGeometry args={[i < 2 ? W : D, H]} />
          <meshStandardMaterial {...walls} />
        </mesh>
      ))}
    </group>
  );
}
