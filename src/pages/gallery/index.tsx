import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { NoToneMapping } from "three";
import { useNavigate, useParams } from "react-router-dom";
import { Box } from "@mui/material";
import { inventory } from "../../assets/inventory";
import { GallerySession } from "../../net/session";
import { SessionContext } from "../../net/sessionContext";
import { GalleryScene } from "../../scene/GalleryScene";
import { ErrorBoundary } from "../../ui/ErrorBoundary";
import { Hud } from "../../ui/Hud";
import { InventoryDrawer } from "../../ui/InventoryDrawer";
import { Input, InputContext, uiState } from "../../input/input";
import { isTouch } from "../../lib/device";
import { TouchControls } from "../../ui/TouchControls";
import { cancelPlacement } from "../../world/placement";

export default function Gallery() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const initialRoomId = useRef(roomId);
  const navigateRef = useRef(navigate);
  const [session, setSession] = useState<GallerySession | null>(null);
  const input = useMemo(() => new Input(), []);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    let cancelled = false;
    const next = new GallerySession(initialRoomId.current);
    setSession(next);

    void (async () => {
      await inventory.load();
      if (cancelled) return;
      const room = await next.start();
      if (!cancelled && room && !initialRoomId.current) {
        navigateRef.current(`/gallery/${room.id}`, { replace: true });
      }
    })();

    return () => {
      cancelled = true;
      next.close();
      cancelPlacement();
      uiState.set({ inventoryOpen: false });
      setSession(null);
    };
  }, []);

  if (!session) return null;
  const leave = () => navigate("/");

  return (
    <SessionContext.Provider value={session}>
      <InputContext.Provider value={input}>
      <Box component="main" sx={{ position: "fixed", inset: 0, display: "block", minHeight: 0 }}>
        <ErrorBoundary onBack={leave}>
          <Canvas shadows dpr={isTouch ? [1, 1.5] : [1, 1.75]} gl={{ toneMapping: NoToneMapping }} camera={{ fov: 75, near: 0.05, far: 100 }} style={{ position: "absolute", inset: 0 }}>
            <GalleryScene />
          </Canvas>
          <Hud onLeave={leave} />
          {isTouch && <TouchControls />}
          <InventoryDrawer />
        </ErrorBoundary>
      </Box>
      </InputContext.Provider>
    </SessionContext.Provider>
  );
}
