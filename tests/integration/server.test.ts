import assert from "node:assert/strict";
import { request as httpRequest } from "node:http";
import { after, before, describe, it } from "node:test";
import WebSocket from "ws";
import { type RunningServer, startGameServer } from "../../src/server/main.ts";

let running: RunningServer;
let baseUrl = "";

function rawRequest(
  path: string,
  options: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<{
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        hostname: "127.0.0.1",
        port: running.port,
        path,
        method: options.method ?? "GET",
        headers: options.headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    req.on("error", reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

before(async () => {
  running = await startGameServer({
    port: 0,
    host: "127.0.0.1",
    dev: false,
    publicOrigin: null,
    allowRemoteHost: false,
    hostPin: null,
    enableRuntimeLog: false,
  });
  baseUrl = `http://127.0.0.1:${running.port}`;
});

after(async () => {
  await running.close();
});

describe("server HTTP & WS integration", () => {
  it("serves health, blocks internal paths, blocks spoofed tunnel host, and generates SVG QR", async () => {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    const data = (await health.json()) as { ok: boolean; gameId: string };
    assert.equal(data.ok, true);

    const envRes = await fetch(`${baseUrl}/.env`);
    assert.equal(envRes.status, 403);

    const remoteHost = await rawRequest("/api/host/status", {
      headers: {
        Host: "lecture-demo.trycloudflare.com",
        "X-Forwarded-Proto": "https",
        "CF-Connecting-IP": "203.0.113.10",
      },
    });
    assert.equal(remoteHost.status, 403);

    // /api/share automatically learns the tunnel origin from x-forwarded-proto: https.
    const share = await fetch(`${baseUrl}/api/share`);
    const shareJson = (await share.json()) as { origin: string | null };
    assert.equal(shareJson.origin, "https://lecture-demo.trycloudflare.com");

    const qr = await fetch(`${baseUrl}/api/qr`);
    assert.equal(qr.status, 200);
    assert.ok(qr.headers.get("content-type")?.includes("image/svg+xml"));
    assert.ok((await qr.text()).includes("<svg"));
  });

  it("handles join cookie, Secure flag over HTTPS, WS connect, and duplicate-tab 4002", async () => {
    const joinRes = await rawRequest("/api/join", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Host: "lecture-demo.trycloudflare.com",
        Origin: "https://lecture-demo.trycloudflare.com",
        "X-Forwarded-Proto": "https",
      },
      body: JSON.stringify({ name: "Maya" }),
    });
    assert.equal(joinRes.status, 200);
    const rawCookie = joinRes.headers["set-cookie"];
    const setCookie = Array.isArray(rawCookie) ? (rawCookie[0] ?? "") : (rawCookie ?? "");
    assert.ok(setCookie.includes("blg_seat="));
    assert.ok(setCookie.includes("HttpOnly"));
    assert.ok(setCookie.includes("Secure"));

    const cookiePair = setCookie.split(";")[0] ?? "";
    const ws1 = new WebSocket(`ws://127.0.0.1:${running.port}/ws?role=player`, {
      headers: {
        Origin: `http://127.0.0.1:${running.port}`,
        Cookie: cookiePair,
      },
    });

    await new Promise<void>((resolve, reject) => {
      ws1.once("error", reject);
      ws1.once("message", (raw) => {
        const msg = JSON.parse(String(raw)) as { type: string; seatId: string };
        assert.equal(msg.type, "welcome");
        assert.ok(msg.seatId);
        resolve();
      });
    });

    const ws1Close = new Promise<number>((resolve) => ws1.once("close", (code) => resolve(code)));
    const ws2 = new WebSocket(`ws://127.0.0.1:${running.port}/ws?role=player`, {
      headers: {
        Origin: `http://127.0.0.1:${running.port}`,
        Cookie: cookiePair,
      },
    });
    await new Promise<void>((resolve, reject) => {
      ws2.once("error", reject);
      ws2.once("message", () => resolve());
    });

    assert.equal(await ws1Close, 4002);
    ws2.close();
  });
});
