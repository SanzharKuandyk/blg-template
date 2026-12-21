import { Result } from "better-result";
import { type DomainError, ValidationError } from "../../shared/errors.ts";
import { clamp, createRng, distSq } from "../../shared/math.ts";
import { SpatialHashGrid } from "../../shared/spatial-hash.ts";
import type { Phase, SeatInfo, StandingEntry } from "../../shared/types.ts";
import {
  BASE_DRONES,
  BASE_ORBS,
  DRONE_RADIUS,
  DRONE_SPEED,
  GAME_CONFIG,
  MAX_DRONES,
  MAX_ORBS,
  ORB_RADIUS,
  PLAYER_ACCEL,
  PLAYER_DRAG,
  PLAYER_MAX_SPEED,
  PLAYER_RADIUS,
  PULSE_COOLDOWN_SEC,
  PULSE_KNOCKBACK,
  PULSE_MAGNET_FORCE,
  PULSE_RADIUS,
  STRESS_WAVE_DRONES,
  STRESS_WAVE_ORBS,
  WORLD_MARGIN,
} from "./config.ts";
import type {
  CraftEntity,
  DroneEntity,
  GameEventKind,
  LanternAction,
  LanternInput,
  LanternState,
  OrbEntity,
} from "./types.ts";

const orbGrid = new SpatialHashGrid<OrbEntity>(128);
const droneGrid = new SpatialHashGrid<DroneEntity>(128);

function pushEvent(
  state: LanternState,
  kind: GameEventKind,
  x: number,
  y: number,
  color: string,
  actorId?: string,
): void {
  state.recentEvents.push({
    id: ++state.nextEventId,
    kind,
    x: Math.round(x),
    y: Math.round(y),
    color,
    ...(actorId !== undefined ? { actorId } : {}),
  });
  if (state.recentEvents.length > 64) {
    state.recentEvents.splice(0, state.recentEvents.length - 64);
  }
}

function spawnOrb(state: LanternState): void {
  if (state.orbs.length >= MAX_ORBS) return;
  const spanX = GAME_CONFIG.worldWidth - WORLD_MARGIN * 2;
  const spanY = GAME_CONFIG.worldHeight - WORLD_MARGIN * 2;
  const gold = state.rng() < 0.12;
  state.orbs.push({
    id: `o${(++state.nextOrbId).toString(36)}`,
    x: WORLD_MARGIN + state.rng() * spanX,
    y: WORLD_MARGIN + state.rng() * spanY,
    vx: 0,
    vy: 0,
    value: gold ? 3 : 1,
    radius: gold ? ORB_RADIUS + 3 : ORB_RADIUS,
  });
}

function spawnDrone(state: LanternState): void {
  if (state.drones.length >= MAX_DRONES) return;
  const spanX = GAME_CONFIG.worldWidth - WORLD_MARGIN * 2;
  const spanY = GAME_CONFIG.worldHeight - WORLD_MARGIN * 2;
  const heading = state.rng() * Math.PI * 2;
  state.drones.push({
    id: `d${(++state.nextDroneId).toString(36)}`,
    x: WORLD_MARGIN + state.rng() * spanX,
    y: WORLD_MARGIN + state.rng() * spanY,
    vx: Math.cos(heading) * DRONE_SPEED,
    vy: Math.sin(heading) * DRONE_SPEED,
    radius: DRONE_RADIUS,
    heading,
    turnTimer: 1 + state.rng() * 2.5,
  });
}

export function createInitialState(seed: number): LanternState {
  const rng = createRng(seed);
  const state: LanternState = {
    seed,
    rng,
    tick: 0,
    nextOrbId: 0,
    nextDroneId: 0,
    nextEventId: 0,
    phase: "lobby",
    crafts: new Map(),
    orbs: [],
    drones: [],
    recentEvents: [],
  };
  for (let i = 0; i < BASE_ORBS; i++) spawnOrb(state);
  for (let i = 0; i < BASE_DRONES; i++) spawnDrone(state);
  return state;
}

export function onPlayerJoin(state: LanternState, seat: SeatInfo, phase: Phase): void {
  state.phase = phase;
  const existing = state.crafts.get(seat.id);
  if (existing) {
    existing.name = seat.name;
    existing.color = seat.color;
    existing.crewId = seat.crewId;
    return;
  }
  // Spawn near the center with gentle random jitter so new arrivals immediately see action.
  const angle = state.rng() * Math.PI * 2;
  const radius = 140 + state.rng() * 360;
  const cx = GAME_CONFIG.worldWidth * 0.5;
  const cy = GAME_CONFIG.worldHeight * 0.5;
  state.crafts.set(seat.id, {
    id: seat.id,
    name: seat.name,
    color: seat.color,
    crewId: seat.crewId,
    x: clamp(cx + Math.cos(angle) * radius, WORLD_MARGIN, GAME_CONFIG.worldWidth - WORLD_MARGIN),
    y: clamp(cy + Math.sin(angle) * radius, WORLD_MARGIN, GAME_CONFIG.worldHeight - WORLD_MARGIN),
    vx: 0,
    vy: 0,
    angle: angle + Math.PI,
    score: 0,
    pulseCooldown: 0,
    bumpTimer: 0,
    isBot: seat.isBot,
    inputX: 0,
    inputY: 0,
    wantPulse: false,
  });
}

export function onPlayerLeave(state: LanternState, seatId: string): void {
  state.crafts.delete(seatId);
}

export function applyInput(state: LanternState, seatId: string, input: LanternInput): void {
  const craft = state.crafts.get(seatId);
  if (!craft) return;
  const mag = Math.hypot(input.mx, input.my);
  if (mag > 1) {
    craft.inputX = input.mx / mag;
    craft.inputY = input.my / mag;
  } else {
    craft.inputX = input.mx;
    craft.inputY = input.my;
  }
  if (input.pulse) {
    craft.wantPulse = true;
  }
}

function triggerPulse(state: LanternState, craft: CraftEntity): boolean {
  if (craft.pulseCooldown > 0) return false;
  craft.pulseCooldown = PULSE_COOLDOWN_SEC;
  pushEvent(state, "pulse", craft.x, craft.y, craft.color, craft.id);

  // Pull nearby orbs toward the craft.
  const nearOrbs = orbGrid.queryRadius(craft.x, craft.y, PULSE_RADIUS);
  for (let i = 0; i < nearOrbs.length; i++) {
    const orb = nearOrbs[i];
    if (!orb) continue;
    const dx = craft.x - orb.x;
    const dy = craft.y - orb.y;
    const d = Math.hypot(dx, dy) || 1;
    orb.vx += (dx / d) * PULSE_MAGNET_FORCE;
    orb.vy += (dy / d) * PULSE_MAGNET_FORCE;
  }

  // Scatter nearby drones outward.
  const nearDrones = droneGrid.queryRadius(craft.x, craft.y, PULSE_RADIUS);
  for (let i = 0; i < nearDrones.length; i++) {
    const drone = nearDrones[i];
    if (!drone) continue;
    const dx = drone.x - craft.x;
    const dy = drone.y - craft.y;
    const d = Math.hypot(dx, dy) || 1;
    drone.vx = (dx / d) * PULSE_KNOCKBACK;
    drone.vy = (dy / d) * PULSE_KNOCKBACK;
    drone.heading = Math.atan2(drone.vy, drone.vx);
  }
  return true;
}

export function applyAction(
  state: LanternState,
  seatId: string,
  action: LanternAction,
): Result<void, DomainError> {
  const craft = state.crafts.get(seatId);
  if (!craft) {
    return Result.err(new ValidationError({ message: "Join the match first." }));
  }
  if (action.type === "pulse") {
    craft.wantPulse = true;
  }
  return Result.ok(undefined);
}

export function applyHostCommand(state: LanternState, command: string): Result<void, DomainError> {
  if (command === "stressWave") {
    for (let i = 0; i < STRESS_WAVE_ORBS; i++) spawnOrb(state);
    for (let i = 0; i < STRESS_WAVE_DRONES; i++) spawnDrone(state);
    return Result.ok(undefined);
  }
  return Result.err(new ValidationError({ message: `Unknown game command: ${command}` }));
}

function keepInsideBounds(
  entity: { x: number; y: number; vx: number; vy: number },
  radius: number,
  bounce = 0.25,
): void {
  const minX = WORLD_MARGIN + radius;
  const maxX = GAME_CONFIG.worldWidth - WORLD_MARGIN - radius;
  const minY = WORLD_MARGIN + radius;
  const maxY = GAME_CONFIG.worldHeight - WORLD_MARGIN - radius;
  if (entity.x < minX) {
    entity.x = minX;
    entity.vx = Math.abs(entity.vx) * bounce;
  } else if (entity.x > maxX) {
    entity.x = maxX;
    entity.vx = -Math.abs(entity.vx) * bounce;
  }
  if (entity.y < minY) {
    entity.y = minY;
    entity.vy = Math.abs(entity.vy) * bounce;
  } else if (entity.y > maxY) {
    entity.y = maxY;
    entity.vy = -Math.abs(entity.vy) * bounce;
  }
}

export function stepSimulation(state: LanternState, dt: number, tick: number): void {
  state.tick = tick;
  const clampedDt = Math.min(dt, 0.05);

  orbGrid.clear();
  for (let i = 0; i < state.orbs.length; i++) {
    const orb = state.orbs[i];
    if (!orb) continue;
    orb.vx *= Math.exp(-3.4 * clampedDt);
    orb.vy *= Math.exp(-3.4 * clampedDt);
    orb.x += orb.vx * clampedDt;
    orb.y += orb.vy * clampedDt;
    keepInsideBounds(orb, orb.radius, 0.6);
    orbGrid.insert(orb);
  }

  droneGrid.clear();
  for (let i = 0; i < state.drones.length; i++) {
    const drone = state.drones[i];
    if (!drone) continue;
    drone.turnTimer -= clampedDt;
    if (drone.turnTimer <= 0) {
      drone.heading += (state.rng() - 0.5) * 2.1;
      drone.turnTimer = 1.2 + state.rng() * 2.6;
    }
    const desiredVx = Math.cos(drone.heading) * DRONE_SPEED;
    const desiredVy = Math.sin(drone.heading) * DRONE_SPEED;
    const blend = Math.min(1, 2.2 * clampedDt);
    drone.vx += (desiredVx - drone.vx) * blend;
    drone.vy += (desiredVy - drone.vy) * blend;
    drone.x += drone.vx * clampedDt;
    drone.y += drone.vy * clampedDt;
    const hitX =
      drone.x < WORLD_MARGIN + drone.radius ||
      drone.x > GAME_CONFIG.worldWidth - WORLD_MARGIN - drone.radius;
    const hitY =
      drone.y < WORLD_MARGIN + drone.radius ||
      drone.y > GAME_CONFIG.worldHeight - WORLD_MARGIN - drone.radius;
    keepInsideBounds(drone, drone.radius, 0.9);
    if (hitX || hitY) {
      drone.heading = Math.atan2(drone.vy, drone.vx);
    }
    droneGrid.insert(drone);
  }

  const collected = new Set<string>();
  const dragFactor = Math.exp(-PLAYER_DRAG * clampedDt);

  for (const craft of state.crafts.values()) {
    craft.pulseCooldown = Math.max(0, craft.pulseCooldown - clampedDt);
    craft.bumpTimer = Math.max(0, craft.bumpTimer - clampedDt);

    if (craft.wantPulse) {
      craft.wantPulse = false;
      triggerPulse(state, craft);
    }

    craft.vx += craft.inputX * PLAYER_ACCEL * clampedDt;
    craft.vy += craft.inputY * PLAYER_ACCEL * clampedDt;
    if (Math.abs(craft.inputX) < 0.01 && Math.abs(craft.inputY) < 0.01) {
      craft.vx *= dragFactor;
      craft.vy *= dragFactor;
    } else {
      // Gentle cross-drag keeps steering crisp with low inertia.
      craft.vx *= Math.exp(-2.8 * clampedDt);
      craft.vy *= Math.exp(-2.8 * clampedDt);
    }

    const speed = Math.hypot(craft.vx, craft.vy);
    if (speed > PLAYER_MAX_SPEED) {
      const s = PLAYER_MAX_SPEED / speed;
      craft.vx *= s;
      craft.vy *= s;
    }
    if (speed > 20) {
      craft.angle = Math.atan2(craft.vy, craft.vx);
    }

    craft.x += craft.vx * clampedDt;
    craft.y += craft.vy * clampedDt;
    keepInsideBounds(craft, PLAYER_RADIUS, 0.25);

    const nearbyOrbs = orbGrid.queryRadius(craft.x, craft.y, PLAYER_RADIUS + ORB_RADIUS + 4);
    for (let i = 0; i < nearbyOrbs.length; i++) {
      const orb = nearbyOrbs[i];
      if (!orb || collected.has(orb.id)) continue;
      collected.add(orb.id);
      craft.score += orb.value;
      pushEvent(state, "pickup", orb.x, orb.y, orb.value > 1 ? "#ffd76a" : "#78f0d4", craft.id);
    }

    if (craft.bumpTimer <= 0) {
      const nearbyDrones = droneGrid.queryRadius(craft.x, craft.y, PLAYER_RADIUS + DRONE_RADIUS);
      for (let i = 0; i < nearbyDrones.length; i++) {
        const drone = nearbyDrones[i];
        if (!drone) continue;
        const limit = PLAYER_RADIUS + drone.radius;
        if (distSq(craft.x, craft.y, drone.x, drone.y) <= limit * limit) {
          const dx = craft.x - drone.x;
          const dy = craft.y - drone.y;
          const d = Math.hypot(dx, dy) || 1;
          craft.vx = (dx / d) * 340;
          craft.vy = (dy / d) * 340;
          craft.bumpTimer = 0.45;
          pushEvent(state, "bump", craft.x, craft.y, "#ff7b7b", craft.id);
          break;
        }
      }
    }
  }

  if (collected.size > 0) {
    state.orbs = state.orbs.filter((orb) => !collected.has(orb.id));
    while (state.orbs.length < BASE_ORBS) {
      spawnOrb(state);
    }
  }
}

export function getStandings(state: LanternState): readonly StandingEntry[] {
  const rows = [...state.crafts.values()]
    .map((c) => ({ id: c.id, label: c.name, color: c.color, score: c.score }))
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));

  return rows.map((row) => ({
    ...row,
    place: 1 + rows.findIndex((other) => other.score === row.score),
  }));
}
