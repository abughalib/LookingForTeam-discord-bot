import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  CommandInteraction,
  EmbedBuilder,
  MessageFlags,
} from "discord.js";
import { AppSettings } from "../../../utils/settings";

/**
 * Ephemeral, detailed overview of every command and feature in the bot (`/help`).
 */
async function fullHelpReply(interaction: CommandInteraction): Promise<void> {
  await interaction
    .deferReply({ flags: MessageFlags.Ephemeral })
    .catch((err) => {
      console.error(`Error in /help deferReply: ${err}`);
    });

  const embed = new EmbedBuilder()
    .setColor(AppSettings.EMBED_TICK_COLOR)
    .setTitle("Looking For Team — Full Bot Guide")
    .setDescription(
      "Everything I can do for your *Elite Dangerous* server — only **you** can see this menu.\n" +
        "Tip: Most options have **pop-up suggestions**, and all times display in **your local timezone**.",
    )
    .addFields(
      {
        name: "🚀 Find a Crew — `/wing`",
        value:
          "Post a team card with **Join**, **Leave**, private **Requests** (Accept/Decline), and **Close** buttons. Expired cards close automatically — even after a bot restart.\n" +
          "• Supports **28 activities**, natural start/play times (`now`, `30m`, `1h 30m`, `20:00 UTC`), system intel enrichment, and optional colonization project linking.\n" +
          "• Want full option details & examples? Run **`/winghelp`**.",
      },
      {
        name: "🤖 AI Assistant — `/ask`",
        value:
          "Ask any *Elite Dangerous* question (private reply by default):\n" +
          "• **Local BGS Guides** — Searches our indexed guides (incl. *The Complete BGS Guide v4*) with citations and **auto-attaches diagrams** when relevant.\n" +
          "• **Live Bot Data** — Automatically checks live BGS ticks and system factions for questions like *\"when was the last BGS tick?\"* or *\"who controls Sol?\"*.\n" +
          "• **Web Gap-Fill** — Automatically checks the web with clickable links when local guides don't cover a topic (e.g., AX ship builds or latest patches).\n" +
          "• **Buttons:** **Share in Channel** (post publicly), **Search Web** (force web search), or **Close**.\n" +
          "*Try:* `/ask Tell me about BGS and how Boom affects the economy`",
      },
      {
        name: "⏱️ Server Tick & System Intel",
        value:
          "• **`/lastservertick [system]`** — Latest tick, next estimated tick window, and trend graph (defaults to Sol; autocomplete any tracked system).\n" +
          "• **`/systemfaction <system>`** — Live controlling faction, influence %, and active states.\n" +
          "• **`/factionhistory <system> [days]`** — Influence trend graph over 1–100 days (default 10).\n" +
          "• **`/systemtraffic <system>`** — Recent ship traffic breakdown.\n" +
          "• **`/systemdeath <system>`** — Recent Commander deaths in a system.",
      },
      {
        name: "🏗️ System Colonization (8 Commands)",
        value:
          "Track squadron build projects with live RavenColonial data & autocomplete project names:\n" +
          "• **`/colonization_add`** — Register a new project.\n" +
          "• **`/colonization_list`** — Browse active projects (with pagination).\n" +
          "• **`/colonization_progress`** — View detailed build progress.\n" +
          "• **`/colonization_join`** / **`/colonization_leave`** — Join or leave a build crew.\n" +
          "• **`/colonization_update`** / **`/colonization_remove`** — Update or delete a project.\n" +
          "• **`/colonization_help`** — Detailed colonization walkthrough.",
      },
      {
        name: "🛠️ Quick Commands",
        value:
          "• **`/help`** — This full overview (visible only to you).\n" +
          "• **`/winghelp`** — Step-by-step guide for posting & managing wings.\n" +
          "• **`/colonization_help`** — Guide for colonization projects.\n" +
          "• **`/ping`** — Check if the bot is online and responding.",
      },
    )
    .setFooter({
      text: "Only you can see this reply • Click Close to dismiss",
    });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(AppSettings.BUTTON_DISMISS_ID)
      .setLabel(AppSettings.BUTTON_CLOSE_LABEL)
      .setStyle(ButtonStyle.Secondary),
  );

  await interaction
    .editReply({ embeds: [embed], components: [row] })
    .catch((err) => {
      console.error(`Error in /help editReply: ${err}`);
    });
}

export default fullHelpReply;
