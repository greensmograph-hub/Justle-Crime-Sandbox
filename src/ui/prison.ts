import type { Game } from '../game/game';
import { PRISON, charges, keeperNote, keeperOf, pickKeeper, sentence, span, type Report } from '../sim/prison';
import { stageOf } from '../sim/feds';
import { standIns } from '../sim/standin';
import { windowOpen } from '../sim/war';
import type { Screen } from './features';
import type { Panel, Row } from './panel';

/** What the player sees of federal prison. The rules are in src/sim/prison.ts. */
const mattered = (g: Game) => stageOf(g.sim) >= 3 || windowOpen(g.sim);

/** On the Feds page once a warrant is near: what an arrest would cost, and who looks after things. */
export function timeRows(g: Game): Row[] {
  const { sim } = g, served = sim.state.x.prison.served, past: Row[] = served ? [{ p: `You have done ${span(served)} inside.` }] : [];
  if (!mattered(g)) return past;
  const years = sentence(sim), keeper = keeperOf(sim);
  const rows: Row[] = [{ h: 'If they take you', tone: 'bad', n: years ? `${span(years)}` : 'No prison' },
    { p: years ? `${charges(sim).map(c => c.label).join(', ')}. The years pass, the court takes part of your bank and the town moves on without you.` : 'Nothing on you is heavy enough for prison. An arrest costs you a day and part of your bank.' }];
  if (years) {
    if (!keeper) rows.push({ p: 'Nobody on your crew could look after things. Expect to lose a lot.' });
    else rows.push(...standIns(sim).slice(0, 4).map(({ p }) => ({ label: `${sim.name(p)} looks after things`, note: keeperNote(sim, p), on: keeper === p, run: () => pickKeeper(sim, p) })));
  }
  return [...rows, ...past];
}

const el = (tag: string, text: string, style: Partial<CSSStyleDeclaration> = {}) => { const e = document.createElement(tag); e.textContent = text; Object.assign(e.style, style); return e; };
const COLORS = { good: '#8fd18a', bad: '#ff8d7a', info: '' };
/** Comes in from below after a wait. Without animation support it is simply there. */
const rise = (e: HTMLElement, after: number) => { e.animate?.([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: after, easing: 'ease-out', fill: 'backwards' }); return e; };

/** The years, counted off one at a time, then what was waiting on the outside. */
export function releaseCard(r: Report, tick: () => void): HTMLElement {
  const box = el('div', ''), count = el('div', '', { fontSize: '44px', fontWeight: '700', textAlign: 'center', margin: '4px 0 12px' }), step = Math.min(420, 2600 / r.years);
  const show = (n: number) => { count.textContent = `${span(n)} inside`; count.animate?.([{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 180 }); };
  show(1); for (let n = 2; n <= r.years; n++) window.setTimeout(() => { show(n); tick(); }, step * (n - 1));
  const wait = step * r.years + 200;
  box.append(count, el('p', `${r.plea ? 'You took a plea. ' : ''}${r.charges.map(c => c.label).join(', ')}.`, { opacity: '0.75', textAlign: 'center', margin: '0 0 14px' }),
    ...r.lines.map((l, i) => rise(el('p', l.text, { color: COLORS[l.tone], margin: '6px 0' }), wait + i * 500)));
  return box;
}
export function openRelease(g: Game, panel: Panel) {
  const r = g.sim.state.x.prison.last; if (!r) return;
  const card = releaseCard(r, () => g.sfx('tick'));
  panel.root(() => ({ title: 'Released', sub: `Day ${g.sim.state.day}`, tone: 'you', single: true, close: 'Walk out', rows: [{ el: card }, { p: `The case is closed. They keep a thin file on you, at ${PRISON.file}.` }] }));
}

export const prisonScreen: Screen = {
  hud: g => (mattered(g) && g.sim.state.x.feds.indicted && sentence(g.sim) ? [{ text: `An arrest now means ${span(sentence(g.sim))} in prison`, tone: 'bad' }] : []),
};
