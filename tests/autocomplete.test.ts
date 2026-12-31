const mockQueryColonizationProjects = jest.fn();
const mockSearchSystems = jest.fn();

jest.mock("../utils/database", () => ({
  queryColonizationProjects: (...args: any[]) =>
    mockQueryColonizationProjects(...args),
}));

jest.mock("../utils/edServerTick", () => {
  const actual = jest.requireActual("../utils/edServerTick");
  return {
    __esModule: true,
    ...actual,
    default: class {
      searchSystems(...args: any[]) {
        return mockSearchSystems(...args);
      }
    },
  };
});

import interactionAutocompleteHandler from "../handlers/interactions/autocompleteInteraction";

function createAutocompleteMock(
  focusedName: string,
  focusedValue: string,
  otherOptions: Record<string, string | null> = {},
  commandName: string = "wing",
) {
  const respond = jest.fn().mockResolvedValue(undefined);
  const interaction: any = {
    commandName,
    options: {
      getFocused: jest.fn(() => ({ name: focusedName, value: focusedValue })),
      getString: jest.fn((key: string) => otherOptions[key] ?? null),
    },
    respond,
  };
  return { interaction, respond };
}

describe("interactionAutocompleteHandler", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("responds with matching activities filtered by platform", async () => {
    const pcMock = createAutocompleteMock("activity", "oper", {
      platform: "pc",
    });
    await interactionAutocompleteHandler(pcMock.interaction);
    expect(pcMock.respond).toHaveBeenCalledWith([
      { name: "Operations", value: "operations" },
    ]);

    const xboxMock = createAutocompleteMock("activity", "oper", {
      platform: "xbox",
    });
    await interactionAutocompleteHandler(xboxMock.interaction);
    expect(xboxMock.respond).toHaveBeenCalledWith([]);
  });

  it("responds with sub_activity options based on selected activity", async () => {
    const { interaction, respond } = createAutocompleteMock(
      "sub_activity",
      "fire",
      { activity: "operations" },
    );
    await interactionAutocompleteHandler(interaction);
    expect(respond).toHaveBeenCalledWith([
      { name: "Firestorm Rescue", value: "firestorm_rescue" },
    ]);
  });

  it("queries active colonization projects for colonization_project option", async () => {
    mockQueryColonizationProjects.mockResolvedValue({
      items: [{ projectName: "sol_hub", systemName: "Sol" }],
      total: 1,
    });

    const { interaction, respond } = createAutocompleteMock(
      "colonization_project",
      "Sol Hub",
    );
    await interactionAutocompleteHandler(interaction);

    expect(mockQueryColonizationProjects).toHaveBeenCalledWith(1, 25, {
      projectName: "sol_hub",
    });
    expect(respond).toHaveBeenCalledWith([
      { name: "sol_hub (Sol)", value: "sol_hub" },
    ]);
  });

  it("silently ignores stale 10062 autocomplete errors", async () => {
    const { interaction, respond } = createAutocompleteMock("activity", "op");
    respond.mockRejectedValueOnce({ code: 10062 });
    await expect(
      interactionAutocompleteHandler(interaction),
    ).resolves.not.toThrow();
  });

  it("suggests friendly `when` presets and previews custom input", async () => {
    const emptyMock = createAutocompleteMock("when", "");
    await interactionAutocompleteHandler(emptyMock.interaction);
    const emptyChoices = emptyMock.respond.mock.calls[0][0];
    expect(emptyChoices[0]).toEqual({ name: "Now (right away)", value: "now" });
    expect(emptyChoices.some((c: any) => c.value === "30m")).toBe(true);

    const customMock = createAutocompleteMock("when", "1h 15m");
    await interactionAutocompleteHandler(customMock.interaction);
    expect(customMock.respond.mock.calls[0][0][0]).toEqual({
      name: "In 1h 15m (1h 15m)",
      value: "1h 15m",
    });
  });

  it("suggests friendly `duration` presets", async () => {
    const { interaction, respond } = createAutocompleteMock("duration", "2");
    await interactionAutocompleteHandler(interaction);
    const choices = respond.mock.calls[0][0];
    expect(choices.some((c: any) => c.value === "2h")).toBe(true);
  });

  it("autocompletes `/lastservertick` system_name via edservertick.de", async () => {
    const defaultMock = createAutocompleteMock(
      "system_name",
      "",
      {},
      "lastservertick",
    );
    await interactionAutocompleteHandler(defaultMock.interaction);
    expect(defaultMock.respond).toHaveBeenCalledWith([
      { name: "Sol (default)", value: "10477373803:Sol" },
    ]);

    mockSearchSystems.mockResolvedValue([
      { system_address: 3932277478106, name: "Shinrarta Dezhra" },
    ]);
    const searchMock = createAutocompleteMock(
      "system_name",
      "shin",
      {},
      "lastservertick",
    );
    await interactionAutocompleteHandler(searchMock.interaction);
    expect(searchMock.respond).toHaveBeenCalledWith([
      { name: "Shinrarta Dezhra", value: "3932277478106:Shinrarta Dezhra" },
    ]);
  });

  it("autocompletes project_name on colonization management commands", async () => {
    mockQueryColonizationProjects.mockResolvedValue({
      items: [{ projectName: "alpha_port", systemName: "Lave" }],
      total: 1,
    });
    const { interaction, respond } = createAutocompleteMock(
      "project_name",
      "alpha",
      {},
      "colonization_update",
    );
    await interactionAutocompleteHandler(interaction);
    expect(respond).toHaveBeenCalledWith([
      { name: "alpha_port (Lave)", value: "alpha_port" },
    ]);
  });
});
