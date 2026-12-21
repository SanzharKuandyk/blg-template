<script setup lang="ts">
  import { computed } from "vue";
  import { openSocket } from "../network/client-socket.ts";
  import { connectionState, lobbyRef } from "../network/state.ts";

  const showBanner = computed(
    () =>
      connectionState.status === "reconnecting" ||
      connectionState.status === "superseded" ||
      Boolean(lobbyRef.value?.paused),
  );

  function takeOver(): void {
    openSocket(connectionState.role);
  }
</script>

<template>
  <div v-if="showBanner" class="banner" role="status" aria-live="polite">
    <template v-if="connectionState.status === 'superseded'">
      <span>This game is open in another tab.</span>
      <button type="button" class="primary" @click="takeOver">Play here</button>
    </template>
    <template v-else-if="connectionState.status === 'reconnecting'">
      <span>Reconnecting to classroom game...</span>
    </template>
    <template v-else-if="lobbyRef?.paused">
      <span>{{ lobbyRef.pauseReason || "Paused by host" }}</span>
    </template>
  </div>
</template>

<style scoped>
  .banner {
    position: fixed;
    top: calc(var(--safe-top) + 12px);
    left: 50%;
    transform: translateX(-50%);
    z-index: var(--z-banner);
    display: flex;
    align-items: center;
    gap: 12px;
    max-width: calc(100vw - var(--safe-left) - var(--safe-right) - 24px);
    padding: 10px 16px;
    border-radius: var(--radius-md);
    background: rgba(12, 24, 34, 0.96);
    border: 1px solid var(--gold);
    color: var(--text);
    font-weight: 700;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
  }
</style>
