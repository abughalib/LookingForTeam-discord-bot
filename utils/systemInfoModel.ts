interface FactionStateEntry {
  state: string;
  trend?: number;
}

interface ControllingFaction {
  id: number;
  name: string;
  allegiance: string;
  government: string;
}

interface Factions {
  id: number;
  name: string;
  allegiance: string;
  government: string;
  influence: number;
  influenceHistory?: Record<string, number> | null;
  state: string;
  stateHistory?: Record<string, string> | null;
  activeStates?: FactionStateEntry[] | string | null;
  activeStatesHistory?: Record<string, FactionStateEntry[]> | null;
  recoveringStates?: FactionStateEntry[] | string | null;
  recoveringStatesHistory?: Record<string, FactionStateEntry[]> | null;
  pendingStates?: FactionStateEntry[] | null;
  pendingStatesHistory?: Record<string, FactionStateEntry[]> | null;
  happiness?: string;
  isPlayer: boolean;
  lastUpdate?: number;
}

interface SystemFactionInfo {
  id: number | string;
  id64?: number | string;
  name: string;
  url?: string;
  controllingFaction?: ControllingFaction | null;
  factions: Factions[];
}

export { SystemFactionInfo, Factions, FactionStateEntry, ControllingFaction };
