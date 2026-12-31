import createTickTrendChart, { buildTickTrendSeries } from "../utils/tickChart";
import { EdServerTickEntry } from "../utils/edServerTick";

describe("utils/tickChart", () => {
  it("sorts ticks oldest -> newest and computes midpoint UTC hours", () => {
    const entries: EdServerTickEntry[] = [
      {
        system_address: 10477373803,
        tick_lower: "2026-12-21T18:00:00Z",
        tick_upper: "2026-12-21T19:00:00Z",
        bracket_seconds: 3600,
        detected_at: "2026-12-22T00:00:00Z",
      },
      {
        system_address: 10477373803,
        tick_lower: "2026-12-19T18:00:00Z",
        tick_upper: "2026-12-19T18:30:00Z",
        bracket_seconds: 1800,
        detected_at: "2026-12-22T00:00:00Z",
      },
      {
        system_address: 10477373803,
        tick_lower: "invalid-date",
        tick_upper: "2026-12-20T18:00:00Z",
        bracket_seconds: 0,
        detected_at: "2026-12-22T00:00:00Z",
      },
    ];

    const series = buildTickTrendSeries(entries);
    expect(series.labels).toEqual(["Dec 19", "Dec 21"]);
    expect(series.hoursUtc).toEqual([18.25, 18.5]);
  });

  it("returns null without calling QuickChart when there are no valid ticks", async () => {
    await expect(createTickTrendChart("Sol", [])).resolves.toBeNull();
  });
});
