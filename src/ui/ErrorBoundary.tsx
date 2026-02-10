import { Component, type ReactNode } from "react";
import { Box, Button, Typography } from "@mui/material";

interface Props {
  children: ReactNode;
  onBack: () => void;
}

export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center", p: 3 }}>
        <Box>
          <Typography variant="h5" gutterBottom>
            The gallery crashed
          </Typography>
          <Typography sx={{ opacity: 0.75, mb: 2 }}>{this.state.error.message}</Typography>
          <Button variant="contained" onClick={this.props.onBack} sx={{ px: 3 }}>
            Back to menu
          </Button>
        </Box>
      </Box>
    );
  }
}
