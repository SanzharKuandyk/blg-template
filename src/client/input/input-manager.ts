import { sendInput } from "../network/client-socket.ts";
import { worldBuffer } from "../network/world-buffer.ts";
import { createKeyboardController } from "./keyboard.ts";

export interface UnifiedInput {
  mx: number;
  my: number;
  pulseQueued: boolean;
}

export const localInput: UnifiedInput = {
  mx: 0,
  my: 0,
  pulseQueued: false,
};

export function createInputManager() {
  let touchX = 0;
  let touchY = 0;
  let lastSentX = 0;
  let lastSentY = 0;
  let lastResetVersion = worldBuffer.inputResetVersion;

  const queuePulse = (): void => {
    localInput.pulseQueued = true;
    sendNow(true);
  };

  const keyboard = createKeyboardController(queuePulse);

  const sendNow = (forcePulse = false): void => {
    if (worldBuffer.inputResetVersion !== lastResetVersion) {
      lastResetVersion = worldBuffer.inputResetVersion;
      touchX = 0;
      touchY = 0;
      keyboard.clear();
    }
    const mx = Math.abs(touchX) > 0.01 || Math.abs(touchY) > 0.01 ? touchX : keyboard.state.mx;
    const my = Math.abs(touchX) > 0.01 || Math.abs(touchY) > 0.01 ? touchY : keyboard.state.my;
    localInput.mx = mx;
    localInput.my = my;

    const pulse = forcePulse || localInput.pulseQueued;
    localInput.pulseQueued = false;
    lastSentX = mx;
    lastSentY = my;

    if (worldBuffer.phase === "playing" && !worldBuffer.paused) {
      sendInput({ mx, my, ...(pulse ? { pulse: true } : {}) });
    }
  };

  // Cap continuous WS input sends at 20 Hz, sending immediately on stop or pulse.
  const timer = setInterval(() => {
    const mx = Math.abs(touchX) > 0.01 || Math.abs(touchY) > 0.01 ? touchX : keyboard.state.mx;
    const my = Math.abs(touchX) > 0.01 || Math.abs(touchY) > 0.01 ? touchY : keyboard.state.my;
    const stopped =
      Math.abs(mx) < 0.01 &&
      Math.abs(my) < 0.01 &&
      (Math.abs(lastSentX) >= 0.01 || Math.abs(lastSentY) >= 0.01);
    const active = Math.abs(mx) >= 0.01 || Math.abs(my) >= 0.01;
    if (active || stopped || localInput.pulseQueued) {
      sendNow(false);
    }
  }, 50);

  return {
    setTouchVector(x: number, y: number): void {
      touchX = x;
      touchY = y;
      if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) {
        sendNow(false);
      }
    },
    triggerButton(buttonId: string): void {
      if (buttonId === "pulse") {
        queuePulse();
      }
    },
    dispose(): void {
      clearInterval(timer);
      keyboard.dispose();
    },
  };
}
