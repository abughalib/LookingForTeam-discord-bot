/**
 * Lightweight bounded in-memory API cache with:
 * - Per-entry TTL expiration
 * - Oldest-entry eviction at `maxEntries`
 * - In-flight single-flight deduplication (prevents thundering herds)
 * - Stale-on-error fallback (serves last good value if an upstream API hiccups)
 *
 * Used for EDSM & edservertick.de calls so we avoid extra SQLite cleanup overhead
 * while keeping existing SQLite caches for coordinates, traffic, and RavenColonial.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class ApiCache {
  private readonly entries = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(private readonly maxEntries: number = 500) {}

  get<T>(key: string, now: number = Date.now()): { value: T; fresh: boolean } | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    return {
      value: entry.value as T,
      fresh: now < entry.expiresAt,
    };
  }

  set<T>(key: string, value: T, ttlMs: number, now: number = Date.now()): void {
    if (ttlMs <= 0) return;
    if (this.entries.has(key)) {
      this.entries.delete(key);
    } else if (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(key, { value, expiresAt: now + ttlMs });
  }

  /**
   * Returns a fresh cached value, shares an in-flight request if one is already
   * running for `key`, or calls `fetcher()` and caches non-null results.
   * Falls back to a stale cached value if `fetcher()` returns null or throws.
   */
  async getOrFetch<T>(
    key: string,
    ttlMs: number,
    fetcher: () => Promise<T | null>,
    now: number = Date.now(),
  ): Promise<T | null> {
    const existing = this.get<T>(key, now);
    if (existing?.fresh) {
      return existing.value;
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return (await pending) as T | null;
    }

    const promise = (async () => {
      try {
        const freshValue = await fetcher();
        if (freshValue !== null && freshValue !== undefined) {
          this.set(key, freshValue, ttlMs, now);
          return freshValue;
        }
        return existing ? existing.value : null;
      } catch (error) {
        console.warn(`[ApiCache] Fetch failed for "${key}", checking stale fallback:`, error);
        return existing ? existing.value : null;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  clear(): void {
    this.entries.clear();
    this.inFlight.clear();
  }

  get size(): number {
    return this.entries.size;
  }
}

export const sharedApiCache = new ApiCache(600);
