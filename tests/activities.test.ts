import {
  ACTIVITY_REGISTRY,
  findActivity,
  isActivityAvailableOnPlatform,
  MULTI_CREW_MAX_SPOTS,
  OPEN_GROUP_DEFAULT_SPOTS,
  resolveActivitySpots,
  resolveSubActivityName,
  searchActivities,
  searchSubActivities,
  STANDARD_WING_DEFAULT_SPOTS,
  STANDARD_WING_MAX_SPOTS,
} from "../utils/activities";

describe("utils/activities", () => {
  it("contains 28 unique activities with valid metadata and unique sub-activities", () => {
    expect(ACTIVITY_REGISTRY).toHaveLength(28);

    const seenValues = new Set<string>();
    for (const activity of ACTIVITY_REGISTRY) {
      expect(seenValues.has(activity.value)).toBe(false);
      seenValues.add(activity.value);
      expect(activity.name.trim().length).toBeGreaterThan(0);
      expect(activity.defaultSpots).toBeGreaterThanOrEqual(1);
      if (activity.maxSpots !== null) {
        expect(activity.defaultSpots).toBeLessThanOrEqual(activity.maxSpots);
      }
      if (activity.subActivities) {
        const subValues = new Set<string>();
        for (const sub of activity.subActivities) {
          expect(subValues.has(sub.value)).toBe(false);
          subValues.add(sub.value);
        }
      }
    }
  });

  describe("findActivity", () => {
    it("matches by value or case-insensitive display name", () => {
      expect(findActivity("operations")?.name).toBe("Operations");
      expect(findActivity("Powerplay 2.0")?.value).toBe("powerplay");
      expect(findActivity("UNKNOWN CUSTOM")).toBeUndefined();
      expect(findActivity("")).toBeUndefined();
    });
  });

  describe("searchActivities", () => {
    it("caps autocomplete results to 25 and prioritizes prefix matches", () => {
      const allResults = searchActivities("", "pc", 25);
      expect(allResults).toHaveLength(25);

      const opsResults = searchActivities("op", "pc", 25);
      expect(opsResults[0].value).toBe("operations");
    });

    it("hides Live 4.0 and Odyssey-only activities on Xbox/PS", () => {
      const consoleValues = searchActivities("", "xbox", 25).map(
        (a) => a.value,
      );
      expect(consoleValues).not.toContain("operations");
      expect(consoleValues).not.toContain("powerplay");
      expect(consoleValues).not.toContain("colonization");
      expect(consoleValues).not.toContain("exobiology");
      expect(consoleValues).not.toContain("surface_mining");
      expect(consoleValues).not.toContain("squadron_ops");
      expect(consoleValues).not.toContain("cz_g");
      expect(consoleValues).toContain("piracy");
      expect(consoleValues).toContain("multi_crew");
      expect(consoleValues).toContain("bgs");
    });
  });

  describe("searchSubActivities & resolveSubActivityName", () => {
    it("returns all 6 Operations scenarios and resolves labels or custom text", () => {
      const scenarios = searchSubActivities("operations", "", 25);
      expect(scenarios).toHaveLength(6);
      expect(scenarios.map((s) => s.value)).toEqual([
        "tactical_takedown",
        "firestorm_rescue",
        "reclamation_point",
        "biohazard_takedown",
        "rapid_response",
        "terminal_prosecution",
      ]);

      const ops = findActivity("operations");
      expect(resolveSubActivityName(ops, "firestorm_rescue")).toBe(
        "Firestorm Rescue",
      );
      expect(resolveSubActivityName(ops, "Custom Squad Objective")).toBe(
        "Custom Squad Objective",
      );
    });

    it("filters Powerplay 2.0 and Mining sub-activities cleanly", () => {
      expect(
        searchSubActivities("mining", "rhino", 25).map((s) => s.value),
      ).toEqual(["surface_mining_rhino"]);
      expect(
        searchSubActivities("powerplay", "acqui", 25).map((s) => s.value),
      ).toEqual(["acquisition"]);
      expect(searchSubActivities(null, "", 25)).toEqual([]);
    });
  });

  describe("resolveActivitySpots", () => {
    it("uses 3 default / 4 max for standard wings and Operations", () => {
      const ops = findActivity("operations");
      expect(resolveActivitySpots(ops, null)).toBe(STANDARD_WING_DEFAULT_SPOTS);
      expect(resolveActivitySpots(ops, 4)).toBe(4);
      expect(resolveActivitySpots(ops, 8)).toBe(STANDARD_WING_MAX_SPOTS);

      const bounty = findActivity("bounty_hunting");
      expect(resolveActivitySpots(bounty, undefined)).toBe(
        STANDARD_WING_DEFAULT_SPOTS,
      );
      expect(resolveActivitySpots(bounty, 40)).toBe(STANDARD_WING_MAX_SPOTS);

      // Custom unknown activity falls back to standard wing limits
      expect(resolveActivitySpots(undefined, null)).toBe(
        STANDARD_WING_DEFAULT_SPOTS,
      );
      expect(resolveActivitySpots(undefined, 10)).toBe(STANDARD_WING_MAX_SPOTS);
    });

    it("uses 2 default / 2 max for Multi-Crew", () => {
      const multiCrew = findActivity("multi_crew");
      expect(resolveActivitySpots(multiCrew, null)).toBe(MULTI_CREW_MAX_SPOTS);
      expect(resolveActivitySpots(multiCrew, 4)).toBe(MULTI_CREW_MAX_SPOTS);
      expect(resolveActivitySpots(multiCrew, 1)).toBe(1);
    });

    it("enforces no upper limit for open/large group ops", () => {
      for (const value of [
        "ax_conflict_zone",
        "powerplay",
        "bgs",
        "colonization",
        "squadron_ops",
        "cg",
        "carrier_logistics",
        "pvp",
      ]) {
        const def = findActivity(value);
        expect(resolveActivitySpots(def, null)).toBe(OPEN_GROUP_DEFAULT_SPOTS);
        expect(resolveActivitySpots(def, 8)).toBe(8);
        expect(resolveActivitySpots(def, 40)).toBe(40);
        expect(resolveActivitySpots(def, 100)).toBe(100);
      }
    });
  });

  describe("isActivityAvailableOnPlatform", () => {
    it("allows all activities on PC and restricts Live 4.0/Odyssey on console", () => {
      const ops = findActivity("operations")!;
      const pp = findActivity("powerplay")!;
      const piracy = findActivity("piracy")!;

      expect(isActivityAvailableOnPlatform(ops, "pc")).toBe(true);
      expect(isActivityAvailableOnPlatform(ops, "xbox")).toBe(false);
      expect(isActivityAvailableOnPlatform(pp, "ps")).toBe(false);
      expect(isActivityAvailableOnPlatform(piracy, "xbox")).toBe(true);
    });
  });
});
