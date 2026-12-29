/** SupplyNet, the shop site in the browser on any computer of the player's. Drawn in the desktop's own late nineties look, not the phone's. */
import './catalog.css';
import { CASH, CLUB_KEYS, FURN, FURN_KEYS, GAME_KEYS, ITEMS, type FurnKind, type Item } from '../sim/data';
import { money, type Result } from '../sim/sim';
import { drawOf, powerCap, powerShort, powerUsed } from '../sim/power';
import { HAZARDS, hazardOf } from '../sim/risks';
import { isTieredTech, onlineOutOfStock, SUPPLY_BRANDS, techLabel, tierCapacity, tierOutput, tierPrice, type TechTier } from '../sim/tiers';
import type { Game } from '../game/game';
import { el } from './hubdom';
import { icon } from './icons';
import { MACRO_FURN } from './macrocenter';
import type { Panel } from './panel';

/** Where it goes and which page of the site is open. The rest is only so a page knows when to load its pictures afresh. */
export interface Shopping { lot: number; shelf: string; shown?: string; brand?: TechTier; tiers?: Partial<Record<FurnKind, TechTier>>; bought?: { name: string; at: number } }
const GUARDS: FurnKind[] = ([...HAZARDS.flatMap(h => h.guard), 'safe'] as FurnKind[]).filter(k => !MACRO_FURN.includes(k));
const SEERS_ONLY: FurnKind[] = ['twinbed', 'nightstand', 'railsofa', 'railchair', 'chsofa', 'chchair', 'denimsofa', 'recliner', 'ovaltable', 'vidconsole', 'stereorack', 'bftable', 'vinylchair', 'uplighter', 'phonestand', 'diamondrug', 'cerlamp', 'treelamp'];
const lower = (k: Item) => ITEMS[k].name.toLowerCase();
const goods = (o: Partial<Record<Item, number>>) => (Object.keys(o) as Item[]).map(k => `${o[k]} ${lower(k)}`).join(' + ');

const svg = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${body}</svg>`)}`;

/** Pixel-art manufacturer logos for SupplyNet's 3 tiers. */
const SUPPLY_LOGO: Record<TechTier, string> = {
  // ThriftCraft: corrugated cardboard box & orange surplus stamp
  1: svg('<path fill="#5e3210" d="M2 3h12v10H2z"/><path fill="#d8a058" d="M3 4h10v8H3z"/><path fill="#c96a1c" d="M3 4h10v2H3z"/><path fill="#f5e6c8" d="M6 7h4v3H6z"/><path fill="#8a4a18" d="M7 8h2v1H7z"/>'),
  // IronLine: steel-blue industrial rivet & gear crest
  2: svg('<path fill="#182a3e" d="M2 2h12v12H2z"/><path fill="#456c96" d="M3 3h10v10H3z"/><path fill="#d4dce6" d="M6 4h4v2h2v4h-2v2H6v-2H4V6h2z"/><path fill="#2a4666" d="M7 6h2v4H7zM6 7h4v2H6z"/>'),
  // Sovereign Pro: obsidian & gold crown/anvil emblem
  3: svg('<path fill="#0e1118" d="M1 1h14v14H1z"/><path fill="#202634" d="M2 2h12v12H2z"/><path fill="#e2b84a" d="M3 10h10v2H3zM3 5h2v5H3zM7 4h2v6H7zM11 5h2v5h-2zM5 7h6v3H5z"/><path fill="#38e8ff" d="M7 6h2v2H7z"/>'),
};

/** Clip art for what has no goods of its own to show. */
const CLIP: Record<string, string> = {
  Machines: svg('<path fill="#404040" d="M2 4h12v10H2z"/><path fill="#c0c0c0" d="M3 5h10v5H3z"/><path fill="#ffd23c" d="M4 11h2v2H4zM7 11h2v2H7z"/><path fill="#808080" d="M5 1h3v3H5z"/>'),
  Protect: svg('<path fill="#000" d="M2 1h12v8h-1v2h-2v2H9v2H7v-2H5v-2H3V9H2z"/><path fill="#1c8cff" d="M3 2h10v7h-1v1h-2v2H9v1H7v-1H6v-2H4V9H3z"/><path fill="#fff" d="M10 4h2v2h-2v2H8v2H6V8H5V6h2v2h1V6h2z"/>'),
  Room: svg('<path fill="#000" d="M2 2h5v7h7v7h-2v-3H4v3H2z"/><path fill="#b86830" d="M3 3h3v7h7v2H3z"/>'),
  Gambling: svg('<path fill="#000" d="M2 2h12v12H2z"/><path fill="#fff" d="M3 3h10v10H3z"/><path fill="#c81828" d="M4 4h2v2H4zM7 7h2v2H7zM10 10h2v2h-2zM10 4h2v2h-2zM4 10h2v2H4z"/>'),
  Clubs: svg('<path fill="#000" d="M6 1h8v3h-1v8h-1v2H9v-2H8v-2h1V9h2V4H8v8H7v2H4v-2H3v-2h1V9h2z"/>'),
  'Pool & games': svg('<path fill="#000" d="M5 1h6v1h2v2h1v2h1v4h-1v2h-1v2h-2v1H5v-1H3v-2H2v-2H1V6h1V4h1V2h2z"/><path fill="#181818" d="M5 3h6v1h2v2h1v4h-1v2h-2v1H5v-1H3v-2H2V6h1V4h2z"/><path fill="#fff" d="M5 5h6v6H5z"/><path fill="#000" d="M7 6h2v4H7z"/>'),
};

interface Product {
  kind: FurnKind;
  name: string;
  price: number;
  pic: string;
  note: string;
  makes?: string;
  tiered: boolean;
  tier: TechTier;
  tags: { text: string; bad?: boolean; good?: boolean }[];
  off?: string;
  buy: () => Result;
}

function supplyTierNote(k: FurnKind, t: TechTier): string {
  const f = FURN[k], out = tierOutput(k, t), cap = tierCapacity(k, t);
  if (k === 'safe') return `Locks away ${money(Math.round(CASH.safe * cap))} and ${Math.round(CASH.safeGoods * cap)} goods.`;
  if (f.stores && !f.club) return `Holds ${Math.round(f.stores * cap)} units for you and your crew.`;
  if (f.club) return `${f.note}. Room for ${Math.round(f.club.holds * cap)} guests · ${Math.round(out * 100)}% crowd draw.`;
  if (f.game || k === 'housebar') return `${f.note}. ${Math.round(out * 100)}% table stakes & draw.`;
  if (f.hang) return `${f.note}. ${Math.round(out * 100)}% table fees.`;
  if (f.recipe) return `${f.note}. Runs at ${Math.round(out * 100)}% speed${t === 3 ? ' · -35% flaw/fire risk' : t === 1 ? ' · +25% flaw/fire risk' : ''}.`;
  return `${f.note}. ${Math.round(cap * 100)}% room coverage${t === 3 ? ' · extra protection' : ''}.`;
}

function shelves(g: Game, at: Shopping): Record<string, { tip: string; goods: () => Product[] }> {
  const { sim } = g, bank = sim.state.bank, lot = at.lot;
  at.tiers ??= {};
  const of = (keys: FurnKind[], shelf: string) => () => keys.map((k): Product => {
    const f = FURN[k], tiered = isTieredTech(k), tier: TechTier = tiered ? (at.tiers![k] ?? at.brand ?? 2) : 2;
    const kw = drawOf(k, tier), risk = hazardOf(k), r = f.recipe, out = r && (Object.keys(r.out)[0] as Item | undefined);
    const stops = HAZARDS.filter(h => h.guard.includes(k)).map(h => h.risk);
    const price = tierPrice(k, tier);
    const stock = onlineOutOfStock(sim.state.seed, sim.state.day, k, tiered ? tier : undefined);
    return {
      kind: k,
      name: tiered ? `${SUPPLY_BRANDS[tier].name} ${f.name}` : f.name,
      price,
      pic: out ? icon(out) : CLIP[shelf],
      note: tiered ? supplyTierNote(k, tier) : `${f.note}.`,
      makes: r ? `${goods(r.needs)} → ${r.clicks ? `${r.clicks} clicks` : r.cash ? money(r.cash) : goods(r.out)}` : undefined,
      tiered,
      tier,
      tags: [
        ...(stock.out ? [{ text: `Out of stock · back day ${stock.backDay}`, bad: true }] : []),
        ...(kw ? [{ text: powerShort(sim, lot, k, tier) ? `${kw} kW, too much for here` : `${kw} kW`, bad: !!powerShort(sim, lot, k, tier) }] : []),
        ...(tiered && tier === 3 && kw ? [{ text: '-15% kW', good: true }] : []),
        ...(risk ? [{ text: `⚠ ${risk.risk}` }] : []),
        ...stops.map(t => ({ text: `stops ${t}`, good: true })),
      ],
      off: stock.out ? `Out of stock (Day ${stock.backDay})` : bank < price ? 'Not enough in bank' : undefined,
      buy: () => sim.order(k, lot, tiered ? tier : undefined),
    };
  });
  const rest = FURN_KEYS.filter(k => !FURN[k].recipe && !FURN[k].runs && !FURN[k].game && !FURN[k].club && !FURN[k].hang && !FURN[k].trophy && !MACRO_FURN.includes(k) && !GUARDS.includes(k) && !SEERS_ONLY.includes(k));
  return {
    Machines: { tip: 'Craft & production gear. Pick ThriftCraft (budget), IronLine (commercial), or Sovereign Pro (industrial). For computers & tech, visit Circuit Shack.', goods: of(FURN_KEYS.filter(k => (FURN[k].recipe || FURN[k].runs) && !MACRO_FURN.includes(k)), 'Machines') },
    Protect: { tip: 'Shop & production safeguards. Higher tiers cover more machines and cut risk further. For cameras, fob locks & scanners, visit Circuit Shack.', goods: of(GUARDS, 'Protect') },
    Room: { tip: 'Storage, workbenches and basics. Higher-tier racks hold up to 90 units. For full apartment furnishings, visit Seers & Buck.', goods: of(rest, 'Room') },
    Gambling: { tip: 'One table makes any place you own a gambling house. Sovereign Pro tables pull bigger stakes. Opens at 6 pm.', goods: of(GAME_KEYS, 'Gambling') },
    Clubs: { tip: 'A club bar makes any place you own a club. Higher-tier bars & booths seat more guests and boost draw. Opens at 8 pm.', goods: of(CLUB_KEYS, 'Clubs') },
    'Pool hall': { tip: 'A pool table makes any place you own your pool hall. Muscle looking for work turns up to size up. For LAN desks and arcades, visit Circuit Shack.', goods: of(FURN_KEYS.filter(k => FURN[k].hang && !MACRO_FURN.includes(k)), 'Pool & games') },
  };
}

/** The whole page. `panel` is missing only when a test draws it. */
export function shopPage(g: Game, at: Shopping, panel?: Panel): HTMLElement {
  const { sim } = g, places = sim.owned().filter(b => b.status === 'owned');
  if (!places.some(b => b.lot === at.lot)) at.lot = g.city.home;
  at.tiers ??= {};
  const all = shelves(g, at); if (!all[at.shelf]) at.shelf = 'Machines';
  const shelf = all[at.shelf], fresh = at.shown !== at.shelf; at.shown = at.shelf;
  const link = (cls: string, label: string, on: boolean, run: () => void) => { const b = el('button', cls, label); b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.onclick = () => { g.sfx('click'); panel?.act(run); }; return b; };
  const card = (p: Product, i: number) => {
    const img = el('img'); img.src = p.pic; img.alt = ''; if (fresh) img.style.animationDelay = `${Math.min(i, 8) * 30}ms`;
    const buy = el('button', 'buy', p.off ?? 'Buy now'); buy.type = 'button'; buy.disabled = !!p.off;
    buy.onclick = () => { panel?.act(() => { const r = p.buy(); g.sfx(r.ok ? 'mail' : 'deny'); if (r.ok) at.bought = { name: p.name, at: performance.now() }; return r; }); };
    const tierRow = p.tiered ? el('div', 'sn-tiers', ...([1, 2, 3] as TechTier[]).map(t => {
      const b = SUPPLY_BRANDS[t], logo = el('img'); logo.src = SUPPLY_LOGO[t]; logo.alt = b.name;
      const btn = el('button', `t${t}`, logo, el('span', '', `${b.name} · ${money(tierPrice(p.kind, t))}`));
      btn.type = 'button'; btn.setAttribute('aria-pressed', String(p.tier === t));
      btn.onclick = () => { g.sfx('click'); panel?.act(() => { at.tiers![p.kind] = t; }); };
      return btn;
    })) : null;
    return el('div', `product${p.tiered && p.tier === 3 ? ' t3' : ''}`,
      el('div', 'pic', img),
      el('div', 'what',
        el('b', 'name', p.name),
        ...(tierRow ? [tierRow] : []),
        ...(p.makes ? [el('small', 'makes', p.makes)] : []),
        el('small', '', p.note),
        ...(p.tags.length ? [el('div', 'tags', ...p.tags.map(t => el('span', t.bad ? 'bad' : t.good ? 'good' : '', t.text)))] : [])),
      el('div', 'deal', el('b', 'price', money(p.price)), buy));
  };
  const used = powerUsed(sim, at.lot), cap = powerCap(sim, at.lot), meter = el('span', `power${used >= cap ? ' full' : ''}`, el('i'), el('b', '', `${used} / ${cap} kW`));
  meter.querySelector('i')!.style.width = `${Math.min(100, cap ? (used / cap) * 100 : 100)}%`;
  const brandsStrip = el('div', 'sn-brands', ...([1, 2, 3] as TechTier[]).map(t => {
    const b = SUPPLY_BRANDS[t], logo = el('img'); logo.src = SUPPLY_LOGO[t]; logo.alt = b.name;
    const active = (at.brand ?? 2) === t;
    const btn = el('button', `sn-brand t${t}`, logo, el('div', '', el('b', '', b.name), el('small', '', `${b.label} · ${Math.round(b.cost * 100)}% price`)));
    btn.type = 'button'; btn.setAttribute('aria-pressed', String(active));
    btn.onclick = () => { g.sfx('click'); panel?.act(() => { at.brand = t; at.tiers = {}; }); };
    return btn;
  }));
  const page = el('div', `shop${fresh ? ' loading' : ''}`,
    el('div', 'address', el('span', 'nav', '◀ ▶ ⟳'), el('span', 'url', `http://www.supplynet.com/${at.shelf.toLowerCase().replace(/[^a-z]+/g, '-')}`), el('span', 'bar', el('i'))),
    el('div', 'masthead', el('b', '', 'SupplyNet'), el('span', '', 'Delivered by drone in about an hour!'), el('em', '', 'NEW!')),
    brandsStrip,
    el('div', 'shipping', el('span', '', 'Deliver to:'), ...places.map(b => link('to', sim.lotName(b.lot), b.lot === at.lot, () => { at.lot = b.lot; })), el('span', 'powerline', 'Power there:', meter)),
    ...(sim.state.orders.length ? [el('div', 'tracking', el('span', 'drone', '🛸'), el('span', '', `On the way: ${sim.state.orders.map(o => `${techLabel(o.furn, o.tier)} (${sim.lotName(o.lot)})`).join(', ')}`))] : []),
    el('div', 'site', el('nav', '', ...Object.keys(all).map(n => link('dept', n, n === at.shelf, () => { at.shelf = n; }))), el('div', 'aisle', el('p', 'intro', shelf.tip), ...shelf.goods().map(card), el('p', 'fine', 'Carry it in from outside and place it.'))));
  // The thank-you box floats over the page and goes by itself, so the next thing can be bought straight away.
  const b = at.bought, age = b ? performance.now() - b.at : Infinity;
  if (b && age < 2400) { const note = el('div', 'thanks', el('b', '', 'Order confirmed'), el('span', '', `Thank you! Your ${b.name.toLowerCase()} is on its way.`)); note.style.animationDelay = `-${Math.round(age)}ms`; note.setAttribute('role', 'status'); page.append(note); }
  return page;
}
