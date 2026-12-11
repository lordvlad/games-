import { store } from "./store";

let ctx: AudioContext | null = null;

function note(freq: number, duration = 0.22, vol = 0.14, delay = 0, type: OscillatorType = "sine") {
  if (!store.get().sound) return;
  try {
    ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  } catch {
    // No audio device: games stay silent.
  }
}

/** Soft marimba-style cues. Never harsh, even for a miss. */
export const sound = {
  tap: () => note(523.25, 0.12, 0.1),
  match() {
    note(523.25, 0.25, 0.14);
    note(659.25, 0.25, 0.14, 0.08);
    note(783.99, 0.35, 0.16, 0.16);
  },
  miss: () => note(293.66, 0.18, 0.08, 0, "triangle"),
  celebrate() {
    const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const at = [0, 0.11, 0.22, 0.34, 0.5, 0.64];
    melody.forEach((f, i) => note(f, 0.32, 0.16, at[i]));
  },
};

/** Short haptic pulse; the Android shell provides AndroidBridge.vibrate. */
export function buzz(ms: number) {
  const bridge = (window as any).AndroidBridge;
  if (bridge) bridge.vibrate(ms);
  else navigator.vibrate?.(ms);
}
