import { extractHudSummary } from "../../game/client/hud.ts";
import type { LanternWorldSnapshot } from "../../game/shared/types.ts";
import { WS_CLOSE_RESET, WS_CLOSE_SUPERSEDED } from "../../shared/constants.ts";
import type { ServerMessage } from "../../shared/protocol.ts";
import type { PeerRole } from "../../shared/types.ts";
import { connectionState, gameConfigRef, hudRef, lobbyRef, pushToast } from "./state.ts";
import { createConnectionWatchdog } from "./watchdog.ts";
import { resetWorldBuffer, worldBuffer } from "./world-buffer.ts";

let socket: WebSocket | null = null;
let currentRole: PeerRole = "player";
let reconnectAttempt = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let watchdogTimer: ReturnType<typeof setInterval> | null = null;
let closedByUser = false;
let lastHudPushMs = 0;
let lastHudSig = "";
const watchdog = createConnectionWatchdog(performance.now());

function buildWsUrl(role: PeerRole): string {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws?role=${encodeURIComponent(role)}`;
}

function clearTimers(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (watchdogTimer) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

function sendJson(payload: unknown): void {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function scheduleReconnect(): void {
  if (closedByUser || connectionState.status === "superseded" || connectionState.needsJoin) return;
  if (reconnectTimer) return;
  if (!navigator.onLine) return;

  connectionState.status = "reconnecting";
  const base = Math.min(4000, 300 * 1.6 ** reconnectAttempt);
  const jitter = 0.8 + Math.random() * 0.4;
  reconnectAttempt++;
  reconnectTimer = setTimeout(
    () => {
      reconnectTimer = null;
      openSocket(currentRole);
    },
    Math.round(base * jitter),
  );
}

function handleMessage(raw: string): void {
  const now = performance.now();
  watchdog.received(now);
  let msg: ServerMessage<LanternWorldSnapshot>;
  try {
    msg = JSON.parse(raw) as ServerMessage<LanternWorldSnapshot>;
  } catch {
    return;
  }

  switch (msg.type) {
    case "welcome":
      reconnectAttempt = 0;
      connectionState.status = "connected";
      connectionState.role = msg.role;
      connectionState.seatId = msg.seatId;
      connectionState.epoch = msg.epoch;
      connectionState.needsJoin = false;
      gameConfigRef.value = msg.game;
      lobbyRef.value = msg.lobby;
      worldBuffer.phase = msg.lobby.phase;
      worldBuffer.paused = msg.lobby.paused;
      worldBuffer.timeRemainingSec = msg.lobby.timeRemainingSec;
      return;
    case "lobby":
      lobbyRef.value = msg.lobby;
      worldBuffer.phase = msg.lobby.phase;
      worldBuffer.paused = msg.lobby.paused;
      worldBuffer.timeRemainingSec = msg.lobby.timeRemainingSec;
      return;
    case "world":
      worldBuffer.prevReceivedAtMs = worldBuffer.receivedAtMs || now;
      worldBuffer.receivedAtMs = now;
      worldBuffer.tick = msg.tick;
      worldBuffer.seq = msg.seq;
      worldBuffer.phase = msg.phase;
      worldBuffer.paused = msg.paused;
      worldBuffer.timeRemainingSec = msg.timeRemainingSec;
      worldBuffer.snapshot = msg.world;
      if (msg.inputReset) {
        worldBuffer.inputResetVersion++;
      }
      // Throttle reactive Vue HUD updates to <= 6 Hz or on discrete change.
      if (now - lastHudPushMs >= 160) {
        const nextHud = extractHudSummary(msg.world);
        const sig = `${nextHud.primaryValue}|${nextHud.secondaryValue ?? ""}|${nextHud.place ?? ""}`;
        if (sig !== lastHudSig) {
          lastHudSig = sig;
          hudRef.value = nextHud;
        }
        lastHudPushMs = now;
      }
      return;
    case "pong":
      connectionState.rttMs = Math.max(0, Math.round(performance.now() - msg.t));
      return;
    case "ack":
      if (!msg.ok && msg.error) {
        pushToast(msg.error.message, "error");
      }
      return;
    case "reset":
      resetWorldBuffer();
      connectionState.epoch = msg.epoch;
      lobbyRef.value = msg.lobby;
      if (currentRole === "player") {
        connectionState.seatId = null;
        connectionState.needsJoin = true;
        pushToast("New match started. Enter your name to join!", "info");
      }
      return;
    case "error":
      pushToast(msg.error.message, "error");
      return;
  }
}

function startWatchdog(): void {
  if (watchdogTimer) clearInterval(watchdogTimer);
  watchdogTimer = setInterval(() => {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    const action = watchdog.poll(performance.now(), document.hidden);
    if (action === "probe") {
      sendJson({ type: "ping", t: performance.now() });
    } else if (action === "reconnect") {
      socket.close(4008, "Silent transport");
    }
  }, 1000);
}

export function openSocket(role: PeerRole): void {
  closedByUser = false;
  currentRole = role;
  connectionState.role = role;
  if (
    socket &&
    (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)
  ) {
    socket.close();
  }
  connectionState.status = reconnectAttempt > 0 ? "reconnecting" : "connecting";
  const ws = new WebSocket(buildWsUrl(role));
  socket = ws;

  const handshakeTimeout = setTimeout(() => {
    if (ws.readyState === WebSocket.CONNECTING) {
      ws.close();
    }
  }, 8000);

  ws.addEventListener("open", () => {
    clearTimeout(handshakeTimeout);
    watchdog.received(performance.now());
    startWatchdog();
    sendJson({ type: "visibility", hidden: document.hidden });
  });

  ws.addEventListener("message", (event) => {
    handleMessage(String(event.data));
  });

  ws.addEventListener("close", (event) => {
    clearTimeout(handshakeTimeout);
    if (socket !== ws) return;
    socket = null;
    if (event.code === WS_CLOSE_SUPERSEDED) {
      connectionState.status = "superseded";
      clearTimers();
      return;
    }
    if (event.code === WS_CLOSE_RESET) {
      connectionState.needsJoin = true;
      connectionState.seatId = null;
      connectionState.status = "idle";
      clearTimers();
      return;
    }
    if (event.code === 4003) {
      connectionState.needsJoin = true;
      connectionState.status = "idle";
      clearTimers();
      return;
    }
    scheduleReconnect();
  });

  ws.addEventListener("error", () => {
    // Close event handles retry.
  });
}

export function closeSocket(): void {
  closedByUser = true;
  clearTimers();
  if (socket) {
    socket.close();
    socket = null;
  }
  connectionState.status = "idle";
}

export function sendInput(payload: unknown): void {
  sendJson({ type: "input", payload });
}

export function sendAction(payload: unknown): void {
  sendJson({
    type: "action",
    commandId: crypto.randomUUID(),
    epoch: connectionState.epoch,
    payload,
  });
}

export function sendHostCommand(
  command: "start" | "pause" | "resume" | "reset" | "results" | "kick" | "game",
  extra: { targetSeatId?: string; gameCommand?: string; payload?: unknown } = {},
): void {
  sendJson({
    type: "host",
    commandId: crypto.randomUUID(),
    command,
    ...extra,
  });
}

export function sendResync(): void {
  sendJson({ type: "resync" });
}

// Global visibility / network recovery hooks
document.addEventListener("visibilitychange", () => {
  sendJson({ type: "visibility", hidden: document.hidden });
  if (!document.hidden && !socket && !closedByUser && connectionState.status !== "superseded") {
    scheduleReconnect();
  }
});

window.addEventListener("online", () => {
  if (!socket && !closedByUser && connectionState.status !== "superseded") {
    reconnectAttempt = 0;
    openSocket(currentRole);
  }
});

window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  if (!socket && !closedByUser && connectionState.status !== "superseded") {
    openSocket(currentRole);
  } else if (socket?.readyState === WebSocket.OPEN) {
    sendJson({ type: "ping", t: performance.now() });
    sendJson({ type: "resync" });
  }
});
