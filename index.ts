import "dotenv/config";
import { Client, Events, GatewayIntentBits } from "discord.js";
import setCommands from "./handlers/commands";
import handleInteractions from "./handlers/interactions";
import { startWingCleanup } from "./handlers/wingCleanup";
import { disconnectDatabase } from "./utils/database";

const token = process.env.LOOKING_FOR_TEAM_BOT_TOKEN;
if (!token) {
  console.error(
    "Missing LOOKING_FOR_TEAM_BOT_TOKEN environment variable. Exiting.",
  );
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
});

let stopWingCleanup: (() => Promise<void>) | undefined;
client.once(Events.ClientReady, async (readyClient) => {
  console.log("The bot is ready!");
  stopWingCleanup = startWingCleanup(readyClient);
  try {
    await setCommands(readyClient);
  } catch (error) {
    console.error("Error while setting commands:", error);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    await handleInteractions(interaction);
  } catch (error) {
    console.error("Unhandled interaction error:", error);
  }
});

let isShuttingDown = false;
async function shutdown(signal: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`Received ${signal}, shutting down gracefully...`);
  try {
    await stopWingCleanup?.();
    client.destroy();
    await disconnectDatabase();
  } catch (error) {
    console.error("Error during shutdown:", error);
  } finally {
    process.exit(0);
  }
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

client.login(token).catch((error) => {
  console.error("Failed to login to Discord:", error);
  process.exit(1);
});
