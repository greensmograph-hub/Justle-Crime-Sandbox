import type { AudioOut, Heard } from '../audio';
import type { Point } from '../game/acoustics';
import type { Actor } from '../game/actors';
import type { Bubble } from '../game/chatter';
import type { Game } from '../game/game';
import { quirksOf } from '../sim/persona';
import { ENV_HZ } from './klatt';
import { moodFor } from './mood';
import type { Mood } from './prosody';
import SpeechWorker from './speech.worker?worker&inline';
import type { SpeechRequest, SpeechResponse } from './speech.worker';
import { voiceFor, voiceKey, type Voice } from './voice';

/**
 * Runtime speech controller for Justle World.
 * - Behind `enabled` (default false): when off, zero workers spawn, zero cache allocates, zero work runs.
 * - Synthesizes off the main thread via an inline Web Worker with zero-copy ArrayBuffer transfers.
 * - LRU caches repeated lines (up to MAX_CACHE entries).
 * - Hard cap of MAX_SPEECH (2) concurrent speakers, with priority preemption.
 * - Updates spatial acoustics every ~50 ms and drives actor.talk (0..1) from the 20 Hz envelope.
 */

export const SPEECH_CARRY = { ref: 2.8, reach: 24 };
export const MAX_SPEECH = 2;
const MAX_CACHE = 48;

interface CachedLine {
  pcm: Float32Array<ArrayBuffer>;
  env: Uint8Array<ArrayBuffer>;
  durationMs: number;
}

interface Active {
  id: string;
  actor: Actor;
  priority: number;
  env: Uint8Array<ArrayBuffer>;
  elapsed: number;
  duration: number;
  point: Point;
}

interface Pending {
  reqId: number;
  key: string;
  actor: Actor;
  priority: number;
  text: string;
  voice: Voice;
  mood: Mood;
}

export class SpeechEngine {
  private _enabled = false;
  private worker: Worker | null = null;
  private nextId = 1;
  private cache = new Map<string, CachedLine>();
  private active = new Map<Actor, Active>();
  private pending = new Map<number, Pending>();
  private points: Point[] = [];
  private hearClock = 0;

  constructor(
    private audio: AudioOut,
    private hearAt: (p: Point) => Heard,
    private getGame: () => Game,
    private makeWorker: () => Worker = () => new SpeechWorker(),
  ) {}

  get enabled() { return this._enabled; }
  set enabled(on: boolean) {
    if (this._enabled === on) return;
    this._enabled = on;
    if (!on) this.dispose();
  }

  /** Number of cached lines and active speakers (for diagnostics/tests). */
  get stats() {
    return { cached: this.cache.size, active: this.active.size, pending: this.pending.size, worker: !!this.worker };
  }

  /** World points of people currently speaking (at most 2) for ducking wordless murmur. */
  speakingPoints(): readonly Point[] {
    if (!this._enabled || !this.active.size) return EMPTY_POINTS;
    this.points.length = 0;
    for (const a of this.active.values()) this.points.push(a.point);
    return this.points;
  }

  /** Queue a written line spoken by an actor. Completely free no-op when disabled. */
  speak(actor: Actor, text: string, tone: Bubble['tone'] = 'talk', priority = tone === 'alarm' ? 1 : 0) {
    if (!this._enabled) return;
    const clean = text.trim();
    if (!clean) return;
    const g = this.getGame();
    const voice = voiceFor({
      seed: actor.look,
      kind: actor.kind,
      role: actor.role,
      first: actor.person?.first ?? actor.first,
      quirks: actor.person ? quirksOf(actor.person) : undefined,
    });
    const mood = moodFor(g, actor, clean, tone);
    const key = `${voiceKey(voice)}|${mood}|${clean}`;

    // Skip if already out of earshot (unless high-priority player conversation)
    const pt: Point = { x: actor.x, y: actor.y + (actor.seat ? 1.25 : 1.58), z: actor.z };
    const heard = this.hearAt(pt);
    if (priority < 2 && heard.gain + heard.wet < 0.04) return;

    // Enforce max 2 concurrent speakers
    if (!this.active.has(actor) && this.active.size >= MAX_SPEECH) {
      let lowest: Active | null = null;
      for (const act of this.active.values()) {
        if (!lowest || act.priority < lowest.priority) lowest = act;
      }
      if (lowest && priority > lowest.priority) {
        this.stopActor(lowest.actor);
      } else {
        return;
      }
    }

    // Check LRU cache first
    const hit = this.cache.get(key);
    if (hit) {
      // Refresh LRU position
      this.cache.delete(key);
      this.cache.set(key, hit);
      this.playCached(actor, hit, priority);
      return;
    }

    // Avoid duplicate in-flight synthesis for same actor
    for (const [rid, p] of this.pending) {
      if (p.actor === actor) {
        if (p.priority > priority) return;
        this.pending.delete(rid);
        break;
      }
    }

    const reqId = this.nextId++;
    this.pending.set(reqId, { reqId, key, actor, priority, text: clean, voice, mood });
    this.ensureWorker().postMessage({ id: reqId, text: clean, voice, mood } satisfies SpeechRequest);
  }

  /** Advance active envelopes and refresh spatial panning/muffling. No-op when disabled or quiet. */
  update(dt: number) {
    if (!this._enabled || !this.active.size) return;
    this.hearClock += dt;
    const refreshHeard = this.hearClock >= 0.05;
    if (refreshHeard) this.hearClock = 0;

    for (const [actor, act] of this.active) {
      act.elapsed += dt;
      if (act.elapsed >= act.duration + 0.08 || actor.mode === 'down') {
        this.stopActor(actor);
        continue;
      }
      const idx = Math.min(act.env.length - 1, Math.max(0, Math.floor(act.elapsed * ENV_HZ)));
      actor.talk = act.env[idx] / 255;
      act.point.x = actor.x;
      act.point.y = actor.y + (actor.seat ? 1.25 : 1.58);
      act.point.z = actor.z;
      if (refreshHeard) {
        this.audio.updateSpeech(act.id, this.hearAt(act.point));
      }
    }
  }

  /** Stop all active speech and clear actor mouth states. */
  stopAll() {
    for (const actor of [...this.active.keys()]) this.stopActor(actor);
    this.pending.clear();
    this.audio.stopSpeech();
  }

  /** Stop playback, terminate the worker, and clear cache to free memory. */
  dispose() {
    this.stopAll();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.cache.clear();
  }

  private stopActor(actor: Actor) {
    const act = this.active.get(actor);
    if (!act) return;
    this.active.delete(actor);
    actor.talk = 0;
    this.audio.stopSpeech(act.id);
  }

  private playCached(actor: Actor, line: CachedLine, priority: number) {
    if (!this._enabled || actor.mode === 'down') return;
    this.stopActor(actor);

    // Re-check cap in case 2 others started while waiting for worker
    if (this.active.size >= MAX_SPEECH) {
      let lowest: Active | null = null;
      for (const act of this.active.values()) {
        if (!lowest || act.priority < lowest.priority) lowest = act;
      }
      if (lowest && priority > lowest.priority) this.stopActor(lowest.actor);
      else return;
    }

    const pt: Point = { x: actor.x, y: actor.y + (actor.seat ? 1.25 : 1.58), z: actor.z };
    const id = `sp_${this.nextId++}`;
    const heard = this.hearAt(pt);
    const ok = this.audio.speak(id, line.pcm, heard, 0.72, () => {
      const cur = this.active.get(actor);
      if (cur && cur.id === id) {
        this.active.delete(actor);
        actor.talk = 0;
      }
    });
    if (!ok) return;

    this.active.set(actor, {
      id,
      actor,
      priority,
      env: line.env,
      elapsed: 0,
      duration: line.durationMs / 1000,
      point: pt,
    });
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const w = this.makeWorker();
    w.onmessage = (e: MessageEvent<SpeechResponse>) => {
      const res = e.data;
      const p = this.pending.get(res.id);
      if (!p) return;
      this.pending.delete(res.id);
      if (!this._enabled) return;

      const entry: CachedLine = { pcm: res.pcm, env: res.env, durationMs: res.durationMs };
      this.cache.set(p.key, entry);
      if (this.cache.size > MAX_CACHE) {
        const oldest = this.cache.keys().next().value;
        if (oldest !== undefined) this.cache.delete(oldest);
      }
      this.playCached(p.actor, entry, p.priority);
    };
    this.worker = w;
    return w;
  }
}

const EMPTY_POINTS: readonly Point[] = Object.freeze([]);
