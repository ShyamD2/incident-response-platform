import { createClient } from 'redis';
import { EventEmitter } from 'events';

const localEmitter = new EventEmitter();
const memoryCache = new Map<string, string>();

let redisClient: ReturnType<typeof createClient> | null = null;
let isConnected = false;

export async function initRedis() {
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  console.log(`Connecting to Redis at ${redisUrl}...`);
  
  try {
    redisClient = createClient({
      url: redisUrl,
      socket: {
        connectTimeout: 3000,      // give up after 3s instead of hanging
        reconnectStrategy: false   // don't retry forever in the background
      }
    });
    
    redisClient.on('error', (err) => {
      // Don't crash backend on redis error, just log and fallback
      if (isConnected) {
        console.warn('Redis connection lost. Falling back to in-memory mode.', err.message);
        isConnected = false;
      }
    });

    await redisClient.connect();
    isConnected = true;
    console.log('Successfully connected to Redis.');
  } catch (error: any) {
    console.warn(`Redis connection failed (${error.message || error}). NetPulse running with in-memory caching/PubSub.`);
    redisClient = null;
    isConnected = false;
  }
}

export const cache = {
  async get(key: string): Promise<string | null> {
    if (isConnected && redisClient) {
      try {
        return await redisClient.get(key);
      } catch (err) {
        console.error('Redis GET error, using memory fallback:', err);
      }
    }
    return memoryCache.get(key) || null;
  },

  async set(key: string, value: string, expireSeconds?: number): Promise<void> {
    if (isConnected && redisClient) {
      try {
        if (expireSeconds) {
          await redisClient.set(key, value, { EX: expireSeconds });
        } else {
          await redisClient.set(key, value);
        }
        return;
      } catch (err) {
        console.error('Redis SET error, using memory fallback:', err);
      }
    }
    memoryCache.set(key, value);
    if (expireSeconds) {
      setTimeout(() => {
        memoryCache.delete(key);
      }, expireSeconds * 1000);
    }
  },

  async del(key: string): Promise<void> {
    if (isConnected && redisClient) {
      try {
        await redisClient.del(key);
        return;
      } catch (err) {
        console.error('Redis DEL error, using memory fallback:', err);
      }
    }
    memoryCache.delete(key);
  }
};

export const pubsub = {
  async publish(channel: string, message: string): Promise<void> {
    if (isConnected && redisClient) {
      try {
        // We need a separate duplicate client for pub/sub if we use redisClient,
        // but for basic message passing in Socket.io adapter it's managed by socket.io.
        // For our own custom hooks, we can publish/subscribe:
        const pubClient = redisClient.duplicate();
        await pubClient.connect();
        await pubClient.publish(channel, message);
        await pubClient.disconnect();
        return;
      } catch (err) {
        console.error('Redis PUBLISH error, using memory fallback:', err);
      }
    }
    localEmitter.emit(channel, message);
  },

  subscribe(channel: string, callback: (message: string) => void): void {
    if (isConnected && redisClient) {
      try {
        const subClient = redisClient.duplicate();
        subClient.connect().then(() => {
          subClient.subscribe(channel, (message) => {
            callback(message);
          });
        });
        return;
      } catch (err) {
        console.error('Redis SUBSCRIBE error, using memory fallback:', err);
      }
    }
    localEmitter.on(channel, callback);
  }
};

export function isRedisConnected(): boolean {
  return isConnected;
}