let ctx: AudioContext | null = null;
let muted = true;

function ensureContext(): AudioContext | null {
  if (muted) return null;
  if (!ctx && typeof AudioContext !== "undefined") {
    ctx = new AudioContext();
  }
  if (ctx?.state === "suspended") {
    void ctx.resume().catch(() => undefined);
  }
  return ctx;
}

function playTone(
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType,
  gainVal: number,
): void {
  const audio = ensureContext();
  if (!audio) return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export function setAudioMuted(nextMuted: boolean): void {
  muted = nextMuted;
  if (!muted) ensureContext();
}

export function isAudioMuted(): boolean {
  return muted;
}

export const sfx = {
  pickup: () => playTone(520, 880, 0.11, "sine", 0.08),
  pulse: () => playTone(260, 110, 0.22, "triangle", 0.1),
  bump: () => playTone(150, 65, 0.16, "sawtooth", 0.07),
  roundStart: () => playTone(330, 660, 0.28, "triangle", 0.1),
  roundEnd: () => playTone(520, 260, 0.45, "sine", 0.1),
};
