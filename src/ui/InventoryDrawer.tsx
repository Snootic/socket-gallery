import { useEffect, useRef } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Drawer,
  IconButton,
  Tooltip,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DeleteIcon from "@mui/icons-material/DeleteOutline";
import ImageIcon from "@mui/icons-material/ImageOutlined";
import UploadIcon from "@mui/icons-material/UploadFile";
import ViewInArIcon from "@mui/icons-material/ViewInAr";
import { ACCEPT_ATTRIBUTE, formatBytes } from "../assets/format";
import { inventory, type InventoryItem } from "../assets/inventory";
import { isTouch } from "../lib/device";
import { LIMITS } from "../constants/world";
import { uiState } from "../input/input";
import { useStore } from "../lib/store";
import { useSession } from "../net/sessionContext";
import { startPlacingItem } from "../world/placement";
import { useObjectUrl } from "./useObjectUrl";

export const INVENTORY_WIDTH = 360;

export function InventoryDrawer() {
  const session = useSession();
  const { inventoryOpen } = useStore(uiState);
  const { items, busy, error, loaded } = useStore(inventory.state);
  const objects = useStore(session.world.objects);
  const { selfId } = useStore(session.state);
  const fileInput = useRef<HTMLInputElement>(null);

  const placedHere = objects.filter((o) => o.owner === selfId);

  useEffect(() => {
    if (inventoryOpen) void inventory.load();
  }, [inventoryOpen]);

  const onFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) await inventory.importFile(file);
    if (fileInput.current) fileInput.current.value = "";
  };

  const place = (item: InventoryItem) => {
    startPlacingItem(item);
    uiState.set({ inventoryOpen: false });

    if (!isTouch) void document.querySelector("canvas")?.requestPointerLock?.()?.catch?.(() => {});
  };

  return (
    <Drawer
      anchor="right"
      variant="persistent"
      open={inventoryOpen}
      slotProps={{ paper: { sx: { width: INVENTORY_WIDTH, maxWidth: "100vw", zIndex: 1300, bgcolor: "rgba(18,24,24,0.92)", backdropFilter: "blur(8px)" } } }}
    >
      <Box sx={{ p: 2, display: "flex", flexDirection: "column", gap: 1.5, height: "100%" }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Typography variant="h6">Inventory</Typography>
          <IconButton onClick={() => uiState.set({ inventoryOpen: false })} aria-label="Close inventory">
            <CloseIcon />
          </IconButton>
        </Box>

        <Typography variant="body2" sx={{ opacity: 0.75 }}>
          Your library lives in this browser only. When you place an item, the other visitors download it directly from you and
          forget it when they leave.
        </Typography>

        <Button
          variant="contained"
          startIcon={busy ? <CircularProgress size={16} /> : <UploadIcon />}
          disabled={busy}
          onClick={() => fileInput.current?.click()}
          sx={{ py: 1 }}
        >
          Import .glb or image
        </Button>
        <input ref={fileInput} type="file" accept={ACCEPT_ATTRIBUTE} multiple hidden onChange={(e) => void onFiles(e.target.files)} />

        {error && (
          <Alert severity="error" onClose={() => inventory.dismissError()}>
            {error}
          </Alert>
        )}

        <Typography variant="caption" sx={{ opacity: 0.7 }}>
          In this room: {placedHere.length} / {LIMITS.maxObjectsPerPeer} · Up to {LIMITS.maxAssetBytes / 1024 / 1024} MB per file
        </Typography>

        <Box sx={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 1 }}>
          {loaded && items.length === 0 && (
            <Typography variant="body2" sx={{ opacity: 0.6, textAlign: "center", mt: 4 }}>
              Nothing here yet. Import a model or a picture to get started.
            </Typography>
          )}
          {items.map((item) => (
            <ItemRow key={item.id} item={item} onPlace={() => place(item)} />
          ))}
        </Box>
      </Box>
    </Drawer>
  );
}

function ItemRow({ item, onPlace }: { item: InventoryItem; onPlace: () => void }) {
  const url = useObjectUrl(item.kind === "image" ? item.blob : null);
  return (
    <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", p: 1, borderRadius: 2, bgcolor: "rgba(255,255,255,0.06)" }}>
      <Box
        sx={{
          width: 56,
          height: 56,
          borderRadius: 1.5,
          flexShrink: 0,
          display: "grid",
          placeItems: "center",
          bgcolor: "rgba(0,0,0,0.35)",
          overflow: "hidden",
        }}
      >
        {item.kind === "image" ? (
          url ? <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <ImageIcon />
        ) : (
          <ViewInArIcon />
        )}
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography noWrap title={item.name} sx={{ fontWeight: 600 }}>
          {item.name}
        </Typography>
        <Typography variant="caption" sx={{ opacity: 0.7 }}>
          {item.kind === "model" ? "3D model" : "Picture"} · {formatBytes(item.size)}
        </Typography>
      </Box>
      <Button size="small" variant="contained" onClick={onPlace} sx={{ minWidth: 0, px: 1.5 }}>
        Place
      </Button>
      <Tooltip title="Delete from this browser">
        <IconButton size="small" onClick={() => void inventory.remove(item.id)} aria-label={`Delete ${item.name}`}>
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Box>
  );
}
