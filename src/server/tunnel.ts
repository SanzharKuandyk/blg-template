import type { IncomingMessage } from "node:http";
import { getRequestHost, isHttpsRequest, isValidTunnelHost } from "./security.ts";

export interface TunnelTracker {
  getOrigin(): string | null;
  observe(req: IncomingMessage): boolean;
  setManualOrigin(origin: string | null): boolean;
}

export function createTunnelTracker(pinnedOrigin: string | null): TunnelTracker {
  let detected: string | null = pinnedOrigin;
  let manual: string | null = null;

  return {
    getOrigin(): string | null {
      return manual ?? pinnedOrigin ?? detected;
    },
    observe(req: IncomingMessage): boolean {
      if (pinnedOrigin || manual) return false;
      const host = getRequestHost(req);
      if (!host || !isValidTunnelHost(host) || !isHttpsRequest(req)) return false;
      const next = `https://${host.toLowerCase()}`;
      if (next === detected) return false;
      detected = next;
      return true;
    },
    setManualOrigin(origin: string | null): boolean {
      if (manual === origin) return false;
      manual = origin;
      return true;
    },
  };
}
