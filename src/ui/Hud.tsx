import { useEffect, useState } from "react";
import { Alert, Box, Button, Chip, LinearProgress, Paper, Snackbar, Typography } from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import InventoryIcon from "@mui/icons-material/Inventory2Outlined";
import { useProgress } from "@react-three/drei";
import { isTouch } from "../lib/device";
import { artworks } from "../constants/artworks";
import { uiState } from "../input/input";
import { useStore } from "../lib/store";
import { useSession } from "../net/sessionContext";
import { interactionTarget } from "../world/interaction";
import { placement } from "../world/placement";
import { INVENTORY_WIDTH } from "./InventoryDrawer";
import { notices } from "./notices";

const panel = {
  bgcolor: "rgba(18,24,24,0.72)",
  backdropFilter: "blur(6px)",
  color: "text.primary",
  borderRadius: 2,
  p: 1.5,
} as const;

function isTyping(target: EventTarget | null) {
  return target instanceof Element && target.matches("input, textarea, select, [contenteditable='true']");
}

export function Hud({ onLeave }: { onLeave: () => void }) {
  const session = useSession();
  const { status, error } = useStore(session.state);
  const { inventoryOpen } = useStore(uiState);
  const placing = useStore(placement);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    const onLock = () => {
      const isLocked = document.pointerLockElement !== null;
      setLocked(isLocked);
      if (isLocked) uiState.set({ inventoryOpen: false });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyI" || e.repeat || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      uiState.set((s) => ({ inventoryOpen: !s.inventoryOpen }));
    };
    document.addEventListener("pointerlockchange", onLock);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerlockchange", onLock);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (status === "error") {
    return (
      <Box sx={{ position: "absolute", inset: 0, zIndex: 200, display: "grid", placeItems: "center", bgcolor: "background.default" }}>
        <Box sx={{ textAlign: "center", p: 3 }}>
          <Typography variant="h5" gutterBottom>
            Could not enter the gallery
          </Typography>
          <Typography sx={{ opacity: 0.75, mb: 2 }}>{error}</Typography>
          <Button variant="contained" onClick={onLeave} sx={{ px: 3 }}>
            Back to menu
          </Button>
        </Box>
      </Box>
    );
  }

  return (
    <>
      <LoadingOverlay connecting={status === "connecting"} />
      <SessionPanel />
      <Crosshair />
      <TargetCard />
      <TransferChip />
      <NoticeToast />
      <Box sx={{ position: "absolute", left: 16, bottom: 16, zIndex: 100, pointerEvents: "none", display: "flex", flexDirection: "column", gap: 1, alignItems: "flex-start" }}>
        {placing && !isTouch && (
          <Paper sx={panel}>
            <Typography variant="body2">
              <b>Placing {placing.name}</b> · click to place · right-click cancel · wheel resize
              {placing.kind === "model" ? " · Q/E rotate" : " · aim at a wall"}
            </Typography>
          </Paper>
        )}
        {!isTouch && !locked && !inventoryOpen && !placing && (
          <Paper sx={panel}>
            <Typography variant="body2">Click the scene to look around</Typography>
          </Paper>
        )}
        {!isTouch && <Paper sx={{ ...panel, opacity: 0.85 }}>
          <Typography variant="caption" component="div">
            WASD move · Shift sprint · Space jump · V camera · <b>I inventory</b> · Esc free the mouse
          </Typography>
        </Paper>}
      </Box>
      <Box sx={{ position: "absolute", top: 16, right: inventoryOpen && !isTouch ? INVENTORY_WIDTH + 16 : 16, zIndex: 100, display: "flex", gap: 1 }}>
        <Chip
          icon={<InventoryIcon />}
          label="Inventory (I)"
          onClick={() => uiState.set((s) => ({ inventoryOpen: !s.inventoryOpen }))}
          sx={{ bgcolor: "rgba(18,24,24,0.72)", backdropFilter: "blur(6px)" }}
        />
        <Chip label="Leave" onClick={onLeave} sx={{ bgcolor: "rgba(18,24,24,0.72)", backdropFilter: "blur(6px)" }} />
      </Box>
    </>
  );
}

function LoadingOverlay({ connecting }: { connecting: boolean }) {
  const { active, progress } = useProgress();
  if (!connecting && !active) return null;
  return (
    <Box sx={{ position: "absolute", inset: 0, zIndex: 150, display: "grid", placeItems: "center", bgcolor: "background.default" }}>
      <Box sx={{ width: 280, textAlign: "center" }}>
        <Typography gutterBottom>{connecting ? "Connecting…" : "Loading the gallery…"}</Typography>
        <LinearProgress variant={connecting ? "indeterminate" : "determinate"} value={progress} />
      </Box>
    </Box>
  );
}

function SessionPanel() {
  const session = useSession();
  const { room, peers, signalingLost } = useStore(session.state);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(!isTouch);

  const link = room ? `${location.origin}/gallery/${room.id}` : "";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt("Copy the invite link:", link);
    }
  };

  return (
    <Paper sx={{ ...panel, position: "absolute", top: 8, left: 8, zIndex: 100, minWidth: open ? 230 : 0, maxWidth: 320 }}>
      <Typography sx={{ fontWeight: 700 }} onClick={() => isTouch && setOpen((v) => !v)}>
        {room?.name ?? "Gallery"}
        {!open && ` · ${peers.length + 1}`}
      </Typography>
      {open && <>
      {room && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.5 }}>
          <Typography variant="caption" sx={{ fontFamily: "monospace", opacity: 0.8 }}>
            {room.id}
          </Typography>
          <Button size="small" startIcon={<ContentCopyIcon fontSize="small" />} onClick={() => void copy()} sx={{ minWidth: 0, py: 0, px: 1 }}>
            {copied ? "Copied" : "Invite link"}
          </Button>
        </Box>
      )}
      <Typography variant="caption" sx={{ display: "block", mt: 1, opacity: 0.7 }}>
        Visitors ({peers.length + 1}/{room?.maxPlayers ?? "–"})
      </Typography>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, mt: 0.5 }}>
        <Chip size="small" label="You" sx={{ bgcolor: session.look.shirt, color: "#fff", textShadow: "0 0 3px #000" }} />
        {peers.map((p) => (
          <Chip
            key={p.id}
            size="small"
            label={p.link === "connected" ? p.id.slice(0, 4) : p.link === "failed" ? `${p.id.slice(0, 4)} · no direct link` : `${p.id.slice(0, 4)} · connecting`}
            sx={{ bgcolor: p.color, color: "#fff", textShadow: "0 0 3px #000", opacity: p.link === "connected" ? 1 : 0.6 }}
          />
        ))}
      </Box>
      {signalingLost && (
        <Alert severity="warning" sx={{ mt: 1, py: 0 }}>
          Room server unreachable. Current visitors stay connected; nobody new can join.
        </Alert>
      )}
      </>}
    </Paper>
  );
}

function Crosshair() {
  return (
    <Box
      sx={{
        position: "absolute",
        top: "50%",
        left: "50%",
        width: 10,
        height: 10,
        transform: "translate(-50%, -50%)",
        border: "2px solid rgba(255,255,255,0.85)",
        borderRadius: "50%",
        boxShadow: "0 0 0 1px rgba(0,0,0,0.4)",
        pointerEvents: "none",
        zIndex: 101,
      }}
    />
  );
}

function TargetCard() {
  const session = useSession();
  const target = useStore(interactionTarget);
  const objects = useStore(session.world.objects);
  const placing = useStore(placement);
  if (!target || placing) return null;

  let content: React.ReactNode = null;
  if (target.kind === "artwork") {
    const art = artworks.find((a) => a.id === target.id);
    if (art) {
      content = (
        <>
          <Typography sx={{ fontWeight: 700 }}>{art.title}</Typography>
          <Typography variant="body2" sx={{ opacity: 0.8 }}>
            {art.artist}, {art.year}
          </Typography>
          <Typography variant="body2" sx={{ mt: 1 }}>
            {art.description}
          </Typography>
        </>
      );
    }
  } else {
    const obj = objects.find((o) => o.key === target.key);
    if (obj) {
      const mine = obj.owner === session.selfId;
      content = (
        <>
          <Typography sx={{ fontWeight: 700 }}>{obj.asset.name}</Typography>
          <Typography variant="body2" sx={{ opacity: 0.8 }}>
            {mine ? "Yours" : `Brought by ${obj.owner.slice(0, 4)}`}
          </Typography>
          {mine && (
            <Typography variant="caption" sx={{ display: "block", mt: 1, opacity: 0.8 }}>
              <b>F</b> move · <b>X</b> take down
            </Typography>
          )}
        </>
      );
    }
  }
  if (!content) return null;

  return (
    <Paper sx={{ ...panel, position: "absolute", left: "50%", bottom: isTouch ? 210 : 96, transform: "translateX(-50%)", zIndex: 100, width: 420, maxWidth: "90vw", pointerEvents: "none" }}>
      {content}
    </Paper>
  );
}

function TransferChip() {
  const session = useSession();
  const progress = useStore(session.transfers.progress);
  const entries = Object.values(progress);
  if (entries.length === 0) return null;
  const received = entries.reduce((sum, e) => sum + e.received, 0);
  const total = entries.reduce((sum, e) => sum + e.total, 0);
  return (
    <Paper sx={{ ...panel, position: "absolute", right: 16, bottom: 16, zIndex: 100, width: 240 }}>
      <Typography variant="caption">
        Downloading {entries.length} asset{entries.length > 1 ? "s" : ""} from visitors…
      </Typography>
      <LinearProgress variant="determinate" value={total ? (received / total) * 100 : 0} sx={{ mt: 0.5 }} />
    </Paper>
  );
}

function NoticeToast() {
  const notice = useStore(notices);
  return (
    <Snackbar
      key={notice?.id}
      open={notice !== null}
      autoHideDuration={4000}
      onClose={() => notices.set(null)}
      anchorOrigin={{ vertical: "top", horizontal: "center" }}
    >
      <Alert severity="warning" onClose={() => notices.set(null)}>
        {notice?.text}
      </Alert>
    </Snackbar>
  );
}
