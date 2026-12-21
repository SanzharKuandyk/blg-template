export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  shake: number;
}

export class Camera2D {
  x = 1200;
  y = 1200;
  zoom = 1;
  shake = 0;
  private width = 800;
  private height = 600;
  private readonly reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

  setViewport(cssWidth: number, cssHeight: number): void {
    this.width = cssWidth;
    this.height = cssHeight;
  }

  follow(targetX: number, targetY: number, dt: number): void {
    const t = Math.min(1, 1 - Math.exp(-8.5 * dt));
    this.x += (targetX - this.x) * t;
    this.y += (targetY - this.y) * t;
  }

  fitWorld(worldWidth: number, worldHeight: number, padding = 36): void {
    const scaleX = Math.max(100, this.width - padding * 2) / worldWidth;
    const scaleY = Math.max(100, this.height - padding * 2) / worldHeight;
    this.zoom = Math.min(scaleX, scaleY);
    this.x = worldWidth * 0.5;
    this.y = worldHeight * 0.5;
  }

  addShake(amount: number): void {
    if (this.reducedMotion) return;
    this.shake = Math.min(12, Math.max(this.shake, amount));
  }

  updateShake(dt: number): void {
    if (this.shake > 0.1) {
      this.shake *= Math.exp(-14 * dt);
    } else {
      this.shake = 0;
    }
  }

  applyTransform(ctx: CanvasRenderingContext2D, dpr: number): void {
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
    ctx.setTransform(
      dpr * this.zoom,
      0,
      0,
      dpr * this.zoom,
      dpr * (this.width * 0.5 + sx - this.x * this.zoom),
      dpr * (this.height * 0.5 + sy - this.y * this.zoom),
    );
  }

  getVisibleBounds(): { minX: number; minY: number; maxX: number; maxY: number } {
    const halfW = (this.width * 0.5) / this.zoom;
    const halfH = (this.height * 0.5) / this.zoom;
    return {
      minX: this.x - halfW,
      minY: this.y - halfH,
      maxX: this.x + halfW,
      maxY: this.y + halfH,
    };
  }
}
