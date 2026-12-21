export interface KeyboardState {
  mx: number;
  my: number;
  pulsePressed: boolean;
}

export function createKeyboardController(onPulse: () => void) {
  const held = new Set<string>();
  const state: KeyboardState = { mx: 0, my: 0, pulsePressed: false };

  const recompute = (): void => {
    let x = 0;
    let y = 0;
    if (held.has("KeyA") || held.has("ArrowLeft")) x -= 1;
    if (held.has("KeyD") || held.has("ArrowRight")) x += 1;
    if (held.has("KeyW") || held.has("ArrowUp")) y -= 1;
    if (held.has("KeyS") || held.has("ArrowDown")) y += 1;
    const len = Math.hypot(x, y);
    state.mx = len > 1 ? x / len : x;
    state.my = len > 1 ? y / len : y;
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "Space" && !e.repeat) {
      state.pulsePressed = true;
      onPulse();
      return;
    }
    held.add(e.code);
    recompute();
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === "Space") {
      state.pulsePressed = false;
      return;
    }
    held.delete(e.code);
    recompute();
  };

  const clear = (): void => {
    held.clear();
    state.mx = 0;
    state.my = 0;
    state.pulsePressed = false;
  };

  window.addEventListener("keydown", onKeyDown, { passive: false });
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clear();
  });

  return {
    state,
    clear,
    dispose(): void {
      clear();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clear);
    },
  };
}
