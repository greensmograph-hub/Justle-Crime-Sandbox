import './prison.css';
import type { Sfx } from '../audio';
import { span, type Report } from '../sim/prison';
import { cutscene } from './cutscene';
import { H, LIVES, PLACES, W, court, gate, intake, life, lockup, ride } from './prisonArt';

/**
 * Doing the time, as one of the endings' closing scenes (see cutscene.ts), told in pictures (prisonArt.ts): the court, the
 * bus to the walls, intake, the cell door, a picture for every year with the news from outside, the gate, and then what
 * became of everything.
 */
export const SCENE = {
  /** Seconds for each picture before the years. */ court: 4.6, ride: 5.4, intake: 4.6, cell: 3.8,
  /** For each year: what all of them aim to take, and the least and most for one. And the fewest seconds of years. */ all: 30, year: [2.8, 3.6], least: 7,
  gate: 4.4, /** Between each thing that is told at the end. */ line: 0.6,
};
export const lapseSeconds = (years: number) => Math.max(SCENE.least, years * Math.min(SCENE.year[1], Math.max(SCENE.year[0], SCENE.all / years)));
/** How much of the sentence has been served `t` seconds into the years. */
export function served(t: number, years: number): { years: number; months: number; done: boolean } {
  const k = Math.min(1, Math.max(0, t / lapseSeconds(years))), months = Math.floor(k * years * 12 + 1e-6);
  return { years: Math.floor(months / 12), months: months % 12, done: k >= 1 };
}

const el = (tag: string, cls = '', text = '', into?: HTMLElement) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; into?.append(e); return e; };

/** Puts the scene up. `close` is called once the player walks out. */
export function sentenceScene(r: Report, sound: (n: Sfx, volume?: number) => void, close: () => void): void {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `${span(r.years)} in federal prison, in pictures`);
  const g = canvas.getContext('2d')!;
  const scene = cutscene({ id: 'sentence', sound, sure: true, done: () => { sound('door'); close(); }, end: () => release() });
  const root = scene.root;
  root.prepend(canvas);
  const place = el('div', 'place', '', root), news = el('div', 'news', '', root), lapse = el('div', 'lapse', '', root), clock = el('div', 'clock', '', lapse), bar = el('i', '', '', el('div', 'bar', '', lapse));
  const age = (years: number) => Math.min(1, years / 10), say = (text: string, tone = 'info') => { news.textContent = text; news.dataset.tone = tone; news.classList.remove('in'); void news.offsetWidth; news.classList.toggle('in', !!text); };

  function release() {
    root.classList.add('open'); lapse.remove(); news.remove(); place.remove();
    gate(g, 9, age(r.years), !!r.keeper);
    scene.splash('RELEASED', `${span(r.years)} inside`);
    const out = el('div', 'out', '', root);
    r.lines.forEach((l, i) => { const p = el('p', l.tone, l.text, out); p.style.animationDelay = `${0.6 + i * SCENE.line}s`; });
    scene.button('Walk out').style.animationDelay = `${0.6 + r.lines.length * SCENE.line}s`;
    scene.sound('latch'); scene.sound('done');
  }

  const lapsing = lapseSeconds(r.years), count = Math.max(2, r.years), each = lapsing / count;
  /** The pictures in order: how long each is up, what it is called, what happens as it starts, and how it is drawn. */
  const shots: { length: number; name: string; start?: () => void; draw: (t: number) => void }[] = [
    { length: SCENE.court, name: 'Federal court', draw: t => court(g, t, r.plea), start: () => { scene.at(1.3, () => scene.sound('shut')); scene.at(2.1, () => { scene.sound('crash', 0.6); scene.splash(span(r.years).toUpperCase(), `${r.plea ? 'Plea taken' : 'Sentenced'} · ${r.charges.map(c => c.label).join(' · ')}`); }); } },
    { length: SCENE.ride, name: 'The transfer', draw: t => ride(g, t, SCENE.ride), start: () => { scene.splash(''); scene.sound('crank'); scene.at(SCENE.ride - 1.6, () => scene.sound('latch')); } },
    { length: SCENE.intake, name: 'Intake', draw: t => intake(g, t, r.years), start: () => { scene.at(1.5, () => scene.sound('snap')); scene.at(3.2, () => scene.sound('snap')); } },
    { length: SCENE.cell, name: 'Cell block D', draw: t => lockup(g, t), start: () => { scene.sound('rattle'); scene.at(1.15, () => { scene.sound('ram'); scene.sound('latch'); root.classList.add('slammed'); }); } },
    ...Array.from({ length: count }, (_, i) => ({
      length: each, name: `Year ${Math.min(r.years, Math.floor((i / count) * r.years) + 1)} · ${PLACES[LIVES[i % LIVES.length]]}`,
      draw: (t: number) => life(g, LIVES[i % LIVES.length], t, t / each, age((i / count) * r.years)),
      start: () => { root.classList.add('passing'); scene.sound('tick'); const l = r.lines[i]; say(l?.text ?? '', l?.tone); },
    })),
    { length: SCENE.gate, name: 'Release day', draw: t => gate(g, t, age(r.years), !!r.keeper), start: () => { root.classList.remove('passing'); say(''); scene.sound('rattle'); } },
  ];
  const before = SCENE.court + SCENE.ride + SCENE.intake + SCENE.cell;
  let on = -1;
  scene.each(t => {
    let i = 0, from = 0; while (i < shots.length && t >= from + shots[i].length) from += shots[i++].length;
    if (i >= shots.length) { scene.finish(); return true; }
    const q = shots[i], into = t - from;
    if (i !== on) { on = i; place.textContent = q.name; q.start?.(); }
    q.draw(into);
    // A blink of black between one picture and the next.
    const dark = Math.max(0, 1 - into / 0.3, 1 - (q.length - into) / 0.3); if (dark > 0) { g.fillStyle = `rgba(0,0,0,${Math.min(1, dark)})`; g.fillRect(0, 0, W, H); }
    const s = served(t - before, r.years);
    clock.textContent = `${s.years} ${s.years === 1 ? 'YEAR' : 'YEARS'}  ${s.months} ${s.months === 1 ? 'MONTH' : 'MONTHS'}`;
    bar.style.width = `${Math.min(1, Math.max(0, (t - before) / lapsing)) * 100}%`;
  });
}
