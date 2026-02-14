import type React from "react";
import { Box } from "@mui/material";
import { useTheme, type Theme } from "@mui/material/styles";
import type { RoomSummary } from "../../shared/protocol";

type SelectProps = {
  values: RoomSummary[];
  onSelect: (room: RoomSummary) => void;
};

export const GameSelect: React.FC<SelectProps> = ({ values, onSelect }) => {
  const theme = useTheme();
  const styles = getStyles(theme);

  if (values.length === 0) {
    return <Box sx={{ ...styles.option, cursor: "default", opacity: 0.7 }}>No open galleries right now</Box>;
  }

  return (
    <Box component="div" sx={styles.select}>
      {values.map((room) => (
        <Box
          component="div"
          key={room.id}
          sx={{ ...styles.option, "&:hover": styles.optionHover }}
          onClick={() => onSelect(room)}
        >
          {room.name} [{room.id}] · {room.playerCount}/{room.maxPlayers}
        </Box>
      ))}
    </Box>
  );
};

const getStyles = (theme: Theme) => ({
  select: {
    display: "flex",
    position: "relative",
    flexDirection: "column",
    boxSizing: "border-box",
    width: "100%",
    borderRadius: "8px",
    backgroundColor: theme.palette.input.main,
    maxHeight: "180px",
    overflowY: "auto",
  },
  option: {
    cursor: "pointer",
    backgroundColor: theme.palette.input.main,
    color: theme.palette.text.primary,
    textAlign: "center",
    borderRadius: "8px",
    borderWidth: "2px",
    borderStyle: "solid",
    borderColor: theme.palette.input.main,
    transition: "border-color 0.35s",
    padding: "4px",
    fontSize: "0.85rem",
  },
  optionHover: {
    backgroundColor: theme.palette.input.hover,
    color: theme.palette.text.primary,
    borderColor: theme.palette.success.main,
  },
});
