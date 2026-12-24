import { Client, DiscordAPIError, RESTJSONErrorCodes, Routes } from "discord.js";
import { forgetExpiredWing, getExpiredWings } from "../utils/wingStore";

type DeleteCard = (channelId: string, messageId: string) => Promise<unknown>;
const CLEANUP_INTERVAL_MS = 60_000;

export async function cleanExpiredWingCards(
  deleteCard: DeleteCard,
  now: Date,
  isStopping = () => false,
) {
  for (const wing of await getExpiredWings(now)) {
    if (isStopping()) return;
    try {
      await deleteCard(wing.channelId, wing.messageId);
    } catch (error) {
      const alreadyGone = error instanceof DiscordAPIError &&
        (error.code === RESTJSONErrorCodes.UnknownMessage || error.code === RESTJSONErrorCodes.UnknownChannel);
      if (!alreadyGone) {
        console.warn(`Could not remove expired wing ${wing.messageId}; will retry:`, error);
        continue;
      }
    }

    await forgetExpiredWing(wing, now);
  }
}

export function startWingCleanup(client: Client) {
  let stopping = false;
  let inFlight: Promise<void> | undefined;
  const sweep = () => {
    if (stopping || inFlight) return;
    inFlight = cleanExpiredWingCards(
      (channelId, messageId) => client.rest.delete(Routes.channelMessage(channelId, messageId)),
      new Date(),
      () => stopping,
    ).catch((error) => {
      console.error("Wing cleanup failed:", error);
    }).finally(() => {
      inFlight = undefined;
    });
  };
  const timer = setInterval(sweep, CLEANUP_INTERVAL_MS);
  timer.unref();
  sweep();
  return async () => {
    stopping = true;
    clearInterval(timer);
    await inFlight;
  };
}
