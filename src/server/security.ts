import type { IncomingMessage, ServerResponse } from "node:http";

const LOOPBACK_ADDRS = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const PROXY_HEADERS = [
  "forwarded",
  "x-forwarded-for",
  "x-forwarded-host",
  "cf-connecting-ip",
  "cf-ray",
] as const;

const DENIED_PATH_RE = /^\/(?:data|\.git|\.env(?:\..+)?|src\/server|scripts)(?:\/|$)/i;
const TUNNEL_HOST_RE = /^[a-z0-9-]+\.trycloudflare\.com$/i;

export function getRequestHost(req: IncomingMessage): string {
  const raw = req.headers.host;
  return typeof raw === "string" ? raw : "";
}

export function isHttpsRequest(req: IncomingMessage): boolean {
  const protoHeader = req.headers["x-forwarded-proto"];
  const proto = String(Array.isArray(protoHeader) ? protoHeader[0] : (protoHeader ?? ""))
    .split(",")[0]
    ?.trim()
    .toLowerCase();
  if (proto === "https") return true;
  const origin = req.headers.origin;
  return typeof origin === "string" && origin.startsWith("https://");
}

export function getRequestOrigin(req: IncomingMessage): string {
  const host = getRequestHost(req);
  if (!host) return "";
  return `${isHttpsRequest(req) ? "https" : "http"}://${host}`;
}

export function isValidTunnelHost(host: string): boolean {
  return TUNNEL_HOST_RE.test(host);
}

export function isLocalHostRequest(req: IncomingMessage, port: number): boolean {
  const host = getRequestHost(req).toLowerCase();
  const hostname = host.startsWith("[")
    ? host.slice(0, host.indexOf("]") + 1)
    : (host.split(":")[0] ?? "");
  const isLoopbackHost =
    hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]";
  if (!isLoopbackHost) return false;
  if (port > 0 && host.includes(":")) {
    const portPart = host.slice(host.lastIndexOf(":") + 1);
    if (portPart !== String(port)) return false;
  }
  if (!LOOPBACK_ADDRS.has(req.socket.remoteAddress ?? "")) return false;
  return !PROXY_HEADERS.some((header) => req.headers[header] !== undefined);
}

export function originOK(req: IncomingMessage, requireOrigin: boolean): boolean {
  const host = getRequestHost(req);
  if (!host) return false;
  const origin = req.headers.origin;
  if (!origin) return !requireOrigin;
  return origin === `http://${host}` || origin === `https://${host}`;
}

/** Returns 400 for malformed URLs, 403 for denied internal paths, or null if allowed. */
export function checkPathAllowed(rawPathname: string): 400 | 403 | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPathname).replaceAll("\\", "/");
  } catch {
    return 400;
  }
  if (decoded.includes("\0") || DENIED_PATH_RE.test(decoded)) {
    return 403;
  }
  return null;
}

export function applySecurityHeaders(res: ServerResponse, dev: boolean): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  const scriptSrc = dev ? "'self' 'unsafe-inline'" : "'self'";
  res.setHeader(
    "Content-Security-Policy",
    `default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src ${scriptSrc}; font-src 'self' data:; frame-ancestors 'self'`,
  );
}
