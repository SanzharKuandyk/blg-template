import type { AckMessage } from "../shared/protocol.ts";
import type { Phase } from "../shared/types.ts";

export interface StoredSeat {
  readonly id: string;
  readonly token: string;
  name: string;
  color: string;
  crewId: string;
  roleId: string;
  isBot: boolean;
  generation: number;
  readonly receipts: Map<string, AckMessage>;
}

export interface StoredCrew {
  readonly id: string;
  name: string;
}

export interface RoomData {
  epoch: string;
  rosterRevision: number;
  phase: Phase;
  paused: boolean;
  pauseReason: string;
  elapsedSec: number;
  tick: number;
  readonly seatsByToken: Map<string, StoredSeat>;
  readonly seatsById: Map<string, StoredSeat>;
  readonly crews: Map<string, StoredCrew>;
}

/**
 * Storage seam for rooms. Defaults to fast in-memory Maps.
 * Optional `node:sqlite` Worker adapter can implement this interface without touching game code.
 */
export interface RoomStore {
  getRoom(): RoomData;
  resetRoom(epoch: string): RoomData;
  flush?(): Promise<void>;
}

export function createMemoryRoomStore(initialEpoch: string): RoomStore {
  let room: RoomData = {
    epoch: initialEpoch,
    rosterRevision: 1,
    phase: "lobby",
    paused: false,
    pauseReason: "",
    elapsedSec: 0,
    tick: 0,
    seatsByToken: new Map(),
    seatsById: new Map(),
    crews: new Map(),
  };

  return {
    getRoom: () => room,
    resetRoom(epoch: string): RoomData {
      room = {
        epoch,
        rosterRevision: 1,
        phase: "lobby",
        paused: false,
        pauseReason: "",
        elapsedSec: 0,
        tick: 0,
        seatsByToken: new Map(),
        seatsById: new Map(),
        crews: new Map(),
      };
      return room;
    },
  };
}
