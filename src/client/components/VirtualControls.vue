<script setup lang="ts">
  import { reactive } from "vue";
  import type { GameConfigWire } from "../../shared/types.ts";
  import { createTouchStick } from "../input/touch-controls.ts";

  const props = defineProps<{
    controls: GameConfigWire["controls"];
    secondaryLabel?: string;
    cooldownActive?: boolean;
  }>();

  const emit = defineEmits<{
    move: [x: number, y: number];
    button: [id: string];
  }>();

  const stick = createTouchStick(40);
  const knob = reactive({ x: 0, y: 0, active: false });

  function syncStick(): void {
    knob.x = stick.state.knobX;
    knob.y = stick.state.knobY;
    knob.active = stick.state.active;
    emit("move", stick.state.mx, stick.state.my);
  }

  function onDown(e: PointerEvent): void {
    stick.onPointerDown(e);
    syncStick();
  }

  function onMove(e: PointerEvent): void {
    stick.onPointerMove(e);
    syncStick();
  }

  function onUp(e: PointerEvent): void {
    stick.onPointerUp(e);
    syncStick();
  }
</script>

<template>
  <div class="controls-layer">
    <div
      v-if="props.controls.joystick"
      data-hud="joystick"
      class="stick-base"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @lostpointercapture="onUp"
    >
      <div
        class="stick-knob"
        :class="{ active: knob.active }"
        :style="{ transform: `translate(${knob.x}px, ${knob.y}px)` }"
      />
    </div>

    <div class="action-buttons" data-hud="actions">
      <button
        v-for="btn in props.controls.buttons"
        :key="btn.id"
        type="button"
        class="action-btn"
        :class="[btn.kind, { cooling: props.cooldownActive }]"
        @pointerdown.prevent="emit('button', btn.id)"
      >
        <span>{{ btn.label }}</span>
        <small v-if="props.secondaryLabel">{{ props.secondaryLabel }}</small>
        <small v-else>{{ btn.keyHint }}</small>
      </button>
    </div>
  </div>
</template>

<style scoped>
  .controls-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .stick-base {
    position: absolute;
    left: 6px;
    bottom: 8px;
    width: 112px;
    height: 112px;
    border-radius: 50%;
    border: 2px solid rgba(125, 198, 214, 0.42);
    background: rgba(11, 22, 32, 0.55);
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: auto;
    touch-action: none;
  }

  .stick-knob {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: rgba(93, 228, 199, 0.55);
    border: 2px solid var(--accent);
    pointer-events: none;
  }

  .stick-knob.active {
    background: var(--accent);
  }

  .action-buttons {
    position: absolute;
    right: 6px;
    bottom: 12px;
    display: flex;
    gap: 10px;
    pointer-events: none;
  }

  .action-btn {
    pointer-events: auto;
    width: 84px;
    height: 84px;
    border-radius: 50%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 4px;
    border: 2px solid var(--accent);
    background: rgba(93, 228, 199, 0.2);
    color: var(--text);
    font-size: 0.95rem;
    font-weight: 800;
  }

  .action-btn small {
    font-size: 0.7rem;
    font-weight: 600;
    color: var(--accent);
  }

  .action-btn.cooling {
    opacity: 0.65;
    border-color: var(--border);
  }

  @media (min-aspect-ratio: 5 / 4) and (max-height: 500px) {
    .stick-base {
      width: 96px;
      height: 96px;
      bottom: 4px;
    }

    .action-btn {
      width: 74px;
      height: 74px;
    }
  }
</style>
