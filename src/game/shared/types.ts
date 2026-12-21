import type { Phase } from "../../shared/types.ts";

export interface CraftEntity {
  readonly id: string;
  name: string;
  color: string;
  crewId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  score: number;
  pulseCooldown: number;
  bumpTimer: number;
  isBot: boolean;
  inputX: number;
  inputY: number;
  wantPulse: boolean;
}

export interface OrbEntity {
  readonly id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  radius: number;
}

export interface DroneEntity {
  readonly id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  heading: number;
  turnTimer: number;
}

export type GameEventKind = "pickup" | "pulse" | "bump";

export interface GameEvent {
  readonly id: number;
  readonly kind: GameEventKind;
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly actorId?: string;
}

export interface LanternInput {
  readonly mx: number;
  readonly my: number;
  readonly pulse?: boolean;
}

export type LanternAction = {
  readonly type: "pulse";
};

export interface LanternState {
  seed: number;
  rng: () => number;
  tick: number;
  nextOrbId: number;
  nextDroneId: number;
  nextEventId: number;
  phase: Phase;
  crafts: Map<string, CraftEntity>;
  orbs: OrbEntity[];
  drones: DroneEntity[];
  recentEvents: GameEvent[];
}

/** Compact wire tuple: [id, x, y, vx, vy, angle, score, pulseCd, bumped(0|1)]. */
export type CraftWireTuple = readonly [
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  0 | 1,
];

/** Compact wire tuple: [id, x, y, value]. */
export type OrbWireTuple = readonly [string, number, number, number];

/** Compact wire tuple: [id, x, y, angle]. */
export type DroneWireTuple = readonly [string, number, number, number];

export interface PlayerWorldSnapshot {
  readonly kind: "player";
  readonly selfId: string | null;
  readonly focusX: number;
  readonly focusY: number;
  readonly crafts: readonly CraftWireTuple[];
  readonly orbs: readonly OrbWireTuple[];
  readonly drones: readonly DroneWireTuple[];
  readonly events: readonly GameEvent[];
  readonly orbTotal: number;
  readonly droneTotal: number;
  readonly topPlace: number;
  readonly playerTotal: number;
}

export interface ProjectorWorldSnapshot {
  readonly kind: "projector";
  readonly crafts: readonly CraftWireTuple[];
  readonly orbs: readonly OrbWireTuple[];
  readonly drones: readonly DroneWireTuple[];
  readonly events: readonly GameEvent[];
  readonly orbTotal: number;
  readonly droneTotal: number;
}

export type LanternWorldSnapshot = PlayerWorldSnapshot | ProjectorWorldSnapshot;
