import http from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SignalData,
} from "../../../shared/protocol";
import { RoomService } from "../rooms/service/room.service";

interface SocketData {
  roomId?: string;
}

type GallerySocket = Socket<ClientToServerEvents, ServerToClientEvents, object, SocketData>;

const MAX_SDP_LENGTH = 32_000;
const MAX_CANDIDATE_LENGTH = 2_000;

function isSignalData(data: unknown): data is SignalData {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Record<string, unknown>;
  if (d.kind === "offer" || d.kind === "answer") {
    return typeof d.sdp === "string" && d.sdp.length <= MAX_SDP_LENGTH;
  }
  if (d.kind === "candidate") {
    if (d.candidate === null) return true;
    const c = d.candidate as Record<string, unknown> | undefined;
    return typeof c === "object" && c !== null && typeof c.candidate === "string" && c.candidate.length <= MAX_CANDIDATE_LENGTH;
  }
  return false;
}

export class IOServer {
  private readonly io: SocketIOServer<ClientToServerEvents, ServerToClientEvents, object, SocketData>;

  constructor(
    server: http.Server,
    private readonly rooms: RoomService,
    origins: string[] | true,
  ) {
    this.io = new SocketIOServer(server, {
      cors: { origin: origins },
      maxHttpBufferSize: 64 * 1024,
    });
  }

  init() {
    this.io.on("connection", (socket) => {
      socket.on("create-room", async (req, ack) => {
        if (typeof ack !== "function") return;
        if (socket.data.roomId) return ack({ ok: false, error: "already-joined" });
        try {
          const room = await this.rooms.create(req?.name, socket.id);
          socket.data.roomId = room.id;
          await socket.join(room.id);
          ack({ ok: true, you: socket.id, room });
          if (!socket.connected) await this.leave(socket);
        } catch (err) {
          console.error("create-room failed", err);
          ack({ ok: false, error: "server-error" });
        }
      });

      socket.on("join-room", async (req, ack) => {
        if (typeof ack !== "function") return;
        if (socket.data.roomId) return ack({ ok: false, error: "already-joined" });
        try {
          const result = await this.rooms.join(req?.roomId, socket.id);
          if ("error" in result) return ack({ ok: false, error: result.error });

          const { room } = result;
          socket.data.roomId = room.id;
          await socket.join(room.id);
          socket.to(room.id).emit("peer-joined", { peerId: socket.id, room });
          ack({
            ok: true,
            you: socket.id,
            room,
            peers: room.players.filter((id) => id !== socket.id),
          });

          if (!socket.connected) await this.leave(socket);
        } catch (err) {
          console.error("join-room failed", err);
          ack({ ok: false, error: "server-error" });
        }
      });

      socket.on("signal", (msg) => {
        const roomId = socket.data.roomId;
        if (!roomId || typeof msg?.to !== "string" || !isSignalData(msg.data)) return;
        const target = this.io.sockets.sockets.get(msg.to);

        if (!target || target.data.roomId !== roomId) return;
        target.emit("signal", { from: socket.id, data: msg.data });
      });

      socket.on("disconnect", () => {
        void this.leave(socket);
      });
    });
  }

  close() {
    return this.io.close();
  }

  private async leave(socket: GallerySocket) {
    try {
      socket.data.roomId = undefined;
      const left = await this.rooms.leave(socket.id);
      if (left?.room) {
        this.io.to(left.roomId).emit("peer-left", { peerId: socket.id, room: left.room });
      }
    } catch (err) {
      console.error("leave failed", err);
    }
  }
}
