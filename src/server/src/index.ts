import http from "node:http";
import cors from "cors";
import express from "express";
import { CORS_ORIGINS, MAX_PLAYERS, PORT, createRedis } from "./config";
import { IOServer } from "./io/handleIoConnections";
import { RoomRepository } from "./rooms/repository/room.repository";
import { RoomService } from "./rooms/service/room.service";

async function main() {
  const redis = createRedis();
  const repository = new RoomRepository(redis);
  const roomService = new RoomService(repository, MAX_PLAYERS);
  await roomService.clearAll();

  const app = express();
  const server = http.createServer(app);
  const io = new IOServer(server, roomService, CORS_ORIGINS);
  io.init();

  app.use(cors({ origin: CORS_ORIGINS }));

  app.get("/rooms", async (_req, res) => {
    try {
      res.json(await roomService.list());
    } catch (err) {
      console.error("list rooms failed", err);
      res.status(500).json({ error: "server-error" });
    }
  });

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  server.listen(PORT, () => console.log(`Signaling server is running on port ${PORT}`));

  const shutdown = async () => {
    await io.close();
    redis.disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
