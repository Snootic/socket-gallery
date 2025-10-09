import type Redis from "ioredis";
import type { Room, RoomSummary } from "../../../../shared/protocol";

const PREFIX = "gallery:";
const keys = {
  room: (id: string) => `${PREFIX}room:${id}`,
  players: (id: string) => `${PREFIX}room:${id}:players`,
  peer: (socketId: string) => `${PREFIX}peer:${socketId}`,
  index: `${PREFIX}rooms`,
};

const CREATE = `
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
redis.call('HSET', KEYS[1], 'name', ARGV[2], 'host', ARGV[3], 'max', ARGV[4], 'createdAt', ARGV[5])
redis.call('SADD', KEYS[2], ARGV[3])
redis.call('SET', KEYS[3], ARGV[1])
redis.call('SADD', KEYS[4], ARGV[1])
return 1
`;

const JOIN = `
if redis.call('EXISTS', KEYS[1]) == 0 then return 'not-found' end
if redis.call('SCARD', KEYS[2]) >= tonumber(redis.call('HGET', KEYS[1], 'max')) then return 'full' end
redis.call('SADD', KEYS[2], ARGV[2])
redis.call('SET', KEYS[3], ARGV[1])
return 'ok'
`;

const LEAVE = `
redis.call('SREM', KEYS[2], ARGV[2])
redis.call('DEL', KEYS[3])
local left = redis.call('SCARD', KEYS[2])
if left == 0 then
  redis.call('DEL', KEYS[1], KEYS[2])
  redis.call('SREM', KEYS[4], ARGV[1])
  return 0
end
if redis.call('HGET', KEYS[1], 'host') == ARGV[2] then
  redis.call('HSET', KEYS[1], 'host', redis.call('SRANDMEMBER', KEYS[2]))
end
return left
`;

export class RoomRepository {
  constructor(private readonly client: Redis) {}

  async create(roomId: string, name: string, hostId: string, max: number): Promise<boolean> {
    const res = await this.client.eval(
      CREATE,
      4,
      keys.room(roomId),
      keys.players(roomId),
      keys.peer(hostId),
      keys.index,
      roomId,
      name,
      hostId,
      String(max),
      String(Date.now()),
    );
    return res === 1;
  }

  async join(roomId: string, socketId: string): Promise<"ok" | "not-found" | "full"> {
    const res = await this.client.eval(
      JOIN,
      3,
      keys.room(roomId),
      keys.players(roomId),
      keys.peer(socketId),
      roomId,
      socketId,
    );
    return res as "ok" | "not-found" | "full";
  }

  async leave(socketId: string): Promise<{ roomId: string; remaining: number } | null> {
    const roomId = await this.client.get(keys.peer(socketId));
    if (!roomId) return null;
    const remaining = await this.client.eval(
      LEAVE,
      4,
      keys.room(roomId),
      keys.players(roomId),
      keys.peer(socketId),
      keys.index,
      roomId,
      socketId,
    );
    return { roomId, remaining: Number(remaining) };
  }

  async get(roomId: string): Promise<Room | null> {
    const [hash, players] = (await this.client
      .multi()
      .hgetall(keys.room(roomId))
      .smembers(keys.players(roomId))
      .exec())!.map(([, value]) => value) as [Record<string, string>, string[]];

    if (!hash || !hash.name) return null;
    return {
      id: roomId,
      name: hash.name,
      host: hash.host,
      players,
      maxPlayers: Number(hash.max),
      createdAt: Number(hash.createdAt),
    };
  }

  async list(): Promise<RoomSummary[]> {
    const ids = await this.client.smembers(keys.index);
    if (ids.length === 0) return [];
    const pipeline = this.client.pipeline();
    for (const id of ids) {
      pipeline.hmget(keys.room(id), "name", "max");
      pipeline.scard(keys.players(id));
    }
    const results = (await pipeline.exec())!;
    const summaries: RoomSummary[] = [];
    ids.forEach((id, i) => {
      const [name, max] = results[i * 2][1] as [string | null, string | null];
      if (!name) return;
      summaries.push({
        id,
        name,
        maxPlayers: Number(max),
        playerCount: Number(results[i * 2 + 1][1]),
      });
    });
    return summaries;
  }

  async clearAll(): Promise<void> {
    let cursor = "0";
    do {
      const [next, found] = await this.client.scan(cursor, "MATCH", `${PREFIX}*`, "COUNT", 200);
      cursor = next;
      if (found.length > 0) await this.client.del(...found);
    } while (cursor !== "0");
  }
}
