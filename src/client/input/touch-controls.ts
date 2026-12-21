export interface TouchStickState {
  active: boolean;
  mx: number;
  my: number;
  knobX: number;
  knobY: number;
}

export function createTouchStick(maxRadius = 42) {
  let pointerId: number | null = null;
  let originX = 0;
  let originY = 0;
  const state: TouchStickState = { active: false, mx: 0, my: 0, knobX: 0, knobY: 0 };

  const reset = (): void => {
    pointerId = null;
    state.active = false;
    state.mx = 0;
    state.my = 0;
    state.knobX = 0;
    state.knobY = 0;
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (pointerId !== null) return;
    e.preventDefault();
    pointerId = e.pointerId;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    originX = rect.left + rect.width * 0.5;
    originY = rect.top + rect.height * 0.5;
    state.active = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    update(e.clientX, e.clientY);
  };

  const update = (clientX: number, clientY: number): void => {
    const dx = clientX - originX;
    const dy = clientY - originY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    state.knobX = Math.cos(angle) * clamped;
    state.knobY = Math.sin(angle) * clamped;
    const ratio = clamped / maxRadius;
    if (ratio < 0.08) {
      state.mx = 0;
      state.my = 0;
    } else {
      state.mx = Math.cos(angle) * ratio;
      state.my = Math.sin(angle) * ratio;
    }
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== pointerId) return;
    update(e.clientX, e.clientY);
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== pointerId) return;
    reset();
  };

  return {
    state,
    reset,
    onPointerDown,
    onPointerMove,
    onPointerUp,
  };
}
