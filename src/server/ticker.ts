import {
  AUTO_PAUSE_DROP_RATIO,
  AUTO_PAUSE_MIN_BASELINE,
  AUTO_PAUSE_RECOVERY_MS,
  AUTO_PAUSE_RECOVERY_RATIO,
} from "../shared/constants.ts";
import type { RoomService } from "./room-service.ts";
import type { Telemetry } from "./telemetry.ts";
import { nowMs } from "./telemetry.ts";

export interface TickerOptions {
  readonly tickRate: number;
  readonly snapshotRate: number;
  onBroadcast(slot: number, stride: number, tick: number): void;
  getConnectedHumanCount(): number;
  onLobbyPulse(): void;
}

export interface Ticker {
  start(): void;
  stop(): void;
}

export function createTicker<TState, TInput, TAction, TPlayerSnap, TProjSnap>(
  service: RoomService<TState, TInput, TAction, TPlayerSnap, TProjSnap>,
  telemetry: Telemetry,
  options: TickerOptions,
): Ticker {
  const dt = 1 / options.tickRate;
  const stride = Math.max(1, Math.round(options.tickRate / Math.max(1, options.snapshotRate)));
  let timer: ReturnType<typeof setInterval> | null = null;
  let lastTime = 0;
  let accumulator = 0;
  let broadcastSlot = 0;
  let autoPauseBaseline = 0;
  let lossStartedAt = 0;
  let recoverySince = 0;
  let lastSecPulse = 0;

  const checkAutoPause = (now: number): void => {
    if (!service.game.config.autoPauseOnMassDrop) return;
    const room = service.room;
    if (room.phase !== "playing") {
      autoPauseBaseline = 0;
      lossStartedAt = 0;
      recoverySince = 0;
      return;
    }
    const connected = options.getConnectedHumanCount();
    if (
      !room.paused &&
      autoPauseBaseline >= AUTO_PAUSE_MIN_BASELINE &&
      connected <= autoPauseBaseline * AUTO_PAUSE_DROP_RATIO
    ) {
      room.paused = true;
      room.pauseReason = "Waiting for students to reconnect";
      lossStartedAt = now;
      recoverySince = 0;
      options.onLobbyPulse();
      return;
    }
    if (room.paused && room.pauseReason === "Waiting for students to reconnect") {
      if (
        now - lossStartedAt < 60_000 &&
        connected >= autoPauseBaseline * AUTO_PAUSE_RECOVERY_RATIO
      ) {
        if (recoverySince === 0) recoverySince = now;
        if (now - recoverySince >= AUTO_PAUSE_RECOVERY_MS) {
          room.paused = false;
          room.pauseReason = "";
          recoverySince = 0;
          options.onLobbyPulse();
        }
      } else {
        recoverySince = 0;
      }
      return;
    }
    if (!room.paused) {
      autoPauseBaseline = Math.max(autoPauseBaseline, connected);
    }
  };

  const runTick = (): void => {
    const now = nowMs();
    const frameDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accumulator += frameDt;

    const room = service.room;
    while (accumulator >= dt) {
      accumulator -= dt;
      if (room.phase === "playing" && !room.paused) {
        const simStart = nowMs();
        room.tick++;
        room.elapsedSec += dt;
        service.stepBots(room.tick);
        service.game.step(service.state, dt, room.tick);
        telemetry.recordSim(nowMs() - simStart);

        if (room.elapsedSec >= service.game.config.roundDurationSec) {
          room.phase = "results";
          room.paused = false;
          room.pauseReason = "";
          options.onLobbyPulse();
        }
      }
    }

    const snapStart = nowMs();
    options.onBroadcast(broadcastSlot, stride, room.tick);
    broadcastSlot = (broadcastSlot + 1) % stride;
    telemetry.recordSnapshot(nowMs() - snapStart);

    if (now - lastSecPulse >= 1000) {
      lastSecPulse = now;
      checkAutoPause(now);
    }
  };

  return {
    start(): void {
      if (timer) return;
      lastTime = nowMs();
      lastSecPulse = lastTime;
      const intervalMs = Math.max(10, Math.floor(1000 / options.tickRate));
      timer = setInterval(runTick, intervalMs);
      timer.unref();
    },
    stop(): void {
      if (!timer) return;
      clearInterval(timer);
      timer = null;
    },
  };
}
