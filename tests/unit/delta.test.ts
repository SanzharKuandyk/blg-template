import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyEntityPatch,
  applyMotion,
  diffEntities,
  diffMotion,
  type MotionEntity,
} from "../../src/shared/delta.ts";

describe("delta compression", () => {
  it("packs motion changes with bitmask and round-trips accurately", () => {
    const prev = new Map<string, MotionEntity>([
      ["p1", { id: "p1", x: 10.02, y: 20.01, angle: 1.5 }],
      ["p2", { id: "p2", x: 5, y: 5, angle: 0 }],
    ]);
    const next: MotionEntity[] = [
      { id: "p1", x: 12.34, y: 20.04, angle: 1.5 }, // only x changed after rounding to tenths
      { id: "p3", x: 99.1, y: 88.2, angle: 0.7 }, // newly added
    ];

    const delta = diffMotion(prev, next);
    assert.deepEqual(delta.removed, ["p2"]);
    assert.equal(delta.updates.length, 2);
    assert.deepEqual(delta.updates[0], ["p1", 1, 12.3]);
    assert.deepEqual(delta.updates[1], ["p3", 7, 99.1, 88.2, 0.7]);

    const state = new Map([
      ["p1", { id: "p1", x: 10, y: 20, angle: 1.5 }],
      ["p2", { id: "p2", x: 5, y: 5, angle: 0 }],
    ]);
    applyMotion(state, delta);
    assert.equal(state.has("p2"), false);
    assert.deepEqual(state.get("p1"), { id: "p1", x: 12.3, y: 20, angle: 1.5 });
    assert.deepEqual(state.get("p3"), { id: "p3", x: 99.1, y: 88.2, angle: 0.7 });
  });

  it("diffs and patches generic entity records", () => {
    const before = new Map<string, Record<string, unknown>>([
      ["a", { id: "a", score: 1, name: "Ada" }],
      ["b", { id: "b", score: 2, name: "Lin" }],
    ]);
    const after = [
      { id: "a", score: 3, name: "Ada" },
      { id: "c", score: 0, name: "Kai" },
    ];
    const patch = diffEntities(before, after);
    assert.deepEqual(patch.removed, ["b"]);
    assert.deepEqual(patch.updates, [
      { id: "a", score: 3 },
      { id: "c", score: 0, name: "Kai" },
    ]);

    const target = new Map<string, Record<string, unknown>>([
      ["a", { id: "a", score: 1, name: "Ada" }],
      ["b", { id: "b", score: 2, name: "Lin" }],
    ]);
    applyEntityPatch(target, patch);
    assert.equal(target.has("b"), false);
    assert.deepEqual(target.get("a"), { id: "a", score: 3, name: "Ada" });
    assert.deepEqual(target.get("c"), { id: "c", score: 0, name: "Kai" });
  });
});
