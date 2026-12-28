/**
 * The car lots in the street: the cars in their bays and in front of the body shops, who minds them, looking one over,
 * the test drive, the sale and anybody who takes one without paying. The rules are in src/sim/carlots.ts.
 */
import { money } from '../core/money';
import { LOTS, asking, billTestDamage, buy, buyForCrew, forSale, lotFrozenDays, lotsSell, noBuy, offerAt, open, placeName, stock, stolenFrom, of, type Offer, type Place } from '../sim/carlots';
import { me } from '../sim/needs';
import { of as dealt, owns, paper, putUp, sellCar, site, takeOut, lotName, type Buyer, type Unit } from '../sim/dealing';
import type { Result } from '../sim/sim';
import { groundHeight, lotFrame, lotOf, SIDEWALK } from '../world/city';
import { PLATFORM, bayPoint, baysOf, carLotsOf, frameOf, officeOf, onCarLot, turnOf, type CarLot } from '../world/carlots';
import type { Actor } from './actors';
import { SPECS, type CarKind } from './carPhysics';
import { say } from './chatter';
import { breakIn, enterCar, leaveCar } from './drive';
import type { Play } from './features';
import type { Game } from './game';
import { paid } from './juice';
import { keepRide } from './needs';
import { unseen } from './schedule';
import type { Car } from './traffic';
import { CLEAN } from '../sim/carworth';
import { fresh } from '../sim/damage';

/** How near a lot comes to life, how long a test drive lasts and how far it may go, and the seconds of grace after being told to turn back. */
export const LOT = { near: 110, shop: 90, drive: 60, far: 220, grace: 20 };
interface Test { key: string; car: Car; t: number; late: number; damage: number; told: number }
interface Live { cars: Map<string, Car>; /** The player's own, on their lot, by number. */ own: Map<number, Car>; wrecks: Map<number, Car[]>; think: number; talk: number; test: Test | null }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, (s = { cars: new Map(), own: new Map(), wrecks: new Map(), think: 0, talk: 3, test: null })); return s; };
const far = (g: Game, x: number, z: number) => Math.hypot(x - g.player.x, z - g.player.z);
const middle = (l: CarLot) => ({ x: (l.x0 + l.x1) / 2, z: (l.z0 + l.z1) / 2 });
export const testing = (g: Game) => live(g).test;

/** Where the cars in front of a body shop stand: at the kerb, either side of the way in. */
export function kerbSpots(g: Game, shop: number) {
  const l = g.city.lots[lotOf(shop)], f = lotFrame(l);
  return [-1, 1].map(s => { const [x, z] = f.at(f.w / 2 + s * 5.6, -(SIDEWALK + 1.3)); return { x, z, yaw: Math.atan2(-f.rx, -f.rz) }; });
}
export const spotFor = (g: Game, o: Offer) => ('lot' in o.place ? bayPoint(carLotsOf(g.city)[o.place.lot], baysOf(carLotsOf(g.city)[o.place.lot])[o.slot]) : kerbSpots(g, o.place.shop)[o.slot % 2]);
/** The car for sale that answers to this key, if it is standing there. */
export const carFor = (g: Game, key: string) => live(g).cars.get(key);
export const offerOf = (g: Game, c: Car): Offer | null => (c.sale ? offerAt(g.sim, c.sale.place, c.sale.slot) : null);

/** Lots near enough to matter, and body shops with anything out. */
function near(g: Game): Place[] {
  const out: Place[] = [];
  carLotsOf(g.city).forEach((l, i) => { const m = middle(l); if (far(g, m.x, m.z) < LOT.near) out.push({ lot: i }); });
  if (lotsSell(g.sim)) for (const b of g.sim.state.biz) if (g.sim.kind(b) === 'garage' && b.status !== 'shut') { const p = kerbSpots(g, b.lot)[0]; if (far(g, p.x, p.z) < LOT.shop) out.push({ shop: b.lot }); }
  return out;
}
function show(g: Game, o: Offer): Car {
  const q = spotFor(g, o);
  // Whatever happened to be left at the kerb there makes room.
  if ('shop' in o.place) g.traffic.cars = g.traffic.cars.filter(c => c.mode !== 'parked' || c.bought || c.stolen || c.open || c.sale || c.crew !== undefined || SPECS[c.kind].pedal || Math.hypot(c.x - q.x, c.z - q.z) > 4.6);
  const c = g.traffic.dress(q.x, q.z, q.yaw, o.color, o.kind as CarKind);
  g.traffic.decor.pop(); g.traffic.cars.push(c);
  c.damage = o.damage; c.rough = o.rough; c.sale = { key: o.key, place: o.place, slot: o.slot };
  g.traffic.look(c, o.harm ? structuredClone(o.harm) : fresh());
  return c;
}
/** The player's own cars, standing in the bays of their lot. */
function own(g: Game, s: Live) {
  const i = site(g.sim), x = dealt(g.sim), l = carLotsOf(g.city)[i];
  const near = !!x.level && !!l && far(g, middle(l).x, middle(l).z) < LOT.near, here = new Set(g.traffic.cars);
  for (const [id, c] of s.own) {
    const u = x.cars.find(q => q.id === id);
    // Broken into and driven off: it stops being stock.
    if (c.stolen) { x.cars = x.cars.filter(q => q !== u); c.unit = undefined; s.own.delete(id); continue; }
    if (near && u && here.has(c)) { if (c.damage !== u.damage) { c.damage = u.damage; g.traffic.look(c, u.harm ? structuredClone(u.harm) : fresh()); } continue; }
    g.traffic.cars = g.traffic.cars.filter(q => q !== c); s.own.delete(id);
  }
  if (!near) return;
  const bays = baysOf(l);
  for (const u of x.cars) {
    if (s.own.has(u.id)) continue;
    const used = new Set([...s.own.values()].map(c => `${c.x.toFixed(1)},${c.z.toFixed(1)}`)), q = bays.map(b => bayPoint(l, b)).find(p => !used.has(`${p.x.toFixed(1)},${p.z.toFixed(1)}`));
    if (q) s.own.set(u.id, stand(g, u, q));
  }
}
function stand(g: Game, u: Unit, q: { x: number; z: number; yaw: number }): Car {
  const c = g.traffic.dress(q.x, q.z, q.yaw, u.color, u.kind);
  g.traffic.decor.pop(); g.traffic.cars.push(c);
  c.damage = u.damage; c.rough = u.rough; c.tune = u.tune; c.unit = u.id;
  g.traffic.look(c, u.harm ? structuredClone(u.harm) : fresh());
  return c;
}
/** The car for the windshield price, if it is one of the player's own. */
export const unitOfCar = (g: Game, c: Car) => (c.unit === undefined ? undefined : dealt(g.sim).cars.find(u => u.id === c.unit));

/** The player's car goes, so the one in the street goes with it. */
function gone(g: Game) { const c = g.traffic.bought(); if (!c) return; g.traffic.cars = g.traffic.cars.filter(q => q !== c); if (g.lastCar === c) g.lastCar = null; }
export function sellRide(g: Game, to: Buyer, bank: boolean): Result {
  if (g.driving?.bought) return { ok: false, text: 'Get out of it first.' };
  keepRide(g); const r = sellCar(g.sim, to, bank); if (r.ok) gone(g); return r;
}
export function putUpRide(g: Game): Result {
  if (g.driving?.bought) return { ok: false, text: 'Get out of it first.' };
  keepRide(g); const r = putUp(g.sim); if (r.ok) { gone(g); live(g).think = 0; } return r;
}
export function takeOutCar(g: Game, id: number): Result {
  if (g.driving) return { ok: false, text: 'One car at a time.' };
  const s = live(g), spot = s.own.get(id); if (!spot) return { ok: false, text: 'Come to the lot for it.' };
  keepRide(g); const old = g.traffic.bought(), last = !g.lastCar || g.lastCar === old, r = takeOut(g.sim, id); if (!r.ok) return r;
  s.own.delete(id); spot.unit = undefined;
  const mine = g.traffic.bring(me(g.sim).ride!, spot); if (last) g.lastCar = mine;
  keepRide(g); s.think = 0; return r;
}
/** A car the player took that is standing on their lot. */
export function stolenOnLot(g: Game): Car | null {
  const c = g.lastCar, l = carLotsOf(g.city)[site(g.sim)];
  return c && l && c !== g.driving && c.stolen && !c.bought && c.crew === undefined && c.mode === 'parked' && g.traffic.cars.includes(c) && !SPECS[c.kind].pedal && c.kind in CLEAN && onCarLot(l, c.x, c.z, 4) ? c : null;
}
export function paperCar(g: Game): Result {
  const c = stolenOnLot(g); if (!c) return { ok: false, text: 'Drive it onto the lot first.' };
  const r = paper(g.sim, c); if (r.ok) { g.traffic.cars = g.traffic.cars.filter(q => q !== c); g.lastCar = null; live(g).think = 0; } return r;
}
export function drop(g: Game): string {
  const f = frameOf(carLotsOf(g.city)[site(g.sim)]), [x, z] = f.at(f.w / 2, f.d - 4.6); g.waypoint = { x, z, label: lotName(g.sim) }; return 'Marked on your map.';
}

/** Stripped shells in the bays the junk lot isn't using. */
function shells(g: Game, s: Live, i: number) {
  const l = carLotsOf(g.city)[i]; if (l.tier !== 0 || s.wrecks.has(i) || owns(g.sim, i)) return;
  // The last bay, and the back corner beside the trailer. The other corner has the pressed cars, see render/carlots.ts.
  const { d } = frameOf(l), corners = [{ u: 2.8, v: d - 4.6, side: 0 as const }];
  s.wrecks.set(i, [...baysOf(l).slice(5), ...corners].map((b, n) => { const q = bayPoint(l, b), c = g.traffic.dress(q.x, q.z, q.yaw + [0.2, 0.35, -0.5][n % 3], 0, 'wreck'); g.traffic.decor.pop(); g.traffic.cars.push(c); return c; }));
}
function cars(g: Game, s: Live) {
  const want = new Map<string, Offer>();
  for (const p of near(g)) { if (!('lot' in p && owns(g.sim, p.lot))) { for (const o of stock(g.sim, p)) want.set(o.key, o); } if ('lot' in p) shells(g, s, p.lot); }
  const here = new Set(g.traffic.cars);
  for (const [key, c] of s.cars) {
    // Sold, stolen or driven away: it is nobody's stock any more.
    if (!c.sale || !here.has(c)) { s.cars.delete(key); continue; }
    if (!want.has(key) && (!forSale(g.sim, offerAt(g.sim, c.sale.place, c.sale.slot)) || unseen(g, { x: c.x, y: 0, z: c.z }) || far(g, c.x, c.z) > LOT.near + 30) && s.test?.car !== c) { g.traffic.cars = g.traffic.cars.filter(q => q !== c); s.cars.delete(key); }
  }
  for (const [key, o] of want) if (!s.cars.has(key)) s.cars.set(key, show(g, o));
  own(g, s);
  for (const [i, list] of s.wrecks) { const m = middle(carLotsOf(g.city)[i]); if (owns(g.sim, i) || far(g, m.x, m.z) > LOT.near + 30 || list.some(c => !here.has(c))) { g.traffic.cars = g.traffic.cars.filter(c => !list.includes(c)); s.wrecks.delete(i); } }
}

/** The car on the showroom's platform goes round with it, up on top, for as long as it stands where it was put. */
function turntable(g: Game, s: Live) {
  for (const c of s.cars.values()) {
    const sale = c.sale; if (!sale || !('lot' in sale.place) || c.demo || c.mode !== 'parked' || !baysOf(carLotsOf(g.city)[sale.place.lot])[sale.slot]?.turn) continue;
    const q = bayPoint(carLotsOf(g.city)[sale.place.lot], baysOf(carLotsOf(g.city)[sale.place.lot])[sale.slot]); if (Math.hypot(c.x - q.x, c.z - q.z) > 0.5) continue;
    c.yaw = q.yaw + turnOf(g.traffic.clock); c.y = groundHeight(g.city, c.x, c.z) + PLATFORM.high;
  }
}

// ---------- who minds them ----------
const TITLE = ['the man from the trailer', 'a salesman', 'somebody from the showroom'];
const PITCH = [['Runs when it runs.', 'Cash. No questions, no receipts.', 'Mind the dog.'], ['That one? One careful owner.', 'I can\u2019t hold it past today, friend.', 'What will it take to get you in this car?', 'Feel that paint. Go on.'], ['Take your time.', 'Would you like to hear the engine?', 'Every one of these is brand new.']];
export const staffKey = (lot: number) => `carlot${lot}`;
export const staffLot = (a: Actor) => (a.kept?.startsWith('carlot') ? Number(a.kept.slice(6)) : -1);
function staff(g: Game, s: Live) {
  carLotsOf(g.city).forEach((l, i) => {
    const m = middle(l), had = g.crowd.list.filter(a => a.kept === staffKey(i)), wanted = (!owns(g.sim, i) || !!dealt(g.sim).staff.salesman) && (far(g, m.x, m.z) < 70 && open(g.sim, { lot: i }) && s.test?.car.sale?.place && (s.test.car.sale.place as { lot?: number }).lot === i ? false : far(g, m.x, m.z) < 70 && open(g.sim, { lot: i }));
    if (!wanted) { if (had.length) g.crowd.list = g.crowd.list.filter(a => !had.includes(a) || (a.mode === 'fight' || !unseen(g, a))); return; }
    if (had.length) return;
    const f = frameOf(l), [, v0] = officeOf(l), places = l.tier === 2 ? [[f.w / 2 - 6.4, v0 + 1.5], [f.w / 2 + 4.5, v0 + 3]] : [[f.w / 2 + 1.4, v0 - 1.1]];
    for (const [u, v] of places) { const [x, z] = f.at(u, v), a = g.crowd.make('civ', x, z, null), yaw = Math.atan2(f.nx, f.nz); Object.assign(a, { kept: staffKey(i), title: TITLE[l.tier], yaw, rest: yaw, pose: { clip: l.tier === 1 ? 'talk2' : 'wait' } }); }
  });
}
/** The salesman has something to say now and then. */
function pitch(g: Game, s: Live, dt: number) {
  if ((s.talk -= dt) > 0) return; s.talk = 9 + Math.random() * 8;
  const a = g.crowd.list.find(q => staffLot(q) >= 0 && q.mode === 'stand' && far(g, q.x, q.z) < 14); if (!a) return;
  const t = carLotsOf(g.city)[staffLot(a)].tier; say(g, a, PITCH[t][Math.floor(Math.random() * PITCH[t].length)]);
}

// ---------- taken without paying ----------
function thefts(g: Game, s: Live) {
  for (const [key, c] of s.cars) {
    if (!c.sale || !c.stolen || s.test?.car === c) continue;
    const o = offerAt(g.sim, c.sale.place, c.sale.slot); c.sale = undefined; s.cars.delete(key);
    if (o.key !== key) continue;
    stolenFrom(g.sim, o); g.hooks.toast(`Somebody at ${placeName(g.sim, o.place)} shouts after you`, 'bad');
    if ('lot' in o.place) for (const a of g.crowd.list) if (a.kept === staffKey(o.place.lot)) { a.pose = undefined; a.mode = 'flee'; a.hold = 8; say(g, a, 'Hey! That\u2019s not paid for!', 'alarm'); }
    if ('lot' in o.place && carLotsOf(g.city)[o.place.lot].tier === 0) g.sfx('bark', 1, { x: c.x, y: 0, z: c.z });
  }
}

// ---------- the test drive ----------
export function testDrive(g: Game, key: string): Result {
  const s = live(g), c = s.cars.get(key), o = c && offerOf(g, c);
  if (!c || !o || !c.sale) return { ok: false, text: 'That one has gone.' };
  if (!('lot' in o.place)) return { ok: false, text: 'No test drives from a body shop. Take it as you see it.' };
  if (s.test || g.driving) return { ok: false, text: 'One car at a time.' };
  if (!open(g.sim, o.place)) return { ok: false, text: 'They are closed.' };
  const tier = carLotsOf(g.city)[o.place.lot].tier;
  if (lotFrozenDays(g.sim, tier) > 0) return { ok: false, text: `No test drives for ${lotFrozenDays(g.sim, tier)} more days.` };
  if (g.wanted > 0) return { ok: false, text: 'Not with the police after you.' };
  if (of(g.sim).sore[o.key] === g.sim.state.day) return { ok: false, text: '"You? Not today."' };
  s.test = { key, car: c, t: 0, late: 0, damage: c.damage, told: 0 }; c.y = groundHeight(g.city, c.x, c.z); c.stolen = c.open = c.demo = true;
  enterCar(g, c);
  g.hooks.toast(`${carLotsOf(g.city)[o.place.lot].name}: the salesman climbs in beside you. A minute round the block, then bring it back`, 'info');
  return { ok: true, text: '' };
}
/** The car goes back in its bay, and the salesman says how it went. */
function endTest(g: Game, s: Live, how: 'back' | 'left' | 'lost') {
  const t = s.test!, c = t.car, sale = c.sale!, o = offerAt(g.sim, sale.place, sale.slot), x = of(g.sim), tier = carLotsOf(g.city)[(sale.place as { lot: number }).lot].tier, delta = c.damage - t.damage, broke = delta > 0.02;
  s.test = null; c.demo = c.stolen = c.open = false; c.damage = t.damage; g.traffic.look(c, o.harm ? structuredClone(o.harm) : fresh());
  Object.assign(c, spotFor(g, o), { speed: 0, vx: 0, vz: 0, spin: 0, steer: 0, knocked: false, mode: 'parked' });
  if (broke) {
    g.hooks.toast(billTestDamage(g.sim, tier, o, delta), 'bad');
    return;
  }
  if (how !== 'back') x.trust[tier] = Math.max(0, x.trust[tier] - 1);
  else x.trust[tier] = Math.min(LOTS.trust, x.trust[tier] + 0.5);
  g.hooks.toast(how === 'back' ? `"Drives nice, doesn\u2019t she? ${money(asking(g.sim, o))} and she\u2019s yours."` : how === 'left' ? 'The salesman drives it back to the lot, muttering' : 'The salesman takes it back', 'info');
}
function driveTick(g: Game, s: Live, dt: number) {
  const t = s.test; if (!t) return;
  const c = t.car; if (!c.sale) { s.test = null; return; }
  const l = carLotsOf(g.city)[(c.sale.place as { lot: number }).lot], home = onCarLot(l, c.x, c.z, 6);
  if (g.wanted > 0 || c.harm.burnt) { if (g.driving === c) leaveCar(g); endTest(g, s, 'lost'); return; }
  t.t += dt;
  if (g.driving !== c) { endTest(g, s, home ? 'back' : 'left'); return; }
  // Stopped back on the lot is the end of it.
  if (home && t.t > 8 && Math.abs(c.speed) < 0.6) { leaveCar(g); endTest(g, s, 'back'); return; }
  const m = middle(l), away = Math.hypot(c.x - m.x, c.z - m.z), over = away > LOT.far || t.t > LOT.drive;
  if (!over) { t.late = 0; return; }
  if (!t.late) g.hooks.toast(away > LOT.far ? '"Hey. Where are you going? Turn it round."' : '"That\u2019s your minute. Take us back."', 'bad');
  t.late += dt;
  // Keep going and it is theft like any other. Time alone is only theft once the lot is far behind.
  if (t.late > LOT.grace * (away > LOT.far ? 1 : 3)) {
    const o = offerAt(g.sim, c.sale.place, c.sale.slot); s.test = null; s.cars.delete(o.key); c.demo = false; c.sale = undefined; stolenFrom(g.sim, o);
    g.lastCar = c; g.commit(7); c.seen = true; g.hooks.toast('The salesman bails out yelling. That car is stolen now', 'bad');
  }
}

// ---------- the sale ----------
export function purchase(g: Game, key: string, trade: boolean): Result {
  const c = live(g).cars.get(key), o = c && offerOf(g, c); if (!c || !o) return { ok: false, text: 'That one has gone.' };
  keepRide(g); const why = noBuy(g.sim, o, trade); if (why) return { ok: false, text: why };
  const old = g.traffic.bought(), was = g.sim.state.dirty + g.sim.state.bank, last = !g.lastCar || g.lastCar === old, r = buy(g.sim, o, trade, c); if (!r.ok) return r;
  c.sale = undefined; live(g).cars.delete(key); c.y = groundHeight(g.city, c.x, c.z);
  const mine = g.traffic.bring(me(g.sim).ride!, c); if (last) g.lastCar = mine;
  keepRide(g); paid(g, g.sim.state.dirty + g.sim.state.bank - was); g.sfx('done');
  return { ok: true, text: `${r.text} Drive it away.` };
}
export function purchaseForCrew(g: Game, key: string): Result {
  const c = live(g).cars.get(key), o = c && offerOf(g, c); if (!c || !o) return { ok: false, text: 'That one has gone.' };
  const was = g.sim.state.dirty + g.sim.state.bank, r = buyForCrew(g.sim, o, c); if (!r.ok) return r;
  g.traffic.cars = g.traffic.cars.filter(q => q !== c); live(g).cars.delete(key); paid(g, g.sim.state.dirty + g.sim.state.bank - was); g.sfx('done');
  return r;
}

export const carlotsPlay: Play = {
  step(g, dt) {
    const s = live(g);
    driveTick(g, s, dt); thefts(g, s);
    if ((s.think -= dt) <= 0) { s.think = 0.5; cars(g, s); staff(g, s); }
    turntable(g, s);
    pitch(g, s, dt);
  },
  targets(g, close, out) {
    if (g.driving) return;
    const l = carLotsOf(g.city)[site(g.sim)];
    if (l && dealt(g.sim).level) {
      const f = frameOf(l), [x, z] = f.at(f.w / 2, officeOf(l)[1] - 0.6);
      if (close(x, z, 2.6)) out.push({ x, y: 1.4, z, reach: 3, label: 'Run your lot', act: () => g.hooks.carlot('run') });
      for (const [id, c] of live(g).own) if (close(c.x, c.z, 4.5) && Math.abs(c.y - g.player.y) <= 1.6) out.push({ x: c.x, y: c.y + 1, z: c.z, reach: 3.6, label: `Your ${SPECS[c.kind].name} for sale`, act: () => g.hooks.carlot(`own:${id}`) });
    }
    for (const [key, c] of live(g).cars) {
      const sale = c.sale; if (!sale || !close(c.x, c.z, 4.5) || Math.abs(c.y - g.player.y) > 1.6) continue;
      const o = offerAt(g.sim, sale.place, sale.slot);
      out.push({ x: c.x, y: c.y + 1, z: c.z, reach: 3.6, label: `Look over the ${SPECS[c.kind].name} \u00b7 ${money(asking(g.sim, o))}`, act: () => g.hooks.carlot(key), alt: { label: 'Break into it', act: () => breakIn(g, c) } });
    }
  },
  markers(g) { const t = live(g).test; if (!t?.car.sale) return []; const m = middle(carLotsOf(g.city)[(t.car.sale.place as { lot: number }).lot]); return [{ x: m.x, y: 2.2, z: m.z, kind: 'mark' }]; },
  home(g) { const s = live(g); if (s.test) endTest(g, s, 'lost'); },
};
