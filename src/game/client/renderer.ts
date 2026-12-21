import { sfx } from "../../client/audio/sfx.ts";
import { localInput } from "../../client/input/input-manager.ts";
import { lobbyRef } from "../../client/network/state.ts";
import type { WorldBuffer } from "../../client/network/world-buffer.ts";
import { Camera2D } from "../../client/render/camera.ts";
import { ChunkCache } from "../../client/render/chunk-cache.ts";
import { EntityInterpolator } from "../../client/render/interpolator.ts";
import type { Renderer, RenderStats } from "../../client/render/types.ts";
import { createRng } from "../../shared/math.ts";
import { ObjectPool } from "../../shared/pool.ts";
import {
  DRONE_RADIUS,
  GAME_CONFIG,
  ORB_RADIUS,
  PLAYER_RADIUS,
  PULSE_RADIUS,
  WORLD_MARGIN,
} from "../shared/config.ts";
import type { GameEvent } from "../shared/types.ts";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Ring {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export class LanternRenderer implements Renderer<WorldBuffer> {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private cssW = 800;
  private cssH = 600;
  private dpr = 1;
  private lastNowMs = 0;
  private readonly mode: "player" | "projector";
  private readonly camera = new Camera2D();
  private readonly interpolator = new EntityInterpolator(260);
  private readonly particles = new ObjectPool<Particle>({
    factory: () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: "#5de4c7" }),
    reset: (p) => {
      p.life = 0;
      p.maxLife = 1;
    },
    initialCapacity: 80,
    maxActive: 220,
  });
  private readonly rings = new ObjectPool<Ring>({
    factory: () => ({
      x: 0,
      y: 0,
      radius: 10,
      maxRadius: 200,
      life: 0,
      maxLife: 0.4,
      color: "#5de4c7",
    }),
    reset: (r) => {
      r.life = 0;
      r.maxLife = 0.4;
    },
    initialCapacity: 12,
    maxActive: 36,
  });

  private readonly chunks = new ChunkCache({
    chunkSize: 512,
    maxChunks: 24,
    painter: (ctx, cx, cy, size) => {
      ctx.fillStyle = "#0e202d";
      ctx.fillRect(0, 0, size, size);

      // Subtle tiled grid for effortless motion reading.
      ctx.strokeStyle = "rgba(116, 178, 198, 0.08)";
      ctx.lineWidth = 1;
      const step = 64;
      for (let i = 0; i <= size; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }

      // Deterministic coastal buoys / starlight speckles per chunk.
      const rng = createRng(((cx + 1) * 73856093) ^ ((cy + 1) * 19349663));
      for (let i = 0; i < 22; i++) {
        const px = rng() * size;
        const py = rng() * size;
        const r = 1 + rng() * 2.2;
        ctx.fillStyle = i % 5 === 0 ? "rgba(93, 228, 199, 0.16)" : "rgba(210, 232, 244, 0.09)";
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle landmark coordinate stamp in chunk corner.
      ctx.fillStyle = "rgba(156, 184, 201, 0.11)";
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.fillText(`${cx * size}, ${cy * size}`, 14, 24);
    },
  });

  constructor(mode: "player" | "projector") {
    this.mode = mode;
  }

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
  }

  resize(cssWidth: number, cssHeight: number, dpr: number): void {
    this.cssW = cssWidth;
    this.cssH = cssHeight;
    this.dpr = dpr;
    if (this.canvas) {
      const targetW = Math.max(1, Math.round(cssWidth * dpr));
      const targetH = Math.max(1, Math.round(cssHeight * dpr));
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
    }
    this.camera.setViewport(cssWidth, cssHeight);
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles.acquire();
      if (!p) break;
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 60 + Math.random() * 140;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = 0.45 + Math.random() * 0.2;
      p.maxLife = p.life;
      p.size = 2.5 + Math.random() * 3;
      p.color = color;
    }
  }

  private processEvent(ev: GameEvent, selfId: string | null): void {
    if (ev.kind === "pickup") {
      this.spawnBurst(ev.x, ev.y, ev.color, 7);
      if (selfId && ev.actorId === selfId) sfx.pickup();
    } else if (ev.kind === "pulse") {
      const ring = this.rings.acquire();
      if (ring) {
        ring.x = ev.x;
        ring.y = ev.y;
        ring.radius = 20;
        ring.maxRadius = PULSE_RADIUS;
        ring.life = 0.36;
        ring.maxLife = 0.36;
        ring.color = ev.color;
      }
      if (selfId && ev.actorId === selfId) {
        this.camera.addShake(4);
        sfx.pulse();
      }
    } else if (ev.kind === "bump") {
      this.spawnBurst(ev.x, ev.y, ev.color, 10);
      if (selfId && ev.actorId === selfId) {
        this.camera.addShake(6);
        sfx.bump();
      }
    }
  }

  render(buffer: WorldBuffer, nowMs: number): RenderStats {
    const start = performance.now();
    const ctx = this.ctx;
    if (!ctx) return { entities: 0, cachedChunks: this.chunks.size, drawMs: 0 };

    const dt =
      this.lastNowMs > 0
        ? Math.min(0.05, Math.max(0.001, (nowMs - this.lastNowMs) / 1000))
        : 1 / 60;
    this.lastNowMs = nowMs;

    // Reset transform & fill background.
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = "#08131c";
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    const snap = buffer.snapshot;
    if (!snap) {
      return { entities: 0, cachedChunks: this.chunks.size, drawMs: performance.now() - start };
    }

    const freshPacket = this.interpolator.beginFrame(buffer.tick, nowMs);
    const activeKeys = new Set<string>();
    const selfId = snap.kind === "player" ? snap.selfId : null;

    // Update camera.
    if (this.mode === "projector") {
      this.camera.fitWorld(GAME_CONFIG.worldWidth, GAME_CONFIG.worldHeight, 32);
    } else {
      const self = selfId ? snap.crafts.find((c) => c[0] === selfId) : undefined;
      let targetX = snap.kind === "player" ? snap.focusX : GAME_CONFIG.worldWidth * 0.5;
      let targetY = snap.kind === "player" ? snap.focusY : GAME_CONFIG.worldHeight * 0.5;
      if (self) {
        const predAge = Math.min(0.12, (nowMs - buffer.receivedAtMs) / 1000);
        targetX = self[1] + self[3] * predAge + localInput.mx * 18;
        targetY = self[2] + self[4] * predAge + localInput.my * 18;
      }
      this.camera.zoom = Math.min(this.cssW, this.cssH) < 520 ? 0.78 : 0.95;
      this.camera.follow(targetX, targetY, dt);
    }
    this.camera.updateShake(dt);
    this.camera.applyTransform(ctx, this.dpr);

    const bounds = this.camera.getVisibleBounds();
    this.chunks.drawVisible(
      ctx,
      bounds.minX,
      bounds.minY,
      bounds.maxX,
      bounds.maxY,
      GAME_CONFIG.worldWidth,
      GAME_CONFIG.worldHeight,
    );

    // Arena boundary glow.
    ctx.strokeStyle = "rgba(93, 228, 199, 0.42)";
    ctx.lineWidth = 4;
    ctx.strokeRect(
      WORLD_MARGIN,
      WORLD_MARGIN,
      GAME_CONFIG.worldWidth - WORLD_MARGIN * 2,
      GAME_CONFIG.worldHeight - WORLD_MARGIN * 2,
    );

    // Process new simulation events once.
    for (let i = 0; i < snap.events.length; i++) {
      const ev = snap.events[i];
      if (!ev || ev.id <= buffer.lastProcessedEventId) continue;
      this.processEvent(ev, selfId);
      buffer.lastProcessedEventId = ev.id;
    }

    // Draw orbs.
    const pulseWave = 0.88 + Math.sin(nowMs * 0.005) * 0.12;
    for (let i = 0; i < snap.orbs.length; i++) {
      const orb = snap.orbs[i];
      if (!orb) continue;
      const [id, ox, oy, value] = orb;
      activeKeys.add(id);
      const pos = this.interpolator.sample(id, ox, oy, 0, freshPacket, nowMs);
      if (
        pos.x < bounds.minX - 30 ||
        pos.x > bounds.maxX + 30 ||
        pos.y < bounds.minY - 30 ||
        pos.y > bounds.maxY + 30
      ) {
        continue;
      }
      const isGold = value > 1;
      const r = (isGold ? ORB_RADIUS + 3 : ORB_RADIUS) * pulseWave;
      ctx.fillStyle = isGold ? "rgba(255, 215, 106, 0.25)" : "rgba(120, 240, 212, 0.2)";
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isGold ? "#ffd76a" : "#78f0d4";
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw drones.
    for (let i = 0; i < snap.drones.length; i++) {
      const drone = snap.drones[i];
      if (!drone) continue;
      const [id, dx, dy, angle] = drone;
      activeKeys.add(id);
      const pos = this.interpolator.sample(id, dx, dy, angle, freshPacket, nowMs);
      if (
        pos.x < bounds.minX - 40 ||
        pos.x > bounds.maxX + 40 ||
        pos.y < bounds.minY - 40 ||
        pos.y > bounds.maxY + 40
      ) {
        continue;
      }
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(pos.angle);
      ctx.fillStyle = "rgba(255, 123, 123, 0.22)";
      ctx.beginPath();
      ctx.arc(0, 0, DRONE_RADIUS + 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff6b6b";
      ctx.beginPath();
      ctx.moveTo(DRONE_RADIUS, 0);
      ctx.lineTo(-DRONE_RADIUS * 0.75, DRONE_RADIUS * 0.78);
      ctx.lineTo(-DRONE_RADIUS * 0.35, 0);
      ctx.lineTo(-DRONE_RADIUS * 0.75, -DRONE_RADIUS * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Update & draw pulse rings.
    for (let i = this.rings.active.length - 1; i >= 0; i--) {
      const ring = this.rings.active[i];
      if (!ring) continue;
      ring.life -= dt;
      if (ring.life <= 0) {
        this.rings.releaseAt(i);
        continue;
      }
      const p = 1 - ring.life / ring.maxLife;
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = 1 - p;
      ctx.lineWidth = 4 * (1 - p * 0.6);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.maxRadius * p, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Resolve player names & colors from the low-frequency lobby roster.
    const roster = new Map(lobbyRef.value?.seats.map((s) => [s.id, s]) ?? []);

    // Draw player crafts.
    for (let i = 0; i < snap.crafts.length; i++) {
      const craft = snap.crafts[i];
      if (!craft) continue;
      const [id, cx, cy, , , angle, , , bumped] = craft;
      const meta = roster.get(id);
      activeKeys.add(id);
      const pos = this.interpolator.sample(id, cx, cy, angle, freshPacket, nowMs);
      const isSelf = selfId === id;

      ctx.save();
      ctx.translate(pos.x, pos.y);
      if (isSelf) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, PLAYER_RADIUS + 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.rotate(pos.angle);
      ctx.fillStyle = bumped === 1 ? "#ff9999" : (meta?.color ?? "#5de4c7");
      ctx.beginPath();
      ctx.moveTo(PLAYER_RADIUS + 4, 0);
      ctx.lineTo(-PLAYER_RADIUS * 0.85, PLAYER_RADIUS * 0.82);
      ctx.lineTo(-PLAYER_RADIUS * 0.45, 0);
      ctx.lineTo(-PLAYER_RADIUS * 0.85, -PLAYER_RADIUS * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Label above craft.
      ctx.font =
        this.mode === "projector"
          ? "700 22px system-ui, sans-serif"
          : "700 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#f3f7fa";
      ctx.fillText(meta?.name ?? id, pos.x, pos.y - PLAYER_RADIUS - 12);
    }

    // Update & draw pooled particles.
    for (let i = this.particles.active.length - 1; i >= 0; i--) {
      const p = this.particles.active[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.releaseAt(i);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    this.interpolator.prune(activeKeys);

    return {
      entities:
        snap.crafts.length + snap.orbs.length + snap.drones.length + this.particles.active.length,
      cachedChunks: this.chunks.size,
      drawMs: performance.now() - start,
    };
  }

  dispose(): void {
    this.chunks.clear();
    this.particles.clear();
    this.rings.clear();
    this.interpolator.reset();
    this.ctx = null;
    this.canvas = null;
  }
}
