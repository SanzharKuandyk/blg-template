import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import WebSocket from "ws";

const PORT = 3199;
const CLOUDFLARED = process.env["CLOUDFLARED_PATH"] ?? "cloudflared";
const server = spawn(process.execPath, ["src/server/main.ts", "--port", String(PORT)], {
  windowsHide: true,
  stdio: ["ignore", "pipe", "pipe"],
});

let tunnel: ReturnType<typeof spawn> | undefined;

try {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Server startup timeout")), 15_000);
    server.stdout?.on("data", (buf) => {
      if (String(buf).includes("ready")) {
        clearTimeout(timer);
        resolve();
      }
    });
    server.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited early with code ${code}`));
    });
  });

  tunnel = spawn(
    CLOUDFLARED,
    ["tunnel", "--url", `http://127.0.0.1:${PORT}`, "--protocol", "http2", "--no-autoupdate"],
    {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  const publicOrigin = await new Promise<string>((resolve, reject) => {
    let out = "";
    let foundUrl = "";
    let settled = false;
    const timer = setTimeout(() => reject(new Error("Tunnel startup timeout")), 45_000);
    const finish = (origin: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(origin);
    };
    const onData = (buf: Buffer) => {
      out += buf.toString();
      if (!foundUrl) {
        const match = out.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
        if (match) foundUrl = match[0];
      }
      // Wait until cloudflared finishes registering before DNS lookup to avoid Windows negative caching.
      if (foundUrl && /Registered tunnel connection/i.test(out)) {
        setTimeout(() => finish(foundUrl), 2500);
      }
    };
    tunnel?.stdout?.on("data", onData);
    tunnel?.stderr?.on("data", onData);
    tunnel?.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
  console.log(`Tunnel URL: ${publicOrigin}`);

  let healthOk = false;
  const errors = new Set<string>();
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`${publicOrigin}/api/health`, { signal: AbortSignal.timeout(4000) });
      if (r.ok) {
        healthOk = true;
        break;
      }
      errors.add(`HTTP ${r.status}`);
    } catch (err) {
      const e = err as Error & { cause?: { code?: string } };
      errors.add(e.cause?.code ?? e.message);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  assert.equal(
    healthOk,
    true,
    `Tunnel ${publicOrigin} did not become reachable (${[...errors].join(", ")})`,
  );

  // Verify /host is blocked over tunnel, /projector and /api/qr work, and /api/share updates!
  assert.equal((await fetch(`${publicOrigin}/host`)).status, 403);
  assert.equal((await fetch(`${publicOrigin}/projector`)).status, 200);
  const share = (await (await fetch(`http://127.0.0.1:${PORT}/api/share`)).json()) as {
    origin: string | null;
  };
  assert.equal(share.origin, publicOrigin);
  assert.equal((await fetch(`${publicOrigin}/api/qr`)).status, 200);

  // Test 25 concurrent joins + 15 reconnects over live Cloudflare Quick Tunnel.
  const joins = 25;
  const cookies: string[] = [];
  const sockets: WebSocket[] = [];
  const started = performance.now();

  for (let i = 0; i < joins; i++) {
    const res = await fetch(`${publicOrigin}/api/join`, {
      method: "POST",
      headers: { Origin: publicOrigin, "Content-Type": "application/json" },
      body: JSON.stringify({ name: `T${i}` }),
    });
    assert.equal(res.status, 200);
    const setCookie = res.headers.get("set-cookie") ?? "";
    assert.ok(setCookie.includes("Secure"), "Expected Secure cookie over HTTPS tunnel");
    const cookie = setCookie.split(";")[0] ?? "";
    cookies.push(cookie);
    const ws = new WebSocket(`${publicOrigin.replace("https://", "wss://")}/ws?role=player`, {
      headers: { Origin: publicOrigin, Cookie: cookie },
    });
    await new Promise<void>((resolve, reject) => {
      ws.once("error", reject);
      ws.once("message", () => resolve());
      setTimeout(() => reject(new Error("Tunnel WS timeout")), 10_000).unref();
    });
    sockets.push(ws);
  }
  const joinSec = Math.round(((performance.now() - started) / 1000) * 100) / 100;

  for (const ws of sockets.slice(0, 15)) ws.close();
  await new Promise((r) => setTimeout(r, 400));
  const recStart = performance.now();
  const recTimes: number[] = [];
  await Promise.all(
    cookies.slice(0, 15).map(
      (cookie) =>
        new Promise<void>((resolve, reject) => {
          const ws = new WebSocket(`${publicOrigin.replace("https://", "wss://")}/ws?role=player`, {
            headers: { Origin: publicOrigin, Cookie: cookie },
          });
          const timer = setTimeout(() => reject(new Error("Tunnel reconnect timeout")), 10_000);
          ws.once("error", reject);
          ws.once("message", () => {
            clearTimeout(timer);
            recTimes.push(performance.now() - recStart);
            ws.close();
            resolve();
          });
        }),
    ),
  );
  for (const ws of sockets) ws.close();
  recTimes.sort((a, b) => a - b);

  const report = {
    publicOrigin,
    hostBlockedOverTunnel: true,
    shareAutoUpdated: true,
    secureCookie: true,
    joins,
    joinSec,
    reconnects: 15,
    reconnectP95Ms: Math.round(recTimes[Math.floor(recTimes.length * 0.95)] ?? 0),
  };
  await mkdir("artifacts", { recursive: true });
  await writeFile("artifacts/tunnel-results.json", JSON.stringify(report, null, 2));
  console.log(report);
} finally {
  tunnel?.kill();
  server.kill();
}
