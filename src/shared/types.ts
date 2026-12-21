export const PHASES = ["lobby", "playing", "results"] as const;
export type Phase = (typeof PHASES)[number];

export const PEER_ROLES = ["player", "host", "projector"] as const;
export type PeerRole = (typeof PEER_ROLES)[number];

export interface RoleDef {
  readonly id: string;
  readonly label: string;
  readonly color: string;
}

export interface SeatInfo {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly crewId: string;
  readonly crewName: string;
  readonly roleId: string;
  readonly isBot: boolean;
}

export interface SeatView extends SeatInfo {
  readonly connected: boolean;
}

export interface CrewView {
  readonly id: string;
  readonly name: string;
  readonly memberIds: readonly string[];
}

export interface StandingEntry {
  readonly id: string;
  readonly label: string;
  readonly color: string;
  readonly score: number;
  readonly place: number;
}

export interface LobbySnapshot {
  readonly epoch: string;
  readonly rosterRevision: number;
  readonly phase: Phase;
  readonly paused: boolean;
  readonly pauseReason: string;
  readonly timeRemainingSec: number;
  readonly joinUrl: string;
  readonly playerCount: number;
  readonly connectedCount: number;
  readonly botCount: number;
  readonly seats: readonly SeatView[];
  readonly crews: readonly CrewView[];
  readonly standings: readonly StandingEntry[];
}

export interface HudSummary {
  readonly primaryLabel: string;
  readonly primaryValue: string;
  readonly secondaryLabel?: string;
  readonly secondaryValue?: string;
  readonly place?: number;
  readonly totalPlayers?: number;
}

export interface GameConfigWire {
  readonly id: string;
  readonly title: string;
  readonly worldWidth: number;
  readonly worldHeight: number;
  readonly tickRate: number;
  readonly snapshotRate: number;
  readonly roundDurationSec: number;
  readonly teamMode: "solo" | "teams";
  readonly maxTeamSize: number;
  readonly allowLateJoin: boolean;
  readonly roles: readonly RoleDef[];
  readonly controls: {
    readonly joystick: boolean;
    readonly buttons: readonly {
      readonly id: string;
      readonly label: string;
      readonly keyHint: string;
      readonly kind: "primary" | "secondary";
    }[];
  };
}
