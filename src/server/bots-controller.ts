import type { LobbySnapshot } from "../shared/types.ts";
import type { RoomService } from "./room-service.ts";

export interface BotsController {
  spawn(count: number): LobbySnapshot;
  clear(): LobbySnapshot;
  count(): number;
}

export function createBotsController<TState, TInput, TAction, TPlayerSnap, TProjSnap>(
  service: RoomService<TState, TInput, TAction, TPlayerSnap, TProjSnap>,
): BotsController {
  return {
    spawn: (count: number) => service.spawnBots(count),
    clear: () => service.clearBots(),
    count: () => [...service.room.seatsById.values()].filter((s) => s.isBot).length,
  };
}
