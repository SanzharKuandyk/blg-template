import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createConnectionWatchdog } from "../../src/client/network/watchdog.ts";

describe("connection watchdog", () => {
  it("grants grace on suspension/hidden and only reconnects after unanswered probe", () => {
    const wd = createConnectionWatchdog(0);
    assert.equal(wd.poll(1000, false), "wait");
    assert.equal(wd.poll(2000, false), "wait");
    // Past 2500ms silent -> send probe first.
    assert.equal(wd.poll(3000, false), "probe");
    // Keep polling every second so it is NOT treated as a suspended tab.
    for (let t = 4000; t <= 11_000; t += 1000) {
      assert.equal(wd.poll(t, false), "wait");
    }
    assert.equal(wd.poll(12_000, false), "reconnect");

    // Hidden tab clears probe and grants fresh grace.
    assert.equal(wd.poll(13_000, true), "wait");
    assert.equal(wd.poll(14_000, false), "wait");

    // Large poll jump (>2000ms) is treated as suspension and grants grace.
    assert.equal(wd.poll(20_000, false), "wait");

    // Receiving a message resets timers cleanly.
    wd.received(20_500);
    assert.equal(wd.poll(21_000, false), "wait");
  });
});
