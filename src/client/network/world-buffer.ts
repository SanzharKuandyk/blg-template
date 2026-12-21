import type { LanternWorldSnapshot } from "../../game/shared/types.ts";

/** Non-reactive hot buffer mutated in place so 15-30 Hz snapshots never churn Vue proxies. */
export interface WorldBuffer {
  snapshot: LanternWorldSnapshot | null;
  receivedAtMs: number;
  prevReceivedAtMs: number;
  tick: number;
  seq: number;
  phase: "lobby" | "playing" | "results";
  paused: boolean;
  timeRemainingSec: number;
  inputResetVersion: number;
  lastProcessedEventId: number;
}

export const worldBuffer: WorldBuffer = {
  snapshot: null,
  receivedAtMs: 0,
  prevReceivedAtMs: 0,
  tick: 0,
  seq: 0,
  phase: "lobby",
  paused: false,
  timeRemainingSec: 0,
  inputResetVersion: 0,
  lastProcessedEventId: 0,
};

export function resetWorldBuffer(): void {
  worldBuffer.snapshot = null;
  worldBuffer.receivedAtMs = 0;
  worldBuffer.prevReceivedAtMs = 0;
  worldBuffer.tick = 0;
  worldBuffer.seq = 0;
  worldBuffer.inputResetVersion++;
  worldBuffer.lastProcessedEventId = 0;
}
