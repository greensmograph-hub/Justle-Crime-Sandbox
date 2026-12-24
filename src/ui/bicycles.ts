import { beside, lookOver, outside, ridesAway } from '../game/bicycles';
import { SPECS } from '../game/carPhysics';
import type { Game } from '../game/game';
import { BICYCLE, DRESS, DRESS_KEYS, EXTRAS, EXTRA_KEYS, GRADES, askedToday, bicycleOf, bicycles, booksOf, buyBicycle, buyersOf, extraPrice, fitExtra, gradeName, has, mend, mendPrice, most, noteAsked, offerFor, priceOf, redress, redressPrice, retailOf, rideStock, ridden, roomFor, sellBicycle, sellsBicycles, showrooms, strip, toStock, whereabouts, worthOf, type Bicycle, type Fit, type Grade } from '../sim/bicycles';
import { money, type Biz } from '../sim/sim';
import { PAINTS, type Color } from '../sim/tune';
import type { Screen } from './features';
import type { Action, Panel, Row, View } from './panel';

/** Bicycles on the screens: what the store sells, the work bench with the bicycle beside it, and the player's own shop. Rules are in src/sim/bicycles.ts. */
const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
/** A row of colors to pick from. `none` adds a first box for the way it came. */
function swatches(panel: Panel, name: string, list: readonly Color[], at: number | undefined, none: string | null, pick: (i: number | undefined) => void): Row {
  const box = document.createElement('div'); box.className = 'swatches'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', name);
  const add = (label: string, color: string | null, i: number | undefined) => {
    const b = document.createElement('button'); b.title = label; b.setAttribute('aria-label', `${name}: ${label}`); b.setAttribute('aria-pressed', String(at === i)); if (color) b.style.background = color; else b.className = 'none';
    b.onclick = () => panel.act(() => { pick(i); return ''; }); box.append(b);
  };
  if (none) add(none, null, undefined); list.forEach((c, i) => add(c.name, css(c.hex), i)); return { el: box };
}
const title = (b: Bicycle) => GRADES[b.grade].name, state = (b: Bicycle) => [b.damage > 0.02 ? `${Math.round(b.damage * 100)}% worn` : 'In good shape', b.hot ? 'stolen' : '', b.crate ? 'a crate in the basket' : ''].filter(Boolean).join(', ');

/** Working on one. The street view turns round it when it stands outside, and each color shows before it is paid for. `own` is the player's own stand. */
export function openBench(g: Game, panel: Panel, lot: number, id: number, own: boolean) {
  const { sim } = g, start = bicycleOf(sim, id); if (!start) return; let want: Fit = { ...start.fit };
  const set = (f: Fit) => { want = f; const b = bicycleOf(sim, id); if (b) lookOver(g, lot, b, { ...b.fit, ...f }); }, seen = lookOver(g, lot, start, want);
  panel.open((): View => {
    const b = bicycleOf(sim, id)!, cash = sim.state.dirty, cost = redressPrice(b, want, own), changed = DRESS_KEYS.some(k => want[k] !== b.fit[k]), rows: Row[] = [];
    for (const k of DRESS_KEYS) { const d = DRESS[k], at = want[k]; rows.push({ h: d.name, tone: 'you', n: at === undefined ? k === 'lights' ? 'None' : k === 'fork' ? 'As the frame' : 'As it came' : d.from[at].name }, swatches(panel, d.name, d.from, at, k === 'frame' ? null : k === 'lights' ? 'None' : 'As it came', i => set({ ...want, [k]: i }))); }
    rows.push({ h: 'The new look', tone: 'goal' }, { label: changed ? cost ? `Have it done · ${money(cost)}` : 'Take it off' : 'Nothing changed yet', main: true, off: !changed || cash < cost, run: () => { const r = redress(sim, b, want, own); if (r.ok) set({ ...b.fit }); return r; } });
    rows.push({ h: 'Parts and extras', tone: 'net' }, ...EXTRA_KEYS.map((k): Action => { const n = has(b.fit, k), top = n >= most(k), price = extraPrice(k, own); return { label: top ? `${EXTRAS[k].name}: fitted` : `${EXTRAS[k].name}${n ? ', second step' : ''} · ${money(price)}`, note: EXTRAS[k].note, off: top || cash < price, run: () => { const r = fitExtra(sim, b, k, own); set({ ...want, [k]: b.fit[k] }); return r; } }; }));
    rows.push({ h: 'Repairs', tone: 'net', n: `${Math.round(b.damage * 100)}% worn` }, { label: b.damage > 0.02 ? `True the wheels and set it right · ${money(mendPrice(b, own))}` : 'Nothing to put right', off: b.damage <= 0.02 || cash < mendPrice(b, own), run: () => mend(sim, b, own) });
    return { title: `Your ${gradeName(b)}`, tone: 'you', skin: seen ? 'bay' : undefined, close: 'Done', single: true, sub: `${sim.lotName(lot)} · You have ${money(cash)} cash${own ? ' · You pay for the parts only' : ''}`, rows };
  });
}

/** The color picked for the next one bought. */
let color = 0;
function store(g: Game, b: Biz, panel: Panel): Row[] {
  const { sim } = g, cash = sim.state.dirty, there = outside(g, b.lot), room = roomFor(sim);
  return [
    { h: 'Bicycles', tone: 'goal', n: PAINTS[color].name }, swatches(panel, 'Color', PAINTS, color, null, i => { color = i ?? 0; }),
    ...GRADES.map((q, i): Action => { const cost = priceOf(sim, b, i as Grade); return { icon: 'bicycles', label: `${q.name} · ${money(cost)}`, note: room ? q.note : `You keep ${BICYCLE.most} already`, off: !room || cash < cost, run: () => buyBicycle(sim, b, i as Grade, color, beside(g, b.lot)) }; }),
    { tip: `You can keep ${BICYCLE.most}. One left in the street can be stolen after ${BICYCLE.safe} hours, mostly at night. A chain lock makes that rare, and so does wheeling it into a place of yours.` },
    ...(there.length ? [{ h: 'Your bicycles outside', tone: 'you' } as Row, ...there.flatMap((q): Row[] => [
      { icon: 'bicycles', label: `Work on your ${gradeName(q)}`, note: `${state(q)}. Colors, a basket, a lock, gears and more`, run: () => openBench(g, panel, b.lot, q.id, false) },
      { label: `Sell it to them · ${money(worthOf(q))}`, note: q.crate ? 'Empty the basket first' : 'Half of new, less for wear', off: !!q.crate, run: () => sellBicycle(sim, q) },
    ])] : bicycles(sim).length ? [{ p: 'Bring your bicycle to the door to have it worked on.' }] : []),
  ];
}
/** The player's own bicycle business in one place. */
function mine(g: Game, lot: number, panel: Panel): Row[] {
  const { sim } = g, b = sim.bizAt(lot)!, rack = sim.has(lot, 'bikerack'), stand = sim.has(lot, 'bikestand'), n = b.store.bicycles ?? 0, there = outside(g, lot), k = booksOf(sim, lot), open = showrooms(sim).includes(lot); if (!rack && !stand) return [];
  return [
    { h: 'Your bicycle shop', tone: 'goal', n: rack ? `${n} to sell` : undefined },
    ...(open ? [{ pairs: [['Price', money(retailOf(sim, lot))], ['Buyers a day', `about ${buyersOf(sim, lot).toFixed(1)}`], ['Sold today', `${k.today}`], ['Sold yesterday', `${k.last} for ${money(k.made)}`]] } as Row, { tip: 'People come in between 9 AM and 7 PM and buy whatever is on the rack. The money goes to your bank, because the sale is honest. A second and third rack bring more buyers, and a bicycle store brings the most.' } as Row]
      : [{ p: rack ? 'Nobody walks in here to buy. That takes a shop you own on the street.' : 'A showroom rack would put bicycles up for sale.' }]),
    ...(rack ? [{ label: 'Take one off the rack to ride', off: n < 1 || !roomFor(sim), note: n < 1 ? 'The rack is empty' : `It becomes one of your ${BICYCLE.most}`, run: () => rideStock(sim, lot) } as Row] : []),
    ...there.flatMap((q): Row[] => [
      { h: `Your ${gradeName(q)}`, tone: 'you' }, ...(stand ? [{ icon: 'bicycles', label: 'Work on it', note: 'At half price, for the parts', run: () => openBench(g, panel, lot, q.id, true) } as Row] : []),
      ...(rack ? [{ label: 'Put it up for sale', note: q.hot ? 'Stolen: takes 1 paint from the storage and the assembly stand' : 'On the rack with the others', off: !!q.crate, run: () => toStock(sim, lot, q) } as Row] : []),
      ...(stand ? [{ label: 'Take it apart', note: '1 bicycle frame and 1 box of parts', off: !!q.crate, run: () => strip(sim, lot, q) } as Row] : []),
    ]),
  ];
}
/** From the rack or the stand itself. */
export function openCycles(g: Game, panel: Panel, lot: number, id?: number) {
  if (id !== undefined) { openBench(g, panel, lot, id, true); return; }
  const f = g.sim.state.furn.find(q => q.lot === lot && q.kind === 'bikerack');
  panel.open(() => ({ title: g.sim.lotName(lot), tone: 'goal', sub: `You have ${money(g.sim.state.dirty)} cash`, rows: [...mine(g, lot, panel), ...(f ? [{ h: 'Storage' }, { label: 'Everything stored here', run: () => { g.hooks.rack(f); } }] as Row[] : [])] }));
}

export const bicyclesScreen: Screen = {
  shop: (g, b, _, panel) => [...(sellsBicycles(g.sim, b) ? store(g, b, panel) : []), ...(b.faction === 0 && b.status === 'owned' ? mine(g, b.lot, panel) : [])],
  talk(g, p, a) {
    if (p.crew || a.kind !== 'civ') return []; const { sim } = g, q = bicycles(sim).find(b => b.in === undefined && b.id !== sim.state.x.bicycles.on && Math.hypot(b.x - a.x, b.z - a.z) < 7); if (!q) return [];
    const asked = askedToday(sim, p), pay = asked ? offerFor(sim, p, q) : 0, name = `your ${gradeName(q)}`;
    if (!asked) return [{ icon: 'bicycles', label: `Ask if they want ${name}`, note: `Worth about ${money(worthOf(q))}`, run: () => { noteAsked(sim, p); const n = offerFor(sim, p, q); return n ? { ok: true, text: `"I'll give you ${money(n)} for it."` } : { ok: false, text: '"No thanks. I like walking."' }; } }];
    return pay ? [{ icon: 'bicycles', label: `Sell them ${name} · ${money(pay)}`, note: q.crate ? 'Empty the basket first' : 'They ride off on it', off: !!q.crate, run: () => { ridesAway(g, a, q); return sellBicycle(sim, q, pay); } }] : [{ label: `They don't want ${name}`, off: true, run: () => '' }];
  },
  page: {
    Bag: g => { const { sim } = g, list = bicycles(sim); return list.length ? [{ h: 'Bicycles', tone: 'you', n: `${list.length} / ${BICYCLE.most}` }, ...list.map((b): Row => ({ icon: 'bicycles', label: ridden(sim) === b ? `${title(b)}: you are on it` : `${title(b)} at ${whereabouts(sim, b)}`, note: `${state(b)}${b.fit.lock ? ', with a lock' : b.in === undefined ? ', no lock' : ''}${ridden(sim) === b ? '' : '. Click to mark it on the map'}`, off: ridden(sim) === b, run: () => { g.waypoint = { x: b.x, z: b.z, label: `Your ${gradeName(b)}` }; return 'Marked on your map.'; } }))] : []; },
  },
  hud(g) {
    const c = g.driving; if (!c || !SPECS[c.kind].pedal) return []; const b = ridden(g.sim);
    return [...((g.sim.state.stats.rides ?? 0) <= 3 ? [{ text: 'Shift pedals hard · Space hops · H rings the bell' }] : []), ...(b?.crate ? [{ text: `In the basket: ${g.sim.heldName(b.crate).toLowerCase()}` }] : [])];
  },
};
