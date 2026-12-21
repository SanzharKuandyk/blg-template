import { distSq } from "../../shared/math.ts";
import { PULSE_RADIUS } from "./config.ts";
import type { LanternInput, LanternState } from "./types.ts";

/** Simple AI driver for `/dev` Playground bots and load testing. */
export function driveBot(state: LanternState, seatId: string, tick: number): LanternInput {
  const craft = state.crafts.get(seatId);
  if (!craft) return { mx: 0, my: 0 };

  let bestX = craft.x + Math.cos(tick * 0.05 + craft.x * 0.01) * 100;
  let bestY = craft.y + Math.sin(tick * 0.05 + craft.y * 0.01) * 100;
  let bestDist = Number.POSITIVE_INFINITY;

  for (let i = 0; i < state.orbs.length; i++) {
    const orb = state.orbs[i];
    if (!orb) continue;
    const d = distSq(craft.x, craft.y, orb.x, orb.y) / (orb.value * orb.value);
    if (d < bestDist) {
      bestDist = d;
      bestX = orb.x;
      bestY = orb.y;
    }
  }

  let dangerNearby = false;
  const pulseLimitSq = (PULSE_RADIUS * 0.72) ** 2;
  for (let i = 0; i < state.drones.length; i++) {
    const drone = state.drones[i];
    if (!drone) continue;
    if (distSq(craft.x, craft.y, drone.x, drone.y) < pulseLimitSq) {
      dangerNearby = true;
      break;
    }
  }

  const dx = bestX - craft.x;
  const dy = bestY - craft.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    mx: dx / len,
    my: dy / len,
    pulse: dangerNearby && craft.pulseCooldown <= 0,
  };
}
