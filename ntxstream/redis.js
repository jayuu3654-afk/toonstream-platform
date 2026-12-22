import { createClient } from "redis";

export const redis = createClient({
  url: process.env.REDIS_URL || "redis://localhost:6379",
  socket: {
    reconnectStrategy: false,
    connectTimeout: 2000
  }
});

let redisReady = false;

redis.on("ready", () => {
  redisReady = true;
});

redis.on("end", () => {
  redisReady = false;
});

redis.on("error", (err) => {
  redisReady = false;
  console.warn("[Redis] Unavailable, falling back to in-memory cache:", err.message || err);
});

export function isRedisReady() {
  return redisReady && redis.isOpen;
}

try {
  await redis.connect();
} catch (err) {
  console.warn("[Redis] Could not connect at startup, using in-memory cache.");
}