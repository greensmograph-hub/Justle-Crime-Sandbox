import { harmRows } from './damage';
import { SPECS, type CarKind } from '../game/carPhysics';
import type { Game } from '../game/game';
import { carOf } from '../game/routes';
import { BIZ, FURN, ITEMS, ITEM_KEYS, MATERIALS, PRODUCTS, type Item } from '../sim/data';
import { FLEET, ROUTES, addStop, buyVan, doing, draft, editStops, emptyInto, forecourt, giveKeys, haul, keepStolen, load, mendAt, mendCost, mendsFor, newRoute, noSpace, order, ordersAt, parking, pointOf, respray, roomIn, routeOf, running, scrapRoute, sellPrice, sellVan, startRoute, stopName, stopRoute, takeOut, tow, vanOf, way, STOPS, type Do, type Order, type Route, type Rule, type Stop, type Van } from '../sim/routes';
import { money, type Person } from '../sim/sim';
import { lotOf, lotPoint, onLot } from '../world/city';
import type { Screen } from './features';
import { CityMap } from './map';
import type { Action, Panel, Row, View } from './panel';
import { TONES } from './tone';

const cap = (t: string) => t[0].toUpperCase() + t.slice(1), lower = (k: Item) => ITEMS[k].name.toLowerCase();
const vanName = (v: Van | string) => SPECS[(typeof v === 'string' ? v : v.kind) as CarKind].name;
const shape = (v: Van) => (v.wear >= 1 ? 'broken down' : v.wear > ROUTES.worn ? 'worn out and slow' : v.wear >= ROUTES.fine ? 'due a repair' : 'in good shape');
const LABEL: Record<Do, string> = { settle: 'Hand over the takings', load: 'Load goods', unload: 'Unload goods', sell: 'Sell', buy: 'Buy supplies', wash: 'Pay cash in', house: 'Keep the gambling bank topped up', collect: 'Pick up what they owe', repair: 'Have the van looked at', call: 'Do what needs doing' };
const link = (label: string, open: () => void): Row => ({ label, run: open });
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** An order in plain words. */
export function says(o: Order): string {
  const what = o.item ? lower(o.item) : '', n = o.n;
  switch (o.do) {
    case 'load': return o.rule === 'all' ? `Load ${what ? `all the ${what}` : 'everything for sale'}` : o.rule === 'upto' ? `Load ${what || 'goods'} until there are ${n} on board` : `Load ${what || 'goods'}, but leave ${n}`;
    case 'unload': return o.rule === 'upto' ? `Unload ${what || 'each kind of goods'} until they have ${n}` : `Unload ${what ? `all the ${what}` : 'everything'}`;
    case 'sell': return `Sell ${what || 'whatever they want'}`;
    case 'buy': return `Buy ${what || 'supplies'}${o.rule === 'upto' ? ` until there are ${n} on board` : ', all they have'}`;
    case 'house': return `Keep ${money(n)} in the gambling bank`;
    default: return LABEL[o.do];
  }
}

// ---------- one vehicle ----------
export function openVan(g: Game, panel: Panel, id: number) {
  const { sim } = g; let gone = false;
  panel.open((): View => {
    const v = haul(sim).vans.find(q => q.id === id); if (!v || gone) return { title: 'Gone', rows: [{ p: 'It is no longer yours.' }] };
    const p = sim.state.people[v.driver], c = carOf(g, v), close = !!c && Math.hypot(c.x - g.player.x, c.z - g.player.z) < 7, r = p && routeOf(sim, p), held = ITEM_KEYS.filter(k => (v.cargo[k] ?? 0) > 0), rows: Row[] = [];
    const base = [...sim.owned()].filter(b => b.status === 'owned').find(b => { const q = lotPoint(g.city.lots[lotOf(b.lot)], -4); return Math.hypot(q.x - v.x, q.z - v.z) < 26; });
    rows.push({ h: 'On board', n: `${load(v)} / ${FLEET[v.kind].room}` },
      { slots: held.map(k => ({ icon: k, tone: ITEMS[k].illegal ? 'bad' as const : undefined, n: v.cargo[k], label: `${ITEMS[k].name}, ${v.cargo[k]}.${close ? ' Click to take a crate.' : ''}`, run: close ? () => { const a = takeOut(sim, v, k); if (a.ok) panel.close(); return a; } : undefined })), room: 6 },
      { p: v.cash >= 1 ? `${p?.first ?? 'The glovebox'} has ${money(v.cash)}.` : 'No cash on board.' });
    if (close && v.cash >= 1) rows.push({ label: `Take the ${money(v.cash)}`, main: true, run: () => { const n = Math.floor(v.cash); v.cash -= n; sim.state.dirty += n; g.sfx('cash'); return `${money(n)} for you.`; } });
    if (base && !v.run && (held.length || v.cash >= 1)) rows.push({ label: `Carry it all into ${sim.lotName(base.lot)}`, note: `Room for ${Math.max(0, sim.storeRoom(base))} on the racks`, run: () => emptyInto(sim, v, base) });
    rows.push({ h: 'Condition', tone: v.wear > ROUTES.worn ? 'bad' : 'goal', n: `${Math.round((1 - v.wear) * 100)}%` }, { p: `${cap(shape(v))}.${v.hot ? ' The police are looking for this one.' : ''} Crashes and miles wear it down. Below half it is slow and gets pulled over more.` }, ...harmRows(v.wear, v.harm));
    if (v.wear >= ROUTES.fine) rows.push({ label: 'Send a tow truck and a mechanic', note: `${money(mendCost(v, ROUTES.tow))} · garages charge ${money(mendCost(v))}`, off: sim.state.dirty < mendCost(v, ROUTES.tow), run: () => tow(sim, v) });
    rows.push({ h: 'Driver', tone: 'you' });
    if (v.run) rows.push({ p: `${p?.first} is driving. Stop the route to change that.` });
    else { if (!sim.crew().length) rows.push({ p: 'Hire somebody from the street first.' }); for (const q of sim.crew()) { const other = vanOf(sim, q); rows.push({ label: sim.name(q), on: q === p, note: other && other !== v ? `drives the ${vanName(other)}` : q.crew === 'idle' ? 'free' : q.crew!, run: () => giveKeys(sim, v, q === p ? null : q) }); } }
    if (r) rows.push(link(`See ${r.name}`, () => openRoute(g, panel, r.id))); else if (p) rows.push({ label: 'Plan a route for them', main: true, run: () => { const q = newRoute(sim); q.driver = p.id; openRoute(g, panel, q.id); } });
    rows.push({ label: 'Mark it on my map', run: () => { g.waypoint = { x: v.x, z: v.z, label: `The ${vanName(v)}` }; return 'Marked.'; } });
    return { title: cap(vanName(v)), tone: 'you', sub: `${doing(sim, v)}${p ? ` · ${sim.name(p)}` : ' · no driver'}`, rows };
  });
}

// ---------- a route ----------
/** The plan drawn over the city. Clicking a building adds it. */
function planner(g: Game, r: Route, redraw: () => void, say: (t: string) => void): HTMLElement {
  let m = maps.get(g); if (!m) maps.set(g, m = new CityMap(g.city)); const map = m, cv = document.createElement('canvas'), { sim } = g; cv.className = 'map'; map.full(cv, g);
  const c = cv.getContext('2d')!, on = r.stops.filter(s => !s.off); c.lineWidth = 7; c.lineJoin = c.lineCap = 'round';
  if (on.length > 1) for (const [color, w] of [['#000', 12], [TONES.goal, 6]] as const) { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); on.forEach((s, i) => { const a = pointOf(sim, s.at); if (!i) c.moveTo(...map.px(a.x, a.z)); for (const [x, z] of way(g.city, a, pointOf(sim, on[(i + 1) % on.length].at))) c.lineTo(...map.px(x, z)); }); c.stroke(); }
  c.font = '34px "Jersey 10", Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
  r.stops.forEach((s, i) => { const [x, y] = map.px(pointOf(sim, s.at).x, pointOf(sim, s.at).z); c.fillStyle = s.off ? '#777' : TONES.goal; c.strokeStyle = '#000'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, 18, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#000'; c.fillText(String(i + 1), x, y + 1); });
  cv.onclick = e => {
    const q = cv.getBoundingClientRect(), x = (((e.clientX - q.left) / q.width) * cv.width) / map.k + map.x0, z = (((e.clientY - q.top) / q.height) * cv.height) / map.k + map.z0, l = g.city.lots.find(o => onLot(o, x, z) && ordersAt(sim, o.id).length);
    if (!l) { say('Nothing there to call at. Shops and your own places work.'); redraw(); return; } say(addStop(sim, r, l.id).text); redraw();
  };
  return cv;
}
const maps = new WeakMap<Game, CityMap>();

export function openRoute(g: Game, panel: Panel, id: number, note = '') {
  const { sim } = g, r = haul(sim).list.find(q => q.id === id); if (!r) return;
  let msg = note; const again = () => openRoute(g, panel, id, msg);
  panel.open((): View => {
    if (!haul(sim).list.includes(r)) return { title: 'Route', rows: [{ p: 'That route is gone.' }] };
    const p = sim.state.people[r.driver], v = vanOf(sim, r.driver), live = running(sim, r), rows: Row[] = [{ h: 'The round', tone: 'goal', n: plural(r.stops.length, 'stop') }, { p: 'Click a building on the map to add a stop. The van goes round in order, then starts again.' }, { el: planner(g, r, again, t => { msg = t; }) }];
    r.stops.forEach((s, i) => rows.push({ label: `${i + 1}. ${stopName(sim, s.at)}`, tone: s.off ? undefined : 'goal', note: `${s.off ? 'Skipped' : s.orders.map(says).join(', ') || 'No orders yet'}${s.last ? ` · last time: ${s.last.toLowerCase()}` : ''}`, run: () => openStop(g, panel, r, s) }));
    const makers = sim.owned().filter(b => b.status === 'owned');
    if (!r.stops.length && makers.length) rows.push({ p: 'Or let somebody who knows the streets suggest a round from:' }, ...makers.slice(0, 6).map((b): Action => ({ label: sim.lotName(b.lot), note: 'Load up, visit the best buyers, come back', run: () => { draft(sim, r, b.lot); return `${plural(r.stops.length, 'stop')}. Change anything you like.`; } })));
    for (const h of STOPS) if ((h.open?.(sim) ?? true) && !r.stops.some(s => s.at === h.id)) rows.push({ label: `Add ${h.name(sim)}`, run: () => addStop(sim, r, h.id) });
    rows.push({ h: 'On the road', tone: 'you' });
    rows.push(live ? { label: 'Call them in', note: doing(sim, live), run: () => { stopRoute(sim, r); return `${p.first} is heading back.`; } } : { label: 'Send them out', main: true, note: p && v ? `${sim.name(p)}, ${vanName(v)}` : 'Pick a driver below', off: !p || !v || !r.stops.length, run: () => startRoute(sim, r) });
    rows.push({ p: `${money(r.today)} today, ${money(r.yesterday)} yesterday, ${money(r.total)} in all.` });
    rows.push({ h: 'Driver', tone: 'you' }); const drivers = sim.crew();
    if (!drivers.length) rows.push({ p: 'Hire somebody from the street first.' });
    for (const q of drivers) { const car = vanOf(sim, q), other = routeOf(sim, q); rows.push({ label: sim.name(q), on: q.id === r.driver, off: !!live, note: `${car ? `${vanName(car)}, room for ${FLEET[car.kind].room}` : 'no vehicle'}${other && other !== r ? ` · on ${other.name}` : ''}`, run: () => { if (other && other !== r) { if (running(sim, other)) return `${q.first} is out on ${other.name}.`; other.driver = -1; } r.driver = q.id === r.driver ? -1 : q.id; return r.driver < 0 ? 'Nobody drives it now.' : `${q.first} drives ${r.name}.`; } }); }
    rows.push({ h: 'Cash for buying', tone: 'cash' }, { row: [0, 100, 300, 800].map(n => ({ label: n ? money(n) : 'None', on: r.float === n, run: () => { r.float = n; return n ? `The driver keeps ${money(n)} from the takings, or gets it from you.` : 'The driver hands everything over.'; } })) });
    rows.push({ h: 'How often', tone: 'plain' }, { row: ([[0, 'Non-stop'], [12, 'Twice a day'], [24, 'Once a day']] as const).map(([n, label]) => ({ label, on: r.every === n, run: () => { r.every = n; } })) });
    rows.push({ h: '' }, { label: 'Scrap this route', tone: 'bad', run: () => { scrapRoute(sim, r); panel.close(); } });
    return { title: r.name, tone: 'goal', sub: live ? doing(sim, live) : 'Not running', rows };
  }, note);
}

// ---------- the orders at one stop ----------
const AMOUNTS = [5, 10, 20, 40, 80], BANKS = [500, 1000, 2500, 5000];
const RULES: Partial<Record<Do, [Rule, string][]>> = { load: [['all', 'All'], ['upto', 'Until aboard'], ['leave', 'All but']], unload: [['all', 'All'], ['upto', 'Until they have']], buy: [['all', 'All they have'], ['upto', 'Until aboard']] };
function openStop(g: Game, panel: Panel, r: Route, s: Stop, picked = 0) {
  const { sim } = g; let at = picked;
  panel.open((): View => {
    const i = r.stops.indexOf(s), can = ordersAt(sim, s.at), rows: Row[] = [], b = typeof s.at === 'number' ? sim.bizAt(s.at) : undefined, name = stopName(sim, s.at);
    if (b && b.faction <= 0 && !sim.canDeal(b)) rows.push({ p: `${sim.state.people[b.owner].first} will not deal with you yet. Win their trust, or the driver leaves with nothing.` });
    if (b && b.faction > 0) rows.push({ p: 'This place answers to a rival. Nobody will deal here.' });
    rows.push({ h: 'Orders', tone: 'goal', n: s.orders.length }); at = Math.min(at, s.orders.length - 1);
    s.orders.forEach((o, k) => rows.push({ label: `${k + 1}. ${says(o)}`, on: k === at, run: () => { at = k; } }));
    const o = s.orders[at];
    if (o) {
      const rules = RULES[o.do], goods = o.do === 'sell' && b ? (Object.keys(BIZ[sim.kind(b)].buys) as Item[]) : o.do === 'buy' && b ? BIZ[sim.kind(b)].sells : o.do === 'load' ? ITEM_KEYS.filter(k => k === o.item || (b && b.store[k] > 0) || PRODUCTS.includes(k) && sim.state.furn.some(f => f.lot === s.at && FURN[f.kind].recipe?.out[k])) : o.do === 'unload' ? ITEM_KEYS.filter(k => k === o.item || k !== 'parcel' && k !== 'ride' && r.stops.some(q => q.orders.some(z => z.item === k)) || sim.state.furn.some(f => f.lot === s.at && FURN[f.kind].recipe?.needs[k])) : [];
      if (rules) rows.push({ h: 'How much', tone: 'cash' }, { row: rules.map(([rule, label]) => ({ label, on: o.rule === rule, run: () => { o.rule = rule; if (rule !== 'all' && !o.n) o.n = 20; } })) });
      if (rules && o.rule !== 'all') rows.push({ row: AMOUNTS.map(n => ({ label: String(n), on: o.n === n, run: () => { o.n = n; } })) });
      if (o.do === 'house') rows.push({ h: 'How much', tone: 'cash' }, { row: BANKS.map(n => ({ label: money(n), on: o.n === n, run: () => { o.n = n; } })) }, { p: 'The driver fills it up from the cash in the van, or brings out what is over.' });
      if (goods.length) rows.push({ h: 'Which goods', tone: 'bank' }, { label: o.do === 'load' ? 'Everything for sale, keeping what the machines need' : o.do === 'sell' ? 'Whatever they want' : o.do === 'buy' && goods.some(k => MATERIALS.includes(k)) ? 'Everything but building materials' : 'Everything', on: !o.item, run: () => { o.item = null; } }, ...goods.map((k): Action => ({ icon: k, label: ITEMS[k].name, on: o.item === k, note: o.do === 'sell' && b ? `${money(sim.price(b, k) * ROUTES.share)} each · wants ${b.demand[k] ?? 0}` : o.do === 'buy' && b ? `${money(sim.shelfPrice(b, k))} each · ${b.stock[k] ?? 0} in stock` : b ? `${b.store[k]} here` : undefined, run: () => { o.item = k; } })));
      rows.push({ row: [{ label: 'Do it sooner', off: at < 1, run: () => { s.orders.splice(at - 1, 0, ...s.orders.splice(at, 1)); at--; } }, { label: 'Drop this order', tone: 'bad', run: () => { s.orders.splice(at, 1); } }] });
    }
    rows.push({ h: 'Add an order', tone: 'you' }, ...can.map((d): Action => ({ label: LABEL[d], off: s.orders.length >= 6, note: { settle: `Keeps ${money(r.float)} for buying`, wash: b && sim.kind(b) === 'bank' ? 'Up to what the bank takes in a day' : 'Through the books here', repair: 'Only when it needs it', collect: 'Or leave them cash if they are short' }[d as string], run: () => { s.orders.push(order(d, null, 'all', d === 'house' ? 1000 : 0)); at = s.orders.length - 1; } })));
    rows.push({ h: 'This stop', tone: 'plain' }, ...(s.last ? [{ p: `Last time: ${s.last}.` }] : []), { row: [{ label: 'Earlier', off: i < 1, run: () => editStops(sim, r, q => { q.splice(i - 1, 0, ...q.splice(i, 1)); }) }, { label: 'Later', off: i >= r.stops.length - 1, run: () => editStops(sim, r, q => { q.splice(i + 1, 0, ...q.splice(i, 1)); }) }] },
      { label: 'Skip it for now', on: !!s.off, run: () => editStops(sim, r, () => { s.off = !s.off; }) }, { label: 'Remove this stop', tone: 'bad', run: () => { editStops(sim, r, q => { q.splice(i, 1); }); openRoute(g, panel, r.id, `${name} is off the route.`); } }, { label: `Back to ${r.name}`, main: true, run: () => openRoute(g, panel, r.id) });
    return { title: name, tone: 'goal', sub: `Stop ${i + 1} of ${r.stops.length} on ${r.name}`, rows };
  });
}

/** The fleet and the routes, on the Empire page. */
function empire(g: Game, panel: Panel): Row[] {
  const { sim } = g, H = haul(sim), p = parking(sim), all = sim.state.x.unlocks.all, rows: Row[] = [];
  const c = g.lastCar, offer = !!c && !c.bought && c.crew === undefined && !g.driving && !!FLEET[c.kind] && Math.hypot(c.x - g.player.x, c.z - g.player.z) < 25;
  // Routes need a vehicle, and the first one comes from a garage or from a car left right here.
  const routes = all || H.vans.length > 0 || H.list.length > 0;
  if (routes) rows.push({ h: 'Routes', tone: 'goal', n: H.list.length });
  if (routes && !H.list.length) rows.push({ tip: H.vans.length ? 'Plan a round and one of your crew will drive it: load, sell, buy, pay in, repair.' : 'Crew with a car or a van can drive rounds you plan. Garages and chop shops sell them for cash.' });
  for (const r of H.list) { const v = running(sim, r); rows.push({ label: r.name, tone: v ? 'cash' : undefined, note: `${v ? doing(sim, v) : 'Not running'} · ${plural(r.stops.length, 'stop')} · ${money(r.today)} today`, run: () => openRoute(g, panel, r.id) }); }
  if (routes) rows.push({ label: 'Plan a new route', off: H.list.length >= 12, run: () => openRoute(g, panel, newRoute(sim).id) });
  if (all || H.vans.length || offer) rows.push({ h: 'Crew vehicles', tone: 'you', n: H.vans.length }, { meters: [{ label: 'Cars', n: p.usedCars, of: p.cars, value: `${p.usedCars} / ${p.cars}` }, { label: 'Vans', n: p.usedBig, of: p.big, value: `${p.usedBig} / ${p.big}` }] }, { tip: 'One car for each of the crew. Garages, chop shops, lock-ups, warehouses and the corner by the rail station give more van parking.' });
  for (const v of H.vans) rows.push({ icon: 'car', label: cap(vanName(v)), tone: v.wear >= 1 ? 'bad' : undefined, note: `${doing(sim, v)} · ${v.driver < 0 ? 'no driver' : sim.state.people[v.driver].first} · ${load(v)} / ${FLEET[v.kind].room} · ${shape(v)}`, run: () => openVan(g, panel, v.id) });
  if (c && offer) rows.push({ label: `Give the crew the stolen ${vanName(c.kind)}`, note: noSpace(sim, c.kind) ?? 'Pulled over more often until it is resprayed', off: !!noSpace(sim, c.kind), run: () => {
    const a = keepStolen(sim, c); if (!a.ok) return a; const v = H.vans[H.vans.length - 1];
    for (const t of sim.state.trunk) if (t.item && roomIn(v) >= t.n) v.cargo[t.item] = (v.cargo[t.item] ?? 0) + t.n; else sim.state.crates.push({ ...t, id: sim.state.nextId++, x: c.x + Math.cos(c.yaw) * 1.8, y: 0.3, z: c.z - Math.sin(c.yaw) * 1.8 }); sim.state.trunk = [];
    c.crew = v.id; g.lastCar = null; return a; } });
  return rows;
}
/** Everything a garage or chop shop does for the crew's vehicles. */
function garage(g: Game, b: Parameters<typeof forecourt>[1]): Row[] {
  const { sim } = g, k = sim.kind(b); if ((k !== 'garage' && k !== 'chop') || b.faction > 0) return [];
  const cash = sim.state.dirty, share = mendsFor(sim, b), q = lotPoint(g.city.lots[lotOf(b.lot)], -4), here = haul(sim).vans.filter(v => !v.run && !v.taken && Math.hypot(v.x - q.x, v.z - q.z) < 26), rows: Row[] = [{ h: k === 'chop' ? 'Used vehicles for the crew' : 'Vehicles for the crew', tone: 'you', n: 'Paid in cash' }];
  for (const o of forecourt(sim, b)) { const full = noSpace(sim, o.kind); rows.push({ icon: 'car', label: cap(vanName(o.kind)), note: full ?? `${money(o.cost)} · room for ${FLEET[o.kind].room}${FLEET[o.kind].big ? ' · needs van parking' : ''}${o.wear ? ` · ${Math.round((1 - o.wear) * 100)}% condition` : ''}`, off: !!full || cash < o.cost, run: () => buyVan(sim, b, o.kind) }); }
  for (const v of here) {
    rows.push({ h: `Your ${vanName(v)} outside`, tone: 'goal', n: `${Math.round((1 - v.wear) * 100)}%` }, ...harmRows(v.wear, v.harm));
    if (v.wear > 0.02) rows.push({ label: 'Repair it', note: share === null ? "They won't work for you" : money(mendCost(v, share)), off: share === null || cash < mendCost(v, share), run: () => mendAt(sim, b, v) });
    if (v.hot) rows.push({ label: 'Respray it and change the plates', note: `${money(ROUTES.respray)} · the police stop looking for it`, off: cash < ROUTES.respray, run: () => respray(sim, v) });
    rows.push({ label: 'Sell it', note: load(v) || v.cash >= 1 ? 'Empty it first' : money(sellPrice(sim, b, v)), off: load(v) > 0 || v.cash >= 1, run: () => sellVan(sim, b, v) });
  }
  return rows;
}

/** Rounds you plan stop by stop, and the cars and vans that drive them. */
export const routesScreen: Screen = {
  page: { Empire: empire },
  shop(g, b, _, panel) {
    const { sim } = g, rows = garage(g, b); if (!ordersAt(sim, b.lot).length || b.faction > 0) return rows;
    const list = haul(sim).list.filter(r => !r.stops.some(s => s.at === b.lot)); if (list.length) rows.push({ h: 'Delivery routes', tone: 'goal' }, ...list.slice(0, 4).map((r): Action => ({ label: `Put this place on ${r.name}`, note: plural(r.stops.length, 'stop'), run: () => { const a = addStop(sim, r, b.lot); if (a.ok) openRoute(g, panel, r.id, a.text); return a; } })));
    return rows;
  },
  crew(g, p: Person, panel) {
    const { sim } = g, v = vanOf(sim, p), r = routeOf(sim, p), free = haul(sim).vans.filter(q => q.driver < 0), rows: Row[] = [{ h: 'Behind the wheel', tone: 'you' }];
    if (v) rows.push({ icon: 'car', label: `Drives the ${vanName(v)}`, note: doing(sim, v), run: () => openVan(g, panel, v.id) }); else if (!free.length) rows.push({ p: 'No vehicle. Garages and chop shops sell them.' });
    else rows.push(...free.map((q): Action => ({ icon: 'car', label: `Give them the ${vanName(q)}`, note: `room for ${FLEET[q.kind].room} · ${shape(q)}`, run: () => giveKeys(sim, q, p) })));
    if (r) rows.push({ label: `Drives ${r.name}`, note: plural(r.stops.length, 'stop'), run: () => openRoute(g, panel, r.id) }); else if (v) rows.push({ label: 'Plan a route for them', run: () => { const q = newRoute(sim); q.driver = p.id; openRoute(g, panel, q.id); } });
    if (v && !r) rows.push({ p: 'As a runner with a car they carry half as much again.' });
    return rows;
  },
};
