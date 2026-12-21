import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SpatialHashGrid } from "../../src/shared/spatial-hash.ts";

describe("SpatialHashGrid", () => {
  it("finds entities in radius and AABB without duplicates", () => {
    const grid = new SpatialHashGrid<{ id: string; x: number; y: number; radius: number }>(100);
    grid.insert({ id: "a", x: 100, y: 100, radius: 30 }); // spans multiple cells
    grid.insert({ id: "b", x: 140, y: 100, radius: 10 });
    grid.insert({ id: "c", x: 800, y: 800, radius: 10 });

    const aabb = grid.queryAABB(0, 0, 200, 200);
    assert.deepEqual(aabb.map((e) => e.id).sort(), ["a", "b"]);

    const near = grid.queryRadius(100, 100, 35);
    assert.deepEqual(near.map((e) => e.id).sort(), ["a", "b"]);

    const far = grid.queryRadius(800, 800, 20);
    assert.deepEqual(
      far.map((e) => e.id),
      ["c"],
    );

    grid.clear();
    assert.equal(grid.queryAABB(0, 0, 1000, 1000).length, 0);
  });
});
