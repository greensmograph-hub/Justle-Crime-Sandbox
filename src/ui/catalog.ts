/** SupplyNet, the shop site in the browser on any computer of the player's. Drawn in the desktop's own late nineties look, not the phone's. */
import './catalog.css';
import { CLUB_KEYS, DRONE_COST, FURN, FURN_KEYS, GAME_KEYS, ITEMS, type FurnKind, type Item } from '../sim/data';
import { money, type Result } from '../sim/sim';
import { drawOf, powerCap, powerShort, powerUsed } from '../sim/power';
import { HAZARDS, hazardOf } from '../sim/risks';
import type { Game } from '../game/game';
import { el } from './hubdom';
import { icon } from './icons';
import type { Panel } from './panel';

/** Where it goes and which page of the site is open. The rest is only so a page knows when to load its pictures afresh. */
export interface Shopping { lot: number; shelf: string; shown?: string; bought?: { name: string; at: number } }
const PARTS: FurnKind[] = ['computer', 'netrack', 'drives'];
const GUARDS: FurnKind[] = [...HAZARDS.flatMap(h => h.guard), 'camera', 'safe', 'fobdoor'];
const SEERS_ONLY: FurnKind[] = ['twinbed', 'nightstand', 'railsofa', 'railchair', 'chsofa', 'chchair', 'cerlamp', 'treelamp'];
const lower = (k: Item) => ITEMS[k].name.toLowerCase();
const goods = (o: Partial<Record<Item, number>>) => (Object.keys(o) as Item[]).map(k => `${o[k]} ${lower(k)}`).join(' + ');

const svg = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${body}</svg>`)}`;
/** Clip art for what has no goods of its own to show. */
const CLIP: Record<string, string> = {
  Machines: svg('<path fill="#404040" d="M2 4h12v10H2z"/><path fill="#c0c0c0" d="M3 5h10v5H3z"/><path fill="#ffd23c" d="M4 11h2v2H4zM7 11h2v2H7z"/><path fill="#808080" d="M5 1h3v3H5z"/>'),
  Computers: svg('<path fill="#000" d="M1 1h14v11H1zM5 13h6v1h2v2H3v-2h2z"/><path fill="#c0c0c0" d="M2 2h12v9H2zM4 14h8v1H4z"/><path fill="#000080" d="M3 3h10v7H3z"/><path fill="#3cff5a" d="M4 4h4v1H4zM4 6h6v1H4z"/>'),
  Protect: svg('<path fill="#000" d="M2 1h12v8h-1v2h-2v2H9v2H7v-2H5v-2H3V9H2z"/><path fill="#1c8cff" d="M3 2h10v7h-1v1h-2v2H9v1H7v-1H6v-2H4V9H3z"/><path fill="#fff" d="M10 4h2v2h-2v2H8v2H6V8H5V6h2v2h1V6h2z"/>'),
  Room: svg('<path fill="#000" d="M2 2h5v7h7v7h-2v-3H4v3H2z"/><path fill="#b86830" d="M3 3h3v7h7v2H3z"/>'),
  Gambling: svg('<path fill="#000" d="M2 2h12v12H2z"/><path fill="#fff" d="M3 3h10v10H3z"/><path fill="#c81828" d="M4 4h2v2H4zM7 7h2v2H7zM10 10h2v2h-2zM10 4h2v2h-2zM4 10h2v2H4z"/>'),
  Clubs: svg('<path fill="#000" d="M6 1h8v3h-1v8h-1v2H9v-2H8v-2h1V9h2V4H8v8H7v2H4v-2H3v-2h1V9h2z"/>'),
  'Pool & games': svg('<path fill="#000" d="M5 1h6v1h2v2h1v2h1v4h-1v2h-1v2h-2v1H5v-1H3v-2H2v-2H1V6h1V4h1V2h2z"/><path fill="#181818" d="M5 3h6v1h2v2h1v4h-1v2h-2v1H5v-1H3v-2H2V6h1V4h2z"/><path fill="#fff" d="M5 5h6v6H5z"/><path fill="#000" d="M7 6h2v4H7z"/>'),
  Gadgets: svg('<path fill="#000" d="M1 3h5v2H1zM10 3h5v2h-5zM3 5h1v3H3zM12 5h1v3h-1zM3 7h10v2H3zM5 9h6v4H5z"/><path fill="#1c8cff" d="M7 10h2v2H7z"/>'),
};
interface Product { name: string; price: number; pic: string; note: string; makes?: string; tags: { text: string; bad?: boolean; good?: boolean }[]; off?: string; buy: () => Result }

function shelves(g: Game, lot: number): Record<string, { tip: string; goods: () => Product[] }> {
  const { sim } = g, cash = sim.state.dirty;
  const of = (keys: FurnKind[], shelf: string) => () => keys.map((k): Product => {
    const f = FURN[k], kw = drawOf(k), risk = hazardOf(k), r = f.recipe, out = r && (Object.keys(r.out)[0] as Item | undefined), stops = HAZARDS.filter(h => h.guard.includes(k)).map(h => h.risk);
    return { name: f.name, price: f.cost, pic: out ? icon(out) : CLIP[shelf], note: `${f.note}.`, makes: r ? `${goods(r.needs)} → ${r.clicks ? `${r.clicks} clicks` : r.cash ? money(r.cash) : goods(r.out)}` : undefined,
      tags: [...(kw ? [{ text: powerShort(sim, lot, k) ? `${kw} kW, too much for here` : `${kw} kW`, bad: !!powerShort(sim, lot, k) }] : []), ...(risk ? [{ text: `⚠ ${risk.risk}` }] : []), ...stops.map(t => ({ text: `stops ${t}`, good: true }))],
      off: cash < f.cost ? 'Not enough cash' : undefined, buy: () => sim.order(k, lot) };
  });
  const rest = FURN_KEYS.filter(k => !FURN[k].recipe && !FURN[k].runs && !FURN[k].game && !FURN[k].club && !FURN[k].hang && !FURN[k].trophy && !PARTS.includes(k) && !GUARDS.includes(k) && !SEERS_ONLY.includes(k));
  return {
    Machines: { tip: 'What each one takes and turns out. ⚠ is what can go wrong with it: see Protect.', goods: of(FURN_KEYS.filter(k => FURN[k].recipe || FURN[k].runs), 'Machines') },
    Computers: { tip: 'Mining rigs, phone walls, render nodes and disc towers each take slots on one computer in the same room. Render nodes also need a server rack and drives.', goods: of(PARTS, 'Computers') },
    Protect: { tip: 'Each one covers the room it stands in. A disc duplicator covers one computer.', goods: of(GUARDS, 'Protect') },
    Room: { tip: 'Storage, beds and comforts.', goods: of(rest, 'Room') },
    Gambling: { tip: 'One table makes any place you own a gambling house. Put money in its bank and it opens at 6 pm.', goods: of(GAME_KEYS, 'Gambling') },
    Clubs: { tip: 'A club bar makes any place you own a club. Stock it with moonshine or weed and it opens at 8 pm. It sells for about twice what shops pay.', goods: of(CLUB_KEYS, 'Clubs') },
    'Pool & games': { tip: 'A pool table makes any place you own your pool hall, an arcade cabinet or LAN desk your gaming den. People looking for work turn up, and you size them up before signing them on. Both can share a room with gambling tables.', goods: of(FURN_KEYS.filter(k => FURN[k].hang), 'Pool & games') },
    Gadgets: { tip: 'Things you carry rather than place.', goods: () => [{ name: 'Camera drone', price: DRONE_COST, pic: CLIP.Gadgets, note: 'Scout ahead and tag guards.', tags: [], off: sim.state.drone ? 'You own one' : cash < DRONE_COST ? 'Not enough cash' : undefined, buy: () => sim.buyDrone() }] },
  };
}

/** The whole page. `panel` is missing only when a test draws it. */
export function shopPage(g: Game, at: Shopping, panel?: Panel): HTMLElement {
  const { sim } = g, places = sim.owned().filter(b => b.status === 'owned');
  if (!places.some(b => b.lot === at.lot)) at.lot = g.city.home;
  const all = shelves(g, at.lot); if (!all[at.shelf]) at.shelf = 'Machines';
  const shelf = all[at.shelf], fresh = at.shown !== at.shelf; at.shown = at.shelf;
  const link = (cls: string, label: string, on: boolean, run: () => void) => { const b = el('button', cls, label); b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.onclick = () => { g.sfx('click'); panel?.act(run); }; return b; };
  const card = (p: Product, i: number) => {
    const img = el('img'); img.src = p.pic; img.alt = ''; if (fresh) img.style.animationDelay = `${Math.min(i, 8) * 30}ms`;
    const buy = el('button', 'buy', p.off ?? 'Buy now'); buy.type = 'button'; buy.disabled = !!p.off;
    buy.onclick = () => { panel?.act(() => { const r = p.buy(); g.sfx(r.ok ? 'mail' : 'deny'); if (r.ok) at.bought = { name: p.name, at: performance.now() }; return r; }); };
    return el('div', 'product', el('div', 'pic', img), el('div', 'what', el('b', 'name', p.name), ...(p.makes ? [el('small', 'makes', p.makes)] : []), el('small', '', p.note),
      ...(p.tags.length ? [el('div', 'tags', ...p.tags.map(t => el('span', t.bad ? 'bad' : t.good ? 'good' : '', t.text)))] : [])), el('div', 'deal', el('b', 'price', money(p.price)), buy));
  };
  const used = powerUsed(sim, at.lot), cap = powerCap(sim, at.lot), meter = el('span', `power${used >= cap ? ' full' : ''}`, el('i'), el('b', '', `${used} / ${cap} kW`));
  meter.querySelector('i')!.style.width = `${Math.min(100, cap ? (used / cap) * 100 : 100)}%`;
  const page = el('div', `shop${fresh ? ' loading' : ''}`,
    el('div', 'address', el('span', 'nav', '◀ ▶ ⟳'), el('span', 'url', `http://www.supplynet.com/${at.shelf.toLowerCase().replace(/[^a-z]+/g, '-')}`), el('span', 'bar', el('i'))),
    el('div', 'masthead', el('b', '', 'SupplyNet'), el('span', '', 'Delivered by drone in about an hour!'), el('em', '', 'NEW!')),
    el('div', 'shipping', el('span', '', 'Deliver to:'), ...places.map(b => link('to', sim.lotName(b.lot), b.lot === at.lot, () => { at.lot = b.lot; })), el('span', 'powerline', 'Power there:', meter)),
    ...(sim.state.orders.length ? [el('div', 'tracking', el('span', 'drone', '🛸'), el('span', '', `On the way: ${sim.state.orders.map(o => `${FURN[o.furn].name} (${sim.lotName(o.lot)})`).join(', ')}`))] : []),
    el('div', 'site', el('nav', '', ...Object.keys(all).map(n => link('dept', n, n === at.shelf, () => { at.shelf = n; }))), el('div', 'aisle', el('p', 'intro', shelf.tip), ...shelf.goods().map(card), el('p', 'fine', 'Carry it in from outside and place it.'))));
  // The thank-you box floats over the page and goes by itself, so the next thing can be bought straight away.
  const b = at.bought, age = b ? performance.now() - b.at : Infinity;
  if (b && age < 2400) { const note = el('div', 'thanks', el('b', '', 'Order confirmed'), el('span', '', `Thank you! Your ${b.name.toLowerCase()} is on its way.`)); note.style.animationDelay = `-${Math.round(age)}ms`; note.setAttribute('role', 'status'); page.append(note); }
  return page;
}
