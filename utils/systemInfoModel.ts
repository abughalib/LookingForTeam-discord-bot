interface Factions {
  id: number;
  name: string;
  allegiance: string;
  government: string;
  influence: number;
  influenceHistory: Record<string, number> | null;
  state: string;
  activeStates: string;
  recoveringStates: string;
  happiness: string;
  isPlayer: boolean;
  lastUpdate: number;
}

interface SystemFactionInfo {
  id: string;
  id64: string;
  name: string;
  url: string;
  controllingFaction: {
    id: number;
    name: string;
    allegiance: string;
    government: string;
  };
  factions: Factions[];
}

export { SystemFactionInfo, Factions };
