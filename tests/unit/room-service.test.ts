import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeGame } from "../../src/game/shared/index.ts";
import { RoomService } from "../../src/server/room-service.ts";
import { createMemoryRoomStore } from "../../src/server/room-store.ts";

function makeService() {
  return new RoomService(activeGame, createMemoryRoomStore("epoch-1"), {
    onLobbyChanged: () => undefined,
    onReset: () => undefined,
    onSeatKicked: () => undefined,
    getJoinUrl: () => "http://127.0.0.1:3000",
    isSeatConnected: () => true,
  });
}

describe("RoomService", () => {
  it("supports join, late-join during active match, cookie resume, and idempotent receipts", () => {
    const svc = makeService();
    const first = svc.joinOrResumeSeat({ name: "Ada" });
    assert.equal(first.status, "ok");
    if (first.status !== "ok") return;
    assert.equal(first.value.isNew, true);

    const resumed = svc.joinOrResumeSeat({ name: "Ada Lovelace" }, first.value.seat.token);
    assert.equal(resumed.status, "ok");
    if (resumed.status !== "ok") return;
    assert.equal(resumed.value.isNew, false);
    assert.equal(resumed.value.seat.id, first.value.seat.id);

    const started = svc.applyHostCommand("start");
    assert.equal(started.status, "ok");

    // Missing student arrives mid-match — late-join succeeds seamlessly.
    const late = svc.joinOrResumeSeat({ name: "Grace" });
    assert.equal(late.status, "ok");

    // Results phase blocks new joins until host resets.
    svc.applyHostCommand("results");
    const blocked = svc.joinOrResumeSeat({ name: "Late" });
    assert.equal(blocked.status, "error");
    if (blocked.status === "error") {
      assert.equal(blocked.error._tag, "InvalidPhaseError");
    }

    // Duplicate commandId returns cached receipt.
    const ack1 = svc.runWithReceipt(first.value.seat, "cmd-1", "epoch-1", () =>
      svc.setRole(first.value.seat.id, "beacon").map(() => undefined),
    );
    const ack2 = svc.runWithReceipt(first.value.seat, "cmd-1", "epoch-1", () => {
      throw new Error("Should have returned cached receipt");
    });
    assert.deepEqual(ack1, ack2);
  });
});
