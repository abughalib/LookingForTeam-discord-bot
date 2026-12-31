import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";
import { AppSettings } from "../../../utils/settings";

/*
  A class to create buttons, which can use used everywhere.
*/

class CreateButtons {
  /*
    Create a button to dissmiss the message.
  */
  createDismissButton(
    customId: string = AppSettings.BUTTON_DISMISS_ID,
    customLabel: string = AppSettings.BUTTON_DELETE_LABEL,
    customButtonStyle: ButtonStyle = ButtonStyle.Danger,
  ): ActionRowBuilder<ButtonBuilder> {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(customId)
        .setLabel(customLabel)
        .setStyle(customButtonStyle),
    );
  }

}

export default CreateButtons;
