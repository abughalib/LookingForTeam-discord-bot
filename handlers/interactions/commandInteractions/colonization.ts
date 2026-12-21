import { ColonizationData } from "@prisma/client";
import {
  ChatInputCommandInteraction,
  CommandInteraction,
  EmbedBuilder,
  GuildMember,
  MessageFlags,
} from "discord.js";
import {
  addColonizationData,
  getColonizationDataByProjectName,
  getParticipantsByColonizationId,
  participateInColonizationData,
  removeColonizationDataByProjectName,
  removeParticipantFromProject,
  updateColonizationData,
} from "../../../utils/database";
import EDSM from "../../../utils/edsm";
import { clampText } from "../../../utils/embedUtils";
import {
  formatTimeFromSeconds,
  normalizeProjectName,
  parseTimeLeft,
} from "../../../utils/helpers";
import {
  getMemberDisplayName,
  resolveMemberDisplayNames,
} from "../../../utils/memberResolver";
import { Position, SystemInfo } from "../../../utils/models";
import { AppSettings } from "../../../utils/settings";
import {
  buildColonizationListResponse,
  refreshRavenColonialProgress,
} from "../utils/colonizationView";

function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  const err = error as { code?: string; message?: string };
  return (
    err?.code === "P2002" ||
    Boolean(err?.message?.includes("UNIQUE constraint failed"))
  );
}

export class Colonization {
  constructor(
    private interaction: CommandInteraction,
    private chatInputInteraction: ChatInputCommandInteraction,
  ) {}

  private async getCurrentUserDisplayName(): Promise<string> {
    const cachedMember =
      this.interaction.member && "nickname" in this.interaction.member
        ? (this.interaction.member as GuildMember)
        : null;
    return getMemberDisplayName(
      this.interaction.guild,
      cachedMember,
      this.interaction.user,
    );
  }

  private async isLegacyNicknameMatch(
    targetValue: string,
  ): Promise<boolean> {
    if (/^\d+$/.test(targetValue)) return false;
    const nickName = await this.getCurrentUserDisplayName();
    return targetValue === nickName;
  }

  private async isCreator(project: ColonizationData): Promise<boolean> {
    if (project.addedBy === this.interaction.user.id) return true;
    return this.isLegacyNicknameMatch(project.addedBy);
  }

  private async isParticipant(participants: string[]): Promise<boolean> {
    if (participants.includes(this.interaction.user.id)) return true;
    const hasLegacyEntries = participants.some((id) => !/^\d+$/.test(id));
    if (!hasLegacyEntries) return false;
    const nickName = await this.getCurrentUserDisplayName();
    return participants.includes(nickName);
  }

  async add(): Promise<void> {
    const options = this.chatInputInteraction.options;

    const colonizationSystemName = options.getString(
      AppSettings.INTERACTION_COLONIZATION_SYSTEM_NAME_ID,
      true,
    );
    const rawProjectName = options.getString(
      AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
      true,
    );
    const projectName = normalizeProjectName(rawProjectName);

    const starPortType = options.getString(
      AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_ID,
      true,
    );
    const rawNotes =
      options.getString(AppSettings.INTERACTION_COLONIZATION_NOTES_ID, false) ??
      "";
    const rawTimeLeft =
      options.getString(
        AppSettings.INTERACTION_COLONIZATION_TIMELEFT_ID,
        false,
      ) ?? "4w";
    const isPrimaryPort =
      options.getBoolean(
        AppSettings.INTERACTION_COLONIZATION_IS_PRIMARY_PORT_ID,
        false,
      ) ?? true;
    const progress =
      options.getNumber(
        AppSettings.INTERACTION_COLONIZATION_PROGRESS_ID,
        false,
      ) ?? 0;
    const rawSurveyLink = options.getString(
      AppSettings.INTERACTION_COLONIZATION_SRV_SURVEY_LINK_ID,
      false,
    );

    // Defer immediately BEFORE calling EDSM so Discord's 3-second deadline is never missed
    await this.interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    if (!projectName) {
      await this.interaction.editReply({
        content: "Please provide a valid project name.",
      });
      return;
    }

    if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
      await this.interaction.editReply({
        content: "Progress must be a number between 0 and 100.",
      });
      return;
    }

    const parsedTimeLeft = parseTimeLeft(rawTimeLeft);
    if (parsedTimeLeft === null) {
      await this.interaction.editReply({
        content:
          `Invalid \`timeleft\` value: **${rawTimeLeft}**. ` +
          "Use formats like `4w`, `3d 12h`, `2h 30m`, or `0` for no deadline.",
      });
      return;
    }

    const srvSurveyLink = rawSurveyLink
      ? rawSurveyLink.trim()
      : AppSettings.RAVENCOLONIAL_DEFAULT_URL +
        encodeURIComponent(colonizationSystemName);

    if (rawSurveyLink && !isValidHttpUrl(srvSurveyLink)) {
      await this.interaction.editReply({
        content:
          "Invalid survey link URL. Please provide a valid `http://` or `https://` URL.",
      });
      return;
    }

    try {
      const [systemInfo, existingProject] = await Promise.all([
        EDSM.getSystemInfo(colonizationSystemName),
        getColonizationDataByProjectName(projectName),
      ]);

      if (!systemInfo || !systemInfo.coords) {
        await this.interaction.editReply({
          content: `Could not find system info for **${colonizationSystemName}**. Please check the system name and try again.`,
        });
        return;
      }

      if (existingProject) {
        await this.interaction.editReply({
          content: `A colonization project with the name **${projectName}** already exists. Please choose a different project name.`,
        });
        return;
      }

      const architect =
        options.getString(
          AppSettings.INTERACTION_COLONIZATION_ARCHITECT_ID,
          false,
        ) ?? (await this.getCurrentUserDisplayName());

      const userId = this.interaction.user.id;
      const nowTime = new Date();
      const roundedProgress = Math.round(progress);
      const isCompleted = roundedProgress >= 100;

      const colonizationId = await addColonizationData({
        projectName,
        systemName: systemInfo.name,
        architect: architect.trim(),
        notes: rawNotes.trim(),
        timeLeft: isCompleted ? 0 : parsedTimeLeft,
        isPrimaryPort,
        progress: roundedProgress,
        isCompleted,
        positionX: systemInfo.coords.x,
        positionY: systemInfo.coords.y,
        positionZ: systemInfo.coords.z,
        srv_survey_link: srvSurveyLink,
        starPortType,
        createdAt: nowTime,
        updatedAt: nowTime,
        addedBy: userId,
      });

      await participateInColonizationData(colonizationId, userId);

      const timeLeftFormatted = formatTimeFromSeconds(
        isCompleted ? 0 : parsedTimeLeft,
      );

      const embed = new EmbedBuilder()
        .setTitle("Added Colonization")
        .setColor(0x00ff00)
        .setTimestamp()
        .addFields({
          name: clampText(
            `Project Name: ${projectName}\nSystem Name: ${systemInfo.name}`,
            AppSettings.MAX_EMBED_FIELD_NAME_LENGTH,
          ),
          value: clampText(
            `Architect: ${architect}\n` +
              `Progress: ${roundedProgress}%\n` +
              `Primary Port: ${isPrimaryPort ? "Yes" : "No"}\n` +
              `Starport Type: ${starPortType}\n` +
              `Time Left: ${timeLeftFormatted}\n` +
              `${srvSurveyLink ? `[Link](${srvSurveyLink})\n` : ""}` +
              `${rawNotes.trim() ? `\nNotes: ${rawNotes.trim()}` : ""}`,
            AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH,
          ),
        });

      await this.interaction.editReply({ embeds: [embed] });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        await this.interaction.editReply({
          content: `A colonization project with the name **${projectName}** already exists. Please choose a different project name.`,
        });
        return;
      }
      console.error("Error adding colonization data:", error);
      await this.interaction.editReply({
        content: `Failed to add colonization project: **${projectName}**.`,
      });
    }
  }

  async remove(): Promise<void> {
    const rawProjectName = this.chatInputInteraction.options.getString(
      AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
      true,
    );
    const projectName = normalizeProjectName(rawProjectName);

    await this.interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    try {
      const colonizationData =
        await getColonizationDataByProjectName(projectName);

      if (!colonizationData) {
        await this.interaction.editReply({
          content: `No colonization project found with the name **${projectName}**.`,
        });
        return;
      }

      const creatorAuthorized = await this.isCreator(colonizationData);
      if (!creatorAuthorized) {
        const displayNames = await resolveMemberDisplayNames(
          this.interaction.guild,
          [colonizationData.addedBy],
        );
        const creatorLabel =
          displayNames.get(colonizationData.addedBy) ?? colonizationData.addedBy;
        await this.interaction.editReply({
          content: `You cannot remove this colonization project. Only **${creatorLabel}** (who created it) can remove it.`,
        });
        return;
      }

      await removeColonizationDataByProjectName(projectName);

      await this.interaction.editReply({
        content: `Colonization project Name: **${projectName}** has been removed.`,
      });
    } catch (error) {
      console.error("Error removing colonization data:", error);
      await this.interaction.editReply({
        content: `Failed to remove colonization project: **${projectName}**.`,
      });
    }
  }

  async list(): Promise<void> {
    const options = this.chatInputInteraction.options;
    const rawProjectName = options.getString(
      AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
      false,
    );
    const projectName = rawProjectName
      ? normalizeProjectName(rawProjectName)
      : undefined;
    const systemName =
      options
        .getString(AppSettings.INTERACTION_COLONIZATION_SYSTEM_NAME_ID, false)
        ?.trim() || undefined;
    const architect =
      options
        .getString(AppSettings.INTERACTION_COLONIZATION_ARCHITECT_ID, false)
        ?.trim() || undefined;
    const isPrimaryPort =
      options.getBoolean(
        AppSettings.INTERACTION_COLONIZATION_IS_PRIMARY_PORT_ID,
        false,
      ) ?? undefined;
    const starPortType =
      options
        .getString(AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_ID, false)
        ?.trim() || undefined;
    const referenceSystem =
      options
        .getString(
          AppSettings.INTERACTION_COLONIZATION_REFERENCE_SYSTEM_ID,
          false,
        )
        ?.trim() || undefined;

    await this.interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    let position: Position | undefined;
    let warningMessage: string | undefined;

    if (referenceSystem) {
      const systemInfo: SystemInfo | null =
        await EDSM.getSystemInfo(referenceSystem);

      if (systemInfo && systemInfo.coords) {
        position = {
          x: systemInfo.coords.x,
          y: systemInfo.coords.y,
          z: systemInfo.coords.z,
        };
      } else {
        warningMessage = `⚠️ Could not find system info for reference system **${referenceSystem}**. Distance sorting was skipped.`;
      }
    }

    const view = await buildColonizationListResponse({
      page: 1,
      filters: {
        projectName,
        systemName,
        architect,
        position,
        isPrimaryPort,
        starPortType,
      },
      referenceSystem: position ? referenceSystem : undefined,
      guild: this.interaction.guild,
      warningMessage,
      includeDismissButton: false,
      refreshRavenColonial: true,
    });

    await this.interaction.editReply({
      content: view.content ?? null,
      embeds: view.embeds,
      components: view.components,
    });
  }

  async progress(): Promise<void> {
    const rawProjectName = this.chatInputInteraction.options.getString(
      AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
      true,
    );
    const projectName = normalizeProjectName(rawProjectName);

    await this.interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    const colonizationData =
      await getColonizationDataByProjectName(projectName);

    if (!colonizationData) {
      await this.interaction.editReply({
        content: `No colonization project found with the name **${projectName}**.`,
      });
      return;
    }

    const [participantIds, refreshedProgress] = await Promise.all([
      getParticipantsByColonizationId(colonizationData.id),
      refreshRavenColonialProgress(colonizationData),
    ]);

    const displayNames = await resolveMemberDisplayNames(
      this.interaction.guild,
      [colonizationData.addedBy, ...participantIds],
    );
    const creatorName =
      displayNames.get(colonizationData.addedBy) ?? colonizationData.addedBy;
    const participantNames = participantIds.map(
      (id) => displayNames.get(id) ?? id,
    );

    const progressValue = refreshedProgress ?? colonizationData.progress ?? 0;
    const timeLeftFormatted = formatTimeFromSeconds(colonizationData.timeLeft);
    const createdTimestamp = Math.floor(
      new Date(colonizationData.createdAt).getTime() / 1000,
    );

    const embed = new EmbedBuilder()
      .setTitle(
        clampText(
          `Colonization Project: ${colonizationData.projectName}`,
          AppSettings.MAX_EMBED_TITLE_LENGTH,
        ),
      )
      .setColor(0x00ff00)
      .addFields(
        { name: "System Name", value: colonizationData.systemName, inline: true },
        { name: "Architect", value: colonizationData.architect, inline: true },
        { name: "Progress", value: `${progressValue}%`, inline: true },
        {
          name: "Primary Port",
          value: colonizationData.isPrimaryPort ? "Yes" : "No",
          inline: true,
        },
        {
          name: "Starport Type",
          value: colonizationData.starPortType,
          inline: true,
        },
        { name: "Time Left", value: timeLeftFormatted, inline: true },
        { name: "Added By", value: creatorName, inline: true },
        {
          name: "Created",
          value: `<t:${createdTimestamp}:f>`,
          inline: true,
        },
        {
          name: "Notes",
          value: clampText(
            colonizationData.notes,
            AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH,
          ),
        },
        {
          name: "Participants",
          value: clampText(
            participantNames.join(", "),
            AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH,
            "None",
          ),
        },
      )
      .setAuthor({ name: `Added By: ${creatorName}` })
      .setTimestamp(new Date(colonizationData.updatedAt));

    if (
      colonizationData.srv_survey_link &&
      isValidHttpUrl(colonizationData.srv_survey_link)
    ) {
      embed.setURL(colonizationData.srv_survey_link);
    }

    await this.interaction.editReply({ embeds: [embed] });
  }

  async participate(): Promise<void> {
    const rawProjectName = this.chatInputInteraction.options.getString(
      AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
      true,
    );
    const projectName = normalizeProjectName(rawProjectName);

    await this.interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    const colonizationData =
      await getColonizationDataByProjectName(projectName);

    if (!colonizationData) {
      await this.interaction.editReply({
        content: `No colonization project found with the name **${projectName}**.`,
      });
      return;
    }

    try {
      const participants = await getParticipantsByColonizationId(
        colonizationData.id,
      );
      if (await this.isParticipant(participants)) {
        await this.interaction.editReply({
          content: `You already joined the colonization project **${projectName}**.`,
        });
        return;
      }

      await participateInColonizationData(
        colonizationData.id,
        this.interaction.user.id,
      );
      await this.interaction.editReply({
        content: `You have successfully joined the colonization project **${projectName}**.`,
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        await this.interaction.editReply({
          content: `You already joined the colonization project **${projectName}**.`,
        });
        return;
      }
      console.error("Error participating in colonization project:", error);
      await this.interaction.editReply({
        content: `Failed to join the colonization project: **${projectName}**.`,
      });
    }
  }

  async leave(): Promise<void> {
    const rawProjectName = this.chatInputInteraction.options.getString(
      AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
      true,
    );
    const projectName = normalizeProjectName(rawProjectName);

    await this.interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    const colonizationData =
      await getColonizationDataByProjectName(projectName);

    if (!colonizationData) {
      await this.interaction.editReply({
        content: `No colonization project found with the name **${projectName}**.`,
      });
      return;
    }

    try {
      const userId = this.interaction.user.id;
      const participants = await getParticipantsByColonizationId(
        colonizationData.id,
      );
      const hasLegacyEntries = participants.some((id) => !/^\d+$/.test(id));
      const userNickname = hasLegacyEntries
        ? await this.getCurrentUserDisplayName()
        : null;

      const matchingIds: string[] = [];
      if (participants.includes(userId)) {
        matchingIds.push(userId);
      }
      if (userNickname && participants.includes(userNickname)) {
        matchingIds.push(userNickname);
      }

      if (matchingIds.length === 0) {
        await this.interaction.editReply({
          content: `You are not participating in the colonization project **${projectName}**.`,
        });
        return;
      }

      for (const participantKey of matchingIds) {
        await removeParticipantFromProject(colonizationData.id, participantKey);
      }

      await this.interaction.editReply({
        content: `You have successfully left the colonization project **${projectName}**.`,
      });
    } catch (error) {
      console.error("Error leaving colonization project:", error);
      await this.interaction.editReply({
        content: `Failed to leave the colonization project: **${projectName}**.`,
      });
    }
  }

  async help(): Promise<void> {
    const mainEmbed = new EmbedBuilder()
      .setTitle("System Colonization Tracking")
      .setColor(0x00ff00)
      .setDescription(
        "Track and manage Elite Dangerous colonization projects.\n\n" +
          "- **Distance sorting** when a reference system is provided\n" +
          "- **Authorization system** — only participants/creators can update progress\n" +
          "- **Interactive buttons** for pagination and joining projects",
      );

    const commandsEmbed = new EmbedBuilder()
      .setTitle("Available Commands")
      .setColor(0x0099ff)
      .addFields(
        {
          name: "`/colonization_add`",
          value:
            "**Create a new colonization project**\n" +
            "- **Required:** `system_name`, `project_name`, `starport_type`\n" +
            "- **Optional:** `architect`, `notes`, `timeleft`, `is_primary_port`, `progress`, `ravencolonial_link`\n" +
            '- **Example:** `/colonization_add system_name:"Colonia" project_name:"my_station" starport_type:"Starport (T2)"`',
        },
        {
          name: "`/colonization_list`",
          value:
            "**List active projects with smart sorting**\n" +
            "- **Optional filters:** `system_name`, `project_name`, `architect`, `ref_sys`, `is_primary_port`, `starport_type`\n" +
            "- **Sorting priority:** 1) Distance (if `ref_sys`), 2) Time left, 3) Primary ports, 4) Progress\n" +
            '- **Example:** `/colonization_list ref_sys:"Sol" is_primary_port:true`',
        },
        {
          name: "`/colonization_join`",
          value:
            "**Join an existing colonization project**\n" +
            "- **Required:** `project_name`\n" +
            '- **Example:** `/colonization_join project_name:"my_station"`',
        },
        {
          name: "`/colonization_leave`",
          value:
            "**Leave an existing colonization project**\n" +
            "- **Required:** `project_name`\n" +
            '- **Example:** `/colonization_leave project_name:"my_station"`',
        },
      );

    const moreCommandsEmbed = new EmbedBuilder()
      .setTitle("Management Commands")
      .setColor(0xff9900)
      .addFields(
        {
          name: "`/colonization_progress`",
          value:
            "**View detailed information about a project**\n" +
            "- **Required:** `project_name`\n" +
            '- **Example:** `/colonization_progress project_name:"my_station"`',
        },
        {
          name: "`/colonization_update`",
          value:
            "**Update project details or progress**\n" +
            "- **Required:** `project_name`\n" +
            "- **Optional:** any project field (`progress` 0-100, `timeleft`, `notes`, etc.)\n" +
            "- **Authorization:** Only participants or the project creator can update\n" +
            '- **Example:** `/colonization_update project_name:"my_station" progress:75`',
        },
        {
          name: "`/colonization_remove`",
          value:
            "**Delete a colonization project**\n" +
            "- **Required:** `project_name`\n" +
            "- **Authorization:** Only the project creator can remove projects\n" +
            '- **Example:** `/colonization_remove project_name:"my_station"`',
        },
      );

    const tipsEmbed = new EmbedBuilder()
      .setTitle("Tips & Examples")
      .setColor(0x9900ff)
      .addFields(
        {
          name: "Time Format Examples",
          value:
            "Use combinations of weeks (`w`), days (`d`), hours (`h`), minutes (`m`):\n" +
            "- `1w 3d 2h 30m` = 1 week, 3 days, 2 hours, 30 minutes\n" +
            "- `5d` = 5 days\n" +
            "- `2h 15m` = 2 hours, 15 minutes\n" +
            "- `0` = No deadline",
        },
        {
          name: "Authorization System",
          value:
            "- **Project creators** can remove their own projects\n" +
            "- **Participants + creators** can update project details\n" +
            "- **Anyone** can view project details and join projects\n" +
            "- Identified by **Discord user ID** (nickname changes won't lock you out)",
        },
      );

    await this.interaction.reply({
      embeds: [mainEmbed, commandsEmbed, moreCommandsEmbed, tipsEmbed],
      flags: MessageFlags.Ephemeral,
    });
  }

  async update(): Promise<void> {
    const options = this.chatInputInteraction.options;
    const rawProjectName = options.getString(
      AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
      true,
    );
    const projectName = normalizeProjectName(rawProjectName);

    await this.interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    const colonizationData =
      await getColonizationDataByProjectName(projectName);

    if (!colonizationData) {
      await this.interaction.editReply({
        content: `No colonization project found with the name **${projectName}**.`,
      });
      return;
    }

    try {
      const participantIds = await getParticipantsByColonizationId(
        colonizationData.id,
      );
      const authorized =
        (await this.isParticipant(participantIds)) ||
        (await this.isCreator(colonizationData));

      if (!authorized) {
        const displayNames = await resolveMemberDisplayNames(
          this.interaction.guild,
          [colonizationData.addedBy, ...participantIds],
        );
        const creatorLabel =
          displayNames.get(colonizationData.addedBy) ?? colonizationData.addedBy;
        const participantNames = participantIds.map(
          (id) => displayNames.get(id) ?? id,
        );

        await this.interaction.editReply({
          content:
            "You cannot update this project. Only participants or the project creator can update it.\n" +
            `Project Creator: ${creatorLabel}\n` +
            `Current participants: ${participantNames.join(", ") || "None"}`,
        });
        return;
      }

      const updates: Partial<ColonizationData> = {
        updatedAt: new Date(),
      };
      const updatedFields: string[] = [];

      const newSystemName = options.getString(
        AppSettings.INTERACTION_COLONIZATION_SYSTEM_NAME_ID,
        false,
      );
      if (newSystemName && newSystemName.trim() !== "") {
        const systemInfo = await EDSM.getSystemInfo(newSystemName.trim());
        if (!systemInfo || !systemInfo.coords) {
          await this.interaction.editReply({
            content: `Could not find system info for **${newSystemName}**. Please check the system name and try again.`,
          });
          return;
        }
        updates.systemName = systemInfo.name;
        updates.positionX = systemInfo.coords.x;
        updates.positionY = systemInfo.coords.y;
        updates.positionZ = systemInfo.coords.z;
        updatedFields.push(`System: ${systemInfo.name}`);
      }

      const newStarPortType = options.getString(
        AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_ID,
        false,
      );
      if (newStarPortType && newStarPortType.trim() !== "") {
        updates.starPortType = newStarPortType;
        updatedFields.push(`Starport Type: ${newStarPortType}`);
      }

      const newSrvSurveyLink = options.getString(
        AppSettings.INTERACTION_COLONIZATION_SRV_SURVEY_LINK_ID,
        false,
      );
      if (newSrvSurveyLink !== null && newSrvSurveyLink.trim() !== "") {
        const trimmedLink = newSrvSurveyLink.trim();
        if (!isValidHttpUrl(trimmedLink)) {
          await this.interaction.editReply({
            content:
              "Invalid survey link URL. Please provide a valid `http://` or `https://` URL.",
          });
          return;
        }
        updates.srv_survey_link = trimmedLink;
        updatedFields.push(`Link: ${trimmedLink}`);
      }

      const newTimeLeft = options.getString(
        AppSettings.INTERACTION_COLONIZATION_TIMELEFT_ID,
        false,
      );
      if (newTimeLeft !== null && newTimeLeft.trim() !== "") {
        const parsedTimeLeft = parseTimeLeft(newTimeLeft.trim());
        if (parsedTimeLeft === null) {
          await this.interaction.editReply({
            content:
              `Invalid \`timeleft\` value: **${newTimeLeft}**. ` +
              "Use formats like `4w`, `3d 12h`, `2h 30m`, or `0` for no deadline.",
          });
          return;
        }
        // Anchor non-zero remaining time to "now" relative to original createdAt
        const elapsedSeconds =
          parsedTimeLeft === 0
            ? 0
            : Math.max(
                0,
                Math.floor(
                  (Date.now() - new Date(colonizationData.createdAt).getTime()) /
                    1000,
                ),
              );
        updates.timeLeft = parsedTimeLeft + elapsedSeconds;
        updatedFields.push(
          `Time Left: ${formatTimeFromSeconds(parsedTimeLeft)}`,
        );
      }

      const newArchitect = options.getString(
        AppSettings.INTERACTION_COLONIZATION_ARCHITECT_ID,
        false,
      );
      if (newArchitect && newArchitect.trim() !== "") {
        updates.architect = newArchitect.trim();
        updatedFields.push(`Architect: ${newArchitect.trim()}`);
      }

      const newIsPrimaryPort = options.getBoolean(
        AppSettings.INTERACTION_COLONIZATION_IS_PRIMARY_PORT_ID,
        false,
      );
      if (newIsPrimaryPort !== null) {
        updates.isPrimaryPort = newIsPrimaryPort;
        updatedFields.push(`Primary Port: ${newIsPrimaryPort ? "Yes" : "No"}`);
      }

      const newProgress = options.getNumber(
        AppSettings.INTERACTION_COLONIZATION_PROGRESS_ID,
        false,
      );
      if (newProgress !== null) {
        if (!Number.isFinite(newProgress) || newProgress < 0 || newProgress > 100) {
          await this.interaction.editReply({
            content: "Progress must be a number between 0 and 100.",
          });
          return;
        }
        const roundedProgress = Math.round(newProgress);
        updates.progress = roundedProgress;
        updatedFields.push(`Progress: ${roundedProgress}%`);

        if (roundedProgress >= 100) {
          updates.isCompleted = true;
          updates.timeLeft = 0;
          updatedFields.push("Status: Completed");
        } else if (colonizationData.isCompleted) {
          updates.isCompleted = false;
          updatedFields.push("Status: Active (reopened)");
        }
      }

      const newNotes = options.getString(
        AppSettings.INTERACTION_COLONIZATION_NOTES_ID,
        false,
      );
      if (newNotes !== null) {
        const trimmedNotes = newNotes.trim();
        updates.notes = trimmedNotes || null;
        updatedFields.push(`Notes: ${trimmedNotes || "Removed"}`);
      }

      if (updatedFields.length === 0) {
        await this.interaction.editReply({
          content: `No valid updates provided for colonization project **${projectName}**. Please specify at least one field to update.`,
        });
        return;
      }

      await updateColonizationData(colonizationData.id, updates);

      const embed = new EmbedBuilder()
        .setTitle(`Updated Colonization Project: ${projectName}`)
        .setColor(0x00ff00)
        .setDescription(
          clampText(
            `Successfully updated the following fields:\n\n${updatedFields.join("\n")}`,
            AppSettings.MAX_EMBED_DESCRIPTION_LENGTH,
          ),
        )
        .setTimestamp();

      await this.interaction.editReply({ embeds: [embed] });
    } catch (error) {
      console.error("Error updating colonization project:", error);
      await this.interaction.editReply({
        content: `Failed to update colonization project: **${projectName}**.`,
      });
    }
  }
}
