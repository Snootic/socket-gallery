export interface Room {
  id: string;
  name: string;

  host: string;
  players: string[];
  maxPlayers: number;
  createdAt: number;
}

export interface RoomSummary {
  id: string;
  name: string;
  playerCount: number;
  maxPlayers: number;
}

export interface IceCandidateInit {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

export type SignalData =
  | { kind: "offer"; sdp: string }
  | { kind: "answer"; sdp: string }
  | { kind: "candidate"; candidate: IceCandidateInit | null };

export type RoomError = "not-found" | "full" | "invalid" | "already-joined" | "server-error";

export type CreateRoomResult =
  | { ok: true; you: string; room: Room }
  | { ok: false; error: RoomError };

export type JoinRoomResult =
  | { ok: true; you: string; room: Room; peers: string[] }
  | { ok: false; error: RoomError };

export interface ClientToServerEvents {
  "create-room": (req: { name: string }, ack: (res: CreateRoomResult) => void) => void;
  "join-room": (req: { roomId: string }, ack: (res: JoinRoomResult) => void) => void;
  signal: (msg: { to: string; data: SignalData }) => void;
}

export interface ServerToClientEvents {
  "peer-joined": (msg: { peerId: string; room: Room }) => void;
  "peer-left": (msg: { peerId: string; room: Room }) => void;
  signal: (msg: { from: string; data: SignalData }) => void;
}
