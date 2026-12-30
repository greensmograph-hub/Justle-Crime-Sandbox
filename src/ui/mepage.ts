/**
 * The Me section of the new phone: the player drawn in the middle, with what they wear on the left, weapons, hands and
 * pockets on the right, and the car's trunk at the side once there is a car. Money, food to go, things found on people,
 * the closet and whatever else the classic Bag and You pages list show up once there is something in them.
 */
import type { Game } from '../game/game';
import { slotOf, WEAPONS, choose, inSlot, isLongGun, trunkWeapons, weaponsOwned } from '../sim/arms';
import { contraband } from '../sim/laws';
import { flash, level, standsOut } from '../sim/flash';
import { ARRESTS, PIECE_KEYS, TAKEOUT, dish, eatTakeout, fatigue, fedOn, me, owns, piece, rank, style, takeout, wear, wearGoods, type PieceId, type Slot } from '../sim/needs';
import { CASH, ITEMS, ITEM_KEYS, type Item } from '../sim/data';
import { bundle, pocketCash, pocketRoom } from '../sim/cash';
import { dressDown, dressUp, escort, fits, sendBack } from '../sim/flash';
import { FINDS, lootCap } from '../sim/street';
import { money } from '../sim/sim';
import { SPECS, type CarKind } from '../game/carPhysics';
import { tagged } from '../sim/packaging';
import { chew, versus } from './needs';
import { lootRows } from './street';
import { SCREENS } from './features';
import { flashShown } from './flash';
import { el, press } from './hubdom';
import { icon, type Icon } from './icons';
import type { Action, Panel, Row, Slot as Square } from './panel';

const SLOT_NAME: Record<Slot, string> = { mask: 'Mask', armor: 'Armor', gloves: 'Gloves', chain: 'Chain', top: 'Top', bag: 'Bag', watch: 'Watch', shoes: 'Shoes' };
/** Down the body, from the face to the feet. */
const DOWN: Slot[] = ['mask', 'armor', 'gloves', 'chain', 'top', 'bag', 'watch', 'shoes'];
const level3 = (n: number) => (n < 35 ? 'bad' : n < 60 ? 'bank' : 'cash');
const img = (k: Icon) => { const i = el('img'); i.src = icon(k); i.alt = ''; return i; };
const chip = (k: string, v: string, tone = 'plain', note = '') => { const c = el('span', `schip ${tone}`, el('i', '', k), el('b', '', v)); if (note) c.title = note; return c; };
const bar = (label: string, n: number) => { const fill = el('i'); fill.style.width = `${Math.max(0, Math.min(100, n))}%`; return el('div', `mebar ${level3(n)}`, el('small', '', label), el('span', 'track', fill, el('b', '', `${Math.round(n)}`))); };

// ---------- the drawing ----------
/** Where each callout sits on the body, and the line to it. The lines run on past the drawing to the columns. */
const NODES: Record<string, { at: [number, number]; line: string; colour: string }> = {
  mask: { at: [108, 44], line: '108,44 52,44 12,64 -900,64', colour: 'bad' },
  armor: { at: [120, 96], line: '120,96 52,96 12,112 -900,112', colour: 'bad' },
  gloves: { at: [82, 168], line: '82,168 48,168 12,168 -900,168', colour: 'you' },
  chain: { at: [116, 74], line: '116,74 52,74 12,104 -900,104', colour: 'you' }, top: { at: [104, 114], line: '104,114 52,158 -900,158', colour: 'you' },
  bag: { at: [134, 128], line: '134,128 52,184 -900,184', colour: 'you' },
  watch: { at: [84, 160], line: '84,160 44,212 -900,212', colour: 'you' }, shoes: { at: [104, 322], line: '104,322 52,272 -900,272', colour: 'you' },
  loadout: { at: [154, 154], line: '154,154 190,46 1140,46', colour: 'bad' }, hand: { at: [158, 166], line: '158,166 194,132 1140,132', colour: 'goal' },
  pockets: { at: [136, 196], line: '136,196 190,250 1140,250', colour: 'bank' },
};
const BODY = 'M108 62 L132 62 L148 76 L166 164 L148 168 L139 108 L138 188 L146 332 L126 332 L120 222 L114 332 L94 332 L102 188 L101 108 L92 168 L74 164 L92 76 Z';
const svg = (markup: string, box: string, cls: string) => { const d = el('div', cls); d.innerHTML = `<svg viewBox="${box}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${markup}</svg>`; return d; };
/** What is worn, drawn on the body. Each top and pair of shoes gets its own colour. */
const tint = (id: PieceId) => `hsl(${(PIECE_KEYS.indexOf(id) * 67) % 360} 45% 52% / .65)`;
function clothes(worn: Partial<Record<Slot, PieceId>>) {
  const { mask, armor, gloves, top, bag, chain, watch, shoes } = worn;
  return `<g class="garb">${mask ? `<g data-garb="mask"><circle cx="120" cy="40" r="21" fill="#1c2028" opacity="0.9"/><rect x="108" y="34" width="9" height="5" rx="2" fill="#d8c0a8"/><rect x="123" y="34" width="9" height="5" rx="2" fill="#d8c0a8"/></g>` : ''}${top ? `<path data-garb="top" fill="${tint(top)}" d="M108 62 L132 62 L148 76 L160 134 L144 138 L139 108 L138 188 L102 188 L101 108 L96 138 L80 134 L92 76 Z"/>` : ''}${armor ? `<g data-garb="armor"><path fill="#1e2630" opacity="0.92" d="M106 66 L112 66 L114 82 L126 82 L128 66 L134 66 L138 86 L136 144 L104 144 L102 86 Z"/><rect x="107" y="92" width="26" height="36" rx="3" fill="#2c3848" stroke="#60728a" stroke-width="1.5"/></g>` : ''}${gloves ? `<g data-garb="gloves" fill="#262a32"><rect x="73" y="156" width="18" height="14" rx="4"/><rect x="149" y="156" width="18" height="14" rx="4"/></g>` : ''}${
    bag ? `<g data-garb="bag" fill="${tint(bag)}"><rect x="103" y="72" width="6" height="58" rx="2"/><rect x="131" y="72" width="6" height="58" rx="2"/><rect x="102" y="106" width="36" height="36" rx="5" opacity="0.45"/></g>` : ''}${
    chain ? '<polyline data-garb="chain" fill="none" stroke="#f0b830" stroke-width="3" points="110,63 120,88 130,63"/>' : ''}${
    watch ? '<rect data-garb="watch" fill="#c8d4e0" x="75" y="152" width="17" height="8"/>' : ''}${
    shoes ? `<g data-garb="shoes" fill="${tint(shoes)}"><rect x="89" y="330" width="27" height="10"/><rect x="124" y="330" width="27" height="10"/></g>` : ''}</g>`;
}
function figure(nodes: string[], worn: Partial<Record<Slot, PieceId>>) {
  const lines = nodes.map(k => { const n = NODES[k]; return `<g class="cnode ${n.colour}" data-node="${k}"><polyline points="${n.line}"/><circle cx="${n.at[0]}" cy="${n.at[1]}" r="4.5"/></g>`; }).join('');
  return svg(`<g class="skin"><circle cx="120" cy="40" r="20"/><path d="${BODY}"/></g>${clothes(worn)}${lines}`, '0 0 240 360', 'mefigure');
}
const CAR = '<g class="wheel"><rect x="48" y="20" width="32" height="8"/><rect x="176" y="20" width="32" height="8"/><rect x="48" y="96" width="32" height="8"/><rect x="176" y="96" width="32" height="8"/></g><g class="skin"><rect x="24" y="26" width="212" height="72" rx="14"/><path d="M84 34 L164 34 L182 46 L182 78 L164 90 L84 90 L74 76 L74 48 Z"/></g><rect class="boot" x="29" y="32" width="40" height="60" rx="5"/>';

/** Ends each line at the thing it points to, wherever the layout has put it. */
function aimLines(body: HTMLElement) {
  const art = body.querySelector('svg'), m = art?.getScreenCTM(); if (!art || !m) return;
  const back = m.inverse(), at = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(back);
  for (const g of body.querySelectorAll<SVGGElement>('.cnode')) {
    const k = g.dataset.node!, left = DOWN.includes(k as Slot), target = body.querySelector(left ? `[data-slot="${k}"]` : k === 'loadout' ? '.meload' : k === 'hand' ? '.mehand' : '.mepockets');
    const line = g.querySelector('polyline')!; if (!target) continue;
    const r = target.getBoundingClientRect(), [x, y] = NODES[k].at, end = at(left ? r.right : r.left, r.top + Math.min(r.height / 2, 22)), elbow = left ? Math.max(end.x + 10, 44) : Math.min(end.x - 10, 192);
    line.setAttribute('points', `${x},${y} ${elbow},${end.y} ${end.x},${end.y}`);
  }
}

// ---------- the page ----------
export function meView(g: Game, panel: Panel): HTMLElement {
  const { sim } = g, s = sim.state, self = me(sim), r = rank(sim), f = fedOn(sim), bad = (k: Item | null) => !!k && contraband(sim, k);
  const arrest = ARRESTS[self.arrest], loud = flashShown(g) && level(sim).from > 0, out = loud && standsOut(sim, g.corner().district) > 0;
  const top = el('div', 'metop',
    el('div', 'merow', el('div', 'meid', (() => { const b = el('b', '', r.name); if (r.gain !== 1) b.title = r.gain > 1 ? 'People warm to you faster' : 'People warm to you slower'; return b; })(), chip('If arrested', arrest.name, self.arrest === 'easy' ? 'cash' : self.arrest === 'hard' ? 'bad' : 'bank', arrest.note)),
      el('div', 'mebars', bar('Health', s.health), bar(`Energy · ${['Rested', 'Tired', 'Worn out'][fatigue(sim)]}`, self.energy))),
    el('div', 'schips', chip('Style', `${style(sim)}`, 'cash'), chip('Clothes', `${Math.round(self.clean * 100)}% clean`, self.clean < 0.5 ? 'bad' : 'cash'),
      ...(self.cut > s.day ? [chip('Haircut', `${self.cut - s.day}d`, 'cash')] : []), ...(f ? [chip('Meal', `${dish(f.id).boost} ${Math.ceil(f.left)}h`, 'cash', dish(f.id).does)] : []),
      ...(self.car >= 1 ? [chip('Car nearby', `+${Math.round(self.car)}`, 'cash')] : []),
      ...(loud ? [chip('Flash', `${out ? 'Stands out' : level(sim).name} · ${flash(sim)}`, out ? 'bad' : 'cash', `${level(sim).does}. ${fits(sim, g.corner().district)} passes here.`)] : [])));

  const wrap = el('div', 'me'), lit = (node: string, on: boolean) => wrap.querySelector(`[data-node="${node}"]`)?.classList.toggle('hi', on);
  const points = <T extends HTMLElement>(e: T, node: string) => { e.onpointerenter = () => lit(node, true); e.onpointerleave = () => lit(node, false); return e; };
  // What is worn. Jewelry comes off in one press, and an empty place offers the best piece to hand.
  const spare = (slot: Slot): PieceId | undefined => PIECE_KEYS.filter(id => piece(id).slot === slot && owns(sim, id) && self.worn[slot] !== id).sort((a, b) => piece(b).style - piece(a).style)[0];
  const worn = DOWN.filter(slot => self.worn[slot] || spare(slot) || (s.x.unlocks.all && slot !== 'mask' && slot !== 'armor' && slot !== 'gloves')).map(slot => {
    const id = self.worn[slot], removable = slot === 'chain' || slot === 'watch' || slot === 'mask' || slot === 'bag' || slot === 'armor' || slot === 'gloves', other = id ? undefined : spare(slot);
    const kids = [img(slot), el('span', '', el('b', '', id ? piece(id).name : other ? `Put on ${piece(other).name.toLowerCase()}` : `No ${SLOT_NAME[slot].toLowerCase()}`), el('small', '', id ? `${SLOT_NAME[slot]} · ${piece(id).perk ?? `+${piece(id).style}`}${removable ? ' · take off' : ''}` : SLOT_NAME[slot]))];
    const use = id ? (removable ? id : undefined) : other;
    const box = use ? press(panel, `wslot${id ? '' : ' off'}`, () => wear(sim, use), ...kids) : el('div', `wslot${id ? '' : ' off'}`, ...kids);
    box.dataset.slot = slot; return points(box, slot);
  });

  // Clothes off your back: the closet, and goods you could keep for yourself. Jewelry you carry is worn from the pockets.
  const outfit = (id: PieceId, name: string, note: string, run: () => void) => press(panel, 'wslot', run, img(piece(id).item ?? piece(id).slot), el('span', '', el('b', '', name), el('small', '', note)));
  const outfits = [
    ...self.closet.map(id => outfit(id, piece(id).name, `Wear · ${versus(g, id)}`, () => wear(sim, id))),
    ...PIECE_KEYS.filter(id => { const k = piece(id).from; return !!k && !owns(sim, id) && sim.carrying(k) > 0; }).map(id => outfit(id, `Keep a ${piece(id).name.toLowerCase()}`, `Uses one you carry · ${versus(g, id)}`, () => wearGoods(sim, id))),
  ];
  const small = (label: string, run: () => unknown, off = false) => { const b = press(panel, 'mini', run as () => void, el('span', '', label)); b.disabled = off; return b; };
  const guard = loud || flashShown(g) ? escort(sim) : undefined;
  const dress = flashShown(g) ? [...(level(sim).from > 0 ? [small('Dress down', () => dressDown(sim))] : []), ...(sim.state.x.flash.saved ? [small('Change back', () => dressUp(sim))] : []), ...(guard ? [small(`Send ${guard.first} back`, () => sendBack(sim))] : [])] : [];

  const slot = (on: boolean, key: string, name: string, note: string, pick: () => void, pic: Icon) => { const b = press(panel, 'gslot', pick, el('small', 'key', key), img(pic), el('b', '', name), el('small', '', note)); b.setAttribute('aria-pressed', String(on)); return b; };
  const weapons = [slot(g.weapon === 0, '[1]', 'Fists', 'Always', () => { g.weapon = 0; }, 'fist'), ...[...weaponsOwned(sim, 'melee'), ...weaponsOwned(sim, 'gun')].map(k => { const n = slotOf(k); return slot(g.weapon === n && inSlot(sim, n) === k, `[${n + 1}]`, WEAPONS[k].name, n === 2 ? `${s.weapons.ammo} rds` : WEAPONS[k].note, () => { choose(sim, k); g.weapon = n; }, k); })];

  const h = s.hand, hand = h ? points(el('div', 'mebox goal mehand', el('span', '', el('small', '', 'In your hands'), el('b', '', h.item ? tagged(h.item, sim.heldName(h)) : sim.heldName(h))), ...(h.item && !h.covered && (s.bag.tarp ?? 0) > 0 ? [press(panel, 'drop', () => sim.coverCarried(), 'Cover')] : []), press(panel, 'drop', () => { g.toss(0.5); }, 'Drop [G]')), 'hand') : null;

  const cap = sim.pocketCap(), fcap = lootCap(sim), used = sim.pocketUsed(), strip = el('i'); strip.style.width = `${Math.min(100, (used / cap) * 100)}%`;
  const pockets = ITEM_KEYS.filter(k => s.bag[k] > 0).map(k => {
    const wearable = PIECE_KEYS.find(id => piece(id).item === k), eat = k === 'snacks', cover = k === 'tarp';
    const does = eat ? () => chew(g, sim.eat()) : cover ? () => sim.coverCarried() : wearable ? () => wear(sim, wearable) : undefined;
    const dumpBtn = el('span', 'pdump', '×');
    dumpBtn.title = 'Dump 1 (Shift-click to dump all)';
    dumpBtn.onclick = e => {
      e.stopPropagation();
      panel.act(() => sim.dumpPocket(k, e.shiftKey ? s.bag[k] : 1));
    };
    const kids = [...(bad(k) ? [el('em', '', 'HOT')] : []), img(k), el('b', '', `×${s.bag[k]}`), el('small', '', `${tagged(k, ITEMS[k].name)}${eat ? ' · eat' : cover ? ' · cover crate' : wearable ? ' · wear' : ''}`), dumpBtn];
    const cls = `pslot${bad(k) ? ' hot' : ''}${eat ? ' eat' : ''}`, tile = does ? press(panel, cls, does, ...kids) : el('div', cls, ...kids);
    tile.oncontextmenu = e => {
      e.preventDefault();
      panel.act(() => sim.dumpPocket(k, e.shiftKey ? s.bag[k] : 1));
    };
    if (wearable) tile.title = `${versus(g, wearable)} · Right-click or × to dump`;
    else tile.title = 'Right-click or × to dump 1 (Shift for all)';
    return tile;
  });
  const empty = (n: number) => Array.from({ length: n }, () => el('div', 'pslot empty'));

  // Loose cash can be packed in a duffel to carry, and a duffel of it can be pocketed.
  const crate = h?.item === 'cash' ? h : null;
  const cash = s.dirty >= 1 || crate ? el('div', 'mebox cash memoney', el('h3', '', 'Cash', el('em', '', money(s.dirty))),
    el('div', 'merow', ...[CASH.bagMin, 2000, CASH.bag].map(n => small(`Pack ${money(n)}`, () => bundle(sim, n), s.dirty < 1 || (!!h && !crate))),
      ...(crate ? [small(`Pocket ${money(crate.n)}`, () => pocketCash(sim), pocketRoom(sim) < 1)] : []))) : null;
  const meals = takeout(sim).map((t, i) => { const d = dish(t.dish), b = press(panel, 'pslot eat food', () => { chew(g, eatTakeout(sim, i)); }, el('b', '', t.name), el('small', '', `${d.boost} · eat`)); b.title = `${d.does}, ${d.hours}h`; return b; });
  const found = lootRows(g).flatMap(row => ('slots' in row ? row.slots as Square[] : [])).map(q => {
    const kind = q.icon as keyof typeof FINDS, kids = [img(q.icon as Icon), ...(q.n ? [el('b', '', `×${q.n}`)] : []), el('small', '', `${FINDS[kind].name}${FINDS[kind].heal ? ' · have one' : kind === 'keys' && q.run ? ' · mark' : ''}`)];
    const b = q.run ? press(panel, `pslot${FINDS[kind].heal ? ' eat' : ''}`, q.run as () => void, ...kids) : el('div', 'pslot', ...kids); b.title = q.label; return b;
  });
  // Bikes, hand trucks, cleaning gear and anything else a feature lists as carried or owned.
  const gear = SCREENS.flatMap(x => x.page?.Bag?.(g, panel) ?? []).flatMap((row: Row): HTMLElement[] => {
    if ('p' in row) return [el('div', 'gearrow', el('span', '', el('small', '', String(row.p))))];
    if (!('label' in row)) return [];
    const act = row as Action, kids = [...(act.icon ? [img(act.icon as Icon)] : []), el('span', '', el('b', '', act.label), ...(act.note ? [el('small', '', act.note)] : []))];
    if (!act.run || act.off) return [el('div', 'gearrow', ...kids)];
    return [press(panel, 'gearrow', act.run as () => void, ...kids)];
  });

  const stowedArms = trunkWeapons(sim), trunkUsed = s.trunk.length + stowedArms.length;
  const car = self.ride || trunkUsed ? el('div', 'mecar mebox bank',
    el('h3', '', self.ride ? SPECS[self.ride.kind as CarKind].name : 'Vehicle', el('em', '', `Trunk ${trunkUsed} / 8`)),
    svg(CAR, '0 0 260 126', 'mecarpic'),
    el('div', 'pgrid two',
      ...s.trunk.map(c => el('div', `pslot${bad(c.item) ? ' hot' : ''}`, ...(bad(c.item) ? [el('em', '', 'HOT')] : []), img(c.item ?? 'boxed'), el('b', '', c.furn ? '' : `×${c.n}`), el('small', '', c.item ? tagged(c.item, sim.heldName(c)) : sim.heldName(c)))),
      ...stowedArms.map(k => el('div', `pslot${isLongGun(k) ? ' hot' : ''}`, ...(isLongGun(k) ? [el('em', '', 'LONG')] : []), img(k), el('small', '', WEAPONS[k].name))),
      ...empty(Math.max(0, 8 - trunkUsed)))) : null;

  // The extras get a column of their own, beside the loadout and pockets, once there is any.
  const extras = [...(cash ? [cash] : []),
    ...(meals.length ? [el('div', 'mebox you', el('h3', '', 'Food to go', el('em', '', `${meals.length} / ${TAKEOUT}`)), el('div', 'pgrid', ...meals))] : []),
    ...(found.length ? [el('div', 'mebox bad', el('h3', '', 'Found', el('em', '', `${s.x.street.loot.length} / ${fcap}`)), el('div', 'pgrid', ...found))] : []),
    ...(gear.length ? [el('div', 'mebox plain', el('h3', '', 'Gear'), ...gear)] : [])];
  const body = el('div', `mebody${extras.length ? ' wide' : ''}`,
    el('div', 'meleft',
      el('div', 'mebox you mewear', el('h3', '', 'Wearing'), ...worn, ...(dress.length ? [el('div', 'merow', ...dress)] : [])),
      ...(outfits.length ? [el('div', 'mebox you mecloset', el('h3', '', 'Closet'), ...outfits)] : [])),
    figure([...DOWN.filter(k => self.worn[k] || spare(k) || s.x.unlocks.all), 'loadout', ...(h ? ['hand'] : []), 'pockets'], self.worn),
    el('div', 'mekit',
      el('div', 'mecol',
        points(el('div', 'mebox bad meload', el('h3', '', 'Loadout'), el('div', 'ggrid', ...weapons)), 'loadout'), ...(hand ? [hand] : []),
        points(el('div', 'mebox bank grow mepockets', el('h3', '', 'Pockets', el('em', '', `${used} / ${cap}`)), el('span', `capstrip${used >= cap ? ' full' : ''}`, strip), el('div', 'pgrid', ...pockets, ...empty(Math.max(0, 8 - pockets.length))), ...(pockets.length ? [el('small', 'phint', 'Click × or right-click to dump 1 · Shift dumps whole stack')] : [])), 'pockets')),
      ...(extras.length ? [el('div', 'mecol', ...extras)] : [])));
  wrap.append(top, el('div', `mestage${car ? ' withcar' : ''}`, body, ...(car ? [car] : [])));
  requestAnimationFrame(() => aimLines(body));
  return wrap;
}
