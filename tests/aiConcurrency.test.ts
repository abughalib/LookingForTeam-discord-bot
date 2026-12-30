import { describe, expect, it } from "@jest/globals";
import {
  AsyncSerialQueue,
  QueueFullError,
  TtlCache,
  UserCooldownTracker,
} from "../utils/ai/concurrency";

describe("AI concurrency, cooldown, and cache", () => {
  it("serializes tasks and rejects when queue depth is exceeded", async () => {
    const queue = new AsyncSerialQueue(1);
    const order: string[] = [];

    let releaseFirst!: () => void;
    const first = queue.run(async () => {
      order.push("start-1");
      await new Promise<void>((res) => {
        releaseFirst = res;
      });
      order.push("end-1");
      return 1;
    });

    const second = queue.run(async () => {
      order.push("start-2");
      return 2;
    });

    await expect(queue.run(async () => 3)).rejects.toThrow(QueueFullError);

    releaseFirst();
    const [r1, r2] = await Promise.all([first, second]);
    expect([r1, r2]).toEqual([1, 2]);
    expect(order).toEqual(["start-1", "end-1", "start-2"]);
  });

  it("enforces per-user cooldowns cleanly", () => {
    const tracker = new UserCooldownTracker(15_000);
    expect(tracker.consume("u1", 1000)).toBe(0);
    expect(tracker.consume("u1", 6000)).toBe(10_000);
    expect(tracker.consume("u2", 6000)).toBe(0);
    expect(tracker.consume("u1", 16_000)).toBe(0);
  });

  it("expires TTL cache entries and evicts oldest entry at maxEntries", () => {
    const cache = new TtlCache<string>(1000, 2);
    cache.set("a", "1", 0);
    cache.set("b", "2", 0);
    expect(cache.get("a", 500)).toBe("1");
    cache.set("c", "3", 500);
    expect(cache.get("a", 500)).toBeUndefined();
    expect(cache.get("b", 1200)).toBeUndefined();
    expect(cache.get("c", 1200)).toBe("3");
  });
});
