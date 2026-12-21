<script setup lang="ts">
  import { computed, onMounted, onUnmounted, ref, watch } from "vue";
  import type { GameConfigWire, LobbySnapshot } from "../../shared/types.ts";
  import GameCanvas from "../components/GameCanvas.vue";
  import PerfOverlay from "../components/PerfOverlay.vue";
  import VirtualControls from "../components/VirtualControls.vue";
  import { useViewport } from "../composables/useViewport.ts";
  import { createInputManager } from "../input/input-manager.ts";
  import { disableWakeLock, enableWakeLock } from "../input/wake-lock.ts";
  import { postJson } from "../network/api.ts";
  import { closeSocket, openSocket } from "../network/client-socket.ts";
  import { connectionState, gameConfigRef, hudRef, lobbyRef, pushToast } from "../network/state.ts";

  const viewport = useViewport();
  const name = ref("");
  const joining = ref(false);
  const checkingSession = ref(true);
  let inputManager: ReturnType<typeof createInputManager> | null = null;

  const isJoined = computed(() => Boolean(connectionState.seatId) && !connectionState.needsJoin);
  const phase = computed(() => lobbyRef.value?.phase ?? "lobby");
  const isPlaying = computed(() => isJoined.value && phase.value === "playing");
  const isResults = computed(() => isJoined.value && phase.value === "results");
  const standings = computed(() => lobbyRef.value?.standings ?? []);
  const timeLabel = computed(() => {
    const sec = lobbyRef.value?.timeRemainingSec ?? 0;
    const m = Math.floor(sec / 60);
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  });

  watch(isPlaying, (playing) => {
    document.documentElement.classList.toggle("play-locked", playing);
    if (playing) {
      enableWakeLock();
      if (!inputManager) inputManager = createInputManager();
    } else {
      disableWakeLock();
      inputManager?.dispose();
      inputManager = null;
    }
  });

  onMounted(async () => {
    const resumed = await postJson<{
      seatId: string;
      name: string;
      epoch: string;
      game: GameConfigWire;
      lobby: LobbySnapshot;
    }>("/api/resume", {});
    checkingSession.value = false;
    if (resumed.status === "ok") {
      name.value = resumed.value.name;
      connectionState.seatId = resumed.value.seatId;
      connectionState.epoch = resumed.value.epoch;
      connectionState.needsJoin = false;
      gameConfigRef.value = resumed.value.game;
      lobbyRef.value = resumed.value.lobby;
      openSocket("player");
    }
  });

  onUnmounted(() => {
    document.documentElement.classList.remove("play-locked");
    disableWakeLock();
    inputManager?.dispose();
    closeSocket();
  });

  async function submitJoin(): Promise<void> {
    const trimmed = name.value.trim();
    if (!trimmed) {
      pushToast("Enter your display name.", "error");
      return;
    }
    joining.value = true;
    const res = await postJson<{
      seatId: string;
      epoch: string;
      lobby: LobbySnapshot;
    }>("/api/join", { name: trimmed });
    joining.value = false;
    if (res.status === "error") {
      pushToast(res.error.message, "error");
      return;
    }
    connectionState.seatId = res.value.seatId;
    connectionState.epoch = res.value.epoch;
    connectionState.needsJoin = false;
    lobbyRef.value = res.value.lobby;
    openSocket("player");
  }

  function handleMove(x: number, y: number): void {
    inputManager?.setTouchVector(x, y);
  }

  function handleButton(id: string): void {
    inputManager?.triggerButton(id);
  }
</script>

<template>
  <!-- Active gameplay: locked full-screen canvas + safe-area HUD -->
  <div v-if="isPlaying" class="play-stage">
    <GameCanvas mode="player" />
    <PerfOverlay />

    <div class="safe-frame">
      <header class="hud-top" data-hud="top">
        <div class="hud-chip" data-hud="score">
          <small>{{ hudRef.primaryLabel }}</small>
          <strong>{{ hudRef.primaryValue }}</strong>
        </div>
        <div class="hud-chip center" data-hud="timer">
          <small>Time</small>
          <strong>{{ timeLabel }}</strong>
        </div>
        <div v-if="hudRef.place" class="hud-chip" data-hud="rank">
          <small>Rank</small>
          <strong>#{{ hudRef.place }}</strong>
        </div>
      </header>

      <VirtualControls
        v-if="gameConfigRef?.controls"
        :controls="gameConfigRef.controls"
        :secondary-label="hudRef.secondaryValue"
        :cooldown-active="hudRef.secondaryValue !== 'READY'"
        @move="handleMove"
        @button="handleButton"
      />
    </div>
  </div>

  <!-- Join / Lobby / Results: scrollable, keyboard-safe page -->
  <main v-else class="page-scroll center-page" :class="{ keyboard: viewport.isKeyboardOpen }">
    <div class="panel card">
      <div class="brand">
        <span class="badge">Classroom Game</span>
        <h1>{{ gameConfigRef?.title ?? "Lantern Drift" }}</h1>
      </div>

      <p v-if="checkingSession" class="muted">Checking session...</p>

      <form v-else-if="!isJoined" class="join-form" @submit.prevent="submitJoin">
        <label class="field">
          <span>Your name</span>
          <input
            v-model="name"
            type="text"
            name="displayName"
            maxlength="16"
            placeholder="e.g. Alex"
            autocomplete="nickname"
            enterkeyhint="go"
            required
          >
        </label>
        <button type="submit" class="primary join-btn" :disabled="joining">
          {{ joining ? "Joining..." : "Join game" }}
        </button>
        <p class="hint muted">Late to class? You can join right into an active match.</p>
      </form>

      <section v-else-if="isResults" class="results">
        <h2>Round complete!</h2>
        <ol class="standings-list">
          <li v-for="row in standings.slice(0, 6)" :key="row.id">
            <span class="place">#{{ row.place }}</span>
            <span class="dot" :style="{ background: row.color }" />
            <span class="truncate">{{ row.label }}</span>
            <strong>{{ row.score }}</strong>
          </li>
        </ol>
        <p class="muted">Waiting for the host to start the next round.</p>
      </section>

      <section v-else class="lobby">
        <p class="ready-line">Joined as <strong>{{ name }}</strong></p>
        <p class="muted">
          {{ lobbyRef?.playerCount ?? 0 }} students in lobby · Waiting for host to start...
        </p>
        <div class="controls-hint muted">
          <span>Phone: left thumb moves · right button pulses</span>
          <span>Laptop: WASD / Arrows · Space to pulse</span>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
  .center-page {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .center-page.keyboard {
    align-items: flex-start;
  }

  .card {
    width: min(440px, 100%);
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .brand {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  .brand h1 {
    font-size: clamp(1.7rem, 5vw, 2.2rem);
  }

  .join-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-weight: 600;
  }

  .join-btn {
    width: 100%;
    font-size: 1.05rem;
  }

  .hint {
    font-size: 0.9rem;
    text-align: center;
  }

  .lobby,
  .results {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .ready-line {
    font-size: 1.15rem;
  }

  .controls-hint {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    background: rgba(7, 16, 24, 0.55);
    font-size: 0.88rem;
  }

  .standings-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .standings-list li {
    display: grid;
    grid-template-columns: 36px 12px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    border-radius: var(--radius-sm);
    background: rgba(7, 16, 24, 0.65);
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

  .hud-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .hud-chip {
    min-width: 72px;
    padding: 6px 12px;
    border-radius: var(--radius-sm);
    background: rgba(11, 22, 32, 0.82);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
  }

  .hud-chip.center {
    align-items: center;
  }

  .hud-chip small {
    font-size: 0.68rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--text-muted);
  }

  .hud-chip strong {
    font-size: 1.15rem;
  }

  @media (min-aspect-ratio: 5 / 4) and (max-height: 500px) {
    .hud-chip {
      flex-direction: row;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
    }
  }
</style>
