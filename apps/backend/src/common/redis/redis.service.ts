import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService extends Redis implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);

  constructor(private readonly configService: ConfigService) {
    super(configService.get<string>('REDIS_URL', 'redis://localhost:6379'), {
      retryStrategy: (times: number) => {
        const delay = Math.min(times * 200, 3000);
        this.logger.warn(`Redis reconnecting... attempt #${times}, delay ${delay}ms`);
        return delay;
      },
      maxRetriesPerRequest: 3,
      // Disable ready check: when Redis has requirepass, the ready check
      // sends INFO before AUTH completes, causing NOAUTH errors.
      // ioredis handles AUTH automatically via the URL password.
      enableReadyCheck: false,
      lazyConnect: false,
    });

    super.on('connect', () => {
      this.logger.log('Connected to Redis');
    });

    super.on('error', (err: Error) => {
      this.logger.error(`Redis connection error: ${err.message}`);
    });

    super.on('close', () => {
      this.logger.warn('Redis connection closed');
    });
  }

  async onModuleDestroy(): Promise<void> {
    this.logger.log('Disconnecting from Redis...');
    await super.quit();
  }

  /**
   * Set a value with TTL (seconds).
   * Returns 'OK' if successful.
   */
  async setWithTTL(key: string, value: string, ttlSeconds: number): Promise<'OK'> {
    return super.setex(key, ttlSeconds, value);
  }

  /**
   * Get a value by key.
   * Returns null if key does not exist.
   */
  async getValue(key: string): Promise<string | null> {
    return super.get(key);
  }

  /**
   * Delete one or more keys.
   * Returns the number of keys removed.
   */
  async deleteKeys(...keys: string[]): Promise<number> {
    if (keys.length === 0) return 0;
    return super.del(keys);
  }

  /**
   * Check if a key exists.
   * Returns 1 if exists, 0 otherwise.
   */
  async keyExists(key: string): Promise<number> {
    return super.exists(key);
  }

  /**
   * Set a JSON-serializable value with TTL.
   */
  async setJSON<T>(key: string, value: T, ttlSeconds: number): Promise<'OK'> {
    return this.setWithTTL(key, JSON.stringify(value), ttlSeconds);
  }

  /**
   * Get a value and parse as JSON.
   * Returns null if key does not exist or parse fails.
   */
  async getJSON<T>(key: string): Promise<T | null> {
    const raw = await this.getValue(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      this.logger.warn(`Failed to parse JSON for key: ${key}`);
      return null;
    }
  }
}
