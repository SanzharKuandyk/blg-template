<script setup lang="ts">
  import { computed, ref } from "vue";
  import { pushToast } from "../network/state.ts";

  const props = defineProps<{
    joinUrl: string;
    compact?: boolean;
  }>();

  const copied = ref(false);
  const qrSrc = computed(() => `/api/qr?v=${encodeURIComponent(props.joinUrl)}`);

  async function copyUrl(): Promise<void> {
    try {
      await navigator.clipboard.writeText(props.joinUrl);
      copied.value = true;
      setTimeout(() => {
        copied.value = false;
      }, 1600);
    } catch {
      pushToast("Copy failed — select the link manually.", "error");
    }
  }
</script>

<template>
  <div class="qr-card" :class="{ compact: props.compact }">
    <img :src="qrSrc" alt="QR code to join the game" class="qr-img">
    <div v-if="!props.compact" class="qr-meta">
      <div class="muted qr-label">Join URL</div>
      <div class="qr-url truncate">{{ props.joinUrl }}</div>
      <button type="button" @click="copyUrl">
        {{ copied ? "Copied!" : "Copy link" }}
      </button>
    </div>
    <div v-else class="qr-compact-url truncate">
      {{ props.joinUrl.replace(/^https?:\/\//, "") }}
    </div>
  </div>
</template>

<style scoped>
  .qr-card {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 14px;
    border-radius: var(--radius-md);
    background: var(--bg-card);
    border: 1px solid var(--border);
  }

  .qr-img {
    width: 128px;
    height: 128px;
    border-radius: 10px;
    background: #fff;
    padding: 6px;
    flex-shrink: 0;
  }

  .qr-meta {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }

  .qr-label {
    font-size: 0.85rem;
    font-weight: 600;
  }

  .qr-url {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.95rem;
    font-weight: 700;
    color: var(--accent);
  }

  .qr-card.compact {
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    background: rgba(11, 22, 32, 0.92);
  }

  .qr-card.compact .qr-img {
    width: 108px;
    height: 108px;
  }

  .qr-compact-url {
    font-size: 0.72rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    max-width: 112px;
    color: var(--accent);
    text-align: center;
  }
</style>
