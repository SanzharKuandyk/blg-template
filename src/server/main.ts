import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { activeGame } from "../game/shared/index.ts";
import { generateToken } from "./auth.ts";
import { createBotsController } from "./bots-controller.ts";
import { parseServerConfig, type ServerConfig } from "./config.ts";
import { createHttpApp } from "./http.ts";
import { RoomService } from "./room-service.ts";
import { createMemoryRoomStore } from "./room-store.ts";
import { createTelemetry } from "./telemetry.ts";
import { createTicker } from "./ticker.ts";
import { createTunnelTracker } from "./tunnel.ts";
import { createWsHub } from "./ws-server.ts";

export interface RunningServer {
  readonly port: number;
  readonly host: string;
  readonly service: RoomService<
    ReturnType<typeof activeGame.createInitialState>,
    Parameters<typeof activeGame.applyInput>[2],
    Parameters<typeof activeGame.applyAction>[2],
    ReturnType<typeof activeGame.projectForPlayer>,
    ReturnType<typeof activeGame.projectForProjector>
  >;
  close(): Promise<void>;
}

export async function startGameServer(config: ServerConfig): Promise<RunningServer> {
  const telemetry = createTelemetry(config.enableRuntimeLog);
  const tunnel = createTunnelTracker(config.publicOrigin);
  const store = createMemoryRoomStore(randomUUID());
  const remoteHostToken = generateToken();
  let actualPort = config.port;

  let wsHubRef: ReturnType<typeof createWsHub> | undefined;

  const service = new RoomService(activeGame, store, {
    onLobbyChanged: (lobby) => wsHubRef?.broadcastLobby(lobby),
    onReset: (epoch, lobby) => wsHubRef?.broadcastReset(epoch, lobby),
    onSeatKicked: (seatId) => wsHubRef?.kickSeat(seatId),
    getJoinUrl: () => tunnel.getOrigin() ?? `http://127.0.0.1:${actualPort}`,
    isSeatConnected: (seatId) => wsHubRef?.isSeatConnected(seatId) ?? false,
  });

  const wsHub = createWsHub({
    config,
    getPort: () => actualPort,
    remoteHostToken,
    service,
    telemetry,
  });
  wsHubRef = wsHub;

  const bots = createBotsController(service);
  const app = await createHttpApp({
    config,
    getPort: () => actualPort,
    remoteHostToken,
    tunnel,
    service,
    bots,
    wsHub,
  });

  const ticker = createTicker(service, telemetry, {
    tickRate: activeGame.config.tickRate,
    snapshotRate: activeGame.config.snapshotRate,
    onBroadcast: (slot, stride, tick) => wsHub.broadcastWorld(slot, stride, tick),
    getConnectedHumanCount: () => wsHub.getConnectedHumanCount(),
    onLobbyPulse: () => wsHub.broadcastLobby(service.getLobbySnapshot()),
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    const onError = (err: NodeJS.ErrnoException) => rejectListen(err);
    app.server.once("error", onError);
    app.server.listen(config.port, config.host, () => {
      app.server.off("error", onError);
      const addr = app.server.address() as AddressInfo | null;
      if (addr) actualPort = addr.port;
      resolveListen();
    });
  });

  ticker.start();

  return {
    port: actualPort,
    host: config.host,
    service,
    async close(): Promise<void> {
      ticker.stop();
      wsHub.close();
      await app.close();
      telemetry.close();
    },
  };
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").at(-1) ?? "");

if (isEntrypoint && process.argv[1]?.includes("src") && process.argv[1]?.includes("main")) {
  const cfgResult = parseServerConfig();
  if (cfgResult.status === "error") {
    console.error(`Config error: ${cfgResult.error.message}`);
    process.exit(1);
  }
  const config = cfgResult.value;
  try {
    const running = await startGameServer(config);
    console.log(
      [
        "",
        `${activeGame.config.title} ready (${config.dev ? "dev" : "production"})`,
        `  Students:  http://127.0.0.1:${running.port}/`,
        `  Host:      http://127.0.0.1:${running.port}/host`,
        `  Projector: http://127.0.0.1:${running.port}/projector`,
        ...(config.dev ? [`  Dev:       http://127.0.0.1:${running.port}/dev`] : []),
        `  Tunnel:    cloudflared tunnel --url http://127.0.0.1:${running.port}`,
        "",
      ].join("\n"),
    );

    const shutdown = () => {
      void running.close().then(() => process.exit(0));
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  } catch (err) {
    const nodeErr = err as NodeJS.ErrnoException;
    if (nodeErr.code === "EADDRINUSE") {
      console.error(
        `Port ${config.port} is already in use. Stop the previous server or pass --port ${config.port + 1}.`,
      );
    } else {
      console.error(`Server failed to start: ${nodeErr.message}`);
    }
    process.exit(1);
  }
}
