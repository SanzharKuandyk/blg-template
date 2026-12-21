import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRenderBudget } from "../../src/client/render/budget.ts";

describe("RenderBudget", () => {
  it("triggers compact mode only after 2 severe stalls within 15 seconds", () => {
    const budget = createRenderBudget();
    assert.equal(budget.compact, false);
    assert.equal(budget.targetFps, 60);

    budget.observeFrame(100, false);
    budget.observeFrame(420, false); // 1st stall (320ms)
    assert.equal(budget.compact, false);

    budget.observeFrame(436, false);
    budget.observeFrame(800, false); // 2nd stall (364ms) within 15s
    assert.equal(budget.compact, true);
    assert.equal(budget.targetFps, 30);
    assert.equal(budget.maxDpr, 0.75);
  });

  it("ignores stalls while hidden and resets cleanly on visibility change", () => {
    const budget = createRenderBudget();
    budget.observeFrame(100, false);
    budget.observeFrame(500, true);
    budget.observeFrame(1000, false);
    assert.equal(budget.compact, false);
  });
});
