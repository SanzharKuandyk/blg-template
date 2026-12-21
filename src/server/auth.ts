import { randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  HOST_COOKIE_NAME,
  SEAT_COOKIE_MAX_AGE_SEC,
  SEAT_COOKIE_NAME,
} from "../shared/constants.ts";
import type { ServerConfig } from "./config.ts";
import { isHttpsRequest, isLocalHostRequest } from "./security.ts";

export function parseCookie(req: IncomingMessage, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  const prefix = `${name}=`;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return trimmed.slice(prefix.length);
    }
  }
  return undefined;
}

export function generateToken(): string {
  return randomBytes(24).toString("hex");
}

export function safeTokenEqual(a: string | undefined, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function appendCookie(res: ServerResponse, value: string): void {
  const existing = res.getHeader("Set-Cookie");
  if (!existing) {
    res.setHeader("Set-Cookie", value);
  } else if (Array.isArray(existing)) {
    res.setHeader("Set-Cookie", [...existing.map(String), value]);
  } else {
    res.setHeader("Set-Cookie", [String(existing), value]);
  }
}

export function setSeatCookie(req: IncomingMessage, res: ServerResponse, token: string): void {
  const secure = isHttpsRequest(req) ? "; Secure" : "";
  appendCookie(
    res,
    `${SEAT_COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SEAT_COOKIE_MAX_AGE_SEC}${secure}`,
  );
}

export function setHostCookie(req: IncomingMessage, res: ServerResponse, token: string): void {
  const secure = isHttpsRequest(req) ? "; Secure" : "";
  appendCookie(
    res,
    `${HOST_COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SEAT_COOKIE_MAX_AGE_SEC}${secure}`,
  );
}

export function isAuthorizedHost(
  req: IncomingMessage,
  config: ServerConfig,
  port: number,
  remoteHostToken: string,
): boolean {
  // Loopback lecturer browser always works with zero login and zero secret keys.
  if (isLocalHostRequest(req, port)) return true;
  if (!config.allowRemoteHost) return false;
  const cookie = parseCookie(req, HOST_COOKIE_NAME);
  return safeTokenEqual(cookie, remoteHostToken);
}
