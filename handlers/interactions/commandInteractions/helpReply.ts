import { CommandInteraction, EmbedBuilder, MessageFlags } from "discord.js";
import { AppSettings } from "../../../utils/settings";

/**
 * Replies with a clean, plain-English quick guide covering all bot features.
 */
async function helpReply(interaction: CommandInteraction): Promise<void> {
  await interaction
    .deferReply({ flags: MessageFlags.Ephemeral })
    .catch((err) => {
      console.error(`Error in Help deferReply: ${err}`);
    });

  const embed = new EmbedBuilder()
    .setColor(AppSettings.EMBED_TICK_COLOR)
    .setTitle(AppSettings.BOT_HELP_REPLY_TITLE)
    .setDescription(
      "Here's everything I can help you with — no special codes or math required!\n" +
        "When typing a command, just pick from the **pop-up suggestions** whenever you see them.",
    )
    .addFields(
      {
        name: "🚀 Find a Crew — `/wing`",
        value:
          "Post a wing so other players can tap **Join** to request a spot.\n" +
          "• **`platform`** *(required)* — PC, Xbox, or PlayStation.\n" +
          "• **`activity`** — Pick from 28 activities (Mining, Operations, Bounty Hunting…) or type your own.\n" +
          "• **`location`** — Star system (leave blank for *Anywhere*).\n" +
          "• **`when`** — Pick **Now**, **In 30 minutes**, **In 1 hour**, or type `1h 30m` or `20:00 UTC`.\n" +
          "• **`duration`** — How long you'll play (pick from the list, or type `45m`, `2h 30m`, etc.).\n" +
          "• **`spots`**, **`game_mode`**, **`extra`** — Open spots, Open/Private Group, and any notes (voice chat, ship, etc.).\n" +
          "*Example:* `/wing platform:PC activity:Bounty Hunting location:Sol when:30m duration:2h`",
      },
      {
        name: "⏱️ Server Tick & BGS Tools",
        value:
          "• **`/lastservertick`** — Latest tick, next estimated tick window, and trend graph (defaults to Sol, or pick any system!).\n" +
          "• **`/systemfaction`** — Current factions, influence %, and states in a system.\n" +
          "• **`/factionhistory`** — Graph of faction influence over the last 1–100 days.\n" +
          "• **`/systemtraffic`** — Recent ship traffic breakdown.\n" +
          "• **`/systemdeath`** — Recent player deaths in a system.",
      },
      {
        name: "🏗️ System Colonization & Extras",
        value:
          "• **`/colonization_help`** — Full guide to adding, listing, joining, and updating colonization builds.\n" +
          "• **`/ask`** — Ask an Elite Dangerous question.\n" +
          "• **`/ping`** — Check if the bot is online.",
      },
      {
        name: "💡 Helpful Tips",
        value:
          "• **No timezone math!** Discord automatically shows start/end times and ticks in *your* local time.\n" +
          "• **Joining a wing?** Tap **Join**. The creator reviews it under **Requests**. If DMs are closed, tap **Join** or **Check status** again to check.\n" +
          "• **Plans changed?** Tap **Leave** to cancel or free up your spot. Creators and channel moderators can tap **Close**.",
      },
    )
    .setFooter({ text: AppSettings.BOT_HELP_REPLY_FOOTER_NOTE });

  await interaction
    .editReply({ embeds: [embed] })
    .catch((err) => {
      console.error(`Error in Help editReply: ${err}`);
    });
}

export default helpReply;
