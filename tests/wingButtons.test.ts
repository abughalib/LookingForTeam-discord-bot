import {
  ButtonInteraction, Client, ComponentType, DiscordAPIError,
  InteractionResponseType, InteractionType, MessageFlags, RESTJSONErrorCodes,
} from "discord.js";
import handleInteractions from "../handlers/interactions";
import handleWingButton from "../handlers/interactions/buttonInteractions/wingButtons";
import * as store from "../utils/wingStore";

const leader = "100000000000000001";
const player = "100000000000000002";
const key = {
  messageId: "100000000000000010",
  channelId: "100000000000000011",
  guildId: "100000000000000012",
};
const requestId = "100000000000000013";
const nextRequestId = "100000000000000014";
const team = {
  ...key, leaderId: leader, capacity: 4, members: [], requests: [],
  expiresAt: new Date("2099-01-01"), closedAt: null, revision: 1,
};

function button(customId: string, ephemeral = false) {
  const client = new Client({ intents: [] });
  const interaction: unknown = Reflect.construct(ButtonInteraction, [client, {
    type: InteractionType.MessageComponent,
    id: "100000000000000003",
    token: "test",
    application_id: "100000000000000004",
    guild_id: key.guildId,
    channel: { id: key.channelId },
    member: { user: { id: leader, username: "Leader" }, permissions: "0" },
    entitlements: [],
    authorizing_integration_owners: {},
    data: { custom_id: customId, component_type: ComponentType.Button },
    message: {
      id: ephemeral ? "100000000000000005" : key.messageId,
      channel_id: key.channelId,
      flags: ephemeral ? MessageFlags.Ephemeral : 0,
    },
  }]);
  if (!(interaction instanceof ButtonInteraction)) throw new Error("Missing button fixture");
  return {
    client, interaction,
    callback: jest.spyOn(client.rest, "post").mockResolvedValue(undefined),
    editReply: jest.spyOn(interaction, "editReply").mockResolvedValue(interaction.message),
    editCard: jest.spyOn(interaction.message, "edit").mockRejectedValue(new Error("Unexpected card edit")),
  };
}

it("aborts before touching the roster if Discord rejects acknowledgement", async () => {
  const { interaction, callback } = button("wing:join");
  const change = jest.spyOn(store, "changeWing");
  callback.mockRejectedValue(new Error("interaction timed out"));
  await expect(handleWingButton(interaction)).rejects.toThrow("interaction timed out");
  expect(change).not.toHaveBeenCalled();
});

it("acknowledges a card privately before DB work and does not overwrite the card on a DB error", async () => {
  const { interaction, callback, editCard, editReply } = button("wing:join");
  const change = jest.spyOn(store, "changeWing").mockRejectedValue(new Error("DB offline"));
  await handleInteractions(interaction);
  expect(callback).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    body: { type: InteractionResponseType.DeferredChannelMessageWithSource, data: { flags: MessageFlags.Ephemeral } },
  }));
  expect(callback.mock.invocationCallOrder[0]).toBeLessThan(change.mock.invocationCallOrder[0]);
  expect(editCard).not.toHaveBeenCalled();
  expect(editReply).toHaveBeenCalledWith({ content: expect.stringContaining("unexpected error") });
});

it("leaves a stale approval harmless and advances the same private inbox", async () => {
  const { interaction, callback, editReply } = button(`wing:accept:${key.messageId}:${requestId}`, true);
  const change = jest.spyOn(store, "changeWing").mockResolvedValue({ redraw: false, message: "That request is no longer pending." });
  jest.spyOn(store, "getWing").mockResolvedValue({ ...team, requests: [{ id: nextRequestId, userId: player }] });
  await handleWingButton(interaction);
  expect(callback).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    body: { type: InteractionResponseType.DeferredMessageUpdate },
  }));
  expect(change).toHaveBeenCalledWith(key, { kind: "accept", actor: leader, requestId });
  expect(editReply).toHaveBeenCalledWith(expect.objectContaining({
    content: expect.stringContaining("no longer pending"),
    allowedMentions: { parse: [] },
    components: [expect.objectContaining({
      components: expect.arrayContaining([expect.objectContaining({
        data: expect.objectContaining({ custom_id: `wing:accept:${key.messageId}:${nextRequestId}` }),
      })]),
    })],
  }));
});

it("confirms a persisted approval even if the card is gone and the player has closed DMs", async () => {
  const { client, interaction, editReply } = button(`wing:accept:${key.messageId}:${requestId}`, true);
  jest.spyOn(store, "changeWing").mockResolvedValue({
    changed: true, roster: { ...team, members: [player] }, redraw: true,
    message: "Player added to the wing.", approvedUser: player,
  });
  jest.spyOn(store, "getWing").mockResolvedValue({ ...team, members: [player] });
  jest.spyOn(client.users, "send").mockRejectedValue(
    new DiscordAPIError({ message: "Cannot send DM", code: 50007 },
      RESTJSONErrorCodes.CannotSendMessagesToThisUser, 403, "POST", "test", {}),
  );
  await handleWingButton(interaction);
  expect(editReply).toHaveBeenCalledWith(expect.objectContaining({
    content: expect.stringMatching(/Player added.*card could not be refreshed.*couldn't DM/s),
    components: [],
  }));
});
