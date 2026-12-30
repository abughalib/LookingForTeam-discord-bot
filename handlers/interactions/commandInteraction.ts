import {
  ChatInputCommandInteraction,
  CommandInteraction,
  GuildMember,
  MessageFlags,
} from "discord.js";
import { getMemberDisplayName } from "../../utils/memberResolver";
import { AppSettings } from "../../utils/settings";
import askAi from "./commandInteractions/askAi";
import { Colonization } from "./commandInteractions/colonization";
import defaultReply from "./commandInteractions/defaultReply";
import eliteServerTickInfo from "./commandInteractions/eliteServerTick";
import fullHelpReply from "./commandInteractions/fullHelpReply";
import helpReply from "./commandInteractions/helpReply";
import pingReply from "./commandInteractions/ping";
import systemDeath from "./commandInteractions/systemDeath";
import systemfactionHistory from "./commandInteractions/systemFactionHistory";
import systemFactionInfo from "./commandInteractions/systemFactionInfo";
import systemTraffic from "./commandInteractions/systemTraffic";
import wingInteraction from "./commandInteractions/wingInteraction";

/**
 * Handles all slash command interactions.
 * Avoids eager guild member REST fetches and unnecessary object instantiation
 * before individual handlers defer their replies.
 */
async function interactionCommandHandler(
  interaction: CommandInteraction,
): Promise<void> {
  const { commandName } = interaction;

  if (interaction.guild == null) {
    console.error("interaction guild null for command:", commandName);
    await interaction
      .reply({
        flags: MessageFlags.Ephemeral,
        content:
          "This command only works inside a Discord server (not in Direct Messages).",
      })
      .catch((err) => {
        console.error(err);
      });
    return;
  }

  const cachedMember =
    interaction.member && "nickname" in interaction.member
      ? (interaction.member as GuildMember)
      : null;

  const getNickName = () =>
    getMemberDisplayName(interaction.guild, cachedMember, interaction.user);

  const createColonization = () =>
    new Colonization(interaction, interaction as ChatInputCommandInteraction);

  switch (commandName) {
    case AppSettings.BOT_WING_COMMAND_NAME: {
      if (interaction.isChatInputCommand() && interaction.inGuild()) {
        await wingInteraction(interaction);
      } else {
        await defaultReply(interaction);
      }
      break;
    }
    case AppSettings.BOT_SYSTEM_FACTION_HISTORY_COMMAND_NAME:
      await systemfactionHistory(interaction);
      break;
    case AppSettings.BOT_SYSTEM_FACTION_INFO_COMMAND_NAME:
      await systemFactionInfo(interaction);
      break;
    case AppSettings.BOT_SYSTEM_TRAFFIC_COMMAND_NAME:
      await systemTraffic(interaction, await getNickName());
      break;
    case AppSettings.BOT_SYSTEM_DEATH_COMMAND_NAME:
      await systemDeath(interaction, await getNickName());
      break;
    case AppSettings.BOT_COLONIZATION_ADD_COMMAND_NAME:
      await createColonization().add();
      break;
    case AppSettings.BOT_COLONIZATION_REMOVE_COMMAND_NAME:
      await createColonization().remove();
      break;
    case AppSettings.INTERACTION_COLONIZATION_LIST_COMMAND_NAME:
      await createColonization().list();
      break;
    case AppSettings.BOT_COLONIZATION_PROGRESS_COMMAND_NAME:
      await createColonization().progress();
      break;
    case AppSettings.BOT_COLONIZATION_HELP_COMMAND_NAME:
      await createColonization().help();
      break;
    case AppSettings.INTERACTION_COLONIZATION_PARTICIPATE_COMMAND_NAME:
      await createColonization().participate();
      break;
    case AppSettings.BOT_COLONIZATION_LEAVE_COMMAND_NAME:
      await createColonization().leave();
      break;
    case AppSettings.INTERACTION_COLONIZATION_UPDATE_COMMAND_NAME:
      await createColonization().update();
      break;
    case AppSettings.BOT_ELITE_SERVER_TICK_INFO:
      await eliteServerTickInfo(interaction);
      break;
    case AppSettings.BOT_MAIN_HELP_COMMAND_NAME:
      await fullHelpReply(interaction);
      break;
    case AppSettings.BOT_HELP_COMMAND_NAME:
      await helpReply(interaction);
      break;
    case AppSettings.BOT_PING_COMMAND_NAME:
      await pingReply(interaction);
      break;
    case AppSettings.BOT_ASK_AI_COMMAND_NAME:
      await askAi(interaction);
      break;
    default:
      await defaultReply(interaction);
      break;
  }
}

export default interactionCommandHandler;
