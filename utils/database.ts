import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import {
  ColonizationData,
  PrismaClient,
  SystemTrafficCache,
} from "@prisma/client";
import { calculateDistance, parseCachedJson } from "./helpers";
import { Position, SystemInfo } from "./models";
import { RavenColonialProgress } from "./ravenTypes";
import { AppSettings } from "./settings";

const databaseUrl = process.env.DATABASE_URL ?? "file:./database.db";
const adapter = new PrismaBetterSqlite3({ url: databaseUrl });
export const prisma = new PrismaClient({ adapter });

export interface ColonizationFilters {
  projectName?: string;
  systemName?: string;
  architect?: string;
  position?: Position;
  isPrimaryPort?: boolean;
  starPortType?: string;
}

export interface ColonizationQueryResult {
  items: ColonizationData[];
  total: number;
}

function isInfiniteProject(project: ColonizationData): boolean {
  return (
    project.timeLeft === 0 ||
    project.timeLeft === null ||
    project.timeLeft === undefined
  );
}

/**
 * Calculate dynamic time left for a colonization project.
 * Returns 0 for infinite/no-deadline projects, positive seconds while active,
 * and negative seconds when expired (a finite project hitting 0 returns -1 so
 * callers never confuse expiry with the 0 = no-deadline sentinel).
 */
export function calculateDynamicTimeLeft(
  project: ColonizationData,
  nowMs: number = Date.now(),
): number {
  if (isInfiniteProject(project)) return 0;

  const createdAtMs = new Date(project.createdAt).getTime();
  const timeElapsed = Math.floor((nowMs - createdAtMs) / 1000);
  const remaining = project.timeLeft! - timeElapsed;

  return remaining === 0 ? -1 : remaining;
}

/**
 * Apply dynamic timeLeft calculation to a single project.
 */
export function applyDynamicTimeLeft(
  project: ColonizationData,
  nowMs: number = Date.now(),
): ColonizationData {
  return {
    ...project,
    timeLeft: calculateDynamicTimeLeft(project, nowMs),
  };
}

/**
 * Apply dynamic timeLeft calculation to multiple projects.
 */
export function applyDynamicTimeLeftToArray(
  projects: ColonizationData[],
  nowMs: number = Date.now(),
): ColonizationData[] {
  return projects.map((project) => applyDynamicTimeLeft(project, nowMs));
}

function buildColonizationWhereClause(
  filters: ColonizationFilters,
): Record<string, any> {
  const whereClause: Record<string, any> = {
    isCompleted: false,
  };

  if (filters.architect && filters.architect.trim() !== "") {
    whereClause.architect = { contains: filters.architect.trim() };
  }

  if (filters.projectName && filters.projectName.trim() !== "") {
    whereClause.projectName = { contains: filters.projectName.trim() };
  }

  if (filters.systemName && filters.systemName.trim() !== "") {
    whereClause.systemName = { contains: filters.systemName.trim() };
  }

  if (filters.isPrimaryPort !== undefined) {
    whereClause.isPrimaryPort = filters.isPrimaryPort;
  }

  if (filters.starPortType && filters.starPortType.trim() !== "") {
    whereClause.starPortType = filters.starPortType.trim();
  }

  return whereClause;
}

function filterActiveProjects(
  projects: ColonizationData[],
  nowMs: number = Date.now(),
): ColonizationData[] {
  const active: ColonizationData[] = [];

  for (const project of projects) {
    const infinite = isInfiniteProject(project);
    const dynamicTimeLeft = calculateDynamicTimeLeft(project, nowMs);
    if (infinite || dynamicTimeLeft > 0) {
      active.push({ ...project, timeLeft: dynamicTimeLeft });
    }
  }

  return active;
}

type ProjectWithDistance = ColonizationData & { distance?: number };

function createSortComparator(withDistance: boolean) {
  return (a: ProjectWithDistance, b: ProjectWithDistance): number => {
    // 1. Distance (if reference position provided) - closer first
    if (
      withDistance &&
      a.distance !== undefined &&
      b.distance !== undefined &&
      a.distance !== b.distance
    ) {
      return a.distance - b.distance;
    }

    // 2. Time Left - less time first; 0 (no deadline) moves to end
    const aTimeLeft = a.timeLeft ?? 0;
    const bTimeLeft = b.timeLeft ?? 0;
    const aSortValue = aTimeLeft === 0 ? Number.MAX_SAFE_INTEGER : aTimeLeft;
    const bSortValue = bTimeLeft === 0 ? Number.MAX_SAFE_INTEGER : bTimeLeft;
    if (aSortValue !== bSortValue) {
      return aSortValue - bSortValue;
    }

    // 3. Primary Port - primary ports first
    if (a.isPrimaryPort !== b.isPrimaryPort) {
      return b.isPrimaryPort ? 1 : -1;
    }

    // 4. Progress - less progress first (more work needed)
    const aProgress = a.progress ?? 0;
    const bProgress = b.progress ?? 0;
    if (aProgress !== bProgress) {
      return aProgress - bProgress;
    }

    return 0;
  };
}

function hasValidPosition(item: ColonizationData): boolean {
  return (
    item.positionX !== null &&
    item.positionX !== undefined &&
    item.positionY !== null &&
    item.positionY !== undefined &&
    item.positionZ !== null &&
    item.positionZ !== undefined
  );
}

/**
 * Fetches, filters, sorts, and paginates active colonization projects in a single DB query,
 * returning both the current page slice and the matching total count.
 */
export async function queryColonizationProjects(
  page: number = 1,
  pageSize: number = 5,
  filters: ColonizationFilters = {},
): Promise<ColonizationQueryResult> {
  try {
    const safePage = Math.max(1, page);
    const safePageSize = Math.max(1, pageSize);
    const skip = (safePage - 1) * safePageSize;

    const allData = await prisma.colonizationData.findMany({
      where: buildColonizationWhereClause(filters),
    });

    const activeProjects = filterActiveProjects(allData);

    let sortedData: ProjectWithDistance[];
    if (filters.position) {
      const refPos = filters.position;
      sortedData = activeProjects
        .filter(hasValidPosition)
        .map((item) => ({
          ...item,
          distance: calculateDistance(refPos, {
            x: item.positionX!,
            y: item.positionY!,
            z: item.positionZ!,
          }),
        }))
        .sort(createSortComparator(true));
    } else {
      sortedData = activeProjects.sort(createSortComparator(false));
    }

    return {
      items: sortedData.slice(skip, skip + safePageSize),
      total: sortedData.length,
    };
  } catch (error) {
    console.error("Error fetching colonization data:", error);
    throw error;
  }
}

export async function addColonizationData(
  colonization_data: Omit<ColonizationData, "id">,
): Promise<number> {
  try {
    const result = await prisma.colonizationData.create({
      data: colonization_data,
    });
    return result.id;
  } catch (error) {
    console.error("Error adding colonization data:", error);
    throw error;
  }
}

export async function getColonizationDataById(
  id: number,
): Promise<ColonizationData | null> {
  try {
    const result = await prisma.colonizationData.findUnique({
      where: { id },
    });

    if (!result) return null;

    return applyDynamicTimeLeft(result);
  } catch (error) {
    console.error("Error fetching colonization data by ID:", error);
    throw error;
  }
}

export async function getColonizationDataByProjectName(
  projectName: string,
): Promise<ColonizationData | null> {
  try {
    const result = await prisma.colonizationData.findFirst({
      where: { projectName },
    });

    if (!result) return null;

    return applyDynamicTimeLeft(result);
  } catch (error) {
    console.error("Error fetching colonization data by project name:", error);
    throw error;
  }
}

export async function getAllColonizationData(
  page: number = 1,
  pageSize: number = 5,
  projectName?: string,
  architect?: string,
  position?: Position,
  isPrimaryPort?: boolean,
  starPortType?: string,
  systemName?: string,
): Promise<ColonizationData[]> {
  const { items } = await queryColonizationProjects(page, pageSize, {
    projectName,
    architect,
    position,
    isPrimaryPort,
    starPortType,
    systemName,
  });
  return items;
}

export async function getParticipantsByColonizationId(
  colonizationId: number,
): Promise<string[]> {
  try {
    const participantProjects = await prisma.participantOnProject.findMany({
      where: { colonizationDataId: colonizationId },
      include: { participant: true },
    });
    return participantProjects.map((pp) => pp.participant.userId);
  } catch (error) {
    console.error("Error fetching participants by colonization ID:", error);
    throw error;
  }
}

/**
 * Batch-fetches participants for multiple colonization projects in a single query.
 */
export async function getParticipantsByColonizationIds(
  colonizationIds: number[],
): Promise<Map<number, string[]>> {
  const result = new Map<number, string[]>();
  for (const id of colonizationIds) {
    result.set(id, []);
  }
  if (colonizationIds.length === 0) {
    return result;
  }

  try {
    const rows = await prisma.participantOnProject.findMany({
      where: { colonizationDataId: { in: colonizationIds } },
      include: { participant: true },
    });
    for (const row of rows) {
      const list = result.get(row.colonizationDataId) ?? [];
      list.push(row.participant.userId);
      result.set(row.colonizationDataId, list);
    }
    return result;
  } catch (error) {
    console.error("Error batch fetching participants:", error);
    throw error;
  }
}

export async function countColonizationActiveProjects(
  filters: ColonizationFilters = {},
): Promise<number> {
  try {
    const allProjects = await prisma.colonizationData.findMany({
      where: buildColonizationWhereClause(filters),
    });

    const active = filterActiveProjects(allProjects);
    if (filters.position) {
      return active.filter(hasValidPosition).length;
    }
    return active.length;
  } catch (error) {
    console.error("Error counting active colonization projects:", error);
    throw error;
  }
}

export async function participateInColonizationData(
  colonizationId: number,
  userId: string,
): Promise<any> {
  try {
    return await prisma.$transaction(async (tx) => {
      const participant = await tx.participant.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });

      return await tx.participantOnProject.create({
        data: {
          participantId: participant.id,
          colonizationDataId: colonizationId,
        },
      });
    });
  } catch (error) {
    console.error("Error creating participant:", error);
    throw error;
  }
}

export async function markColonizationDataAsCompleted(
  id: number,
): Promise<void> {
  try {
    await prisma.colonizationData.update({
      where: { id },
      data: { isCompleted: true },
    });
  } catch (error) {
    console.error("Error marking colonization data as completed:", error);
    throw error;
  }
}

export async function updateColonizationData(
  id: number,
  updates: Partial<ColonizationData>,
): Promise<void> {
  try {
    await prisma.colonizationData.update({
      where: { id },
      data: updates,
    });
  } catch (error) {
    console.error("Error updating colonization data:", error);
    throw error;
  }
}

export async function removeColonizationDataById(id: number): Promise<void> {
  try {
    await prisma.colonizationData.delete({
      where: { id },
    });
  } catch (error) {
    console.error("Error removing colonization data:", error);
    throw error;
  }
}

export async function removeColonizationDataByProjectName(
  projectName: string,
): Promise<void> {
  try {
    await prisma.colonizationData.deleteMany({
      where: { projectName },
    });
  } catch (error) {
    console.error("Error removing colonization data by project name:", error);
    throw error;
  }
}

export async function getSystemInfoFromCache(
  systemName: string,
): Promise<SystemInfo | null> {
  try {
    const cached = await prisma.systemInfoCache.findUnique({
      where: { systemName: systemName.toLowerCase() },
    });

    if (!cached) {
      return null;
    }

    return {
      name: cached.systemName,
      coords: {
        x: cached.positionX,
        y: cached.positionY,
        z: cached.positionZ,
      },
      coordsLocked: cached.coordsLocked,
    };
  } catch (error) {
    console.error("Error fetching system info from cache:", error);
    throw error;
  }
}

export async function getSystemInfoFromCacheWithAge(
  systemName: string,
  maxAgeHours: number = 24,
): Promise<{ systemInfo: SystemInfo | null; isExpired: boolean }> {
  try {
    const cached = await prisma.systemInfoCache.findUnique({
      where: { systemName: systemName.toLowerCase() },
    });

    if (!cached) {
      return { systemInfo: null, isExpired: false };
    }

    const cacheAge = Date.now() - cached.updatedAt.getTime();
    const maxAge = maxAgeHours * AppSettings.HOURS_TO_MILISEC;
    const isExpired = cacheAge > maxAge;

    const systemInfo: SystemInfo = {
      name: cached.systemName,
      coords: {
        x: cached.positionX,
        y: cached.positionY,
        z: cached.positionZ,
      },
      coordsLocked: cached.coordsLocked,
    };

    return { systemInfo, isExpired };
  } catch (error) {
    console.error("Error fetching system info from cache with age:", error);
    throw error;
  }
}

export async function cacheSystemInfo(systemInfo: SystemInfo): Promise<void> {
  try {
    const key = systemInfo.name.toLowerCase();
    await prisma.systemInfoCache.upsert({
      where: { systemName: key },
      update: {
        positionX: systemInfo.coords.x,
        positionY: systemInfo.coords.y,
        positionZ: systemInfo.coords.z,
        coordsLocked: systemInfo.coordsLocked,
        updatedAt: new Date(),
      },
      create: {
        systemName: key,
        positionX: systemInfo.coords.x,
        positionY: systemInfo.coords.y,
        positionZ: systemInfo.coords.z,
        coordsLocked: systemInfo.coordsLocked,
      },
    });
  } catch (error) {
    console.error("Error caching system info:", error);
    throw error;
  }
}

export async function clearSystemInfoCache(): Promise<void> {
  try {
    await prisma.systemInfoCache.deleteMany({});
  } catch (error) {
    console.error("Error clearing system info cache:", error);
    throw error;
  }
}

export async function removeParticipantFromProject(
  colonizationId: number,
  userId: string,
): Promise<void> {
  try {
    const participant = await prisma.participant.findUnique({
      where: { userId },
    });

    if (!participant) {
      throw new Error("Participant not found");
    }

    await prisma.participantOnProject.delete({
      where: {
        participantId_colonizationDataId: {
          participantId: participant.id,
          colonizationDataId: colonizationId,
        },
      },
    });
  } catch (error) {
    console.error("Error removing participant from project:", error);
    throw error;
  }
}

export async function getSystemInfoCacheStats(): Promise<{
  totalEntries: number;
  oldestEntry: Date | null;
  newestEntry: Date | null;
}> {
  try {
    const stats = await prisma.systemInfoCache.aggregate({
      _count: { id: true },
      _min: { createdAt: true },
      _max: { updatedAt: true },
    });

    return {
      totalEntries: stats._count.id || 0,
      oldestEntry: stats._min.createdAt,
      newestEntry: stats._max.updatedAt,
    };
  } catch (error) {
    console.error("Error fetching cache stats:", error);
    throw error;
  }
}

function isCacheFresh(updatedAt: Date, maxAgeMs: number): boolean {
  return Date.now() - updatedAt.getTime() <= maxAgeMs;
}

export async function cacheColonizationProgress(
  buildId: string,
  data: RavenColonialProgress,
): Promise<void> {
  try {
    const serialized = JSON.stringify(data);
    await prisma.ravenColonialCache.upsert({
      where: { buildId },
      update: {
        data: serialized,
        updatedAt: new Date(),
      },
      create: {
        buildId,
        data: serialized,
      },
    });
  } catch (error) {
    console.error("Error caching RavenColonial progress:", error);
    throw error;
  }
}

export async function getColonizationProgressCache(
  buildId: string,
): Promise<RavenColonialProgress | null> {
  try {
    const cached = await prisma.ravenColonialCache.findUnique({
      where: { buildId },
    });

    if (
      cached &&
      isCacheFresh(cached.updatedAt, AppSettings.DEFAULT_RAVENCOLONIAL_TIMEOUT)
    ) {
      return parseCachedJson<RavenColonialProgress>(
        cached.data,
        `ravenColonial:${buildId}`,
      );
    }
  } catch (error) {
    console.error("Error fetching RavenColonial progress cache:", error);
    throw error;
  }
  return null;
}

export async function getSystemTrafficFromCache(
  systemName: string,
): Promise<SystemTrafficCache | null> {
  try {
    const cached = await prisma.systemTrafficCache.findUnique({
      where: { systemName: systemName.toLowerCase() },
    });

    if (
      cached &&
      isCacheFresh(cached.updatedAt, AppSettings.DEFAULT_EDSM_TRAFFIC_TIMEOUT)
    ) {
      return cached;
    }
  } catch (error) {
    console.error("Error fetching system traffic from cache:", error);
    throw error;
  }

  return null;
}

export async function cacheSystemTraffic(
  systemName: string,
  data: unknown,
): Promise<void> {
  try {
    const key = systemName.toLowerCase();
    const serialized = JSON.stringify(data);
    await prisma.systemTrafficCache.upsert({
      where: { systemName: key },
      update: {
        data: serialized,
        updatedAt: new Date(),
      },
      create: {
        systemName: key,
        data: serialized,
      },
    });
  } catch (error) {
    console.error("Error caching system traffic data:", error);
    throw error;
  }
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}

export default prisma;
