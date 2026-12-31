import QuickChart from "quickchart-js";
import { Factions } from "./systemInfoModel";

interface InfluenceDataset {
  label: string;
  data: Array<number | null>;
  fill: boolean;
  pointRadius: number;
  borderWidth: number;
  tension: number;
  spanGaps: boolean;
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function toUtcDayKey(timestampMs: number): string {
  const date = new Date(timestampMs);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Builds 1-indexed day-month labels and aligned UTC day keys for the last `days` days.
 */
export function getDayMonthRange(
  days: number,
  nowMs: number = Date.now(),
): { labels: string[]; dayKeys: string[] } {
  const nowDate = new Date(nowMs);
  const todayUtcMidnight = Date.UTC(
    nowDate.getUTCFullYear(),
    nowDate.getUTCMonth(),
    nowDate.getUTCDate(),
  );

  const labels: string[] = [];
  const dayKeys: string[] = [];

  for (let offset = days; offset >= 0; offset--) {
    const ts = todayUtcMidnight - offset * ONE_DAY_MS;
    const date = new Date(ts);
    labels.push(`${date.getUTCDate()}-${date.getUTCMonth() + 1}`);
    dayKeys.push(toUtcDayKey(ts));
  }

  return { labels, dayKeys };
}

/**
 * Aligns a faction's influence history chronologically onto the provided UTC day keys.
 * Takes the latest observation per day and carries forward the last known value across gaps.
 */
export function alignInfluenceSeries(
  influenceHistory: Record<string, number>,
  dayKeys: string[],
): Array<number | null> {
  if (dayKeys.length === 0) return [];

  const entries = Object.entries(influenceHistory)
    .map(([key, value]) => ({
      timestampMs: Number(key) * 1000,
      influencePct: value * 100,
    }))
    .filter(
      (entry) =>
        Number.isFinite(entry.timestampMs) && Number.isFinite(entry.influencePct),
    )
    .sort((a, b) => a.timestampMs - b.timestampMs);

  if (entries.length === 0) return [];

  const firstKey = dayKeys[0];
  let lastKnown: number | null = null;
  const latestByDay = new Map<string, number>();

  for (const entry of entries) {
    const dayKey = toUtcDayKey(entry.timestampMs);
    if (dayKey < firstKey) {
      lastKnown = entry.influencePct;
    } else {
      latestByDay.set(dayKey, entry.influencePct);
    }
  }

  const series: Array<number | null> = [];
  for (const dayKey of dayKeys) {
    if (latestByDay.has(dayKey)) {
      lastKnown = latestByDay.get(dayKey)!;
    }
    series.push(lastKnown);
  }

  return series;
}

/**
 * Create a chart URL of faction influence over the last `days` days using quickchart.io.
 * Returns null if no faction has usable history or QuickChart fails.
 */
async function createInfluenceChart(
  factions: Factions[],
  days: number,
  nowMs: number = Date.now(),
): Promise<string | null> {
  const { labels, dayKeys } = getDayMonthRange(days, nowMs);
  const datasets: InfluenceDataset[] = [];

  for (const faction of factions) {
    if (
      faction.influence < 0.01 ||
      !faction.influenceHistory ||
      Array.isArray(faction.influenceHistory)
    ) {
      continue;
    }

    const series = alignInfluenceSeries(faction.influenceHistory, dayKeys);
    if (series.every((point) => point === null)) {
      continue;
    }

    datasets.push({
      label: faction.name,
      data: series,
      fill: false,
      pointRadius: 2,
      tension: 0.4,
      borderWidth: 1,
      spanGaps: true,
    });
  }

  if (datasets.length === 0) {
    return null;
  }

  try {
    const quickChart = new QuickChart();
    quickChart.setVersion("4");
    quickChart.setConfig({
      type: "line",
      data: {
        labels,
        datasets,
      },
      options: {
        plugins: {
          legend: {
            position: "bottom",
            align: "start",
          },
        },
      },
    });

    return await quickChart.getShortUrl();
  } catch (error) {
    console.error("Failed to generate QuickChart influence graph:", error);
    return null;
  }
}

export default createInfluenceChart;
