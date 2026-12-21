<script setup lang="ts">
  import { pushToast } from "../network/state.ts";
  import {
    exportPerfReport,
    perfEnabled,
    perfStats,
    startPerfRecording,
  } from "../render/perf-overlay.ts";

  async function copyReport(): Promise<void> {
    const json = exportPerfReport();
    try {
      await navigator.clipboard.writeText(json);
      pushToast("Perf report copied.", "info");
    } catch {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "blg-perf-report.json";
      a.click();
      URL.revokeObjectURL(url);
    }
  }
</script>

<template>
  <div v-if="perfEnabled" class="perf-pill" data-hud="perf">
    <span>{{ perfStats.fps }} FPS</span>
    <span>gap {{ perfStats.frameGapMaxMs }}ms</span>
    <span>draw {{ perfStats.drawMs }}ms</span>
    <span>lag {{ perfStats.taskLagMaxMs }}ms</span>
    <span>ent {{ perfStats.entities }}</span>
    <span v-if="perfStats.compact" class="warn">COMPACT</span>
    <button type="button" class="mini-btn" @click="startPerfRecording">
      {{ perfStats.recording ? "Rec..." : "Rec 20s" }}
    </button>
    <button type="button" class="mini-btn" @click="copyReport">Copy</button>
  </div>
</template>

<style scoped>
  .perf-pill {
    position: fixed;
    top: calc(var(--safe-top) + 4px);
    left: 50%;
    transform: translateX(-50%);
    z-index: var(--z-overlay);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 4px 8px;
    border-radius: var(--radius-sm);
    background: rgba(9, 19, 28, 0.9);
    border: 1px solid var(--border);
    font-size: 0.72rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .mini-btn {
    min-height: 30px;
    min-width: 48px;
    padding: 2px 8px;
    font-size: 0.72rem;
  }

  .warn {
    color: var(--gold);
    font-weight: 700;
  }
</style>
