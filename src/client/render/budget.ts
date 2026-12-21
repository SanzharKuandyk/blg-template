export interface RenderBudget {
  observeFrame(now: number, hidden: boolean): void;
  resetVisibility(): void;
  readonly compact: boolean;
  readonly targetFps: number;
  readonly maxDpr: number;
}

/**
 * Tracks severe animation-frame stalls (2+ gaps >= 250ms within 15s) across ALL rAF callbacks.
 * Steps down to compact mode (30 FPS, 0.75 DPR) only when stalls repeat, never on one isolated hitch.
 */
export function createRenderBudget(): RenderBudget {
  const stalls: number[] = [];
  let lastCallback = 0;
  let compact = false;

  return {
    observeFrame(now: number, hidden: boolean): void {
      if (hidden) {
        stalls.length = 0;
        lastCallback = now;
        return;
      }
      if (lastCallback > 0) {
        const gap = now - lastCallback;
        if (gap >= 250) {
          stalls.push(now);
        }
      }
      lastCallback = now;

      const cutoff = now - 15_000;
      while (stalls.length > 0 && (stalls[0] ?? 0) < cutoff) {
        stalls.shift();
      }
      if (stalls.length >= 2) {
        compact = true;
      }
    },
    resetVisibility(): void {
      stalls.length = 0;
      lastCallback = 0;
    },
    get compact(): boolean {
      return compact;
    },
    get targetFps(): number {
      return compact ? 30 : 60;
    },
    get maxDpr(): number {
      return compact ? 0.75 : 1.5;
    },
  };
}
