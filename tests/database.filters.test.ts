const mockPrisma = {
  colonizationData: {
    findMany: jest.fn(),
  },
  participantOnProject: {
    findMany: jest.fn(),
  },
  $disconnect: jest.fn(),
};

jest.mock("@prisma/adapter-better-sqlite3", () => ({
  PrismaBetterSqlite3: jest.fn(() => ({})),
}));

jest.mock("@prisma/client", () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

import {
  calculateDynamicTimeLeft,
  countColonizationActiveProjects,
  getParticipantsByColonizationIds,
  queryColonizationProjects,
} from "../utils/database";

describe("database filters, expiry, and batching", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("distinguishes finite project hitting 0 from infinite sentinel (0)", () => {
    const createdAt = new Date(1_000_000);
    const finiteExpiredAtExactSecond: any = {
      timeLeft: 60,
      createdAt,
    };
    expect(
      calculateDynamicTimeLeft(finiteExpiredAtExactSecond, 1_000_000 + 60_000),
    ).toBe(-1);

    const infiniteProject: any = {
      timeLeft: 0,
      createdAt,
    };
    expect(
      calculateDynamicTimeLeft(infiniteProject, 1_000_000 + 60_000),
    ).toBe(0);
  });

  it("queries projects and total count in a single DB call and applies systemName filter", async () => {
    const now = new Date();
    mockPrisma.colonizationData.findMany.mockResolvedValue([
      {
        id: 1,
        projectName: "p1",
        systemName: "Sol",
        timeLeft: 3600,
        positionX: 0,
        positionY: 0,
        positionZ: 0,
        isPrimaryPort: true,
        progress: 10,
        isCompleted: false,
        createdAt: now,
      },
      {
        id: 2,
        projectName: "p2",
        systemName: "Sol",
        timeLeft: 7200,
        positionX: 0,
        positionY: 0,
        positionZ: 0,
        isPrimaryPort: false,
        progress: 20,
        isCompleted: false,
        createdAt: now,
      },
    ]);

    const result = await queryColonizationProjects(1, 1, {
      systemName: "Sol",
      isPrimaryPort: true,
      starPortType: "t3_starport_t3",
    });

    expect(mockPrisma.colonizationData.findMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.colonizationData.findMany).toHaveBeenCalledWith({
      where: {
        isCompleted: false,
        systemName: { contains: "Sol" },
        isPrimaryPort: true,
        starPortType: "t3_starport_t3",
      },
    });
    expect(result.items).toHaveLength(1);
    expect(result.total).toBe(2);
  });

  it("passes filters through countColonizationActiveProjects", async () => {
    const now = new Date();
    mockPrisma.colonizationData.findMany.mockResolvedValue([
      {
        id: 1,
        timeLeft: 3600,
        positionX: 0,
        positionY: 0,
        positionZ: 0,
        isCompleted: false,
        createdAt: now,
      },
    ]);

    const count = await countColonizationActiveProjects({
      architect: "Jameson",
      position: { x: 0, y: 0, z: 0 },
    });

    expect(count).toBe(1);
    expect(mockPrisma.colonizationData.findMany).toHaveBeenCalledWith({
      where: {
        isCompleted: false,
        architect: { contains: "Jameson" },
      },
    });
  });

  it("batch-fetches participants for multiple projects in one query", async () => {
    mockPrisma.participantOnProject.findMany.mockResolvedValue([
      { colonizationDataId: 1, participant: { userId: "111" } },
      { colonizationDataId: 1, participant: { userId: "222" } },
      { colonizationDataId: 3, participant: { userId: "333" } },
    ]);

    const grouped = await getParticipantsByColonizationIds([1, 2, 3]);

    expect(mockPrisma.participantOnProject.findMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.participantOnProject.findMany).toHaveBeenCalledWith({
      where: { colonizationDataId: { in: [1, 2, 3] } },
      include: { participant: true },
    });
    expect(grouped.get(1)).toEqual(["111", "222"]);
    expect(grouped.get(2)).toEqual([]);
    expect(grouped.get(3)).toEqual(["333"]);
  });
});
