export type WatchdogAction = "wait" | "probe" | "reconnect";

export interface ConnectionWatchdog {
  received(now: number): void;
  poll(now: number, hidden: boolean): WatchdogAction;
}

/**
 * Suspension-safe WebSocket liveness watchdog.
 * Delayed callbacks / backgrounded phone tabs grant grace rather than closing healthy sockets.
 */
export function createConnectionWatchdog(startNow: number): ConnectionWatchdog {
  let lastMessage = startNow;
  let lastPoll = startNow;
  let graceUntil = startNow + 2500;
  let probeAt: number | undefined;

  return {
    received(now: number): void {
      lastMessage = now;
      probeAt = undefined;
    },
    poll(now: number, hidden: boolean): WatchdogAction {
      const suspended = now - lastPoll > 2000;
      lastPoll = now;
      if (hidden || suspended) {
        graceUntil = now + 2500;
        probeAt = undefined;
      }
      if (now < graceUntil || now - lastMessage < 2500) {
        return "wait";
      }
      if (probeAt === undefined) {
        probeAt = now;
        return "probe";
      }
      return now - lastMessage >= 12_000 && now - probeAt >= 5000 ? "reconnect" : "wait";
    },
  };
}
