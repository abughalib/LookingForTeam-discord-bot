import { describe, expect, it } from "@jest/globals";
import { normalizeSystemDeath, normalizeSystemTraffic } from "../utils/edsm";
import { getEliteShipAndCount } from "../utils/helpers";

describe("EDSM API v1 deserialization & normalization", () => {
  it("normalizes valid traffic responses and sorts breakdown descending", () => {
    const raw = {
      id: 27,
      id64: 10477373803,
      name: "Sol",
      traffic: { total: 7367, week: 356, day: 78 },
      breakdown: { Adder: 1, Python: 17, Anaconda: 7 },
    };
    const normalized = normalizeSystemTraffic(raw);
    expect(normalized).not.toBeNull();
    expect(normalized?.traffic).toEqual({ total: 7367, week: 356, day: 78 });
    const ships = getEliteShipAndCount(normalized!);
    expect(ships.shipNames).toEqual(["Python", "Anaconda", "Adder"]);
    expect(ships.shipCount).toEqual(["17", "7", "1"]);
  });

  it("handles PHP empty-array breakdown quirks and null counts safely", () => {
    const raw = {
      id: 123,
      name: "Empty Breakdown System",
      traffic: { total: 5, week: null, day: undefined },
      breakdown: [],
    };
    const normalized = normalizeSystemTraffic(raw);
    expect(normalized).not.toBeNull();
    expect(normalized?.traffic).toEqual({ total: 5, week: 0, day: 0 });
    expect(normalized?.breakdown).toBeNull();
    expect(getEliteShipAndCount(normalized!)).toEqual({
      shipNames: [],
      shipCount: [],
    });
  });

  it("returns null for EDSM empty array or invalid payloads", () => {
    expect(normalizeSystemTraffic([])).toBeNull();
    expect(normalizeSystemTraffic({})).toBeNull();
    expect(normalizeSystemDeath([])).toBeNull();
    expect(normalizeSystemDeath({})).toBeNull();
  });

  it("normalizes death counts safely including missing/null fields", () => {
    const normalized = normalizeSystemDeath({
      id: 27,
      id64: 10477373803,
      name: "Sol",
      deaths: { total: 67, week: 5, day: null },
    });
    expect(normalized?.deaths).toEqual({ total: 67, week: 5, day: 0 });
  });
});
