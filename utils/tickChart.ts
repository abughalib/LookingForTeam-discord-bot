import QuickChart from "quickchart-js";
import { EdServerTickEntry } from "./edServerTick";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export interface TickTrendSeries {
  labels: string[];
  hoursUtc: number[];
}

/**
 * Converts edservertick.de tick brackets into an oldest -> newest chart series
 * plotting each tick's midpoint UTC time of day (0..24), matching edservertick.de.
 */
export function buildTickTrendSeries(
  ticks: EdServerTickEntry[],
): TickTrendSeries {
  const parsed = ticks
    .map((tick) => {
      const lowerMs = Date.parse(tick.tick_lower);
      const upperMs = Date.parse(tick.tick_upper);
      if (!Number.isFinite(lowerMs) || !Number.isFinite(upperMs)) {
        return null;
      }
      return {
        upperMs,
        midMs: (lowerMs + upperMs) / 2,
      };
    })
    .filter((entry): entry is { upperMs: number; midMs: number } => entry !== null)
    .sort((a, b) => a.upperMs - b.upperMs);

  const labels: string[] = [];
  const hoursUtc: number[] = [];

  for (const entry of parsed) {
    const mid = new Date(entry.midMs);
    const day = String(mid.getUTCDate()).padStart(2, "0");
    labels.push(`${MONTHS[mid.getUTCMonth()]} ${day}`);
    hoursUtc.push(
      Number((mid.getUTCHours() + mid.getUTCMinutes() / 60).toFixed(2)),
    );
  }

  return { labels, hoursUtc };
}

/**
 * Builds a dark Elite-orange line graph URL via QuickChart v4 matching edservertick.de.
 * Returns null if there are no valid tick entries or QuickChart fails.
 */
async function createTickTrendChart(
  systemName: string,
  ticks: EdServerTickEntry[],
): Promise<string | null> {
  const { labels, hoursUtc } = buildTickTrendSeries(ticks);
  if (labels.length === 0) {
    return null;
  }

  try {
    const orange = "#ed7d0c";
    const orangeHighlight = "#fa9938";
    const textColor = "#e6c29f";
    const gridColor = "rgba(237, 125, 12, 0.14)";

    const quickChart = new QuickChart();
    quickChart.setVersion("4");
    quickChart.setWidth(760);
    quickChart.setHeight(360);
    quickChart.setBackgroundColor("#18120e");
    quickChart.setConfig({
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Tick time (UTC)",
            data: hoursUtc,
            borderColor: orange,
            backgroundColor: orangeHighlight,
            pointBackgroundColor: orangeHighlight,
            pointBorderColor: orange,
            pointRadius: 4,
            borderWidth: 2,
            tension: 0.25,
            spanGaps: true,
          },
        ],
      },
      options: {
        plugins: {
          legend: {
            display: false,
          },
          title: {
            display: true,
            text: `${systemName} — Recent Tick Times (UTC)`,
            color: orangeHighlight,
            font: {
              size: 16,
              weight: "bold",
            },
          },
        },
        scales: {
          x: {
            grid: {
              color: gridColor,
            },
            ticks: {
              color: textColor,
              maxRotation: 45,
              minRotation: 30,
            },
          },
          y: {
            min: 0,
            max: 24,
            grid: {
              color: gridColor,
            },
            ticks: {
              color: textColor,
              stepSize: 3,
              callback: (value: number) =>
                `${String(value).padStart(2, "0")}:00`,
            },
            title: {
              display: true,
              text: "UTC time of day",
              color: textColor,
            },
          },
        },
      },
    });

    return await quickChart.getShortUrl();
  } catch (error) {
    console.error("Failed to generate QuickChart tick trend graph:", error);
    return null;
  }
}

export default createTickTrendChart;
