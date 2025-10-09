import { randomBytes } from "node:crypto";
import type { Room, RoomError, RoomSummary } from "../../../../shared/protocol";
import { RoomRepository } from "../repository/room.repository";

export const ROOM_ID_PATTERN = /^[A-Za-z0-9_-]{6,32}$/;
const MAX_NAME_LENGTH = 40;

export class RoomService {
  constructor(
    private readonly repository: RoomRepository,
    private readonly maxPlayers: number,
  ) {}

  list(): Promise<RoomSummary[]> {
    return this.repository.list();
  }

  clearAll(): Promise<void> {
    return this.repository.clearAll();
  }

  async create(rawName: unknown, hostId: string): Promise<Room> {
    const name =
      (typeof rawName === "string" ? rawName.trim().slice(0, MAX_NAME_LENGTH) : "") || "Gallery";

    for (let attempt = 0; attempt < 5; attempt++) {
      const id = randomBytes(9).toString("base64url");
      if (await this.repository.create(id, name, hostId, this.maxPlayers)) {
        return (await this.repository.get(id))!;
      }
    }
    throw new Error("could not allocate a room id");
  }

  async join(roomId: unknown, socketId: string): Promise<{ room: Room } | { error: RoomError }> {
    if (typeof roomId !== "string" || !ROOM_ID_PATTERN.test(roomId)) return { error: "invalid" };
    const result = await this.repository.join(roomId, socketId);
    if (result !== "ok") return { error: result };
    const room = await this.repository.get(roomId);
    return room ? { room } : { error: "not-found" };
  }

  async leave(socketId: string): Promise<{ roomId: string; room: Room | null } | null> {
    const left = await this.repository.leave(socketId);
    if (!left) return null;
    return {
      roomId: left.roomId,
      room: left.remaining > 0 ? await this.repository.get(left.roomId) : null,
    };
  }
}
