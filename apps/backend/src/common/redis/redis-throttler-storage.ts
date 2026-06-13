import { Injectable, Logger } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import { RedisService } from './redis.service';

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly fallbackMap = new Map<string, { hits: number; expiresAt: number; blockedUntil: number }>();

  constructor(private readonly redis: RedisService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    try {
      return await this.redisIncrement(key, ttl, limit, blockDuration, throttlerName);
    } catch (error) {
      this.logger.warn(`Redis unavailable for throttling, using in-memory fallback: ${(error as Error).message}`);
      return this.memoryIncrement(key, ttl, limit, blockDuration, throttlerName);
    }
  }

  private async redisIncrement(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const redisKey = `throttle:${throttlerName}:${key}`;
    const blockedKey = `throttle:${throttlerName}:blocked:${key}`;

    // Check if currently blocked
    const blocked = await this.redis.get(blockedKey);
    if (blocked) {
      const ttl = await this.redis.ttl(blockedKey);
      return {
        totalHits: limit + 1,
        timeToExpire: 0,
        isBlocked: true,
        timeToBlockExpire: Math.max(0, ttl),
      };
    }

    // Increment the counter
    const totalHits = await this.redis.incr(redisKey);

    let timeToExpire = 0;
    if (totalHits === 1) {
      // First request — set TTL
      await this.redis.expire(redisKey, ttl);
      timeToExpire = ttl;
    } else {
      timeToExpire = await this.redis.ttl(redisKey);
      if (timeToExpire < 0) timeToExpire = 0;
    }

    let isBlocked = false;
    let timeToBlockExpire = 0;

    if (totalHits > limit && blockDuration > 0) {
      // Block the key
      await this.redis.setex(blockedKey, blockDuration, '1');
      isBlocked = true;
      timeToBlockExpire = blockDuration;
    }

    return {
      totalHits,
      timeToExpire: Math.max(0, timeToExpire),
      isBlocked,
      timeToBlockExpire: isBlocked ? blockDuration : 0,
    };
  }

  private memoryIncrement(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): ThrottlerStorageRecord {
    const now = Date.now();
    const mapKey = `${throttlerName}:${key}`;
    const blockedMapKey = `${throttlerName}:blocked:${key}`;

    // Check if currently blocked
    const blockedEntry = this.fallbackMap.get(blockedMapKey);
    if (blockedEntry && blockedEntry.blockedUntil > now) {
      return {
        totalHits: limit + 1,
        timeToExpire: 0,
        isBlocked: true,
        timeToBlockExpire: Math.max(0, Math.ceil((blockedEntry.blockedUntil - now) / 1000)),
      };
    }

    // Clean expired entries periodically
    this.cleanExpiredEntries(now);

    // Get or create counter entry
    let entry = this.fallbackMap.get(mapKey);
    if (!entry || entry.expiresAt <= now) {
      entry = { hits: 1, expiresAt: now + ttl * 1000, blockedUntil: 0 };
      this.fallbackMap.set(mapKey, entry);
    } else {
      entry.hits++;
    }

    const timeToExpire = Math.max(0, Math.ceil((entry.expiresAt - now) / 1000));
    let isBlocked = false;
    let timeToBlockExpire = 0;

    if (entry.hits > limit && blockDuration > 0) {
      this.fallbackMap.set(blockedMapKey, {
        hits: 0,
        expiresAt: now + blockDuration * 1000,
        blockedUntil: now + blockDuration * 1000,
      });
      isBlocked = true;
      timeToBlockExpire = blockDuration;
    }

    return {
      totalHits: entry.hits,
      timeToExpire,
      isBlocked,
      timeToBlockExpire,
    };
  }

  private cleanExpiredEntries(now: number): void {
    for (const [key, entry] of this.fallbackMap.entries()) {
      if (entry.expiresAt <= now || entry.blockedUntil <= now) {
        this.fallbackMap.delete(key);
      }
    }
  }
}
