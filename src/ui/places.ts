/**
 * The charts at the top of the Empire page. Every bar has its number written beside it, so nothing rests on colour alone:
 * blue is how full something is, orange nearly or completely full, red over or unprotected.
 */
import type { Game } from '../game/game';
import { money } from '../core/money';
import { addressOf } from '../world/address';
import { lotOf } from '../world/city';
import { dailyFlows, placeStats, waiting, type PlaceStats } from '../sim/places';
import { DIRT, dirtWord } from '../sim/dirt';
import type { Biz } from '../sim/sim';
import { crowded } from '../sim/posts';
import { FURN, ITEMS, type Item } from '../sim/data';
import { perDay, soFar } from '../sim/tally';

type Child = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Child[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }
const share = (n: number, of: number) => `${of > 0 ? Math.max(0, Math.min(100, (n / of) * 100)) : 0}%`;
function bar(parts: { n: number; cls: string; label: string }[], of: number) {
  const track = el('span', 'track');
  for (const p of parts) if (p.n > 0) { const i = el('i', p.cls); i.style.width = share(p.n, of); i.title = p.label; track.append(i); }
  return track;
}
const meterRow = (name: string, track: HTMLElement, value: string, cls = '') => el('div', `meter ${cls}`, el('span', 'name', name), track, el('span', 'value', value));
/** A bar of how much of a limit is used. */
function meter(name: string, n: number, of: number, value: string, over = n > of) {
  const state = over ? 'over' : of > 0 && n >= of * 0.9 ? 'full' : '';
  return meterRow(name, bar([{ n, cls: 'fill', label: `${name}: ${value}` }], of), value, state);
}
const cashTotal = (c: PlaceStats['cash']) => c.safe + c.rack + c.floor;
const cashParts = (c: PlaceStats['cash']) => [{ n: c.safe, cls: 'safe', label: `In safes: ${money(c.safe)}` }, { n: c.rack, cls: 'rack', label: `On racks: ${money(c.rack)}` }, { n: c.floor, cls: 'floor', label: `On the floor: ${money(c.floor)}` }];
const cashWords = (c: PlaceStats['cash']) => [c.safe ? `${money(c.safe)} safe` : '', c.rack ? `${money(c.rack)} rack` : '', c.floor ? `${money(c.floor)} floor` : ''].filter(Boolean).join(' · ');
function legend() {
  return el('div', 'keys', el('span', '', el('i', 'safe'), 'In a safe'), el('span', '', el('i', 'rack'), 'On a rack'), el('span', '', el('i', 'floor'), 'On the floor'));
}

function tile(name: string, value: string, note: string, cls = '') { return el('div', `tile ${cls}`, el('span', '', name), el('b', '', value), el('small', '', note)); }

function flows(g: Game) {
  const f = dailyFlows(g.sim), sum = (l: { n: number }[]) => l.reduce((n, x) => n + x.n, 0), inn = sum(f.in), out = sum(f.out), top = Math.max(1, ...f.in.map(x => x.n), ...f.out.map(x => x.n)), net = inn - out;
  const rows = (list: typeof f.in, sign: string, cls: string) => list.filter(x => x.n > 0).map(x => meterRow(x.label, bar([{ n: x.n, cls, label: `${x.label}: ${sign}${money(x.n)}, ${x.note}` }], top), `${sign}${money(x.n)}`));
  const box = el('div', 'flows', el('h4', '', `An ordinary day: ${net < 0 ? '−' : '+'}${money(Math.abs(net))}`));
  if (!inn && !out) box.append(el('small', '', 'Nothing comes in or goes out yet.'));
  else box.append(...rows(f.in, '+', 'in'), ...rows(f.out, '−', 'out'), ...(f.washing ? [el('small', '', `Washing ${money(f.washing)}, ${money(f.washPace)} today`)] : []));
  box.title = soFar(g.sim) ? 'Sales are what today has brought so far.' : 'Sales are the average of your last few days.';
  return box;
}

/** What a place makes and sells in a day, an item to a pair of bars, so goods piling up show at a glance. */
function output(g: Game, b: Biz) {
  const { sim } = g, d = perDay(sim, b.lot), items = [...new Set([...Object.keys(d.made), ...Object.keys(d.sold)])] as Item[];
  const stopped = sim.furnIn(b.lot).filter(f => FURN[f.kind].recipe && f.done >= 3);
  if (!items.length && !d.money && !d.cash && !d.clicks && !stopped.length) return [];
  const top = Math.max(1, ...items.flatMap(k => [d.made[k] ?? 0, d.sold[k] ?? 0]));
  const box = el('div', 'output', el('h5', '', soFar(sim) ? 'Today so far' : 'A day'));
  for (const k of items) {
    const made = d.made[k] ?? 0, sold = d.sold[k] ?? 0, held = Math.floor(b.store[k]);
    box.append(el('div', 'item', el('span', 'name', ITEMS[k].name), el('span', 'pair',
      bar([{ n: made, cls: 'fill', label: `Made: ${made}` }], top), bar([{ n: sold, cls: 'in', label: `Sold: ${sold}` }], top)),
    el('span', 'value', [made ? `${made} made` : '', sold ? `${sold} sold` : ''].filter(Boolean).join(' · '), el('small', '', held ? `${held} on the racks` : ''))));
  }
  const takes = [d.money ? `${money(d.money)} sales` : '', d.cash ? `${money(d.cash)} cash printed` : '', d.clicks ? `${d.clicks} clicks` : ''].filter(Boolean);
  if (takes.length) box.append(el('small', '', takes.join(' · ')));
  if (stopped.length) {
    const names = [...new Set(stopped.map(f => FURN[f.kind].name))].join(', ');
    box.append(el('small', 'warn', `✗ ${stopped.length} ${stopped.length === 1 ? 'machine' : 'machines'} stopped, waiting to be emptied: ${names}`));
  }
  return [box];
}

function card(g: Game, b: Biz, s: PlaceStats, footer: string[], mark: () => void) {
  const { sim } = g, front = b.status === 'front', name = el('button', 'name', sim.lotName(b.lot)); name.type = 'button'; name.title = 'Mark it on your map'; name.onclick = mark;
  const box = el('article', 'place', el('header', '', name, el('span', '', `${front ? 'Front · ' : ''}${addressOf(sim.city, lotOf(b.lot)).text}`)));
  if (!front) {
    const p = s.power;
    box.append(meter('Power', p.used, p.cap, `${p.used} / ${p.cap} kW`));
    if (p.draws.length) box.lastElementChild!.setAttribute('title', p.draws.map(d => `${d.name} ${d.kw} kW`).join('\n'));
    box.append(s.racks.room ? meter('Racks', s.racks.held, s.racks.room, `${s.racks.held} / ${s.racks.room}`) : meter('Racks', 0, 0, 'none', false));
  }
  box.append(...output(g, b));
  if (cashTotal(s.cash)) box.append(meterRow('Cash', bar(cashParts(s.cash), cashTotal(s.cash)), money(cashTotal(s.cash))));
  if (cashTotal(s.cash)) box.lastElementChild!.setAttribute('title', cashWords(s.cash));
  if (!front || s.crew.on) box.append(meter('Crew', s.crew.on, s.crew.room, `${s.crew.on} / ${s.crew.room}${s.crew.on > s.crew.room ? ' too many' : ''}`));
  if (!front && s.dirt > 0) box.append(meter('Dirt', s.dirt, 100, `${s.dirt}% · ${dirtWord(s.dirt).toLowerCase()}`, s.dirt >= DIRT.filthy));
  if (s.threats.length) {
    const open = s.threats.filter(t => !t.covered), safe = s.threats.length - open.length;
    // One block for each kind of trouble, solid where it is covered.
    const blocks = el('span', 'blocks'); for (const t of [...s.threats].sort((x, y) => +y.covered - +x.covered)) { const i = el('i', t.covered ? 'on' : 'off'); i.title = t.covered ? `${t.risk}: covered` : `${t.risk}: ${t.fix}`; blocks.append(i); }
    box.append(meterRow('Risks', blocks, `${safe} / ${s.threats.length} covered`, open.length ? 'over' : ''), el('div', 'chips', ...open.map(t => { const c = el('em', 'bad', `✗ ${t.risk}`); c.title = t.fix; return c; })));
  }
  if (footer.length) box.append(el('small', 'foot', footer.join(' · ')));
  return box;
}

/** Everything about your places at once: totals, what a day brings, then one card a place. */
export function placesChart(g: Game, footer: (b: Biz) => string[], mark: (lot: number) => void): HTMLElement {
  const { sim } = g, places = sim.owned(), stats = places.map(b => ({ b, s: placeStats(sim, b) })), own = stats.filter(x => x.b.status !== 'front');
  const sum = (f: (s: PlaceStats) => number, list = stats) => list.reduce((n, x) => n + f(x.s), 0);
  const used = sum(s => s.power.used, own), cap = sum(s => s.power.cap, own), held = sum(s => s.racks.held, own), room = sum(s => s.racks.room, own);
  const locked = sum(s => s.cash.safe), loose = sum(s => s.cash.rack + s.cash.floor), bare = sum(s => s.threats.filter(t => !t.covered).length), many = crowded(sim).length;
  const root = el('div', 'places',
    el('div', 'tiles',
      tile('Power used', `${used} kW`, `of ${cap} kW`),
      tile('Rack space', room ? `${held} / ${room}` : 'none', room ? `${Math.max(0, room - held)} free` : 'order a rack'),
      tile('Cash in your places', money(locked + loose), loose ? `${money(loose)} not in a safe` : 'none left out', loose ? 'over' : ''),
      tile('Crew posted', String(sum(s => s.crew.on)), many ? `${many} ${many === 1 ? 'place' : 'places'} crowded` : `${sim.crew().length} on the payroll`, many ? 'over' : ''),
      tile('Open risks', String(bare), bare ? 'see red below' : 'all covered', bare ? 'over' : '')),
    flows(g));
  if (stats.some(x => cashTotal(x.s.cash))) root.append(legend());
  root.append(el('div', 'cards', ...stats.map(({ b, s }) => card(g, b, s, footer(b), () => mark(b.lot)))));
  return root;
}
/** Envelopes and takings in words, for under a card. */
export const envelopeNote = (g: Game, lot: number) => { const n = waiting(g.sim, lot); return n ? `${money(n)} in envelopes to pick up` : ''; };
