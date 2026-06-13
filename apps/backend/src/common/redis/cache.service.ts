import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from './redis.service';

// ─── Cache Key Builders ───

export const CacheKeys = {
  userSession: (refreshToken: string) => `session:${refreshToken}`,
  userProfile: (userId: string) => `user:${userId}`,
  conversation: (convId: string) => `conv:${convId}`,
  conversationMembers: (convId: string) => `conv:${convId}:members`,
  unreadCount: (userId: string, convId: string) => `unread:${userId}:${convId}`,
  rateLimit: (action: string, userId: string) => `ratelimit:${action}:${userId}`,
  idempotency: (key: string) => `idempotent:${key}`,
};

// ─── TTL Constants (seconds) ───

export const CacheTTL = {
  USER_SESSION: 30 * 24 * 60 * 60,       // 30 days
  USER_PROFILE: 60 * 60,                  // 1 hour
  CONVERSATION: 60 * 60,                  // 1 hour
  CONVERSATION_MEMBERS: 30 * 60,          // 30 minutes
  UNREAD_COUNT: 5 * 60,                   // 5 minutes
  IDEMPOTENCY: 24 * 60 * 60,              // 24 hours
};

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(private readonly redis: RedisService) {}

  // ─── User Session ───

  async cacheUserSession(refreshToken: string, sessionData: Record<string, unknown>): Promise<void> {
    const key = CacheKeys.userSession(refreshToken);
    await this.redis.setJSON(key, sessionData, CacheTTL.USER_SESSION);
  }

  async getUserSession(refreshToken: string): Promise<Record<string, unknown> | null> {
    const key = CacheKeys.userSession(refreshToken);
    return this.redis.getJSON<Record<string, unknown>>(key);
  }

  async invalidateUserSession(refreshToken: string): Promise<void> {
    const key = CacheKeys.userSession(refreshToken);
    await this.redis.deleteKeys(key);
  }

  // ─── User Profile ───

  async cacheUserProfile(userId: string, profileData: Record<string, unknown>): Promise<void> {
    const key = CacheKeys.userProfile(userId);
    await this.redis.setJSON(key, profileData, CacheTTL.USER_PROFILE);
  }

  async getUserProfile(userId: string): Promise<Record<string, unknown> | null> {
    const key = CacheKeys.userProfile(userId);
    return this.redis.getJSON<Record<string, unknown>>(key);
  }

  async invalidateUserProfile(userId: string): Promise<void> {
    const key = CacheKeys.userProfile(userId);
    await this.redis.deleteKeys(key);
  }

  // ─── Conversation ───

  async cacheConversation(convId: string, convData: Record<string, unknown>): Promise<void> {
    const key = CacheKeys.conversation(convId);
    await this.redis.setJSON(key, convData, CacheTTL.CONVERSATION);
  }

  async getConversation(convId: string): Promise<Record<string, unknown> | null> {
    const key = CacheKeys.conversation(convId);
    return this.redis.getJSON<Record<string, unknown>>(key);
  }

  async invalidateConversation(convId: string): Promise<void> {
    const key = CacheKeys.conversation(convId);
    await this.redis.deleteKeys(key);
  }

  // ─── Conversation Members ───

  async cacheConversationMembers(convId: string, members: unknown[]): Promise<void> {
    const key = CacheKeys.conversationMembers(convId);
    await this.redis.setJSON(key, members, CacheTTL.CONVERSATION_MEMBERS);
  }

  async getConversationMembers(convId: string): Promise<unknown[] | null> {
    const key = CacheKeys.conversationMembers(convId);
    return this.redis.getJSON<unknown[]>(key);
  }

  async invalidateConversationMembers(convId: string): Promise<void> {
    const key = CacheKeys.conversationMembers(convId);
    await this.redis.deleteKeys(key);
  }

  // ─── Unread Count ───

  async cacheUnreadCount(userId: string, convId: string, count: number): Promise<void> {
    const key = CacheKeys.unreadCount(userId, convId);
    await this.redis.setJSON(key, count, CacheTTL.UNREAD_COUNT);
  }

  async getUnreadCount(userId: string, convId: string): Promise<number | null> {
    const key = CacheKeys.unreadCount(userId, convId);
    return this.redis.getJSON<number>(key);
  }

  async invalidateUnreadCount(userId: string, convId: string): Promise<void> {
    const key = CacheKeys.unreadCount(userId, convId);
    await this.redis.deleteKeys(key);
  }

  // ─── Rate Limiting ───

  /**
   * Check if an action is rate limited.
   * Uses Redis INCR + EXPIRE for sliding window.
   * Returns true if rate limited (limit exceeded).
   */
  async isRateLimited(action: string, identifier: string, limit: number, windowSeconds: number): Promise<boolean> {
    const key = CacheKeys.rateLimit(action, identifier);
    const current = await this.redis.incr(key);
    if (current === 1) {
      // First request in this window — set expiry
      await this.redis.expire(key, windowSeconds);
    }
    return current > limit;
  }

  // ─── Idempotency ───

  /**
   * Check if a request with the given idempotency key has already been processed.
   * Returns true if the key already exists (duplicate).
   */
  async isDuplicateRequest(idempotencyKey: string): Promise<boolean> {
    const key = CacheKeys.idempotency(idempotencyKey);
    const exists = await this.redis.setnx(key, '1');
    if (exists === 1) {
      // First time — set TTL
      await this.redis.expire(key, CacheTTL.IDEMPOTENCY);
      return false;
    }
    return true;
  }

  // ─── Generic ───

  /**
   * Generic cache-aside pattern.
   * If cached, return cached value.
   * If not cached, call fetchFn to get the data, cache it, then return.
   */
  async getOrSet<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttlSeconds: number,
  ): Promise<T> {
    const cached = await this.redis.getJSON<T>(key);
    if (cached !== null) return cached;

    const value = await fetchFn();
    await this.redis.setJSON(key, value, ttlSeconds);
    return value;
  }
}
