import Redis from "ioredis";

const isDev = process.env.NODE_ENV === "development";

export const PORT = Number(process.env.PORT ?? 3001);

export const CORS_ORIGINS: string[] | true = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean)
  : isDev
    ? true
    : ["https://gallery.coisas-mais-estranhas.com.br"];

export const MAX_PLAYERS = Number(process.env.MAX_PLAYERS ?? 8);

export function createRedis(): Redis {
  if (process.env.REDIS_URL) return new Redis(process.env.REDIS_URL);
  return new Redis({
    host: process.env.REDIS_HOST ?? "127.0.0.1",
    port: Number(process.env.REDIS_PORT ?? 6379),
    username: process.env.REDIS_USERNAME,
    password: process.env.REDIS_PASSWORD,
  });
}
