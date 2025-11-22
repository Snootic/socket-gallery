import { createContext, useContext } from "react";
import type { GallerySession } from "./session";

export const SessionContext = createContext<GallerySession | null>(null);

export function useSession(): GallerySession {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside a SessionContext provider");
  return session;
}
