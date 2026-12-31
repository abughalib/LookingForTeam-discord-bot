import { Guild, GuildMember, User } from "discord.js";

const SNOWFLAKE_REGEX = /^\d+$/;

/**
 * Resolves a list of Discord user IDs or legacy nickname strings to display names.
 * Uses the guild member cache first, then performs a single batched REST fetch
 * for any missing IDs instead of sequential per-user fetches.
 */
export async function resolveMemberDisplayNames(
  guild: Guild | null | undefined,
  ids: string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const uniqueIds = Array.from(new Set(ids));
  const missingSnowflakes: string[] = [];

  for (const id of uniqueIds) {
    if (!SNOWFLAKE_REGEX.test(id)) {
      result.set(id, id);
      continue;
    }

    const cached = guild?.members.cache.get(id);
    if (cached) {
      result.set(id, cached.nickname || cached.user.username);
    } else {
      missingSnowflakes.push(id);
    }
  }

  if (missingSnowflakes.length === 0 || !guild) {
    for (const id of missingSnowflakes) {
      if (!result.has(id)) {
        result.set(id, id);
      }
    }
    return result;
  }

  try {
    const fetched = await guild.members.fetch({ user: missingSnowflakes });
    for (const id of missingSnowflakes) {
      const member = fetched.get(id);
      result.set(id, member ? member.nickname || member.user.username : id);
    }
  } catch (batchError) {
    console.warn(
      "Batch member fetch failed, falling back to individual fetches:",
      batchError,
    );
    await Promise.all(
      missingSnowflakes.map(async (id) => {
        try {
          const member = await guild.members.fetch(id);
          result.set(id, member.nickname || member.user.username);
        } catch {
          result.set(id, id);
        }
      }),
    );
  }

  return result;
}

/**
 * Returns the display name (server nickname or username) for a user without
 * forcing an unnecessary REST call if already cached on the interaction member.
 */
export async function getMemberDisplayName(
  guild: Guild | null | undefined,
  memberOrUser: GuildMember | User | null | undefined,
  fallbackUser: User,
): Promise<string> {
  if (memberOrUser && "nickname" in memberOrUser) {
    return memberOrUser.nickname || fallbackUser.username;
  }

  const cached = guild?.members.cache.get(fallbackUser.id);
  if (cached) {
    return cached.nickname || cached.user.username;
  }

  if (guild) {
    try {
      const fetched = await guild.members.fetch(fallbackUser.id);
      return fetched.nickname || fetched.user.username;
    } catch {
      return fallbackUser.username;
    }
  }

  return fallbackUser.username;
}
