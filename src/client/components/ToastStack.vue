<script setup lang="ts">
  import { toastsRef } from "../network/state.ts";
</script>

<template>
  <div class="toasts" aria-live="assertive">
    <div v-for="item in toastsRef" :key="item.id" class="toast" :class="item.tone">
      {{ item.message }}
    </div>
  </div>
</template>

<style scoped>
  .toasts {
    position: fixed;
    bottom: calc(var(--safe-bottom) + 16px);
    left: 50%;
    transform: translateX(-50%);
    z-index: var(--z-toast);
    display: flex;
    flex-direction: column;
    gap: 8px;
    pointer-events: none;
    max-width: calc(100vw - var(--safe-left) - var(--safe-right) - 24px);
  }

  .toast {
    padding: 10px 16px;
    border-radius: var(--radius-sm);
    font-weight: 600;
    text-align: center;
    background: var(--bg-panel-solid);
    border: 1px solid var(--border-strong);
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.4);
  }

  .toast.error {
    border-color: var(--danger);
    color: #ffd9d9;
  }
</style>
