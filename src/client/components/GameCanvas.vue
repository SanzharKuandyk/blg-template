<script setup lang="ts">
  import { onMounted, onUnmounted, ref } from "vue";
  import { LanternRenderer } from "../../game/client/renderer.ts";
  import { worldBuffer } from "../network/world-buffer.ts";
  import { createRenderBudget } from "../render/budget.ts";
  import { startRenderLoop } from "../render/loop.ts";
  import { perfEnabled, perfStats, recordPerfSample } from "../render/perf-overlay.ts";

  const props = defineProps<{
    mode: "player" | "projector";
  }>();

  const canvasRef = ref<HTMLCanvasElement | null>(null);
  let renderer: LanternRenderer | null = null;
  let stopLoop: (() => void) | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let taskTimer: ReturnType<typeof setInterval> | null = null;
  const budget = createRenderBudget();

  const updateSize = (): void => {
    const canvas = canvasRef.value;
    if (!canvas || !renderer) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, budget.maxDpr);
    perfStats.dpr = dpr;
    renderer.resize(rect.width, rect.height, dpr);
  };

  onMounted(() => {
    const canvas = canvasRef.value;
    if (!canvas) return;
    renderer = new LanternRenderer(props.mode);
    renderer.attach(canvas);
    updateSize();

    resizeObserver = new ResizeObserver(() => updateSize());
    resizeObserver.observe(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      perfStats.contextLost++;
    };
    const onVisibility = () => {
      budget.resetVisibility();
    };
    canvas.addEventListener("contextlost", onContextLost);
    document.addEventListener("visibilitychange", onVisibility);

    let lastFrame = 0;
    let frames = 0;
    let fpsWindowStart = performance.now();
    let wasCompact = false;

    if (perfEnabled) {
      let lastTask = performance.now();
      taskTimer = setInterval(() => {
        const now = performance.now();
        const lag = Math.max(0, now - lastTask - 100);
        lastTask = now;
        perfStats.taskLagMaxMs = Math.max(perfStats.taskLagMaxMs, Math.round(lag));
      }, 100);
    }

    stopLoop = startRenderLoop(
      (now) => {
        budget.observeFrame(now, document.hidden);
        if (budget.compact !== wasCompact) {
          wasCompact = budget.compact;
          perfStats.compact = budget.compact;
          updateSize();
        }
        const stats = renderer?.render(worldBuffer, now);
        const gap = lastFrame > 0 ? now - lastFrame : 16.7;
        lastFrame = now;
        frames++;
        if (now - fpsWindowStart >= 500) {
          perfStats.fps = Math.round((frames * 1000) / (now - fpsWindowStart));
          frames = 0;
          fpsWindowStart = now;
        }
        if (stats) {
          perfStats.chunks = stats.cachedChunks;
          recordPerfSample(gap, stats.drawMs, now - worldBuffer.receivedAtMs, stats.entities);
        }
      },
      () => budget.targetFps,
    );

    onUnmounted(() => {
      canvas.removeEventListener("contextlost", onContextLost);
      document.removeEventListener("visibilitychange", onVisibility);
    });
  });

  onUnmounted(() => {
    stopLoop?.();
    resizeObserver?.disconnect();
    if (taskTimer) clearInterval(taskTimer);
    renderer?.dispose();
    renderer = null;
  });
</script>

<template>
  <canvas ref="canvasRef" class="game-canvas" />
</template>

<style scoped>
  .game-canvas {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    z-index: var(--z-canvas);
    touch-action: none;
  }
</style>
