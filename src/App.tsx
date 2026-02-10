import { lazy, Suspense } from "react";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { createBrowserRouter, Outlet, RouterProvider } from "react-router-dom";
import { theme } from "./constants/theme";
import MainMenu from "./pages/mainMenu";

const Gallery = lazy(() => import("./pages/gallery"));

const router = createBrowserRouter([
  {
    element: (
      <Suspense fallback={null}>
        <Outlet />
      </Suspense>
    ),
    children: [
      { path: "/", element: <MainMenu /> },
      { path: "/gallery/:roomId?", element: <Gallery /> },
    ],
  },
]);

function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <RouterProvider router={router} />
    </ThemeProvider>
  );
}

export default App;
