import { Result } from "better-result";
import { DEFAULT_HOST, DEFAULT_PORT } from "../shared/constants.ts";
import { ConfigError } from "./errors.ts";

export interface ServerConfig {
  readonly port: number;
  readonly host: string;
  readonly dev: boolean;
  readonly publicOrigin: string | null;
  readonly allowRemoteHost: boolean;
  readonly hostPin: string | null;
  readonly enableRuntimeLog: boolean;
}

function readFlag(args: readonly string[], name: string): string | undefined {
  const index = args.indexOf(name);
  if (index === -1) return undefined;
  return args[index + 1];
}

export function parseServerConfig(
  args: readonly string[] = process.argv.slice(2),
  env: NodeJS.ProcessEnv = process.env,
): Result<ServerConfig, ConfigError> {
  const rawPort = readFlag(args, "--port") ?? env["PORT"] ?? String(DEFAULT_PORT);
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    return Result.err(
      new ConfigError({
        message: `Invalid port "${rawPort}". Expected an integer from 0 to 65535.`,
      }),
    );
  }

  const host = readFlag(args, "--host") ?? env["HOST"] ?? DEFAULT_HOST;
  const dev = args.includes("--dev");
  const rawOrigin = readFlag(args, "--public-origin") ?? env["PUBLIC_ORIGIN"] ?? "";
  let publicOrigin: string | null = null;
  if (rawOrigin.trim() !== "") {
    try {
      const parsed = new URL(rawOrigin.trim());
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return Result.err(
          new ConfigError({ message: "PUBLIC_ORIGIN must start with http:// or https://." }),
        );
      }
      publicOrigin = parsed.origin;
    } catch {
      return Result.err(new ConfigError({ message: `Invalid PUBLIC_ORIGIN "${rawOrigin}".` }));
    }
  }

  const hostPin = (readFlag(args, "--host-pin") ?? env["HOST_PIN"] ?? "").trim() || null;
  const allowRemoteHost = args.includes("--allow-remote-host") || hostPin !== null;
  const enableRuntimeLog = args.includes("--runtime-log") || env["BLG_RUNTIME_LOG"] === "1";

  return Result.ok({
    port,
    host,
    dev,
    publicOrigin,
    allowRemoteHost,
    hostPin,
    enableRuntimeLog,
  });
}
