import { ButtonInteraction, GuildMember, MessageFlags } from "discord.js";
import {
  getColonizationDataById,
  getColonizationDataByProjectName,
  getParticipantsByColonizationId,
  participateInColonizationData,
} from "../../../utils/database";
import { getMemberDisplayName } from "../../../utils/memberResolver";
import { AppSettings } from "../../../utils/settings";

function isUniqueConstraintError(error: unknown): boolean {
  const err = error as { code?: string; message?: string };
  return (
    err?.code === "P2002" ||
    Boolean(err?.message?.includes("UNIQUE constraint failed"))
  );
}

/**
 * Handles colonization project selection buttons (numbered 1, 2, 3, ...).
 * Stores the user's Discord snowflake ID (compatible with slash commands).
 * Supports both new `colonization_list_select:<id>` and legacy `colonization_list_select_<name>`.
 */
async function selectColonizationProject(
  interaction: ButtonInteraction,
): Promise<void> {
  try {
    await interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    const newPrefix = `${AppSettings.BUTTON_COLONIZATION_SELECT_PREFIX}:`;
    const legacyPrefix = `${AppSettings.BUTTON_COLONIZATION_SELECT_PREFIX}_`;

    let selectedProject = null;
    if (interaction.customId.startsWith(newPrefix)) {
      const id = Number(interaction.customId.slice(newPrefix.length));
      if (Number.isInteger(id) && id > 0) {
        selectedProject = await getColonizationDataById(id);
      }
    } else if (interaction.customId.startsWith(legacyPrefix)) {
      const projectName = interaction.customId.slice(legacyPrefix.length);
      selectedProject = await getColonizationDataByProjectName(projectName);
    }

    if (!selectedProject) {
      await interaction.editReply({
        content:
          "Colonization project not found. It may have been removed or completed.",
      });
      return;
    }

    const userId = interaction.user.id;
    const participants = await getParticipantsByColonizationId(
      selectedProject.id,
    );

    let alreadyJoined = participants.includes(userId);
    if (!alreadyJoined && participants.some((entry) => !/^\d+$/.test(entry))) {
      const cachedMember =
        interaction.member && "nickname" in interaction.member
          ? (interaction.member as GuildMember)
          : null;
      const nickName = await getMemberDisplayName(
        interaction.guild,
        cachedMember,
        interaction.user,
      );
      alreadyJoined = participants.includes(nickName);
    }

    if (alreadyJoined) {
      await interaction.editReply({
        content: `You are already participating in the colonization project **${selectedProject.projectName}**.`,
      });
      return;
    }

    try {
      await participateInColonizationData(selectedProject.id, userId);
      await interaction.editReply({
        content: `You have successfully joined the colonization project **${selectedProject.projectName}** in **${selectedProject.systemName}**!`,
      });
    } catch (participationError) {
      if (isUniqueConstraintError(participationError)) {
        await interaction.editReply({
          content: `You are already participating in the colonization project **${selectedProject.projectName}**.`,
        });
        return;
      }
      console.error(
        "Error participating in colonization project:",
        participationError,
      );
      await interaction.editReply({
        content: `Failed to join the colonization project **${selectedProject.projectName}**. Please try again later.`,
      });
    }
  } catch (error) {
    console.error("Error handling colonization project selection:", error);
    const content =
      "An error occurred while selecting the project. Please try again.";
    if (interaction.replied || interaction.deferred) {
      await interaction.editReply({ content }).catch(() => {});
    } else {
      await interaction
        .reply({ content, flags: MessageFlags.Ephemeral })
        .catch(() => {});
    }
  }
}

export default selectColonizationProject;
