export interface SpatialEntry {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radius?: number;
}

/** O(1) 2D uniform spatial hash grid for neighbor queries and viewport culling. */
export class SpatialHashGrid<T extends SpatialEntry> {
  private readonly cellSize: number;
  private readonly buckets = new Map<number, T[]>();

  constructor(cellSize = 128) {
    this.cellSize = cellSize;
  }

  clear(): void {
    for (const bucket of this.buckets.values()) {
      bucket.length = 0;
    }
  }

  private key(cx: number, cy: number): number {
    // Shift into non-negative 16-bit signed range so integer keys need zero string allocation.
    return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  }

  insert(item: T): void {
    const r = item.radius ?? 0;
    const minX = Math.floor((item.x - r) / this.cellSize);
    const maxX = Math.floor((item.x + r) / this.cellSize);
    const minY = Math.floor((item.y - r) / this.cellSize);
    const maxY = Math.floor((item.y + r) / this.cellSize);
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const k = this.key(cx, cy);
        let bucket = this.buckets.get(k);
        if (!bucket) {
          bucket = [];
          this.buckets.set(k, bucket);
        }
        bucket.push(item);
      }
    }
  }

  queryAABB(minX: number, minY: number, maxX: number, maxY: number, out: T[] = []): T[] {
    const cMinX = Math.floor(minX / this.cellSize);
    const cMaxX = Math.floor(maxX / this.cellSize);
    const cMinY = Math.floor(minY / this.cellSize);
    const cMaxY = Math.floor(maxY / this.cellSize);
    const seen = new Set<string>();

    for (let cy = cMinY; cy <= cMaxY; cy++) {
      for (let cx = cMinX; cx <= cMaxX; cx++) {
        const bucket = this.buckets.get(this.key(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!item || seen.has(item.id)) continue;
          const r = item.radius ?? 0;
          if (item.x + r < minX || item.x - r > maxX || item.y + r < minY || item.y - r > maxY) {
            continue;
          }
          seen.add(item.id);
          out.push(item);
        }
      }
    }
    return out;
  }

  queryRadius(x: number, y: number, radius: number, out: T[] = []): T[] {
    const candidates = this.queryAABB(x - radius, y - radius, x + radius, y + radius);
    for (let i = 0; i < candidates.length; i++) {
      const item = candidates[i];
      if (!item) continue;
      const dx = item.x - x;
      const dy = item.y - y;
      const limit = radius + (item.radius ?? 0);
      if (dx * dx + dy * dy <= limit * limit) {
        out.push(item);
      }
    }
    return out;
  }
}
