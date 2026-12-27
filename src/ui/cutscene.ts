import './cutscene.css';
import type { Sfx } from '../audio';

/**
 * The closing scenes' shared layer, so the three endings look like one set: a layer over the whole screen, big red splashy
 * words that stamp on, sound cues on a timeline, and a key or a click that jumps to the end. The game hears nothing while
 * it is up. Draw your own picture into `root`, under the words.
 */
export interface Scene {
  /** The whole screen. Put the picture in here. */ readonly root: HTMLElement;
  /** Runs something this many seconds from now, unless the player skips first. */ at(seconds: number, run: () => void): void;
  /** Runs every frame with the seconds since the call, until it returns true or the scene ends. */ each(run: (t: number) => boolean | void): void;
  /** Big white words on a red splash, and a smaller line under it. Takes the place of the last one. */ splash(word: string, line?: string): void;
  sound(n: Sfx, volume?: number): void;
  /** Takes the scene down. Safe to call twice. */ close(): void;
  /** Jumps to the end, as a key press does. */ finish(): void;
  /** The way out, on the last picture. */ button(label: string, then?: () => void): HTMLButtonElement;
}
export interface SceneOptions {
  id: string; sound: (n: Sfx, volume?: number) => void;
  /** Called once, when the player skips or calls for the end. Show the last picture, with `button` to leave by. */ end(scene: Scene): void;
  /** Called once, after the scene is gone. */ done?: () => void;
  /** Skipping takes two presses, so a key or a click still on its way does not throw the scene away. */ sure?: boolean;
}
const el = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', text = '') => { const e = document.createElement(t); e.className = c; if (text) e.textContent = text; return e; };

export function cutscene(o: SceneOptions): Scene {
  const root = el('div', 'cutscene'), words = el('div', 'words'), hint = el('p', 'hint', 'Press any key to skip'), timers: number[] = [];
  root.id = o.id; root.setAttribute('role', 'dialog'); root.append(words, hint); document.body.append(root);
  let frames: number[] = [], ended = false, gone = false, leave: HTMLButtonElement | null = null;
  const stop = () => { for (const t of timers) clearTimeout(t); for (const f of frames) cancelAnimationFrame(f); frames = []; };
  const swallow = (e: KeyboardEvent) => e.stopPropagation();
  let asked = 0;
  const skip = () => {
    if (o.sure && !ended && performance.now() - asked > 4000) { asked = performance.now(); hint.textContent = 'Press again to skip'; hint.classList.add('asked'); return; }
    scene.finish();
  };
  const key = (e: KeyboardEvent) => {
    e.stopPropagation(); if (e.repeat) return e.preventDefault();
    if (!ended) { e.preventDefault(); skip(); } else if (e.code === 'Escape') leave?.click();
  };
  addEventListener('keydown', key, true); addEventListener('keyup', swallow, true);
  // A mouse the game still holds, or gets a moment late, could not press anything up here.
  const unlock = () => { if (document.pointerLockElement) document.exitPointerLock(); };
  document.addEventListener('pointerlockchange', unlock); unlock();
  root.onclick = () => skip();
  const scene = {
    root,
    at: (s: number, run: () => void) => { timers.push(window.setTimeout(run, s * 1000)); },
    each: (run: (t: number) => boolean | void) => {
      const from = performance.now(), i = frames.length, step = (now: number) => { if (!gone && !run((now - from) / 1000)) frames[i] = requestAnimationFrame(step); };
      frames.push(requestAnimationFrame(step));
    },
    splash: (word: string, line = '') => {
      // No word takes the last one down.
      if (!word) return words.replaceChildren();
      const s = el('div', 'splash'); s.append(el('strong', '', word));
      words.replaceChildren(s, ...(line ? [el('p', '', line)] : []));
    },
    sound: o.sound,
    finish: () => { if (ended || gone) return; ended = true; stop(); hint.remove(); root.classList.add('ended'); o.end(scene); },
    button: (label: string, then?: () => void) => {
      const b = el('button', 'leave', label); leave = b; root.append(b);
      b.onclick = e => { e.stopPropagation(); scene.close(); then?.(); };
      // Focus a moment later, so the key that skipped here does not also leave.
      window.setTimeout(() => b.focus({ preventScroll: true }), 300);
      return b;
    },
    close: () => { if (gone) return; gone = true; stop(); removeEventListener('keydown', key, true); removeEventListener('keyup', swallow, true); document.removeEventListener('pointerlockchange', unlock); root.remove(); o.done?.(); },
  };
  // With less motion asked for, the scene opens on its last picture, once the caller has drawn into it.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) queueMicrotask(() => scene.finish());
  return scene;
}
