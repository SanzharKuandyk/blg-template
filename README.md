# BLG Template

Personal starter framework for **Browser Lecture Games** (projector + student phones).
Node 26 native TS, Vue 3, raw `ws`, Zod, `better-result`, Biome, Canvas2D.

## Run a lecture

```powershell
npm ci --ignore-scripts
npm start
cloudflared tunnel --url http://127.0.0.1:3000
```

- **Host** (local PC only): `http://127.0.0.1:3000/host`
- **Projector**: `http://127.0.0.1:3000/projector`
- **Students**: scan the QR code (updates automatically to the `*.trycloudflare.com` URL)

No accounts or recovery codes — students enter a name, get a reconnect cookie, and can late-join mid-match. Pass `--host-pin 1234` only if you want remote host access.

## Dev

```powershell
npm run dev
```

Open `http://127.0.0.1:3000/dev` for side-by-side host, projector, iPhone portrait/landscape previews, bot spawning, phase jumps, and simulated latency.

## New game

```powershell
npm run scaffold -- ../my-game "My Game"
```

Then edit only `src/game/` (`shared/` for simulation & projection, `client/` for Canvas2D renderer & HUD). Leave `src/server/` and `src/client/` alone.

## Scripts

- `npm run check` — Biome lint + all 3 TS configs + `node --test`
- `npm run test:e2e` — Playwright (desktop, projector, Android, iPhone portrait & landscape-notch)
- `npm run test:load` — 100 players + 50 reconnects
- `npm run test:tunnel` — live `cloudflared` quick tunnel check
- `npm run verify:all` — full gate summary to `artifacts/verify-summary.json`

Append `?perf=1` on a phone URL to record and copy frame/draw timing JSON.
