import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import {
  HOST_COOKIE_NAME,
  MAX_WS_PAYLOAD_BYTES,
  SEAT_COOKIE_NAME,
  WS_BACKPRESSURE_CLOSE_BYTES,
  WS_BACKPRESSURE_SKIP_BYTES,
  WS_CLOSE_RESET,
  WS_CLOSE_RESYNC,
  WS_CLOSE_SUPERSEDED,
  WS_PING_INTERVAL_MS,
} from "../shared/constants.ts";
import { parseWithSchema, toWireError } from "../shared/errors.ts";
import { clientMessageSchema, type ServerMessage } from "../shared/protocol.ts";
import type { LobbySnapshot, PeerRole } from "../shared/types.ts";
import { isAuthorizedHost, parseCookie } from "./auth.ts";
import type { ServerConfig } from "./config.ts";
import type { RoomService } from "./room-service.ts";
import type { StoredSeat } from "./room-store.ts";
import { originOK } from "./security.ts";
import type { Telemetry } from "./telemetry.ts";

interface Peer {
  readonly socket: WebSocket;
  readonly role: PeerRole;
  readonly seat?: StoredSeat;
  readonly generation: number;
  readonly snapshotSlot: number;
  alive: boolean;
  suspended: boolean;
  needsKeyframe: boolean;
  inputReset: boolean;
  seq: number;
}

export interface WsHub {
  attachUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): boolean;
  broadcastLobby(lobby: LobbySnapshot): void;
  broadcastReset(epoch: string, lobby: LobbySnapshot): void;
  broadcastWorld(slot: number, stride: number, tick: number): void;
  kickSeat(seatId: string): void;
  isSeatConnected(seatId: string): boolean;
  getConnectedHumanCount(): number;
  setSimulatedLatencyMs(ms: number): void;
  getSimulatedLatencyMs(): number;
  close(): void;
}

export function createWsHub<TState, TInput, TAction, TPlayerSnap, TProjSnap>(options: {
  config: ServerConfig;
  getPort: () => number;
  remoteHostToken: string;
  service: RoomService<TState, TInput, TAction, TPlayerSnap, TProjSnap>;
  telemetry: Telemetry;
}): WsHub {
  const { config, getPort, remoteHostToken, service, telemetry } = options;
  const wss = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });
  const peers = new Set<Peer>();
  let nextSlot = 0;
  let simulatedLatencyMs = 0;

  const sendRaw = (peer: Peer, message: ServerMessage): void => {
    if (peer.socket.readyState !== WebSocket.OPEN) return;
    if (peer.socket.bufferedAmount >= WS_BACKPRESSURE_CLOSE_BYTES) {
      peer.socket.close(WS_CLOSE_RESYNC, "Resynchronizing");
      return;
    }
    const payload = JSON.stringify(message);
    if (simulatedLatencyMs > 0) {
      const timer = setTimeout(() => {
        if (peer.socket.readyState === WebSocket.OPEN) {
          peer.socket.send(payload);
        }
      }, simulatedLatencyMs);
      timer.unref();
      return;
    }
    peer.socket.send(payload);
  };

  const pingInterval = setInterval(() => {
    for (const peer of peers) {
      if (peer.socket.readyState !== WebSocket.OPEN) continue;
      if (!peer.alive) {
        peer.socket.terminate();
      } else {
        peer.alive = false;
        peer.socket.ping();
      }
    }
  }, WS_PING_INTERVAL_MS);
  pingInterval.unref();

  const resolveRole = (req: IncomingMessage, requested: string | null): PeerRole => {
    if (requested === "projector") return "projector";
    if (requested === "host" && isAuthorizedHost(req, config, getPort(), remoteHostToken)) {
      return "host";
    }
    return "player";
  };

  wss.on("connection", (socket: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url ?? "/ws", "http://localhost");
    const role = resolveRole(req, url.searchParams.get("role"));
    const seatToken = role === "player" ? parseCookie(req, SEAT_COOKIE_NAME) : undefined;
    const seat = role === "player" ? service.findSeatByToken(seatToken) : undefined;

    if (role === "player" && !seat) {
      // Allow unauthenticated spectators to receive lobby updates without controlling a craft.
      if (url.searchParams.get("role") === "player") {
        socket.close(4003, "Join required");
        return;
      }
    }

    let generation = 0;
    if (seat) {
      generation = ++seat.generation;
      for (const other of peers) {
        if (other.seat?.id === seat.id) {
          other.socket.close(WS_CLOSE_SUPERSEDED, "Superseded by another tab");
          peers.delete(other);
        }
      }
    }

    const peer: Peer = {
      socket,
      role,
      ...(seat ? { seat } : {}),
      generation,
      snapshotSlot: nextSlot++ % 2,
      alive: true,
      suspended: false,
      needsKeyframe: true,
      inputReset: false,
      seq: 0,
    };
    peers.add(peer);

    sendRaw(peer, {
      type: "welcome",
      role,
      seatId: seat?.id ?? null,
      epoch: service.room.epoch,
      game: service.game.config,
      lobby: service.getLobbySnapshot(),
    });
    if (seat) {
      broadcastLobby(service.getLobbySnapshot());
    }

    socket.on("pong", () => {
      peer.alive = true;
    });

    socket.on("message", (data) => {
      peer.alive = true;
      let raw: unknown;
      try {
        raw = JSON.parse(String(data));
      } catch {
        sendRaw(peer, {
          type: "error",
          error: { tag: "ValidationError", message: "Invalid JSON message." },
        });
        return;
      }

      const parsed = parseWithSchema(clientMessageSchema, raw);
      if (parsed.status === "error") {
        sendRaw(peer, { type: "error", error: toWireError(parsed.error) });
        return;
      }

      const msg = parsed.value;
      switch (msg.type) {
        case "ping":
          sendRaw(peer, { type: "pong", t: msg.t, serverTime: Date.now() });
          return;
        case "resync":
          peer.needsKeyframe = true;
          return;
        case "visibility":
          peer.suspended = msg.hidden;
          if (!msg.hidden) {
            peer.needsKeyframe = true;
            peer.inputReset = true;
          }
          return;
        case "input": {
          if (!peer.seat || peer.generation !== peer.seat.generation) return;
          if (service.room.phase !== "playing" || service.room.paused) return;
          const inputRes = parseWithSchema(service.game.inputSchema, msg.payload);
          if (inputRes.status === "ok") {
            service.game.applyInput(service.state, peer.seat.id, inputRes.value);
          }
          return;
        }
        case "action": {
          const seat = peer.seat;
          if (!seat || peer.generation !== seat.generation) {
            sendRaw(peer, {
              type: "ack",
              commandId: msg.commandId,
              ok: false,
              error: { tag: "UnauthorizedError", message: "Rejoin the match to act." },
            });
            return;
          }
          const ack = service.runWithReceipt(seat, msg.commandId, msg.epoch, () => {
            const actionRes = parseWithSchema(service.game.actionSchema, msg.payload);
            if (actionRes.status === "error") return actionRes;
            return service.game.applyAction(service.state, seat.id, actionRes.value);
          });
          sendRaw(peer, ack);
          return;
        }
        case "switchCrew": {
          const seat = peer.seat;
          if (!seat || peer.generation !== seat.generation) return;
          const ack = service.runWithReceipt(seat, msg.commandId, msg.epoch, () =>
            service.switchCrew(seat.id, msg.crewName).map(() => undefined),
          );
          sendRaw(peer, ack);
          return;
        }
        case "setRole": {
          const seat = peer.seat;
          if (!seat || peer.generation !== seat.generation) return;
          const ack = service.runWithReceipt(seat, msg.commandId, msg.epoch, () =>
            service.setRole(seat.id, msg.roleId).map(() => undefined),
          );
          sendRaw(peer, ack);
          return;
        }
        case "host": {
          if (peer.role !== "host") {
            sendRaw(peer, {
              type: "ack",
              commandId: msg.commandId,
              ok: false,
              error: { tag: "UnauthorizedError", message: "Host access required." },
            });
            return;
          }
          const res = service.applyHostCommand(msg.command, {
            ...(msg.targetSeatId !== undefined ? { targetSeatId: msg.targetSeatId } : {}),
            ...(msg.gameCommand !== undefined ? { gameCommand: msg.gameCommand } : {}),
            ...(msg.payload !== undefined ? { payload: msg.payload } : {}),
          });
          sendRaw(
            peer,
            res.status === "ok"
              ? { type: "ack", commandId: msg.commandId, ok: true }
              : { type: "ack", commandId: msg.commandId, ok: false, error: toWireError(res.error) },
          );
          return;
        }
      }
    });

    socket.on("close", () => {
      const hadSeat = Boolean(peer.seat);
      peers.delete(peer);
      if (hadSeat) {
        broadcastLobby(service.getLobbySnapshot());
      }
    });

    socket.on("error", () => {
      peers.delete(peer);
    });
  });

  const broadcastLobby = (lobby: LobbySnapshot): void => {
    const message: ServerMessage = { type: "lobby", lobby };
    for (const peer of peers) {
      sendRaw(peer, message);
    }
  };

  const broadcastReset = (epoch: string, lobby: LobbySnapshot): void => {
    const message: ServerMessage = { type: "reset", epoch, lobby };
    for (const peer of peers) {
      peer.needsKeyframe = true;
      sendRaw(peer, message);
      if (peer.role === "player") {
        peer.socket.close(WS_CLOSE_RESET, "Match reset");
      }
    }
  };

  const broadcastWorld = (slot: number, stride: number, tick: number): void => {
    const room = service.room;
    let cachedProjector: TProjSnap | undefined;

    for (const peer of peers) {
      if (peer.socket.readyState !== WebSocket.OPEN || peer.suspended) continue;
      if (peer.snapshotSlot % stride !== slot % stride) continue;

      if (peer.socket.bufferedAmount >= WS_BACKPRESSURE_SKIP_BYTES) {
        peer.needsKeyframe = true;
        telemetry.recordDrop();
        continue;
      }

      const full = peer.needsKeyframe;
      peer.needsKeyframe = false;
      const inputReset = peer.inputReset;
      peer.inputReset = false;

      if (peer.role === "projector" || peer.role === "host") {
        if (cachedProjector === undefined) {
          cachedProjector = service.game.projectForProjector(service.state);
        }
        sendRaw(peer, {
          type: "world",
          seq: ++peer.seq,
          tick,
          epoch: room.epoch,
          phase: room.phase,
          paused: room.paused,
          timeRemainingSec: service.getTimeRemainingSec(),
          full,
          world: cachedProjector,
        });
      } else {
        const snapshot = service.game.projectForPlayer(service.state, peer.seat?.id ?? null);
        sendRaw(peer, {
          type: "world",
          seq: ++peer.seq,
          tick,
          epoch: room.epoch,
          phase: room.phase,
          paused: room.paused,
          timeRemainingSec: service.getTimeRemainingSec(),
          full,
          ...(inputReset ? { inputReset: true } : {}),
          world: snapshot,
        });
      }
    }
  };

  return {
    attachUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): boolean {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (url.pathname !== "/ws") return false;
      if (!originOK(req, true)) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return true;
      }
      // Keep host cookie check deterministic on upgrade (for strict audit visibility).
      void parseCookie(req, HOST_COOKIE_NAME);
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
      return true;
    },
    broadcastLobby,
    broadcastReset,
    broadcastWorld,
    kickSeat(seatId: string): void {
      for (const peer of peers) {
        if (peer.seat?.id === seatId) {
          peer.socket.close(WS_CLOSE_RESET, "Removed by host");
          peers.delete(peer);
        }
      }
    },
    isSeatConnected(seatId: string): boolean {
      for (const peer of peers) {
        if (peer.seat?.id === seatId && peer.socket.readyState === WebSocket.OPEN) return true;
      }
      return false;
    },
    getConnectedHumanCount(): number {
      let count = 0;
      for (const peer of peers) {
        if (peer.seat && !peer.seat.isBot && peer.socket.readyState === WebSocket.OPEN) count++;
      }
      return count;
    },
    setSimulatedLatencyMs(ms: number): void {
      simulatedLatencyMs = Math.max(0, Math.min(500, Math.round(ms)));
    },
    getSimulatedLatencyMs(): number {
      return simulatedLatencyMs;
    },
    close(): void {
      clearInterval(pingInterval);
      for (const peer of peers) {
        peer.socket.close();
      }
      wss.close();
    },
  };
}
