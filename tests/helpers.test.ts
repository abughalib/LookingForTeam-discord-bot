import {
  calculateDistance,
  checkDurationValidation,
  DurationValidation,
  findWingField,
  formatHoursCompact,
  formatTimeFromSeconds,
  getEliteShipAndCount,
  normalizeProjectName,
  parseCachedJson,
  parseFriendlyDurationToHours,
  parseFriendlyWhenToHours,
  parseMentionUserIds,
  parseTimeLeft,
  removeEntry,
} from "../utils/helpers";

describe("utils/helpers", () => {
  describe("parseTimeLeft", () => {
    it("parses compound durations accurately", () => {
      expect(parseTimeLeft("1w 3d 2h 30m")).toBe(
        7 * 86400 + 3 * 86400 + 2 * 3600 + 30 * 60,
      );
      expect(parseTimeLeft("4w")).toBe(4 * 7 * 86400);
      expect(parseTimeLeft("2d5h")).toBe(2 * 86400 + 5 * 3600);
    });

    it("handles explicit zero as no deadline", () => {
      expect(parseTimeLeft("0")).toBe(0);
      expect(parseTimeLeft("0d")).toBe(0);
    });

    it("returns null for empty or invalid strings", () => {
      expect(parseTimeLeft("")).toBeNull();
      expect(parseTimeLeft("   ")).toBeNull();
      expect(parseTimeLeft("abc")).toBeNull();
      expect(parseTimeLeft("-5d")).toBeNull();
      expect(parseTimeLeft("1w foo")).toBeNull();
      expect(parseTimeLeft("5x")).toBeNull();
    });
  });

  describe("formatTimeFromSeconds", () => {
    it("distinguishes no-deadline, expired, infinity, and compound times", () => {
      expect(formatTimeFromSeconds(0)).toBe("No deadline");
      expect(formatTimeFromSeconds(null)).toBe("No deadline");
      expect(formatTimeFromSeconds(undefined)).toBe("No deadline");
      expect(formatTimeFromSeconds(-10)).toBe("EXPIRED");
      expect(formatTimeFromSeconds(Infinity)).toBe("∞");
      expect(formatTimeFromSeconds(30)).toBe("< 1m");
      expect(formatTimeFromSeconds(7 * 86400 + 3600 + 120)).toBe("1w 1h 2m");
    });
  });

  describe("checkDurationValidation", () => {
    it("rejects NaN, Infinity, and negative numbers", () => {
      expect(checkDurationValidation(NaN)).toBe(DurationValidation.INVALID);
      expect(checkDurationValidation(Infinity)).toBe(DurationValidation.INVALID);
      expect(checkDurationValidation(-1)).toBe(DurationValidation.INVALID);
    });

    it("enforces the 10-hour maximum limit", () => {
      expect(checkDurationValidation(0)).toBe(DurationValidation.VALID);
      expect(checkDurationValidation(10)).toBe(DurationValidation.VALID);
      expect(checkDurationValidation(10.01)).toBe(
        DurationValidation.LIMIT_EXCEEDED,
      );
    });
  });

  describe("getEliteShipAndCount", () => {
    it("handles null/undefined breakdown safely and sorts descending", () => {
      expect(
        getEliteShipAndCount({
          id: 1,
          id64: 1,
          name: "Sol",
          url: "",
          discovery: null,
          traffic: null,
          breakdown: null,
        }),
      ).toEqual({ shipNames: [], shipCount: [] });

      expect(
        getEliteShipAndCount({
          id: 1,
          id64: 1,
          name: "Sol",
          url: "",
          discovery: null,
          traffic: null,
          breakdown: {
            "Sidewinder": 2,
            "Anaconda": 50,
            "Krait MkII": 15,
          },
        }),
      ).toEqual({
        shipNames: ["Anaconda", "Krait MkII", "Sidewinder"],
        shipCount: ["50", "15", "2"],
      });
    });
  });

  describe("calculateDistance", () => {
    it("computes Euclidean distance accurately", () => {
      expect(calculateDistance({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 })).toBe(
        5,
      );
      expect(calculateDistance({ x: 1, y: 2, z: 3 }, { x: 1, y: 2, z: 3 })).toBe(
        0,
      );
    });
  });

  describe("normalizeProjectName", () => {
    it("trims, lowercases, and collapses spaces to underscores", () => {
      expect(normalizeProjectName("  My   Station Name  ")).toBe(
        "my_station_name",
      );
    });
  });

  describe("parseMentionUserIds", () => {
    it("parses both standard and legacy nickname mentions uniquely", () => {
      expect(
        parseMentionUserIds("<@111>\n<@!222>\n<@111>\n<@1234>"),
      ).toEqual(["111", "222", "1234"]);
      expect(parseMentionUserIds("None")).toEqual([]);
    });
  });

  describe("removeEntry", () => {
    it("removes matching items without mutating input", () => {
      const original = ["a", "b", "c", "b"];
      expect(removeEntry(original, "b")).toEqual(["a", "c"]);
      expect(original).toEqual(["a", "b", "c", "b"]);
    });
  });

  describe("parseCachedJson", () => {
    it("returns null on malformed JSON instead of throwing", () => {
      expect(parseCachedJson<{ ok: boolean }>('{"ok":true}', "test")).toEqual({
        ok: true,
      });
      expect(parseCachedJson("{bad json", "test")).toBeNull();
    });
  });

  describe("parseFriendlyDurationToHours", () => {
    it("parses explicit units unambiguously (fixes the 10m vs 10h trap)", () => {
      expect(parseFriendlyDurationToHours("10m")).toBeCloseTo(10 / 60, 3);
      expect(parseFriendlyDurationToHours("10 minutes")).toBeCloseTo(10 / 60, 3);
      expect(parseFriendlyDurationToHours("30 min")).toBe(0.5);
      expect(parseFriendlyDurationToHours("1h")).toBe(1);
      expect(parseFriendlyDurationToHours("1h 30m")).toBe(1.5);
      expect(parseFriendlyDurationToHours("1 hour 30 minutes")).toBe(1.5);
      expect(parseFriendlyDurationToHours("2.5h")).toBe(2.5);
      expect(parseFriendlyDurationToHours("in 45m")).toBe(0.75);
    });

    it("keeps bare-number compatibility and rejects nonsense", () => {
      expect(parseFriendlyDurationToHours("2")).toBe(2);
      expect(parseFriendlyDurationToHours("10")).toBe(10);
      expect(parseFriendlyDurationToHours("30")).toBe(0.5);
      expect(parseFriendlyDurationToHours("2h banana")).toBeNull();
      expect(parseFriendlyDurationToHours("soon")).toBeNull();
      expect(parseFriendlyDurationToHours("")).toBeNull();
    });
  });

  describe("parseFriendlyWhenToHours", () => {
    it("treats now / asap / 0 / empty as immediate", () => {
      expect(parseFriendlyWhenToHours("")).toBe(0);
      expect(parseFriendlyWhenToHours("now")).toBe(0);
      expect(parseFriendlyWhenToHours("ASAP")).toBe(0);
      expect(parseFriendlyWhenToHours("0")).toBe(0);
    });

    it("parses UTC clock times and rolls past times to next day", () => {
      const base = Date.UTC(2026, 11, 22, 18, 0, 0);
      expect(parseFriendlyWhenToHours("20:00 UTC", base)).toBe(2);
      expect(parseFriendlyWhenToHours("19:30z", base)).toBe(1.5);
      expect(parseFriendlyWhenToHours("17:00 UTC", base)).toBe(23);
      expect(parseFriendlyWhenToHours("25:00 UTC", base)).toBeNull();
    });
  });

  describe("formatHoursCompact & findWingField", () => {
    it("formats hours compactly and matches both new and legacy embed labels", () => {
      expect(formatHoursCompact(0)).toBe("Now");
      expect(formatHoursCompact(0.5)).toBe("30m");
      expect(formatHoursCompact(1.5)).toBe("1h 30m");
      expect(formatHoursCompact(2)).toBe("2h");

      const legacyFields = [
        { name: "Number of Space in Wing/Team Available", value: "3" },
      ];
      expect(
        findWingField(legacyFields, "Open Spots", [
          "Number of Space in Wing/Team Available",
        ])?.value,
      ).toBe("3");
    });
  });
});
