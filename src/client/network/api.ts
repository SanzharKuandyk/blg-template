import { Result, TaggedError } from "better-result";

export class NetworkError extends TaggedError("NetworkError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

export class HttpError extends TaggedError("HttpError")<{
  readonly status: number;
  readonly tag: string;
  readonly message: string;
}> {}

export type ApiError = NetworkError | HttpError;

function extractServerError(body: unknown, status: number): { tag: string; message: string } {
  if (typeof body === "object" && body !== null && "error" in body) {
    const err = (body as { error?: unknown }).error;
    if (typeof err === "object" && err !== null) {
      const tag = "tag" in err ? String((err as { tag: unknown }).tag) : "HttpError";
      const message =
        "message" in err ? String((err as { message: unknown }).message) : `HTTP ${status}`;
      return { tag, message };
    }
  }
  return { tag: "HttpError", message: `Request failed (HTTP ${status}).` };
}

export async function getJson<T>(url: string): Promise<Result<T, ApiError>> {
  return Result.gen(async function* () {
    const res = yield* Result.await(
      Result.tryPromise({
        try: () => fetch(url, { cache: "no-store" }),
        catch: (cause) => new NetworkError({ message: "Cannot reach the server.", cause }),
      }),
    );
    const json = yield* Result.await(
      Result.tryPromise({
        try: () => res.json() as Promise<unknown>,
        catch: (cause) => new NetworkError({ message: "Invalid server response.", cause }),
      }),
    );
    if (!res.ok) {
      const info = extractServerError(json, res.status);
      return Result.err(
        new HttpError({ status: res.status, tag: info.tag, message: info.message }),
      );
    }
    return Result.ok(json as T);
  });
}

export async function postJson<T>(url: string, body: unknown): Promise<Result<T, ApiError>> {
  return Result.gen(async function* () {
    const res = yield* Result.await(
      Result.tryPromise({
        try: () =>
          fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
        catch: (cause) => new NetworkError({ message: "Cannot reach the server.", cause }),
      }),
    );
    const json = yield* Result.await(
      Result.tryPromise({
        try: () => res.json() as Promise<unknown>,
        catch: (cause) => new NetworkError({ message: "Invalid server response.", cause }),
      }),
    );
    if (!res.ok) {
      const info = extractServerError(json, res.status);
      return Result.err(
        new HttpError({ status: res.status, tag: info.tag, message: info.message }),
      );
    }
    return Result.ok(json as T);
  });
}
