export interface CacheEntry<T> {
  value: T;
  fetchedAtMs: number;
  expiresAtMs: number;
  staleUntilMs: number;
}

export interface CacheLookup<T> {
  hit: boolean;
  stale: boolean;
  value?: T;
  fetchedAtMs?: number;
}

/**
 * Bounded LRU + TTL cache with stale-while-error fallback.
 * Never fabricates empty/zero values on upstream rate limits (429).
 */
export class BoundedTtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();

  constructor(private readonly maxEntries = 500) {}

  get(key: string, now = Date.now()): CacheLookup<T> {
    const entry = this.store.get(key);
    if (!entry) return { hit: false, stale: false };

    // Refresh insertion order for LRU eviction.
    this.store.delete(key);
    this.store.set(key, entry);

    if (now <= entry.expiresAtMs) {
      return { hit: true, stale: false, value: entry.value, fetchedAtMs: entry.fetchedAtMs };
    }
    if (now <= entry.staleUntilMs) {
      return { hit: true, stale: true, value: entry.value, fetchedAtMs: entry.fetchedAtMs };
    }
    this.store.delete(key);
    return { hit: false, stale: false };
  }

  set(key: string, value: T, ttlMs: number, staleMaxAgeMs = 10 * 60_000, now = Date.now()): void {
    if (this.store.has(key)) this.store.delete(key);
    while (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest === undefined) break;
      this.store.delete(oldest);
    }
    this.store.set(key, {
      value,
      fetchedAtMs: now,
      expiresAtMs: now + Math.max(0, ttlMs),
      staleUntilMs: now + Math.max(ttlMs, staleMaxAgeMs),
    });
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

/**
 * Sliding-window rate limiter to protect public CoinGecko / GeckoTerminal quotas.
 */
export class SlidingWindowRateLimiter {
  private timestamps: number[] = [];

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  tryAcquire(now = Date.now()): { allowed: boolean; retryAfterMs: number; remaining: number } {
    const cutoff = now - this.windowMs;
    this.timestamps = this.timestamps.filter((ts) => ts > cutoff);

    if (this.timestamps.length >= this.maxRequests) {
      const oldest = this.timestamps[0];
      const retryAfterMs = Math.max(1, oldest + this.windowMs - now);
      return { allowed: false, retryAfterMs, remaining: 0 };
    }

    this.timestamps.push(now);
    return {
      allowed: true,
      retryAfterMs: 0,
      remaining: Math.max(0, this.maxRequests - this.timestamps.length),
    };
  }

  remaining(now = Date.now()): number {
    const cutoff = now - this.windowMs;
    this.timestamps = this.timestamps.filter((ts) => ts > cutoff);
    return Math.max(0, this.maxRequests - this.timestamps.length);
  }
}
