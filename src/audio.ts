/** Sound effects by name. Synthesised, so the game stays a single file. */
export type Sfx = 'step' | 'punch' | 'hit' | 'shot' | 'cash' | 'pickup' | 'drop' | 'door' | 'deny' | 'siren' | 'done' | 'hurt';
export interface AudioOut {
  /** Call from a user gesture. */
  unlock(): void;
  play(name: Sfx, volume?: number): void;
  /** Called every frame. speed is m/s, 0 when not driving; night is 0 to 1. */
  ambience(state: { speed: number; night: number; drone: boolean }): void;
  muted: boolean;
}

export function createAudio(): AudioOut {
  let ctx: AudioContext | null = null, engine: OscillatorNode | null = null, engineGain: GainNode | null = null, noise: AudioBuffer | null = null;
  const tone = (f0: number, f1: number, t: number, v: number, type: OscillatorType = 'square', delay = 0) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain(), at = ctx!.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + t);
    g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.0001, at + t);
    o.connect(g).connect(ctx!.destination); o.start(at); o.stop(at + t);
  };
  const hiss = (t: number, v: number, freq: number) => {
    const s = ctx!.createBufferSource(), g = ctx!.createGain(), f = ctx!.createBiquadFilter(), at = ctx!.currentTime;
    s.buffer = noise; f.type = 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.0001, at + t);
    s.connect(f).connect(g).connect(ctx!.destination); s.start(at, Math.random() * 0.5, t);
  };
  const out: AudioOut = {
    muted: false,
    unlock() {
      if (ctx) { void ctx.resume(); return; }
      try {
        ctx = new AudioContext();
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        engine = ctx.createOscillator(); engineGain = ctx.createGain(); engine.type = 'sawtooth'; engineGain.gain.value = 0;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; engine.connect(f).connect(engineGain).connect(ctx.destination); engine.start();
      } catch { ctx = null; }
    },
    play(name, volume = 1) {
      if (!ctx || out.muted) return;
      const v = 0.12 * volume;
      switch (name) {
        case 'step': hiss(0.06, v * 0.5, 700); break;
        case 'punch': hiss(0.09, v, 1200); break;
        case 'hit': hiss(0.12, v * 2, 900); tone(140, 50, 0.12, v, 'triangle'); break;
        case 'shot': hiss(0.28, v * 5, 3200); tone(180, 40, 0.15, v * 1.5, 'square'); break;
        case 'cash': tone(900, 900, 0.06, v * 0.5); tone(1350, 1350, 0.12, v * 0.5, 'square', 0.07); break;
        case 'pickup': tone(300, 460, 0.08, v * 0.5, 'triangle'); break;
        case 'drop': hiss(0.12, v * 1.6, 400); break;
        case 'door': tone(120, 70, 0.2, v, 'sawtooth'); hiss(0.1, v, 500); break;
        case 'deny': tone(180, 150, 0.14, v * 0.6); break;
        case 'siren': tone(620, 940, 0.4, v * 0.5, 'triangle'); tone(940, 620, 0.4, v * 0.5, 'triangle', 0.4); break;
        case 'done': tone(520, 520, 0.09, v * 0.5); tone(660, 660, 0.09, v * 0.5, 'square', 0.1); tone(780, 780, 0.18, v * 0.5, 'square', 0.2); break;
        case 'hurt': tone(220, 90, 0.18, v, 'sawtooth'); break;
      }
    },
    ambience({ speed, drone }) {
      if (!ctx || !engine || !engineGain) return;
      const on = !out.muted && (drone || speed !== 0);
      engineGain.gain.setTargetAtTime(on ? (drone ? 0.015 : 0.05) : 0, ctx.currentTime, 0.1);
      engine.frequency.setTargetAtTime(drone ? 190 : 45 + Math.abs(speed) * 6, ctx.currentTime, 0.08);
    },
  };
  return out;
}
