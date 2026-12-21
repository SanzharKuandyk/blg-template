const surfaces = new Map<string, HTMLCanvasElement>();
const inflight = new Map<string, Promise<HTMLCanvasElement | null>>();
const queue: Array<() => void> = [];
let active = 0;

function pump(): void {
  while (active < 2 && queue.length > 0) {
    const job = queue.shift();
    job?.();
  }
}

/** Pre-decodes and caches sprites onto capped <=256px offscreen surfaces (never re-decodes in render). */
export function getCachedSprite(src: string): HTMLCanvasElement | null {
  const ready = surfaces.get(src);
  if (ready) return ready;
  if (!inflight.has(src)) {
    const promise = new Promise<HTMLCanvasElement | null>((resolve) => {
      const run = () => {
        active++;
        const img = new Image();
        img.decoding = "async";
        const finish = (result: HTMLCanvasElement | null) => {
          active--;
          pump();
          resolve(result);
        };
        img.onload = () => {
          const maxSide = 256;
          const scale = Math.min(
            1,
            maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
          );
          const surface = document.createElement("canvas");
          surface.width = Math.max(1, Math.round(img.naturalWidth * scale));
          surface.height = Math.max(1, Math.round(img.naturalHeight * scale));
          const ctx = surface.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, surface.width, surface.height);
            surfaces.set(src, surface);
            finish(surface);
          } else {
            finish(null);
          }
        };
        img.onerror = () => finish(null);
        img.src = src;
      };
      queue.push(run);
      pump();
    });
    inflight.set(src, promise);
  }
  return null;
}
