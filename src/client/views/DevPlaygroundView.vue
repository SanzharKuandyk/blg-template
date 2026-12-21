<script setup lang="ts">
  import { ref } from "vue";
  import { postJson } from "../network/api.ts";
  import { pushToast } from "../network/state.ts";

  const latencyMs = ref(0);
  const botCount = ref(0);
  const iframeKey = ref(0);

  async function spawnBots(count: number): Promise<void> {
    const res = await postJson<{ lobby: { botCount: number } }>("/api/dev/bots", {
      action: "spawn",
      count,
    });
    if (res.status === "ok") {
      botCount.value = res.value.lobby.botCount;
      pushToast(`Active bots: ${botCount.value}`, "info");
    } else {
      pushToast(res.error.message, "error");
    }
  }

  async function clearBots(): Promise<void> {
    const res = await postJson<{ lobby: { botCount: number } }>("/api/dev/bots", {
      action: "clear",
    });
    if (res.status === "ok") {
      botCount.value = res.value.lobby.botCount;
    }
  }

  async function setPhase(phase: "lobby" | "playing" | "results"): Promise<void> {
    const res = await postJson("/api/dev/phase", { phase });
    if (res.status === "error") pushToast(res.error.message, "error");
  }

  async function setLatency(ms: number): Promise<void> {
    latencyMs.value = ms;
    await postJson("/api/dev/latency", { ms });
  }
</script>

<template>
  <main class="page-scroll dev-page">
    <header class="panel dev-bar">
      <div>
        <span class="badge warn">DEV PLAYGROUND (LOCAL ONLY)</span>
        <h1>Multi-Viewport &amp; Bot Tester</h1>
      </div>

      <div class="dev-controls">
        <button type="button" class="primary" @click="setPhase('playing')">Start</button>
        <button type="button" @click="setPhase('lobby')">Lobby</button>
        <button type="button" @click="setPhase('results')">Results</button>
        <button type="button" @click="spawnBots(1)">+1 Bot</button>
        <button type="button" @click="spawnBots(10)">+10 Bots</button>
        <button type="button" @click="spawnBots(25)">+25 Bots</button>
        <button type="button" class="danger" @click="clearBots">Clear Bots ({{ botCount }})</button>
        <select
          :value="latencyMs"
          aria-label="Simulated latency"
          @change="setLatency(Number(($event.target as HTMLSelectElement).value))"
        >
          <option :value="0">0ms latency</option>
          <option :value="60">60ms latency</option>
          <option :value="150">150ms latency</option>
        </select>
        <button type="button" @click="iframeKey++">Reload Views</button>
      </div>
    </header>

    <div :key="iframeKey" class="preview-grid">
      <section class="frame-box">
        <header>Host (<code>/host</code>)</header>
        <iframe src="/host" class="frame-host" title="Host preview" />
      </section>

      <section class="frame-box">
        <header>Projector (<code>/projector</code>)</header>
        <iframe src="/projector" class="frame-projector" title="Projector preview" />
      </section>

      <section class="frame-box narrow">
        <header>iPhone Portrait (390×844)</header>
        <iframe src="/" class="frame-phone-p" title="iPhone portrait preview" />
      </section>

      <section class="frame-box wide">
        <header>iPhone Landscape (844×390)</header>
        <iframe src="/" class="frame-phone-l" title="iPhone landscape preview" />
      </section>
    </div>
  </main>
</template>

<style scoped>
  .dev-page {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .dev-bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .dev-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .dev-controls select {
    width: auto;
  }

  .preview-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    align-items: flex-start;
  }

  .frame-box {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .frame-box header {
    font-size: 0.85rem;
    font-weight: 700;
    color: var(--text-muted);
  }

  iframe {
    border: 2px solid var(--border);
    border-radius: 12px;
    background: var(--bg-deep);
  }

  .frame-host {
    width: 640px;
    height: 460px;
  }

  .frame-projector {
    width: 640px;
    height: 360px;
  }

  .frame-phone-p {
    width: 390px;
    height: 844px;
  }

  .frame-phone-l {
    width: 844px;
    height: 390px;
  }
</style>
