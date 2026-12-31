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
 * Ephemeral, focused guide for creating and managing `/wing` posts (`/winghelp`).
 */
async function helpReply(interaction: CommandInteraction): Promise<void> {
  await interaction
    .deferReply({ flags: MessageFlags.Ephemeral })
    .catch((err) => {
      console.error(`Error in /winghelp deferReply: ${err}`);
    });

  const embed = new EmbedBuilder()
    .setColor(AppSettings.EMBED_TICK_COLOR)
    .setTitle(AppSettings.BOT_HELP_REPLY_TITLE)
    .setDescription(
      "Post a wing request in seconds — no special codes or timezone math required!\n" +
        "Just pick from the **pop-up suggestions** as you type, or enter your own text.",
    )
    .addFields(
      {
        name: "🚀 Main Options",
        value:
          "• **`platform`** *(required)* — PC, Xbox, or PlayStation.\n" +
          "• **`activity`** — Choose from **28 activities** (Mining, Operations, Bounty Hunting, AX, Exploration, BGS…) or type your own.\n" +
          "• **`location`** — Star system (leave blank for *Anywhere*).\n" +
          "• **`when`** — Pick **Now**, **In 30m**, **In 1h**, or type `1h 30m`, `45 min`, or `20:00 UTC`.\n" +
          "• **`duration`** — Play length (pick a preset or type `45m`, `2h 30m`, etc.). Total `when + duration` max is **10 hours**.\n" +
          "• **`spots`** — Open slots (max **4** for standard wings; larger groups allowed for Open/Operations activities).\n" +
          "• **`game_mode`** & **`extra`** — Open Play / Private Group and any notes (voice chat, ship, requirements).",
      },
      {
        name: "⚙️ Optional Details",
        value:
          "• **`sub_activity`** — Specific scenario or focus (e.g., *Core Mining*, *High CZ*).\n" +
          "• **`difficulty`** — Easy, Normal, or Hard.\n" +
          "• **`game_version`** — Odyssey, Horizons 4.0, Horizons 3.8, or Any.\n" +
          "• **`colonization_project`** — Pick an active project to auto-fill the system and build progress.\n" +
          "*Example:* `/wing platform:PC activity:Operations location:Sol when:30m duration:2h`",
      },
      {
        name: "🤝 How Joining & Approvals Work",
        value:
          "• **Players:** Tap **`Join`** to send a request (changes to **`Check status`** when the wing is **FULL**). Tap **`Leave`** anytime to cancel your request or free up a spot.\n" +
          "• **Wing Creator:** Tap **`Requests`** (shows pending count like `Requests (2)`) to open a **private approval menu** with **`Accept`** and **`Decline`**. Accepted players are notified automatically (even if DMs are closed — they can also tap **`Check status`**).\n" +
          "• **Ending Early:** Creators and channel moderators can tap **`Close`** to lock the card immediately.",
      },
    )
    .setFooter({ text: AppSettings.BOT_HELP_REPLY_FOOTER_NOTE });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(AppSettings.BUTTON_DISMISS_ID)
      .setLabel(AppSettings.BUTTON_CLOSE_LABEL)
      .setStyle(ButtonStyle.Secondary),
  );

  await interaction
    .editReply({ embeds: [embed], components: [row] })
    .catch((err) => {
      console.error(`Error in /winghelp editReply: ${err}`);
    });
}

export default helpReply;
