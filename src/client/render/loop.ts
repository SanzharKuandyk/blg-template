export interface FrameDeadline {
  next: number;
}

/**
 * Anchored frame cadence scheduler. Prevents WebKit's quantized rAF timestamps
 * from throwing away remainders and skipping alternate 60 Hz frames.
 */
export function frameDue(state: FrameDeadline, time: number, fps: number): boolean {
  const interval = 1000 / fps;
  if (time + 0.8 < state.next) return false;
  state.next = time - state.next > interval ? time + interval : state.next + interval;
  return true;
}

export function startRenderLoop(
  callback: (nowMs: number) => void,
  getTargetFps: () => number,
): () => void {
  let rafId = 0;
  const deadline: FrameDeadline = { next: 0 };

  const step = (now: number): void => {
    if (!document.hidden && frameDue(deadline, now, getTargetFps())) {
      callback(now);
    }
    rafId = requestAnimationFrame(step);
  };

  rafId = requestAnimationFrame(step);
  return () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
}
