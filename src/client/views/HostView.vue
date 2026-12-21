<script setup lang="ts">
  import { computed, onMounted, onUnmounted, ref } from "vue";
  import type { GameConfigWire, LobbySnapshot } from "../../shared/types.ts";
  import QrCard from "../components/QrCard.vue";
  import { getJson, postJson } from "../network/api.ts";
  import { closeSocket, openSocket, sendHostCommand } from "../network/client-socket.ts";
  import { gameConfigRef, lobbyRef, pushToast } from "../network/state.ts";

  const authorized = ref(false);
  const requiresPin = ref(false);
  const pin = ref("");
  const errorMsg = ref("");
  const loading = ref(true);

  const joinUrl = computed(() => lobbyRef.value?.joinUrl || window.location.origin);
  const phase = computed(() => lobbyRef.value?.phase ?? "lobby");
  const players = computed(() => lobbyRef.value?.seats ?? []);
  const timeLabel = computed(() => {
    const sec = lobbyRef.value?.timeRemainingSec ?? 0;
    const m = Math.floor(sec / 60);
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  });

  async function loadStatus(): Promise<void> {
    const res = await getJson<{
      authorized: boolean;
      game: GameConfigWire;
      lobby: LobbySnapshot;
    }>("/api/host/status");
    loading.value = false;
    if (res.status === "ok") {
      authorized.value = true;
      gameConfigRef.value = res.value.game;
      lobbyRef.value = res.value.lobby;
      openSocket("host");
      return;
    }
    if (res.error._tag === "HttpError" && res.error.status === 403) {
      errorMsg.value = res.error.message;
      requiresPin.value = true;
    }
  }

  async function submitPin(): Promise<void> {
    const res = await postJson<{ authorized: boolean; game: GameConfigWire }>("/api/host/auth", {
      pin: pin.value,
    });
    if (res.status === "error") {
      pushToast(res.error.message, "error");
      return;
    }
    await loadStatus();
  }

  function kick(id: string): void {
    sendHostCommand("kick", { targetSeatId: id });
  }

  onMounted(() => {
    void loadStatus();
  });

  onUnmounted(() => {
    closeSocket();
  });
</script>

<template>
  <main class="page-scroll host-page">
    <div v-if="loading" class="panel">Loading host console...</div>

    <div v-else-if="!authorized" class="panel locked-card">
      <h1>Host Access</h1>
      <p class="muted">{{ errorMsg || "Open http://127.0.0.1 on the lecturer computer." }}</p>
      <form v-if="requiresPin" class="pin-form" @submit.prevent="submitPin">
        <input v-model="pin" type="password" placeholder="Optional host PIN">
        <button type="submit" class="primary">Unlock host</button>
      </form>
    </div>

    <div v-else class="host-layout">
      <header class="host-header panel">
        <div>
          <span class="badge">{{ phase.toUpperCase() }}</span>
          <h1>{{ gameConfigRef?.title ?? "Lantern Drift" }} — Host</h1>
          <p class="muted">
            {{ lobbyRef?.connectedCount ?? 0 }} / {{ lobbyRef?.playerCount ?? 0 }} connected · Time
            {{ timeLabel }}
          </p>
        </div>
        <div class="host-actions">
          <button
            v-if="phase !== 'playing'"
            type="button"
            class="primary"
            @click="sendHostCommand('start')"
          >
            Start match
          </button>
          <button
            v-if="phase === 'playing' && !lobbyRef?.paused"
            type="button"
            @click="sendHostCommand('pause')"
          >
            Pause
          </button>
          <button
            v-if="phase === 'playing' && lobbyRef?.paused"
            type="button"
            class="primary"
            @click="sendHostCommand('resume')"
          >
            Resume
          </button>
          <button
            v-if="phase === 'playing'"
            type="button"
            @click="sendHostCommand('game', { gameCommand: 'stressWave' })"
          >
            Spawn +50 wave
          </button>
          <button v-if="phase === 'playing'" type="button" @click="sendHostCommand('results')">
            End round
          </button>
          <button type="button" class="danger" @click="sendHostCommand('reset')">New match</button>
          <a href="/projector" target="_blank" rel="noopener" class="proj-link">Open Projector</a>
        </div>
      </header>

      <div class="host-grid">
        <section class="panel">
          <h2>Student Invite</h2>
          <p class="muted sub">
            Run
            <code
              >cloudflared tunnel --url
              {{ joinUrl.replace(/^https?:\/\//, "http://127.0.0.1:") }}</code
            >
            — this QR updates automatically when the first student connects over HTTPS.
          </p>
          <QrCard :join-url="joinUrl" />
        </section>

        <section class="panel">
          <h2>Students ({{ players.length }})</h2>
          <p v-if="players.length === 0" class="muted sub">
            No students yet. Share the QR code above.
          </p>
          <ul v-else class="roster">
            <li v-for="seat in players" :key="seat.id">
              <span class="dot" :style="{ background: seat.color }" />
              <span class="truncate">{{ seat.name }}</span>
              <span class="muted tag">{{
                seat.isBot ? "bot" : seat.connected ? "online" : "away"
              }}</span>
              <button type="button" class="kick-btn" @click="kick(seat.id)">Remove</button>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </main>
</template>

<style scoped>
  .host-page {
    max-width: 1120px;
    margin: 0 auto;
  }

  .locked-card {
    max-width: 440px;
    margin: 60px auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .pin-form {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .host-layout {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .host-header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
  }

  .host-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
  }

  .proj-link {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    padding: 0 16px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-strong);
    color: var(--accent);
    text-decoration: none;
    font-weight: 700;
  }

  .host-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 16px;
  }

  .sub {
    margin: 8px 0 14px;
    font-size: 0.9rem;
    line-height: 1.45;
  }

  .roster {
    list-style: none;
    margin: 12px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 420px;
    overflow-y: auto;
  }

  .roster li {
    display: grid;
    grid-template-columns: 12px minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 10px;
    padding: 6px 10px;
    border-radius: var(--radius-sm);
    background: rgba(7, 16, 24, 0.55);
  }

  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }

  .tag {
    font-size: 0.8rem;
  }

  .kick-btn {
    min-height: 36px;
    padding: 4px 10px;
    font-size: 0.82rem;
  }
</style>
