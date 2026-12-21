import { TaggedError } from "better-result";

export class ConfigError extends TaggedError("ConfigError")<{
  readonly message: string;
}> {}

export class StorageError extends TaggedError("StorageError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}
