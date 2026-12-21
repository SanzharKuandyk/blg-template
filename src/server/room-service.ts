import { randomUUID } from "node:crypto";
import { Result } from "better-result";
import { MAX_PLAYERS, MAX_RECEIPTS_PER_SEAT } from "../shared/constants.ts";
import {
  type DomainError,
  InvalidPhaseError,
  NotFoundError,
  RoomFullError,
  toWireError,
  ValidationError,
} from "../shared/errors.ts";
import type { GameDefinition } from "../shared/game-contract.ts";
import type { AckMessage, JoinBody } from "../shared/protocol.ts";
import type { CrewView, LobbySnapshot, Phase, SeatInfo, SeatView } from "../shared/types.ts";
import { generateToken } from "./auth.ts";
import type { RoomData, RoomStore, StoredCrew, StoredSeat } from "./room-store.ts";

const PALETTE = [
  "#5de4c7",
  "#ffcf70",
  "#91b4ff",
  "#ff8fa3",
  "#a9e34b",
  "#74c0fc",
  "#f783ac",
  "#ffa94d",
  "#63e6be",
  "#d0bfff",
] as const;

export interface RoomHooks {
  onLobbyChanged(snapshot: LobbySnapshot): void;
  onReset(epoch: string, snapshot: LobbySnapshot): void;
  onSeatKicked(seatId: string): void;
  getJoinUrl(): string;
  isSeatConnected(seatId: string): boolean;
}

export class RoomService<TState, TInput, TAction, TPlayerSnap, TProjSnap> {
  readonly game: GameDefinition<TState, TInput, TAction, TPlayerSnap, TProjSnap>;
  readonly store: RoomStore;
  state: TState;
  private hooks: RoomHooks;
  private nextSeatNum = 0;
  private nextCrewNum = 0;
  private nextBotNum = 0;

  constructor(
    game: GameDefinition<TState, TInput, TAction, TPlayerSnap, TProjSnap>,
    store: RoomStore,
    hooks: RoomHooks,
  ) {
    this.game = game;
    this.store = store;
    this.hooks = hooks;
    this.state = this.game.createInitialState(Math.floor(Math.random() * 1_000_000) + 1);
  }

  get room(): RoomData {
    return this.store.getRoom();
  }

  private toSeatInfo(seat: StoredSeat): SeatInfo {
    const crew = this.room.crews.get(seat.crewId);
    return {
      id: seat.id,
      name: seat.name,
      color: seat.color,
      crewId: seat.crewId,
      crewName: crew?.name ?? seat.name,
      roleId: seat.roleId,
      isBot: seat.isBot,
    };
  }

  private assignCrew(seat: StoredSeat, desiredName?: string): Result<StoredCrew, DomainError> {
    const room = this.room;
    const isSolo = this.game.config.teamMode === "solo";
    const targetName = isSolo ? seat.name : desiredName?.trim() || seat.name;

    if (isSolo) {
      let crew = room.crews.get(seat.crewId);
      if (!crew) {
        crew = { id: `c${(++this.nextCrewNum).toString(36)}`, name: seat.name };
        room.crews.set(crew.id, crew);
      } else {
        crew.name = seat.name;
      }
      seat.crewId = crew.id;
      return Result.ok(crew);
    }

    let crew = [...room.crews.values()].find(
      (c) => c.name.toLocaleLowerCase() === targetName.toLocaleLowerCase(),
    );
    if (!crew) {
      crew = { id: `c${(++this.nextCrewNum).toString(36)}`, name: targetName };
      room.crews.set(crew.id, crew);
    } else {
      const count = [...room.seatsById.values()].filter(
        (s) => s.crewId === crew?.id && s.id !== seat.id,
      ).length;
      if (count >= this.game.config.maxTeamSize) {
        return Result.err(
          new RoomFullError({
            maxPlayers: this.game.config.maxTeamSize,
            message: `Team "${crew.name}" is full.`,
          }),
        );
      }
    }
    seat.crewId = crew.id;
    this.pruneEmptyCrews();
    return Result.ok(crew);
  }

  private pruneEmptyCrews(): void {
    const room = this.room;
    for (const crewId of room.crews.keys()) {
      const occupied = [...room.seatsById.values()].some((s) => s.crewId === crewId);
      if (!occupied) room.crews.delete(crewId);
    }
  }

  private pickRole(preferred?: string): string {
    const roles = this.game.config.roles;
    if (roles.length === 0) return "default";
    if (preferred && roles.some((r) => r.id === preferred)) return preferred;
    return roles[0]?.id ?? "default";
  }

  private touchRoster(): LobbySnapshot {
    this.room.rosterRevision++;
    const snapshot = this.getLobbySnapshot();
    this.hooks.onLobbyChanged(snapshot);
    return snapshot;
  }

  getTimeRemainingSec(): number {
    return Math.max(0, Math.ceil(this.game.config.roundDurationSec - this.room.elapsedSec));
  }

  getLobbySnapshot(): LobbySnapshot {
    const room = this.room;
    const seats: SeatView[] = [];
    let connectedCount = 0;
    let botCount = 0;

    for (const seat of room.seatsById.values()) {
      const connected = seat.isBot || this.hooks.isSeatConnected(seat.id);
      if (connected) connectedCount++;
      if (seat.isBot) botCount++;
      seats.push({ ...this.toSeatInfo(seat), connected });
    }

    const crews: CrewView[] = [...room.crews.values()].map((crew) => ({
      id: crew.id,
      name: crew.name,
      memberIds: seats.filter((s) => s.crewId === crew.id).map((s) => s.id),
    }));

    return {
      epoch: room.epoch,
      rosterRevision: room.rosterRevision,
      phase: room.phase,
      paused: room.paused,
      pauseReason: room.pauseReason,
      timeRemainingSec: this.getTimeRemainingSec(),
      joinUrl: this.hooks.getJoinUrl(),
      playerCount: seats.length,
      connectedCount,
      botCount,
      seats,
      crews,
      standings: this.game.getStandings(this.state),
    };
  }

  joinOrResumeSeat(
    input: JoinBody,
    existingToken?: string,
  ): Result<{ seat: StoredSeat; isNew: boolean; lobby: LobbySnapshot }, DomainError> {
    const room = this.room;
    const existing = existingToken ? room.seatsByToken.get(existingToken) : undefined;
    if (existing) {
      existing.name = input.name;
      if (input.roleId) existing.roleId = this.pickRole(input.roleId);
      if (input.crewName !== undefined) {
        const crewRes = this.assignCrew(existing, input.crewName);
        if (crewRes.status === "error") return crewRes;
      }
      this.game.onPlayerJoin(this.state, this.toSeatInfo(existing), room.phase);
      const lobby = this.touchRoster();
      return Result.ok({ seat: existing, isNew: false, lobby });
    }

    if (room.phase === "results") {
      return Result.err(
        new InvalidPhaseError({
          current: room.phase,
          message: "This round just ended. Wait for the host to start a new round.",
        }),
      );
    }

    if (room.phase === "playing" && !this.game.config.allowLateJoin) {
      return Result.err(
        new InvalidPhaseError({
          current: room.phase,
          message: "Match is already in progress.",
        }),
      );
    }

    if (room.seatsById.size >= MAX_PLAYERS) {
      return Result.err(
        new RoomFullError({ maxPlayers: MAX_PLAYERS, message: "The room is full." }),
      );
    }

    const id = `p${(++this.nextSeatNum).toString(36)}`;
    const token = generateToken();
    const color = PALETTE[(this.nextSeatNum - 1) % PALETTE.length] ?? "#5de4c7";
    const seat: StoredSeat = {
      id,
      token,
      name: input.name,
      color,
      crewId: "",
      roleId: this.pickRole(input.roleId),
      isBot: false,
      generation: 0,
      receipts: new Map(),
    };
    const crewRes = this.assignCrew(seat, input.crewName);
    if (crewRes.status === "error") return crewRes;

    room.seatsByToken.set(token, seat);
    room.seatsById.set(id, seat);
    this.game.onPlayerJoin(this.state, this.toSeatInfo(seat), room.phase);
    const lobby = this.touchRoster();
    return Result.ok({ seat, isNew: true, lobby });
  }

  findSeatByToken(token: string | undefined): StoredSeat | undefined {
    if (!token) return undefined;
    return this.room.seatsByToken.get(token);
  }

  switchCrew(seatId: string, crewName: string): Result<LobbySnapshot, DomainError> {
    const seat = this.room.seatsById.get(seatId);
    if (!seat) return Result.err(new NotFoundError({ message: "Join the match first." }));
    if (this.room.phase !== "lobby") {
      return Result.err(
        new InvalidPhaseError({
          current: this.room.phase,
          message: "Teams can only be changed in the lobby.",
        }),
      );
    }
    const crewRes = this.assignCrew(seat, crewName);
    if (crewRes.status === "error") return crewRes;
    this.game.onPlayerJoin(this.state, this.toSeatInfo(seat), this.room.phase);
    return Result.ok(this.touchRoster());
  }

  setRole(seatId: string, roleId: string): Result<LobbySnapshot, DomainError> {
    const seat = this.room.seatsById.get(seatId);
    if (!seat) return Result.err(new NotFoundError({ message: "Join the match first." }));
    if (this.room.phase !== "lobby") {
      return Result.err(
        new InvalidPhaseError({
          current: this.room.phase,
          message: "Roles can only be changed in the lobby.",
        }),
      );
    }
    if (!this.game.config.roles.some((r) => r.id === roleId)) {
      return Result.err(new ValidationError({ message: "Unknown role." }));
    }
    seat.roleId = roleId;
    this.game.onPlayerJoin(this.state, this.toSeatInfo(seat), this.room.phase);
    return Result.ok(this.touchRoster());
  }

  runWithReceipt(
    seat: StoredSeat,
    commandId: string,
    epoch: string,
    fn: () => Result<void, DomainError>,
  ): AckMessage {
    if (epoch !== this.room.epoch) {
      return {
        type: "ack",
        commandId,
        ok: false,
        error: { tag: "InvalidPhaseError", message: "Match reset. Please rejoin." },
      };
    }
    const cached = seat.receipts.get(commandId);
    if (cached) return cached;

    const result = fn();
    const ack: AckMessage =
      result.status === "ok"
        ? { type: "ack", commandId, ok: true }
        : { type: "ack", commandId, ok: false, error: toWireError(result.error) };

    seat.receipts.set(commandId, ack);
    if (seat.receipts.size > MAX_RECEIPTS_PER_SEAT) {
      const oldest = seat.receipts.keys().next().value;
      if (oldest !== undefined) seat.receipts.delete(oldest);
    }
    return ack;
  }

  applyHostCommand(
    command: "start" | "pause" | "resume" | "reset" | "results" | "kick" | "game",
    options: { targetSeatId?: string; gameCommand?: string; payload?: unknown } = {},
  ): Result<LobbySnapshot, DomainError> {
    const room = this.room;
    switch (command) {
      case "start":
        if (room.phase === "results") {
          return this.resetMatch();
        }
        room.phase = "playing";
        room.paused = false;
        room.pauseReason = "";
        return Result.ok(this.touchRoster());
      case "pause":
        room.paused = true;
        room.pauseReason = "Paused by host";
        return Result.ok(this.touchRoster());
      case "resume":
        room.paused = false;
        room.pauseReason = "";
        return Result.ok(this.touchRoster());
      case "results":
        room.phase = "results";
        room.paused = false;
        room.pauseReason = "";
        return Result.ok(this.touchRoster());
      case "reset":
        return this.resetMatch();
      case "kick": {
        const target = options.targetSeatId ? room.seatsById.get(options.targetSeatId) : undefined;
        if (!target) return Result.err(new NotFoundError({ message: "Player not found." }));
        this.removeSeat(target.id);
        this.hooks.onSeatKicked(target.id);
        return Result.ok(this.touchRoster());
      }
      case "game": {
        if (!this.game.applyHostCommand || !options.gameCommand) {
          return Result.err(new ValidationError({ message: "Unsupported game command." }));
        }
        const res = this.game.applyHostCommand(this.state, options.gameCommand, options.payload);
        if (res.status === "error") return res;
        return Result.ok(this.getLobbySnapshot());
      }
    }
  }

  setPhaseDirect(phase: Phase): LobbySnapshot {
    this.room.phase = phase;
    this.room.paused = false;
    this.room.pauseReason = "";
    if (phase === "lobby") {
      this.room.elapsedSec = 0;
    }
    return this.touchRoster();
  }

  removeSeat(seatId: string): void {
    const seat = this.room.seatsById.get(seatId);
    if (!seat) return;
    this.room.seatsById.delete(seatId);
    this.room.seatsByToken.delete(seat.token);
    this.game.onPlayerLeave(this.state, seatId);
    this.pruneEmptyCrews();
  }

  resetMatch(): Result<LobbySnapshot, DomainError> {
    const nextEpoch = randomUUID();
    this.store.resetRoom(nextEpoch);
    this.state = this.game.createInitialState(Math.floor(Math.random() * 1_000_000) + 1);
    const snapshot = this.getLobbySnapshot();
    this.hooks.onReset(nextEpoch, snapshot);
    return Result.ok(snapshot);
  }

  spawnBots(count: number): LobbySnapshot {
    const room = this.room;
    const target = Math.max(0, Math.min(count, MAX_PLAYERS - room.seatsById.size));
    for (let i = 0; i < target; i++) {
      const n = ++this.nextBotNum;
      const id = `b${n.toString(36)}`;
      const token = `bot:${generateToken()}`;
      const color = PALETTE[(n + 3) % PALETTE.length] ?? "#91b4ff";
      const seat: StoredSeat = {
        id,
        token,
        name: `Bot ${n}`,
        color,
        crewId: "",
        roleId: this.pickRole(),
        isBot: true,
        generation: 1,
        receipts: new Map(),
      };
      this.assignCrew(seat, seat.name);
      room.seatsByToken.set(token, seat);
      room.seatsById.set(id, seat);
      this.game.onPlayerJoin(this.state, this.toSeatInfo(seat), room.phase);
    }
    return this.touchRoster();
  }

  clearBots(): LobbySnapshot {
    const botIds = [...this.room.seatsById.values()].filter((s) => s.isBot).map((s) => s.id);
    for (const id of botIds) {
      this.removeSeat(id);
    }
    return this.touchRoster();
  }

  stepBots(tick: number): void {
    const drive = this.game.driveBot;
    if (!drive) return;
    for (const seat of this.room.seatsById.values()) {
      if (!seat.isBot) continue;
      const input = drive(this.state, seat.id, tick);
      this.game.applyInput(this.state, seat.id, input);
    }
  }
}
