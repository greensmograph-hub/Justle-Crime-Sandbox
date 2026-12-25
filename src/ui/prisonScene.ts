import './prison.css';
import type { Sfx } from '../audio';
import { span, type Report } from '../sim/prison';

/**
 * Doing the time, as a scene over the whole screen: the cell door slams, the sentence hits in red, the years run past on a
 * time-lapse, then the door rolls back on what became of everything. Any key or a click jumps to the end of it.
 */
export const SCENE = {
  /** Seconds for the door to shut and the sentence to land, for each year to pass, and the most and least all the years take. */ slam: 2.6, year: 0.9, most: 7, least: 2.4,
};
export const lapseSeconds = (years: number) => Math.min(SCENE.most, Math.max(SCENE.least, years * SCENE.year));
/** How much of the sentence has been served `t` seconds into the time-lapse. It starts and ends gently. */
export function served(t: number, years: number): { years: number; months: number; done: boolean } {
  const k = Math.min(1, Math.max(0, t / lapseSeconds(years))), months = Math.round((k * k * (3 - 2 * k)) * years * 12);
  return { years: Math.floor(months / 12), months: months % 12, done: k >= 1 };
}

const el = (tag: string, cls = '', text = '', into?: HTMLElement) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; into?.append(e); return e; };

/** Puts the scene up. `close` is called once the player walks out. */
export function sentenceScene(r: Report, sound: (n: Sfx, volume?: number) => void, close: () => void): void {
  const root = el('div', '', '', document.body); root.id = 'sentence'; root.setAttribute('role', 'dialog');
  const stage = el('div', 'stage', '', root), wall = el('div', 'wall', '', stage);
  el('i', '', '', el('div', 'window', '', wall));
  const tally = el('div', 'tally', '', wall);
  const bars = el('div', 'door', '', root); for (let i = 0; i < 14; i++) el('b', '', '', bars);
  el('em', '', '', bars); el('em', 'low', '', bars);

  const head = el('div', 'head', '', root);
  const splash = el('div', 'splash', '', head); el('strong', '', r.plea ? 'PLEA TAKEN' : 'SENTENCED', splash);
  const big = el('h1', '', span(r.years).toUpperCase(), head);
  const sub = el('p', 'charges', r.charges.map(c => c.label).join(' · '), head);
  const lapse = el('div', 'lapse', '', root), clock = el('div', 'clock', '', lapse), bar = el('i', '', '', el('div', 'bar', '', lapse));
  const flashes = el('div', 'flashes', '', root);
  const out = el('div', 'out', '', root);
  const hint = el('p', 'hint', 'Press any key to skip', root);

  const timers: number[] = []; let raf = 0, ended = false, over = false;
  const at = (s: number, run: () => void) => timers.push(window.setTimeout(run, s * 1000));
  /** Marks on the wall, one for each year, in fives. */
  const mark = (n: number) => { while (tally.childElementCount < n) el('s', (tally.childElementCount + 1) % 5 ? '' : 'five', '', tally); };
  /** A line of news thrown up in red while the years go by. */
  const flash = (text: string, i: number) => { const f = el('div', 'flash', text, flashes); f.style.setProperty('--tilt', `${[-4, 3, -2, 5][i % 4]}deg`); f.style.top = `${[8, 44, 42, 10][i % 4]}%`; f.style[i % 2 ? 'right' : 'left'] = '3%'; sound('shut', 0.7); };

  function release() {
    if (ended) return; ended = true;
    for (const t of timers) clearTimeout(t); cancelAnimationFrame(raf);
    root.classList.add('open'); flashes.replaceChildren(); hint.remove(); mark(r.years);
    head.replaceChildren(el('h1', 'free', 'RELEASED'), el('p', 'charges', `${span(r.years)} inside`)); lapse.remove();
    r.lines.forEach((l, i) => { const p = el('p', l.tone, l.text, out); p.style.animationDelay = `${0.5 + i * 0.3}s`; });
    const walk = el('button', '', 'Walk out', out) as HTMLButtonElement;
    walk.style.animationDelay = `${0.5 + r.lines.length * 0.3}s`;
    walk.onclick = () => { if (over) return; over = true; removeEventListener('keydown', key, true); removeEventListener('keyup', swallow, true); root.remove(); sound('door'); close(); };
    sound('latch'); sound('done');
    // Focus a moment later, so the key that skipped here does not also walk out.
    window.setTimeout(() => walk.focus(), 300);
  }
  // The game hears nothing while this is up.
  function swallow(e: KeyboardEvent) { e.stopPropagation(); }
  function key(e: KeyboardEvent) {
    e.stopPropagation(); if (e.repeat) { e.preventDefault(); return; }
    if (!ended) { e.preventDefault(); release(); } else if (e.code === 'Escape') (out.querySelector('button') as HTMLButtonElement).click();
  }
  addEventListener('keydown', key, true); addEventListener('keyup', swallow, true);
  root.onclick = () => release();

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { release(); return; }
  sound('rattle');
  at(0.75, () => { sound('ram'); sound('latch'); root.classList.add('slammed'); });
  at(1.25, () => { root.classList.add('sentenced'); sound('crash', 0.6); });
  at(SCENE.slam, () => {
    root.classList.add('passing'); big.remove(); sub.remove();
    const start = performance.now(), length = lapseSeconds(r.years), news = r.lines.slice(0, 4); let shown = -1, thrown = 0;
    const step = (now: number) => {
      const t = (now - start) / 1000, s = served(t, r.years);
      clock.textContent = `${s.years} ${s.years === 1 ? 'YEAR' : 'YEARS'}  ${s.months} ${s.months === 1 ? 'MONTH' : 'MONTHS'}`;
      bar.style.width = `${Math.min(1, t / length) * 100}%`;
      if (s.years !== shown) { shown = s.years; mark(shown); if (shown) sound('tick'); }
      if (thrown < news.length && t > (length * (thrown + 0.5)) / (news.length + 0.5)) { flash(news[thrown].text, thrown); thrown++; }
      if (!s.done) raf = requestAnimationFrame(step); else at(0.8, release);
    };
    raf = requestAnimationFrame(step);
  });
}
