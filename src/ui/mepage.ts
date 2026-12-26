/**
 * The Me section of the new phone: the player drawn in the middle, with what they wear on the left, weapons, hands and
 * pockets on the right, and the car's trunk at the side once there is a car. The longer lists of the classic Bag and You
 * pages are one button away.
 */
import { callCar } from '../game/needs';
import type { Game } from '../game/game';
import { slotOf, WEAPONS, choose, inSlot, weaponsOwned } from '../sim/arms';
import { contraband } from '../sim/laws';
import { flash, level, standsOut } from '../sim/flash';
import { ARRESTS, PIECE_KEYS, VALET, dish, fatigue, fedOn, me, owns, piece, rank, style, wear, type PieceId, type Slot } from '../sim/needs';
import { ITEMS, ITEM_KEYS, POCKET, type Item } from '../sim/data';
import { money } from '../sim/sim';
import { SPECS, type CarKind } from '../game/carPhysics';
import { tagged } from '../sim/packaging';
import { chew } from './needs';
import { flashShown } from './flash';
import { el, press } from './hubdom';
import { icon, type Icon } from './icons';
import type { Panel, Row } from './panel';

export interface MeHooks { rows(n: string): Row[] }
const SLOT_NAME: Record<Slot, string> = { chain: 'Chain', top: 'Top', watch: 'Watch', shoes: 'Shoes' };
/** Down the body, from the neck to the feet. */
const DOWN: Slot[] = ['chain', 'top', 'watch', 'shoes'];
const level3 = (n: number) => (n < 35 ? 'bad' : n < 60 ? 'bank' : 'cash');
const img = (k: Icon) => { const i = el('img'); i.src = icon(k); i.alt = ''; return i; };
const chip = (k: string, v: string, tone = 'plain', note = '') => { const c = el('span', `schip ${tone}`, el('i', '', k), el('b', '', v)); if (note) c.title = note; return c; };
const bar = (label: string, n: number) => { const fill = el('i'); fill.style.width = `${Math.max(0, Math.min(100, n))}%`; return el('div', `mebar ${level3(n)}`, el('small', '', label), el('span', 'track', fill, el('b', '', `${Math.round(n)}`))); };

// ---------- the drawing ----------
/** Where each callout sits on the body, and the line to it. The lines run on past the drawing to the columns. */
const NODES: Record<string, { at: [number, number]; line: string; colour: string }> = {
  chain: { at: [116, 74], line: '116,74 52,74 12,104 -900,104', colour: 'you' }, top: { at: [104, 114], line: '104,114 52,158 -900,158', colour: 'you' },
  watch: { at: [84, 160], line: '84,160 44,212 -900,212', colour: 'you' }, shoes: { at: [104, 322], line: '104,322 52,272 -900,272', colour: 'you' },
  loadout: { at: [154, 154], line: '154,154 190,46 1140,46', colour: 'bad' }, hand: { at: [158, 166], line: '158,166 194,132 1140,132', colour: 'goal' },
  pockets: { at: [136, 196], line: '136,196 190,250 1140,250', colour: 'bank' },
};
const BODY = 'M108 62 L132 62 L148 76 L166 164 L148 168 L139 108 L138 188 L146 332 L126 332 L120 222 L114 332 L94 332 L102 188 L101 108 L92 168 L74 164 L92 76 Z';
const svg = (markup: string, box: string, cls: string) => { const d = el('div', cls); d.innerHTML = `<svg viewBox="${box}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${markup}</svg>`; return d; };
function figure(nodes: string[]) {
  const lines = nodes.map(k => { const n = NODES[k]; return `<g class="cnode ${n.colour}" data-node="${k}"><polyline points="${n.line}"/><circle cx="${n.at[0]}" cy="${n.at[1]}" r="4.5"/></g>`; }).join('');
  return svg(`<g class="skin"><circle cx="120" cy="40" r="20"/><path d="${BODY}"/></g>${lines}`, '0 0 240 360', 'mefigure');
}
const CAR = '<g class="wheel"><rect x="48" y="20" width="32" height="8"/><rect x="176" y="20" width="32" height="8"/><rect x="48" y="96" width="32" height="8"/><rect x="176" y="96" width="32" height="8"/></g><g class="skin"><rect x="24" y="26" width="212" height="72" rx="14"/><path d="M84 34 L164 34 L182 46 L182 78 L164 90 L84 90 L74 76 L74 48 Z"/></g><rect class="boot" x="29" y="32" width="40" height="60" rx="5"/>';

// ---------- the page ----------
export function meView(g: Game, panel: Panel, hooks: MeHooks): HTMLElement {
  const { sim } = g, s = sim.state, self = me(sim), r = rank(sim), f = fedOn(sim), bad = (k: Item | null) => !!k && contraband(sim, k);
  const arrest = ARRESTS[self.arrest], loud = flashShown(g) && level(sim).from > 0, out = loud && standsOut(sim, g.corner().district) > 0;
  const top = el('div', 'metop',
    el('div', 'merow', el('div', 'meid', el('b', '', r.name), chip('If arrested', arrest.name, self.arrest === 'easy' ? 'cash' : self.arrest === 'hard' ? 'bad' : 'bank', arrest.note)),
      el('div', 'mebars', bar('Health', s.health), bar(`Energy · ${['Rested', 'Tired', 'Worn out'][fatigue(sim)]}`, self.energy))),
    el('div', 'schips', chip('Style', `${style(sim)}`, 'cash'), chip('Clothes', `${Math.round(self.clean * 100)}% clean`, self.clean < 0.5 ? 'bad' : 'cash'),
      ...(self.cut > s.day ? [chip('Haircut', `${self.cut - s.day}d`, 'cash')] : []), ...(f ? [chip('Meal', `${dish(f.id).boost} ${Math.ceil(f.left)}h`, 'cash', dish(f.id).does)] : []),
      ...(loud ? [chip('Flash', out ? 'Stands out' : level(sim).name, out ? 'bad' : 'cash', `Flash ${flash(sim)}`)] : [])));

  const wrap = el('div', 'me'), lit = (node: string, on: boolean) => wrap.querySelector(`[data-node="${node}"]`)?.classList.toggle('hi', on);
  const points = <T extends HTMLElement>(e: T, node: string) => { e.onpointerenter = () => lit(node, true); e.onpointerleave = () => lit(node, false); return e; };
  const full = (what: string, page: string) => press(panel, 'act', () => { panel.open(() => ({ title: what, tone: 'you', rows: hooks.rows(page) })); }, el('span', '', el('b', '', `${what} →`)));

  // What is worn. Jewelry comes off in one press, and an empty place offers the best piece to hand.
  const spare = (slot: Slot): PieceId | undefined => PIECE_KEYS.filter(id => piece(id).slot === slot && owns(sim, id) && self.worn[slot] !== id).sort((a, b) => piece(b).style - piece(a).style)[0];
  const worn = DOWN.filter(slot => self.worn[slot] || spare(slot) || s.x.unlocks.all).map(slot => {
    const id = self.worn[slot], removable = slot === 'chain' || slot === 'watch', other = id ? undefined : spare(slot);
    const kids = [img(slot), el('span', '', el('b', '', id ? piece(id).name : other ? `Put on ${piece(other).name.toLowerCase()}` : `No ${SLOT_NAME[slot].toLowerCase()}`), el('small', '', id ? `${SLOT_NAME[slot]} · +${piece(id).style}${removable ? ' · take off' : ''}` : SLOT_NAME[slot]))];
    const use = id ? (removable ? id : undefined) : other;
    return points(use ? press(panel, `wslot${id ? '' : ' off'}`, () => wear(sim, use), ...kids) : el('div', `wslot${id ? '' : ' off'}`, ...kids), slot);
  });

  const slot = (on: boolean, key: string, name: string, note: string, pick: () => void, pic: Icon) => { const b = press(panel, 'gslot', pick, el('small', 'key', key), img(pic), el('b', '', name), el('small', '', note)); b.setAttribute('aria-pressed', String(on)); return b; };
  const weapons = [slot(g.weapon === 0, '[1]', 'Fists', 'Always', () => { g.weapon = 0; }, 'fist'), ...[...weaponsOwned(sim, 'melee'), ...weaponsOwned(sim, 'gun')].map(k => { const n = slotOf(k); return slot(g.weapon === n && inSlot(sim, n) === k, `[${n + 1}]`, WEAPONS[k].name, n === 2 ? `${s.weapons.ammo} rds` : WEAPONS[k].note, () => { choose(sim, k); g.weapon = n; }, k); })];

  const h = s.hand, hand = h ? points(el('div', 'mebox goal mehand', el('span', '', el('small', '', 'In your hands'), el('b', '', h.item ? tagged(h.item, sim.heldName(h)) : sim.heldName(h))), press(panel, 'drop', () => { g.toss(0.5); }, 'Drop [G]')), 'hand') : null;

  const used = sim.pocketUsed(), strip = el('i'); strip.style.width = `${Math.min(100, (used / POCKET) * 100)}%`;
  const pockets = ITEM_KEYS.filter(k => s.bag[k] > 0).map(k => {
    const wearable = PIECE_KEYS.find(id => piece(id).item === k), eat = k === 'snacks', does = eat ? () => chew(g, sim.eat()) : wearable ? () => wear(sim, wearable) : undefined;
    const kids = [...(bad(k) ? [el('em', '', 'HOT')] : []), img(k), el('b', '', `×${s.bag[k]}`), el('small', '', `${tagged(k, ITEMS[k].name)}${eat ? ' · eat' : wearable ? ' · wear' : ''}`)];
    const cls = `pslot${bad(k) ? ' hot' : ''}${eat ? ' eat' : ''}`; return does ? press(panel, cls, does, ...kids) : el('div', cls, ...kids);
  });
  const empty = (n: number) => Array.from({ length: n }, () => el('div', 'pslot empty'));

  const car = self.ride || s.trunk.length ? el('div', 'mecar mebox bank',
    el('h3', '', self.ride ? SPECS[self.ride.kind as CarKind].name : 'Vehicle', el('em', '', `Trunk ${s.trunk.length} / 8`)),
    svg(CAR, '0 0 260 126', 'mecarpic'),
    el('div', 'pgrid two', ...s.trunk.map(c => el('div', `pslot${bad(c.item) ? ' hot' : ''}`, ...(bad(c.item) ? [el('em', '', 'HOT')] : []), img(c.item ?? 'boxed'), el('b', '', c.furn ? '' : `×${c.n}`), el('small', '', c.item ? tagged(c.item, sim.heldName(c)) : sim.heldName(c)))), ...empty(Math.max(0, 8 - s.trunk.length))),
    ...(self.ride ? [(() => { const b = press(panel, 'act main', () => callCar(g), el('span', '', el('b', '', `Call your car · ${money(VALET)}`), el('small', '', 'Brought outside, repaired'))); b.disabled = s.dirty < VALET; return b; })()] : [])) : null;

  wrap.append(top, el('div', `mestage${car ? ' withcar' : ''}`,
    el('div', 'mebody',
      el('div', 'mebox you mewear', el('h3', '', 'Wearing'), ...worn, full('Closet & looks', 'You')),
      figure([...DOWN.filter(k => self.worn[k] || spare(k) || s.x.unlocks.all), 'loadout', ...(h ? ['hand'] : []), 'pockets']),
      el('div', 'mekit',
        points(el('div', 'mebox bad', el('h3', '', 'Loadout'), el('div', 'ggrid', ...weapons)), 'loadout'), ...(hand ? [hand] : []),
        points(el('div', 'mebox bank grow', el('h3', '', 'Pockets', el('em', '', `${used} / ${POCKET}`)), el('span', `capstrip${used >= POCKET ? ' full' : ''}`, strip), el('div', 'pgrid', ...pockets, ...empty(Math.max(0, 8 - pockets.length))), full('Money, food & finds', 'Bag')), 'pockets'))),
    ...(car ? [car] : [])));
  return wrap;
}
