import { reactive } from "vue";

export const perfEnabled =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("perf") === "1";

export const perfStats = reactive({
  fps: 0,
  frameGapMaxMs: 0,
  taskLagMaxMs: 0,
  drawMs: 0,
  snapshotAgeMs: 0,
  entities: 0,
  chunks: 0,
  dpr: 1,
  compact: false,
  contextLost: 0,
  recording: false,
});

interface Sample {
  t: number;
  frameGapMs: number;
  drawMs: number;
  snapshotAgeMs: number;
  entities: number;
}

const samples: Sample[] = [];
let recordUntil = 0;

export function recordPerfSample(
  frameGapMs: number,
  drawMs: number,
  snapshotAgeMs: number,
  entities: number,
): void {
  if (!perfEnabled) return;
  perfStats.frameGapMaxMs = Math.max(perfStats.frameGapMaxMs, Math.round(frameGapMs));
  perfStats.drawMs = Math.round(drawMs * 10) / 10;
  perfStats.snapshotAgeMs = Math.round(snapshotAgeMs);
  perfStats.entities = entities;
  if (perfStats.recording) {
    const now = performance.now();
    samples.push({ t: Math.round(now), frameGapMs, drawMs, snapshotAgeMs, entities });
    if (now >= recordUntil) {
      perfStats.recording = false;
    }
  }
}

export function startPerfRecording(): void {
  samples.length = 0;
  perfStats.frameGapMaxMs = 0;
  perfStats.taskLagMaxMs = 0;
  perfStats.recording = true;
  recordUntil = performance.now() + 20_000;
}

export function exportPerfReport(): string {
  return JSON.stringify(
    {
      capturedAt: new Date().toISOString(),
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        dpr: window.devicePixelRatio,
      },
      userAgent: navigator.userAgent,
      summary: { ...perfStats },
      samples,
    },
    null,
    2,
  );
}
