interface MotionEntry {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  angle: number;
  startMs: number;
  durationMs: number;
}

/** Adaptive entity interpolator with teleport snap threshold. */
export class EntityInterpolator {
  private readonly entries = new Map<string, MotionEntry>();
  private lastPacketTick = -1;
  private lastPacketAt = 0;
  private durationMs = 100;
  private readonly snapDist: number;

  constructor(snapDist = 220) {
    this.snapDist = snapDist;
  }

  reset(): void {
    this.entries.clear();
    this.lastPacketTick = -1;
  }

  beginFrame(tick: number, nowMs: number): boolean {
    if (tick === this.lastPacketTick) return false;
    this.durationMs =
      this.lastPacketTick < 0 ? 100 : Math.max(50, Math.min(160, nowMs - this.lastPacketAt));
    this.lastPacketTick = tick;
    this.lastPacketAt = nowMs;
    return true;
  }

  sample(
    key: string,
    targetX: number,
    targetY: number,
    angle: number,
    freshPacket: boolean,
    nowMs: number,
  ): { x: number; y: number; angle: number } {
    let entry = this.entries.get(key);
    if (!entry) {
      entry = {
        fromX: targetX,
        fromY: targetY,
        toX: targetX,
        toY: targetY,
        angle,
        startMs: nowMs,
        durationMs: this.durationMs,
      };
      this.entries.set(key, entry);
      return { x: targetX, y: targetY, angle };
    }

    if (freshPacket) {
      const t = Math.max(0, Math.min(1, (nowMs - entry.startMs) / entry.durationMs));
      const curX = entry.fromX + (entry.toX - entry.fromX) * t;
      const curY = entry.fromY + (entry.toY - entry.fromY) * t;
      const jump = Math.hypot(targetX - curX, targetY - curY);
      entry.fromX = jump > this.snapDist ? targetX : curX;
      entry.fromY = jump > this.snapDist ? targetY : curY;
      entry.toX = targetX;
      entry.toY = targetY;
      entry.angle = angle;
      entry.startMs = nowMs;
      entry.durationMs = this.durationMs;
    }

    const alpha = Math.max(0, Math.min(1, (nowMs - entry.startMs) / entry.durationMs));
    return {
      x: entry.fromX + (entry.toX - entry.fromX) * alpha,
      y: entry.fromY + (entry.toY - entry.fromY) * alpha,
      angle: entry.angle,
    };
  }

  prune(activeKeys: ReadonlySet<string>): void {
    for (const key of this.entries.keys()) {
      if (!activeKeys.has(key)) this.entries.delete(key);
    }
  }
}
