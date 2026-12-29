/**
 * The storage rack: what you carry on the left, what the place holds on the right. Click a tile, drag it across, or split
 * a stack to move part of it. Cash never goes on a rack: it travels in duffel bags, see sim/cash.ts.
 * Designed by the player with Gemini ("Visual Stash Grid").
 */
import type { Game } from '../game/game';
import type { Sfx } from '../audio';
import { WEAPONS, inSlot, isLongGun, lotWeapons, stashWeaponAtLot, takeWeaponFromLot, weaponsOwned } from '../sim/arms';
import { handsFull } from '../sim/dolly';
import { ITEMS, ITEM_KEYS, FURN, FURN_KEYS, MATERIALS, POCKET, PRODUCTS, isJewelry, type Item } from '../sim/data';
import { contraband } from '../sim/laws';
import { stowed, type Biz, type Result, type Sim } from '../sim/sim';
import { el } from './hubdom';
import { icon } from './icons';
import type { Panel, View } from './panel';

const ALL = 1e9, STEPS = [1, 5, 10, ALL];
/** Things that are carried for somebody, or for one job: they stay in your pockets. */
const KEPT_ON_YOU: Item[] = ['parcel', 'jammer', 'file'];
const lower = (k: Item) => ITEMS[k].name.toLowerCase();

type Group = 'all' | 'supplies' | 'product' | 'illegal' | 'other';
const GROUPS: [Group, string][] = [['all', 'All'], ['supplies', 'Supplies'], ['product', 'Product'], ['illegal', 'Illegal'], ['other', 'Other']];
let needed: Set<Item> | null = null;
const isSupply = (k: Item) => (needed ??= new Set([...MATERIALS, ...FURN_KEYS.flatMap(f => Object.keys(FURN[f].recipe?.needs ?? {}) as Item[])])).has(k);
/** Whether a good shows under a filter. One thing can be under two, such as product that is also illegal. */
export function inGroup(sim: Sim, k: Item, g: Group) {
  if (g === 'all') return true;
  if (g === 'illegal') return contraband(sim, k);
  if (g === 'supplies') return isSupply(k);
  if (g === 'product') return PRODUCTS.includes(k);
  return !isSupply(k) && !PRODUCTS.includes(k);
}

export interface RackAlert { text: string; detail: string; bad: boolean; /** The good it is about, to show in the grid. */ item?: Item }
/** What is wrong for the machines and runners that use this place's racks, worst first. */
export function rackAlerts(sim: Sim, b: Biz): RackAlert[] {
  const out: RackAlert[] = [], here = sim.furnIn(b.lot), keep = sim.keptBack(b.lot), room = sim.storeRoom(b);
  const waiting = here.filter(f => f.done > 0 && Object.keys(FURN[f.kind].recipe?.out ?? {}).length);
  if (room < 1) for (const f of waiting.slice(0, 1)) out.push({ text: FURN[f.kind].name, detail: 'Stalled, the rack is full', bad: true });
  for (const k of Object.keys(keep) as Item[]) {
    if (b.store[k] >= keep[k]!) continue;
    const users = here.filter(f => FURN[f.kind].recipe?.needs[k]), name = FURN[users[0].kind].name;
    out.push({ text: users.length > 1 ? `${users.length} × ${name}` : name, detail: `Short on ${lower(k)} (${b.store[k]} / ${keep[k]})`, bad: b.store[k] < 1, item: k });
  }
  for (const p of sim.crew()) if (p.crew === 'runner' && p.post === b.lot && !PRODUCTS.some(k => b.store[k] - (keep[k] ?? 0) >= 1)) out.push({ text: `${p.first} (runner)`, detail: 'Nothing spare to sell', bad: false });
  return out.sort((x, y) => Number(y.bad) - Number(x.bad)).slice(0, 4);
}

interface Look { filter: Group; step: number; /** The stack being split: from the rack or from your pockets. */ split: { k: Item; from: 'rack' | 'pocket'; n: number } | null; found: Item | null; /** What just refused, to shake it. */ deny: string; }

/** A rack's page. `at` is where a crate lifted off it appears. */
export function rackView(g: Game, panel: Panel, lot: number, at: () => { x: number; y: number; z: number }) {
  const look: Look = { filter: 'all', step: 5, split: null, found: null, deny: '' };
  return (): View => {
    const sim = g.sim, b = sim.bizAt(lot)!, racks = sim.furnIn(lot).filter(f => FURN[f.kind].stores).length;
    const body = draw(g, panel, b, look, at); look.deny = '';
    return { title: sim.lotName(lot), sub: `${racks} ${racks === 1 ? 'rack' : 'racks'} · shared stock`, tone: 'you', skin: 'rack', single: true, rows: [{ el: body }] };
  };
}

function draw(g: Game, panel: Panel, b: Biz, look: Look, at: () => { x: number; y: number; z: number }) {
  const sim = g.sim, s = sim.state, room = sim.storeRoom(b), used = ITEM_KEYS.reduce((n, k) => n + b.store[k], 0), cap = used + Math.max(0, room), pockets = sim.pocketUsed();
  const held = ITEM_KEYS.filter(k => b.store[k] > 0), keep = sim.keptBack(b.lot), mine = ITEM_KEYS.filter(k => s.bag[k] > 0 && ITEMS[k].pocket && !KEPT_ON_YOU.includes(k));
  const low = (k: Item) => (keep[k] ?? 0) > b.store[k];

  /** Runs a move, with its own sound, and shakes what refused it. */
  const move = (run: () => Result, sound: Sfx, where: string) => panel.act(() => { const r = run(); if (r.ok) g.sfx(sound); else look.deny = where; return r; });
  const refuse = (text: string, where: string) => move(() => ({ ok: false, text }), 'deny', where);
  /** A change to what is shown, not to what is where. */
  const show = (change: () => void) => panel.act(() => { g.sfx('click'); change(); });

  const toRack = (k: Item, n: number) => move(() => sim.storeFromPocket(b, k, n), 'drop', 'rack');
  const toPockets = (k: Item, n: number) => (!ITEMS[k].pocket ? refuse(`${ITEMS[k].name} won't fit in pockets. Take a crate instead.`, `rack-${k}`)
    : sim.pocketRoom(k) < 1 ? refuse(`Pockets are full (${pockets} / ${POCKET}). Stash something or take a crate.`, 'pockets') : move(() => sim.pocketFromStore(b, k, n), 'pickup', 'pockets'));
  const crate = (k: Item) => move(() => sim.takeFromStore(b, k, at()), 'latch', 'hands');

  const button = (cls: string, run: () => void, ...kids: (Node | string)[]) => { const x = el('button', cls, ...kids); x.type = 'button'; x.onclick = e => { e.stopPropagation(); run(); }; return x; };
  const picture = (k: Item) => { const i = el('img'); i.src = icon(k); i.alt = ''; return i; };
  const gauge = (n: number, of: number, tone: string) => { const fill = el('i'); fill.style.width = `${of > 0 ? Math.min(100, (n / of) * 100) : 0}%`; return el('span', `rk-bar ${tone}`, fill); };
  const head = (name: string, tone: string, count: string) => el('div', `rk-head ${tone}`, el('h3', '', name), el('em', '', count));
  const shaken = (node: HTMLElement, where: string) => { if (look.deny === where) node.classList.add('deny'); return node; };
  const drags = (node: HTMLElement, from: 'rack' | 'pocket', k: Item) => { node.draggable = true; node.ondragstart = e => e.dataTransfer?.setData('text/plain', `${from}:${k}`); };
  /** Somewhere a tile can be dropped. */
  const takes = (node: HTMLElement, from: 'rack' | 'pocket', run: (k: Item) => void) => {
    node.ondragover = e => { e.preventDefault(); node.classList.add('over'); };
    node.ondragleave = e => { if (!node.contains(e.relatedTarget as Node | null)) node.classList.remove('over'); };
    node.ondrop = e => { e.preventDefault(); node.classList.remove('over'); const [f, k] = (e.dataTransfer?.getData('text/plain') ?? '').split(':'); if (f === from && k in ITEMS) run(k as Item); };
  };
  const stepLabel = (have: number) => (look.step === ALL ? 'All' : String(Math.min(look.step, have)));
  const splitter = (k: Item, from: 'rack' | 'pocket') => show(() => { look.split = { k, from, n: 1 }; });

  // ---------- your hands and pockets ----------
  const h = s.hand, goods = !!h && !h.furn && !!h.item && h.item !== 'cash' && h.item !== 'parcel';
  const hands = shaken(el('div', `rk-hands${h ? '' : ' empty'}`), 'hands');
  if (h) hands.append(el('span', '', el('small', '', 'In your hands'), el('b', '', sim.heldName(h))),
    goods ? button('rk-go', () => (room < 1 ? refuse("Rack is full. Can't unload the crate.", 'hands') : move(() => sim.load(sim.furnIn(b.lot).find(f => f.kind === 'shelf')!), 'latch', 'hands')), 'Put on rack →')
      : el('em', '', h.item === 'cash' ? 'Cash stays off the racks' : ''));
  else hands.append(el('span', '', el('small', '', 'In your hands'), el('b', '', 'Empty. Drag a rack item here for a crate')));
  takes(hands, 'rack', k => { const full = handsFull(sim); if (full) refuse(full, 'hands'); else crate(k); });

  const loose = mine.filter(stowed), stow = loose.reduce((n, k) => n + s.bag[k], 0);
  const empty = () => (room < 1 ? refuse('Rack is full. Your pockets stay as they are.', 'rack') : move(() => sim.emptyPockets(b), 'drop', 'pockets'));
  const emptyButton = () => button(`rk-empty${room < 1 ? ' off' : ''}`, empty, room < 1 ? "Rack full, can't empty pockets" : `Empty pockets onto rack (${stow}) →`);
  const bag = el('div', 'rk-pocketgrid', ...mine.map(k => {
    const hot = contraband(sim, k), tile = el('div', `rk-tile small ${hot ? 'hot' : ''}`,
      el('div', 'rk-top', picture(k), el('b', '', ITEMS[k].name), el('span', 'rk-n', `×${s.bag[k]}`)),
      el('div', 'rk-acts', button('rk-move', () => toRack(k, look.step), `→ ${stepLabel(s.bag[k])}`), ...(s.bag[k] > 1 ? [button('rk-split', () => splitter(k, 'pocket'), '÷')] : [])));
    drags(tile, 'pocket', k); tile.oncontextmenu = e => { e.preventDefault(); if (s.bag[k] > 1) splitter(k, 'pocket'); };
    return tile;
  }), ...(mine.length ? [] : [el('p', 'calm', 'Nothing in your pockets.')]));
  const pocketZone = shaken(el('div', 'rk-pockets', head('Pockets', 'you', `${pockets} / ${POCKET} · ${Math.max(0, POCKET - pockets)} left`), gauge(pockets, POCKET, pockets >= POCKET ? 'bad' : 'you'), ...(stow ? [emptyButton()] : []), bag), 'pockets');
  takes(pocketZone, 'rack', k => toPockets(k, look.step));
  // Weapon locker: let the player stash bulky long guns (or spare melee/sidearms) at owned properties.
  const carriedArms = [...weaponsOwned(sim, 'gun'), ...weaponsOwned(sim, 'melee')];
  const storedArms = lotWeapons(sim, b.lot);
  const armTiles: HTMLElement[] = [
    ...carriedArms.map(k => el('div', `rk-tile small ${isLongGun(k) ? 'hot' : ''}`,
      el('div', 'rk-top', el('b', '', WEAPONS[k].name), el('span', 'rk-n', isLongGun(k) ? 'ON YOU · VISIBLE' : 'ON YOU')),
      el('div', 'rk-acts', button('rk-move', () => move(() => { const r = stashWeaponAtLot(sim, b.lot, k); if (r.ok && g.weapon > 0 && !inSlot(sim, g.weapon)) g.weapon = 0; return r; }, 'drop', 'rack'), '→ Stash')))),
    ...storedArms.map((k, i) => el('div', 'rk-tile small',
      el('div', 'rk-top', el('b', '', WEAPONS[k].name), el('span', 'rk-n', 'STORED')),
      el('div', 'rk-acts', button('rk-move', () => move(() => takeWeaponFromLot(sim, b.lot, i), 'pickup', 'pockets'), '← Take')))),
  ];
  const armZone = armTiles.length ? [el('div', 'rk-pockets', head('Weapons', 'bad', `${storedArms.length} stored`), el('div', 'rk-pocketgrid', ...armTiles))] : [];
  const left = el('aside', 'rk-left', hands, pocketZone, ...armZone);

  // ---------- the rack ----------
  const tone = room < 1 ? 'bad' : used >= cap * 0.85 ? 'bank' : 'cash';
  const alerts = rackAlerts(sim, b);
  const groups = GROUPS.map(([id, name]) => ({ id, name, n: held.filter(k => inGroup(sim, k, id)).length })).filter(x => x.n > 0);
  if (!groups.some(x => x.id === look.filter)) look.filter = 'all';
  const order = (k: Item) => (low(k) ? 0 : contraband(sim, k) ? 1 : 2);
  const tiles = held.filter(k => inGroup(sim, k, look.filter)).sort((x, y) => order(x) - order(y)).map(k => {
    const n = b.store[k], need = keep[k] ?? 0, hot = contraband(sim, k), pocket = ITEMS[k].pocket;
    const tags = [...(hot ? [el('em', 'bad solid', 'Hot')] : []), ...(need ? [n < need ? el('em', 'bank', `Low · need ${need}`) : el('em', 'you', `Kept ${need}`)] : []), ...(pocket ? [] : [el('em', 'bank', 'Crate only')])];
    const tile = shaken(el('div', `rk-tile ${low(k) ? 'low' : hot ? 'hot' : ''}${look.found === k ? ' found' : ''}`,
      el('div', 'rk-top', picture(k), el('b', '', ITEMS[k].name), el('span', 'rk-n', `×${n}`)),
      el('div', 'rk-tags', ...tags),
      el('div', 'rk-acts',
        pocket ? button('rk-move', () => toPockets(k, look.step), `← ${stepLabel(n)}`) : button('rk-move off', () => toPockets(k, 1), 'Crate only'),
        ...(pocket && n > 1 ? [button('rk-split', () => (isJewelry(k) || sim.pocketRoom(k) > 0 ? splitter(k, 'rack') : toPockets(k, 1)), '÷')] : []),
        button('rk-crate', () => crate(k), `Crate ${Math.min(n, ITEMS[k].crate)}`))), `rack-${k}`);
    drags(tile, 'rack', k); tile.title = `${ITEMS[k].name}: ${n} on the rack`;
    tile.oncontextmenu = e => { e.preventDefault(); if (pocket && n > 1) splitter(k, 'rack'); };
    return tile;
  });
  const grid = el('div', 'rk-grid', ...tiles, ...(held.length ? [] : [el('div', 'rk-none', el('b', '', 'This rack is empty'), el('small', '', 'Runners sell from here and operators feed machines from it.'), ...(stow ? [emptyButton()] : []))]));
  const right = shaken(el('section', 'rk-right',
    head('On this rack', tone, room < 1 ? `${used} / ${cap} · FULL` : `${used} / ${cap} · ${room} room left`), gauge(used, cap, tone),
    el('div', 'rk-alerts', ...alerts.map(a => button(`rk-alert ${a.bad ? 'bad' : 'bank'}`, () => show(() => { look.filter = 'all'; look.found = a.item ?? null; }), el('b', '', a.text), ` · ${a.detail}`))),
    el('div', 'rk-controls',
      el('div', 'rk-filters', ...(held.length ? groups.map(x => button(x.id === look.filter ? 'on' : '', () => show(() => { look.filter = x.id; }), x.name, el('small', '', String(x.n)))) : [el('span', 'calm', 'No goods stored yet')])),
      el('div', 'rk-steps', el('span', '', 'Move'), ...STEPS.map(n => button(n === look.step ? 'on' : '', () => show(() => { look.step = n; }), n === ALL ? 'All' : `×${n}`)))),
    grid), 'rack');
  takes(right, 'pocket', k => toRack(k, look.step));

  const root = el('div', 'rk', left, right);
  if (look.split) {
    const { k, from } = look.split, have = from === 'rack' ? b.store[k] : s.bag[k], max = Math.min(have, from === 'rack' ? sim.pocketRoom(k) : Math.max(0, room));
    if (max < 1) look.split = null;
    else {
      const value = el('b', 'rk-value'), range = el('input'), go = button('rk-go', () => { const n = look.split!.n; look.split = null; (from === 'rack' ? toPockets : toRack)(k, n); });
      range.type = 'range'; range.min = '1'; range.max = String(max);
      const set = (n: number) => { const v = Math.max(1, Math.min(max, Math.round(n))); look.split!.n = v; value.textContent = String(v); range.value = String(v); go.textContent = from === 'rack' ? `Move ${v} to pockets` : `Store ${v} on rack`; };
      range.oninput = () => set(Number(range.value)); set(look.split.n);
      const stepper = (name: string, to: () => number) => button('', () => { g.sfx('click'); set(to()); }, name);
      const box = el('div', 'rk-split-box', el('h3', '', `Split ${lower(k)}`), el('div', 'rk-stepper', stepper('−', () => look.split!.n - 1), value, stepper('+', () => look.split!.n + 1)), range,
        el('div', 'rk-quick', stepper('1', () => 1), stepper('Half', () => Math.ceil(have / 2)), stepper('Max', () => max)), go, button('rk-cancel', () => show(() => { look.split = null; }), 'Cancel'));
      const shade = el('div', 'rk-shade', box); shade.onclick = e => { if (e.target === shade) show(() => { look.split = null; }); };
      root.append(shade);
    }
  }
  return root;
}
