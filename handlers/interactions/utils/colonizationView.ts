import { ColonizationData } from "@prisma/client";
import { randomBytes } from "crypto";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  Guild,
} from "discord.js";
import {
  ColonizationFilters,
  getParticipantsByColonizationIds,
  queryColonizationProjects,
  updateColonizationData,
} from "../../../utils/database";
import { clampText } from "../../../utils/embedUtils";
import {
  calculateDistance,
  formatTimeFromSeconds,
} from "../../../utils/helpers";
import { resolveMemberDisplayNames } from "../../../utils/memberResolver";
import { RavenColonial } from "../../../utils/ravenColonial";
import { AppSettings } from "../../../utils/settings";
import CreateButtons from "./createButtons";

const PAGE_SIZE = 5;

interface StoredPaginationState {
  filters: ColonizationFilters;
  referenceSystem?: string;
  expiresAt: number;
}

const paginationStore = new Map<string, StoredPaginationState>();

function pruneExpiredTokens(nowMs: number = Date.now()): void {
  for (const [token, entry] of paginationStore.entries()) {
    if (entry.expiresAt <= nowMs) {
      paginationStore.delete(token);
    }
  }
}

export function saveListPaginationState(
  filters: ColonizationFilters,
  referenceSystem?: string,
  nowMs: number = Date.now(),
): string {
  pruneExpiredTokens(nowMs);
  const token = randomBytes(6).toString("hex");
  paginationStore.set(token, {
    filters,
    referenceSystem,
    expiresAt: nowMs + AppSettings.PAGINATION_TOKEN_TTL_MS,
  });
  return token;
}

export function getListPaginationState(
  token: string,
  nowMs: number = Date.now(),
): { filters: ColonizationFilters; referenceSystem?: string } | null {
  const entry = paginationStore.get(token);
  if (!entry) return null;
  if (entry.expiresAt <= nowMs) {
    paginationStore.delete(token);
    return null;
  }
  return {
    filters: entry.filters,
    referenceSystem: entry.referenceSystem,
  };
}

export function clearPaginationTokens(): void {
  paginationStore.clear();
}

export function buildPaginationCustomId(
  direction: "next" | "prev",
  token: string,
  page: number,
): string {
  const prefix =
    direction === "next"
      ? AppSettings.BUTTON_NEXT_COLONIZATION_LIST_ID
      : AppSettings.BUTTON_PREV_COLONIZATION_LIST_ID;
  return `${prefix}:${token}:${page}`;
}

export function buildSelectProjectCustomId(projectId: number): string {
  return `${AppSettings.BUTTON_COLONIZATION_SELECT_PREFIX}:${projectId}`;
}

/**
 * Extracts a build ID from a RavenColonial URL such as
 * https://ravencolonial.com/#build=220b4ba8-ad69-427e-99b8-39da23d270c3
 */
export function extractRavenColonialBuildId(url: string): string | null {
  if (!url || !AppSettings.RAVEN_COLONIZATION_URL_REGEX.test(url)) {
    return null;
  }

  try {
    const parsed = new URL(url.trim());
    const hash = parsed.hash;
    if (!hash.startsWith("#build=")) {
      return null;
    }
    const rawId = hash.slice("#build=".length).split(/[&#?/]/)[0]?.trim();
    return rawId || null;
  } catch {
    return null;
  }
}

/**
 * Computes an integer completion percentage (0-100), guarding against division by zero.
 */
export function computeProgressPercent(
  maxNeed: number,
  sumNeed: number,
): number | null {
  if (!Number.isFinite(maxNeed) || maxNeed <= 0 || !Number.isFinite(sumNeed)) {
    return null;
  }
  const pct = Math.round(((maxNeed - sumNeed) / maxNeed) * 100);
  return Math.min(100, Math.max(0, pct));
}

/**
 * Refreshes a project's progress from RavenColonial (cache-aware with short timeout).
 * Returns the derived integer percentage, or null if unavailable.
 */
export async function refreshRavenColonialProgress(
  project: Pick<
    ColonizationData,
    "id" | "srv_survey_link" | "progress" | "isCompleted"
  >,
): Promise<number | null> {
  const buildId = extractRavenColonialBuildId(project.srv_survey_link);
  if (!buildId) return null;

  const ravenColonial = new RavenColonial();
  try {
    const progressData = await ravenColonial.checkProgressFromRevColonial(buildId);
    if (!progressData) return null;

    const derivedProgress = computeProgressPercent(
      progressData.maxNeed,
      progressData.sumNeed,
    );
    if (derivedProgress === null) return null;

    const isCompleted = Boolean(progressData.complete);
    if (
      project.progress !== derivedProgress ||
      project.isCompleted !== isCompleted
    ) {
      await updateColonizationData(project.id, {
        isCompleted,
        progress: derivedProgress,
      });
    }

    return derivedProgress;
  } catch (error) {
    console.error(
      `Error refreshing RavenColonial progress for build ID ${buildId}:`,
      error,
    );
    return null;
  }
}

export interface ColonizationListViewOptions {
  page: number;
  filters: ColonizationFilters;
  referenceSystem?: string;
  guild: Guild | null | undefined;
  paginationToken?: string;
  warningMessage?: string;
  includeDismissButton?: boolean;
  refreshRavenColonial?: boolean;
}

export interface ColonizationListViewResult {
  empty: boolean;
  content?: string;
  embeds: EmbedBuilder[];
  components: ActionRowBuilder<ButtonBuilder>[];
}

/**
 * Shared builder for `/colonization_list` and pagination button responses.
 * Uses a single DB query for projects + total count, a single batched query for
 * participants, and a single batched Discord member fetch for display names.
 */
export async function buildColonizationListResponse(
  options: ColonizationListViewOptions,
): Promise<ColonizationListViewResult> {
  const {
    page,
    filters,
    referenceSystem,
    guild,
    warningMessage,
    includeDismissButton = false,
    refreshRavenColonial = true,
  } = options;

  const { items: activeProjects, total: totalProjects } =
    await queryColonizationProjects(page, PAGE_SIZE, filters);

  if (activeProjects.length === 0) {
    const hasFilters = Boolean(
      filters.projectName ||
        filters.systemName ||
        filters.architect ||
        filters.starPortType ||
        filters.isPrimaryPort !== undefined,
    );
    const baseMessage =
      page > 1
        ? "No more colonization projects found."
        : hasFilters
          ? "No active colonization projects matched your filters. Try clearing a filter or run `/colonization_list` with no options."
          : "No active colonization projects yet. Use `/colonization_add` to add the first one!";
    return {
      empty: true,
      content: warningMessage ? `${warningMessage}\n\n${baseMessage}` : baseMessage,
      embeds: [],
      components: includeDismissButton
        ? [new CreateButtons().createDismissButton()]
        : [],
    };
  }

  const projectIds = activeProjects.map((project) => project.id);
  const participantsByProject = await getParticipantsByColonizationIds(projectIds);

  const allParticipantIds: string[] = [];
  for (const ids of participantsByProject.values()) {
    allParticipantIds.push(...ids);
  }

  const [displayNames, refreshedProgressList] = await Promise.all([
    resolveMemberDisplayNames(guild, allParticipantIds),
    refreshRavenColonial
      ? Promise.all(
          activeProjects.map((project) => refreshRavenColonialProgress(project)),
        )
      : Promise.resolve(activeProjects.map(() => null)),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalProjects / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const embed = new EmbedBuilder()
    .setTitle("Active Colonization Projects")
    .setColor(0x00ff00)
    .setTimestamp();

  const descriptionParts: string[] = [];
  if (warningMessage) descriptionParts.push(warningMessage);
  if (referenceSystem) {
    descriptionParts.push(`Reference System: **${referenceSystem}**`);
  }
  if (descriptionParts.length > 0) {
    embed.setDescription(
      clampText(
        descriptionParts.join("\n"),
        AppSettings.MAX_EMBED_DESCRIPTION_LENGTH,
      ),
    );
  }

  for (let index = 0; index < activeProjects.length; index++) {
    const project = activeProjects[index];
    const projectNumber = (safePage - 1) * PAGE_SIZE + index + 1;
    const progressValue = refreshedProgressList[index] ?? project.progress ?? 0;
    const timeLeftFormatted = formatTimeFromSeconds(project.timeLeft);

    const participantIds = participantsByProject.get(project.id) ?? [];
    const participantNames = participantIds.map(
      (id) => displayNames.get(id) ?? id,
    );
    const participantsText =
      participantNames.length > 0
        ? `\nParticipants:\n${participantNames.join("\n")}`
        : "";

    let distanceText = "";
    if (
      filters.position &&
      project.positionX !== null &&
      project.positionY !== null &&
      project.positionZ !== null
    ) {
      const distance = calculateDistance(filters.position, {
        x: project.positionX,
        y: project.positionY,
        z: project.positionZ,
      });
      distanceText = `\nDistance: ${distance.toFixed(2)} Ly`;
    } else if (filters.position) {
      distanceText = "\nDistance: ∞ Ly (coordinates unavailable)";
    }

    const linkLine = project.srv_survey_link
      ? `\n[Link](${project.srv_survey_link})`
      : "";
    const notesLine = project.notes ? `\n\nNotes: ${project.notes}` : "";

    const rawValue =
      `Architect: ${project.architect}\n` +
      `Progress: ${progressValue}%\n` +
      `Primary Port: ${project.isPrimaryPort ? "Yes" : "No"}\n` +
      `Starport Type: ${project.starPortType}\n` +
      `Time Left: ${timeLeftFormatted}${distanceText}${participantsText}${linkLine}${notesLine}`;

    embed.addFields({
      name: clampText(
        `**${projectNumber}.** Project Name: ${project.projectName}\nSystem Name: ${project.systemName}`,
        AppSettings.MAX_EMBED_FIELD_NAME_LENGTH,
      ),
      value: clampText(rawValue, AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH),
    });
  }

  embed.setFooter({ text: `Page ${safePage} of ${totalPages}` });

  // Build compact buttons (max 5 per row, max 2 rows)
  const token =
    options.paginationToken ??
    (totalPages > 1
      ? saveListPaginationState(filters, referenceSystem)
      : undefined);

  const components: ActionRowBuilder<ButtonBuilder>[] = [];
  const firstRow = new ActionRowBuilder<ButtonBuilder>();

  if (token && safePage > 1) {
    firstRow.addComponents(
      new ButtonBuilder()
        .setCustomId(buildPaginationCustomId("prev", token, safePage - 1))
        .setLabel(AppSettings.BUTTON_PREV_COLONIZATION_LIST_LABEL)
        .setStyle(ButtonStyle.Secondary),
    );
  }

  if (token && safePage < totalPages) {
    firstRow.addComponents(
      new ButtonBuilder()
        .setCustomId(buildPaginationCustomId("next", token, safePage + 1))
        .setLabel(AppSettings.BUTTON_NEXT_COLONIZATION_LIST_LABEL)
        .setStyle(ButtonStyle.Primary),
    );
  }

  const maxProjectButtonsFirstRow = Math.min(
    5 - firstRow.components.length,
    activeProjects.length,
  );
  for (let i = 0; i < maxProjectButtonsFirstRow; i++) {
    const project = activeProjects[i];
    const projectNumber = (safePage - 1) * PAGE_SIZE + i + 1;
    firstRow.addComponents(
      new ButtonBuilder()
        .setCustomId(buildSelectProjectCustomId(project.id))
        .setLabel(`${projectNumber}`)
        .setStyle(ButtonStyle.Secondary),
    );
  }
  components.push(firstRow);

  const hasRemainingProjects = activeProjects.length > maxProjectButtonsFirstRow;
  if (hasRemainingProjects || includeDismissButton) {
    const secondRow = new ActionRowBuilder<ButtonBuilder>();
    for (let i = maxProjectButtonsFirstRow; i < activeProjects.length; i++) {
      const project = activeProjects[i];
      const projectNumber = (safePage - 1) * PAGE_SIZE + i + 1;
      secondRow.addComponents(
        new ButtonBuilder()
          .setCustomId(buildSelectProjectCustomId(project.id))
          .setLabel(`${projectNumber}`)
          .setStyle(ButtonStyle.Secondary),
      );
    }
    if (includeDismissButton) {
      const dismissRow = new CreateButtons().createDismissButton(
        AppSettings.BUTTON_DISMISS_ID,
        AppSettings.BUTTON_DISMISS_LABEL,
      );
      secondRow.addComponents(dismissRow.components[0]);
    }
    components.push(secondRow);
  }

  return {
    empty: false,
    embeds: [embed],
    components,
  };
}
