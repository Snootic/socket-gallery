import { useEffect, useMemo, useState } from "react";
import type { Object3D, Texture } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { assetRuntime } from "../assets/runtime";
import type { ParsedModel } from "../assets/loaders";
import { INTERACT_LAYER } from "../constants/world";
import { useStore } from "../lib/store";
import { useSession } from "../net/sessionContext";
import { objectCollider } from "../world/colliders";
import type { PlacedObject } from "../world/types";
import { useCollisionWorld } from "./common";
import { PictureFrame } from "./PictureFrame";

const pickOnly = (object: Object3D | null) => {
  object?.layers.set(INTERACT_LAYER);
};

export function PlacedObjects() {
  const session = useSession();
  const objects = useStore(session.world.objects);
  return (
    <group name="PlacedObjects">
      {objects.map((obj) => (
        <PlacedItem key={obj.key} obj={obj} />
      ))}
    </group>
  );
}

function PlacedItem({ obj }: { obj: PlacedObject }) {
  const status = useStore(assetRuntime.status)[obj.asset.hash];
  const ready = status === "ready";
  return (
    <group position={obj.position} rotation={[0, obj.yaw, 0]}>
      {obj.asset.kind === "model" ? <ModelBody obj={obj} ready={ready} failed={status === "failed"} /> : <ImageBody obj={obj} ready={ready} />}
    </group>
  );
}

function useAsset<T>(hash: string, ready: boolean, load: (hash: string) => Promise<T>): { value: T | null; failed: boolean } {
  const [result, setResult] = useState<{ hash: string; value: T | null; failed: boolean }>({ hash, value: null, failed: false });
  useEffect(() => {
    if (!ready) return;
    let live = true;
    load(hash).then(
      (value) => live && setResult({ hash, value, failed: false }),
      () => live && setResult({ hash, value: null, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [hash, ready, load]);
  return result.hash === hash ? result : { value: null, failed: false };
}

const loadModel = (hash: string): Promise<ParsedModel> => assetRuntime.model(hash);
const loadTexture = (hash: string): Promise<Texture> => assetRuntime.texture(hash);

function ModelBody({ obj, ready, failed }: { obj: PlacedObject; ready: boolean; failed: boolean }) {
  const world = useCollisionWorld();
  const { value: model, failed: parseFailed } = useAsset(obj.asset.hash, ready, loadModel);
  const instance = useMemo(() => (model ? cloneSkinned(model.root) : null), [model]);

  useEffect(() => {
    world.set(objectCollider(obj));
    return () => world.delete(obj.key);
  }, [world, obj]);

  const [w, h, d] = [obj.dims[0] * obj.scale, obj.dims[1] * obj.scale, obj.dims[2] * obj.scale];
  return (
    <>
      {instance ? (
        <group scale={obj.scale}>
          <primitive object={instance} dispose={null} />
        </group>
      ) : (
        <mesh position={[0, h / 2, 0]}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color={failed || parseFailed ? "#b04a4a" : "#8fb4d8"} transparent opacity={0.35} wireframe={failed || parseFailed} />
        </mesh>
      )}
      <mesh ref={pickOnly} position={[0, h / 2, 0]} userData={{ interact: { kind: "placed", key: obj.key } }}>
        <boxGeometry args={[w, h, d]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </>
  );
}

function ImageBody({ obj, ready }: { obj: PlacedObject; ready: boolean }) {
  const { value: texture } = useAsset(obj.asset.hash, ready, loadTexture);
  return (
    <PictureFrame
      width={obj.dims[0] * obj.scale}
      height={obj.dims[1] * obj.scale}
      texture={texture}
      interact={{ kind: "placed", key: obj.key }}
    />
  );
}
