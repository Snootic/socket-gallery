import { io, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  CreateRoomResult,
  JoinRoomResult,
  Room,
  RoomError,
  ServerToClientEvents,
  SignalData,
} from "../shared/protocol";
import { Emitter } from "../lib/emitter";

const CONNECT_TIMEOUT_MS = 10_000;
const ACK_TIMEOUT_MS = 8_000;

export interface SignalingEvents {
  signal: [from: string, data: SignalData];
  "peer-joined": [peerId: string, room: Room];
  "peer-left": [peerId: string, room: Room];
  disconnect: [];
}

export class RoomRequestError extends Error {
  readonly code: RoomError | "unreachable";
  constructor(code: RoomError | "unreachable") {
    super(ROOM_ERRORS[code]);
    this.code = code;
  }
}

const ROOM_ERRORS: Record<RoomError | "unreachable", string> = {
  "not-found": "This gallery does not exist (anymore).",
  full: "This gallery is full.",
  invalid: "That gallery code is not valid.",
  "already-joined": "Already inside a gallery.",
  "server-error": "The server could not process the request.",
  unreachable: "Could not reach the signaling server.",
};

export class SignalingClient {
  readonly events = new Emitter<SignalingEvents>();
  readonly #socket: Socket<ServerToClientEvents, ClientToServerEvents>;

  constructor(url: string) {
    this.#socket = io(url, { autoConnect: false, reconnection: false });
    this.#socket.on("signal", ({ from, data }) => this.events.emit("signal", from, data));
    this.#socket.on("peer-joined", ({ peerId, room }) => this.events.emit("peer-joined", peerId, room));
    this.#socket.on("peer-left", ({ peerId, room }) => this.events.emit("peer-left", peerId, room));
    this.#socket.on("disconnect", () => this.events.emit("disconnect"));
  }

  #connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = this.#socket;
      const timer = setTimeout(() => fail(), CONNECT_TIMEOUT_MS);
      const cleanup = () => {
        clearTimeout(timer);
        socket.off("connect", onConnect);
        socket.off("connect_error", fail);
      };
      const onConnect = () => {
        cleanup();
        resolve();
      };
      const fail = () => {
        cleanup();
        socket.disconnect();
        reject(new RoomRequestError("unreachable"));
      };
      socket.once("connect", onConnect);
      socket.once("connect_error", fail);
      socket.connect();
    });
  }

  async create(name: string): Promise<Extract<CreateRoomResult, { ok: true }>> {
    await this.#connect();
    const res = await this.#socket.timeout(ACK_TIMEOUT_MS).emitWithAck("create-room", { name }).catch(() => {
      throw new RoomRequestError("unreachable");
    });
    if (!res.ok) throw new RoomRequestError(res.error);
    return res;
  }

  async join(roomId: string): Promise<Extract<JoinRoomResult, { ok: true }>> {
    await this.#connect();
    const res = await this.#socket.timeout(ACK_TIMEOUT_MS).emitWithAck("join-room", { roomId }).catch(() => {
      throw new RoomRequestError("unreachable");
    });
    if (!res.ok) throw new RoomRequestError(res.error);
    return res;
  }

  signal(to: string, data: SignalData): void {
    this.#socket.emit("signal", { to, data });
  }

  close(): void {
    this.events.clear();
    this.#socket.removeAllListeners();
    this.#socket.disconnect();
  }
}
