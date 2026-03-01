import { useEffect, useRef, useState } from "react";
import { Box, Button, IconButton } from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import Inventory2Icon from "@mui/icons-material/Inventory2Outlined";
import RotateLeftIcon from "@mui/icons-material/RotateLeft";
import RotateRightIcon from "@mui/icons-material/RotateRight";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import VideocamIcon from "@mui/icons-material/Videocam";
import { uiState, useInput } from "../input/input";
import { useStore } from "../lib/store";
import { useSession } from "../net/sessionContext";
import { interactionTarget } from "../world/interaction";
import { placement } from "../world/placement";

const LOOK_SENSITIVITY = 2;
const STICK_RADIUS = 56;

const round = {
  width: 56,
  height: 56,
  bgcolor: "rgba(18,24,24,0.72)",
  color: "#fff",
  border: "1px solid rgba(255,255,255,0.35)",
  backdropFilter: "blur(6px)",
  "&:active": { bgcolor: "rgba(0,223,174,0.5)" },
} as const;

export function TouchControls() {
  const input = useInput();
  const session = useSession();
  const placing = useStore(placement);
  const target = useStore(interactionTarget);
  const objects = useStore(session.world.objects);
  const { inventoryOpen } = useStore(uiState);
  const [stick, setStick] = useState<{ ox: number; oy: number; x: number; y: number } | null>(null);
  const [run, setRun] = useState(false);
  const pointers = useRef(new Map<number, { kind: "move" | "look"; lx: number; ly: number }>());
  const origin = useRef({ x: 0, y: 0 });

  useEffect(() => input.hold("ShiftLeft", run), [input, run]);
  useEffect(() => () => void (input.moveAxis.x = input.moveAxis.y = 0), [input]);

  const ownTarget = target?.kind === "placed" ? objects.find((o) => o.key === target.key && o.owner === session.selfId) : undefined;

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    const kind = e.clientX < window.innerWidth * 0.45 ? "move" : "look";
    pointers.current.set(e.pointerId, { kind, lx: e.clientX, ly: e.clientY });
    if (kind === "move") {
      origin.current = { x: e.clientX, y: e.clientY };
      setStick({ ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY });
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    if (p.kind === "look") {
      input.addLook((e.clientX - p.lx) * LOOK_SENSITIVITY, (e.clientY - p.ly) * LOOK_SENSITIVITY);
      p.lx = e.clientX;
      p.ly = e.clientY;
    } else {
      let dx = e.clientX - origin.current.x;
      let dy = e.clientY - origin.current.y;
      const len = Math.hypot(dx, dy);
      if (len > STICK_RADIUS) {
        dx = (dx / len) * STICK_RADIUS;
        dy = (dy / len) * STICK_RADIUS;
      }
      input.moveAxis.x = dx / STICK_RADIUS;
      input.moveAxis.y = -dy / STICK_RADIUS;
      setStick({ ox: origin.current.x, oy: origin.current.y, x: origin.current.x + dx, y: origin.current.y + dy });
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    pointers.current.delete(e.pointerId);
    if (p?.kind === "move") {
      input.moveAxis.x = input.moveAxis.y = 0;
      setStick(null);
    }
  };

  const holdProps = (code: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      (e.target as Element).setPointerCapture(e.pointerId);
      input.hold(code, true);
    },
    onPointerUp: () => input.hold(code, false),
    onPointerCancel: () => input.hold(code, false),
  });

  return (
    <>

      <Box
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        sx={{ position: "absolute", inset: 0, zIndex: 90, touchAction: "none", userSelect: "none" }}
      />
      {stick && (
        <>
          <Box sx={{ position: "fixed", zIndex: 91, pointerEvents: "none", left: stick.ox - STICK_RADIUS, top: stick.oy - STICK_RADIUS, width: STICK_RADIUS * 2, height: STICK_RADIUS * 2, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.45)", bgcolor: "rgba(255,255,255,0.08)" }} />
          <Box sx={{ position: "fixed", zIndex: 91, pointerEvents: "none", left: stick.x - 24, top: stick.y - 24, width: 48, height: 48, borderRadius: "50%", bgcolor: "rgba(0,223,174,0.65)" }} />
        </>
      )}

      {!inventoryOpen && (
        <>

          <Box sx={{ position: "absolute", right: 16, bottom: "max(24px, env(safe-area-inset-bottom))", zIndex: 100, display: "grid", gridTemplateColumns: "56px 56px", gap: 1 }}>
            <IconButton sx={round} onClick={() => setRun((v) => !v)} aria-label="Run" style={run ? { background: "rgba(0,223,174,0.6)" } : undefined}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>RUN</span>
            </IconButton>
            <IconButton sx={{ ...round, width: 72, height: 72, gridColumn: 2 }} {...holdProps("Space")} aria-label="Jump">
              <span style={{ fontSize: 12, fontWeight: 700 }}>JUMP</span>
            </IconButton>
            <IconButton sx={round} onClick={() => input.tap("KeyV")} aria-label="Switch camera">
              <VideocamIcon />
            </IconButton>
            <IconButton sx={round} onClick={() => uiState.set({ inventoryOpen: true })} aria-label="Inventory">
              <Inventory2Icon />
            </IconButton>
          </Box>

          {ownTarget && !placing && (
            <Box sx={{ position: "absolute", left: "50%", bottom: 24, transform: "translateX(-50%)", zIndex: 100, display: "flex", gap: 1 }}>
              <Button variant="contained" onClick={() => input.tap("KeyF")}>Move</Button>
              <Button variant="contained" onClick={() => input.tap("KeyX")}>Take down</Button>
            </Box>
          )}

          {placing && (
            <Box sx={{ position: "absolute", left: "50%", bottom: 16, transform: "translateX(-50%)", zIndex: 100, display: "flex", gap: 1, alignItems: "center" }}>
              <IconButton sx={round} onClick={() => input.click(2)} aria-label="Cancel"><CloseIcon /></IconButton>
              {placing.kind === "model" && (
                <>
                  <IconButton sx={round} {...holdProps("KeyQ")} aria-label="Rotate left"><RotateLeftIcon /></IconButton>
                  <IconButton sx={round} {...holdProps("KeyE")} aria-label="Rotate right"><RotateRightIcon /></IconButton>
                </>
              )}
              <IconButton sx={round} onClick={() => input.addWheel(200)} aria-label="Smaller"><RemoveIcon /></IconButton>
              <IconButton sx={round} onClick={() => input.addWheel(-200)} aria-label="Bigger"><AddIcon /></IconButton>
              <IconButton sx={{ ...round, bgcolor: "rgba(0,160,110,0.9)" }} onClick={() => input.click(0)} aria-label="Place"><CheckIcon /></IconButton>
            </Box>
          )}
        </>
      )}
    </>
  );
}
