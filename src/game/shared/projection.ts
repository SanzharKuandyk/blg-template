import { roundTenth } from "../../shared/math.ts";
import {
  GAME_CONFIG,
  INTEREST_HALF_H,
  INTEREST_HALF_W,
  MAX_EVENTS_PER_SNAPSHOT,
} from "./config.ts";
import { getStandings } from "./simulation.ts";
import type {
  CraftEntity,
  CraftWireTuple,
  DroneWireTuple,
  LanternState,
  OrbWireTuple,
  PlayerWorldSnapshot,
  ProjectorWorldSnapshot,
} from "./types.ts";

function toCraftTuple(c: CraftEntity): CraftWireTuple {
  return [
    c.id,
    roundTenth(c.x),
    roundTenth(c.y),
    Math.round(c.vx),
    Math.round(c.vy),
    Math.round(c.angle * 100) / 100,
    c.score,
    Math.round(c.pulseCooldown * 10) / 10,
    c.bumpTimer > 0 ? 1 : 0,
  ];
}

export function projectForPlayer(state: LanternState, seatId: string | null): PlayerWorldSnapshot {
  const self = seatId !== null ? state.crafts.get(seatId) : undefined;
  const focusX = self ? self.x : GAME_CONFIG.worldWidth * 0.5;
  const focusY = self ? self.y : GAME_CONFIG.worldHeight * 0.5;
  const minX = focusX - INTEREST_HALF_W;
  const maxX = focusX + INTEREST_HALF_W;
  const minY = focusY - INTEREST_HALF_H;
  const maxY = focusY + INTEREST_HALF_H;

  const crafts: CraftWireTuple[] = [];
  for (const c of state.crafts.values()) {
    if (c.id === seatId || (c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY)) {
      crafts.push(toCraftTuple(c));
    }
  }

  const orbs: OrbWireTuple[] = [];
  for (let i = 0; i < state.orbs.length; i++) {
    const o = state.orbs[i];
    if (!o) continue;
    if (o.x >= minX && o.x <= maxX && o.y >= minY && o.y <= maxY) {
      orbs.push([o.id, roundTenth(o.x), roundTenth(o.y), o.value]);
    }
  }

  const drones: DroneWireTuple[] = [];
  for (let i = 0; i < state.drones.length; i++) {
    const d = state.drones[i];
    if (!d) continue;
    if (d.x >= minX && d.x <= maxX && d.y >= minY && d.y <= maxY) {
      drones.push([d.id, roundTenth(d.x), roundTenth(d.y), Math.round(d.heading * 100) / 100]);
    }
  }

  const events = state.recentEvents
    .filter((e) => e.x >= minX && e.x <= maxX && e.y >= minY && e.y <= maxY)
    .slice(-MAX_EVENTS_PER_SNAPSHOT);

  const standings = getStandings(state);
  const myPlace = self ? (standings.find((s) => s.id === self.id)?.place ?? 0) : 0;

  return {
    kind: "player",
    selfId: seatId,
    focusX: roundTenth(focusX),
    focusY: roundTenth(focusY),
    crafts,
    orbs,
    drones,
    events,
    orbTotal: state.orbs.length,
    droneTotal: state.drones.length,
    topPlace: myPlace,
    playerTotal: state.crafts.size,
  };
}

export function projectForProjector(state: LanternState): ProjectorWorldSnapshot {
  const crafts: CraftWireTuple[] = [];
  for (const c of state.crafts.values()) {
    crafts.push(toCraftTuple(c));
  }
  const orbs: OrbWireTuple[] = state.orbs.map((o) => [
    o.id,
    roundTenth(o.x),
    roundTenth(o.y),
    o.value,
  ]);
  const drones: DroneWireTuple[] = state.drones.map((d) => [
    d.id,
    roundTenth(d.x),
    roundTenth(d.y),
    Math.round(d.heading * 100) / 100,
  ]);
  return {
    kind: "projector",
    crafts,
    orbs,
    drones,
    events: state.recentEvents.slice(-MAX_EVENTS_PER_SNAPSHOT),
    orbTotal: state.orbs.length,
    droneTotal: state.drones.length,
  };
}
