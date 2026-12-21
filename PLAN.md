# BLG Template (`blg-template`) — Complete Architecture & Implementation Plan

> **Purpose:** Build a clean, fast, maintainable, supply-chain-safe **Browser Lecture Games (BLG)** template at `C:\Projects\GamesForStudents\blg-template`.
> Every future projector + student classroom game can be scaffolded from this template in seconds without re-solving Cloudflare tunnels, iPhone safe-area overflows, messy TypeScript, multiplayer reconnection, or 60 FPS continuous-world rendering.
>
> **Audience:** Self-contained blueprint — any developer or AI agent with **zero prior context** can execute this plan verbatim from Phase 0 to Phase 7.

---

## 1. Sibling Audit & Why Projects Kept Looping

All 5 sibling projects under `C:\Projects\GamesForStudents\` (`card-game`, `deep-shift`, `dungeon-crawlerlike`, `lowtide`, `scrapfleet`) were audited.

### What Worked vs. What Caused Endless Loops

| Project | Best Patterns to Keep | Recurring Traps / Loops to Eliminate |
| --- | --- | --- |
| **`lowtide`** | Single-port `node:http` + `ws` (0 Fastify/Express); Node 26 native TS strip-types; loopback/proxy-header `isLocalControl`; HTTP/HTTPS-aware `originOK` & `Secure` cookie; staggered snapshots; `bufferedAmount` backpressure; bitmask motion delta; suspension-safe `connection-watchdog.ts`; duplicate-tab takeover (`Play here`); background-tab snapshot pause; adaptive `RenderBudget` guard; offscreen sprite decode cache; `?perf=1` phone recorder; single persistent canvas (WebKit finding). | 1,126-line monolithic `src/server/main.ts`; `req: any`; no `tsconfig.json`, no linter/formatter; missing Vite `allowedHosts: true`; hardcoded `C:/DevTools/cloudflared.exe`. |
| **`dungeon-crawlerlike`** | Vite `server.allowedHosts: true` + `fs.deny`; auto-detected `*.trycloudflare.com` `/api/share` updating localhost QR; pre-compressed Brotli/Gzip immutable asset cache; Biome formatter/linter; path deny-list (`403`); solo `/#/test` playground idea. | Heavy Phaser 4 + Express + Socket.IO + 37 server files; over-engineered secret keys (`installationKey`, `bootstrapSecret`, `recoveryCode`, `creationKeyHash`); accidental `"node": "24.21.0"` in `dependencies`; separate server compile step. |
| **`deep-shift`** | Clean security headers; `npm audit && npm audit signatures`; 100-join/50-reconnect tunnel test; Worker-thread `node:sqlite` recipe (optional). | Fastify + Socket.IO bloat; missing Vite `allowedHosts: true`; CSRF + cookie ceremony; hardcoded `cloudflared` path. |
| **`scrapfleet`** | Anchored `frameDue()` rAF cadence (fixes WebKit frame-skipping); `SceneInterpolator` with teleport snap; compact numeric tuples; `noUncheckedIndexedAccess`; real student feedback in `issues.txt` (phone auto-zoom, bad move+aim controls, high ship inertia, unclear roles). | Fastify + Socket.IO bloat; missing Vite `allowedHosts: true`; `JSON.stringify` deep comparisons inside client receive path. |
| **`card-game`** | `erasableSyntaxOnly` + `verbatimModuleSyntax` + `allowImportingTsExtensions` for Node 26; `100dvh` + `--safe-*` CSS vars. | Heavy stack (ESLint + Prettier + Fastify + Pinia + Vue Router + Socket.IO); **10 throwaway `scripts/inspect-*.ts` scripts** because multiplayer layout testing had no built-in dev playground; zero tunnel handling. |

### The 5 Root Causes This Template Solves Once and For All
1. **Tunnel breakage:** Single-port HTTP + WS + Vite middleware (`allowedHosts: true`), relative client URLs, HTTPS-aware cookies, and automatic `*.trycloudflare.com` QR detection.
2. **Overcomplicated classroom auth:** Classroom lecture games do **NOT** need secret keys, bootstrap tokens, recovery codes, or CSRF dances. Students get a simple reconnect cookie + **frictionless late-join into active matches**; `/host` works instantly on loopback with zero login.
3. **iPhone overflow & zoom bugs:** `viewport-fit=cover`, single `.safe-frame` inset container, `100svh`/`100dvh` (never bare `100vh`), `.play-locked` scroll lock, `>=16px` inputs (stops iOS auto-zoom), `>=48px` touch targets, `visualViewport` keyboard handling, multi-touch `PointerEvent` capture, and a **game-agnostic Playwright safe-area test suite**.
4. **Slow solo iteration loops:** A built-in local-only **`/dev` Playground** (split-screen Host + Projector + iPhone Portrait + iPhone Landscape + one-click **+1 / +5 / +25 / +99 Bot Players** + phase jumpers + simulated latency) replaces throwaway inspection scripts.
5. **Rewriting boilerplate & AI drift:** A strict **Game Plugin Seam (`src/game/`)** + a root **`AGENTS.md`** guardrail file + **`npm run scaffold`** ensure every future game only touches `src/game/` while inheriting clean TypeScript, Biome formatting, `better-result`, networking, rendering, and tests.

---

## 2. Environment & Supply-Chain Policy

### Verified Local Toolchain
- **Node.js:** `v26.12.1` (native TS `strip-types`, `--watch-path`, `node:test`)
- **npm:** `11.20.0` (matches all 5 siblings; `package-lock.json` committed)
- **cloudflared:** `2026.10.3` (on `PATH` — always resolve `process.env.CLOUDFLARED_PATH ?? "cloudflared"`, never hardcode `C:\DevTools\cloudflared.exe`)
- **git:** `2.55.0.windows.5`

### Supply-Chain Rules (Mandatory)
1. **Minimum Release Age >= 14 days:** Current date is `2026-12-21`. Every pinned version below was published **on or before `2026-12-07`** (verified live via `registry.npmjs.org`). Brand-new 0–4 day releases (`vue@3.5.48`, `vite@8.4.5`, `ws@8.23.4`, `typescript@7.1.2`) are intentionally skipped.
2. **Exact pins only:** Never use `^`, `~`, `*`, or `latest` in `package.json`.
3. **Disable lifecycle scripts:** Commit `.npmrc`:
   ```ini
   ignore-scripts=true
   save-exact=true
   fund=false
   audit=true
   ```
   Install with `npm install --ignore-scripts` (initial) and `npm ci --ignore-scripts` thereafter.
4. **Never list `"node"` in `dependencies`:** Use `"engines": { "node": ">=26.12.1" }`.
5. **Automated Supply-Chain Gate (`scripts/verify-deps.ts`):** Checks every direct dep & `package-lock.json` node:
   - Exact version pin check in `package.json`
   - Direct dependencies published `>= 14` days ago and not deprecated (`registry.npmjs.org`)
   - All `package-lock.json` `resolved` URLs originate from `https://registry.npmjs.org/`
   - Reports/fails on unexpected `hasInstallScript` entries in `package-lock.json`
   - Queries `https://api.osv.dev/v1/querybatch` for known advisories across all locked packages
   - Runs `npm audit --audit-level=moderate` and `npm audit signatures`

### Verified Dependency Manifest (Audited `2026-12-21`)

#### Runtime `dependencies` (5 packages)

| Package | Pinned Version | Published | Age | Direct Deps | Provenance | Weekly DL | License | Purpose |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **`better-result`** | **`3.0.1`** | `2026-08-11` | ~4.3 mo (created `2026-01-09`) | **0** | **Yes** | 12.8M | MIT | Explicit `Result<T, E>`, `TaggedError`, `Result.gen` |
| **`vue`** | **`3.5.47`** | `2026-12-03` | 18 days | 5 | **Yes** | 29.6M | MIT | Thin UI shell (lobby, HUD, host, projector, `/dev`) |
| **`ws`** | **`8.23.1`** | `2026-11-27` | 24 days | **0** | No (`lpinca`, since 2011) | 500M | MIT | Raw WebSocket server, exact backpressure control |
| **`zod`** | **`4.6.7`** | `2026-10-12` | 70 days | **0** | **Yes** | 521M | MIT | Boundary validation (env, HTTP, WS, game schemas) |
| **`qrcode`** | **`1.5.4`** | `2024-08-05` | 2+ yrs | 3 | No (stable since 2024) | 43.9M | MIT | Server-side SVG QR generation (`/api/qr`) |

> **`better-result@3.0.1` verdict:** Cleared — 0 dependencies, npm SLSA provenance attestation, MIT, 12.8M weekly downloads, maintained by `dmmulroy`, latest release stable for >4 months.

#### `devDependencies` (9 packages)

| Package | Pinned Version | Published | Age | Direct Deps | Provenance | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| **`@biomejs/biome`** | **`2.6.10`** | `2026-12-03` | 18 days | **0** | **Yes** | Formatting + linting + import sorting (replaces ESLint + Prettier + 35 deps) |
| **`@playwright/test`** | **`1.65.2`** | `2026-12-01` | 20 days | 1 | **Yes** | Cross-platform E2E & iPhone safe-area checks |
| **`@types/node`** | **`26.6.11`** | `2026-11-26` | 25 days | 1 | No (DefinitelyTyped) | Node 26 types |
| **`@types/qrcode`** | **`1.5.6`** | `2025-10-24` | 14 mo | 1 | No (DefinitelyTyped) | `qrcode` types |
| **`@types/ws`** | **`8.18.2`** | `2026-09-29` | 83 days | 1 | No (DefinitelyTyped) | `ws` types |
| **`@vitejs/plugin-vue`** | **`6.1.1`** | `2026-12-02` | 19 days | 1 | **Yes** | Vue SFC support in Vite |
| **`typescript`** | **`6.0.3`** | `2026-04-16` | 8 mo | **0** | No (Microsoft) | TS 6.x (0 deps, proven with `vue-tsc` + `erasableSyntaxOnly`) |
| **`vite`** | **`8.4.1`** | `2026-12-02` | 19 days | 5 | **Yes** | Client bundler + dev middleware |
| **`vue-tsc`** | **`3.4.0`** | `2026-12-05` | 16 days | 2 | **Yes** | Strict type-checking for `.vue` SFCs |

> **Why NOT Fastify / Express / Socket.IO / Phaser / Pinia / Vue Router / Vitest?**
> - Raw `node:http` + `ws` eliminates ~25+ packages, removes HTTP polling storms behind Cloudflare Tunnel, and exposes `ws.bufferedAmount` directly.
> - Only 4 routes (`/`, `/host`, `/projector`, local `/dev`) -> ~40-line History API composable (`src/client/router.ts`).
> - Built-in `node:test` + `node:assert/strict` runs natively on Node 26 with 0 extra deps.
> - **Optional WebGL2 upgrade:** `pixi.js@8.23.0` (`2026-11-11`, provenance: **Yes**, MIT, 2.1M/wk) is pre-verified to plug into the `Renderer` interface when a game genuinely needs 500+ animated sprites or shaders.

---

## 3. Architecture & Directory Layout (Strict Framework vs. Game Separation)

**Golden Rule:** Everything game-specific lives inside **`src/game/`**. Everything outside `src/game/` (`src/shared/`, `src/server/`, `src/client/`) is generic, reusable framework code. Creating a new lecture game should NEVER require editing `src/server/` or `src/client/`.

```text
C:\Projects\GamesForStudents\blg-template\
├── .editorconfig
├── .gitignore
├── .npmrc                        # ignore-scripts=true, save-exact=true, fund=false, audit=true
├── AGENTS.md                     # Guardrails for future AI sessions building games on this template
├── PLAN.md                       # This blueprint
├── README.md                     # Quick start, tunnel workflow, "Build a New Game in 5 Steps"
├── biome.json                    # Formatting, linting, import sorting, Vue SFC support
├── index.html                    # viewport-fit=cover, theme-color, clean SPA mount
├── package.json                  # Exact pinned deps, engines.node >=26.12.1
├── package-lock.json
├── playwright.config.ts          # Desktop, Projector, iPhone Portrait/Landscape-Notch, Android
├── tsconfig.json                 # IDE convenience config (do NOT use project references w/ noEmit)
├── tsconfig.base.json            # Shared strict compiler options
├── tsconfig.shared.json          # Pure ES2023 ONLY (no DOM, no Node) -> src/shared + src/game/shared
├── tsconfig.server.json          # Node 26 ONLY (no DOM) -> src/server + shared + scripts + unit/int tests
├── tsconfig.client.json          # DOM + vite/client (no Node) -> src/client + src/game/client + shared
├── vite.config.ts                # Vue plugin, allowedHosts: true, fs.deny, build outDir dist/client
├── scripts/
│   ├── verify-deps.ts            # Exact pins, >=14d age, registry URLs, install scripts, OSV, npm audit
│   ├── verify-tunnel.ts          # Spawns server + cloudflared from PATH, tests routes/QR/100 joins/50 reconnects
│   ├── load-test.ts              # 100 simulated players + 50 reconnects + event-loop/bandwidth stats
│   ├── verify-all.ts             # Single golden gate writing artifacts/verify-summary.json
│   └── scaffold.ts               # `npm run scaffold -- ../my-game`: clones clean template into sibling dir
├── src/
│   ├── shared/                   # PURE FRAMEWORK CORE (zero Node, zero DOM, zero Vue)
│   │   ├── errors.ts             # better-result@3.0.1 TaggedError classes + wire error serializer
│   │   ├── game-contract.ts      # Generic GameDefinition<...> seam implemented by src/game/
│   │   ├── protocol.ts           # Zod v4 schemas for REST bodies & WS client/server envelopes
│   │   ├── delta.ts              # Quantized floats, entity diff/patch, bitmask motion packing
│   │   ├── pool.ts               # Generic zero-GC ObjectPool<T>
│   │   ├── spatial-hash.ts       # O(1) 2D SpatialHashGrid<T> (radius & AABB frustum queries)
│   │   ├── math.ts               # clamp, lerp, distSq, wrap, angleLerp, seeded PRNG (mulberry32)
│   │   ├── types.ts              # SeatView, CrewView, LobbySnapshot, Phase, RoleDef, HudSummary
│   │   └── constants.ts          # Default caps (maxPlayers=100, maxNameLen=16, maxPayload=16KB)
│   ├── game/                     # <=== SWAP THIS SINGLE FOLDER TO CREATE A NEW GAME ===>
│   │   ├── shared/               # Pure TS (runs on server AND client; zero Node/DOM/Vue)
│   │   │   ├── config.ts         # Game title, world bounds, team/role config, control layout, tuning
│   │   │   ├── types.ts          # GameState, Entity, PlayerInput, GameAction, WireWorld, HudData
│   │   │   ├── schemas.ts        # Zod schemas for game-specific input & discrete actions
│   │   │   ├── simulation.ts     # Pure deterministic simulation (create, join, leave, input, action, step)
│   │   │   ├── projection.ts     # Per-peer spatial interest culling + projector overview projection
│   │   │   ├── bots.ts           # Simple AI driver for `/dev` playground + load tests
│   │   │   └── index.ts          # Exports `activeGame: GameDefinition<...>`
│   │   └── client/               # Browser-only game presentation (renderer + HUD labels)
│   │       ├── renderer.ts       # Canvas2D implementation of Renderer<ClientWorld> (chunked + pooled FX)
│   │       └── hud.ts            # Extracts compact HudSummary + leaderboard from ClientWorld
│   ├── server/                   # NODE ONLY FRAMEWORK (never edit per game)
│   │   ├── main.ts               # CLI/env boot, graceful SIGINT/SIGTERM, EADDRINUSE message
│   │   ├── config.ts             # Parses PORT, HOST, PUBLIC_ORIGIN, HOST_PIN, --dev, --allow-remote-host
│   │   ├── security.ts           # originOK, isHttpsRequest, isLocalHostRequest, deny-list, CSP/headers
│   │   ├── compressed-assets.ts  # Startup Brotli q4 + Gzip cache for immutable /assets/*
│   │   ├── tunnel.ts             # Auto-detect *.trycloudflare.com / PUBLIC_ORIGIN + /api/share
│   │   ├── auth.ts               # Simple blg_seat cookie + loopback /host check (zero secret keys!)
│   │   ├── room-store.ts         # RoomStore interface + fast in-memory default
│   │   ├── room-service.ts       # Result-based join (incl. late-join), crew/role, host cmds, receipts
│   │   ├── bots-controller.ts    # Dev-only server bot spawner (+1/+5/+25/+99) wired to game.driveBot
│   │   ├── ticker.ts             # Fixed-timestep sim loop (30Hz) + staggered broadcast (15Hz)
│   │   ├── ws-server.ts          # WS upgrade, dup-tab lease (4002), visibility pause, backpressure
│   │   ├── telemetry.ts          # Event-loop p95, snapshot ms/bytes, optional rotating JSONL log
│   │   ├── http.ts               # REST routes, /api/qr SVG, /api/dev/* (dev+loopback only), static/Vite
│   │   └── errors.ts             # Server TaggedErrors (ConfigError, StorageError)
│   └── client/                   # BROWSER ONLY FRAMEWORK (never edit per game)
│       ├── main.ts               # Mount Vue app, global error fallback
│       ├── App.vue               # Route switcher (/, /host, /projector, dev-only /dev) + Banner + Toast
│       ├── router.ts             # Tiny History API router
│       ├── network/
│       │   ├── api.ts            # Relative fetch wrapper returning Result<T, ApiError>
│       │   ├── client-socket.ts  # WS lifecycle, backoff+jitter, dup-tab 4002, visibilitychange, resync
│       │   ├── watchdog.ts       # Pure suspension-safe transport watchdog (setInterval, NOT rAF)
│       │   ├── world-buffer.ts   # Non-reactive mutable snapshot store (zero Vue proxy overhead!)
│       │   └── state.ts          # Thin shallowRef bridge (throttled <=6Hz HUD + lobby + toasts)
│       ├── input/
│       │   ├── input-manager.ts  # Unified keyboard + mouse + touch state -> throttled <=20Hz WS input
│       │   ├── touch-controls.ts # Multi-touch PointerEvent + setPointerCapture (stick + buttons)
│       │   ├── keyboard.ts       # Desktop WASD/Arrows/Space/Shift/1-4 with blur cleanup
│       │   └── wake-lock.ts      # Safe Screen Wake Lock helper (re-acquires on visibilitychange)
│       ├── audio/
│       │   └── sfx.ts            # Tiny zero-asset WebAudio procedural synth (projector-friendly, muteable)
│       ├── render/
│       │   ├── types.ts          # Renderer<TState> interface (swap Canvas2D <-> PixiJS 8)
│       │   ├── camera.ts         # Camera2D (damped follow, zoom, reduced-motion shake, viewport AABB)
│       │   ├── loop.ts           # Anchored rAF loop using frameDue() cadence
│       │   ├── budget.ts         # Adaptive RenderBudget (2 gaps >=250ms in 15s -> compact 30fps/0.75 DPR)
│       │   ├── interpolator.ts   # Adaptive snapshot lerp [50..160ms] + teleport snap threshold
│       │   ├── chunk-cache.ts    # OffscreenCanvas/canvas 512x512 chunked background cache + LRU(24)
│       │   ├── assets.ts         # Throttled async img.decode() (max 2 concurrent) + capped surface cache
│       │   └── perf-overlay.ts   # Opt-in ?perf=1 stats collector + 20s JSON report copy/download
│       ├── composables/
│       │   └── useViewport.ts    # visualViewport live size, offsetTop, isKeyboardOpen, orientation
│       ├── components/
│       │   ├── ConnectionBanner.vue  # Reconnecting / paused / superseded ("Play here") / reset banner
│       │   ├── ToastStack.vue        # Renders typed TaggedError user messages cleanly
│       │   ├── GameCanvas.vue        # Single persistent <canvas>, ResizeObserver, DPR clamp, contextlost
│       │   ├── VirtualControls.vue   # Config-driven safe-area thumbstick + 1..3 action buttons
│       │   ├── QrCard.vue            # <img src="/api/qr"> + auto-updating tunnel URL + copy button
│       │   └── PerfOverlay.vue       # Mounted only when ?perf=1
│       ├── views/
│       │   ├── PlayerView.vue        # Scrollable Join/Lobby/Crew -> locked Play HUD -> Results
│       │   ├── HostView.vue          # QR, lobby roster + kick, Start/Pause/Reset/Stress, tunnel status
│       │   ├── ProjectorView.vue     # Full-arena overview, readable top-5 leaderboard, timer, QR corner
│       │   └── DevPlaygroundView.vue # Dev+loopback only: multi-viewport iframes, +N bots, latency, phase jump
│       └── styles/
│           ├── tokens.css            # Design tokens, high-contrast palette, z-index scale
│           ├── safe-area.css         # --safe-*, 100svh/100dvh, .play-locked, .safe-frame, breakpoints
│           └── base.css              # Reset, >=16px inputs, >=48px touch targets, focus-visible
└── tests/
    ├── unit/
    │   ├── delta.test.ts             # Diff/patch, bitmask motion, keyframe reset
    │   ├── spatial-hash.test.ts      # Insert/update/remove/radius/AABB queries
    │   ├── pool.test.ts              # Acquire/release/reset, bounded capacity
    │   ├── watchdog.test.ts          # Suspension grace, probe, reconnect thresholds
    │   ├── render-budget.test.ts     # 2 stalls >=250ms in 15s -> compact; visibility reset
    │   ├── security.test.ts          # originOK, isLocalHostRequest spoofing, HTTPS cookies
    │   ├── room-service.test.ts      # Join, late-join during playing, crew switch, host cmds, receipts
    │   └── simulation.test.ts        # Deterministic seeded step, bounds, pulse, +50 stress wave, culling
    ├── integration/
    │   └── server.test.ts            # Full HTTP+WS lifecycle, tunnel headers, dup-tab 4002, visibility pause, /api/qr, deny-list
    └── e2e/
        ├── safe-area.spec.ts         # Game-agnostic overflow/notch/48px/16px/overlap check across 5 viewports
        └── gameplay.spec.ts          # Host + Projector + 4 Players join, late-join mid-match, move, pulse, reload reconnect, reset
```

---

## 4. The `GameDefinition` Plugin Seam (`src/shared/game-contract.ts`)

This interface is what keeps every future game cleanly isolated inside `src/game/`:

```ts
import type { Result } from "better-result";
import type { z } from "zod";
import type { DomainError } from "./errors.ts";
import type { Phase, RoleDef, SeatInfo, StandingEntry } from "./types.ts";

export interface ControlButtonDef {
  readonly id: string;           // e.g. "primary", "secondary"
  readonly label: string;        // e.g. "Pulse"
  readonly keyHint: string;      // e.g. "Space"
  readonly kind: "primary" | "secondary";
}

export interface GameConfig {
  readonly id: string;
  readonly title: string;
  readonly worldWidth: number;
  readonly worldHeight: number;
  readonly tickRate: number;          // default 30
  readonly snapshotRate: number;      // default 15 (must divide tickRate or use accumulator)
  readonly roundDurationSec: number;  // default 180
  readonly teamMode: "solo" | "teams";
  readonly maxTeamSize: number;       // ignored when teamMode === "solo"
  readonly allowLateJoin: boolean;    // DEFAULT: true! Missing students can join mid-match
  readonly autoPauseOnMassDrop: boolean;
  readonly roles?: readonly RoleDef[];
  readonly controls: {
    readonly joystick: boolean;
    readonly buttons: readonly ControlButtonDef[];
  };
}

export interface GameDefinition<
  TState,
  TInput,
  TAction,
  TPlayerSnapshot,
  TProjectorSnapshot,
> {
  readonly config: GameConfig;
  readonly inputSchema: z.ZodType<TInput>;
  readonly actionSchema: z.ZodType<TAction>;

  createInitialState(seed: number): TState;
  onPlayerJoin(state: TState, seat: SeatInfo, phase: Phase): void;
  onPlayerLeave(state: TState, seatId: string): void;
  applyInput(state: TState, seatId: string, input: TInput): void;
  applyAction(state: TState, seatId: string, action: TAction): Result<void, DomainError>;
  applyHostCommand?(state: TState, command: string, payload?: unknown): Result<void, DomainError>;
  step(state: TState, dt: number, tick: number): void;

  /** Interest-culled view for one student (or spectator if seatId is null). */
  projectForPlayer(state: TState, seatId: string | null): TPlayerSnapshot;
  /** Compact full-arena overview for the classroom projector. */
  projectForProjector(state: TState): TProjectorSnapshot;
  /** Standings for lobby/projector/results podium. */
  getStandings(state: TState): readonly StandingEntry[];
  /** Optional bot input generator for /dev playground & load tests. */
  driveBot?(state: TState, seatId: string, tick: number): TInput;
}
```

---

## 5. TypeScript, `better-result@3.0.1`, & Biome Configuration

### Strict TypeScript Without Project-Reference `noEmit` Conflicts

**Important:** Do NOT use `"references"` in `tsconfig.json` alongside `"noEmit": true` (TypeScript requires `"composite": true` and forbids `"noEmit": true` on referenced projects). Instead, run each standalone boundary config independently:

- **`tsconfig.base.json`**:
  ```json
  {
    "compilerOptions": {
      "target": "ES2023",
      "strict": true,
      "noUncheckedIndexedAccess": true,
      "noImplicitOverride": true,
      "noPropertyAccessFromIndexSignature": true,
      "noFallthroughCasesInSwitch": true,
      "verbatimModuleSyntax": true,
      "erasableSyntaxOnly": true,
      "allowImportingTsExtensions": true,
      "isolatedModules": true,
      "skipLibCheck": true,
      "noEmit": true
    }
  }
  ```
- **`tsconfig.shared.json`**: extends base, `"module": "NodeNext"`, `"moduleResolution": "NodeNext"`, `"lib": ["ES2023"]`, `"types": []`, includes `src/shared/**/*.ts`, `src/game/shared/**/*.ts`. *(Guarantees zero Node or DOM leaks into shared game code!)*
- **`tsconfig.server.json`**: extends base, `"module": "NodeNext"`, `"moduleResolution": "NodeNext"`, `"lib": ["ES2023"]`, `"types": ["node"]`, includes `src/server/**/*.ts`, `src/shared/**/*.ts`, `src/game/shared/**/*.ts`, `scripts/**/*.ts`, `tests/unit/**/*.ts`, `tests/integration/**/*.ts`.
- **`tsconfig.client.json`**: extends base, `"module": "ESNext"`, `"moduleResolution": "Bundler"`, `"lib": ["ES2023", "DOM", "DOM.Iterable"]`, `"types": ["vite/client"]`, includes `src/client/**/*.ts`, `src/client/**/*.vue`, `src/game/client/**/*.ts`, `src/game/client/**/*.vue`, `src/shared/**/*.ts`, `src/game/shared/**/*.ts`.
- **`tsconfig.json`** (root IDE convenience only): extends base, `"module": "ESNext"`, `"moduleResolution": "Bundler"`, `"lib": ["ES2023", "DOM", "DOM.Iterable"]`, `"types": ["node", "vite/client"]`, includes `src/**`, `scripts/**`, `tests/**`, `*.ts`.
- **Rule for relative imports:** Always include `.ts` extension on relative TypeScript imports (`import { clamp } from "./math.ts";`) — works natively in both Node 26 and Vite 8. Never use `enum` or constructor parameter properties (`erasableSyntaxOnly`).

### `biome.json`
```json
{
  "$schema": "https://biomejs.dev/schemas/2.6.10/schema.json",
  "vcs": { "enabled": true, "clientKind": "git", "useIgnoreFile": true },
  "files": {
    "includes": [
      "**",
      "!dist",
      "!data",
      "!node_modules",
      "!test-results",
      "!playwright-report",
      "!artifacts"
    ]
  },
  "formatter": {
    "enabled": true,
    "indentStyle": "space",
    "indentWidth": 2,
    "lineWidth": 100
  },
  "javascript": {
    "formatter": { "quoteStyle": "double", "semicolons": "always" }
  },
  "assist": {
    "enabled": true,
    "actions": { "source": { "organizeImports": "on" } }
  },
  "html": {
    "experimentalFullSupportEnabled": true,
    "formatter": { "enabled": true, "indentScriptAndStyle": true }
  },
  "linter": {
    "enabled": true,
    "rules": {
      "recommended": true,
      "suspicious": { "noExplicitAny": "error", "noConsole": "off" },
      "style": { "useImportType": "error", "noNonNullAssertion": "warn" },
      "correctness": { "noUnusedVariables": "error", "noUnusedImports": "error" }
    }
  }
}
```
> Verify `biome check .` on `.vue` files right in Phase 5; if any Vue 3.5 macro produces a false positive under `experimentalFullSupportEnabled`, narrow ONLY that specific rule in `overrides` for `*.vue`.

### `package.json` Scripts (Windows PowerShell + POSIX Safe)
```json
{
  "scripts": {
    "dev": "node --watch-path=src/server --watch-path=src/shared --watch-path=src/game/shared src/server/main.ts --dev",
    "build": "vite build",
    "start": "npm run build && node src/server/main.ts",
    "typecheck": "tsc -p tsconfig.shared.json --noEmit && tsc -p tsconfig.server.json --noEmit && vue-tsc -p tsconfig.client.json --noEmit",
    "lint": "biome check .",
    "format": "biome check --write .",
    "test": "node --test tests/unit tests/integration",
    "test:e2e": "playwright test",
    "test:load": "node scripts/load-test.ts",
    "test:tunnel": "node scripts/verify-tunnel.ts",
    "verify:deps": "node scripts/verify-deps.ts",
    "verify:all": "node scripts/verify-all.ts",
    "scaffold": "node scripts/scaffold.ts",
    "check": "npm run lint && npm run typecheck && npm test"
  }
}
```
> Notice two cross-platform fixes:
> 1. `node --test tests/unit tests/integration` passes **directories** (no shell glob expansion needed on Windows `cmd.exe`!).
> 2. `--watch-path` watches ONLY server & shared logic so editing `.vue`/`.css`/canvas code triggers instant Vite HMR without restarting the server or disconnecting test clients!

### `better-result@3.0.1` Conventions (Exact v3 API)

- `TaggedError("Tag")<{ ... }> {}` — **no trailing `()`** (v2 syntax is invalid in v3).
- Sync workflows: `Result.gen(function* () { const x = yield* step(); return Result.ok(x); })`.
- Async workflows: `Result.gen(async function* () { const x = yield* Result.await(asyncStep()); return Result.ok(x); })`.
- Exhaustive boundary mapping via `.match({ ok, err })` or `error._tag` switch -> HTTP status + `{ error: { tag, message } }` -> client `ToastStack.vue`.
- **Boundary rule:** Use `Result` for config, HTTP parsing/fetching, WS decoding, join/crew/action/host commands, and storage. Keep the 30 Hz physics step and 60 FPS Canvas2D draw calls allocation-free (no `Result` wrapping per entity per frame!).

```ts
// src/shared/errors.ts
import { Result, TaggedError } from "better-result";
import type { z } from "zod";

export class ValidationError extends TaggedError("ValidationError")<{
  readonly message: string;
  readonly field?: string;
}> {}

export class UnauthorizedError extends TaggedError("UnauthorizedError")<{
  readonly message: string;
}> {}

export class RoomFullError extends TaggedError("RoomFullError")<{
  readonly maxPlayers: number;
  readonly message: string;
}> {}

export class InvalidPhaseError extends TaggedError("InvalidPhaseError")<{
  readonly current: string;
  readonly message: string;
}> {}

export class NotFoundError extends TaggedError("NotFoundError")<{
  readonly message: string;
}> {}

export class RateLimitError extends TaggedError("RateLimitError")<{
  readonly message: string;
}> {}

export type DomainError =
  | ValidationError
  | UnauthorizedError
  | RoomFullError
  | InvalidPhaseError
  | NotFoundError
  | RateLimitError;

export function parseWithSchema<T>(
  schema: z.ZodType<T>,
  input: unknown,
): Result<T, ValidationError> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return Result.ok(parsed.data);
  const first = parsed.error.issues[0];
  return Result.err(
    new ValidationError({
      message: first?.message ?? "Invalid input.",
      field: first?.path.join(".") || undefined,
    }),
  );
}
```

---

## 6. Classroom-First Auth, Single-Port Hosting & Cloudflare Tunnel

### Dead-Simple Classroom Access Model (Zero Secret Keys!)
This is a lecture game — friction kills classroom momentum:
1. **Students (`/`):**
   - Enter display name (1–16 chars, Unicode NFKC normalized, control chars stripped) + optional crew/role -> `POST /api/join`.
   - Server issues ONE `HttpOnly; SameSite=Lax; Path=/; Max-Age=28800` cookie (`blg_seat=<24-byte-hex>`, with `; Secure` added automatically iff `isHttpsRequest(req)` is true).
   - **Late-join enabled by default (`allowLateJoin: true`):** If a match has already started (`phase === "playing"`), students who arrive late, lost cookies, or missed lobby can STILL join immediately and spawn right into the active match!
   - **Automatic reconnect:** Refreshing, reopening the link, or waking a locked iPhone calls `POST /api/resume` -> seamlessly resumes their seat and score in `lobby`, `playing`, or `results`.
   - **No secret keys, no recovery codes, no passwords, no accounts.**
   - **Duplicate-tab protection:** Each seat tracks `generation: number`. When a second tab connects with the same `blg_seat` cookie, the newer socket increments `generation` and closes the older socket with code **`4002`** (`"Superseded by another tab"`). The older tab **stops auto-reconnecting** and displays a simple **"Open in another tab — Tap to play here"** button!
2. **Host (`/host`):**
   - **Loopback (`http://127.0.0.1:3000/host` or `http://localhost:3000/host`):** Works immediately with **zero login and zero keys**! Verified strictly via `isLocalHostRequest(req, port)` (loopback Host header + loopback socket IP + **absence** of all proxy headers `forwarded`, `x-forwarded-for`, `x-forwarded-host`, `cf-connecting-ip`, `cf-ray`).
   - **Over Cloudflare Tunnel (`https://*.trycloudflare.com/host`):** Rejected (`403`) by default so students cannot accidentally hijack or reset the class game!
   - **Optional remote host opt-in:** Only if the lecturer explicitly starts with `--allow-remote-host` or `--host-pin <pin>` (env `HOST_PIN`), `/host` accepts remote HTTPS control (issuing a `blg_host` cookie).
3. **Projector (`/projector`):**
   - Read-only view — works both locally on the lecturer's HDMI screen and over tunnel if needed. Zero controls, zero secrets.

### Single-Port Tunnel Guarantee
```powershell
# Lecture run (production build — recommended for 30-100 students)
npm start
cloudflared tunnel --url http://127.0.0.1:3000

# Dev run (also works through tunnel!)
npm run dev
cloudflared tunnel --url http://127.0.0.1:3000
```
- **Vite config (`vite.config.ts`):**
  ```ts
  import { defineConfig } from "vite";
  import vue from "@vitejs/plugin-vue";

  export default defineConfig({
    plugins: [vue()],
    build: { target: "es2022", outDir: "dist/client" },
    server: {
      allowedHosts: true, // Required so *.trycloudflare.com works in dev mode
      fs: {
        deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/data/**", "**/src/server/**", "**/scripts/**"],
      },
    },
  });
  ```
- **Exact HTTP request pipeline (`src/server/http.ts`):**
  1. Malformed URI -> `400`; deny-list (`/^\/(?:data|\.git|\.env|src\/server|scripts)(?:\/|$)/i`) -> `403`.
  2. Security headers on all responses (`X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Content-Security-Policy` with `frame-ancestors 'self'`; relaxed inline script preamble only in `--dev`).
  3. **Auto tunnel detection (`src/server/tunnel.ts`):** Whenever a request arrives with `host` matching `^[a-z0-9-]+\.trycloudflare\.com$` AND `x-forwarded-proto === "https"`, record `publicOrigin = "https://" + host` (unless `PUBLIC_ORIGIN` env is set) and notify `/host` & `/projector` over WS so the QR code updates automatically even while `/host` stays open on `http://127.0.0.1:3000`!
  4. **REST endpoints:**
     - `GET /api/health` -> `{ ok: true, gameId, phase, players }`
     - `GET /api/share` -> `{ origin: publicOrigin }` (`Cache-Control: no-store`)
     - `GET /api/lobby` -> current `LobbySnapshot`
     - `GET /api/qr` -> `image/svg+xml` (`Cache-Control: no-store`) rendered via `<img src="/api/qr?v=...">` (zero XSS risk, zero client QR bundle!)
     - `POST /api/join` -> validate `originOK(req, true)`, join/late-join seat, set `blg_seat` cookie
     - `POST /api/resume` -> validate `originOK(req, true)`, verify `blg_seat` cookie against active `epoch`
     - `POST /api/host/auth` -> no-op `{ ok: true }` on loopback; checks optional `HOST_PIN` if remote opt-in enabled
     - `POST /api/dev/*` -> ONLY registered when `--dev` AND `isLocalHostRequest(req, port)` (spawn bots, jump phase, set simulated latency)
     - Unknown `/api/*` -> `404` JSON
  5. `GET /favicon.ico` -> tiny inline SVG icon (no 404 console spam).
  6. **Prod static serving:** Startup-cached Brotli q4 + Gzip for hashed `/assets/*` (`Cache-Control: public, max-age=31536000, immutable`, `Vary: Accept-Encoding`); safe path-traversal check for other `dist/client/*` files; SPA fallback (`dist/client/index.html`, `Cache-Control: no-cache`) for `/`, `/host`, `/projector`.
  7. **Dev serving (`--dev`):** Vite `middlewareMode: true` with `hmr: { server: httpServer }` and `allowedHosts: true`.
  8. **WebSocket upgrade (`/ws`):** Check `originOK(req, true)` (`403` if invalid); ignore non-`/ws` upgrade paths so Vite HMR upgrades pass through cleanly in dev mode.
  9. **Graceful errors:** Catch `EADDRINUSE` on `listen()` and print a clean message (`Port 3000 is already in use. Stop the previous server or pass --port 3001.`).
- **Client URL rule:** Zero hardcoded `localhost` or port anywhere in `src/client/` or `src/game/client/`. Always use relative `/api/...` and `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws`.

---

## 7. Wire Protocol, Networking & Classroom Resilience

1. **WS server settings:** `perMessageDeflate: false` (prevents zlib CPU burn on 100 sockets), `maxPayload: 16 * 1024`.
2. **Typed Zod v4 envelopes:**
   - Client -> Server: `hello`, `input`, `action` (with `commandId` + `epoch`), `hostCommand` (verified host), `visibility` (`{ hidden: boolean }`), `ping`, `resync`.
   - Server -> Client: `welcome` (epoch, seatId, role, gameConfig, lobby), `lobby` (on `rosterRevision`/phase change only), `world` (`seq`, `tick`, `full`, `patch`/`state`, `inputReset?`), `ack` (`commandId`, `ok`, `error?`), `pong`, `reset` (new `epoch`), `error` (`tag`, `message`).
3. **Compact quantized deltas (`src/shared/delta.ts`):**
   - Quantize positions/angles (`Math.round(n * 10) / 10`) before diffing.
   - Motion-only entity updates pack into `[id, bitmask, x?, y?, angle?]` tuples.
   - `full: true` keyframe sent on initial join, reconnect, tab return (`visibility: false`), epoch change, or after backpressure skip.
4. **Background-tab bandwidth saving:**
   - When client sends `{ type: "visibility", hidden: true }`, server sets `peer.suspended = true` and **stops sending `world` snapshots** (keeps WS ping/pong alive!).
   - On `{ type: "visibility", hidden: false }`, server clears `suspended`, clears baseline, and immediately sends a fresh `full: true` snapshot with `inputReset: true`.
5. **Backpressure guard:**
   - `ws.bufferedAmount >= 32 * 1024` -> skip snapshot, reset `peer.baseline = undefined` (forces keyframe when drained).
   - `ws.bufferedAmount >= 512 * 1024` -> close socket with code `4009` (`"Resynchronizing"`).
6. **Staggered broadcast slots:** Peers assigned `snapshotSlot = nextSlot++ % stride` so 100-player JSON serialization spreads evenly across ticks instead of spiking one tick.
7. **Idempotent discrete commands:** Bounded per-seat receipt map (max 256 entries) keyed by `commandId` + `epoch` so retries on flaky classroom Wi-Fi never double-apply.
8. **Suspension-safe client watchdog (`src/client/network/watchdog.ts`):**
   - Polls on `setInterval(1000)` — **never `requestAnimationFrame`**.
   - `hidden || (now - lastPoll > 2000)` grants a `2500ms` grace window.
   - Silent `>= 2500ms` past grace -> send `{ type: "ping" }` (`"probe"`).
   - Reconnect ONLY when silent `>= 12000ms` AND probe unanswered `>= 5000ms`.
   - Reconnect backoff: `min(4000, 300 * 1.6 ** attempt) * (0.8 + Math.random() * 0.4)`.
   - Never auto-reconnect after close code `4002` (superseded tab) or `4001` (match reset -> return to join screen).
   - `visibilitychange`, `online`, and `pageshow` listeners wake/probe immediately.
9. **Optional mass-disconnect auto-pause:** If `autoPauseOnMassDrop` is enabled, `phase === "playing"`, `activeBaseline >= 4`, and connected seats drop `<= 50%`, auto-pause until `>= 80%` stays stable for `10s` (host can unpause manually anytime).

---

## 8. Cross-Platform Mobile & iPhone Safe-Area UI System

1. **`index.html`:**
   ```html
   <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
   <meta name="theme-color" content="#0f1f2b" />
   <meta name="apple-mobile-web-app-capable" content="yes" />
   <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
   ```
2. **Safe-area CSS (`src/client/styles/safe-area.css`):**
   - `:root` exposes `--safe-top/right/bottom/left: env(safe-area-inset-*, 0px);`.
   - Never use bare `100vh`; always `100svh` / `100dvh`.
   - `html.play-locked` locks `html, body, #app` with `position: fixed; inset: 0; overflow: hidden; overscroll-behavior: none; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;`.
   - Lobby/join/results remain scrollable (`overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y;`) with safe-area padding.
   - All gameplay HUD elements live inside ONE `.safe-frame` container (`pointer-events: none`, inset by `calc(var(--safe-*) + var(--hud-gap))`) with `data-hud` attributes so Playwright can verify zero clipping and zero overlap automatically!
   - **iOS anti-zoom:** Every `<input>`, `<select>`, `<textarea>` MUST have `font-size: max(16px, 1rem)`.
   - **Touch ergonomics:** Every interactive button MUST have `min-height: 48px; min-width: 48px; touch-action: manipulation;`.
   - **Dynamic text overflow:** Player/crew names use `min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`.
   - **Landscape notch breakpoints:** At `(min-aspect-ratio: 5/4) and (max-height: 500px)`, collapse HUD to a compact top strip and keep stick/buttons strictly inside `--safe-left`/`--safe-right` (even with 59px Dynamic Island insets!).
3. **`useViewport.ts`:** Listens to `window.visualViewport` (`resize` + `scroll`) to track virtual keyboard height so the Join button is never trapped under the iOS keyboard.
4. **Unified Multi-Touch Input (`src/client/input/`):**
   - `PointerEvent` + `setPointerCapture(pointerId)` isolates thumbstick pointer from right-side action buttons (`VirtualControls.vue` renders 1–3 buttons straight from `game.config.controls`!).
   - Clears all held state on `pointercancel`, `lostpointercapture`, `blur`, and `visibilitychange`.
   - `wake-lock.ts` requests `navigator.wakeLock.request("screen")` on gesture with silent fallback.

---

## 9. High-Performance Continuous-World Rendering Engine

1. **Zero Vue reactivity in hot loop:**
   - `WorldBuffer` stores plain mutable maps/arrays updated in place on WS messages.
   - Vue `shallowRef` HUD telemetry updates at **<= 6 Hz** or on discrete phase/score change (no per-frame `JSON.stringify`).
2. **Anchored rAF loop (`src/client/render/loop.ts`):**
   - Uses `frameDue()` anchored deadline (`if (time + 0.8 < state.next) return false; state.next = time - state.next > interval ? time + interval : state.next + interval;`) so WebKit's quantized clock never skips alternate 60 Hz frames.
   - Stops drawing when `document.hidden`.
3. **Adaptive `RenderBudget` safeguard (`src/client/render/budget.ts`):**
   - Observes **every** animation callback (not just painted frames!).
   - Tracks timestamps of frame gaps `>= 250ms` within a rolling `15s` window (cleared on `visibilitychange`).
   - If `>= 2` severe stalls occur within `15s`, steps down to compact quality (`dpr = Math.min(dpr, 0.75)`, `targetFps = 30`) so struggling phones stay responsive rather than freezing. Default remains full `60 FPS`.
4. **Single persistent opaque `<canvas>`:**
   - `canvas.getContext("2d", { alpha: false })` — faster compositing on iOS Safari; do NOT split terrain onto a second CSS-transformed canvas.
   - DPR clamp: `Math.min(window.devicePixelRatio || 1, isCompact ? 1.0 : 1.5)`.
   - Handles `ResizeObserver` (only mutates `canvas.width`/`height` on actual pixel change) and listens to `contextlost` / `contextrestored`.
5. **Reusable `Camera2D` (`src/client/render/camera.ts`):**
   - Smooth critically-damped follow, zoom-to-fit (used by `/projector`!), subtle screen-shake (automatically disabled when `prefers-reduced-motion: reduce`), `worldToScreen` / `screenToWorld`, and `getVisibleBounds()` AABB for frustum culling.
6. **Chunked background cache (`src/client/render/chunk-cache.ts`):**
   - Divides continuous worlds into `512×512` chunks painted ONCE onto `OffscreenCanvas` (with `<canvas>` fallback) in an LRU cache (cap 24).
   - Blits only visible chunks per frame (typically 2–6 `drawImage` calls) -> seamless huge worlds at minimal GPU/CPU cost.
7. **Pre-decoded sprite surface cache (`src/client/render/assets.ts`):**
   - Async `img.decode()` queue capped at **2 concurrent loads**, rasterized once to a max `256px` offscreen canvas. Never re-decodes SVG/PNG in `render()`.
8. **Zero-GC `ObjectPool<T>` (`src/shared/pool.ts`) + `SpatialHashGrid<T>` (`src/shared/spatial-hash.ts`):**
   - Pre-allocated pool for particles, shockwave rings, projectiles, and score popups.
   - Spatial hash powers O(1) collision, pickup, and frustum culling on both server and client.
9. **Interpolation + bounded local prediction (`src/client/render/interpolator.ts`):**
   - Smooth adaptive `[50..160]` ms lerp for remote entities with snap-teleport threshold (`> 220` units).
   - Responsive local prediction clamped to world bounds; freezes cleanly if snapshots stall `> 400ms`.
10. **Built-in `?perf=1` phone recorder (`src/client/render/perf-overlay.ts`):**
    - Zero overhead when inactive; when `?perf=1` is present, shows `FPS`, `frameGapMaxMs`, `taskLagMs` (separate 100ms timer to distinguish main-thread pauses from GPU/presentation stalls!), `drawMs`, `snapshotAgeMs`, `entities`, `chunks`, `dpr`, `compactMode`, `contextLost`, plus **Record 20s** & **Copy/Download JSON**.
11. **Procedural WebAudio SFX (`src/client/audio/sfx.ts`):**
    - ~60 lines, 0 audio assets (`playPickup`, `playPulse`, `playBump`, `playRoundStart`, `playRoundEnd`). Auto-unlocks on first gesture; muted by default on student phones, toggleable on `/projector` for classroom atmosphere!

---

## 10. Development-Speed Multipliers (Anti-Loop Toolkit)

### 1. Local Dev Playground (`/dev`, `--dev` + loopback only)
- Registered ONLY when `--dev` is passed AND `isLocalHostRequest(req, port)` is true (`404` in prod, `403` over tunnel).
- Features on ONE screen (`http://127.0.0.1:3000/dev`):
  - **Live Viewport Grid:** Embedded iframes for `/host`, `/projector`, iPhone Portrait (`390×844`), and iPhone Landscape (`844×390` with simulated safe-area CSS vars!).
  - **Bot Spawner (`src/server/bots-controller.ts`):** One-click **+1 / +5 / +25 / +99 Bots** & **Clear Bots** using `game.driveBot(state, id, tick)` — test 100-player gameplay, projector readability, and bandwidth solo in 2 seconds!
  - **Phase & Latency Controls:** Instant buttons for `Lobby` / `Start` / `Results` / `Stress +50 Entities`, plus artificial server-side WS latency slider (`0ms`, `60ms`, `150ms`) to tune interpolation feel locally.
  - **Fake Tunnel Banner Toggle:** Preview QR/tunnel UI without even launching `cloudflared`.

### 2. Template Scaffolder (`scripts/scaffold.ts`)
- Command: `npm run scaffold -- ../my-new-lecture-game "My New Game"`
- Copies `blg-template` cleanly into the target sibling folder (skipping `node_modules`, `dist`, `artifacts`, `test-results`, `.git`), updates `package.json` `name`, `index.html` `<title>`, and `src/game/shared/config.ts` `id`/`title`, initializes git, and prints the 3 next commands.

### 3. Template `AGENTS.md` (Prevents Future Code Decay)
Included at the root of `blg-template/` so every future agent working on a derived game obeys the rules automatically:
- Keep ALL game logic in `src/game/shared/` and rendering in `src/game/client/`; do NOT modify `src/server/` or `src/client/` unless fixing a verified framework bug.
- Use `better-result@3.0.1` (`TaggedError("...")<{...}> {}`) for expected failures; never `any`; never `enum`; always `.ts` relative extensions.
- Never use bare `100vh`, inputs `< 16px`, buttons `< 48px`, or hardcoded `localhost` URLs.
- Never add dependencies `< 14` days old or without exact pins; run `npm run verify:deps` after any `package.json` edit.
- Always run `npm run check` and `npm run test:e2e` before finishing.

### 4. Single Golden Verification Command (`scripts/verify-all.ts`)
- `npm run verify:all` runs sequentially: `verify:deps` -> `lint` -> `typecheck` -> `test` -> `build` -> `test:e2e` -> `test:load`, and writes ONE structured report to `artifacts/verify-summary.json`.

---

## 11. Starter Demo Game: "Lantern Drift" (`src/game/`)

A tiny, immediately fun (~150 lines of simulation!) demo that exercises every framework subsystem:
- **Continuous World:** Bounded `2400×2400` night-harbor grid rendered via `chunk-cache.ts` (readable landmarks, compass grid, soft boundary glow).
- **Controls:** Responsive low-inertia lantern craft (fixing `scrapfleet`'s sluggish steering) with left thumbstick / WASD + **Pulse** button / Space (short cooldown radial wave that magnetizes nearby orbs and scatters drones).
- **Gameplay Loop:**
  - Glowing **Orbs** spawn & respawn across the world (+1 score + pooled sparkle burst + subtle sound on projector).
  - Wandering **Swarm Drones** bounce/scatter when Pulsed; touching one lightly bumps the craft (non-punishing, instant classroom fun).
  - **Host "Spawn +50 Wave"** spawns 50 extra orbs & drones to stress-test pooling, spatial hashing, and mobile FPS live.
  - Supports **Solo** or **Teams** toggle in `config.ts`, **late-join mid-match**, and automatic **cookie reconnect**.
- **Projector View:** Full-arena zoomed overview showing every player craft, live top-5 leaderboard, round countdown, and compact QR corner badge.

---

## 12. Optional Recipes Documented in `README.md` (Not Bloating Default Deps)

1. **SQLite Persistence:** Implement `RoomStore` with Node 26 built-in `node:sqlite` inside a `worker_threads` worker (0 extra npm deps).
2. **PixiJS 8 WebGL2 Renderer:** Install pinned `pixi.js@8.23.0` (`2026-11-11`, provenance: Yes) and implement `Renderer<ClientWorld>` inside `src/game/client/renderer.ts` when a game requires 500+ animated sprites or shaders.

---

## 13. Phased Execution Plan (For Zero-Context Agent)

Execute phases in order; do not advance until the phase gate passes.

### Phase 0 — Project Scaffold, Supply Chain & Tooling
- Create `.npmrc`, `.editorconfig`, `.gitignore`, `package.json` (exact pins from Section 2), `biome.json`, `tsconfig.base.json`, `tsconfig.shared.json`, `tsconfig.server.json`, `tsconfig.client.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `AGENTS.md`.
- Implement `scripts/verify-deps.ts` (exact pins, >=14d age on `registry.npmjs.org`, registry tarball URLs, install-script check, OSV.dev batch query, `npm audit`, `npm audit signatures`).
- Run `npm install --ignore-scripts` to generate `package-lock.json`.
- **Gate:** `npm run verify:deps` exits `0`; `npx tsc --version` prints `6.0.3`.

### Phase 1 — Pure Shared Framework Core (`src/shared/`)
- Implement `errors.ts` (`better-result@3.0.1`), `constants.ts`, `types.ts`, `math.ts`, `pool.ts`, `spatial-hash.ts`, `delta.ts`, `game-contract.ts`, `protocol.ts`.
- Write unit tests: `tests/unit/delta.test.ts`, `tests/unit/spatial-hash.test.ts`, `tests/unit/pool.test.ts`.
- **Gate:** `tsc -p tsconfig.shared.json --noEmit` and `node --test tests/unit` pass.

### Phase 2 — Starter Game Simulation (`src/game/shared/`)
- Implement `config.ts`, `types.ts`, `schemas.ts`, `simulation.ts`, `projection.ts`, `bots.ts`, `index.ts` for **Lantern Drift** implementing `GameDefinition`.
- Write `tests/unit/simulation.test.ts` (seeded determinism, late-join spawn during `playing`, pulse physics, +50 stress wave, spatial interest culling, bot driver).
- **Gate:** `tsc -p tsconfig.shared.json --noEmit` and `node --test tests/unit` pass.

### Phase 3 — Server, Classroom Auth, Hosting & Tunnel (`src/server/`)
- Implement `errors.ts`, `config.ts`, `security.ts`, `tunnel.ts`, `compressed-assets.ts`, `auth.ts`, `room-store.ts`, `room-service.ts`, `bots-controller.ts`, `ticker.ts`, `ws-server.ts`, `telemetry.ts`, `http.ts`, `main.ts`.
- Ensure single-port HTTP + WS + Vite dev middleware (`allowedHosts: true`, `hmr: { server: httpServer }`), loopback-only `/host` (with optional `--host-pin`/`--allow-remote-host`), late-join enabled by default, duplicate-tab `4002` lease, visibility snapshot pause, and dev-only `/api/dev/*`.
- Write `tests/unit/security.test.ts`, `tests/unit/room-service.test.ts`, and `tests/integration/server.test.ts` (covering tunnel headers, `Secure` cookie toggle, proxy spoofing rejection, deny-list `403`, `/api/qr` SVG, `/api/share`, late-join mid-match, reconnect cookie, dup-tab `4002`, visibility pause/resume).
- **Gate:** `tsc -p tsconfig.server.json --noEmit` and `npm test` pass.

### Phase 4 — Client Core, Input, Audio & Render Engine (`src/client/` + `src/game/client/`)
- Implement `styles/{tokens,safe-area,base}.css`, `composables/useViewport.ts`, `router.ts`.
- Implement `network/{api,watchdog,world-buffer,client-socket,state}.ts`.
- Implement `input/{keyboard,touch-controls,input-manager,wake-lock}.ts`.
- Implement `audio/sfx.ts`.
- Implement `render/{types,camera,loop,budget,interpolator,chunk-cache,assets,perf-overlay}.ts`.
- Implement `src/game/client/{renderer,hud}.ts` (Lantern Drift Canvas2D renderer with chunked floor, pooled sparks/rings, projector overview mode).
- Write `tests/unit/watchdog.test.ts` and `tests/unit/render-budget.test.ts`.
- **Gate:** `vue-tsc -p tsconfig.client.json --noEmit` and `npm test` pass.

### Phase 5 — Vue Views, Components & `/dev` Playground
- Implement `components/{ConnectionBanner,ToastStack,GameCanvas,VirtualControls,QrCard,PerfOverlay}.vue`.
- Implement `views/{PlayerView,HostView,ProjectorView,DevPlaygroundView}.vue`, `App.vue`, `main.ts`.
- Verify all Section 8 mobile/iPhone safe-area rules and zero Vue reactivity inside the render loop.
- **Gate:** `npm run check` (`lint` + `typecheck` + `test`) and `npm run build` pass with zero errors/warnings.

### Phase 6 — E2E Safe-Area, Load, Tunnel & Scaffolder Scripts
- Implement `playwright.config.ts` with 5 projects:
  1. `chromium-desktop` (`1280×720`)
  2. `chromium-projector` (`1920×1080`)
  3. `webkit-iphone-portrait` (`390×844`, touch, DPR 3)
  4. `webkit-iphone-landscape-notch` (`844×390`, touch, DPR 3 + injected CSS `--safe-left: 59px; --safe-right: 59px; --safe-bottom: 21px;`)
  5. `chromium-small-android` (`360×800`)
- Write game-agnostic `tests/e2e/safe-area.spec.ts`: asserts `scrollWidth <= clientWidth`, `scrollHeight <= clientHeight` in play mode, every `[data-hud]` and button stays strictly inside the safe rectangle with zero overlap, all inputs `font-size >= 16px`, all buttons `>= 48px`. Saves screenshots to `artifacts/`.
- Write `tests/e2e/gameplay.spec.ts`: Host starts match -> Projector renders -> 2 students join lobby + 2 students **late-join mid-match** -> move + pulse -> score updates -> reload reconnects -> duplicate tab shows "Play here" without reconnect storm -> Host spawns +50 stress wave -> Host resets match.
- Implement `scripts/load-test.ts` (100 concurrent players + 50 simultaneous reconnects; asserts `eventLoopP95 < 25ms` and zero unhandled errors).
- Implement `scripts/verify-tunnel.ts` (spawns server + `cloudflared tunnel --url http://127.0.0.1:<port>` from `PATH`, tests `/api/health`, `/`, `/host` `403` over tunnel, `/projector`, `/api/share`, `/api/qr`, `Secure` cookie, 100 joins + 50 reconnects, cleans up processes in `finally`).
- Implement `scripts/scaffold.ts` and `scripts/verify-all.ts`.
- **Gate:** `npm run verify:all` AND `npm run test:tunnel` pass completely.

### Phase 7 — `README.md` & Clean Final Audit
- Write concise, practical `README.md`:
  - 2-command Lecture Quick Start (`npm start` + `cloudflared tunnel --url http://127.0.0.1:3000`).
  - `/dev` Playground usage for fast solo testing.
  - "How to Build a New Lecture Game in 5 Steps" (`npm run scaffold` -> edit `src/game/`).
  - Dependency safety workflow (`verify:deps`, 14-day rule).
  - `?perf=1` physical iPhone profiling guide + honest note that headless WebKit validates layout/logic while real-device Safari confirms GPU frame pacing.
  - Optional SQLite `RoomStore` & PixiJS 8 `Renderer` recipes.
- **Gate:** Clean `npm run verify:all` pass; zero stray files or lint errors.

---

## 14. Acceptance Criteria Checklist

- [ ] `npm run verify:deps` passes (exact pins, >=14d old, registry-only URLs, zero advisories, `better-result@3.0.1` verified).
- [ ] `npm run check` (`biome check .`, all 3 strict TS configs, `node --test`) exits `0`.
- [ ] `npm start` builds and boots on port `3000` in `< 1s` with zero server compilation step.
- [ ] `cloudflared tunnel --url http://127.0.0.1:3000` works across `/`, `/projector`, `/api/*`, `/ws`, auto-updates localhost `/host` QR via `/api/share`, and blocks remote students from `/host` (`403`) — proven by `npm run test:tunnel`.
- [ ] `npm run dev` serves `/dev` Playground locally with bot spawner + multi-viewport preview AND allows `*.trycloudflare.com` via `allowedHosts: true`.
- [ ] Students can seamlessly reconnect via cookie AND **late-join mid-match** with zero secret keys or recovery codes; duplicate tabs cleanly show "Play here" (`4002`); hidden tabs pause world snapshots and resync cleanly on return.
- [ ] `tests/e2e/safe-area.spec.ts` passes across all 5 device profiles (including iPhone landscape notch) with zero overflow, clipping, or overlap.
- [ ] `npm run test:load` handles 100 concurrent players + 50 simultaneous reconnects cleanly (`eventLoopP95 < 25ms`).
- [ ] `npm run scaffold -- <dir>` produces a clean, buildable sibling game project in seconds.
