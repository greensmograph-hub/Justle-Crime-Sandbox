import { money } from '../core/money';
import type { RunRecord } from '../sim/endings';

/**
 * PLACEHOLDER. The shared win screen with the run's stats is being built by another part of the project. When it is in,
 * this is where it goes: give it the `RunRecord` (and `past`, the records of earlier bosses) and the two buttons.
 */
export function winScreen(run: RunRecord, past: RunRecord[], actions: { title: () => void; back?: () => void }): HTMLElement {
  const el = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', text = '') => { const e = document.createElement(t); e.className = c; if (text) e.textContent = text; return e; };
  const box = el('div'), page = el('div', 'ui-panel'); box.id = 'ending'; box.setAttribute('role', 'dialog');
  const section = (title: string, lines: string[], tone = 'goal') => { if (!lines.length) return; const s = el('section', tone); s.append(el('h2', '', title), ...lines.map(l => el('p', '', l))); page.append(s); };
  const all = (r: RunRecord) => {
    section('The money', [`${money(r.money.made)} made in ${r.days} ${r.days === 1 ? 'day' : 'days'}`, ...r.money.by.map(q => `${q.from}: ${money(q.n)}`), r.money.carried === undefined ? `${money(r.money.cash)} cash and ${money(r.money.bank)} banked at the end` : `${money(r.money.carried)} went with you. ${money(r.money.stranded ?? 0)} stayed behind`], 'cash');
    section('Places', r.places.map(p => `${p.name} (${p.how})`));
    section('Crew', r.crew.map(p => `${p.name}, ${p.role}`));
    section('Corners', [`${r.corners} held`, ...r.raised.map(c => `${c.name}: ${c.stage}${c.standing === 'with' ? '' : ', no longer with you'}`)]);
    section('The war for the city', r.war ? [r.war.text] : [], 'bad');
    section('Left with you', r.with, 'you'); section('Left behind', r.behind, 'bad');
  };
  page.append(el('h1', '', run.title), el('p', 'lead', run.text)); all(run);
  for (const r of past) section(`Before that: ${r.title}`, [r.text, `${money(r.money.made)} made by day ${r.days}`]);
  const bar = el('div', 'bar'), button = (label: string, run: () => void, main = false) => { const b = el('button', main ? 'act main' : 'act'); b.append(el('span', '', label)); b.onclick = run; bar.append(b); return b; };
  const first = button('Back to the title screen', actions.title, true); if (actions.back) button('Go back to before you left', actions.back);
  page.append(bar); box.append(page); queueMicrotask(() => first.focus({ preventScroll: true }));
  return box;
}
