<script setup lang="ts">
  import { computed, onMounted, onUnmounted, ref } from "vue";
  import { isAudioMuted, setAudioMuted } from "../audio/sfx.ts";
  import GameCanvas from "../components/GameCanvas.vue";
  import QrCard from "../components/QrCard.vue";
  import { closeSocket, openSocket } from "../network/client-socket.ts";
  import { gameConfigRef, lobbyRef } from "../network/state.ts";

  const soundOn = ref(!isAudioMuted());
  const joinUrl = computed(() => lobbyRef.value?.joinUrl || window.location.origin);
  const topStandings = computed(() => (lobbyRef.value?.standings ?? []).slice(0, 5));
  const timeLabel = computed(() => {
    const sec = lobbyRef.value?.timeRemainingSec ?? 0;
    const m = Math.floor(sec / 60);
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  });

  function toggleSound(): void {
    soundOn.value = !soundOn.value;
    setAudioMuted(!soundOn.value);
  }

  onMounted(() => {
    document.documentElement.classList.add("play-locked");
    openSocket("projector");
  });

  onUnmounted(() => {
    document.documentElement.classList.remove("play-locked");
    closeSocket();
  });
</script>

<template>
  <div class="play-stage">
    <GameCanvas mode="projector" />

    <div class="safe-frame projector-hud">
      <div class="proj-top">
        <div class="proj-title panel">
          <strong>{{ gameConfigRef?.title ?? "Lantern Drift" }}</strong>
          <span class="muted"> {{ lobbyRef?.playerCount ?? 0 }} players · {{ timeLabel }} </span>
        </div>

        <button type="button" class="sound-btn" @click="toggleSound">
          {{ soundOn ? "Sound ON" : "Sound OFF" }}
        </button>
      </div>

      <aside v-if="topStandings.length > 0" class="leaderboard panel">
        <h3>Top 5</h3>
        <ol>
          <li v-for="row in topStandings" :key="row.id">
            <span class="place">#{{ row.place }}</span>
            <span class="dot" :style="{ background: row.color }" />
            <span class="truncate">{{ row.label }}</span>
            <strong>{{ row.score }}</strong>
          </li>
        </ol>
      </aside>

      <div class="qr-corner">
        <QrCard :join-url="joinUrl" compact />
      </div>
    </div>
  </div>
</template>

<style scoped>
  .proj-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
  }

  .proj-title {
    display: flex;
    align-items: baseline;
    gap: 14px;
    padding: 10px 18px;
    font-size: clamp(1.1rem, 2vw, 1.7rem);
  }

  .sound-btn {
    background: rgba(11, 22, 32, 0.85);
  }

  .leaderboard {
    position: absolute;
    left: 0;
    bottom: 0;
    width: min(300px, 34vw);
    padding: 12px 14px;
  }

  .leaderboard h3 {
    font-size: 0.9rem;
    color: var(--text-muted);
    margin-bottom: 8px;
  }

  .leaderboard ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .leaderboard li {
    display: grid;
    grid-template-columns: 28px 10px minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    font-size: clamp(0.88rem, 1.25vw, 1.08rem);
  }

  .place {
    color: var(--gold);
    font-weight: 800;
  }

  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }

  .qr-corner {
    position: absolute;
    right: 0;
    bottom: 0;
  }
</style>
