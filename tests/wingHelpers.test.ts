import {
  getActivityName,
  getGameModeName,
  getGameVersionName,
  getPlatformName,
  getWingMessageTitle,
  normalizeHoursInput,
} from "../handlers/interactions/commandInteractions/wingInteraction";
import { AppSettings } from "../utils/settings";

describe("wingInteraction helpers", () => {
  describe("getGameModeName", () => {
    it("handles own_pg with user nickname", () => {
      expect(getGameModeName("own_pg", "CMDR Jameson")).toBe(
        "CMDR Jameson Private Group",
      );
    });

    it("resolves standard game mode choice values to labels", () => {
      expect(getGameModeName("open_play", "Test")).toBe("Open Play");
      expect(getGameModeName("tf_pg", "Test")).toBe("Fatherhood Private Group");
      expect(getGameModeName("axin_pg", "Test")).toBe(
        "Anti-Xeno Initiative PG",
      );
      expect(getGameModeName("squadron_pg", "Test")).toBe(
        "Squadron Private Group",
      );
    });
  });

  describe("getGameVersionName", () => {
    it("downgrades Odyssey, Horizon 4.0, and unspecified console versions to Horizon 3.8", () => {
      expect(getGameVersionName("xbox", "odyssey")).toBe(
        AppSettings.DEFAULT_CONSOLE_GAME_VERSION,
      );
      expect(getGameVersionName("ps", "horizon_four_zero")).toBe(
        AppSettings.DEFAULT_CONSOLE_GAME_VERSION,
      );
      expect(getGameVersionName("xbox", undefined)).toBe(
        AppSettings.DEFAULT_CONSOLE_GAME_VERSION,
      );
    });

    it("preserves Beyond and Any on console platforms (fixes always-truthy bug)", () => {
      expect(getGameVersionName("xbox", "beyond")).toBe(
        "Elite Dangerous Beyond",
      );
      expect(getGameVersionName("ps", "any")).toBe("Any Version");
    });

    it("preserves Odyssey on PC and defaults unspecified PC version to Odyssey", () => {
      expect(getGameVersionName("pc", "odyssey")).toBe(
        "Elite Dangerous Odyssey",
      );
      expect(getGameVersionName("pc", undefined)).toBe(
        AppSettings.DEFAULT_PC_GAME_VERSION,
      );
    });
  });

  describe("getActivityName", () => {
    it("maps Odyssey/Live 4.0 activities to Any on console and resolves new activities on PC", () => {
      expect(getActivityName("xbox", "cz_g")).toBe("Any");
      expect(getActivityName("ps", "ground_stuffs")).toBe("Any");
      expect(getActivityName("xbox", "operations")).toBe("Any");
      expect(getActivityName("ps", "powerplay")).toBe("Any");
      expect(getActivityName("xbox", "colonization")).toBe("Any");
      expect(getActivityName("xbox", "exobiology")).toBe("Any");
      expect(getActivityName("pc", "cz_g")).toBe("Conflict Zone (Ground)");
      expect(getActivityName("pc", "operations")).toBe("Operations");
      expect(getActivityName("pc", "piracy")).toBe("Piracy");
      expect(getActivityName("pc", "multi_crew")).toBe("Multi-Crew");
    });

    it("preserves custom free-text activity names instead of rejecting", () => {
      expect(getActivityName("pc", "Canyon Racing")).toBe("Canyon Racing");
      expect(getActivityName("xbox", "Buckyball Run")).toBe("Buckyball Run");
    });
  });

  describe("normalizeHoursInput", () => {
    it("keeps values <= 10 as hours and converts values > 10 from minutes to hours", () => {
      expect(normalizeHoursInput(0)).toBe(0);
      expect(normalizeHoursInput(6)).toBe(6);
      expect(normalizeHoursInput(10)).toBe(10);
      expect(normalizeHoursInput(30)).toBe(0.5);
      expect(normalizeHoursInput(90)).toBe(1.5);
    });
  });

  describe("getPlatformName & getWingMessageTitle", () => {
    it("returns matching labels and titles", () => {
      expect(getPlatformName("pc")).toBe("PC");
      expect(getPlatformName("xbox")).toBe("Xbox");
      expect(getPlatformName("ps")).toBe("PlayStation");
      expect(getWingMessageTitle("xbox")).toBe(
        AppSettings.XBOX_WING_REQUEST_INTERACTION_TITLE,
      );
    });
  });

  it("keeps AppSettings.BOT_WING_FIELDS immutable (readonly)", () => {
    expect(AppSettings.BOT_WING_FIELDS).toHaveLength(8);
    expect(AppSettings.BOT_WING_FIELDS).toContain(AppSettings.WING_FIELD_SPOTS);
    expect(AppSettings.BOT_WING_FIELDS).toContain(
      AppSettings.WING_FIELD_PLAYERS_JOINED,
    );
  });
});
