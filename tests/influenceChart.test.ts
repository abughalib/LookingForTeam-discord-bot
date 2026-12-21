import createInfluenceChart, {
  alignInfluenceSeries,
  getDayMonthRange,
} from "../utils/influenceChart";
import { Factions } from "../utils/systemInfoModel";

describe("utils/influenceChart", () => {
  it("formats month labels as 1-indexed (December is 12, January is 1)", () => {
    const dec21 = Date.UTC(2026, 11, 21, 15, 0, 0);
    const { labels, dayKeys } = getDayMonthRange(2, dec21);
    expect(labels).toEqual(["19-12", "20-12", "21-12"]);
    expect(dayKeys).toEqual(["2026-12-19", "2026-12-20", "2026-12-21"]);

    const jan2 = Date.UTC(2027, 0, 2, 10, 0, 0);
    expect(getDayMonthRange(1, jan2).labels).toEqual(["1-1", "2-1"]);
  });

  it("sorts timestamps chronologically, aligns to days, deduplicates same-day readings, and carries gaps forward", () => {
    const dayKeys = ["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22"];
    const history: Record<string, number> = {
      // Unsorted order intentionally
      [String(Date.UTC(2026, 11, 22, 12, 0, 0) / 1000)]: 0.45,
      [String(Date.UTC(2026, 11, 18, 23, 0, 0) / 1000)]: 0.30, // prior seed
      [String(Date.UTC(2026, 11, 20, 8, 0, 0) / 1000)]: 0.35, // earlier on Dec 20
      [String(Date.UTC(2026, 11, 20, 18, 0, 0) / 1000)]: 0.40, // latest on Dec 20
      // Dec 21 intentionally missing -> carries forward 40
    };

    const series = alignInfluenceSeries(history, dayKeys);
    expect(series).toEqual([30, 40, 40, 45]);
  });

  it("keeps array aligned with leading nulls before first observation", () => {
    const dayKeys = ["2026-12-19", "2026-12-20", "2026-12-21"];
    const history: Record<string, number> = {
      [String(Date.UTC(2026, 11, 20, 12, 0, 0) / 1000)]: 0.25,
    };
    expect(alignInfluenceSeries(history, dayKeys)).toEqual([null, 25, 25]);
  });

  it("returns null without calling QuickChart when no faction has usable history", async () => {
    const factions: Factions[] = [
      {
        id: 1,
        name: "Minor Faction",
        allegiance: "Independent",
        government: "Democracy",
        influence: 0.005, // below 1% threshold
        influenceHistory: {
          [String(Date.UTC(2026, 11, 21) / 1000)]: 0.005,
        },
        state: "None",
        activeStates: "",
        recoveringStates: "",
        happiness: "",
        isPlayer: false,
        lastUpdate: 0,
      },
      {
        id: 2,
        name: "No History Faction",
        allegiance: "Federation",
        government: "Corporate",
        influence: 0.5,
        influenceHistory: null,
        state: "None",
        activeStates: "",
        recoveringStates: "",
        happiness: "",
        isPlayer: false,
        lastUpdate: 0,
      },
    ];

    await expect(createInfluenceChart(factions, 5)).resolves.toBeNull();
  });
});
