import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";

const targetArg = process.argv[2];
const titleArg = process.argv[3];

if (!targetArg) {
  console.error('Usage: npm run scaffold -- <target-dir> ["Display Title"]');
  process.exit(1);
}

const sourceRoot = resolve(import.meta.dirname, "..");
const targetRoot = resolve(process.cwd(), targetArg);
const slug = basename(targetRoot)
  .toLowerCase()
  .replaceAll(/[^a-z0-9-]+/g, "-")
  .replaceAll(/^-|-$/g, "");
const displayTitle =
  titleArg ?? slug.replaceAll("-", " ").replaceAll(/\b\w/g, (c) => c.toUpperCase());

const SKIP = new Set([
  "node_modules",
  "dist",
  "artifacts",
  "test-results",
  "playwright-report",
  ".git",
  "data",
]);

await mkdir(targetRoot, { recursive: true });
await cp(sourceRoot, targetRoot, {
  recursive: true,
  filter: (src) => {
    const parts = src.replace(sourceRoot, "").split(/[\\/]/).filter(Boolean);
    return !parts.some((p) => SKIP.has(p));
  },
});

const pkgPath = resolve(targetRoot, "package.json");
const pkg = JSON.parse(await readFile(pkgPath, "utf8")) as { name: string };
pkg.name = slug;
await writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");

const htmlPath = resolve(targetRoot, "index.html");
const html = await readFile(htmlPath, "utf8");
await writeFile(
  htmlPath,
  html.replace(/<title>.*<\/title>/, `<title>${displayTitle} · BLG</title>`),
  "utf8",
);

const cfgPath = resolve(targetRoot, "src/game/shared/config.ts");
const cfg = await readFile(cfgPath, "utf8");
await writeFile(
  cfgPath,
  cfg
    .replace(/id:\s*"lantern-drift"/, `id: "${slug}"`)
    .replace(/title:\s*"Lantern Drift"/, `title: "${displayTitle}"`),
  "utf8",
);

console.log(
  [
    `Scaffolded "${displayTitle}" at ${targetRoot}`,
    "",
    "Next steps:",
    `  cd "${targetRoot}"`,
    "  npm install --ignore-scripts",
    "  npm run dev",
    "",
    "Build your game inside src/game/shared/ and src/game/client/.",
  ].join("\n"),
);
