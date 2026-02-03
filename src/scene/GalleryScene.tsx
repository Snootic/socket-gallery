import { Suspense, useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { buildStaticColliders } from "../gallery/layout";
import { uiState, useInput } from "../input/input";
import { CollisionWorld } from "../physics/collisionWorld";
import { LOW_POWER } from "../lib/device";
import { CollisionContext } from "./common";
import { Displays } from "./Displays";
import { GalleryRoom } from "./GalleryRoom";
import { InteractionProbe } from "./InteractionProbe";
import { Lighting } from "./Lighting";
import { Paintings } from "./Paintings";
import { PlacedObjects } from "./PlacedObjects";
import { PlacementGhost } from "./PlacementGhost";
import { PlayerRig } from "./PlayerRig";
import { RemotePlayers } from "./RemotePlayers";

export function GalleryScene() {
  const canvas = useThree((s) => s.gl.domElement);
  const world = useMemo(() => {
    const w = new CollisionWorld();
    for (const collider of buildStaticColliders()) w.set(collider);
    return w;
  }, []);
  const input = useInput();

  useEffect(() => input.attach(canvas), [input, canvas]);
  useEffect(() => {
    return uiState.subscribe(() => {
      if (uiState.get().inventoryOpen && document.pointerLockElement === canvas) document.exitPointerLock();
    });
  }, [canvas]);

  return (
    <CollisionContext.Provider value={world}>
      <>
        <Suspense fallback={null}>
          <Lighting />
          <GalleryRoom />
          <Paintings />
          <Displays />
        </Suspense>
        <PlacedObjects />
        <RemotePlayers />
        <PlayerRig />
        <PlacementGhost />
        <InteractionProbe />

        <EffectComposer multisampling={LOW_POWER ? 0 : 4}>
          <Bloom mipmapBlur intensity={0.3} luminanceThreshold={0.9} luminanceSmoothing={0.15} />
          <Vignette offset={0.3} darkness={0.5} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </>
    </CollisionContext.Provider>
  );
}
