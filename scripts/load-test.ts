import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import WebSocket from "ws";
import { startGameServer } from "../src/server/main.ts";

const PLAYER_COUNT = 100;
const RECONNECT_COUNT = 50;

const running = await startGameServer({
  port: 0,
  host: "127.0.0.1",
  dev: false,
  publicOrigin: null,
  allowRemoteHost: false,
  hostPin: null,
  enableRuntimeLog: false,
});

const baseUrl = `http://127.0.0.1:${running.port}`;
const wsUrl = `ws://127.0.0.1:${running.port}/ws?role=player`;
const sockets: WebSocket[] = [];
const cookies: string[] = [];
const loop = monitorEventLoopDelay({ resolution: 20 });
loop.enable();

try {
  const joinStarted = performance.now();
  for (let i = 0; i < PLAYER_COUNT; i++) {
    const res = await fetch(`${baseUrl}/api/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: baseUrl },
      body: JSON.stringify({ name: `S${i}` }),
    });
    assert.equal(res.status, 200);
    const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    cookies.push(cookie);
    const ws = new WebSocket(wsUrl, { headers: { Origin: baseUrl, Cookie: cookie } });
    await new Promise<void>((resolve, reject) => {
      ws.once("error", reject);
      ws.once("message", () => resolve());
      setTimeout(() => reject(new Error("WS welcome timeout")), 10_000).unref();
    });
    sockets.push(ws);
  }
  const joinDurationSec = (performance.now() - joinStarted) / 1000;

  // Start match & drive input bursts for 2 seconds.
  running.service.applyHostCommand("start");
  let bytesReceived = 0;
  for (const ws of sockets) {
    ws.on("message", (buf) => {
      bytesReceived += Buffer.byteLength(String(buf));
    });
  }

  for (let step = 0; step < 20; step++) {
    for (let i = 0; i < sockets.length; i++) {
      const ws = sockets[i];
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: "input",
            payload: { mx: Math.cos(step + i), my: Math.sin(step + i), pulse: step % 10 === 0 },
          }),
        );
      }
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  // Reconnect storm: drop 50 sockets and reconnect concurrently.
  for (const ws of sockets.slice(0, RECONNECT_COUNT)) {
    ws.close();
  }
  await new Promise((r) => setTimeout(r, 200));

  const reconnectStart = performance.now();
  const reconnectMs: number[] = [];
  await Promise.all(
    cookies.slice(0, RECONNECT_COUNT).map(
      (cookie) =>
        new Promise<void>((resolve, reject) => {
          const ws = new WebSocket(wsUrl, { headers: { Origin: baseUrl, Cookie: cookie } });
          const timer = setTimeout(() => reject(new Error("Reconnect timeout")), 10_000);
          ws.once("error", (err) => {
            clearTimeout(timer);
            reject(err);
          });
          ws.once("message", () => {
            clearTimeout(timer);
            reconnectMs.push(performance.now() - reconnectStart);
            ws.close();
            resolve();
          });
        }),
    ),
  );
  reconnectMs.sort((a, b) => a - b);

  const report = {
    players: PLAYER_COUNT,
    joinDurationSec: Math.round(joinDurationSec * 100) / 100,
    bytesPerPlayerPerSec: Math.round(bytesReceived / PLAYER_COUNT / 2),
    reconnects: RECONNECT_COUNT,
    reconnectP95Ms: Math.round(reconnectMs[Math.floor(reconnectMs.length * 0.95)] ?? 0),
    eventLoopP95Ms: Math.round((loop.percentile(95) / 1e6) * 100) / 100,
    rssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
  };

  await mkdir("artifacts", { recursive: true });
  await writeFile("artifacts/load-results.json", JSON.stringify(report, null, 2));
  console.log(report);
  assert.ok(report.eventLoopP95Ms < 50, `Event loop p95 too high: ${report.eventLoopP95Ms}ms`);
} finally {
  loop.disable();
  for (const ws of sockets) ws.close();
  await running.close();
}
