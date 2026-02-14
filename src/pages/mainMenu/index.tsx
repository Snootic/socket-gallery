import React, { useEffect, useState } from "react";
import { Button, InputBase, Box } from "@mui/material";
import { useTheme, type Theme } from "@mui/material/styles";
import { useNavigate } from "react-router-dom";
import { GameSelect } from "../../components/gameSelect";
import { signalingServer } from "../../constants/server";
import type { RoomSummary } from "../../shared/protocol";

const ROOM_REFRESH_MS = 5000;

export default function MainMenu() {
  const [showRooms, setShowRooms] = useState(false);
  const [code, setCode] = useState("");
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const navigate = useNavigate();

  const theme = useTheme();
  const styles = getStyles(theme);

  useEffect(() => {
    if (!showRooms) return;
    let live = true;
    const load = () =>
      fetch(`${signalingServer}/rooms`)
        .then((res) => res.json())
        .then((data) => live && setRooms(Array.isArray(data) ? data : []))
        .catch(() => live && setRooms([]));
    void load();
    const timer = setInterval(load, ROOM_REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [showRooms]);

  const join = (input: string) => {
    const id = input.trim().split("/").filter(Boolean).pop();
    if (id) navigate(`/gallery/${encodeURIComponent(id)}`);
  };

  return (
    <Box component="main" sx={styles.main}>
      <Box component="div" sx={styles.menu}>
        <Button variant="contained" onClick={() => navigate("/gallery")} sx={{ width: "50%" }}>
          Host a Gallery
        </Button>
        <Button variant="contained" onClick={() => setShowRooms((v) => !v)} sx={{ width: "50%" }}>
          Join a Gallery
        </Button>
        {showRooms && (
          <Box component="div" sx={{ display: "flex", flexDirection: "column", width: "70%", gap: "5px" }}>
            <Box component="div" sx={{ display: "flex", flexDirection: "row", gap: 1 }}>
              <InputBase
                placeholder="Gallery code or link"
                value={code}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCode(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && join(code)}
              />
              <Button variant="contained" onClick={() => join(code)} sx={{ width: "35%" }}>
                Join
              </Button>
            </Box>
            <GameSelect values={rooms} onSelect={(room) => join(room.id)} />
          </Box>
        )}
      </Box>
    </Box>
  );
}

const getStyles = (theme: Theme) => ({
  menu: {
    width: "400px",
    minHeight: "400px",
    flexDirection: "column",
    borderRadius: "8px",
    border: "1px solid #00dfae",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: `linear-gradient(160deg, ${theme.palette.background.paper} 20%, ${theme.palette.green.dark} 90%)`,
    backdropFilter: "blur(100px)",
    gap: "10px",
    padding: "16px 0",
  },
  main: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "100vh",
  },
});
