import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const MIN_RELEASE_AGE_DAYS = 14;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const EXACT_VERSION_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const REGISTRY_PREFIX = "https://registry.npmjs.org/";

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

interface LockPackage {
  name?: string;
  version?: string;
  resolved?: string;
  hasInstallScript?: boolean;
}

interface Lockfile {
  packages: Record<string, LockPackage>;
}

interface RegistryMetadata {
  time?: Record<string, string>;
  versions?: Record<string, { deprecated?: string }>;
}

interface OsvResult {
  vulns?: { id: string; summary?: string }[];
  next_page_token?: string;
}

interface OsvResponse {
  results: OsvResult[];
}

function fail(message: string): never {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

const root = resolve(import.meta.dirname, "..");
const pkg = JSON.parse(await readFile(resolve(root, "package.json"), "utf8")) as PackageJson;
const allDirect: Array<[string, string, string]> = [
  ...Object.entries(pkg.dependencies ?? {}).map(([k, v]): [string, string, string] => [
    k,
    v,
    "dependencies",
  ]),
  ...Object.entries(pkg.devDependencies ?? {}).map(([k, v]): [string, string, string] => [
    k,
    v,
    "devDependencies",
  ]),
];

const errors: string[] = [];

if (allDirect.some(([name]) => name === "node")) {
  errors.push('Do not list "node" in dependencies; use "engines" instead.');
}

for (const [name, version, section] of allDirect) {
  if (!EXACT_VERSION_RE.test(version)) {
    errors.push(`${section}.${name} must be an exact pinned version, got "${version}".`);
  }
}

const now = Date.now();
console.log(
  `Checking ${allDirect.length} direct dependencies (min age ${MIN_RELEASE_AGE_DAYS}d)...`,
);

await Promise.all(
  allDirect.map(async ([name, version]) => {
    const encoded = name.replace("/", "%2f");
    const res = await fetch(`${REGISTRY_PREFIX}${encoded}`, {
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      errors.push(`Registry lookup failed for ${name}: HTTP ${res.status}`);
      return;
    }
    const meta = (await res.json()) as RegistryMetadata;
    const versionInfo = meta.versions?.[version];
    if (!versionInfo) {
      errors.push(`Version ${name}@${version} does not exist on npm registry.`);
      return;
    }
    if (versionInfo.deprecated) {
      errors.push(`${name}@${version} is deprecated: ${versionInfo.deprecated}`);
    }
    const publishedAt = meta.time?.[version];
    if (!publishedAt) {
      errors.push(`Missing publish timestamp for ${name}@${version}.`);
      return;
    }
    const ageDays = (now - Date.parse(publishedAt)) / MS_PER_DAY;
    if (ageDays < MIN_RELEASE_AGE_DAYS) {
      errors.push(
        `${name}@${version} is only ${ageDays.toFixed(1)}d old (published ${publishedAt.slice(0, 10)}); min is ${MIN_RELEASE_AGE_DAYS}d.`,
      );
    } else {
      console.log(`  ok  ${name}@${version} (${Math.floor(ageDays)}d old)`);
    }
  }),
);

let lock: Lockfile | undefined;
try {
  lock = JSON.parse(await readFile(resolve(root, "package-lock.json"), "utf8")) as Lockfile;
} catch {
  console.log("Note: package-lock.json not present yet; skipping lockfile & audit checks.");
}

if (lock) {
  const lockedEntries = Object.entries(lock.packages).filter(([path]) => path !== "");
  const installScripts: string[] = [];
  const uniqueVersions = new Map<string, { name: string; version: string }>();

  for (const [pkgPath, entry] of lockedEntries) {
    const name = entry.name ?? pkgPath.split("node_modules/").at(-1) ?? pkgPath;
    if (entry.resolved && !entry.resolved.startsWith(REGISTRY_PREFIX)) {
      errors.push(`Non-registry tarball URL for ${name}@${entry.version}: ${entry.resolved}`);
    }
    if (entry.hasInstallScript) {
      installScripts.push(`${name}@${entry.version ?? "?"}`);
    }
    if (entry.version) {
      uniqueVersions.set(`${name}@${entry.version}`, { name, version: entry.version });
    }
  }

  console.log(`Locked packages: ${lockedEntries.length} (${uniqueVersions.size} unique versions)`);
  if (installScripts.length > 0) {
    console.log(
      `Install scripts present (blocked by ignore-scripts=true): ${installScripts.join(", ")}`,
    );
  }

  const versionList = [...uniqueVersions.values()];
  const osvFindings: string[] = [];
  for (let start = 0; start < versionList.length; start += 100) {
    const batch = versionList.slice(start, start + 100);
    const res = await fetch("https://api.osv.dev/v1/querybatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        queries: batch.map((p) => ({
          version: p.version,
          package: { name: p.name, ecosystem: "npm" },
        })),
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      errors.push(`OSV batch query failed: HTTP ${res.status}`);
      break;
    }
    const data = (await res.json()) as OsvResponse;
    for (const [idx, result] of data.results.entries()) {
      const target = batch[idx];
      if (!target || !result.vulns?.length) continue;
      for (const vuln of result.vulns) {
        osvFindings.push(`${target.name}@${target.version}: ${vuln.id}`);
      }
    }
  }
  if (osvFindings.length > 0) {
    errors.push(`OSV advisories found:\n  - ${osvFindings.join("\n  - ")}`);
  } else {
    console.log("OSV advisory check: 0 findings");
  }

  const audit = spawnSync(
    process.platform === "win32" ? "npm audit --audit-level=moderate" : "npm",
    process.platform === "win32" ? [] : ["audit", "--audit-level=moderate"],
    { cwd: root, stdio: "inherit", shell: process.platform === "win32" },
  );
  if (audit.status !== 0) {
    errors.push("npm audit reported vulnerabilities.");
  }

  const signatures = spawnSync(
    process.platform === "win32" ? "npm audit signatures" : "npm",
    process.platform === "win32" ? [] : ["audit", "signatures"],
    { cwd: root, stdio: "inherit", shell: process.platform === "win32" },
  );
  if (signatures.status !== 0) {
    errors.push("npm audit signatures failed.");
  }
}

if (errors.length > 0) {
  fail(errors.join("\n"));
}

console.log("Supply-chain verification passed.");
