import { appendFile, mkdir, rename, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";

const MAX_LOG_BYTES = 4 * 1024 * 1024;

export interface Telemetry {
  recordSim(ms: number): void;
  recordSnapshot(ms: number): void;
  recordDrop(): void;
  getSnapshot(): {
    simMaxMs: number;
    snapshotMaxMs: number;
    snapshotThrottled: number;
    eventLoopP95Ms: number;
  };
  log(event: string, data: Record<string, unknown>): void;
  close(): void;
}

export function createTelemetry(enableFileLog: boolean): Telemetry {
  const histogram = monitorEventLoopDelay({ resolution: 20 });
  histogram.enable();

  let simMaxMs = 0;
  let snapshotMaxMs = 0;
  let snapshotThrottled = 0;
  const logDir = resolve("data");
  const logPath = resolve(logDir, "blg-runtime.log");
  let writeChain = Promise.resolve();

  const writeLine = (event: string, data: Record<string, unknown>): void => {
    if (!enableFileLog) return;
    const line = `${JSON.stringify({ ts: new Date().toISOString(), event, ...data })}\n`;
    writeChain = writeChain
      .then(async () => {
        await mkdir(logDir, { recursive: true });
        const info = await stat(logPath).catch(() => null);
        if (info && info.size > MAX_LOG_BYTES) {
          await rename(logPath, `${logPath}.prev`).catch(() => undefined);
        }
        await appendFile(logPath, line, "utf8");
      })
      .catch(() => undefined);
  };

  return {
    recordSim(ms: number): void {
      if (ms > simMaxMs) simMaxMs = ms;
    },
    recordSnapshot(ms: number): void {
      if (ms > snapshotMaxMs) snapshotMaxMs = ms;
    },
    recordDrop(): void {
      snapshotThrottled++;
    },
    getSnapshot() {
      const eventLoopP95Ms = Math.round((histogram.percentile(95) / 1e6) * 100) / 100;
      const out = {
        simMaxMs: Math.round(simMaxMs * 100) / 100,
        snapshotMaxMs: Math.round(snapshotMaxMs * 100) / 100,
        snapshotThrottled,
        eventLoopP95Ms,
      };
      simMaxMs = 0;
      snapshotMaxMs = 0;
      snapshotThrottled = 0;
      histogram.reset();
      return out;
    },
    log: writeLine,
    close(): void {
      histogram.disable();
    },
  };
}

export function nowMs(): number {
  return performance.now();
}
