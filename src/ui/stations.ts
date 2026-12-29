/**
 * The new Places page: every working part of one of your places as a station, with a colour, a word or two of status,
 * up to six facts and what can be done about it from here. Red is bad, yellow wants watching, blue is steady and green is
 * ready or good. No DOM in here, so it is tested on its own.
 */
import type { Game } from '../game/game';
import { BIZ, FURN, ITEMS, type FurnKind, type Item } from '../sim/data';
import { money, type Biz, type Furn, type Person } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import { dirtAt, dirtOf, dirtWord, setCleaner, cleaningPlace, DIRT } from '../sim/dirt';
import { pestsAt, sendPestControl } from '../sim/pests';
import { HACK, addAntivirus, avBill, avLevel, hackRisk, installed, riskText } from '../sim/hacking';
import { slotsUsed } from '../sim/hardware';
import { cooling } from '../sim/online';
import { hazardOf, playerInside, threats } from '../sim/risks';
import { onFloor, safeCash, safesIn } from '../sim/cash';
import { rackRoom, bookPace } from '../sim/upgrades';
import { drawOf } from '../sim/power';
import { denAt, managerOf, running, tablesIn, whyShut } from '../sim/gambling';
import { clubLots, hallAt, inStock, whyQuiet } from '../sim/clubs';
import { galleryAt, isGallery } from '../sim/art';
import { waitingAt, type Venue } from '../sim/talent';
import { askPrice, auctionWait, carName, driveFee, driverNote, freeAt, holdAuction, isWarehouse, listCar, sellStored, storedAt, takesCar } from '../sim/carstore';
import { bringOut, sendAway } from '../game/carstore';
import { me } from '../sim/needs';
import { resale } from '../sim/racing';
import { upkeepOf, accountOf, troubleOf } from '../sim/lease';
import { frontAt, tillOf } from '../sim/fronts';
import { onDuty, roomForCrew } from '../sim/posts';
import { perDay } from '../sim/tally';
import { unitOf } from '../world/interior';
import { troubleTone, report } from './crew';
import { openHouse } from './gambling';
import { openClub } from './clubs';
import { openGallery } from './art';
import { openSpot } from './talent';
import { openBench } from './upgrades';
import { openBoard } from './board';
import type { Action, Panel } from './panel';

export type Level = 'bad' | 'bank' | 'you' | 'cash';
const RANK: Record<Level, number> = { bad: 0, bank: 1, you: 2, cash: 3 };import { openSplit, splitPlaces } from './shine';

/** One fact in the inspector. `of` draws it as a bar. */
export interface Fact { label: string; value: string; tone: Level; n?: number; of?: number }
export interface Station { id: string; emoji: string; name: string; status: string; tone: Level; facts: Fact[]; acts: Action[] }
export interface Doors { crewCard(p: Person): void; computer(f: Furn): void }

/** Whether the player is standing in the place, which is what running it in person takes. */
export function isHere(g: Game, lot: number) { const p = g.player; return g.roomAt(p.x, p.z, p.y)?.lot === lot; }
export function markPlace(g: Game, lot: number) { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label: g.sim.lotName(lot) }; return 'Marked on your map.'; }
export const marked = (g: Game, lot: number) => { const w = g.waypoint, p = lotPoint(g.city.lots[lotOf(lot)], 0); return !!w && Math.hypot(w.x - p.x, w.z - p.z) < 1; };

/** Running it takes being there, as it always has. From anywhere else the button points the way. */
function inPerson(g: Game, lot: number, label: string, run: () => void): Action {
  return isHere(g, lot) ? { label: `${label} →`, main: true, run: () => { run(); } } : { label: 'Mark on map', note: `${label} there`, run: () => markPlace(g, lot) };
}
/** The nearest open shop that has this to sell. */
function supplier(g: Game, item: Item): Biz | undefined {
  const { sim } = g, p = g.player, far = (b: Biz) => { const q = lotPoint(g.city.lots[lotOf(b.lot)], 0); return Math.hypot(q.x - p.x, q.z - p.z); };
  return sim.state.biz.filter(b => b.faction <= 0 && b.status !== 'shut' && BIZ[sim.kind(b)].sells.includes(item) && sim.spare(b, item) >= 1).sort((a, b) => far(a) - far(b))[0];
}
function orderAct(g: Game, k: FurnKind, lot: number): Action {
  return { label: `Order ${FURN[k].name.toLowerCase()}`, note: money(FURN[k].cost), off: g.sim.state.dirty < FURN[k].cost, run: () => g.sim.order(k, lot) };
}
const share = (n: number, of: number) => `${n} / ${of}`;

export function stations(g: Game, panel: Panel, b: Biz, doors: Doors): Station[] {
  const { sim } = g, lot = b.lot, s = sim.state, here = s.furn.filter(f => f.lot === lot), out: Station[] = [];
  const of = (k: FurnKind) => here.filter(f => f.kind === k), open = threats(sim, b), crew = sim.crew().filter(p => p.post === lot);
  const add = (id: string, emoji: string, name: string, facts: Fact[], status: [Level, string], acts: Action[] = []) => {
    // The worst fact names the station, unless it has nothing to say.
    out.push({ id, emoji, name, status: status[1], tone: status[0], facts: [...facts].sort((x, y) => RANK[x.tone] - RANK[y.tone]).slice(0, 6), acts: acts.slice(0, 3) });
  };
  /** The first of these that applies, worst first. */
  const pick = (...list: ([Level, string] | false | null | undefined | '')[]) => (list.filter(Boolean) as [Level, string][]).sort((x, y) => RANK[x[0]] - RANK[y[0]])[0];

  const trouble = troubleOf(sim, lot);
  if (sim.offline(b)) add('door', '🚪', 'Front door', [{ label: 'Closed', value: trouble ?? 'Smashed up', tone: 'bad' }], ['bad', trouble ? 'Shut off' : 'Smashed up'], [inPerson(g, lot, 'See to it', () => markPlace(g, lot))]);

  // Machines, one station to a kind.
  for (const k of [...new Set(here.map(f => f.kind))].filter(k => FURN[k].recipe || FURN[k].runs)) {
    const list = of(k), def = FURN[k], r = def.recipe, n = list.length;
    const busy = list.filter(f => f.left > 0).length, ready = list.filter(f => f.done > 0).length, full = list.filter(f => f.done >= 3).length, mold = list.filter(f => f.mold).length;
    const needs = r ? (Object.keys(r.needs) as Item[]).map(i => ({ i, have: Math.floor(b.store[i] + list.reduce((a, f) => a + (f.load[i] ?? 0), 0)), need: r.needs[i]! })) : [];
    const short = busy + ready < n ? needs.filter(q => q.have < q.need) : [], hz = hazardOf(k), bare = hz && open.find(t => t.risk === hz.risk && !t.covered);
    const heat = def.runs ? cooling(sim, lot) : null, pests = k === 'planter' && !!pestsAt(sim, lot);
    const facts: Fact[] = [{ label: def.runs ? 'Machines' : 'Running', value: def.runs ? String(n) : share(busy, n), n: def.runs ? n : busy, of: n, tone: 'you' }];
    if (ready) facts.push({ label: 'Ready to empty', value: String(ready), tone: 'cash' });
    if (mold) facts.push({ label: 'Mold', value: String(mold), tone: 'bad' });
    if (pests) facts.push({ label: 'Pests', value: 'Eating the plants', tone: 'bad' });
    for (const q of needs) facts.push({ label: ITEMS[q.i].name, value: `${q.have} in stock`, tone: q.have < q.need && short.length ? 'bank' : 'you' });
    if (heat && heat.pace < 1) facts.push({ label: 'Cooling', value: `${Math.round(heat.pace * 100)}% speed`, n: heat.pace, of: 1, tone: 'bad' });
    if (bare) facts.push({ label: 'Risk', value: bare.risk, tone: 'bank' });
    if (drawOf(k)) facts.push({ label: 'Power', value: `${drawOf(k) * n} kW`, tone: 'you' });
    const acts: Action[] = [];
    if (short.length) { const shop = supplier(g, short[0].i); if (shop) acts.push({ label: `Mark ${ITEMS[short[0].i].name.toLowerCase()} shop`, note: sim.lotName(shop.lot), run: () => markPlace(g, shop.lot) }); }
    if (bare && hz) acts.push(orderAct(g, hz.guard[0], lot));
    if (!isHere(g, lot)) acts.push({ label: 'Mark on map', run: () => markPlace(g, lot) });
    if (k === 'still' && splitPlaces(sim).includes(b)) acts.unshift({ label: 'Share out the run', run: () => { openSplit(g, panel, lot); } });
    add(`m-${k}`, k === 'planter' ? '🌱' : def.runs ? '💽' : '⚙️', n > 1 ? `${def.name} ×${n}` : def.name, facts,
      pick(heat && heat.pace < 1 && ['bad', 'Overheating'], mold > 0 && ['bad', 'Mold'], pests && ['bad', 'Pests'], short.length > 0 && ['bank', `Low ${ITEMS[short[0].i].name.toLowerCase()}`], full > 0 && ['bank', 'Full up'], !!bare && ['bank', 'At risk'], ready > 0 && ['cash', 'Ready'], busy > 0 || def.runs ? ['you', 'Working'] : ['you', 'Idle'])!, acts);
  }

  const pcs = of('computer');
  pcs.forEach((pc, i) => {
    const risk = hackRisk(sim, pc), av = avLevel(pc), alert = !!s.x.hacking.unseen[pc.id], heat = cooling(sim, lot), slots = slotsUsed(sim, pc.id);
    const bare = !installed(sim, 'virus');
    let facts: Fact[] = [{ label: 'Hack risk a day', value: riskText(risk), n: risk, of: HACK.most, tone: risk >= 0.08 ? 'bad' : 'you' }, { label: 'Anti-virus', value: av ? `Level ${av}` : 'None', tone: av ? 'you' : 'bank' }, { label: 'Slots', value: `${slots} used`, tone: 'you' }];
    if (alert) facts.push({ label: 'Alert', value: 'Break-in', tone: 'bad' });
    if (heat.pace < 1) facts.push({ label: 'Cooling', value: `${Math.round(heat.pace * 100)}% speed`, n: heat.pace, of: 1, tone: 'bad' });
    if (bare) facts = facts.filter(x => x.label === 'Slots' || x.label === 'Cooling');
    add(`pc-${pc.id}`, '🖥️', pcs.length > 1 ? `Computer ${i + 1}` : 'Computer', facts, pick(alert && ['bad', 'Break-in'], heat.pace < 1 && ['bad', 'Overheating'], !av && !bare && ['bank', 'No anti-virus'], ['you', bare ? 'Ready' : 'Secure'])!,
      [inPerson(g, lot, 'Open desktop', () => doors.computer(pc)), ...(!bare && av < HACK.av.levels ? [{ label: '+1 Anti-virus', note: `${money(HACK.av.fee)} a day`, run: () => addAntivirus(sim, pc.id) }] : [])]);
  });

  const room = Math.floor(here.reduce((n, f) => n + (FURN[f.kind].stores ?? 0), 0) * rackRoom(sim, lot));
  if (room) {
    const goods = (Object.keys(ITEMS) as Item[]).filter(k => b.store[k] >= 1).sort((x, y) => b.store[y] - b.store[x]), held = goods.reduce((n, k) => n + Math.floor(b.store[k]), 0);
    add('rack', '📦', 'Storage', [{ label: 'Space used', value: share(held, room), n: held, of: room, tone: held >= room ? 'bank' : 'you' }, ...goods.slice(0, 5).map(k => ({ label: ITEMS[k].name, value: String(Math.floor(b.store[k])), tone: 'you' as Level }))],
      pick(held >= room && ['bank', 'Full'], !held && ['you', 'Empty'], ['cash', 'Stocked'])!, isHere(g, lot) ? [] : [{ label: 'Mark on map', run: () => markPlace(g, lot) }]);
  }

  const safe = safeCash(sim, lot), floor = onFloor(sim, lot), loose = floor;
  if (safe + loose >= 1 || safesIn(sim, lot)) {
    const facts: Fact[] = [];
    if (floor) facts.push({ label: 'In duffels', value: money(floor), tone: 'bank' });
    facts.push({ label: 'In safes', value: money(safe), tone: 'you' }, { label: 'Safes', value: String(safesIn(sim, lot)), tone: 'you' });
    add('cash', '💰', 'Cash', facts, pick(loose >= 1 && ['bank', 'Cash left out'], safe >= 1 ? ['cash', 'Locked up'] : ['you', 'Empty safe'])!,
      [...(!safesIn(sim, lot) ? [orderAct(g, 'safe', lot)] : []), ...(isHere(g, lot) ? [] : [{ label: 'Mark on map', run: () => markPlace(g, lot) }])]);
  }

  const dirt = Math.round(dirtAt(sim, lot)), cleaners = crew.filter(p => cleaningPlace(sim, p) === lot);
  if (dirt >= 10 || cleaners.length || (dirtOf(sim).seen && here.length)) {
    const spare = crew.find(p => p.crew !== 'idle' && cleaningPlace(sim, p) === null);
    add('dirt', '🧹', 'Floor', [{ label: 'Dirt', value: `${dirt}%`, n: dirt, of: 100, tone: dirt >= DIRT.filthy ? 'bad' : dirt >= DIRT.warnAt ? 'bank' : 'cash' }, { label: 'Cleaner', value: cleaners.map(p => p.first).join(', ') || 'Nobody', tone: cleaners.length || dirt < DIRT.warnAt ? 'you' : 'bank' }],
      dirt >= DIRT.warnAt ? [dirt >= DIRT.filthy ? 'bad' : 'bank', dirtWord(dirt)] : ['cash', dirtWord(dirt)],
      [...(spare && !cleaners.length ? [{ label: `Have ${spare.first} clean`, run: () => setCleaner(sim, spare, lot) }] : []), ...(isHere(g, lot) ? [] : [{ label: 'Mark on map', run: () => markPlace(g, lot) }])]);
  }

  const bugs = pestsAt(sim, lot);
  if (bugs) {
    const hands = crew.filter(p => p.crew !== 'idle').slice(0, 2);
    add('pests', '🐀', 'Pests', [...(bugs.rats ? [{ label: 'Rats', value: String(bugs.rats), tone: 'bad' as Level }] : []), ...(bugs.bugs ? [{ label: 'Roaches', value: String(bugs.bugs), tone: 'bad' as Level }] : []), { label: 'Spray on you', value: String(s.bag.bugspray), tone: s.bag.bugspray ? 'you' : 'bank' }],
      ['bad', bugs.rats ? 'Rats' : 'Roaches'], [...hands.map(p => ({ label: `Send ${p.first}`, run: () => sendPestControl(sim, p, lot) })), { label: 'Mark on map', run: () => markPlace(g, lot) }]);
  }

  const bare = open.filter(t => !t.covered), cameras = of('camera').length, watch = onDuty(sim, lot).filter(p => p.crew === 'guard').length, present = playerInside(sim, lot);
  if (here.length || bare.length) {
    add('security', '🚨', 'Security', [
      { label: 'Cameras', value: String(cameras), tone: 'you' },
      { label: 'Guards on', value: String(watch), tone: 'you' },
      ...(present ? [{ label: 'Presence', value: 'You (here)', tone: 'you' as Level }] : []),
      ...bare.map(t => ({ label: t.risk, value: t.fix, tone: 'bank' as Level })),
      ...(open.length > bare.length ? [{ label: 'Covered', value: `${open.length - bare.length} of ${open.length}`, tone: 'cash' as Level }] : []),
    ], bare.length ? ['bank', !cameras && !watch && !present ? 'Unwatched' : 'At risk'] : !cameras && !watch && present ? ['you', 'You are here'] : ['cash', 'Covered'], [...(!cameras ? [orderAct(g, 'camera', lot)] : [])]);
  }

  if (crew.length) {
    const hurt = crew.filter(p => troubleTone(sim, p).tone), over = onDuty(sim, lot).length > roomForCrew(sim, b);
    add('crew', '👥', crew.length > 1 ? 'Crew' : crew[0].first, [...crew.map(p => { const t = troubleTone(sim, p).tone; return { label: sim.name(p), value: report(sim, p).split(',')[0], tone: (t === 'bad' ? 'bad' : t ? 'bank' : 'you') as Level }; }), ...(over ? [{ label: 'Crowded', value: share(onDuty(sim, lot).length, roomForCrew(sim, b)), tone: 'bank' as Level }] : [])],
      pick(hurt.some(p => troubleTone(sim, p).tone === 'bad') && ['bad', 'Trouble'], hurt.length > 0 && ['bank', 'Trouble'], over && ['bank', 'Crowded'], ['you', 'Posted'])!,
      [...crew].sort((x, y) => +!!troubleTone(sim, y).tone - +!!troubleTone(sim, x).tone).slice(0, 3).map(p => ({ label: `${p.first} →`, run: () => { doors.crewCard(p); } })));
  }

  if (tablesIn(sim, lot).length) {
    const d = denAt(sim, lot), why = whyShut(sim, lot), m = managerOf(sim, lot);
    add('house', '🃏', 'Gambling house', [{ label: 'Bank', value: money(d.bank), tone: d.bank < 1 ? 'bad' : 'you' }, { label: 'Doors', value: why ?? 'Open', tone: why ? 'you' : 'cash' }, { label: 'Tables running', value: share(running(sim, lot).length, tablesIn(sim, lot).length), tone: 'you' }, { label: 'Playing', value: String(d.crowd), tone: 'you' }, { label: 'Manager', value: m ? m.first : 'Nobody', tone: 'you' }],
      pick(d.bank < 1 && ['bad', 'Bank empty'], !why ? ['cash', 'Open'] : ['you', 'Closed'])!, [inPerson(g, lot, 'Open house', () => openHouse(g, panel, lot))]);
  }
  if (clubLots(sim).includes(lot)) {
    const h = hallAt(sim, lot), why = whyQuiet(sim, lot), stock = inStock(sim, lot);
    add('club', '🍸', 'Club', [{ label: 'Doors', value: why ?? 'Serving', tone: why === 'Shut down' ? 'bad' : why ? 'you' : 'cash' }, { label: 'On the menu', value: stock.map(k => ITEMS[k].name).join(', ') || 'Nothing', tone: stock.length ? 'you' : 'bank' }, ...(h.till ? [{ label: 'In the till', value: money(h.till), tone: 'cash' as Level }] : [])],
      pick(why === 'Shut down' && ['bad', 'Shut down'], !stock.length && ['bank', 'No stock'], !why ? ['cash', 'Serving'] : ['you', 'Closed'])!, [inPerson(g, lot, 'Open club', () => openClub(g, panel, lot))]);
  }
  if (isGallery(sim, lot) && (of('housebar').length || galleryAt(sim, lot).pieces.length)) {
    const a = galleryAt(sim, lot);
    add('gallery', '🎨', 'Gallery', [{ label: 'Works', value: String(a.pieces.length), tone: 'you' }, { label: 'Guests', value: String(a.guests), tone: 'you' }, { label: 'Took', value: money(a.made), tone: 'cash' }], a.open ? ['cash', 'Open'] : ['you', 'Closed'], [inPerson(g, lot, 'Open gallery', () => openGallery(g, panel, lot))]);
  }
  for (const v of [...new Set(here.map(f => FURN[f.kind].hang?.at).filter(Boolean))] as Venue[]) {
    const waiting = waitingAt(sim, lot, v).length;
    add(`spot-${v}`, '🎱', v === 'hall' ? 'Pool hall' : 'Gaming den', [{ label: 'Looking for work', value: String(waiting), tone: waiting ? 'cash' : 'you' }], waiting ? ['cash', 'Waiting'] : ['you', 'Quiet'], [inPerson(g, lot, 'Open', () => openSpot(g, panel, lot, v))]);
  }
  if (of('workbench').length) add('bench', '🛠️', 'Workbench', [{ label: 'Benches', value: String(of('workbench').length), tone: 'you' }], ['you', 'Ready'], [inPerson(g, lot, 'Open bench', () => openBench(g, panel, lot))]);
  if (of('corkboard').length) add('board', '📌', 'Murder board', [{ label: 'Files', value: String(s.x.nemesis.files.filter(f => !f.dead && f.seen).length), tone: 'you' }], ['you', 'Up'], [inPerson(g, lot, 'Open board', () => openBoard(g, panel))]);
  const cars = storedAt(sim, lot), cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  const short = sim.state.dirty < driveFee(sim), ride = me(sim).ride;
  for (const c of cars) {
    const name = carName(c), cond = Math.round((1 - c.damage) * 100);
    const facts: Fact[] = [
      { label: 'Condition', value: `${cond}%`, n: 1 - c.damage, of: 1, tone: c.damage > 0.35 ? 'bad' : 'cash' },
      { label: 'Value', value: money(resale(c)), tone: 'you' },
      ...(c.ask ? [{ label: 'Listed', value: money(askPrice(c)), tone: 'cash' as Level }] : []),
    ];
    const acts: Action[] = [
      { label: `Bring the ${name} round`, off: short, note: driverNote(sim), run: () => bringOut(g, c.id) },
      { label: c.ask === 1 ? 'Fair ✓' : 'List fair', run: () => listCar(sim, c.id, 1) },
      { label: c.ask === 1.15 ? '+15% ✓' : 'List +15%', run: () => listCar(sim, c.id, 1.15) },
      { label: c.ask === 1.3 ? '+30% ✓' : 'List +30%', run: () => listCar(sim, c.id, 1.3) },
      ...(c.ask ? [{ label: 'Take off sale', run: () => listCar(sim, c.id, 0) }] : []),
      { label: `Quick-sell · ${money(resale(c))}`, tone: 'bad', run: () => sellStored(sim, c.id) },
    ];
    add(`car-${c.id}`, '🚗', cap(name), facts, c.ask ? ['cash', `Listed ${money(askPrice(c))}`] : ['you', 'Parked'], acts);
  }
  if (takesCar(sim, lot)) {
    const free = freeAt(sim, lot).length, wait = isWarehouse(sim, lot) ? auctionWait(sim, lot) : -1;
    const acts: Action[] = [
      ...(ride && free > 0 ? [{ label: `Put your ${carName(ride)} away here`, off: short, note: `${driverNote(sim)} · ${free} bays free`, run: () => sendAway(g, lot) }] : []),
      ...(isWarehouse(sim, lot) && cars.length > 0 ? [{ label: 'Hold private car auction', main: wait === 0, off: wait > 0, note: wait > 0 ? `Next auction in ${wait}d` : `Private buyers bid 10–35% above market`, run: () => holdAuction(sim, lot) }] : []),
    ];
    if (acts.length) {
      add('carbay', '🔧', isWarehouse(sim, lot) ? 'Car bay & auction' : 'Car bay',
        [{ label: 'Parked', value: `${cars.length}`, tone: 'you' }, { label: 'Free bays', value: String(free), tone: free ? 'cash' : 'bank' }],
        isWarehouse(sim, lot) && cars.length > 0 && wait === 0 ? ['cash', 'Auction ready'] : ['you', free ? 'Open' : 'Full'], acts);
    }
  }

  if (b.status === 'front' || (b.status === 'owned' && sim.kind(b) !== 'home' && !unitOf(sim.city, lot))) {
    const env = Math.floor(tillOf(sim, lot)), grown = frontAt(sim, lot)?.grown.length ?? 0;
    add('counter', '🧼', b.status === 'front' ? 'Front' : 'Counter', [
      ...(env > 0 ? [{ label: 'Envelopes', value: money(env), tone: 'cash' as Level }] : []),
      ...(b.status === 'front' ? [{ label: 'Pays a day', value: money(sim.protection(b)), tone: 'cash' as Level }, { label: 'Corners held', value: String(grown + 1), tone: 'you' as Level }] : [{ label: 'Washing', value: money(b.wash), tone: 'you' as Level }, { label: 'Washes a day', value: money(BIZ[sim.kind(b)].launder * bookPace(sim, lot)), tone: 'you' as Level }])],
      env > 0 ? ['cash', 'Envelopes'] : b.wash >= 1 ? ['you', 'Washing'] : ['you', 'Open'], [{ label: 'Mark on map', run: () => markPlace(g, lot) }]);
  }
  return out.sort((x, y) => RANK[x.tone] - RANK[y.tone]);
}

/** What a day brings in and costs at one place, as things stand. */
export function dayAt(g: Game, b: Biz) {
  const { sim } = g, lot = b.lot, d = perDay(sim, lot);
  let income = d.money + d.cash, spent = sim.crew().filter(p => p.post === lot).reduce((n, p) => n + sim.wage(p), 0);
  if (!sim.offline(b)) { if (b.status === 'owned') income += Math.round(BIZ[sim.kind(b)].income * sim.footfall(b) * sim.bend('income', undefined, lot)); if (b.status === 'front') income += sim.protection(b); }
  if (unitOf(sim.city, lot)) spent += accountOf(sim, lot)?.rent ?? upkeepOf(sim, lot);
  if (avBill(sim)) spent += sim.state.furn.filter(f => f.lot === lot && f.kind === 'computer').reduce((n, f) => n + (f.subs ?? 0) * HACK.av.fee, 0);
  return { income: Math.round(income), spent: Math.round(spent), net: Math.round(income - spent) };
}
