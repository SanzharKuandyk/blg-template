import { z } from "zod";
import { MAX_CREW_NAME_LENGTH, MAX_NAME_LENGTH } from "./constants.ts";
import type { WireError } from "./errors.ts";
import type { GameConfigWire, LobbySnapshot, PeerRole } from "./types.ts";

export function normalizeDisplayName(raw: string, maxLen: number): string {
  return raw
    .normalize("NFKC")
    .replaceAll(/\p{Cc}|\p{Cf}/gu, "")
    .trim()
    .replaceAll(/\s+/g, " ")
    .slice(0, maxLen);
}

export const joinBodySchema = z.object({
  name: z
    .string()
    .transform((v) => normalizeDisplayName(v, MAX_NAME_LENGTH))
    .refine((v) => v.length >= 1, "Enter a display name."),
  crewName: z
    .string()
    .transform((v) => normalizeDisplayName(v, MAX_CREW_NAME_LENGTH))
    .optional(),
  roleId: z.string().max(32).optional(),
});

export type JoinBody = z.infer<typeof joinBodySchema>;

export const hostAuthBodySchema = z.object({
  pin: z.string().max(64).optional(),
});

export const hostCommandTypeSchema = z.enum([
  "start",
  "pause",
  "resume",
  "reset",
  "results",
  "kick",
  "game",
]);

export const clientMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("input"),
    seq: z.number().int().min(0).optional(),
    payload: z.unknown(),
  }),
  z.object({
    type: z.literal("action"),
    commandId: z.string().min(1).max(64),
    epoch: z.string().min(1).max(64),
    payload: z.unknown(),
  }),
  z.object({
    type: z.literal("switchCrew"),
    commandId: z.string().min(1).max(64),
    epoch: z.string().min(1).max(64),
    crewName: z
      .string()
      .transform((v) => normalizeDisplayName(v, MAX_CREW_NAME_LENGTH))
      .refine((v) => v.length >= 1, "Enter a team name."),
  }),
  z.object({
    type: z.literal("setRole"),
    commandId: z.string().min(1).max(64),
    epoch: z.string().min(1).max(64),
    roleId: z.string().min(1).max(32),
  }),
  z.object({
    type: z.literal("host"),
    commandId: z.string().min(1).max(64),
    command: hostCommandTypeSchema,
    targetSeatId: z.string().max(32).optional(),
    gameCommand: z.string().max(32).optional(),
    payload: z.unknown().optional(),
  }),
  z.object({
    type: z.literal("visibility"),
    hidden: z.boolean(),
  }),
  z.object({
    type: z.literal("ping"),
    t: z.number().finite(),
  }),
  z.object({
    type: z.literal("resync"),
  }),
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;

export interface WelcomeMessage {
  readonly type: "welcome";
  readonly role: PeerRole;
  readonly seatId: string | null;
  readonly epoch: string;
  readonly game: GameConfigWire;
  readonly lobby: LobbySnapshot;
}

export interface LobbyMessage {
  readonly type: "lobby";
  readonly lobby: LobbySnapshot;
}

export interface WorldMessage<TWorld = unknown> {
  readonly type: "world";
  readonly seq: number;
  readonly tick: number;
  readonly epoch: string;
  readonly phase: LobbySnapshot["phase"];
  readonly paused: boolean;
  readonly timeRemainingSec: number;
  readonly full: boolean;
  readonly inputReset?: boolean;
  readonly world: TWorld;
}

export interface AckMessage {
  readonly type: "ack";
  readonly commandId: string;
  readonly ok: boolean;
  readonly error?: WireError;
}

export interface PongMessage {
  readonly type: "pong";
  readonly t: number;
  readonly serverTime: number;
}

export interface ResetMessage {
  readonly type: "reset";
  readonly epoch: string;
  readonly lobby: LobbySnapshot;
}

export interface ErrorMessage {
  readonly type: "error";
  readonly error: WireError;
}

export type ServerMessage<TWorld = unknown> =
  | WelcomeMessage
  | LobbyMessage
  | WorldMessage<TWorld>
  | AckMessage
  | PongMessage
  | ResetMessage
  | ErrorMessage;
