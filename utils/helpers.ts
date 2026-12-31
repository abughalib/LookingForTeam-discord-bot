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

  if (
    systemTrafficInfo.breakdown &&
    typeof systemTrafficInfo.breakdown === "object" &&
    !Array.isArray(systemTrafficInfo.breakdown)
  ) {
    const entries = Object.entries(systemTrafficInfo.breakdown)
      .filter(([, count]) => typeof count === "number" && Number.isFinite(count) && count > 0)
      .sort(([, a], [, b]) => b - a);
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

/**
 * Finds a wing embed field by its current label or any legacy label
 * (so buttons on posts created before an update keep working).
 */
function findWingField<T extends { name: string; value: string }>(
  fields: readonly T[],
  currentName: string,
  legacyNames: readonly string[] = [],
): T | undefined {
  return fields.find(
    (field) =>
      field.name === currentName || legacyNames.includes(field.name),
  );
}

const DURATION_UNIT_REGEX =
  /(\d+(?:\.\d+)?)\s*(weeks|week|wks|wk|w|days|day|d|hours|hour|hrs|hr|h|minutes|minute|mins|min|m)/gi;

const UTC_CLOCK_REGEX = /^(\d{1,2}):(\d{2})\s*(?:utc|gmt|z|gt)$/i;

/**
 * Parses a human-friendly duration string into hours.
 * Examples:
 * - "30m", "30 minutes", "45 mins" -> 0.5, 0.75
 * - "1h", "2 hours", "1.5h" -> 1, 2, 1.5
 * - "1h 30m", "1 hour 30 minutes" -> 1.5
 * - bare number fallback: <= 10 is hours, > 10 is minutes
 * Returns null if the text cannot be understood or is negative.
 */
function parseFriendlyDurationToHours(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/^in\s+/, "").replace(/\s+from\s+now$/, "");
  if (!cleaned) return null;

  // Bare number (legacy convenience: <= 10 hours, > 10 minutes)
  if (/^\d+(?:\.\d+)?$/.test(cleaned)) {
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num < 0) return null;
    const rounded = Number(num.toFixed(2));
    return rounded > AppSettings.MAXIMUM_HOURS_TEAM ? rounded / 60 : rounded;
  }

  let totalHours = 0;
  let matchedAnything = false;
  let leftover = cleaned;

  DURATION_UNIT_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = DURATION_UNIT_REGEX.exec(cleaned)) !== null) {
    const value = Number(match[1]);
    if (!Number.isFinite(value) || value < 0) return null;

    const unit = match[2];
    if (unit.startsWith("w")) {
      totalHours += value * 7 * 24;
    } else if (unit.startsWith("d")) {
      totalHours += value * 24;
    } else if (unit.startsWith("h")) {
      totalHours += value;
    } else {
      totalHours += value / 60;
    }
    matchedAnything = true;
    leftover = leftover.replace(match[0], "");
  }

  // Reject junk like "2h banana"
  const remaining = leftover.replace(/\band\b|,|\s+/g, "");
  if (!matchedAnything || remaining.length > 0) {
    return null;
  }

  return Number(totalHours.toFixed(4));
}

/**
 * Parses a human-friendly "when to start" input into hours from now.
 * Supports:
 * - "now", "asap", "right now", "0", "" -> 0
 * - Relative times: "15m", "in 30 minutes", "1h 30m", "2 hours"
 * - UTC / Game Time clocks: "18:30 UTC", "20:00z" (rolls to next day if passed)
 * - Bare numbers (legacy: <= 10 hours, > 10 minutes)
 * Returns null if the input cannot be understood.
 */
function parseFriendlyWhenToHours(
  raw: string,
  nowMs: number = Date.now(),
): number | null {
  const cleaned = raw.trim().toLowerCase();
  if (
    !cleaned ||
    cleaned === "now" ||
    cleaned === "asap" ||
    cleaned === "right now" ||
    cleaned === "immediately" ||
    cleaned === "0"
  ) {
    return 0;
  }

  const utcMatch = UTC_CLOCK_REGEX.exec(cleaned);
  if (utcMatch) {
    const hour = Number(utcMatch[1]);
    const minute = Number(utcMatch[2]);
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
      return null;
    }

    const now = new Date(nowMs);
    let targetMs = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      hour,
      minute,
      0,
      0,
    );
    if (targetMs <= nowMs) {
      targetMs += 24 * 60 * 60 * 1000;
    }
    return Number(((targetMs - nowMs) / (60 * 60 * 1000)).toFixed(4));
  }

  return parseFriendlyDurationToHours(cleaned);
}

/**
 * Formats a duration in hours into a concise gamer-friendly phrase (e.g. "1h 30m").
 */
function formatHoursCompact(hours: number): string {
  const totalMinutes = Math.round(hours * 60);
  if (totalMinutes <= 0) return "Now";
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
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
  findWingField,
  parseFriendlyDurationToHours,
  parseFriendlyWhenToHours,
  formatHoursCompact,
};
