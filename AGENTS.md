# AGENTS.md — Guardrails for BLG Template & Derived Games

This project is a **Browser Lecture Game (BLG)** built on `blg-template`. Follow these rules on every change:

1. **Keep games inside `src/game/`.**
   - Pure deterministic simulation, schemas, projection, and bot driver live in `src/game/shared/`.
   - Browser-only rendering and HUD label extraction live in `src/game/client/`.
   - Do **not** edit `src/server/` or `src/client/` unless fixing a verified framework bug.
2. **Strict TypeScript & Node 26 native execution.**
   - Zero `any`, zero `enum`, zero constructor parameter properties (`erasableSyntaxOnly`).
   - Always include `.ts` extensions on relative TypeScript imports (`import { clamp } from "./math.ts";`).
   - Keep `src/shared/` and `src/game/shared/` free of Node and DOM imports (`tsconfig.shared.json` enforces this).
3. **Explicit errors with `better-result@3.0.1`.**
   - Use `TaggedError("Tag")<{ ... }> {}` (no trailing `()`).
   - Use `Result.gen(function* () { ... })` / `Result.gen(async function* () { yield* Result.await(...); })` for fallible boundary operations.
   - Keep 30 Hz physics and 60 FPS Canvas2D draw loops allocation-free (do not wrap every entity step in `Result`).
4. **Classroom-first access & Cloudflare Tunnel safety.**
   - Do not add secret keys, recovery codes, or accounts unless explicitly requested.
   - Keep `allowLateJoin: true` by default and preserve automatic `blg_seat` cookie reconnect.
   - Never hardcode `localhost`, `127.0.0.1`, or port numbers in client code; use relative `/api/...` and same-origin `/ws`.
   - Keep `server.allowedHosts: true` in `vite.config.ts`.
5. **Cross-platform & iPhone safe-area UI.**
   - Never use bare `100vh`; use `100svh` / `100dvh`.
   - Keep `<input>`, `<select>`, and `<textarea>` at `font-size: max(16px, 1rem)` (prevents iOS auto-zoom).
   - Keep interactive buttons at `min-height: 48px; min-width: 48px; touch-action: manipulation;`.
   - Keep all gameplay HUD inside `.safe-frame` with `data-hud` attributes.
6. **Supply-chain discipline.**
   - Exact version pins only in `package.json` (no `^` or `~`).
   - Only add packages published at least **14 days ago**; run `npm run verify:deps` after any `package.json` change.
   - Keep `.npmrc` with `ignore-scripts=true` and never add `"node"` to `dependencies`.
7. **Verification gates.**
   - Run `npm run check` (`biome check .`, all 3 TS configs, `node --test`) and `npm run test:e2e` before finishing.
