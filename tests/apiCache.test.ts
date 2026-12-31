import { describe, expect, it, jest } from "@jest/globals";
import { ApiCache } from "../utils/apiCache";

describe("ApiCache", () => {
  it("returns fresh cached values within TTL and refetches after expiration", async () => {
    const cache = new ApiCache(10);
    let calls = 0;
    const fetcher = async () => ({ count: ++calls });

    const r1 = await cache.getOrFetch("sol", 1000, fetcher, 0);
    const r2 = await cache.getOrFetch("sol", 1000, fetcher, 500);
    expect(r1).toEqual({ count: 1 });
    expect(r2).toEqual({ count: 1 });
    expect(calls).toBe(1);

    const r3 = await cache.getOrFetch("sol", 1000, fetcher, 1500);
    expect(r3).toEqual({ count: 2 });
    expect(calls).toBe(2);
  });

  it("deduplicates concurrent in-flight requests for the same key", async () => {
    const cache = new ApiCache(10);
    let calls = 0;
    const fetcher = async () => {
      calls++;
      await new Promise((res) => setTimeout(res, 20));
      return "value";
    };

    const [a, b, c] = await Promise.all([
      cache.getOrFetch("k", 5000, fetcher),
      cache.getOrFetch("k", 5000, fetcher),
      cache.getOrFetch("k", 5000, fetcher),
    ]);
    expect([a, b, c]).toEqual(["value", "value", "value"]);
    expect(calls).toBe(1);
  });

  it("falls back to stale cached value when fetcher returns null or throws", async () => {
    const cache = new ApiCache(10);
    cache.set("k", { ok: true }, 100, 0);

    const fromNull = await cache.getOrFetch("k", 100, async () => null, 500);
    expect(fromNull).toEqual({ ok: true });

    const spy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const fromError = await cache.getOrFetch(
      "k",
      100,
      async () => {
        throw new Error("timeout");
      },
      500,
    );
    spy.mockRestore();
    expect(fromError).toEqual({ ok: true });
  });

  it("evicts oldest entry when maxEntries is reached", () => {
    const cache = new ApiCache(2);
    cache.set("a", 1, 1000, 0);
    cache.set("b", 2, 1000, 0);
    cache.set("c", 3, 1000, 0);
    expect(cache.get("a", 100)).toBeNull();
    expect(cache.get("b", 100)?.value).toBe(2);
    expect(cache.get("c", 100)?.value).toBe(3);
  });
});
