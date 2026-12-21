import type { GameDefinition } from "../../shared/game-contract.ts";
import { driveBot } from "./bots.ts";
import { GAME_CONFIG } from "./config.ts";
import { projectForPlayer, projectForProjector } from "./projection.ts";
import { lanternActionSchema, lanternInputSchema } from "./schemas.ts";
import {
  applyAction,
  applyHostCommand,
  applyInput,
  createInitialState,
  getStandings,
  onPlayerJoin,
  onPlayerLeave,
  stepSimulation,
} from "./simulation.ts";
import type {
  LanternAction,
  LanternInput,
  LanternState,
  PlayerWorldSnapshot,
  ProjectorWorldSnapshot,
} from "./types.ts";

export const activeGame: GameDefinition<
  LanternState,
  LanternInput,
  LanternAction,
  PlayerWorldSnapshot,
  ProjectorWorldSnapshot
> = {
  config: GAME_CONFIG,
  inputSchema: lanternInputSchema,
  actionSchema: lanternActionSchema,
  createInitialState,
  onPlayerJoin,
  onPlayerLeave,
  applyInput,
  applyAction,
  applyHostCommand,
  step: stepSimulation,
  projectForPlayer,
  projectForProjector,
  getStandings,
  driveBot,
};
