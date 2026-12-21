import { readdir, readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

const brotliAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

const MIME_BY_EXT: Readonly<Record<string, string>> = {
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".html": "text/html; charset=utf-8",
};

interface CachedAsset {
  readonly raw: Buffer;
  readonly br: Buffer;
  readonly gzip: Buffer;
  readonly contentType: string;
}

export interface CompressedAssetCache {
  tryServe(req: IncomingMessage, res: ServerResponse, pathname: string): boolean;
}

/** Pre-compresses hashed immutable Vite `/assets/*` once at startup for fast tunnel loads. */
export async function loadCompressedAssets(assetsDir: string): Promise<CompressedAssetCache> {
  const cache = new Map<string, CachedAsset>();
  const names = await readdir(assetsDir).catch(() => [] as string[]);

  await Promise.all(
    names
      .filter((name) => /-[a-zA-Z0-9_-]+\.(js|css)$/.test(name))
      .map(async (name) => {
        const raw = await readFile(join(assetsDir, name));
        const [br, zipped] = await Promise.all([
          brotliAsync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }),
          gzipAsync(raw),
        ]);
        const ext = extname(name).toLowerCase();
        cache.set(`/assets/${name}`, {
          raw,
          br,
          gzip: zipped,
          contentType: MIME_BY_EXT[ext] ?? "application/octet-stream",
        });
      }),
  );

  return {
    tryServe(req, res, pathname): boolean {
      if (req.method !== "GET" && req.method !== "HEAD") return false;
      const asset = cache.get(pathname);
      if (!asset) return false;
      const accept = String(req.headers["accept-encoding"] ?? "");
      res.setHeader("Content-Type", asset.contentType);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Vary", "Accept-Encoding");

      let body = asset.raw;
      if (accept.includes("br")) {
        res.setHeader("Content-Encoding", "br");
        body = asset.br;
      } else if (accept.includes("gzip")) {
        res.setHeader("Content-Encoding", "gzip");
        body = asset.gzip;
      }
      res.statusCode = 200;
      res.setHeader("Content-Length", String(body.byteLength));
      res.end(req.method === "HEAD" ? undefined : body);
      return true;
    },
  };
}

export function getMimeType(filePath: string): string {
  return MIME_BY_EXT[extname(filePath).toLowerCase()] ?? "application/octet-stream";
}
