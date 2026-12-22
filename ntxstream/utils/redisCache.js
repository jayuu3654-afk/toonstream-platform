import { redis, isRedisReady } from "../redis.js";

const DEFAULT_TTL = 300;
const memoryCache = new Map();

export async function getOrSetCache(key, callback, ttl = DEFAULT_TTL) {
  if (isRedisReady()) {
    try {
      const cached = await redis.get(key);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch {
      // fall through to callback
    }
  } else {
    const entry = memoryCache.get(key);
    if (entry && entry.expiresAt > Date.now()) {
      return entry.value;
    }
    if (entry) {
      memoryCache.delete(key);
    }
  }

  const data = await callback();

  if (isRedisReady()) {
    try {
      await redis.setEx(key, ttl, JSON.stringify(data));
    } catch {
      // ignore cache write failure
    }
  } else {
    memoryCache.set(key, {
      value: data,
      expiresAt: Date.now() + ttl * 1000
    });
  }

  return data;
}

export async function clearCache(key) {
  memoryCache.delete(key);
  if (isRedisReady()) {
    try {
      await redis.del(key);
    } catch {
      // ignore cache delete failure
    }
  }
}