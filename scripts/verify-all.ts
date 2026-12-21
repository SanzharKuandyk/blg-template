import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");

const steps = [
  "npm run verify:deps",
  "npm run lint",
  "npm run typecheck",
  "npm test",
  "npm run build",
  "npm run test:load",
  "npm run test:e2e",
] as const;

const results: Array<{ step: string; ok: boolean; durationMs: number }> = [];
let failed = false;

for (const cmd of steps) {
  console.log(`\n=== ${cmd} ===`);
  const start = performance.now();
  const proc = spawnSync(cmd, {
    cwd: root,
    stdio: "inherit",
    shell: true,
  });
  const ok = proc.status === 0;
  results.push({ step: cmd, ok, durationMs: Math.round(performance.now() - start) });
  if (!ok) {
    failed = true;
    break;
  }
}

await mkdir(resolve(root, "artifacts"), { recursive: true });
await writeFile(
  resolve(root, "artifacts/verify-summary.json"),
  JSON.stringify({ timestamp: new Date().toISOString(), ok: !failed, results }, null, 2),
);

if (failed) {
  console.error("\nVerification failed. See artifacts/verify-summary.json");
  process.exit(1);
}
console.log("\nAll verification gates passed! Summary: artifacts/verify-summary.json");
