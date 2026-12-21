import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { driveBot } from "../../src/game/shared/bots.ts";
import {
  BASE_DRONES,
  BASE_ORBS,
  STRESS_WAVE_DRONES,
  STRESS_WAVE_ORBS,
} from "../../src/game/shared/config.ts";
import { activeGame } from "../../src/game/shared/index.ts";

describe("Lantern Drift simulation", () => {
  it("steps deterministically from the same seed", () => {
    const a = activeGame.createInitialState(42);
    const b = activeGame.createInitialState(42);
    const seat = {
      id: "p1",
      name: "Ada",
      color: "#5de4c7",
      crewId: "c1",
      crewName: "Ada",
      roleId: "scout",
      isBot: false,
    };
    activeGame.onPlayerJoin(a, seat, "playing");
    activeGame.onPlayerJoin(b, seat, "playing");
    activeGame.applyInput(a, "p1", { mx: 1, my: 0.2, pulse: true });
    activeGame.applyInput(b, "p1", { mx: 1, my: 0.2, pulse: true });

    for (let t = 1; t <= 30; t++) {
      activeGame.step(a, 1 / 30, t);
      activeGame.step(b, 1 / 30, t);
    }

    assert.deepEqual(a.crafts.get("p1"), b.crafts.get("p1"));
    assert.deepEqual(a.orbs, b.orbs);
  });

  it("supports late-join, stress waves, culling, and bot driving", () => {
    const state = activeGame.createInitialState(99);
    assert.equal(state.orbs.length, BASE_ORBS);
    assert.equal(state.drones.length, BASE_DRONES);

    activeGame.onPlayerJoin(
      state,
      {
        id: "p1",
        name: "Late",
        color: "#ffcf70",
        crewId: "c1",
        crewName: "Late",
        roleId: "beacon",
        isBot: true,
      },
      "playing",
    );

    const res = activeGame.applyHostCommand?.(state, "stressWave");
    assert.ok(res && res.status === "ok");
    assert.equal(state.orbs.length, BASE_ORBS + STRESS_WAVE_ORBS);
    assert.equal(state.drones.length, BASE_DRONES + STRESS_WAVE_DRONES);

    const botInput = driveBot(state, "p1", 10);
    assert.ok(Math.hypot(botInput.mx, botInput.my) <= 1.001);
    activeGame.applyInput(state, "p1", botInput);
    activeGame.step(state, 1 / 30, 1);

    const playerView = activeGame.projectForPlayer(state, "p1");
    assert.equal(playerView.kind, "player");
    assert.equal(playerView.selfId, "p1");
    assert.ok(playerView.orbs.length <= state.orbs.length);

    const projectorView = activeGame.projectForProjector(state);
    assert.equal(projectorView.kind, "projector");
    assert.equal(projectorView.orbs.length, state.orbs.length);
  });
});
