import {
  buildPaginationCustomId,
  buildSelectProjectCustomId,
  clearPaginationTokens,
  computeProgressPercent,
  extractRavenColonialBuildId,
  getListPaginationState,
  saveListPaginationState,
} from "../handlers/interactions/utils/colonizationView";
import { AppSettings } from "../utils/settings";

describe("colonizationView helpers", () => {
  beforeEach(() => {
    clearPaginationTokens();
  });

  describe("pagination token store & customIds", () => {
    it("preserves all filters and keeps customId well under Discord's 100-char limit", () => {
      const filters = {
        projectName: "a".repeat(80),
        systemName: "HIP 12345 Sector AB-C d1-23",
        architect: "Commander With Very Long Name",
        isPrimaryPort: true,
        starPortType: "t3_starport_t3",
        position: { x: 1, y: 2, z: 3 },
      };

      const token = saveListPaginationState(filters, "Sol", 1000);
      const nextId = buildPaginationCustomId("next", token, 2);
      const prevId = buildPaginationCustomId("prev", token, 1);
      const selectId = buildSelectProjectCustomId(99999);

      expect(nextId.length).toBeLessThanOrEqual(100);
      expect(prevId.length).toBeLessThanOrEqual(100);
      expect(selectId.length).toBeLessThanOrEqual(100);

      expect(getListPaginationState(token, 1000)).toEqual({
        filters,
        referenceSystem: "Sol",
      });
    });

    it("expires tokens after TTL", () => {
      const token = saveListPaginationState({}, undefined, 1000);
      expect(
        getListPaginationState(
          token,
          1000 + AppSettings.PAGINATION_TOKEN_TTL_MS + 1,
        ),
      ).toBeNull();
    });
  });

  describe("extractRavenColonialBuildId", () => {
    it("extracts UUID cleanly and ignores trailing query/fragment fragments", () => {
      expect(
        extractRavenColonialBuildId(
          "https://ravencolonial.com/#build=220b4ba8-ad69-427e-99b8-39da23d270c3",
        ),
      ).toBe("220b4ba8-ad69-427e-99b8-39da23d270c3");
      expect(
        extractRavenColonialBuildId(
          "https://ravencolonial.com/#build=abc-123&tab=commodities",
        ),
      ).toBe("abc-123");
      expect(
        extractRavenColonialBuildId("https://ravencolonial.com/#sys=Sol"),
      ).toBeNull();
      expect(extractRavenColonialBuildId("https://example.com")).toBeNull();
    });
  });

  describe("computeProgressPercent", () => {
    it("guards division by zero and clamps to 0..100 integer range", () => {
      expect(computeProgressPercent(0, 0)).toBeNull();
      expect(computeProgressPercent(-10, 5)).toBeNull();
      expect(computeProgressPercent(1000, 250)).toBe(75);
      expect(computeProgressPercent(1000, 333)).toBe(67);
      expect(computeProgressPercent(100, -10)).toBe(100);
      expect(computeProgressPercent(100, 150)).toBe(0);
    });
  });
});
