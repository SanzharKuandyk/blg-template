import type { GameConfig } from "../../shared/game-contract.ts";

export const GAME_CONFIG: GameConfig = {
  id: "lantern-drift",
  title: "Lantern Drift",
  worldWidth: 2400,
  worldHeight: 2400,
  tickRate: 30,
  snapshotRate: 10,
  roundDurationSec: 180,
  teamMode: "solo",
  maxTeamSize: 4,
  allowLateJoin: true,
  autoPauseOnMassDrop: true,
  roles: [
    { id: "scout", label: "Scout", color: "#5de4c7" },
    { id: "beacon", label: "Beacon", color: "#ffcf70" },
    { id: "keeper", label: "Keeper", color: "#91b4ff" },
  ],
  controls: {
    joystick: true,
    buttons: [{ id: "pulse", label: "Pulse", keyHint: "Space", kind: "primary" }],
  },
};

export const WORLD_MARGIN = 48;
export const PLAYER_RADIUS = 20;
export const PLAYER_ACCEL = 1800;
export const PLAYER_MAX_SPEED = 360;
export const PLAYER_DRAG = 6.5;
export const PULSE_RADIUS = 220;
export const PULSE_COOLDOWN_SEC = 1.6;
export const PULSE_MAGNET_FORCE = 680;
export const PULSE_KNOCKBACK = 420;
export const ORB_RADIUS = 11;
export const BASE_ORBS = 60;
export const BASE_DRONES = 18;
export const DRONE_RADIUS = 18;
export const DRONE_SPEED = 115;
export const INTEREST_HALF_W = 860;
export const INTEREST_HALF_H = 620;
export const STRESS_WAVE_ORBS = 35;
export const STRESS_WAVE_DRONES = 15;
export const MAX_ORBS = 350;
export const MAX_DRONES = 120;
export const MAX_EVENTS_PER_SNAPSHOT = 16;
