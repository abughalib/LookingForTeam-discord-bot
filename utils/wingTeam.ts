export interface WingRoster {
  leaderId: string;
  capacity: number;
  members: string[];
  requests: { id: string; userId: string }[];
  expiresAt: Date;
  closedAt: Date | null;
}

export type WingStatus = "OPEN" | "FULL" | "CLOSED" | "EXPIRED";

export function wingStatus(team: WingRoster, now: Date): WingStatus {
  if (team.closedAt) return "CLOSED";
  if (team.expiresAt <= now) return "EXPIRED";
  return team.members.length + 1 >= team.capacity ? "FULL" : "OPEN";
}

export type WingAction =
  | { kind: "join"; actor: string; requestId: string }
  | { kind: "leave"; actor: string }
  | { kind: "accept" | "decline"; actor: string; requestId: string }
  | { kind: "close"; actor: string; canModerate: boolean };

export type WingResult =
  | { changed: false; message: string }
  | { changed: true; roster: WingRoster; message: string; redraw: boolean; approvedUser?: string };

export function applyWingAction(team: WingRoster, action: WingAction, now: Date): WingResult {
  const status = wingStatus(team, now);
  const no = (message: string): WingResult => ({ changed: false, message });
  const yes = (
    patch: Partial<WingRoster>,
    message: string,
    redraw = false,
    approvedUser?: string,
  ): WingResult => ({ changed: true, roster: { ...team, ...patch }, message, redraw, approvedUser });
  if (status === "CLOSED" || status === "EXPIRED") {
    return no(`This wing is ${status.toLowerCase()}.`);
  }

  const { actor } = action;
  const remove = (ids: string[], id: string) => ids.filter((entry) => entry !== id);
  switch (action.kind) {
    case "join":
      if (actor === team.leaderId) return no("You created this wing.");
      if (team.members.includes(actor)) return no(`You're on this wing. Add <@${team.leaderId}> as a friend in-game to play.`);
      if (team.requests.some(({ userId }) => userId === actor)) return no("Your request is pending. Use Leave to cancel it.");
      if (status === "FULL") return no("This wing is full.");
      if (team.requests.length >= 25) return no("The request queue is full. Try again later.");
      return yes({ requests: [...team.requests, { id: action.requestId, userId: actor }] }, "Request sent. Tap Join again to check your status, or Leave to cancel.", true);
    case "leave":
      if (actor === team.leaderId) return no("Use Close to end your wing.");
      if (team.requests.some(({ userId }) => userId === actor)) {
        return yes({ requests: team.requests.filter(({ userId }) => userId !== actor) }, "Join request cancelled.", true);
      }
      if (!team.members.includes(actor)) return no("You're not on this wing.");
      return yes({ members: remove(team.members, actor) }, "You left the wing.", true);
    case "accept":
    case "decline": {
      if (actor !== team.leaderId) return no("Only the wing creator can review requests.");
      const request = team.requests.find(({ id }) => id === action.requestId);
      if (!request) return no("That request is no longer pending.");
      const requests = team.requests.filter(({ id }) => id !== request.id);
      if (action.kind === "decline") return yes({ requests }, "Request declined.", true);
      if (status === "FULL") return no("This wing is full. No changes were made.");
      return yes({ requests, members: [...team.members, request.userId] }, "Player added to the wing.", true, request.userId);
    }
    case "close":
      if (actor !== team.leaderId && !action.canModerate) {
        return no("Only the creator or a channel moderator can close this wing.");
      }
      return yes({ closedAt: now, requests: [] }, "Wing closed.", true);
  }
}
