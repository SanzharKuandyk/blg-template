import { reactive, shallowRef } from "vue";
import type { GameConfigWire, HudSummary, LobbySnapshot, PeerRole } from "../../shared/types.ts";

export type SocketStatus = "idle" | "connecting" | "connected" | "reconnecting" | "superseded";

export interface ToastItem {
  readonly id: number;
  readonly message: string;
  readonly tone: "info" | "error";
}

export const connectionState = reactive({
  status: "idle" as SocketStatus,
  role: "player" as PeerRole,
  seatId: null as string | null,
  epoch: "",
  lastError: "",
  needsJoin: false,
  rttMs: 0,
});

export const gameConfigRef = shallowRef<GameConfigWire | null>(null);
export const lobbyRef = shallowRef<LobbySnapshot | null>(null);
export const hudRef = shallowRef<HudSummary>({
  primaryLabel: "Score",
  primaryValue: "0",
});
export const toastsRef = shallowRef<ToastItem[]>([]);

let nextToastId = 0;

export function pushToast(message: string, tone: "info" | "error" = "error"): void {
  const id = ++nextToastId;
  toastsRef.value = [...toastsRef.value.slice(-3), { id, message, tone }];
  setTimeout(() => {
    toastsRef.value = toastsRef.value.filter((t) => t.id !== id);
  }, 3800);
}
