import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { join, resolve, sep } from "node:path";
import { Result } from "better-result";
import QRCode from "qrcode";
import { MAX_HTTP_BODY_BYTES, SEAT_COOKIE_NAME } from "../shared/constants.ts";
import {
  domainErrorToStatus,
  parseWithSchema,
  toWireError,
  ValidationError,
} from "../shared/errors.ts";
import { hostAuthBodySchema, joinBodySchema } from "../shared/protocol.ts";
import {
  isAuthorizedHost,
  parseCookie,
  safeTokenEqual,
  setHostCookie,
  setSeatCookie,
} from "./auth.ts";
import type { BotsController } from "./bots-controller.ts";
import { getMimeType, loadCompressedAssets } from "./compressed-assets.ts";
import type { ServerConfig } from "./config.ts";
import type { RoomService } from "./room-service.ts";
import {
  applySecurityHeaders,
  checkPathAllowed,
  getRequestOrigin,
  isLocalHostRequest,
  originOK,
} from "./security.ts";
import type { TunnelTracker } from "./tunnel.ts";
import type { WsHub } from "./ws-server.ts";

const FAVICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0d1b26"/><circle cx="16" cy="16" r="8" fill="#5de4c7"/></svg>';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: IncomingMessage): Promise<Result<unknown, ValidationError>> {
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.byteLength;
      if (total > MAX_HTTP_BODY_BYTES) {
        return Result.err(new ValidationError({ message: "Request body too large." }));
      }
      chunks.push(buf);
    }
    const text = Buffer.concat(chunks).toString("utf8");
    return Result.ok(text.trim() === "" ? {} : (JSON.parse(text) as unknown));
  } catch {
    return Result.err(new ValidationError({ message: "Invalid JSON body." }));
  }
}

export async function createHttpApp<TState, TInput, TAction, TPlayerSnap, TProjSnap>(options: {
  config: ServerConfig;
  getPort: () => number;
  remoteHostToken: string;
  tunnel: TunnelTracker;
  service: RoomService<TState, TInput, TAction, TPlayerSnap, TProjSnap>;
  bots: BotsController;
  wsHub: WsHub;
}) {
  const { config, getPort, remoteHostToken, tunnel, service, bots, wsHub } = options;
  const clientRoot = resolve("dist/client");
  const assetsCache = config.dev ? null : await loadCompressedAssets(join(clientRoot, "assets"));

  let viteClose: (() => Promise<void>) | undefined;
  let viteMiddleware:
    | ((req: IncomingMessage, res: ServerResponse, next: () => void) => void)
    | undefined;

  const server = createServer();

  if (config.dev) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: { server },
      },
      appType: "spa",
    });
    viteClose = () => vite.close();
    viteMiddleware = vite.middlewares;
  }

  server.on("upgrade", (req, socket, head) => {
    wsHub.attachUpgrade(req, socket, head);
  });

  server.on("request", async (req, res) => {
    const rawUrl = req.url ?? "/";
    const parsedUrl = new URL(rawUrl, "http://localhost");
    const pathname = parsedUrl.pathname;

    applySecurityHeaders(res, config.dev);

    const pathBlock = checkPathAllowed(pathname);
    if (pathBlock !== null) {
      res.statusCode = pathBlock;
      res.end(pathBlock === 400 ? "Bad request" : "Forbidden");
      return;
    }

    if (tunnel.observe(req)) {
      wsHub.broadcastLobby(service.getLobbySnapshot());
    }

    // Handle REST API
    if (pathname.startsWith("/api/")) {
      const method = req.method ?? "GET";

      if (pathname === "/api/health" && method === "GET") {
        sendJson(res, 200, {
          ok: true,
          gameId: service.game.config.id,
          phase: service.room.phase,
          players: service.room.seatsById.size,
        });
        return;
      }

      if (pathname === "/api/share" && method === "GET") {
        sendJson(res, 200, { origin: tunnel.getOrigin() });
        return;
      }

      if (pathname === "/api/lobby" && method === "GET") {
        sendJson(res, 200, service.getLobbySnapshot());
        return;
      }

      if (pathname === "/api/qr" && method === "GET") {
        const targetOrigin =
          tunnel.getOrigin() ?? getRequestOrigin(req) ?? `http://127.0.0.1:${getPort()}`;
        const joinTarget = `${targetOrigin}/`;
        const svg = await QRCode.toString(joinTarget, {
          type: "svg",
          margin: 1,
          width: 280,
          color: { dark: "#0d1b26", light: "#ffffff" },
        });
        res.statusCode = 200;
        res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(svg);
        return;
      }

      if (method === "POST" && !originOK(req, true)) {
        sendJson(res, 403, { error: { tag: "UnauthorizedError", message: "Reload this page." } });
        return;
      }

      if (pathname === "/api/join" && method === "POST") {
        const bodyRes = await readJsonBody(req);
        if (bodyRes.status === "error") {
          sendJson(res, 400, { error: toWireError(bodyRes.error) });
          return;
        }
        const parsed = parseWithSchema(joinBodySchema, bodyRes.value);
        if (parsed.status === "error") {
          sendJson(res, 400, { error: toWireError(parsed.error) });
          return;
        }
        const existingToken = parseCookie(req, SEAT_COOKIE_NAME);
        const joined = service.joinOrResumeSeat(parsed.value, existingToken);
        if (joined.status === "error") {
          sendJson(res, domainErrorToStatus(joined.error), { error: toWireError(joined.error) });
          return;
        }
        setSeatCookie(req, res, joined.value.seat.token);
        sendJson(res, 200, {
          seatId: joined.value.seat.id,
          epoch: service.room.epoch,
          isNew: joined.value.isNew,
          lobby: joined.value.lobby,
        });
        return;
      }

      if (pathname === "/api/resume" && method === "POST") {
        const seat = service.findSeatByToken(parseCookie(req, SEAT_COOKIE_NAME));
        if (!seat) {
          sendJson(res, 401, {
            error: { tag: "UnauthorizedError", message: "Join this match first." },
          });
          return;
        }
        sendJson(res, 200, {
          seatId: seat.id,
          name: seat.name,
          epoch: service.room.epoch,
          game: service.game.config,
          lobby: service.getLobbySnapshot(),
        });
        return;
      }

      if (pathname === "/api/host/auth" && method === "POST") {
        if (isLocalHostRequest(req, getPort())) {
          sendJson(res, 200, { authorized: true, local: true, game: service.game.config });
          return;
        }
        if (!config.allowRemoteHost) {
          sendJson(res, 403, {
            error: {
              tag: "UnauthorizedError",
              message: "Host panel is local-only. Open http://127.0.0.1 on the lecturer PC.",
            },
          });
          return;
        }
        const bodyRes = await readJsonBody(req);
        const parsed =
          bodyRes.status === "ok" ? parseWithSchema(hostAuthBodySchema, bodyRes.value) : null;
        if (config.hostPin) {
          const pin = parsed?.status === "ok" ? parsed.value.pin : undefined;
          if (!safeTokenEqual(pin, config.hostPin)) {
            sendJson(res, 403, {
              error: { tag: "UnauthorizedError", message: "Invalid host PIN." },
            });
            return;
          }
        }
        setHostCookie(req, res, remoteHostToken);
        sendJson(res, 200, { authorized: true, local: false, game: service.game.config });
        return;
      }

      if (pathname === "/api/host/status" && method === "GET") {
        const authorized = isAuthorizedHost(req, config, getPort(), remoteHostToken);
        if (!authorized) {
          sendJson(res, 403, {
            authorized: false,
            local: false,
            allowRemoteHost: config.allowRemoteHost,
            requiresPin: config.hostPin !== null,
          });
          return;
        }
        sendJson(res, 200, {
          authorized: true,
          local: isLocalHostRequest(req, getPort()),
          game: service.game.config,
          tunnelOrigin: tunnel.getOrigin(),
          latencyMs: wsHub.getSimulatedLatencyMs(),
          lobby: service.getLobbySnapshot(),
        });
        return;
      }

      // Dev-only playground API (strictly loopback + --dev).
      if (pathname.startsWith("/api/dev/")) {
        if (!config.dev) {
          sendJson(res, 404, { error: { tag: "NotFoundError", message: "Endpoint not found." } });
          return;
        }
        if (!isLocalHostRequest(req, getPort())) {
          sendJson(res, 403, {
            error: { tag: "UnauthorizedError", message: "Dev API is loopback-only." },
          });
          return;
        }
        const bodyRes = await readJsonBody(req);
        const body =
          bodyRes.status === "ok" && typeof bodyRes.value === "object" && bodyRes.value !== null
            ? (bodyRes.value as Record<string, unknown>)
            : {};

        if (pathname === "/api/dev/bots" && method === "POST") {
          const action = String(body["action"] ?? "spawn");
          if (action === "clear") {
            sendJson(res, 200, { lobby: bots.clear() });
          } else {
            const count = Number(body["count"] ?? 1);
            sendJson(res, 200, { lobby: bots.spawn(Number.isFinite(count) ? count : 1) });
          }
          return;
        }
        if (pathname === "/api/dev/phase" && method === "POST") {
          const phase = String(body["phase"] ?? "lobby");
          if (phase === "lobby" || phase === "playing" || phase === "results") {
            sendJson(res, 200, { lobby: service.setPhaseDirect(phase) });
            return;
          }
          sendJson(res, 400, { error: { tag: "ValidationError", message: "Invalid phase." } });
          return;
        }
        if (pathname === "/api/dev/latency" && method === "POST") {
          const ms = Number(body["ms"] ?? 0);
          wsHub.setSimulatedLatencyMs(Number.isFinite(ms) ? ms : 0);
          sendJson(res, 200, { latencyMs: wsHub.getSimulatedLatencyMs() });
          return;
        }
        if (pathname === "/api/dev/tunnel" && method === "POST") {
          const raw = body["origin"];
          const next = typeof raw === "string" && raw.trim() !== "" ? raw.trim() : null;
          tunnel.setManualOrigin(next);
          const lobby = service.getLobbySnapshot();
          wsHub.broadcastLobby(lobby);
          sendJson(res, 200, { origin: tunnel.getOrigin(), lobby });
          return;
        }
      }

      sendJson(res, 404, { error: { tag: "NotFoundError", message: "Endpoint not found." } });
      return;
    }

    if (pathname === "/favicon.ico") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "image/svg+xml");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.end(FAVICON_SVG);
      return;
    }

    // Block remote access to /host and /dev pages explicitly.
    if (pathname === "/dev" || pathname.startsWith("/dev/")) {
      if (!config.dev || !isLocalHostRequest(req, getPort())) {
        res.statusCode = config.dev ? 403 : 404;
        res.end(config.dev ? "Dev playground is local-only." : "Not found");
        return;
      }
    }
    if (
      (pathname === "/host" || pathname.startsWith("/host/")) &&
      !isLocalHostRequest(req, getPort()) &&
      !config.allowRemoteHost
    ) {
      res.statusCode = 403;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Host panel is only available on the lecturer machine (http://127.0.0.1).");
      return;
    }

    if (config.dev && viteMiddleware) {
      viteMiddleware(req, res, () => {
        res.statusCode = 404;
        res.end("Not found");
      });
      return;
    }

    // Production static & pre-compressed asset serving
    if (assetsCache?.tryServe(req, res, pathname)) {
      return;
    }

    const safeTarget = resolve(clientRoot, pathname === "/" ? "index.html" : pathname.slice(1));
    if (safeTarget.startsWith(clientRoot + sep) || safeTarget === join(clientRoot, "index.html")) {
      try {
        const data = await readFile(safeTarget);
        res.statusCode = 200;
        res.setHeader("Content-Type", getMimeType(safeTarget));
        res.setHeader(
          "Cache-Control",
          pathname.endsWith(".html") ? "no-cache" : "public, max-age=3600",
        );
        res.end(req.method === "HEAD" ? undefined : data);
        return;
      } catch {
        // Fall through to SPA index.html
      }
    }

    try {
      const html = await readFile(join(clientRoot, "index.html"));
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache");
      res.end(req.method === "HEAD" ? undefined : html);
    } catch {
      res.statusCode = 500;
      res.end("Client build missing. Run `npm run build` first.");
    }
  });

  return {
    server,
    async close(): Promise<void> {
      await viteClose?.();
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
    },
  };
}
