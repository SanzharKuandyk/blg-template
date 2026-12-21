import { Result, TaggedError } from "better-result";
import type { z } from "zod";

export class ValidationError extends TaggedError("ValidationError")<{
  readonly message: string;
  readonly field?: string;
}> {}

export class UnauthorizedError extends TaggedError("UnauthorizedError")<{
  readonly message: string;
}> {}

export class RoomFullError extends TaggedError("RoomFullError")<{
  readonly maxPlayers: number;
  readonly message: string;
}> {}

export class InvalidPhaseError extends TaggedError("InvalidPhaseError")<{
  readonly current: string;
  readonly message: string;
}> {}

export class NotFoundError extends TaggedError("NotFoundError")<{
  readonly message: string;
}> {}

export class RateLimitError extends TaggedError("RateLimitError")<{
  readonly message: string;
}> {}

export type DomainError =
  | ValidationError
  | UnauthorizedError
  | RoomFullError
  | InvalidPhaseError
  | NotFoundError
  | RateLimitError;

export interface WireError {
  readonly tag: string;
  readonly message: string;
  readonly field?: string;
}

export function toWireError(error: DomainError): WireError {
  if (ValidationError.is(error) && error.field !== undefined) {
    return { tag: error._tag, message: error.message, field: error.field };
  }
  return { tag: error._tag, message: error.message };
}

export function domainErrorToStatus(error: DomainError): number {
  switch (error._tag) {
    case "ValidationError":
      return 400;
    case "UnauthorizedError":
      return 403;
    case "NotFoundError":
      return 404;
    case "InvalidPhaseError":
    case "RoomFullError":
      return 409;
    case "RateLimitError":
      return 429;
  }
}

export function parseWithSchema<T>(
  schema: z.ZodType<T>,
  input: unknown,
): Result<T, ValidationError> {
  const parsed = schema.safeParse(input);
  if (parsed.success) {
    return Result.ok(parsed.data);
  }
  const first = parsed.error.issues[0];
  const fieldPath = first?.path.join(".");
  return Result.err(
    new ValidationError({
      message: first?.message ?? "Invalid input.",
      ...(fieldPath ? { field: fieldPath } : {}),
    }),
  );
}
