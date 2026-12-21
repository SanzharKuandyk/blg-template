export type ChunkSurface = OffscreenCanvas | HTMLCanvasElement;

/** LRU offscreen chunk cache so large continuous worlds blit in 2-6 drawImage calls per frame. */
export class ChunkCache {
  readonly chunkSize: number;
  private readonly maxChunks: number;
  private readonly cache = new Map<string, ChunkSurface>();
  private readonly painter: (
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    chunkX: number,
    chunkY: number,
    size: number,
  ) => void;

  constructor(options: {
    chunkSize?: number;
    maxChunks?: number;
    painter: (
      ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
      chunkX: number,
      chunkY: number,
      size: number,
    ) => void;
  }) {
    this.chunkSize = options.chunkSize ?? 512;
    this.maxChunks = options.maxChunks ?? 24;
    this.painter = options.painter;
  }

  private getOrCreate(cx: number, cy: number): ChunkSurface {
    const key = `${cx},${cy}`;
    const existing = this.cache.get(key);
    if (existing) {
      this.cache.delete(key);
      this.cache.set(key, existing);
      return existing;
    }

    const surface: ChunkSurface =
      typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(this.chunkSize, this.chunkSize)
        : Object.assign(document.createElement("canvas"), {
            width: this.chunkSize,
            height: this.chunkSize,
          });
    const ctx = surface.getContext("2d") as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (ctx) {
      this.painter(ctx, cx, cy, this.chunkSize);
    }

    this.cache.set(key, surface);
    if (this.cache.size > this.maxChunks) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    return surface;
  }

  drawVisible(
    ctx: CanvasRenderingContext2D,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    worldWidth: number,
    worldHeight: number,
  ): number {
    const cMinX = Math.max(0, Math.floor(minX / this.chunkSize));
    const cMaxX = Math.min(
      Math.floor((worldWidth - 1) / this.chunkSize),
      Math.floor(maxX / this.chunkSize),
    );
    const cMinY = Math.max(0, Math.floor(minY / this.chunkSize));
    const cMaxY = Math.min(
      Math.floor((worldHeight - 1) / this.chunkSize),
      Math.floor(maxY / this.chunkSize),
    );

    let drawn = 0;
    for (let cy = cMinY; cy <= cMaxY; cy++) {
      for (let cx = cMinX; cx <= cMaxX; cx++) {
        const chunk = this.getOrCreate(cx, cy);
        ctx.drawImage(chunk, cx * this.chunkSize, cy * this.chunkSize);
        drawn++;
      }
    }
    return drawn;
  }

  get size(): number {
    return this.cache.size;
  }

  clear(): void {
    this.cache.clear();
  }
}
