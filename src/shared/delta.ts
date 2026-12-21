import { roundTenth } from "./math.ts";

export interface MotionEntity {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly angle?: number;
}

/** Packed motion tuple: [id, bitmask, x?, y?, angle?]. */
export type MotionTuple = readonly [string, number, ...number[]];

export interface MotionDelta {
  readonly updates: readonly MotionTuple[];
  readonly removed: readonly string[];
}

const BIT_X = 1 << 0;
const BIT_Y = 1 << 1;
const BIT_ANGLE = 1 << 2;

export function diffMotion<T extends MotionEntity>(
  prev: ReadonlyMap<string, T>,
  next: readonly T[],
): MotionDelta {
  const seen = new Set<string>();
  const updates: MotionTuple[] = [];

  for (let i = 0; i < next.length; i++) {
    const curr = next[i];
    if (!curr) continue;
    seen.add(curr.id);
    const old = prev.get(curr.id);
    const x = roundTenth(curr.x);
    const y = roundTenth(curr.y);
    const angle = curr.angle !== undefined ? roundTenth(curr.angle) : undefined;

    let mask = 0;
    const values: number[] = [];
    if (!old || roundTenth(old.x) !== x) {
      mask |= BIT_X;
      values.push(x);
    }
    if (!old || roundTenth(old.y) !== y) {
      mask |= BIT_Y;
      values.push(y);
    }
    if (
      angle !== undefined &&
      (!old || old.angle === undefined || roundTenth(old.angle) !== angle)
    ) {
      mask |= BIT_ANGLE;
      values.push(angle);
    }
    if (mask !== 0) {
      updates.push([curr.id, mask, ...values]);
    }
  }

  const removed: string[] = [];
  for (const id of prev.keys()) {
    if (!seen.has(id)) {
      removed.push(id);
    }
  }

  return { updates, removed };
}

export function applyMotion(
  target: Map<string, { id: string; x: number; y: number; angle: number }>,
  delta: MotionDelta,
): void {
  for (let i = 0; i < delta.removed.length; i++) {
    const id = delta.removed[i];
    if (id !== undefined) target.delete(id);
  }
  for (let i = 0; i < delta.updates.length; i++) {
    const row = delta.updates[i];
    if (!row) continue;
    const id = row[0];
    const mask = row[1];
    let cursor = 2;
    let entry = target.get(id);
    if (!entry) {
      entry = { id, x: 0, y: 0, angle: 0 };
      target.set(id, entry);
    }
    if ((mask & BIT_X) !== 0) {
      const x = row[cursor++];
      if (typeof x === "number") entry.x = x;
    }
    if ((mask & BIT_Y) !== 0) {
      const y = row[cursor++];
      if (typeof y === "number") entry.y = y;
    }
    if ((mask & BIT_ANGLE) !== 0) {
      const angle = row[cursor++];
      if (typeof angle === "number") entry.angle = angle;
    }
  }
}

export interface GenericEntity {
  readonly id: string;
  readonly [key: string]: unknown;
}

export interface EntityPatch {
  readonly updates: readonly Record<string, unknown>[];
  readonly removed: readonly string[];
}

function shallowValueEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") {
    return roundTenth(a) === roundTenth(b);
  }
  return false;
}

export function diffEntities(
  before: ReadonlyMap<string, Record<string, unknown>>,
  after: readonly Record<string, unknown>[],
): EntityPatch {
  const seen = new Set<string>();
  const updates: Record<string, unknown>[] = [];

  for (let i = 0; i < after.length; i++) {
    const entity = after[i];
    if (!entity || typeof entity["id"] !== "string") continue;
    const id = entity["id"];
    seen.add(id);
    const prev = before.get(id);
    if (!prev) {
      updates.push(entity);
      continue;
    }
    let changed = false;
    const patch: Record<string, unknown> = { id };
    for (const [key, value] of Object.entries(entity)) {
      if (key === "id") continue;
      if (!shallowValueEqual(prev[key], value)) {
        patch[key] = value;
        changed = true;
      }
    }
    if (changed) {
      updates.push(patch);
    }
  }

  const removed: string[] = [];
  for (const id of before.keys()) {
    if (!seen.has(id)) {
      removed.push(id);
    }
  }
  return { updates, removed };
}

export function applyEntityPatch(
  target: Map<string, Record<string, unknown>>,
  patch: EntityPatch,
): void {
  for (let i = 0; i < patch.removed.length; i++) {
    const id = patch.removed[i];
    if (id !== undefined) target.delete(id);
  }
  for (let i = 0; i < patch.updates.length; i++) {
    const update = patch.updates[i];
    if (!update || typeof update["id"] !== "string") continue;
    const id = update["id"];
    const existing = target.get(id);
    if (!existing) {
      target.set(id, { ...update });
    } else {
      Object.assign(existing, update);
    }
  }
}
