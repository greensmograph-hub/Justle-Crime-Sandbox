import { describe, expect, it } from 'vitest';
import type { AudioOut, Heard } from '../src/audio';
import type { Actor } from '../src/game/actors';
import type { Game } from '../src/game/game';
import { MAX_SPEECH, SpeechEngine } from '../src/speech/engine';
import { SPEECH_SR, synthesize } from '../src/speech/klatt';
import { MOODS, type Mood } from '../src/speech/prosody';
import { PRESET_VOICES, voiceFor } from '../src/speech/voice';

describe('Klatt speech synthesizer', () => {
  it('synthesizes clean finite normalized audio with a matching 20 Hz envelope', () => {
    const res = synthesize('Rent went up again.', PRESET_VOICES.baritone.voice, 'calm');
    expect(res.sampleRate).toBe(SPEECH_SR);
    expect(res.pcm.length).toBeGreaterThan(SPEECH_SR * 0.4);
    expect(res.durationMs).toBeGreaterThan(400);
    expect(res.env.length).toBeGreaterThan(8);

    let peak = 0;
    let sumSq = 0;
    for (let i = 0; i < res.pcm.length; i++) {
      const x = res.pcm[i];
      expect(Number.isFinite(x)).toBe(true);
      if (Math.abs(x) > peak) peak = Math.abs(x);
      sumSq += x * x;
    }
    const rms = Math.sqrt(sumSq / res.pcm.length);
    expect(peak).toBeGreaterThan(0.5);
    expect(peak).toBeLessThanOrEqual(0.95);
    expect(rms).toBeGreaterThan(0.05);
    expect(Math.max(...res.env)).toBeGreaterThan(80);
  });

  it('produces distinct durations and dynamics for moods', () => {
    const line = 'Keep it moving.';
    const calm = synthesize(line, PRESET_VOICES.gravel.voice, 'calm');
    const angry = synthesize(line, PRESET_VOICES.gravel.voice, 'angry');
    const scared = synthesize(line, PRESET_VOICES.gravel.voice, 'scared');
    const drunk = synthesize(line, PRESET_VOICES.gravel.voice, 'drunk');
    const tired = synthesize(line, PRESET_VOICES.gravel.voice, 'tired');

    expect(drunk.durationMs).toBeGreaterThan(calm.durationMs * 1.15);
    expect(tired.durationMs).toBeGreaterThan(calm.durationMs * 1.08);
    expect(scared.durationMs).toBeLessThan(calm.durationMs * 0.92);
    expect(angry.durationMs).toBeLessThan(calm.durationMs * 0.96);
    for (const m of Object.keys(MOODS) as Mood[]) {
      const r = synthesize('Hello there.', PRESET_VOICES.alto.voice, m);
      expect(Number.isFinite(r.durationMs)).toBe(true);
      expect(r.pcm.every(Number.isFinite)).toBe(true);
    }
  });

  it('keeps all 500 generated city voices strictly adult and deterministic', () => {
    const kinds = ['civ', 'clerk', 'cop', 'goon', 'guard', 'security'];
    const pitches: number[] = [];
    for (let i = 0; i < 500; i++) {
      const v1 = voiceFor({ seed: i * 13 + 7, kind: kinds[i % kinds.length] });
      const v2 = voiceFor({ seed: i * 13 + 7, kind: kinds[i % kinds.length] });
      expect(v1).toEqual(v2);
      expect(v1.pitch).toBeGreaterThanOrEqual(88);
      expect(v1.pitch).toBeLessThanOrEqual(228);
      expect(v1.throat).toBeGreaterThanOrEqual(0.89);
      expect(v1.throat).toBeLessThanOrEqual(1.17);
      expect(v1.speed).toBeGreaterThanOrEqual(0.84);
      expect(v1.speed).toBeLessThanOrEqual(1.16);
      pitches.push(v1.pitch);
    }
    const minP = Math.min(...pitches), maxP = Math.max(...pitches);
    expect(maxP - minP).toBeGreaterThan(90); // varied across the city
  });

  it('synthesizes quickly enough for real-time off-thread generation', () => {
    const lines = [
      'Move along.',
      'You hear about the raid?',
      'Rent went up again. Payday can’t come soon enough.',
      'Exact change helps. Somebody’s double parked out front.',
    ];
    // Warm up JIT
    synthesize('Warm up.', PRESET_VOICES.baritone.voice, 'calm');
    const times: number[] = [];
    for (const line of lines) {
      const t0 = performance.now();
      const res = synthesize(line, PRESET_VOICES.baritone.voice, 'calm');
      const ms = performance.now() - t0;
      times.push(ms);
      console.log(`  synth "${line}" (${(res.durationMs / 1000).toFixed(2)}s audio) => ${ms.toFixed(2)} ms`);
    }
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    console.log(`  average synthesis time: ${avg.toFixed(2)} ms`);
    expect(avg).toBeLessThan(60);
  });

  it('handles empty or emoji-only input gracefully', () => {
    const r = synthesize('👋 💤', PRESET_VOICES.bright.voice, 'calm');
    expect(r.durationMs).toBe(0);
    expect(r.pcm.length).toBeGreaterThan(0);
  });
});

function fakeAudio() {
  const playing = new Set<string>();
  let updates = 0;
  const audio: AudioOut = {
    unlock() {},
    play() {},
    ambience() {},
    menu() {},
    menuTime: () => null,
    muted: false,
    load: { mb: 0, loops: 0, rings: 0 },
    speak(id) { playing.add(id); return true; },
    updateSpeech() { updates++; },
    stopSpeech(id) { if (id) playing.delete(id); else playing.clear(); },
  };
  return { audio, playing, getUpdates: () => updates };
}

function fakeActor(id: number, x = 2, z = 0): Actor {
  return {
    look: id * 97 + 11,
    kind: 'civ',
    role: '',
    mode: 'stand',
    x, y: 0, z,
    seat: 0,
    gang: 0,
    person: null,
    talk: 0,
  } as unknown as Actor;
}

describe('SpeechEngine runtime behavior', () => {
  const near: Heard = { gain: 0.8, wet: 0.1, hz: 7000, pan: 0.2, lag: 0.01 };
  const fakeGame = { sim: { state: { hostility: [0, 0, 0, 0, 0], x: { gambling: { regulars: [] } } } } } as unknown as Game;

  it('does zero work and creates no worker when disabled (default)', () => {
    let created = 0;
    const fa = fakeAudio();
    const engine = new SpeechEngine(fa.audio, () => near, () => fakeGame, () => { created++; return {} as Worker; });
    const a = fakeActor(1);
    expect(engine.enabled).toBe(false);
    engine.speak(a, 'Hello there.', 'talk', 2);
    engine.update(1 / 60);
    expect(created).toBe(0);
    expect(engine.stats).toEqual({ cached: 0, active: 0, pending: 0, worker: false });
    expect(engine.speakingPoints().length).toBe(0);
    expect(a.talk).toBe(0);
  });

  it('caches repeated lines, caps at 2 speakers, and preempts by priority', () => {
    let posted = 0;
    let fakeWorker: { onmessage: ((e: MessageEvent) => void) | null; postMessage: (req: { id: number; text: string; voice: typeof PRESET_VOICES.baritone.voice; mood: Mood }) => void; terminate: () => void };
    const fa = fakeAudio();
    const engine = new SpeechEngine(fa.audio, () => near, () => fakeGame, () => {
      fakeWorker = {
        onmessage: null,
        postMessage(req) {
          posted++;
          const res = synthesize(req.text, req.voice, req.mood);
          this.onmessage?.({ data: { id: req.id, pcm: res.pcm, env: res.env, durationMs: res.durationMs } } as MessageEvent);
        },
        terminate() {},
      };
      return fakeWorker as unknown as Worker;
    });
    engine.enabled = true;

    const a = fakeActor(1, -2, 0);
    const b = fakeActor(2, 2, 0);
    const c = fakeActor(3, 0, -2);
    const d = fakeActor(4, 1, -2);

    // Cache hit for identical voice/mood/line
    engine.speak(a, 'Move along.', 'talk', 0);
    expect(posted).toBe(1);
    expect(engine.stats.cached).toBe(1);
    engine.speak(a, 'Move along.', 'talk', 0);
    expect(posted).toBe(1); // served from LRU cache

    // Cap at MAX_SPEECH (2)
    engine.speak(b, 'Long night.', 'talk', 0);
    expect(engine.stats.active).toBe(MAX_SPEECH);
    engine.speak(c, 'Morning.', 'talk', 0);
    expect(engine.stats.active).toBe(MAX_SPEECH);

    // Higher-priority conversation/alarm line preempts a lower-priority speaker
    engine.speak(d, 'Back off!', 'alarm', 2);
    expect(engine.stats.active).toBe(MAX_SPEECH);
    expect(fa.playing.size).toBe(MAX_SPEECH);

    // Envelope drives actor.talk during update
    engine.update(0.15);
    expect(engine.speakingPoints().length).toBe(MAX_SPEECH);
    engine.dispose();
    expect(engine.stats).toEqual({ cached: 0, active: 0, pending: 0, worker: false });
    expect(a.talk).toBe(0);
    expect(d.talk).toBe(0);
  });

  it('measures frame-time overhead OFF vs ON idle vs ON with 2 active speakers', () => {
    const fa = fakeAudio();
    const engine = new SpeechEngine(fa.audio, () => near, () => fakeGame, () => ({
      onmessage: null,
      postMessage(req: { id: number; text: string; voice: typeof PRESET_VOICES.baritone.voice; mood: Mood }) {
        const res = synthesize(req.text, req.voice, req.mood);
        (this as { onmessage: ((e: MessageEvent) => void) | null }).onmessage?.({
          data: { id: req.id, pcm: res.pcm, env: res.env, durationMs: Math.max(res.durationMs, 40_000) },
        } as MessageEvent);
      },
      terminate() {},
    }) as unknown as Worker);

    const N = 2000;
    const bench = (label: string) => {
      const t0 = performance.now();
      for (let i = 0; i < N; i++) engine.update(1 / 60);
      const ms = (performance.now() - t0) / N;
      console.log(`  frame overhead [${label}]: ${ms.toFixed(6)} ms/frame`);
      return ms;
    };

    const offMs = bench('OFF');
    engine.enabled = true;
    const idleMs = bench('ON idle');
    engine.speak(fakeActor(1, -2, 0), 'You hear about the raid?', 'talk', 0);
    engine.speak(fakeActor(2, 2, 0), 'I heard nothing. So did you.', 'talk', 0);
    expect(engine.stats.active).toBe(2);
    const activeMs = bench('ON 2 speakers');
    engine.dispose();

    expect(offMs).toBeLessThan(0.05);
    expect(idleMs).toBeLessThan(0.05);
    expect(activeMs).toBeLessThan(0.1);
  });
});
