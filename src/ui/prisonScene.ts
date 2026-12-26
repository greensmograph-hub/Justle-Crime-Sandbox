import './prison.css';
import type { Sfx } from '../audio';
import { span, type Report } from '../sim/prison';
import { cutscene } from './cutscene';

/**
 * Doing the time, as one of the endings' closing scenes (see cutscene.ts): the cell door slams, the sentence hits in red,
 * the years run past on a time-lapse, then the door rolls back on what became of everything.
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
  const scene = cutscene({ id: 'sentence', sound, done: () => { sound('door'); close(); }, end: () => release() });
  const root = scene.root, under = el('div', 'under'); root.prepend(under);
  const wall = el('div', 'wall', '', under);
  el('i', '', '', el('div', 'window', '', wall));
  const tally = el('div', 'tally', '', wall);
  const bars = el('div', 'door', '', under); for (let i = 0; i < 14; i++) el('b', '', '', bars);
  el('em', '', '', bars); el('em', 'low', '', bars);
  const lapse = el('div', 'lapse', '', under), clock = el('div', 'clock', '', lapse), bar = el('i', '', '', el('div', 'bar', '', lapse));
  const flashes = el('div', 'flashes', '', under);

  /** Marks on the wall, one for each year, in fives. */
  const mark = (n: number) => { while (tally.childElementCount < n) el('s', (tally.childElementCount + 1) % 5 ? '' : 'five', '', tally); };
  /** A line of news thrown up in red while the years go by. */
  const flash = (text: string, i: number) => { const f = el('div', 'flash', text, flashes); f.style.setProperty('--tilt', `${[-4, 3, -2, 5][i % 4]}deg`); f.style.top = `${[44, 44, 60, 60][i % 4]}%`; f.style[i % 2 ? 'right' : 'left'] = '4%'; scene.sound('shut', 0.7); };

  function release() {
    root.classList.add('open'); flashes.replaceChildren(); lapse.remove(); mark(r.years);
    scene.splash('RELEASED', `${span(r.years)} inside`);
    const out = el('div', 'out', '', root);
    r.lines.forEach((l, i) => { const p = el('p', l.tone, l.text, out); p.style.animationDelay = `${0.5 + i * 0.3}s`; });
    scene.button('Walk out').style.animationDelay = `${0.5 + r.lines.length * 0.3}s`;
    scene.sound('latch'); scene.sound('done');
  }

  scene.sound('rattle');
  scene.at(0.75, () => { scene.sound('ram'); scene.sound('latch'); root.classList.add('slammed'); });
  scene.at(1.25, () => { scene.splash(span(r.years).toUpperCase(), `${r.plea ? 'Plea taken' : 'Sentenced'} · ${r.charges.map(c => c.label).join(' · ')}`); scene.sound('crash', 0.6); });
  scene.at(SCENE.slam, () => {
    root.classList.add('passing');
    const length = lapseSeconds(r.years), news = r.lines.slice(0, 4); let shown = -1, thrown = 0;
    scene.each(t => {
      const s = served(t, r.years);
      clock.textContent = `${s.years} ${s.years === 1 ? 'YEAR' : 'YEARS'}  ${s.months} ${s.months === 1 ? 'MONTH' : 'MONTHS'}`;
      bar.style.width = `${Math.min(1, t / length) * 100}%`;
      if (s.years !== shown) { shown = s.years; mark(shown); if (shown) scene.sound('tick'); }
      if (thrown < news.length && t > (length * (thrown + 0.5)) / (news.length + 0.5)) { flash(news[thrown].text, thrown); thrown++; }
      if (s.done) scene.at(0.8, () => scene.finish());
      return s.done;
    });
  });
}
