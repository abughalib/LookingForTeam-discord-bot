/**
 * Lightweight concurrency queue, per-user cooldown, and TTL answer cache
 * so a single CPU-bound Ollama instance never thrashes under parallel /ask calls.
 */

import { AppSettings } from "../settings";

export class QueueFullError extends Error {
  constructor(maxDepth: number) {
    super(
      `The AI is busy handling other requests (queue limit ${maxDepth} reached). Please try again in a moment.`,
    );
    this.name = "QueueFullError";
  }
}

export class CooldownError extends Error {
  readonly retryAfterSeconds: number;
  constructor(retryAfterMs: number) {
    const secs = Math.max(1, Math.ceil(retryAfterMs / 1000));
    super(`Please wait ${secs}s before asking another question.`);
    this.name = "CooldownError";
    this.retryAfterSeconds = secs;
  }
}

export class AsyncSerialQueue {
  private active = false;
  private readonly waiting: Array<() => void> = [];

  constructor(private readonly maxPending: number = AppSettings.AI_MAX_QUEUE_DEPTH) {}

  get pendingCount(): number {
    return this.waiting.length;
  }

  get isBusy(): boolean {
    return this.active;
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active) {
      if (this.waiting.length >= this.maxPending) {
        throw new QueueFullError(this.maxPending);
      }
      await new Promise<void>((resolve) => {
        this.waiting.push(resolve);
      });
    }

    this.active = true;
    try {
      return await task();
    } finally {
      this.active = false;
      const next = this.waiting.shift();
      if (next) next();
    }
  }
}

export class UserCooldownTracker {
  private readonly lastUsed = new Map<string, number>();

  constructor(private readonly cooldownMs: number = AppSettings.AI_USER_COOLDOWN_MS) {}

  /**
   * Checks whether `userId` may run a request now. If allowed, records the timestamp.
   * Returns remaining wait time in ms (0 if allowed).
   */
  consume(userId: string, now: number = Date.now()): number {
    if (!userId || this.cooldownMs <= 0) return 0;

    // Periodic pruning to avoid unbounded memory growth
    if (this.lastUsed.size > 500) {
      for (const [key, ts] of this.lastUsed) {
        if (now - ts >= this.cooldownMs) this.lastUsed.delete(key);
      }
    }

    const prev = this.lastUsed.get(userId);
    if (prev !== undefined) {
      const remaining = this.cooldownMs - (now - prev);
      if (remaining > 0) return remaining;
    }

    this.lastUsed.set(userId, now);
    return 0;
  }
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class TtlCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();

  constructor(
    private readonly ttlMs: number = AppSettings.AI_ANSWER_CACHE_TTL_MS,
    private readonly maxEntries: number = 100,
  ) {}

  get(key: string, now: number = Date.now()): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (now >= entry.expiresAt) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, now: number = Date.now()): void {
    if (this.ttlMs <= 0) return;

    if (this.entries.size >= this.maxEntries && !this.entries.has(key)) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }

    this.entries.set(key, { value, expiresAt: now + this.ttlMs });
  }

  clear(): void {
    this.entries.clear();
  }
}

export const aiRequestQueue = new AsyncSerialQueue();
export const aiUserCooldown = new UserCooldownTracker();
