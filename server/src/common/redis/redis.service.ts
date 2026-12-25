import { Injectable, Logger } from '@nestjs/common';

interface CacheEntry {
  value: string;
  /** Epoch ms when the entry expires, or null for "no TTL". */
  expiresAt: number | null;
}

interface SetOptions {
  /** Time to live in seconds, mirroring the old Redis `EX` option. */
  ex?: number;
}

/**
 * In-memory replacement for the Upstash Redis client.
 *
 * Keeps the small surface the codebase actually used (`get` / `set` / `del`
 * plus the `getCached` / `setCached` JSON helpers) so callers in auth,
 * admin, player, news, quest and achievements do not change. Values are
 * stored as strings exactly like Redis did (JSON for `setCached`), expiry
 * is lazy: an entry is dropped on first access after its TTL. There is no
 * startup `ping` and no external service to be unavailable.
 *
 * Note: this is per-process memory — fine for local/community runs, not a
 * shared cache across server instances.
 */
@Injectable()
export class RedisService {
  private readonly logger = new Logger(RedisService.name);
  private readonly store = new Map<string, CacheEntry>();

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return null;

    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }

    return entry.value as unknown as T;
  }

  async set(
    key: string,
    value: unknown,
    options: SetOptions = {},
  ): Promise<string> {
    this.store.set(key, {
      value: typeof value === 'string' ? value : String(value),
      expiresAt:
        options.ex !== undefined ? Date.now() + options.ex * 1000 : null,
    });
    return 'OK';
  }

  async del(key: string): Promise<number> {
    return this.store.delete(key) ? 1 : 0;
  }

  /**
   * Reads a value stored by `setCached` (raw `get` of a non-JSON string is
   * a miss, like a broken cache entry used to be).
   */
  async getCached<T>(key: string): Promise<T | null> {
    const raw = await this.get<string>(key);
    if (raw === null) return null;

    try {
      return JSON.parse(raw) as T;
    } catch {
      this.logger.warn(`Cache read failed for ${key}: invalid JSON`);
      return null;
    }
  }

  /** Stores a value for `getCached` as JSON with a TTL in seconds. */
  async setCached(
    key: string,
    value: unknown,
    ttlSeconds: number,
  ): Promise<void> {
    await this.set(key, JSON.stringify(value), { ex: ttlSeconds });
  }
}
