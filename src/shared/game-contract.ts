import type { Result } from "better-result";
import type { z } from "zod";
import type { DomainError } from "./errors.ts";
import type { GameConfigWire, Phase, SeatInfo, StandingEntry } from "./types.ts";

export interface GameConfig extends GameConfigWire {
  readonly autoPauseOnMassDrop: boolean;
}

export interface GameDefinition<TState, TInput, TAction, TPlayerSnapshot, TProjectorSnapshot> {
  readonly config: GameConfig;
  readonly inputSchema: z.ZodType<TInput>;
  readonly actionSchema: z.ZodType<TAction>;

  createInitialState(seed: number): TState;
  onPlayerJoin(state: TState, seat: SeatInfo, phase: Phase): void;
  onPlayerLeave(state: TState, seatId: string): void;
  applyInput(state: TState, seatId: string, input: TInput): void;
  applyAction(state: TState, seatId: string, action: TAction): Result<void, DomainError>;
  applyHostCommand?(state: TState, command: string, payload?: unknown): Result<void, DomainError>;
  step(state: TState, dt: number, tick: number): void;

  /** Interest-culled world snapshot for one student (or spectator when seatId is null). */
  projectForPlayer(state: TState, seatId: string | null): TPlayerSnapshot;
  /** Compact full-arena overview for the classroom projector. */
  projectForProjector(state: TState): TProjectorSnapshot;
  /** Ranked standings for lobby, projector, and results podium. */
  getStandings(state: TState): readonly StandingEntry[];
  /** Optional AI driver for `/dev` playground and load testing. */
  driveBot?(state: TState, seatId: string, tick: number): TInput;
}
