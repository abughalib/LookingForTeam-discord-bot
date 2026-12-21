import { Position, SystemTrafficInfo } from "./models";
import { AppSettings } from "./settings";

interface ShipsInfo {
  shipNames: Array<string>;
  shipCount: Array<string>;
}

/**
 * Returns the ships info from the system traffic info, sorted descending by count.
 */
function getEliteShipAndCount(systemTrafficInfo: SystemTrafficInfo): ShipsInfo {
  const shipNames: string[] = [];
  const shipCount: string[] = [];

  if (systemTrafficInfo.breakdown) {
    const entries = Object.entries(systemTrafficInfo.breakdown).sort(
      ([, a], [, b]) => b - a,
    );
    for (const [shipName, count] of entries) {
      shipNames.push(shipName);
      shipCount.push(count.toString());
    }
  }

  return {
    shipNames,
    shipCount,
  };
}

enum DurationValidation {
  VALID,
  INVALID,
  LIMIT_EXCEEDED,
}

/**
 * Checks if the given duration (in hours) is valid based on AppSettings.
 */
function checkDurationValidation(duration: number): DurationValidation {
  if (!Number.isFinite(duration) || duration < 0) {
    return DurationValidation.INVALID;
  }

  if (duration > AppSettings.MAXIMUM_HOURS_TEAM) {
    return DurationValidation.LIMIT_EXCEEDED;
  }

  return DurationValidation.VALID;
}

/**
 * Removes all occurrences of an element from an array.
 */
function removeEntry<T>(arr: Array<T>, itemToRemove: T): Array<T> {
  return arr.filter((item) => item !== itemToRemove);
}

/**
 * Calculate Euclidean distance between two 3D star coordinates in light years.
 */
function calculateDistance(pos1: Position, pos2: Position): number {
  const dx = pos1.x - pos2.x;
  const dy = pos1.y - pos2.y;
  const dz = pos1.z - pos2.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Normalizes a colonization project name (trim, lowercase, collapse whitespace to underscores).
 */
function normalizeProjectName(rawName: string): string {
  return rawName.trim().replace(/\s+/g, "_").toLowerCase();
}

/**
 * Parses a time-left string like "1w 3d 2h 30m" or "0" (no deadline) into seconds.
 * Returns null if the input is non-empty and does not match the expected syntax.
 */
function parseTimeLeft(timeLeft: string): number | null {
  const clean = timeLeft.replace(/\s+/g, "").toLowerCase();
  if (!clean) return null;
  if (clean === "0") return 0;

  if (!/^(?:\d+[wdhm])+$/.test(clean)) {
    return null;
  }

  const timePattern = /(\d+)([wdhm])/g;
  let totalSeconds = 0;
  let match: RegExpExecArray | null;

  while ((match = timePattern.exec(clean)) !== null) {
    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case "w":
        totalSeconds += value * 7 * 24 * 60 * 60;
        break;
      case "d":
        totalSeconds += value * 24 * 60 * 60;
        break;
      case "h":
        totalSeconds += value * 60 * 60;
        break;
      case "m":
        totalSeconds += value * 60;
        break;
    }
  }

  return totalSeconds;
}

/**
 * Formats remaining time in seconds into a human-readable string.
 * 0 or null represents no deadline; negative values represent expired projects.
 */
function formatTimeFromSeconds(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || totalSeconds === 0) {
    return "No deadline";
  }

  if (totalSeconds < 0) return "EXPIRED";
  if (!Number.isFinite(totalSeconds)) return "∞";

  const weeks = Math.floor(totalSeconds / (7 * 24 * 60 * 60));
  const days = Math.floor(
    (totalSeconds % (7 * 24 * 60 * 60)) / (24 * 60 * 60),
  );
  const hours = Math.floor((totalSeconds % (24 * 60 * 60)) / (60 * 60));
  const minutes = Math.floor((totalSeconds % (60 * 60)) / 60);

  const parts: string[] = [];
  if (weeks > 0) parts.push(`${weeks}w`);
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);

  return parts.length > 0 ? parts.join(" ") : "< 1m";
}

/**
 * Extracts unique Discord user IDs from mention strings (<@123> or <@!123>).
 */
function parseMentionUserIds(text: string): string[] {
  const ids = new Set<string>();
  const regex = /<@!?(\d+)>/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    ids.add(match[1]);
  }
  return Array.from(ids);
}

/**
 * Safely parses cached JSON, returning null on corrupt data.
 */
function parseCachedJson<T>(raw: string, label: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    console.warn(`Failed to parse cached JSON (${label}):`, error);
    return null;
  }
}

export {
  getEliteShipAndCount,
  removeEntry,
  checkDurationValidation,
  DurationValidation,
  calculateDistance,
  normalizeProjectName,
  parseTimeLeft,
  formatTimeFromSeconds,
  parseMentionUserIds,
  parseCachedJson,
};
