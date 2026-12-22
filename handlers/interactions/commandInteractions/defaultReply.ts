import { CommandInteraction, MessageFlags } from "discord.js";

/**
 *  Default Bot Reply
 *  If the command is not found, this function will be called.
 */

async function defaultReply(interaction: CommandInteraction) {
  // Reply with default message
  await interaction
    .reply({
      content:
        "Sorry, I didn't recognize that command. Try `/winghelp` to see what I can do.",
      flags: MessageFlags.Ephemeral,
    })
    .catch((err) => {
      console.error(`Error in default reply: ${err}`);
    });
}

export default defaultReply;
