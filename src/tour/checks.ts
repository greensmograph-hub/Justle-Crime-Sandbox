import { afterTheWar } from './afterwar';
import { putAway } from '../sim/carstore';
import { buyBuilding, forSale, landOf } from '../sim/landlord';
import { broken } from '../sim/repairs';
import { HALLS, dirtSpots } from '../sim/dirt';
import { faultAt, thingAt } from '../game/landlord';
import type { FaultKind } from '../world/damage';
import { haunt } from '../game/county';
import { outOfTown } from '../world/country';
import { introduce, newList, onYard, spotsFor, yardOf, type Mark } from '../sim/exporter';
import { addOrder } from '../sim/carwork';
import { plantBait, plantBoss } from '../sim/cartrouble';
import { exporterPlay, garageDoor } from '../game/exporter';
import { cartroublePlay, jack } from '../game/cartrouble';
import { enterCar } from '../game/drive';
import { comingOut } from '../game/tunnel';
import { took } from '../game/hotcar';
import { SPECS, type CarKind } from '../game/carPhysics';
import type { Car } from '../game/traffic';
import { baysIn, houseOf, frontDoors, shopCentre } from '../world/city';
import { BUST, bustFrom, offerBust, takeBust, collectionsFor, noteCollection } from '../sim/bust';
import { expectAt, homeLotOf, livesAt } from '../sim/visits';
import { rundown } from '../world/rundown';
import { finish } from '../sim/growth';
import { sites } from '../world/growth';
import { giveFob } from '../sim/fobs';
import { fobFrom } from '../world/fobs';
import { pests, pestsAt } from '../sim/pests';
import { setDirt } from '../sim/dirt';
import { tenantOf } from '../world/tenants';
import { placeLevel, unitOf } from '../world/interior';
import { LEASE, inPlace, lease, rentUnit } from '../sim/lease';
import { fieldOffice, pressFile } from '../sim/feds';
import { isHideout } from '../sim/rivals';
import { rareBuyers, rareOn } from '../sim/rare';
import { BIG, type Big } from '../sim/missions';
import { pickupNear, setUp, type SpotKind } from '../sim/stash';
import { spotAt } from '../game/seating';
import { noteMade, noteSold } from '../sim/tally';
import { Rng } from '../core/rng';
/** The list of things to test, and for each the scene that "Jump to it" sets up. Words here are what the player reads. */
import { corporationOf, directory } from '../world/tenants';
import { breakIn } from '../sim/hacking';
import type { Game } from '../game/game';
import { standAt } from '../game/politics';
import { FURN, GANGS, ITEM_KEYS, type FurnKind, type Gang } from '../sim/data';
import { arrest, heldIn, learn, memberOf, promote, wound, CREW, POSTS } from '../sim/crew';
import { officerOf, rankName, streetPosts } from '../sim/precinct';
import { giveWeapon } from '../sim/arms';
import type { Via } from '../world/landings';
import { contact } from '../sim/smuggling';
import { buyer, ROOMS, roomFor } from '../sim/hall';
import { officeOf } from '../sim/council';
import { postOf, politicsPlay } from '../game/politics';
import { cityHall } from '../sim/politics';
import { hallPlay } from '../game/hall';
import { keepRide } from '../game/needs';
import { beside, parkedSpots } from '../game/bicycles';
import { add } from '../sim/bicycles';
import { meetRoom, venues, type Meet } from '../sim/sitdown';
import { CHAIN, chain, sendWord, tieOf } from '../sim/chain';
import { HANGOUTS, denOf, hallOf } from '../sim/hangouts';
import type { Trade } from '../sim/talent';
import { handover, shortOf } from '../sim/barter';
import { yardBy } from '../sim/handoff';
import { seeCrew, seeGang } from '../sim/unlocks';
import { knowsOf } from '../sim/rough';
import { attacked, back, bossOfCrew, nextCorner, riseOf, stageUp, type Rise } from '../sim/rise';
import type { Tune } from '../sim/tune';
import { crewsOut } from '../game/rise';
import { meetOut, racerKey, roomAtMeet } from '../game/races';
import { arrive, forCars, isBike, meetNow, plan, racerOf, spotOf } from '../sim/racing';
import { dig, filesOf, learn as findOut, isBoss } from '../sim/nemesis';
import { borders, die, memberBy, outfitOf, shopsOf, type CornerCrew } from '../sim/rivals';
import { hotelsOf } from '../world/hotels';
import { powerFree } from '../sim/power';
import { banksOf, hasGuard, openStrongroom, theBank } from '../sim/heist';
import { fresh, type Harm } from '../sim/damage';
import { layGold } from '../game/heist';
import { toFloor } from '../sim/cash';
import { buyPiece, galleryLots, offers } from '../sim/art';
import { isStraight } from '../sim/straight';
import { sendMugger } from '../game/mugger';
import { HOURS, openAt, securityOf } from '../sim/burglary';
import { setShift } from '../sim/schedule';
import { bodyOf } from '../sim/wellbeing';
import { buyVan, forecourt, giveKeys, haul } from '../sim/routes';
import { lookAround, shelvesNear } from '../game/security';
import type { Biz } from '../sim/sim';
import type { Furn } from '../sim/sim';
import { me, type ArrestLevel } from '../sim/needs';
import type { Options } from '../sim/options';
import type { Start } from '../sim/story';
import { settle } from '../game/life';
import { animalPlay, beasts } from '../game/animals';
import { brandOf } from '../world/brands';
import { displaysOf, type Hung } from '../world/ads';
import { brandingOf, kindOf } from '../world/branding';
import { liveAds } from '../sim/adverts';
import { SELL, openCorner, pitchAt, type Good } from '../sim/corners';
import { postLookout, pushIn, theirCorners, wareOf } from '../sim/pressure';
import { gather, standOf } from '../game/corners';
import { dressBlocks } from '../game/blockScene';
import { layoutOf } from '../world/blockScene';
import { bringCab, getIn, setOff } from '../game/taxi';
import type { Critter, Doing } from '../world/variety';
import type { Sim } from '../sim/sim';
import { ALARM, cashboxes, mainRoom, placeY, planOf, strongroom, tellerDrawers } from '../world/interior';
import { CURB, ROAD_HALF, SIDEWALK, blockAt, entryU, groundHeight, lotFrame, lotOf, lotPoint, onLot, outwardYaw, shopLevel, streetShop, type BizKind, type City, type DistrictKind, type LandmarkKind, type Lot } from '../world/city';
import { backDoors } from '../world/backdoors';
import { MAPS, type MapKind } from '../world/terrain';
import { counter, crate, face, front, furnish, home, lineup, own, owner, park, pavement, person, shop, shops, stand, standBy, type Spot } from './stage';

/** The nearest street shop that fits, or the nearest of all. */
const lookFor = (g: Game, ok: (l: Lot) => boolean): Lot => { const all = shops(g.sim, () => true).map(b => g.sim.lot(b)).filter(l => streetShop(l)); return all.find(ok) ?? all[0]; };
/** A shop with others close by on the same side of the street, in this kind of district if there is one. */
const signRow = (g: Game, kind: DistrictKind) => { const near = (l: Lot) => g.city.lots.filter(o => o.biz && o.block === l.block && o.face === l.face).length; return g.city.lots.filter(l => l.biz && l.biz !== 'home' && streetShop(l) && !l.slant).sort((a, b) => near(b) + +(kindOf(g.city, b) === kind) * 3 - near(a) - +(kindOf(g.city, a) === kind) * 3)[0]; };
/** In front of something hung on a wall or a roof, looking at it, from as close as there is room to stand. */
function facing(g: Game, h: Hung, away: number) {
  const x = h.x + (h.rx * h.w) / 2, z = h.z + (h.rz * h.w) / 2; for (const k of [1, 1.3, 0.8, 1.6, 0.6]) { const q = { x: x + h.nx * away * k, z: z + h.nz * away * k }; if (g.city.lots.some(l => onLot(l, q.x, q.z))) continue; stand(g, { ...q, y: blockAt(g.city, q.x, q.z) ? CURB : 0.02 }); break; } face(g, { x, z, y: h.y + h.h / 2 });
}

/** In the room, looking at your computer with its prompt showing. */
function atComputer(g: Game) {
  const f = g.sim.state.furn.find(x => x.kind === 'computer')!, q = g.furnPoint(f);
  stand(g, q); standBy(g, { ...q, y: q.y + 0.02 + FURN.computer.h * 0.6 }, t => t.label.startsWith('Use the computer'), q.y);
}

function atBed(g: Game) {
  const f = g.sim.state.furn.find(x => x.kind === 'bed' && x.lot === g.city.home)!, q = g.furnPoint(f);
  stand(g, q); standBy(g, { ...q, y: q.y + 0.02 + FURN.bed.h * 0.6 }, t => t.label === 'Sleep', q.y);
}


/** The player is on the Exporter's good side, with a list of three to work from. */
function onList(s: Sim) { s.state.stats.cars = 6; const x = s.state.x.exporter; introduce(s, s.state.people[0], true); if (!x.vouched) throw new Error('nobody to introduce them'); s.state.people[x.who].rel = 12; s.state.x.fobs.scanner = true; newList(s); }
/** A stolen car at the kerb outside, taken a moment ago. */
function lifted(g: Game, l: Lot, kind: CarKind, m: Mark = {}, along = 0): Car | null { const c = park(g, l, kind, along); if (!c) return null; c.stolen = c.open = true; c.hot = { since: g.sim.now() }; c.mark = m; if (m.paint !== undefined) c.tune = { paint: m.paint }; g.lastCar = c; return c; }
/** A garage of the player's own with a skilled worker in it. */
function garage(s: Sim, k: 'garage' | 'chop' = 'garage') { const b = shop(s, k); own(s, b); s.state.hour = 11; cash(s, 1500, 1500); return b.lot; }
/** A warehouse unit with a big door that nobody has. */
const shedFor = (s: Sim) => s.city.lots.flatMap(l => baysIn(l).map(q => q.place)).find(p => unitOf(s.city, p)?.kind === 'warehouse' && !s.bizAt(p)) ?? -1;
/** On the lot, with this car standing on it. */
function atLot(g: Game, damage = 0) {
  const w = g.sim.state.x.exporter.list[0], y = yardOf(g.city), q = onYard(y, 6, 0.6), c = g.traffic.leave(q.x, q.z, Math.atan2(y.rx, y.rz), w.kind as CarKind); w.state = 'taken'; Object.assign(c, { ...q, hot: { since: g.sim.now() - 1 }, mark: { want: w.id, paint: w.paint, tracker: 'none' }, tune: { paint: w.paint }, damage }); g.traffic.look(c); g.lastCar = c;
  const p = onYard(y, -2.4, -5.4); stand(g, { ...p, y: g.ground(p.x, p.z) }); exporterPlay.step!(g, 1); const a = g.crowd.list.find(o => o.kept === 'exporter'); if (a) { const n = onYard(y, -5.4, -3.4); stand(g, { ...n, y: g.ground(n.x, n.z) }); face(g, { x: a.x, z: a.z, y: a.y + 1.4 }); } g['aim']();
}
export interface Jump {
  options?: Partial<Options & Pick<Start, 'city'>>; arrest?: ArrestLevel;
  /** Phone pages have to be earned, as in a real game. */ locked?: boolean;
  /** Changes to the world before the street is built. */ sim?(sim: Sim): void;
  /** Puts the player and the people where the check needs them. */ place(g: Game): void;
}
export interface Check {
  id: string; group: string; title: string; todo: string; expect: string;
  go?: Jump; /** A part of the main menu to open instead. */ menu?: 'options' | 'setup';
}

// ---------- scenes used more than once ----------
function outside(g: Game, l: Lot) { stand(g, front(l, 1.8)); face(g, front(l, -4)); }
/** Behind the counter of a bank or check casher, at its first cash drawer. */
function behindCounter(g: Game, l: Lot) {
  const q = tellerDrawers(l)[0], f = lotFrame(l), [x, z] = f.at(q.u, q.v + 0.8), [ax, az] = f.at(q.u, q.v);
  stand(g, { x, y: CURB, z }); face(g, { x: ax, z: az, y: CURB + 0.83 });
}
/** Moves the clock on to when a shop is open, so there is somebody behind the counter. */
const openUp = (sim: Sim, b: Biz) => { if (!openAt(sim.kind(b), sim.state.hour)) sim.state.hour = HOURS[sim.kind(b)][0] + 1; };
/** On the pavement outside a shop of one of these kinds, at night. */
const nightShop = (hour: number, kinds: BizKind[], tier: number, byThing = false): Jump => {
  let lot = -1;
  return {
    sim: s => {
      const all = shops(s, (b, k) => b.status === 'free' && kinds.includes(k) && streetShop(s.lot(b))), b = all.find(b => securityOf(s.city, b.lot) === tier) ?? all[0] ?? shop(s, ...kinds);
      lot = b.lot; s.state.hour = hour; cash(s, 500);
    },
    place: g => {
      // The shop's own door, which on a wide building is not in the middle of the front.
      const l = g.sim.lot(g.sim.bizAt(lot)!), side = shopCentre(l) - lotFrame(l).w / 2; stand(g, front(l, 1.8, side)); face(g, front(l, -4, side)); mark(g, l, g.sim.lotName(lot));
      if (!byThing) return;
      // Inside, looking at one of the shelves.
      stand(g, front(l, -1)); lookAround(g);
      for (const q of shelvesNear(g).filter(q => q.place === lot)) if (standBy(g, q, t => t.label.startsWith('Take from the shelf'), CURB)) return;
      stand(g, front(l, -1)); face(g, front(l, -4));
    },
  };
};
/** In the hallway at the door of a backroom near home: one to rent, or one the player was just evicted from, with things in it. */
function rented(out: boolean, owned = false): Jump {
  let place = -1;
  return {
    sim: s => {
      const near = buildings(s, l => !l.mark && !l.slant);
      place = near.flatMap(l => [...planOf(s.city, l.id).units.values()]).find(u => u.kind === 'flat' && u.level === 1 && !s.bizAt(u.place) && !tenantOf(s.city, u.place) && u.place !== fieldOffice(s) && !isHideout(s, u.place))!.place;
      cash(s, 500, out ? 2000 : 150);
      if (owned) { s.buyFlat(place, true); furnish(s, place, 'sofa'); s.state.bank = 0; }
      if (!out) return;
      rentUnit(s, place); s.state.x.arms.own.push('cutters'); s.state.x.arms.melee = 'cutters'; s.bizAt(place)!.store.weed = 40; furnish(s, place, 'shelf'); furnish(s, place, 'sofa');
      const l = s.city.lots[lotOf(place)], r = mainRoom(s.city, place), [x, z] = lotFrame(l).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2);
      crate(s, { x, y: placeY(s.city, place) + 0.05, z }, 'paper', 10);
      s.state.bank = 0; for (let i = 0; i <= LEASE.grace; i++) lease.day(s);
    },
    place: g => {
      const l = g.city.lots[lotOf(place)], f = lotFrame(l), level = planOf(g.city, l.id).levels.find(k => k.n === placeLevel(g.city, place))!, o = level.openings.find(q => (q.type === 'unit' || q.type === 'street') && q.place === place)!;
      const y = placeY(g.city, place), at = (d: number) => { const [x, z] = f.at(o.u + (o.along === 'v' ? d : 0), o.v + (o.along === 'u' ? d : 0)); return { x, y, z }; };
      const spot = inPlace(g.sim, place, at(1.1)) ? at(-1.1) : at(1.1); stand(g, spot); face(g, { ...at(0), y: y + 1.15 });
    },
  };
}
/** A few steps back from a building's street door, far enough to read the number over it. */
const doorway = (find: (s: Sim) => Lot): Jump => ({ place: g => { const l = find(g.sim), at = (out: number) => { const f = lotFrame(l), [x, z] = f.at(entryU(l), -out); return { x, z }; }; stand(g, { ...at(3.4), y: 0.02 }); face(g, { ...at(0), y: CURB + 2.1 }); } });
export const atHome = (g: Game) => { stand(g, { ...lotPoint(home(g.sim), 1.6), y: CURB }); face(g, lotPoint(home(g.sim), 6)); };
/** Nothing in the player's pockets. */
const bare = (s: Sim) => { for (const k of ITEM_KEYS) s.state.bag[k] = 0; };
const cash = (sim: Sim, n: number, bank = 0) => { sim.state.dirty = n; sim.state.bank = bank; };
const roof = (map: MapKind): Jump => ({ options: { map }, sim: s => { s.state.drone = true; }, place: g => pavement(g, home(g.sim)) });
const trusting = (sim: Sim, rel: number, favors: number, ...kinds: Parameters<typeof shop>[1][]) => {
  // A check that is about dealing needs somebody who will, so the nearest one that does not keep it clean.
  const b = shops(sim, (b, k) => kinds.includes(k) && b.status === 'free' && !isStraight(sim, b))[0] ?? shop(sim, ...kinds), p = owner(sim, b);
  b.status = 'free'; b.faction = -1; p.rel = rel; p.favors = favors; p.met = true; return b;
};
const atShop = (rel: number, favors: number, money: number, kinds: Parameters<typeof shop>[1][], more?: (sim: Sim) => void): Jump => {
  let lot = -1;
  return { sim: s => { const b = trusting(s, rel, favors, ...kinds); lot = b.lot; openUp(s, b); cash(s, money, 20000); more?.(s); }, place: g => { counter(g, g.sim.bizAt(lot)!); } };
};
/** Standing in the road at one end of a bridge, looking across. */
function bridge(g: Game, back = 0) {
  const { corners, bridges } = g.city, p = lotPoint(home(g.sim), 0), mid = (e: [number, number]) => Math.hypot((corners[e[0]].x + corners[e[1]].x) / 2 - p.x, (corners[e[0]].z + corners[e[1]].z) / 2 - p.z);
  const [a, b] = [...bridges].sort((x, y) => mid(x) - mid(y))[0], A = corners[a], B = corners[b], d = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / d, uz = (B.z - A.z) / d, side = ROAD_HALF - 0.8;
  const at = (along: number, off = side): Spot => ({ x: A.x + ux * along - uz * off, y: 0.02, z: A.z + uz * along + ux * off });
  stand(g, at(-back)); face(g, at(d));
  return { at, length: d, yaw: Math.atan2(-ux, -uz) };
}
/** Facing the nearest stretch of water or hillside, a few steps short of it. */
function edge(g: Game, strips: { x0: number; x1: number; z0: number; z1: number }[]) {
  const p = lotPoint(home(g.sim), 0), off = (x: number, z: number) => strips.some(s => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1);
  const spots = strips.flatMap(s => { const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2; return [[s.x0 - 3, cz, cx, cz], [s.x1 + 3, cz, cx, cz], [cx, s.z0 - 3, cx, cz], [cx, s.z1 + 3, cx, cz]]; })
    .filter(([x, z]) => { const q = { x, z }; return !off(x, z) && x > g.city.roadX[0] && x < g.city.roadX.at(-1)! && z > g.city.roadZ[0] && z < g.city.roadZ.at(-1)! && !g.walls.resolve(q, 0.4, 0.15); })
    .sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.z) - Math.hypot(b[0] - p.x, b[1] - p.z));
  const [x, z, cx, cz] = spots[0]; stand(g, { x, y: 0.02, z }); face(g, { x: cx, z: cz });
  return { x: cx, z: cz };
}
/** A wall or fence low enough to climb, with clear ground in front of it. */
export function ledge(g: Game): boolean {
  const p = lotPoint(home(g.sim), 0), found: { x: number; z: number; tx: number; tz: number; far: number }[] = [];
  g.walls.within(p.x - 90, p.z - 90, p.x + 90, p.z + 90, b => {
    if (b.y0 > 0.3 || b.y1 < 0.75 || b.y1 > 1.45 || b.gate || b.clear || Math.max(b.x1 - b.x0, b.z1 - b.z0) < 2) return;
    const along = b.x1 - b.x0 > b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (g.city.lots.some(l => onLot(l, cx, cz))) return; // a shop sill, not a wall in the open
    for (const s of [-1, 1]) {
      const x = along ? cx : (s < 0 ? b.x0 : b.x1) + s * 2.5, z = along ? (s < 0 ? b.z0 : b.z1) + s * 2.5 : cz, tx = along ? cx : x - s * 2.5, tz = along ? z - s * 2.5 : cz;
      const q = { x, z }; if (g.walls.resolve(q, 0.45, 0.15) || g.walls.ray(x, 0.6, z, (tx - x) / 2.5, 0, (tz - z) / 2.5, 2.4) < 2.3) continue;
      found.push({ x, z, tx, tz, far: Math.hypot(x - p.x, z - p.z) });
    }
  });
  const best = found.sort((a, b) => a.far - b.far)[0]; if (!best) return false;
  stand(g, { x: best.x, y: CURB, z: best.z }); face(g, { x: best.tx, z: best.tz }); return true;
}
/** The boss of this gang has asked to see the player. */
const called = (s: Sim, g: Gang) => Object.assign(tieOf(s, g), { face: 50, step: 'called', at: s.now() + 48 });
/** Outside a gang's shop where somebody who matters stands. */
const theirShop = (more: (s: Sim) => void): Jump => { let lot = -1; return { sim: s => { cash(s, 8000); s.state.hour = 13; s.state.hostility[1] = 10; seeGang(s, 1, false); more(s); const who = tieOf(s, 1).who; lot = shopsOf(s, 1).find(b => b.lot < 1000 && filesOf(s, 1).some(f => memberBy(s, f.who)!.m.post === b.lot && (who < 0 || f.who === who)))!.lot; }, place: g => { const l = g.city.lots[lot]; stand(g, front(l, 6)); face(g, front(l, 0)); } }; };
/** A boss waiting at a table, with the player a few steps from the way in. */
const sitdown = (ok: (m: Meet) => boolean): Jump => ({
  sim: s => { const p = lotPoint(home(s), 0), m = venues(s).filter(ok).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; cash(s, 8000); s.state.hour = 15; s.state.x.rivals.talk = { gang: 1, ...m, at: s.now(), until: s.now() + 7, theirs: null, told: true, met: false }; seeGang(s, 2, false); called(s, 2); },
  place: g => {
    const m = (g.sim.state.x.rivals.talk ?? g.sim.state.x.rise.talk)!;
    if (m.place < 0) { const q = { x: m.x + 7, y: CURB, z: m.z }; g.walls.resolve(q, 0.4, CURB); stand(g, q); face(g, m); return; }
    const l = g.city.lots[lotOf(m.place)], f = lotFrame(l), r = meetRoom(g.sim, m.place), hall = planOf(g.city, l.id).levels.find(k => k.n === 0)!, door = hall.openings.find(o => o.along === 'u' && Math.abs(o.v - r.v1) < 0.2 && o.u > r.u0 && o.u < r.u1)!, [x, z] = f.at(door.u, door.v + 1), [dx, dz] = f.at(door.u, door.v);
    stand(g, { x, y: CURB, z }); face(g, { x: dx, z: dz });
  },
});
/** In the freight office or the hall, a step from whoever runs that way in. */
function inRoom(g: Game, via: Via) {
  const place = roomFor(g.sim, via), l = g.city.lots[lotOf(place)], r = mainRoom(g.city, place), [x, z] = lotFrame(l).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2), y = placeY(g.city, place);
  stand(g, { x, y, z }); hallPlay.step!(g, 1); const a = g.crowd.list.find(o => o.person === contact(g.sim, via)); mark(g, l, ROOMS[via]);
  if (a) standBy(g, { x: a.x, y: y + 1.4, z: a.z }, t => t.label.startsWith('Talk to the'), y);
}
/** In a ward's council office, at midday, in front of whoever holds the seat. */
const councilOffice: Jump = { sim: s => { cash(s, 3000, 20000); s.state.hour = 12; }, place: g => {
  const d = g.sim.district(g.city.home), place = officeOf(g.sim, d); if (place < 0) return atHome(g);
  const l = g.city.lots[lotOf(place)], r = mainRoom(g.city, place), [x, z] = lotFrame(l).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2), y = placeY(g.city, place);
  stand(g, { x, y, z }); politicsPlay.home!(g); politicsPlay.step!(g, 1); const a = g.crowd.list.find(o => postOf(o)?.kind === 'candidate' && postOf(o)!.district === d); mark(g, l, 'Council office');
  if (a) standBy(g, { x: a.x, y: y + 1.4, z: a.z }, t => t.label.startsWith('Talk to'), y);
} };
const buildings = (sim: Sim, ok: (l: Lot) => boolean) => { const p = lotPoint(home(sim), 0), off = (l: Lot) => Math.hypot((l.x0 + l.x1) / 2 - p.x, (l.z0 + l.z1) / 2 - p.z); return sim.city.lots.filter(ok).sort((a, b) => off(a) - off(b)); };

/** Home with a machine in it and what it takes in your arms. */
const workshop = (kind: 'planter' | 'still', item: 'soil' | 'sugar', n: number, extra: ('oven' | 'bed')[] = []): Jump => ({
  sim: s => { const pot = s.state.furn.find(f => f.kind === 'planter' && f.lot === s.city.home); if (pot) { pot.left = 0; delete pot.crop; } /* a new game's plant is half grown, and this needs an empty one */ for (const k of extra) furnish(s, s.city.home, k); if (kind !== 'planter') furnish(s, s.city.home, kind); s.state.hand = { item, furn: null, n }; Object.assign(s.state.bag, item === 'soil' ? { seeds: 2, water: 4, snacks: 0, weed: 0 } : { seeds: 0, water: 0, snacks: 10, weed: 12 }); cash(s, 800); },
  place: g => {
    atHome(g); const f = g.sim.state.furn.find(f => f.kind === kind && f.lot === g.city.home)!, [x, z] = lotFrame(home(g.sim)).at(f.u, f.v);
    standBy(g, { x, y: CURB, z }, t => t.label.startsWith(`Load ${FURN[kind].name.toLowerCase()}`), CURB);
  },
});
/** The nearest warehouse hall big enough for a casino floor, rented for you. */
function hall(s: Sim) {
  const near = (l: Lot) => { const a = lotPoint(l, 0), b = lotPoint(home(s), 0); return (a.x - b.x) ** 2 + (a.z - b.z) ** 2; };
  const halls = s.city.lots.filter(l => !l.biz && !l.slant).sort((a, b) => near(a) - near(b)).flatMap(l => [...planOf(s.city, l.id).units].filter(([, u]) => u.kind === 'warehouse' && u.level === 0).map(([id]) => id));
  const lot = halls.find(id => s.space(id) >= 130) ?? halls[0];
  s.buyFlat(lot, true); return lot;
}
/** Spreads a casino's pieces about a hall: the bar at the back, the tables down both sides with room to walk between them. */
function casinoFloor(s: Sim, lot: number) {
  // The pieces every house check starts with go back down where this floor wants them.
  s.state.furn = s.state.furn.filter(f => f.lot !== lot);
  const r = mainRoom(s.city, lot), mid = (r.u0 + r.u1) / 2, back = r.v1;
  const plan: [FurnKind, number, number][] = [['housebar', mid, back - 2], ['cardtable', r.u0 + 2.2, back - 4], ['blackjack', r.u1 - 2.2, back - 4], ['dicetable', r.u0 + 3, back - 7.5], ['slots', r.u1 - 1.6, back - 7.5], ['slots', r.u1 - 2.8, back - 7.5], ['sofa', r.u0 + 2, back - 1]];
  for (const [kind, u, v] of plan) if (s.fits(lot, kind, u, v, 0)) s.state.furn.push({ id: s.state.nextId++, kind, lot, u, v, rot: 0, load: {}, left: 0, done: 0 }); else furnish(s, lot, kind);
}
/** A hall or den of your own, open, with two people in it looking for work. */
const ownSpot = (pieces: FurnKind[], trades: Trade[], hour: number): Jump => {
  let lot = -1;
  return {
    sim: s => {
      lot = own(s, shop(s, 'corner', 'video', 'diner', 'bar')).lot; cash(s, 3000, 3000); s.state.hour = hour; for (const k of pieces) furnish(s, lot, k);
      s.state.people.filter(p => p.job === 'street' && !p.crew).slice(0, trades.length).forEach((p, i) => s.state.x.talent.waiting.push({ who: p.id, lot, trade: trades[i], grade: i + 1, catch: i ? 'thief' : null, seen: 2, came: s.state.day, played: -1 }));
    },
    place: g => { const f = g.sim.state.furn.find(f => f.lot === lot && f.kind === pieces[0])!, l = g.sim.lot(g.sim.bizAt(lot)!), [x, z] = lotFrame(l).at(f.u, f.v); stand(g, { ...lotPoint(l, 1.5), y: CURB }); if (!standBy(g, { x, y: CURB, z }, t => t.label.startsWith('Your '), CURB)) face(g, { x, z }); },
  };
};
/** A table room of your own, open for the evening. */
const house = (debtor: boolean, more?: (sim: Sim, lot: number) => void, by: FurnKind = 'cardtable', room?: (sim: Sim) => number): Jump => {
  let lot = -1;
  return {
    sim: s => {
      lot = room ? room(s) : own(s, shop(s, 'corner', 'video', 'diner', 'bar')).lot; cash(s, 5000, 5000); s.state.hour = 17.8;
      for (const k of ['cardtable', 'blackjack', 'sofa'] as const) furnish(s, lot, k);
      s.state.x.gambling.dens[lot] = { bank: 1500, float: 1000, open: true, credit: true, name: 60, shutUntil: 0, book: 0, last: {}, tonight: {}, crowd: 0, served: 0 };
      if (debtor) for (const [i, p] of s.state.people.filter(q => q.job === 'street').slice(0, 2).entries()) { p.met = true; p.rel = 12; s.state.x.gambling.regulars.push({ who: p.id, den: lot, trait: i ? 'confident' : 'careless', debt: i ? 350 : 900, tier: 1, up: -900, purse: 0, here: true, nights: 5, stuck: s.state.day, leaned: false, promise: null }); }
      more?.(s, lot);
    },
    place: g => {
      const l = g.sim.lot(g.sim.bizAt(lot)!), f = g.sim.state.furn.find(f => f.lot === lot && f.kind === by);
      stand(g, { ...lotPoint(l, 1.5), y: CURB });
      // A crate of cash in the room is what there is to look at first.
      const loose = g.sim.state.crates.find(c => c.item === 'cash');
      if (loose && standBy(g, loose, t => t.label.startsWith('Pick up'), CURB)) return;
      // A bar is looked at from the customers' side.
      if (f?.kind === 'housebar') { const q = spotAt(g, f, { x: 1.2, z: 2.5, dx: 0, dz: -1, seat: 0 }); stand(g, { x: q.x, y: CURB, z: q.z }); face(g, g.furnPoint(f)); return; }
      if (f) { const [x, z] = lotFrame(l).at(f.u, f.v); if (!standBy(g, { x, y: CURB, z }, t => t.label.startsWith('Run the house'), CURB)) face(g, { x, z }); }
    },
  };
};
/** Inside a crew hangout at this time of day, with something to lend. */
const hangout = (which: 'hall' | 'den', hour: number): Jump => ({
  sim: s => { cash(s, 3000); s.state.hour = hour; s.state.x.unlocks.all = false; s.state.bag.burners = 4; s.state.bag.parts = 12; s.state.bag.discs = 40; s.state.weapons = { bat: true, pistol: true, ammo: 24 }; },
  place: g => {
    const place = which === 'hall' ? hallOf(g.sim) : denOf(g.sim), l = g.city.lots[lotOf(place)], r = mainRoom(g.city, place), f = lotFrame(l), [x, z] = f.at((r.u0 + r.u1) / 2, r.v0 + 0.8), [tx, tz] = f.at((r.u0 + r.u1) / 2, r.v1), q = { x, z }, y = placeY(g.city, place);
    stand(g, { x, y, z }); g.walls.resolve(q, 0.35, y); stand(g, { x: q.x, y, z: q.z }); face(g, { x: tx, z: tz }); mark(g, l, HANGOUTS[which === 'hall' ? 'poolhall' : 'gameden']);
  },
});
/** A gang's shop with two of theirs outside. */
const lookouts = (weapon = 1, seen = 0): Jump => {
  let lot = -1;
  return {
    sim: s => { const b = shops(s, b => b.status === 'gang')[0]; lot = b.lot; openUp(s, b); s.state.weapons = { bat: true, pistol: true, ammo: 48 }; cash(s, 1500); tieOf(s, b.faction as Gang).face = seen; },
    place: g => {
      const b = g.sim.bizAt(lot)!, l = g.sim.lot(b); stand(g, front(l, 1.3, 9)); g.weapon = weapon;
      for (const along of [-2.6, 2.6]) { const q = front(l, 1.3, along), a = g.crowd.goon(q.x, q.z, b.faction as 1 | 2, lot); a.home = lot; face(g, q); a.yaw = g.player.yaw + Math.PI; }
      face(g, front(l, 1.3));
    },
  };
};
const mark = (g: Game, l: Lot, label: string) => { g.waypoint = { ...lotPoint(l, 0), label }; };
/** In front of a landmark or a compound, looking at it, in a city that has one. */
const sight = (kind: LandmarkKind, options: Jump['options'], back = 14): Jump => ({ options, sim: s => { s.state.hour = 13; }, place: g => {
  const m = g.city.landmarks.find(q => q.kind === kind) ?? g.city.landmarks[0], l = g.city.lots.find(q => q.mark === kind && q.block === m.block);
  if (l) { outside(g, l); mark(g, l, m.name); return; }
  const b = g.city.blocks[m.block], [x, z] = [[b.x0 + 1.4, m.z], [b.x1 - 1.4, m.z], [m.x, b.z0 + 1.4], [m.x, b.z1 - 1.4]].sort((p, q) => Math.abs(Math.hypot(p[0] - m.x, p[1] - m.z) - back) - Math.abs(Math.hypot(q[0] - m.x, q[1] - m.z) - back))[0];
  stand(g, { x, y: CURB, z }); face(g, m); g.waypoint = { x: m.x, z: m.z, label: m.name };
} });
/** A few steps from the nearest of some places in the street, wherever there is room to stand, looking at it. */
const near = (all: (c: City) => readonly { x: number; z: number }[], label: string, hour: number, back = 3): Jump => ({ sim: s => { s.state.hour = hour; }, place: g => {
  const h = lotPoint(home(g.sim), 0), s = [...all(g.city)].sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0]; if (!s) { pavement(g, home(g.sim)); return; }
  for (let i = 0; i < 24; i++) { const a = i * 0.785, d = back + Math.floor(i / 8), q = { x: s.x + Math.sin(a) * d, z: s.z + Math.cos(a) * d }, was = { ...q }; g.walls.resolve(q, 0.35, CURB); stand(g, { x: q.x, y: CURB, z: q.z }); if (Math.hypot(q.x - was.x, q.z - was.z) < 0.05 && !g.city.lots.some(l => onLot(l, q.x, q.z)) && g.walls.clear(q.x, q.z, s.x + (q.x - s.x) * 0.3, s.z + (q.z - s.z) * 0.3, CURB)) break; }
  g.crowd.list = g.crowd.list.filter(a => a.kept !== 'life'); settle(g);
  // Among tables, look at one with somebody at it: the closest may be free.
  const p = g.player, off = (a: { x: number; z: number }) => Math.hypot(a.x - p.x, a.z - p.z), at = 'kind' in s && s.kind === 'cafe' ? g.crowd.list.filter(a => a.kept === 'life' && a.seat && off(a) > 1.6).sort((a, b) => off(a) - off(b))[0] ?? s : s;
  face(g, { x: at.x, y: CURB + 0.8, z: at.z }); g.waypoint = { x: at.x, z: at.z, label };
} });
/** On the pavement a few steps from the building that fits best. */
const finest = (options: Jump['options'], best: (g: Game, l: Lot) => number, label: string): Jump => ({ options, sim: s => { s.state.hour = 13; }, place: g => { const l = [...g.city.lots].filter(q => !q.slant && !q.mark).sort((a, b) => best(g, b) - best(g, a))[0]; giveFob(g.sim, l.id); outside(g, l); mark(g, l, label); } });
/** Beside something people or animals do, once whoever does it has turned up. */
const among = (kind: Doing | Critter, hour: number, options: Jump['options'] = {}): Jump => ({ options, sim: s => { s.state.hour = hour; cash(s, 100); }, place: g => {
  const all = [...(g.city.life?.spots ?? []), ...(g.city.life?.animals ?? [])].filter(q => q.kind === kind); if (!all.length) { pavement(g, home(g.sim)); return; }
  const h = lotPoint(home(g.sim), 0), s = all.sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0], yaw = 'yaw' in s ? s.yaw : 0;
  for (const [d, turn] of [[2.4, 0], [2.4, 0.7], [2.4, -0.7], [3, 1.6], [3, -1.6], [3, 3.1], [5, 0], [5, 3.1]]) { const q = { x: s.x - Math.sin(yaw + turn) * d, z: s.z - Math.cos(yaw + turn) * d }, was = { ...q }; g.walls.resolve(q, 0.35, CURB); stand(g, { x: q.x, y: CURB, z: q.z }); if (Math.hypot(q.x - was.x, q.z - was.z) < 0.05) break; }
  g.crowd.list = g.crowd.list.filter(a => a.kept !== 'life'); settle(g); animalPlay.step!(g, 0.01); face(g, s);
  if (kind === 'cat') { const b = [...beasts(g)].find(([q]) => q.kind === 'cat' && q.hx === q.x && Math.hypot(q.x - s.x, q.z - s.z) < 3)?.[0]; if (b) standBy(g, { ...b, y: b.y + 0.4 }, t => t.label === 'Pet the cat', b.y); }
  if (kind === 'cart') standBy(g, { x: s.x, y: CURB + 1, z: s.z }, t => t.label.startsWith('Buy something'), CURB); // clear of whoever is waiting
  g['aim'](); g.waypoint = { x: s.x, z: s.z, label: 'Look here' };
} });
/** Somebody on the pavement outside home, with the player right by them. */
const passerby = (behind: boolean, weapon: number): Jump => ({
  sim: s => { s.state.weapons.bat = true; },
  place: g => {
    pavement(g, home(g.sim)); g.weapon = weapon as 0 | 1;
    const q = front(home(g.sim), 1.6, 4), who = g.sim.state.people.find(p => p.job === 'street' && !p.crew)!, a = person(g, 'civ', q.x, q.z, who);
    const p = g.player; face(g, q); a.yaw = behind ? p.yaw : p.yaw + Math.PI;
    Object.assign(p, { x: q.x + (p.x - q.x) * 0.35, z: q.z + (p.z - q.z) * 0.35 }); face(g, { x: q.x, z: q.z, y: a.y + 1.4 }); g['aim']();
  },
});

/** Fresh from two hard crashes: the nose and left side pushed in, the windscreen cracked, the left windows out and a front tire gone. */
const dented = (): Harm => ({ ...fresh(), dents: [{ x: -0.5, z: -1, deep: 0.24 }, { x: 0.45, z: -1, deep: 0.1 }, { x: -1, z: 0.15, deep: 0.16 }], glass: [1, 0, 2, 0], tires: [1, 0, 0, 0] });
/** A dented car that was seen being taken, outside a garage whose owner knows the player. */
const carSale = (): Jump => {
  let lot = -1;
  return {
    sim: s => { const b = trusting(s, 25, 0, 'garage', 'chop'); b.dealDay = 0; lot = b.lot; openUp(s, b); cash(s, 100); },
    place: g => { const b = g.sim.bizAt(lot)!, l = g.sim.lot(b), c = park(g, l, 'coupe')!; c.damage = 0.35; g.traffic.look(c, dented()); c.stolen = c.open = true; c.seen = true; g.lastCar = c; counter(g, b); },
  };
};
/** A well-liked player at a shop that will not touch anything crooked. */
const straightShop = (): Jump => {
  let lot = -1;
  return {
    sim: s => {
      const b = shops(s, (b, k) => b.status === 'free' && k !== 'bank' && isStraight(s, b))[0] ?? shop(s, 'corner'), p = owner(s, b);
      p.rel = 30; p.favors = 2; p.met = true; lot = b.lot; openUp(s, b); cash(s, 2000, 20000); s.state.bag.weed = 10;
    },
    place: g => { counter(g, g.sim.bizAt(lot)!); },
  };
};

/** Inside your own shop, looking at one of its machines. */
function inShop(g: Game, kind: FurnKind, which: (f: Furn) => boolean = () => true) {
  const f = g.sim.state.furn.find(x => x.kind === kind && which(x))!, l = g.sim.lot(g.sim.bizAt(f.lot)!), q = g.furnPoint(f);
  stand(g, front(l, -1.5)); if (!standBy(g, { ...q, y: q.y + 0.02 + FURN[kind].h * 0.6 }, t => t.label.includes(FURN[kind].name) || t.label.includes(FURN[kind].name.toLowerCase()), q.y)) face(g, q);
}

/** On the step of a duplex, where somebody looking for work is expecting the player. */
function knockOn(): Jump {
  let who = -1;
  return { options: { size: 9 }, sim: s => {
    s.state.hour = 13; cash(s, 500);
    const duplex = s.city.lots.find(l => houseOf(l) === 'duplex' && s.state.people.some(p => p.job === 'street' && !p.crew && p.lot === l.id)) ?? s.city.lots.find(l => houseOf(l) === 'duplex'), street = s.state.people.filter(p => p.job === 'street' && !p.crew);
    const p = street.find(q => q.lot === duplex?.id) ?? street[0]; if (duplex) p.lot = duplex.id;
    p.met = true; p.rel = s.trustFor('hire', p); who = p.id; expectAt(s, p);
  }, place: g => {
    const p = g.sim.state.people[who], l = g.city.lots[homeLotOf(g.sim, p)], place = livesAt(g.sim, p)!, door = frontDoors(l).find(q => q.place === place), [x, z] = lotFrame(l).at(door?.u ?? entryU(l), -1);
    stand(g, { x, y: CURB, z }); const d = door && g.doors.all.get(door.key); if (d) face(g, d); mark(g, l, `${p.first}'s home`);
  } };
}

// ---------- scenes for what came over from GitHub ----------
const hands = (sim: Sim, n: number) => sim.state.people.filter(p => p.job === 'street' && !p.crew).slice(0, n);
/** A runner of the player's selling on a corner of theirs, with enough on the racks. */
function cornerSet(s: Sim, good: Good, second?: Good) {
  s.state.hour = 17; const b = own(s, shop(s, 'corner', 'laundry', 'video', 'diner')), seller = hands(s, 1)[0], at = s.lot(b).corner; furnish(s, b.lot, 'shelf'); Object.assign(b.store, { weed: 45, vapes: 35, chip: 30 });
  s.state.influence[at] = s.state.influence[at].map((_, f) => (f ? 0 : 80)); s.assign(seller, 'runner', b.lot); openCorner(s, at, seller, good, second); cash(s, 1000); return { at, seller };
}
/** A block made to look all the way like what it sells, and somewhere to see it from. */
function blockLook(good: Good): Jump {
  let at = -1;
  return {
    sim: s => {
      s.state.hour = 17.5;
      // The nearby corner with the most to show: an empty lot or a park to fill, and walls to stand things against.
      const home = s.city.corners.filter(q => q.adj.length), me = lotPoint(s.lot(shop(s, 'corner', 'laundry', 'video', 'diner')), 0);
      const near = home.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)).slice(0, 30);
      const score = (c: number) => { const out = layoutOf(s.city, c, good); return out.items.length + out.spots.length + 6 * new Set(out.items.map(i => i.kind)).size; };
      at = near.map(c => ({ c: c.id, n: score(c.id) })).sort((a, b) => b.n - a.n)[0].c;
      s.state.x.corners.moods[at] = { relaxed: 0, trendy: 0, rough: 0, [good === 'weed' ? 'relaxed' : good === 'vapes' ? 'trendy' : 'rough']: 100 };
      (s.state.x.corners.scenes ??= {})[at] = { good, level: 100, sold: {} };
    },
    place: (g: Game) => {
      const items = layoutOf(g.city, at, good).items, main = items.find(i => i.kind === (good === 'chip' ? 'barrel' : good === 'vapes' ? 'boombox' : 'oils')) ?? items[0] ?? g.city.corners[at];
      // Everything out first, so that the spot picked is not inside a tent.
      stand(g, { x: main.x, z: main.z, y: groundHeight(g.city, main.x, main.z) }); dressBlocks(g, true);
      // Back from the middle of it, on open ground, seeing as much of it as can be seen at once.
      let from = { x: main.x + 8, z: main.z + 8 }, best = -1;
      for (let i = 0; i < 48; i++) for (const d of good === 'weed' ? [13, 15, 17, 11] : [11, 14, 8, 6]) {
        const o = { x: main.x + Math.cos(i * Math.PI / 24) * d, z: main.z + Math.sin(i * Math.PI / 24) * d };
        if (!blockAt(g.city, o.x, o.z) || !g.walls.clear(o.x, o.z, main.x, main.z, CURB) || g.walls.resolve({ ...o }, 1.1, CURB)) continue;
        // Not with a parked car right in front of the eyes.
        if (g.traffic.cars.some(car => { const along = (car.x - o.x) * ((main.x - o.x) / d) + (car.z - o.z) * ((main.z - o.z) / d); return along > -2 && along < 6 && Math.abs((car.x - o.x) * ((main.z - o.z) / d) - (car.z - o.z) * ((main.x - o.x) / d)) < 2.4; })) continue;
        const view = items.filter(q => { const far = Math.hypot(q.x - o.x, q.z - o.z); return far > 2.5 && far < 30 && (q.x - o.x) * (main.x - o.x) + (q.z - o.z) * (main.z - o.z) > 0.75 * d * far && g.walls.clear(o.x, o.z, o.x + (q.x - o.x) * 0.85, o.z + (q.z - o.z) * 0.85, CURB); });
        // A parked show car between here and the middle of it would fill the picture.
        const ux = (main.x - o.x) / d, uz = (main.z - o.z) / d, inWay = items.some(q => { if (q.kind !== 'wreck' && q.kind !== 'tuner' && q.kind !== 'show') return false; const along = (q.x - o.x) * ux + (q.z - o.z) * uz; return along > -1 && along < d && Math.abs((q.x - o.x) * uz - (q.z - o.z) * ux) < 2.6; });
        const seen = view.length + 4 * new Set(view.map(q => q.kind)).size - (inWay ? 12 : 0);
        if (seen > best) { best = seen; from = o; }
      }
      stand(g, { ...from, y: groundHeight(g.city, from.x, from.z) }); face(g, main); dressBlocks(g, true); gather(g);
    },
  };
}
/** A crew the player backs, as far along as `stage`, with the rest set by `more`. */
function crewSet(s: Sim, stage: 0 | 1 | 2, more: (c: CornerCrew, r: Rise) => void = () => {}, hustle = false) {
  const all = s.state.x.rivals.crews.filter(q => !!q.hustle === hustle && q.state === 'here'), c = all.find(q => hustle || GANGS.some(f => borders(s, q.corner, f))) ?? all[0], p = bossOfCrew(s, c); cash(s, 4000); s.state.hour = 15; seeCrew(s, c.corner); p.met = true; p.rel = 20; back(s, c);
  const r = riseOf(s, c)!; r.care = 6; for (let i = 0; i < stage; i++) stageUp(s, c, r); r.up = s.state.day - 9; more(c, r); return c;
}
/** A race meet tonight that has just started, and a car of the player's own. `ok` picks a night that suits the check. */
export function raceNight(s: Sim, ride: { kind: CarKind; tune?: Tune }, ok: () => boolean = () => true) {
  const x = s.state.x.racing; s.state.hour = 20.6; x.known = true; me(s).ride = { kind: ride.kind, color: 0, damage: 0, x: 0, z: 0, yaw: 0, tune: ride.tune };
  for (let i = 1; i < 400; i++) { x.seed = i * 7919; x.drives = []; plan(s, true); if (ok()) break; } x.meet!.next.at = s.now() + 1.5;
}
/** At the meet, beside whoever `at` names, with the player's car in a free place. */
export function byRaces(g: Game, at: string) {
  const s = g.sim, m = meetNow(s)!, spot = spotOf(s, m); stand(g, { x: spot.x, y: groundHeight(g.city, spot.x, spot.z), z: spot.z }); meetOut(g); const free = roomAtMeet(g), ride = me(s).ride; if (free && ride) { g.lastCar = g.traffic.bring(ride, free as Car); keepRide(g); }
  const a = g.crowd.list.find(q => q.kept === at); if (!a) return; const sides = [Math.PI / 2, -Math.PI / 2, Math.PI, 0].map(t => ({ x: a.x - Math.sin(a.yaw + t) * 2.1, y: a.y, z: a.z - Math.cos(a.yaw + t) * 2.1 })), near = (q: Spot) => Math.min(...g.traffic.cars.map(c => Math.hypot(c.x - q.x, c.z - q.z)));
  const out = sides.find(q => near(q) > 2.4 && g.walls.clear(q.x, q.z, a.x, a.z, CURB) && !g.walls.resolve({ ...q }, 0.35, CURB)) ?? sides[0]; g.crowd.list = g.crowd.list.filter(q => q === a || q.kept !== 'racefan' || Math.hypot(q.x - out.x, q.z - out.z) > 1.4); stand(g, out); face(g, { x: a.x, y: a.y + 1.3, z: a.z });
}
/** A few steps from a crew, in front of the shop they hang around at. */
export function byCrew(g: Game, c: CornerCrew) { const l = g.city.lots[c.lot]; stand(g, front(l, 3.4, -8)); crewsOut(g); gather(g); face(g, front(l, 1.7, -3.2)); }
/** On the pavement a few steps along from whoever sells there, on whichever side is clear. */
export function byCorner(g: Game, at: number, far = 4.2) {
  const q = standOf(g, at)!, [sx, sz] = [Math.cos(q.yaw), -Math.sin(q.yaw)], spots = [1, -1].map(k => ({ x: q.x + sx * k * far, z: q.z + sz * k * far })), clear = (o: { x: number; z: number }) => !!blockAt(g.city, o.x, o.z) && g.walls.clear(o.x, o.z, q.x, q.z, CURB) && !g.walls.resolve({ ...o }, 0.35, CURB), o = spots.find(clear) ?? spots[0];
  stand(g, { ...o, y: groundHeight(g.city, o.x, o.z) }); gather(g); face(g, q);
}
/** A shop of your own with these pieces in it and these people on the payroll, seen from just inside the door. */
const staffed = (pieces: FurnKind[], roles: ('operator' | 'runner' | 'guard')[], more?: (sim: Sim, lot: number) => void, look?: FurnKind): Jump => {
  let lot = -1;
  return {
    sim: s => { const b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')); lot = b.lot; cash(s, 3000, 3000); for (const k of pieces) furnish(s, lot, k); hands(s, roles.length).forEach((p, i) => s.assign(p, roles[i], lot)); more?.(s, lot); },
    place: g => { if (look) inShop(g, look); else { const l = g.sim.lot(g.sim.bizAt(lot)!); stand(g, front(l, -1.4)); face(g, front(l, -6)); } },
  };
};
/** On the pavement at home with this much to spend. */
/** A gallery of the player's own, with a bar and something already on the walls. */
const gallery = (): Jump => {
  let lot = -1;
  return {
    sim: s => {
      lot = galleryLots(s)[0]; own(s, s.bizAt(lot)!); cash(s, 30000, 5000); s.state.hour = 12; furnish(s, lot, 'housebar');
      for (const o of offers(s).slice(0, 2)) buyPiece(s, lot, o.key, false);
    },
    place: g => { const l = g.sim.lot(g.sim.bizAt(lot)!); stand(g, { ...lotPoint(l, 1.5), y: CURB }); face(g, lotPoint(l, 4)); },
  };
};
const flush = (money: number, more?: (sim: Sim) => void): Jump => ({ sim: s => { cash(s, money, 20000); more?.(s); }, place: g => pavement(g, home(g.sim)) });
/** On the pavement outside one of these buildings. */
/** A shopkeeper's package, or their parcels, waiting at a pickup of the given kind, with the player standing by it. */
const pickup = (kind: 'run' | 'fetch', spot: SpotKind, hour: number): Jump => {
  let at = -1;
  return {
    sim: s => {
      s.state.hour = hour; const b = trusting(s, 20, 1, 'bar', 'diner', 'corner'), p = s.state.people[b.owner], x = s.state.x.missions; x.jobs = [];
      const stops = kind === 'fetch' ? [p.lot] : s.state.biz.filter(q => q.faction === -1 && q.lot !== p.lot && q.lot < 1000 && !['bank', 'home'].includes(s.kind(q))).slice(0, 3).map(q => q.lot);
      const j: Big = { id: x.next++, kind, giver: p.id, due: s.now() + BIG[kind], rewards: [{ kind: 'cash', n: 300 }, { kind: 'favors', n: 2 }], ready: false, item: 'parcel', n: stops.length, got: 0, stops, car: '' };
      x.jobs.push(j); setUp(s, j);
      // The kind of hiding place this check is about, wherever the city has one.
      for (let i = 0; i < 40 && j.pick!.kind !== spot; i++) j.pick = pickupNear(s, p.lot, new Rng(s.state.seed + i));
      at = j.pick!.lot;
    },
    place: g => { const l = g.city.lots[at]; outside(g, l); mark(g, l, 'Pickup'); },
  };
};
const before = (pick: (sim: Sim) => Lot, label: string, more?: (sim: Sim) => void): Jump => {
  let lot = -1;
  return { sim: s => { cash(s, 3000, 20000); lot = pick(s).id; more?.(s); }, place: g => { const l = g.city.lots[lot]; outside(g, l); mark(g, l, label); } };
};
/** Level six and the work behind them, so that they are ready to be made a captain. */
function season(sim: Sim, p: Parameters<typeof learn>[1]) {
  while (memberOf(sim, p).level < CREW.captain) learn(sim, p, 10);
  for (const [deed, n] of POSTS.foreman.needs) for (let i = 0; i < n; i++) learn(sim, p, 0, deed);
}

/** A captain in a cell, seen from in front of the sergeant who could let them go. */
function cells(): Jump {
  let d = 0;
  const base = staffed(['shelf'], ['operator'], s => { const [p] = s.crew(); season(s, p); promote(s, p, 'foreman'); arrest(s, p); d = heldIn(s, p); const o = officerOf(s, d); o.rel = 40; o.favors = 1; o.met = true; s.state.x.unlocks.cops.push(d); });
  return { sim: base.sim, place: g => { const l = streetPosts(g.sim, d)[0], q = standAt(l), f = outwardYaw(l); outside(g, l); stand(g, { x: q.x - Math.sin(f) * 1.9, y: g.player.y, z: q.z - Math.cos(f) * 1.9 }); face(g, q); mark(g, l, rankName(officerOf(g.sim, d))); } };
}

// ---------- the list ----------
type Item = Omit<Check, 'group'>;
const group = (name: string, list: Item[]): Check[] => list.map(c => ({ ...c, group: name }));
const map = (id: MapKind, expect: string): Item => ({ id: `map-${id}`, title: `${MAPS[id].name} map`, go: roof(id), expect, todo: 'Press M for the map, then F to fly the drone up (Space rises, C sinks) and look over the city. Walk or drive a few streets.' });

/** A run-down building of the player's own, with its damage, and materials on the racks. */
function ownWreck(s: Sim): number {
  s.state.bank = 20000; s.state.dirty = 3000; s.state.hour = 10;
  const lot = forSale(s)[0]; if (lot !== undefined) buyBuilding(s, lot);
  Object.assign(s.bizAt(s.city.home)!.store, { lumber: 30, bricks: 20, pipes: 24, sheet: 12 });
  return landOf(s).building;
}
/** In front of the first of these that is broken. */
function atFault(g: Game, kinds: FaultKind[]) {
  const f = kinds.map(k => broken(g.sim).find(q => q.kind === k)).find(Boolean) ?? broken(g.sim)[0]; if (!f) return;
  const at = faultAt(g, f), to = thingAt(g, f); if (!at || !to) return;
  stand(g, at); face(g, { x: to.x, z: to.z, y: to.y + (f.kind === 'windows' ? 1.5 : 1) });
}
/** In the ground floor hall of the player's building. */
function atHall(g: Game) {
  const s = dirtSpots(g.sim, HALLS)[0]; if (!s) return;
  stand(g, { x: s.x, y: s.y, z: s.z }); face(g, { x: s.x, y: s.y, z: s.z - 1 });
}
export const CHECKS: Check[] = [
  ...group('New 1: your crew', [
    { id: 'gh-crew-levels', title: 'Crew who level up', todo: 'Open the phone (Tab), then Empire, and open a worker\u2019s card. Choose a skill for them. Then watch them work for a day and look at their level again.', expect: 'The card shows a level and skills to choose. A chosen skill is listed and counts, and they learn more as they work.',
      go: staffed(['still', 'shelf'], ['operator', 'runner'], (s, lot) => { Object.assign(s.bizAt(lot)!.store, { sugar: 24 }); for (const p of s.crew()) while (memberOf(s, p).level < 3) learn(s, p, 10); }) },
    { id: 'crew-shifts', title: 'Shifts for crew', todo: 'You are in your own place, just before 8 PM. One of your people works days and the other nights. Watch them, or wait outside the door, until one has left and the other has come in. Then open Empire on the phone, pick one of them and change their shift.', expect: 'The first walks out and off down the street, and the second walks up and goes in. The card shows Days, Nights and Around the clock, what each costs and how many shifts are filled.',
      go: staffed(['still', 'shelf'], ['operator', 'operator'], (s, lot) => { Object.assign(s.bizAt(lot)!.store, { sugar: 24 }); const [a, b] = s.crew(); setShift(s, a, 'day'); setShift(s, b, 'night'); s.state.hour = 19.4; }) },
    { id: 'crew-needs', title: 'Tired crew', todo: 'One of your people has worked around the clock for days. Open Empire on the phone and pick them. Answer them, bring them a coffee, buy them noodles, then give them a night off.', expect: 'Their row in the list is marked, with "wants a word" in red. Their card has an energy bar, a meal boost and a style, like yours. Coffee and food raise the bar, and after a night off is given they stop work and the list says when they are back.',
      go: staffed(['still', 'shelf'], ['operator', 'guard'], (s, lot) => { Object.assign(s.bizAt(lot)!.store, { sugar: 24 }); const [a] = s.crew(); setShift(s, a, 'all'); s.state.hour = 12; s.state.x.wellbeing.crew[a.id] = { ...bodyOf(s, a), energy: 28, clean: 0.5, asked: s.state.day, waiting: true }; }) },
    { id: 'crates-carried', title: 'Workers carrying crates', todo: 'Stand in your shop and watch your operator and your runner go between the machines, the rack and the door. Then start "Delivery routes and vans" and watch the driver at each stop.', expect: 'Whoever is taking goods somewhere holds a crate in both arms and puts it down to work. The runner leaves with one and comes back without. A driver carries one in where the van is unloading or selling, and out where it is loading or buying. Loaders on the docks and in industrial districts carry boxes the same way, on the flat of both hands as they walk.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')); lot = b.lot; for (const k of ['still', 'bottler', 'dryer', 'shelf'] as const) furnish(s, lot, k); Object.assign(b.store, { sugar: 24, paper: 4, weed: 24 }); cash(s, 1500);
        s.state.people.filter(q => q.job === 'street').slice(-3).forEach((p, i) => s.assign(p, i < 2 ? 'operator' : 'runner', lot)); }, place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!); stand(g, front(l, -1.4)); face(g, front(l, -6)); } }; })() },
    { id: 'crew-orders', title: 'Standing orders', todo: 'Three of your people have worked around the clock and are tired. Open Empire on the phone, then Standing orders. Give everybody meals and "Pay more", then give your operators their own orders with a night off when tired. Close the phone and let a few hours pass.', expect: 'Within the hour the tired ones are fed and the one who wants a word is answered. Operators go home one at a time, not all at once. The page shows what has been spent today and stops at the limit you pick.',
      go: staffed(['still', 'shelf'], ['operator', 'operator', 'guard'], (s, lot) => { Object.assign(s.bizAt(lot)!.store, { sugar: 24 }); s.state.hour = 12; for (let c = 0; c < 8; c++) s.state.influence[c][0] = 100; s.crew().forEach((p, i) => { setShift(s, p, 'all'); s.state.x.wellbeing.crew[p.id] = { ...bodyOf(s, p), energy: 28 + i, asked: s.state.day, waiting: i === 2 }; }); }) },
    { id: 'new-phone', title: 'The new phone design', todo: 'Open the phone (Tab). Click an alert, then look round Empire and Jobs. In Empire, drag somebody onto a machine, the door and another place, open All Crew, and press Auto-assign. Open something from there and press Esc to come back. In Jobs, click down the list, plan one, and mark the way. Press M for the map and the number keys for sections. Use "Classic menus" at the bottom to compare, and Help, Settings to come back.', expect: 'A rail of sections on the left. Alerts take you to the thing itself. Empire shows a floor of stations with the worst first. A dragged worker wears a badge where you drop them, and clicking the badge takes them off. Jobs lists what is on with the most urgent first, and the one picked shows its plan, what is underway or the pay to collect. Esc steps back one screen before it closes the phone.' },
    { id: 'gh-crew-trouble', title: 'Crew hurt or in jail', todo: 'One of your people is in jail and another is badly hurt. From Empire on the phone, pay the bail on one card and send a doctor on the other.', expect: 'Neither works until sorted. Bail brings one straight back, and the doctor makes the other heal much faster. In Empire their rows are red in jail and orange when badly hurt, and the People page lists them first.',
      go: staffed(['shelf'], ['operator', 'runner'], s => { const [a, b] = s.crew(); arrest(s, a); wound(s, b, 70, 'in a fight'); }) },
    { id: 'gh-captain', title: 'Captains', todo: 'Open the worker\u2019s card from Empire on the phone and make them your Foreman.', expect: 'They become a captain for good, want more pay, and the card says what all your crew gain from it.',
      go: staffed(['still', 'shelf'], ['operator'], s => season(s, s.crew()[0])) },
    { id: 'gh-lost-case', title: 'A captain in jail', todo: 'One of your captains is in a cell, and the sergeant who has them is ahead of you. Talk to them and have the case lost. Then find your captain under Empire on the phone.', expect: 'The sergeant lists your captain, with a price in cash and a favor, and what bail would be. After you pay, the captain is out at once and back at work. Before you pay, their card shows the two ways out side by side, bail or the sergeant, and you only need one.', go: cells() },
    { id: 'gh-schemes', title: 'Schemes', todo: 'You have a Foreman. Open Empire on the phone, find Schemes, start one, then answer the captain\u2019s questions as hours pass.', expect: 'The captain asks what to do at each step, by phone or in the street, each answer has odds and a cost, and the result is reported. A bar shows how far the scheme is, and while the captain is busy a second one counts down this step.',
      go: staffed(['still', 'shelf'], ['operator'], s => { const p = s.crew()[0]; season(s, p); promote(s, p, 'foreman'); s.state.dirty = 30000; }) },
  ]),
  ...group('New 2: gangs and weapons', [
    { id: 'gh-gangs', title: 'Four rival gangs', todo: 'Open the phone (Tab): look at the Rivals tab and the map (M). One of their bosses wants to see you: agree to meet, go to it, and try making a deal.', expect: 'There are four gangs, each with a boss and their own places. A sit-down is set at a table in a back room or a warehouse, or on a bench in a park or a square, never on the pavement, and a deal shows what it costs and how long it lasts.', go: flush(8000, s => { seeGang(s, 1, false); called(s, 1); }) },
    { id: 'gh-sitdown-room', title: 'A sit-down in a back room', todo: 'You are in the hall, outside the back room or warehouse where a boss is waiting. Open the door, press E at the empty chair and make a deal. Then close the panel.', expect: 'The door is open for you. The boss sits at a table with chairs and somebody stands guard. You sit down across from them to talk, and get up again afterwards. If you attack instead, a badly hurt boss runs out to a car at the kerb and drives off.', go: sitdown(m => m.place >= 0) },
    { id: 'sitdown-trade', title: 'Trading at a sit-down', todo: 'A boss is waiting in the room ahead of you. You have cash and some goods. Sit down with them and look at what they want. Change both sides: add a deal, goods, cash or a cut of your takings, and watch the bar. Offer goods, even some you don\'t have, then try one offer that is too low and a fair one.', expect: 'Goods you offer are yours to deliver within 2 days, and goods you get wait behind a building by their shop. A deal is final: the boss says it is done, gets up and walks out. The boss opens with a price in more than cash. The bar shows how your side compares with what they want. A poor offer is turned down and costs a chance, and a fair one is done on the spot. The Rivals page lists what you agreed, with any daily cut.', go: (j => ({ ...j, sim: (s: Sim) => { j.sim!(s); Object.assign(s.state.bag, { weed: 20, hooch: 12 }); s.state.hostility[1] = 30; } }))(sitdown(m => m.place >= 0)) },
    { id: 'gang-owed', title: 'Keeping your side of a trade', todo: 'You promised the gang some goods, and you have half of them. Hand it to the man waiting with a car in the yard behind the building. Then collect what they owe you from the crate beside him, and read the line at the bottom of the screen.', expect: 'Two of theirs wait with a car behind the building, out of sight of the street. One takes what you carry and says what is still to come. Their crate is on the ground by them. A line shows what you owe and the hours left. Sleep past the time without bringing the rest and they warn you, then your word drops and they turn on you.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { cash(s, 2000); s.state.hour = 13; s.state.hostility[1] = 10; seeGang(s, 1, false); tieOf(s, 1).face = 60; lot = handover(s, 1); const k = shortOf(s, 1)[0], q = yardBy(s.city, lot).crate; s.state.bag[k] = 3; s.state.x.barter.owed.push({ gang: 1, goods: { [k]: 6 }, lot, due: s.now() + 12, by: s.now() + 36, warned: false, worth: 1000 }); s.state.crates.push({ id: s.state.nextId++, item: 'weed', furn: null, n: 10, x: q.x, y: 0.2, z: q.z }); }, place: (g: Game) => { const y = yardBy(g.city, lot), f = lotFrame(g.city.lots[y.lot]), q = { x: y.x + f.nx * 2.6, y: CURB, z: y.z + f.nz * 2.6 }; g.walls.resolve(q, 0.4, CURB); stand(g, q); face(g, y); } }; })() },
    { id: 'gang-feeler', title: 'A gang asks for you', todo: 'A gang has sent word through your guard. Open the Rivals tab (Tab). Have them find out more and sleep a few hours, or wait. Then choose whether to send something ahead or take them along, and set the meeting. Go and sit down, and make a deal.', expect: 'Once the deal is made the boss says it is done, gets up and walks out, and cannot be talked into another. The word names the boss and waits two days. Looking into it says what they want and warns you of a setup. If it is one, and you go alone, they attack when you sit. With your guard beside you they think better of it and talk. Money sent ahead can cool them enough to drop it.',
      go: { sim: s => { cash(s, 3000); s.state.hour = 11; seeGang(s, 1, false); s.state.hostility[1] = 55; const p = s.state.people.find(q => !q.crew && q.job === 'street')!; s.assign(p, 'guard', s.city.home); s.state.x.outreach.feelers.push({ gang: 1, by: p.id, want: 'turf', against: 0, trap: true, until: s.now() + 48, asking: 0, known: false, gift: false, backup: false }); }, place: g => { const l = home(g.sim); stand(g, front(l, 4)); face(g, front(l, 0)); } } },
    { id: 'gh-sitdown-park', title: 'A sit-down in the open', todo: 'The boss is on a park bench this time. Walk over, sit down next to them and talk. Then agree to meet the other boss who wants to see you, from the Rivals tab, and see where it is.', expect: 'There is no table outdoors. The bench stands in a park or square, well away from the road and from any door. The next place is picked at random. If you attack the boss, they fight until badly hurt, then run to their car at the nearest kerb and drive off.', go: sitdown(m => m.place < 0) },
    { id: 'gh-murder-board', title: 'The murder board', todo: 'Press E at the corkboard in front of you. Click photos and gang names, and choose "Go after them" for somebody. Then press X to box the board up, and put it down again in another spot.', expect: 'Each gang has its own board, with the boss on top and string down to the rest. Some people have a name, a job and habits written down, others are a blurred photo. People you know nothing about are not shown. The photos on the board in the room match.',
      go: { sim: s => { cash(s, 3000); for (const g of [1, 2, 3] as const) dig(s, g, [0, 16, 9, 4][g]); const f = filesOf(s, 1).find(q => !isBoss(s, q))!; findOut(s, f, 'name'); f.scars = 1; f.alias = 'Stitches'; f.grudge = 80; f.past = ['Day 1: Back on the street, looking for you']; const dead = filesOf(s, 2).find(q => !isBoss(s, q))!, d = memberBy(s, dead.who)!; die(s, d.o, d.m, true); s.state.x.rivals.outfits[1].war = 0; furnish(s, s.city.home, 'corkboard'); },
        place: g => { const f = g.sim.state.furn.find(q => q.kind === 'corkboard')!, q = g.furnPoint(f); stand(g, q); standBy(g, { ...q, y: q.y + 1.2 }, t => t.label.startsWith('Look at the murder'), q.y); } } },
    { id: 'gh-new-face', title: 'Getting to know a gang', todo: 'Stand here a moment and look at the people outside this shop. Talk to one of them and ask what it would take to talk about the others. Then open the Rivals tab (Tab).', expect: 'A message says you have seen a new face. Talking to somebody tells you their name. Somebody who can be bought tells you about others for money, and the rest turn you down.',
      go: theirShop(s => { tieOf(s, 1).face = 30; }) },
    { id: 'gang-strangers', title: 'Gang members who don\'t trust you', todo: 'You are a stranger here. Stand by the door of this shop until the people outside lose patience. Then start this check again and talk to them: pass the time and buy a drink.', expect: 'One walks over and tells you to go, and in about half a minute they attack. Talking makes them easier with you, but they give no name, buy nothing in bulk and carry no message to the boss until they know you. The Rivals tab shows how they see you.', go: theirShop(() => {}) },
    { id: 'police-help', title: 'Police step in when you are attacked', todo: 'A gang member is about to go for you with an officer up the pavement. Keep your hands empty and do not hit back. Then start this check again and punch them first.', expect: 'The officer comes over, the attacker runs or is put on the ground, and you are not wanted. If you hit first, nobody comes to help you. With no officer in sight, somebody nearby calls and officers arrive a little later.',
      go: { sim: s => { s.state.health = 100; }, place: g => { pavement(g, home(g.sim)); const q = front(home(g.sim), 1.6, 1.4); face(g, q); person(g, 'goon', q.x, q.z, null).gang = 1; g.crowd.list.at(-1)!.mode = 'fight'; const c = front(home(g.sim), 1.6, 16); person(g, 'cop', c.x, c.z, null); } } },
    { id: 'gang-chain', title: 'The way up to a boss', todo: 'One of the people outside this shop agreed to hear you out. Pay them, or hand over the goods they want. Then follow the Rivals tab to the right hand, leave the deposit, and sleep at home until the boss gets in touch. Agree to meet, and go.', expect: 'Each step names the next person and where they stand. No boss stands outside a shop at any hour. The boss contacts you within a day, and you say yes from the Rivals tab or through their people. You get the deposit back when you sit down, and lose it if you stay away.', go: theirShop(s => { const t = tieOf(s, 1); t.face = 40; sendWord(s, 1); s.state.hour = 12; t.at = 0; chain.hour(s); s.state.hour = 13; }) },
    { id: 'gh-nemesis', title: 'An enemy who came back', todo: 'Somebody you once left for dead is coming for you, with a friend. Fight them with the pistol (3), then search whoever goes down.', expect: 'They call out to you by what happened last time. If one of them is still breathing you can make sure they stay down. If they beat you, the screen at the clinic says who did it on a line of its own, and they are tougher next time.',
      go: { sim: s => { cash(s, 500); giveWeapon(s, 'pistol', 60); const f = filesOf(s, 2).find(q => !isBoss(s, q))!; findOut(s, f, 'name'); f.scars = 1; f.alias = 'Lazarus'; f.level = 3; s.state.x.nemesis.due = f.who; s.state.hour = 14; }, place: g => { const l = home(g.sim); stand(g, front(l, 2)); face(g, front(l, 12)); } } },
    { id: 'gh-rankings', title: 'City rankings', todo: 'Open the phone (Tab) and the Rivals tab. Look at City rankings at the top, and click Money, Sales, Corners and People. Close the phone, sell something, and look at Sales again.', expect: 'You are listed with every gang, best first, each in its own color with a number. Your own sales go up at once. Gang figures are rough.', go: flush(12000) },
    { id: 'gh-corner-crews', title: 'Corner crews', todo: 'Walk up to the two people ahead, who hold this corner, and talk to them. Ask to be let in, and look at Work: switch between the jobs and lend them things.', expect: 'You cannot sell there until they allow it or are gone. The chance that a job works starts low and goes up with what you lend. Sleep, and a message says how it went. If it went wrong, what you lent is gone.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { cash(s, 3000); s.state.weapons = { bat: true, pistol: true, ammo: 24 }; s.state.bag.burners = 4; seeGang(s, 1, false); s.state.hour = 13; lot = s.state.x.rivals.crews[0].lot; }, place: (g: Game) => { const l = g.city.lots[lotOf(lot)]; const y = outwardYaw(l), at = (out: number) => { const q = lotPoint(l, -out); return { x: q.x + Math.cos(y) * 4, y: CURB, z: q.z - Math.sin(y) * 4 }; }; stand(g, at(5.5)); face(g, at(1.7)); mark(g, l, 'Corner crew'); } }; })() },
    { id: 'tied-shop', title: 'An exclusive deal with a shop', todo: 'This shopkeeper trusts you. Ask them to buy only from you. If they say no, wait two days and ask again. Then look at what they want and pay, and at the Empire tab.', expect: 'You see the price and the chance of a yes before you ask, and pay only if they agree. After that they pay a little more, want half as much again from the next day on, and the Empire tab lists the shop with the days left.',
      go: atShop(24, 0, 4000, ['bar', 'corner', 'diner', 'barber']) },
    { id: 'crew-gossip', title: 'Hearing about a corner crew', todo: 'Talk to this shopkeeper, who trusts you, and ask who does odd jobs around here. Then open the Rivals tab (Tab) and the map (M).', expect: 'They name somebody and say where to find them. The crew is on the Rivals tab and the map from then on, and was not before.',
      go: (() => { const lots = (s: Sim) => s.state.biz.filter(b => b.owner >= 0 && b.lot < 1000 && b.faction === -1 && b.status === 'free' && !!knowsOf(s, s.state.people[b.owner])); let lot = -1; return { sim: (s: Sim) => { cash(s, 1500); s.state.x.unlocks.all = false; const b = lots(s)[0]; lot = b.lot; openUp(s, b); const p = s.state.people[b.owner]; p.rel = 30; p.met = true; }, place: (g: Game) => counter(g, g.sim.bizAt(lot)!) }; })() },
    { id: 'pool-hall', title: 'The pool hall', todo: 'It is evening, and you are inside the pool hall. Walk up to the people at the tables and talk to a crew leader. Open the Rivals tab (Tab) and mark the pool hall.', expect: 'Pool tables, a bar and a jukebox. Corner crews you have not met are named as you walk up. They offer the same work they do on their corner, and the pavement on their corner is empty at this hour.',
      go: hangout('hall', 20) },
    { id: 'gaming-den', title: 'The gaming den and hustle crews', todo: 'You are inside the gaming den. Talk to one of the people here who has a name. Under Work, try each job and see what they ask to borrow. Lend them something, send them out, and sleep at home.', expect: 'Arcade cabinets, screens and a server rack. Their jobs are Hustle, Scrub, Dig and Press, not Hit, Rob or Hold, and there is no corner to pay for. By morning a message says how it went, and lent phones or parts are gone.',
      go: hangout('den', 15) },
    { id: 'own-pool-hall', title: 'Your own pool hall', todo: 'You own this place and it has a pool table and a punching bag. Use the table, click on the punching bag five times, come back after 6 PM for a corner crew, look at who is waiting, stand one a game and sign one on. Order > Pool & games sells the furniture.', expect: 'Two people play at the table, looking for work. After a game you learn more about one, including whether there is something wrong. Signing them puts them on your payroll as a guard. The bag thuds and on the fifth punch you are warmed up. Most evenings two of a corner crew are by the table.',
      go: ownSpot(['pooltable', 'punchbag'], ['muscle', 'muscle'], 19) },
    { id: 'own-den', title: 'Your own gaming den', todo: 'You own this place and it has an arcade cabinet and a LAN desk. Walk up to the players and talk to them (E), or use the cabinet. Sign on the hustler or the hacker.', expect: 'People play at the cabinet and the desk. The hustler joins as a runner and the hacker on cyber security. A card table or slot machine can share the room.',
      go: ownSpot(['arcade', 'gamedesk'], ['hustler', 'hacker'], 15) },
    { id: 'local-board', title: 'The local board', todo: 'Sit at the computer in your place and open Board. Write back to whoever is looking for work. Then open the Rivals tab (Tab).', expect: 'A post under a made-up name. Writing back tells you where the den is, and the crew is listed under Hustle crews from then on. It is not on your map or the Rivals tab before.',
      go: staffed(['computer'], [], s => { s.state.x.unlocks.all = false; }) },
    { id: 'gh-weapons', title: 'New weapons', todo: 'Press 2 again and again for the things to swing, and 3 for the guns. Try them on the two gang members.', expect: 'Each key steps through what you own. Each weapon looks and hits differently, and the guns share their rounds.',
      go: (() => { const g = lookouts(); return { ...g, sim: (s: Sim) => { g.sim!(s); for (const id of ['crowbar', 'blade', 'snub', 'shotgun', 'smg', 'rifle'] as const) giveWeapon(s, id, 12); } }; })() },
    { id: 'gunplay', title: 'Aiming and bullets', todo: 'Press 3 for a gun and hold the right button to aim. Shoot near and far, then from the hip. Press 3 again for the others, and try the rifle. Let them shoot back.', expect: 'The view closes in on the sights and you walk slower. A streak leaves the tip of the gun, with a flash, smoke and a spent casing. Bullets take a moment to arrive and drop over a long way. Walls, pavements and shop windows keep a hole, with dust and chips. Moving makes you harder to hit.',
      go: (() => { const g = lookouts(); return { ...g, sim: (s: Sim) => { g.sim!(s); for (const id of ['pistol', 'snub', 'shotgun', 'smg', 'rifle'] as const) giveWeapon(s, id, 30); } }; })() },
  ]),
  ...group('New 3: fronts and moving goods', [
    { id: 'gh-fronts', title: 'Fronts that grow', todo: 'Talk to the person in your front, or open the shop from Empire. Grow into the next corner, then ask nearby shopkeepers for protection money.', expect: 'Growing takes hours and costs money each day. Only shops on corners you hold can be asked, and one who refuses can be pushed.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = shop(s, 'corner', 'laundry', 'video', 'diner'); s.signOver(b, 'front'); lot = b.lot; openUp(s, b); cash(s, 8000, 8000); }, place: (g: Game) => { counter(g, g.sim.bizAt(lot)!); } }; })() },
    { id: 'gh-envelopes', title: 'Protection envelopes', todo: 'Some shops near your front pay you. Sleep a few days, then collect the envelopes at your front.', expect: 'The money does not go to the bank by itself. Envelopes pile up at your nearest place until you or a runner take them.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = shop(s, 'corner', 'laundry', 'video', 'diner'); s.signOver(b, 'front'); lot = b.lot; for (const o of shops(s, o => o.status === 'free' && o.lot !== lot && s.lot(o).corner === s.lot(b).corner)) o.protect = true; cash(s, 3000); s.advance(48); me(s).energy = 100; }, place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!); stand(g, front(l, -1.4)); face(g, front(l, -5)); } }; })() },
    { id: 'gh-routes', title: 'Delivery routes and vans', todo: 'Talk at this garage and buy a vehicle. Open Empire on the phone, give your worker its keys, plan a route with two stops and start it.', expect: 'The van shows on the map and drives the round, loading and selling as planned. Your driver is only ever in one place: at each stop they climb out, walk to the door, rack or counter, walk back and climb in, and only then does the van leave. Wear and police checks can stop it.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = shop(s, 'garage', 'chop'); lot = b.lot; openUp(s, b); cash(s, 40000, 20000); const h = own(s, shop(s, 'corner', 'video', 'diner')); h.store.weed = 40; s.assign(hands(s, 1)[0], 'runner', h.lot); }, place: (g: Game) => { counter(g, g.sim.bizAt(lot)!); } }; })() },
    { id: 'gh-smuggling', title: 'Smuggling by rail and river', todo: 'You are in the freight office by the rail station. Talk to the station master, then look at the Smuggling tab on the phone and follow its steps. The dockmaster works the same way, from the longshoremen\'s hall by the pier.', expect: 'Both contacts are indoors, in a room that is never locked, and the tab marks it on your map. It lists what is needed to get in. Once in, you can sell in bulk, send for goods and collect the crates when they land.',
      go: (() => ({ sim: (s: Sim) => { cash(s, 8000, 8000); s.state.bag.weed = 20; }, place: (g: Game) => inRoom(g, 'rail') }))() },
    { id: 'dock-hall', title: 'The longshoremen\'s hall', todo: 'You are in the hall by the pier, a big warehouse, with crates of fake top shelf in the car outside. Walk into the office at the far side and talk to the hall steward. Then talk to the dockmaster, who knows you, and ask to be introduced. Talk to the steward again and sell.', expect: 'The warehouse is high and roomy, with a big door on the street, and an office and a break room open off it. The steward turns you away until somebody has introduced you. After that they buy only whisky, top shelf, cigars and cured jars, by the full barrel and above street price, until the hall is full. There is room for one more barrel each morning.',
      go: (() => ({ sim: (s: Sim) => { cash(s, 3000); s.state.x.smuggling.open.sea = true; const p = contact(s, 'sea'); p.rel = 15; p.met = true; s.state.trunk = [0, 1, 2].map(() => ({ item: 'topshelf' as const, furn: null, n: 16 })); }, place: (g: Game) => { const l = g.city.lots[lotOf(roomFor(g.sim, 'sea'))]; inRoom(g, 'sea'); g.lastCar = park(g, l, 'sedan'); } }))() },
    { id: 'rare-imports', title: 'Rare imports', todo: 'You are in the hall by the pier and the steward knows you. Talk to them and buy crates off the ship. Then open the Smuggling tab, mark a shop that pays for it, go there and sell.', expect: 'The steward sells one crate each of three kinds, and the next ship brings three others: cognac, saffron, raw emeralds, mountain coffee, unreleased sneakers, prototype processors, raw silk, French perfume, import pressings, designer bags and designer glasses. No shop or machine ever has these. Shops of many kinds around the city pay far more than you did, but each takes only half a crate of a kind until the next ship.',
      go: (() => ({ sim: (s: Sim) => { cash(s, 12000); s.state.x.hall.vouched = true; for (const k of rareOn(s.state.day)) for (const b of rareBuyers(s, k, lotPoint(s.city.lots[lotOf(roomFor(s, 'sea'))], 0), 4)) { const p = s.state.people[b.owner]; p.rel = Math.max(p.rel, 15); p.met = true; } }, place: (g: Game) => { inRoom(g, 'sea'); const a = g.crowd.list.find(o => o.person === buyer(g.sim)), y = placeY(g.city, roomFor(g.sim, 'sea')); if (a) standBy(g, { x: a.x, y: y + 1.4, z: a.z }, t => t.label.startsWith('Talk to the hall'), y); } }))() },
    { id: 'designer-imports', title: 'Designer bags and glasses', todo: 'A ship with designer goods is in and the steward knows you. Buy the designer bags and glasses, then mark a shop from the Smuggling tab and sell.', expect: 'Both can be had only here. A crate of 4 designer bags or of 8 designer glasses costs a few thousand dollars, and shops pay far more.',
      go: (() => ({ sim: (s: Sim) => { s.state.day = 10; cash(s, 12000); s.state.x.hall.vouched = true; for (const k of rareOn(s.state.day)) for (const b of rareBuyers(s, k, lotPoint(s.city.lots[lotOf(roomFor(s, 'sea'))], 0), 4)) { const p = s.state.people[b.owner]; p.rel = Math.max(p.rel, 15); p.met = true; } }, place: (g: Game) => { inRoom(g, 'sea'); const a = g.crowd.list.find(o => o.person === buyer(g.sim)), y = placeY(g.city, roomFor(g.sim, 'sea')); if (a) standBy(g, { x: a.x, y: y + 1.4, z: a.z }, t => t.label.startsWith('Talk to the hall'), y); } }))() },
    { id: 'envelope-burglars', title: 'Envelopes can be stolen', todo: 'Envelopes from earlier are waiting inside your safehouse door. Leave them there and sleep for a week or two, then read the messages. Add a camera, post a guard and compare. Or pick them up and lock the money in a safe.', expect: 'Empire warns there is no camera or guard. Now and then somebody breaks in overnight and takes the envelopes along with any loose cash. Ones that arrived that same night are left until the next. A camera and a guard make it rare, and money in a safe stays.',
      go: { sim: s => { const lot = s.city.home; furnish(s, lot, 'safe'); s.state.x.fronts.tills[lot] = 600; cash(s, 3000); }, place: (g: Game) => atHome(g) } },
  ]),
  ...group('New 4: clubs and city hall', [
    { id: 'gh-club', title: 'Running a club', todo: 'It is evening and your place has a club bar. Press E on it, open the doors, set prices and stock it. Come back after closing. Then choose Take the stock out and box the bar up.', expect: 'The stock lands in crates and the bar boxes up. While it is open, guests come in, buy your goods for about twice the street price and dance or sit. The till fills and the corner gains respect.',
      go: staffed(['clubbar', 'booth', 'jukebox'], [], (s, lot) => { Object.assign(s.bizAt(lot)!.store, { hooch: 20, weed: 20 }); s.state.hour = 21; }, 'clubbar') },
    { id: 'cellar-clubs', title: 'Washrooms, balconies and VIP rooms', todo: 'You are inside a two-storey cellar club at night. Take the stair on your left up to the balcony and look into the VIP rooms. Come down and find the washroom by the way in. Then leave by the building stairs to the street and come back.', expect: 'The club is finished as a neon dive, gold art deco or an industrial rave, with a bar, and at the far end or under the balcony a DJ and dance floor, a live band on a stage, a cabaret with a grand piano and supper tables, or a card room with gaming tables and a cashier cage. Which one differs from club to club. It has a high ceiling, booths under a balcony and walled VIP rooms on it. The washroom is a room of its own with stalls, a basin and a doorway. You can walk every stair both ways without sticking. A club you already own is no deeper than before.',
      go: (() => { const deep = (city: Game['city']) => city.lots.find(l => planOf(city, l.id).levels.some(v => v.rooms.some(r => r.deck)))!; return { sim: (s: Sim) => { s.state.hour = 22.5; }, place: (g: Game) => { const l = deep(g.city), v = planOf(g.city, l.id).levels[0], r = v.rooms.find(q => q.deck)!, door = v.openings.find(o => o.type === 'inner' && Math.abs(o.v - r.v1) < 0.3)!; const at = (u: number, w: number) => { const [x, z] = lotFrame(l).at(u, w); return { x, z }; }; stand(g, { ...at(door.u, r.v1 - 0.8), y: v.y }); face(g, at(door.u + 2, r.v0)); } }; })() },
    { id: 'gh-sergeants', title: 'Police sergeants', todo: 'Open the City tab on the phone and find the sergeant for this district. Visit them, talk, give something, and offer a deal once they trust you.', expect: 'With a deal, small crimes there do not bring police and gambling houses are not raided, for about two weeks.', go: flush(5000) },
    { id: 'gh-elections', title: 'Elections and laws', todo: 'Campaign time has started. On the City tab, back a candidate, run events and put up posters. Visit City Hall to change a law.', expect: 'The poll moves, votes are counted on day 14 at 8 PM, and influence lets you pass or repeal laws that change prices, bribes or heat.',
      go: flush(12000, s => { s.state.day = 10; s.state.x.politics.influence = 12; }) },
    { id: 'city-hall', title: 'The new City Hall', todo: 'Walk up the square and in at the doors. Talk to the clerk at the counter, then go through to the council chamber and look in on the records office and the mayor\'s office.', expect: 'A stone hall with columns and a copper dome, on a square of its own. Inside, everything is solid where it looks solid, nothing blocks a doorway, and the clerk opens the list of laws.',
      go: { sim: s => { cash(s, 3000, 20000); s.state.hour = 12; s.state.x.politics.influence = 12; }, place: g => { const l = cityHall(g.sim); if (!l) return atHome(g); stand(g, front(l, 9)); face(g, front(l, 0)); mark(g, l, 'City Hall'); } } },
    { id: 'council-offices', title: 'Council offices', todo: 'You are in the office of the council member for your ward. Talk to them. Then open the City tab, pick another ward, use "Mark their office" and go there.', expect: 'Each seat holder is in a furnished office from 9 AM to 9 PM instead of on the pavement, the door is never locked, and the phone leads you to the right building and floor.',
      go: councilOffice },
  ]),
  ...group('New 5: people and favors', [
    { id: 'gh-favors', title: 'Favors and asking around', todo: 'Talk to the shopkeeper, who owes you favors. Choose "Ask for something else": ask who is buying, who wants work and what is going on.', expect: 'Each answer costs a favor, points you to a real person or place and marks it. Invitations to dinners and poker nights can come this way.',
      go: atShop(20, 5, 2000, ['bar', 'diner', 'corner']) },
    { id: 'gh-big-jobs', title: 'Bigger jobs', todo: 'Talk to the shopkeeper and ask about something bigger. Take the job and see it through.', expect: 'The job says what is wanted and by when. Parcels and packages have to be collected first, from a dead drop, a car trunk, a basement or a back room. When done you pick one reward, such as cash or favors.', go: atShop(20, 1, 3000, ['bar', 'diner', 'corner']) },
    { id: 'gh-hotels', title: 'Hotel orders', todo: 'Walk into the marked hotel and find the manager. Sign a standing order, then deliver it at the service door behind the stairs.', expect: 'With enough trust the manager orders one product every three days. Two missed orders end the deal.',
      go: before(s => s.city.lots[hotelsOf(s.city)[0].lot], 'Hotel', s => { const h = s.state.x.missions.hotels[0]; if (h) { const p = s.state.people[h.who]; p.rel = 20; p.met = true; } s.state.bag.weed = 30; }) },
  ]),
  ...group('New 8: jobs with a pickup', [
    { id: 'job-basement', title: 'A package in a basement', todo: 'Ask nobody: the job is already taken. Go in at the marker, take the stairs down and pick up the bag in the lock-up. Take it to the shopkeeper who asked.', expect: 'A gold diamond floats over the doorway, and over the bag once you are inside. The lock-up is open for you. You hold no parcel until you pick it up, and then a green diamond shows where it goes.', go: pickup('fetch', 'basement', 14) },
    { id: 'job-trunk', title: 'Parcels in a car trunk', todo: 'Find the parked sedan near the marker, stand behind it and take the goods from the trunk. Then make the drop-offs.', expect: 'A gold diamond floats over the trunk. The trunk opens and you have three parcels, and a green diamond floats over each place they go. Your map marker follows the drop-offs one after another.', go: pickup('run', 'car', 14) },
    { id: 'job-night', title: 'Drop-offs after dark', todo: 'It is one in the morning. Pick up the bag by the marker, then follow the marker to each drop.', expect: 'A gold diamond floats over the bag, then green ones over the drops. No job points you at a locked door. Where a shop is shut you leave the parcel at a dead drop beside the bins or the front of the building.', go: pickup('run', 'drop', 1) },
  ]),
  ...group('New 9: a livelier city', [
    { id: 'city-towers', title: 'Skyscrapers', todo: 'This is a Large city. Look up at the tower ahead, walk round downtown to see the others, then go in and take the lift to the roof.', expect: 'Several towers stand well over the rest, each with a different top. The lift reaches the highest floor, and the picture stays smooth.', go: finest({ size: 9 }, (_, l) => (l.crown ? l.floors : 0), 'The tallest tower') },
    { id: 'fobs', title: 'Fobs for tall buildings', todo: 'You are in the lobby of a skyscraper. Call the lift and read the floors. Climb the stairs and try a door there. Then either pay the caretaker from the lift panel, or go down to the basement and pick the red key cabinet, and ride up.', expect: 'Upper floors, or every floor above the ground, say Fob only and the lift will not stop there. The stair doors on those floors are locked from the stairs and cannot be picked, but open from the other side. With the fob both let you through. Buildings where you live, own or rent, or where somebody is expecting you, need no fob.', go: { options: { size: 9 }, sim: s => { cash(s, 3000); }, place: g => { const l = [...g.city.lots].filter(q => !q.slant && !q.mark && q.crown && fobFrom(q) === 1).sort((a, b) => b.floors - a.floors)[0] ?? g.city.lots.find(q => fobFrom(q) !== null)!; const [x, z] = lotFrame(l).at(entryU(l), 1); stand(g, { x, y: CURB, z }); const q = g.interiors.landing(l.id, 0); if (!standBy(g, { x: q.button.x, y: CURB, z: q.button.z }, t => t.label === 'Call the lift', CURB)) stand(g, q); } } },
    { id: 'fob-cars', title: 'Cars with key fobs', todo: 'A muscle car is at the kerb. Press E at it and work the fob scanner: turn the dial to the peak, then hold Space. A phone shop or chop shop sells the scanner if you start without one.', expect: 'No slim jim and no wires. The scanner copies the code in two or three parts, the car starts, and three mistakes set off the alarm. Ordinary cars still take the slim jim and wires.', go: { place: g => { g.sim.state.x.fobs.scanner = true; const l = home(g.sim); park(g, l, 'coupe'); stand(g, front(l, SIDEWALK - 1)); face(g, front(l, SIDEWALK + 1.3)); } } },
    { id: 'debt-goods', title: 'A debt at a place that closed down', todo: 'You have a debt to collect from a business that has gone under. Get inside, by the back door if the front is locked, and take valuables until the message says the debt is covered.', expect: 'Each thing you take says how much of the debt it covers, and does not go into your pockets. The job finishes and pays you as soon as it is covered. Anything more you take is yours.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = shop(s, 'corner', 'laundry', 'diner', 'video'), giver = shops(s, q => q !== b && q.faction === -1 && q.owner >= 0 && q.status === 'free')[0], p = s.state.people[giver.owner]; b.status = 'shut'; b.closedUntil = s.now(); lot = b.lot; s.state.hour = 13; openUp(s, giver); p.met = true; p.rel = Math.max(p.rel, 10); s.state.jobs = [{ id: s.state.nextJob++, giver: p.id, kind: 'collect', target: b.lot, item: 'snacks', n: 1, pay: 110, due: s.now() + 72, done: false }]; }, place: (g: Game) => counter(g, g.sim.bizAt(lot)!) }; })() },
    { id: 'fob-locks', title: 'Fob locks on your places', todo: 'Your safehouse has a key fob lock on one of its walls. Look at it, box it up and put it on another wall, then find it under Protect on the Order page of the phone.', expect: 'The lock sits flat against a wall and snaps to the nearest one as you place it. It costs $650 and can be boxed and moved like other equipment. Where one stands, break-ins are much rarer and raids take longer to get in.', go: { sim: s => { cash(s, 2000); furnish(s, s.home().lot, 'fobdoor'); }, place: g => inShop(g, 'fobdoor') } },
    { id: 'city-suburbs', title: 'The suburbs', todo: 'Walk down the street and find a house with one front door and one with two. Go in, walk through to the kitchen and out of the back door, then look upstairs.', expect: 'A single family house has one front door into the living room, a kitchen with a door to a fenced yard, and bedrooms upstairs. A duplex has a front door at each end and is split down the middle. Front and back doors are locked like any home, unless the place is yours.', go: finest({ size: 9 }, (_, l) => (l.yard && !l.biz ? 1 : 0), 'A house in the suburbs') },
    { id: 'knock', title: 'Knocking on a door', todo: 'A contact has sent you to somebody looking for work who lives in one half of a duplex. Press E to knock, hire them on the doorstep or ask to come in first. Then leave, and knock again at another home.', expect: 'The prompt names who lives there. They open the door and talk, "Can I come in?" gets you asked in, and nobody calls the police. "Come work for me" is on the card. Walk away and the door shuts and locks. At other homes somebody may answer, or you are told when they are usually back.', go: knockOn() },
    { id: 'city-lofts', title: 'Loft penthouses', todo: 'Take the lift one floor below the top and go into the penthouse. Then find another with a different layout.', expect: 'The ceiling is two floors high, with windows high up. A loft penthouse has brick and timber and hanging lamps. An open-plan one has a kitchen island and pale stone in one big room. A loft one has 2 or 3 bedrooms off the great room, and an open-plan one 3 or 4 in the widest buildings. Both cost more to buy and rent than the old kind.', go: finest({ size: 9 }, (g, l) => ([...planOf(g.city, l.id).units.values()].some(u => u.grade === 'loft') ? l.floors : 0), 'A loft penthouse') },
    { id: 'city-oldtown', title: 'Districts that look different', todo: 'Start in the old town, then walk or drive through three other districts. The map names them.', expect: 'Each kind of district has a look of its own: shutters and stepped gables here, bay windows in the row houses, balconies on the projects, saw-tooth roofs and stacks by the factories. Abandoned cars on empty lots are rusted shells.', go: finest({}, (g, l) => (g.city.districts[g.city.blocks[l.block].district].kind === 'oldtown' && l.biz ? l.floors : 0), 'The old town') },
    { id: 'city-gas', title: 'A gas station', todo: 'Walk under the canopy, look at the pumps and price sign, and go into the shop. Then drive a car through.', expect: 'The pumps, canopy and sign carry one brand, and the shop is open to walk into and sells goods like other shops.', go: sight('canopy', {}, 12) },
    { id: 'city-garage', title: 'A parking garage', todo: 'Walk in at the marker and go up the ramps to the top. Then take a car up.', expect: 'There are parked cars on the decks, and you can walk and drive in without getting stuck.', go: sight('garage', { size: 9 }, 12) },
    { id: 'city-theater', title: 'The Palace Theater', todo: 'Go in through the foyer and look at the hall behind it.', expect: 'A lit sign outside, a foyer with a box office, and a hall with rows of seats and a stage.', go: sight('theater', { size: 9 }) },
    { id: 'city-capitol', title: 'A capital city', todo: 'This is a capital. Go into the capitol, then look for the museum on the map.', expect: 'A dome stands over the capitol, with a round hall under it. Other types of city have other landmarks.', go: sight('capitol', { size: 9, city: 'capital' }) },
    { id: 'city-resort', title: 'A resort with a wheel', todo: 'This is a resort. Look at the big wheel and wait a little, then come back after dark.', expect: 'The wheel turns slowly, its cabins stay upright, and it is lit at night.', go: sight('ferris', { size: 9, city: 'resort' }, 26) },
    { id: 'city-trades', title: 'New kinds of shops', todo: 'You are at an arcade counter. Look round and see what they buy. Then find a gym, a tattoo parlor, a record store and a liquor store on the map.', expect: 'Each has its own fittings and its own goods to trade, and can be bought or fronted like other shops.', go: atShop(20, 0, 3000, ['arcade']) },
    { id: 'city-chains', title: 'Fast food chains', todo: 'Look at the sign, go in and read the menu. Then find two more places to eat with different names.', expect: 'Each chain has its own colors, sign, counter and dish names. Prices and boosts work the same as in any diner.', go: finest({}, (_, l) => (l.biz === 'diner' && brandOf(l) ? 1 : 0), 'A fast food chain') },
    { id: 'takeout', title: 'Food to go', todo: 'Under "Eat something", pick "To go" and buy two dishes. Walk outside, open the phone\'s Bag page and eat one. Then, at a food cart, press X to take one with you and Q to eat it. Press Q again to eat a meal you bought to go.', expect: 'Buying to go costs the same and gives nothing yet. Each meal waits on the Bag page, up to 4, and gives its energy, health and boost when you eat it. The cart snack goes in your pockets. Each bite crunches.', go: atShop(20, 0, 300, ['diner'], s => { me(s).energy = 40; }) },
    { id: 'city-clothes', title: 'Clothing chains', todo: 'Look at the front, go in and see what is on the racks. Then find another clothes shop with a different name.', expect: 'The two shops look different and call their clothes by different names. Clothes change your style just as before.', go: finest({}, (_, l) => (l.biz === 'streetwear' && brandOf(l) ? 1 : 0), 'A clothing chain') },
    { id: 'city-cart', title: 'A food cart', todo: 'Buy something at the cart, then stand back and watch the street for a minute.', expect: 'It costs $6 and gives a little energy. The seller stays at the cart, and other people nearby are busy with things of their own.', go: among('cart', 13) },
    { id: 'city-busker', title: 'A busker', todo: 'Listen, then put $2 in the guitar case. Fire a shot in the air if you have a gun.', expect: 'You hear a guitar that fades as you walk away. The busker thanks you, and runs when there is shooting.', go: among('busker', 14) },
    { id: 'city-chess', title: 'People with something to do', todo: 'Watch the chess players, then walk about and look for five other things people are doing. Come back at night.', expect: 'People play, sit, sweep, take pictures, cook, wait for a bus and more. Different things go on by day and by night.', go: among('chess', 14) },
    { id: 'city-pigeons', title: 'Birds', todo: 'Walk slowly at the birds, then run at them.', expect: 'They peck about, fly up together when you come close, and settle again a while after you leave.', go: among('pigeons', 12) },
    { id: 'city-cat', title: 'Cats, dogs and rats', todo: 'Walk up to the cat and press E to pet it. Then look for a dog on a lead by day, and for rats by the dumpsters at night.', expect: 'The cat turns to you and sits. Dogs walk beside their owners, and rats run when you come close.', go: among('cat', 18) },
  ]),
  ...group('New 11: streets and back alleys', [
    { id: 'alley-tables', title: 'Tables in the alleys', todo: 'You are in a paved alley between two blocks. Look at the people sitting there, then walk its whole length.', expect: 'Everybody who sits has a chair and a table under them, and there are stalls, planters or strings of lights along the alley. Nobody sits in the air.', go: near(c => (c.life?.spots ?? []).filter(s => s.kind === 'cafe' && !c.blocks.some(b => s.x > b.x0 && s.x < b.x1 && s.z > b.z0 && s.z < b.z1)), 'Look here', 13) },
    { id: 'alley-phone', title: 'Phone booths', todo: 'Look at this phone booth from the pavement, then at a news box and a mailbox further along.', expect: 'The phone, the news box and the mailbox all face the pavement, with their backs to the road.', go: near(c => c.props.filter(p => p.kind === 'payphone'), 'A phone booth', 13) },
    { id: 'alley-fire', title: 'Barrel fires', todo: 'Watch the fire for a while from close by and from across the street. Come back at noon.', expect: 'Flames lick up out of the drum with sparks and thin smoke, and the ground around it glows at night. It runs smoothly.', go: near(c => c.props.filter(p => p.kind === 'firebarrel'), 'A barrel fire', 22) },
    { id: 'alley-steam', title: 'Steam from the street', todo: 'Stand by this vent for a minute, then walk down the street and watch other vents and manholes.', expect: 'Now and then steam hisses out for a few seconds, drifts off and stops. They go off at different times, with long quiet spells between.', go: near(c => c.props.filter(p => p.kind === 'vent' && !c.rail.columns.some(q => Math.hypot(p.x - q.x, p.z - q.z) < 7)), 'A vent', 8, 4) },
    { id: 'alley-doors', title: 'Back doors', todo: 'Open the back door and go in. Walk through the staff room to the front of the building, then come back out the same way.', expect: 'The door opens into a staff room that leads to the hall. Most buildings have a back door, with a canopy and a lamp. Stockrooms are still locked.', go: { sim: s => { s.state.hour = 13; }, place: g => {
      const { city } = g, h = lotPoint(home(g.sim), 0), [l, u] = [...backDoors(city)].map(([id, v]) => [city.lots[id], v] as const).filter(([q]) => q.biz && q.biz !== 'home').sort(([a], [b]) => Math.hypot(a.x0 - h.x, a.z0 - h.z) - Math.hypot(b.x0 - h.x, b.z0 - h.z))[0], f = lotFrame(l), [x, z] = f.at(u, f.d + 1.5), [dx, dz] = f.at(u, f.d);
      stand(g, { x, y: CURB, z }); face(g, { x: dx, y: CURB + 1.3, z: dz }); g.waypoint = { x: dx, z: dz, label: 'A back door' };
    } } },
    { id: 'alley-fences', title: 'Fenced back yards', todo: 'Walk round the yard behind these buildings. Find the way into each fenced part, then leave by one of the narrow alleys. Try it with the police after you.', expect: 'Chain link splits the yard up, and some alleys have a gate that is locked. There is always another way in and out, for you and for the police.', go: near(c => c.props.filter(p => p.fence === 'chain' && c.blocks.some(b => b.kind === 'built' && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1)), 'Chain link', 13) },
  ]),
  ...group('New 6: places and making', [
    { id: 'gh-upgrades', title: 'Building upgrades', todo: 'You are in your shop with a workbench and materials in stock. Press E on the bench, plan an upgrade and hand over what it needs.', expect: 'The bench shows the cost, materials and hours. Work goes on by itself, faster with crew or your own hammering, then the upgrade is listed as in place.',
      go: (() => { const g = staffed(['workbench'], [], (s, lot) => { Object.assign(s.bizAt(lot)!.store, { lumber: 20, bricks: 20, pipes: 20, sheet: 20 }); s.state.dirty = 9000; }, 'workbench'); return g; })() },
    { id: 'gh-side-goods', title: 'Goods your shops make', todo: 'This shop is yours outright. Sleep about a week, then look on its rack and in the shop under Empire on the phone.', expect: 'Every few days it makes its own line of goods. They go on the rack or wait to be picked up, and stop after two rounds are left waiting.',
      go: staffed(['shelf', 'bed'], ['guard']) },
    { id: 'gh-brick', title: 'Making Brick', todo: 'Load the clay kneader with ember clay, then the block kiln with the slabs and bond paper. Try working a batch by hand.', expect: 'The kneader makes raw slabs and the kiln makes Brick. It sells for much more than weed and draws federal attention.',
      go: staffed(['kneader', 'kiln', 'shelf'], [], (s, lot) => { Object.assign(s.bizAt(lot)!.store, { clay: 24, paper: 4 }); s.state.hand = { item: 'clay', furn: null, n: 6 }; }, 'kneader') },
    { id: 'bagging', title: 'Bagging weed', todo: 'You are holding a crate of weed at your bagging table. Press E to load it, then E again to bag it by hand: hold to drop buds in and let go at the line. After an hour, E again to collect, then look at what you carry and offer somebody a bag.', expect: 'The table takes 8 weed a batch and gives 8 bags, more after clean work. A puff of crumbs and the sealer snaps as you collect. Bagged weed says Noticed, loose weed Low key and edibles Flashy, where you carry and sell them.',
      go: staffed(['bagger', 'shelf'], [], (s, lot) => { Object.assign(s.bizAt(lot)!.store, { weed: 16 }); s.state.hand = { item: 'weed', furn: null, n: 8 }; }, 'bagger') },
    { id: 'cutting-table', title: 'The cutting table', todo: 'You are holding a crate of Brick at your cutting table. Press E to load it, then E again to cut it yourself: start at the top of each dashed line and hold the button while you draw the blade down it. After two hours, E again to collect.', expect: 'The table takes 2 Brick a batch and holds up to 6, and gives 10 Brick chips each batch, up to 3 more after clean cuts. The cutting game asks for four cuts. V and the storage rack no longer break Brick by hand. An operator posted here works the table from the racks. Order one from the phone, under Machines.',
      go: staffed(['cutting', 'shelf'], [], (s, lot) => { Object.assign(s.bizAt(lot)!.store, { brick: 4 }); s.state.hand = { item: 'brick', furn: null, n: 4 }; }, 'cutting') },
    { id: 'brick-chips', title: 'Brick chips for small deals', todo: 'You have chips in your pockets and more on the rack. Go outside, talk to somebody in the street and offer them chips.', expect: 'People in the street buy 1 to 3 chips at a time, once a day each. Laundromats and garages buy them too.',
      go: staffed(['shelf'], [], (s, lot) => { Object.assign(s.bizAt(lot)!.store, { chip: 20 }); s.state.bag.chip = 10; s.state.day = Math.max(2, s.state.day); }, 'shelf') },
    { id: 'gh-sparkle', title: 'Making Sparkle', todo: 'Load the crystal tank with glint salts and harvest the crystals by hand. Then load the inhaler press with raw Sparkle and blank inhalers, and load the cartridges by hand.', expect: 'The tank grows fast at night and slowly by day. Each crystal is lifted when its ring lights. The press turns raw Sparkle and blank inhalers into Sparkle inhalers.',
      go: staffed(['trap', 'dome', 'shelf'], [], (s, lot) => { Object.assign(s.bizAt(lot)!.store, { neon: 12, inhaler: 16, shimmer: 8 }); s.state.hand = { item: 'neon', furn: null, n: 4 }; s.state.hour = 22; }, 'trap') },
    { id: 'addresses', title: 'Street addresses', todo: 'Read the number over the door. Walk along the block and across the street, then open the map and point at a few buildings, shops and others.', expect: 'Every door has a number and a street. Numbers climb along the street, odd on one side and even on the other. The top of the screen and the map show the same address.',
      go: doorway(s => s.city.lots.find(l => !l.biz && !l.mark && !l.slant && !l.civic)!) },
    { id: 'new-buildings', title: 'Sites become buildings', todo: 'Read the number on the new building. Go in at the street door, climb the stairs and try a few floors. Sleep two or three days, then look again and read the board or the signs.', expect: 'A finished building stands where the frame and crane were, with its own street number. At first the rooms are bare. Over the next days tenants move in: a shop opens downtown, offices get furniture and people, homes fill with neighbors.',
      go: before(s => { const l = finish(s, sites(s.city)[0].block)!; return l; }, 'New building', s => { s.state.hour = 12; }) },
    { id: 'mixed-use', title: 'Offices and their tenants', todo: 'Read the board beside the door. Go in, between 9 and 5, and try the office doors on a few floors. Look for suites with rooms walled off by the windows, and two doors that lead into one big space. Point at the building on the map.', expect: 'The board lists each firm with its suites, and there is no one name over the door for them. Let offices are open by day and differ: some open plan, some with a manager office and meeting room, some twice the size. Empty ones are locked and for sale.',
      go: doorway(s => s.city.lots.filter(l => !l.slant).sort((a, b) => directory(s.city, b).length - directory(s.city, a).length)[0]) },
    { id: 'corporations', title: 'Firms on several floors', todo: 'Read the board by the door: one firm has a run of floors. Go in, ride the lift to two or three of them, between 9 and 5, and walk round inside.', expect: 'The board and the lift name the same firm on each floor. Each floor is one big space behind double doors, with a reception desk, rows of cubicles, manager offices along the windows and a conference room. None of it is for sale.',
      go: doorway(s => { const l = s.city.lots.filter(l => corporationOf(s.city, l)).sort((a, b) => b.floors - a.floors)[0]; giveFob(s, l.id); return l; }) },
    { id: 'gh-suites', title: 'Upstairs businesses', todo: 'This business is one floor up. Go in at the street door, take the stairs and look round. Visit a few other shops of different sizes.', expect: 'You reach the suite by the stairs, it is furnished and someone is at the counter in opening hours. Shops differ in size and nothing overlaps.',
      go: before(s => s.city.lots.find(l => shopLevel(l) === 1)!, 'Upstairs business', s => { s.state.hour = 12; }) },
    { id: 'gh-warehouses', title: 'Warehouse halls', todo: 'Go into this industrial building\u2019s ground floor and walk round the units. Look at the big doors on the street.', expect: 'The hall is two floors high, open or split into units, each with a large street door. You can walk everywhere without getting stuck.',
      go: before(s => s.city.lots.find(l => !l.biz && !l.mark && !l.slant && [...planOf(s.city, l.id).units.values()].some(u => u.kind === 'warehouse' && u.level === 0))!, 'Warehouse', s => { s.state.hour = 12; }) },
  ]),
  ...group('New 7: your story', [
    { id: 'grow-house-game', title: 'Grow house from New game', todo: 'Open New game, choose Grow house on the first step, pick how long a game, go through the rest and Start. Look in your pockets, at home and outside, and at the goal on screen.', expect: 'You start with $800, a half-grown planter, a hand truck by the door, a bicycle outside, a marker on the garden supply and a goal of selling $5,000 of weed. Meeting a goal opens a screen with what you did; in a medium or full game the next goal and what to do about it show on screen first. It saves like any game. Each length also has a story: a call at the start, more as you go, and closing words at the end. In the full one, the agent Kroll can be found and put down during the war. This builds a tour game, so your real save stays.', menu: 'setup' },
    { id: 'gh-new-game', title: 'Who you are and what city', todo: 'Open New game. Pick a kind of city, a home neighborhood and a past, or press "Surprise me". Start one and look around.', expect: 'The choices change how the city looks, where you live and what you start with. Each card says what it does.', menu: 'setup' },
    { id: 'gh-story', title: 'Legacy goals and trophies', todo: 'Open Empire on the phone and then "Legacy goals and trophies". Some goals are within reach: wait an hour and see which are met.', expect: 'Goals show their progress and stay met. A trophy arrives boxed at your place and can be put out.',
      go: flush(30000, s => { s.state.stats['sold:weed'] = 5000; s.state.stats.earned = 5e6; s.advance(2); }) },
  ]),
  ...group('Maps', [
    map('classic', 'A full street grid with one quay, the same as before the new maps.'),
    map('coast', 'Sea and bays bite into one side, with the harbour front standing out as a headland. Streets, buildings and the map picture agree.'),
    map('river', 'One river runs through town with a few bridges over it. You can get to both banks.'),
    map('forks', 'Two rivers meet, with hills on the outer side. Every street you see on the map can be reached.'),
    map('islands', 'Channels split the town into islands joined by bridges. Every island can be reached.'),
    map('hills', 'Blocks of steep hillside break up the streets. The hills are scenery, and roads go round them.'),
    { id: 'full-map', title: 'Full-screen map', todo: 'Press M. Drag the map, scroll to zoom in and out, and try Whole city and Find me. Point at shops. Right-click two places to pin them, then click a pin in the column. Pick "Pawn shop" under Find a shop, and switch Turf off and on.', expect: 'The map fills the screen and stays smooth. Each shop has a picture, with names as you zoom in and a card when you point at one. Pins stay after you close the map, only the shops you picked stand out, and what you switch off disappears.', go: { place: () => {} } },
    { id: 'map-turf', title: 'Territory colors on the map', todo: 'Press M and look at who holds what from the whole city, then zoom in where two sides meet. Point at the shops along the border, and switch Turf off and on. Glance at the small map too.', expect: 'Pointing at a shop shows a card with coloured tags for its status, and the district listed separately under it. Held ground is tinted and edged along the blocks, with its buildings coloured more strongly. Streets and water stay clear, rival ground has a faint pattern, and shop pictures stay easy to read.', go: { place: () => {} } },
    { id: 'plan-map', title: 'Planning a round on the full map', todo: 'Open Empire on the phone and press Plan a new route. Click three buildings, then drag, zoom and open Filters to find a shop. Click a number on the map, move that stop Later, and go back. Pick the driver and send them out.', expect: 'The map fills the screen beside the round. Each building you click gets the next number and the line follows the streets. A number opens that stop\u2019s orders with the map still showing, and the driver and buying cash are in the column.',
      go: { sim: s => { s.state.x.unlocks.all = true; cash(s, 40000, 20000); const b = shop(s, 'garage', 'chop'), h = own(s, shop(s, 'corner', 'video', 'diner')), p = hands(s, 1)[0]; openUp(s, b); s.assign(p, 'runner', h.lot); buyVan(s, b, forecourt(s, b)[0].kind); giveKeys(s, haul(s).vans[0], p); }, place: () => {} } },
    { id: 'route', title: 'Route to your marker', todo: 'Look at the small map, then press M. Follow the line to the marker, on foot or by car. Then click somewhere else on the map.', expect: 'A line runs along the streets from you to the marker, crossing the water only on bridges. It updates as you move, moves when you set a new marker, and goes when you arrive.',
      go: { options: { map: 'river' }, place: g => { const far = (l: Lot) => Math.hypot(l.x0 - g.player.x, l.z0 - g.player.z), l = g.city.lots.filter(q => q.biz).reduce((a, b) => (far(b) > far(a) ? b : a)); mark(g, l, g.sim.lotName(l.id)); } } },
    { id: 'bridges', title: 'Crossing bridges', todo: 'Walk across the bridge in front of you. Then get in the car beside you (E) and drive over it and back.', expect: 'You stay on the deck on foot and in the car. Rails stop you going over the side, and the far end joins the road cleanly.',
      go: { options: { map: 'islands' }, place: g => { const b = bridge(g, 1), q = b.at(1.2, 1.4); g.traffic.cars = g.traffic.cars.filter(c => Math.hypot(c.x - q.x, c.z - q.z) > 7); const c = g.traffic.park(q.x, q.z, b.yaw, 'sedan'); if (c) { c.stolen = true; c.open = true; g.lastCar = c; } } } },
    { id: 'edges', title: 'Water and hill edges', todo: 'Walk, sprint or jump into the water ahead. Swim about, then face a bank and press Space. Afterwards follow the marker to the hills and try to climb them.', expect: 'You drop in with your head above water and swim slowly, climb out at any bank, and cannot get up into the hills.',
      go: { options: { map: 'forks' }, place: g => { edge(g, g.city.water); const h = g.city.high[0]; if (h) g.waypoint = { x: (h.x0 + h.x1) / 2, z: (h.z0 + h.z1) / 2, label: 'Hills' }; } } },
    { id: 'bridge-chase', title: 'Police chase over a bridge', todo: 'You are wanted and officers are behind you. Run across the bridge and keep going.', expect: 'They follow you over the bridge. Nobody walks on water or gets stuck at the rails.',
      go: { options: { map: 'islands' }, place: g => { const b = bridge(g); for (const off of [1.6, 3]) { const q = b.at(-14, off); person(g, 'cop', q.x, q.z, null); } g.setWanted(2); } } },
  ]),
  ...group('Big jobs and police', [
    { id: 'heist-quiet', title: 'Bank heist, the quiet way', todo: 'It is night and you are under the bank. Cut the alarm (E). Pick the strongroom door. Pick up the drill, drill a box, put the drill down (G), carry the bundles out and get 70 m away.', expect: 'The line goes dead without ringing, each box pays out a crate, and once you are 70 m away and not wanted a "Clean away" message names the amount.',
      go: { sim: s => { s.state.hour = 22; cash(s, 500); }, place: g => {
        const l = theBank(g.city)!, level = planOf(g.city, l.id).levels.find(v => v.n === -1)!, cab = level.rooms.find(r => r.kind === 'electrical')!, f = lotFrame(l), [x, z] = f.at(cab.u0 + ALARM.u + ALARM.w / 2, cab.v0 + 0.15);
        stand(g, { x, y: level.y, z }); const thing = { x, y: level.y, z };
        standBy(g, thing, t => t.label === 'Cut the alarm', level.y);
        const p = g.player; crate(g.sim, { x: p.x + Math.cos(p.yaw) * 0.6, y: level.y, z: p.z - Math.sin(p.yaw) * 0.6 }, 'drill', 1);
      } } },
    { id: 'heist-loud', title: 'Bank heist, the loud way', todo: 'You are at the bank counter with the pistol out. Press E and choose "This is a robbery". Then get the drill from your car trunk if you want the boxes, or just run.', expect: 'Cash from the drawers, the alarm rings with a countdown, people scatter, police arrive and you are wanted.',
      go: { sim: s => { s.state.hour = 12; s.state.weapons = { bat: false, pistol: true, ammo: 36 }; cash(s, 500, 1000); s.state.trunk = [{ item: 'drill', furn: null, n: 1 }]; }, place: g => {
        const b = g.sim.bizAt(theBank(g.city)!.id)!; counter(g, b); g.weapon = 2; const c = park(g, theBank(g.city)!, 'sedan', 8); if (c) { c.stolen = true; c.open = true; g.lastCar = c; }
      } } },
    { id: 'cashboxes', title: 'Cashbox drawers and gold', todo: 'You are in a strongroom that stands open. Empty the small drawers on the right-hand wall (E). If there are gold bars on the tray in the middle of the room, take them one at a time (E) and sell them to a jeweler or pawn shop that trusts you.', expect: 'Each drawer slides open and bills fly from it to you, some with a ring, watch or necklace. The tray holds up to three bars. Gold only turns up in richer banks, and leaving with it counts as part of the job.',
      go: { sim: s => { s.state.hour = 22; cash(s, 500); }, place: g => {
        const l = theBank(g.city)!, level = planOf(g.city, l.id).levels.find(v => v.n === -1)!, r = strongroom(g.city, l.id)!, f = lotFrame(l);
        openStrongroom(g.sim, l); g.sim.state.x.heist.cut = true; g.sim.state.x.heist.line = 600; layGold(g, l);
        const q = cashboxes(r)[0], [x, z] = f.at(r.u0 + q.u, r.v0 + q.v); stand(g, { x, y: level.y, z });
        standBy(g, { x, y: level.y + q.y, z }, t => t.label === 'Open the cashbox drawer', level.y);
      } } },
    { id: 'teller-drawers', title: 'Drawers behind the counter', todo: 'You are behind a bank counter in opening hours. Crouch and empty a drawer (E). Then try it standing up. If there is a guard, standing up brings them over.', expect: 'Each drawer slides open with bills flying to you. Standing up, you are seen: the alarm rings, and a guard, if there is one, draws on you. Crouched, you sometimes get away with it.',
      go: { sim: s => { s.state.hour = 12; cash(s, 500); }, place: g => behindCounter(g, theBank(g.city)!) } },
    { id: 'bank-guard', title: 'Armed bank guard', todo: 'You are at a guarded bank with the pistol in your pocket. Walk round behind the counter, standing up, and answer the guard. Then take the pistol out (3).', expect: 'The guard walks over and asks you to leave, with four answers, and no police are called. Refusing or staying too long, or showing the pistol, makes the guard draw and rings the alarm. A knocked-out guard is not replaced for two days.',
      go: { sim: s => { s.state.hour = 12; s.state.weapons = { bat: false, pistol: true, ammo: 36 }; cash(s, 500); for (let d = 1; d < 400 && !hasGuard(s, theBank(s.city)!); d += 7) s.state.day = d; }, place: g => { const l = theBank(g.city)!; stand(g, front(l, -1.5)); face(g, front(l, -5)); g.weapon = 0; } } },
    { id: 'branch', title: 'A small branch bank', todo: 'You are outside a branch bank. Check the phone (Tab), then Heist, for every bank and how many boxes each has. Go in and look around.', expect: 'The branch has fewer boxes than City Savings, keeps its own refill time, and is marked $ on the full map.',
      go: { sim: s => { s.state.hour = 12; cash(s, 500); }, place: g => outside(g, banksOf(g.city)[1] ?? theBank(g.city)!) } },
    { id: 'check-cashing', title: 'Check cashing', todo: 'You are behind a check casher\u2019s counter after closing with a core drill. Empty the drawers. At the safe under the back wall, press X to work the dial, or E to drill it. Then look in the safe, take money out and put some back.', expect: 'The dial is silent and fiddly, the drill quick and sometimes heard. The door swings open on bundles you can take one at a time or all at once, and put back. There is no strongroom, and check cashers show as CC on the full map.',
      go: { sim: s => { s.state.hour = 23; cash(s, 500); }, place: g => {
        const l = g.city.lots.find(o => o.biz === 'checks')!; g.sim.state.x.burglary.quiet[l.id] = g.sim.now() + 10; behindCounter(g, l);
        const p = g.player; crate(g.sim, { x: p.x, y: CURB, z: p.z }, 'drill', 1);
      } } },
    { id: 'chase', title: 'Shaking off a chase', todo: 'You are wanted. Break their line of sight: round corners, through buildings, or in a car. Then stay hidden.', expect: 'A flashing circle on both maps shows where they are searching, and getting outside it drops stars faster. Stars end with "You lost them". A police drone can be lost by getting under cover or out of its sight.',
      go: { place: g => { pavement(g, home(g.sim)); const q = front(home(g.sim), 1.6, -14); person(g, 'cop', q.x, q.z, null); g.setWanted(2); } } },
    { id: 'arrest', title: 'Getting arrested', todo: 'Stand still and let the officer reach you. Check your cash and pockets before and after.', expect: 'The cuffs go on, you wake up a few hours later in the lobby of Central Booking beside the holding cell, 30% of your cash and all your weed are gone, and you can walk out of the front door.',
      go: { arrest: 'medium', sim: s => { cash(s, 1000); s.state.bag.weed = 10; s.state.bag.snacks = 3; }, place: g => { pavement(g, home(g.sim)); const q = front(home(g.sim), 1.6, 4); face(g, q); person(g, 'cop', q.x, q.z, null); g.setWanted(1); } } },
    { id: 'prison', title: 'Federal prison', todo: 'There is a federal warrant and two bank jobs on your file. Open the phone (Tab), then Feds, read what an arrest would cost and pick who looks after things. Then stand still and let the officer cuff you.', expect: 'The Feds page says 4 years and lets you pick between your two people. After the arrest you are at Central Booking and a Released card counts the years off, then says what became of your money, places, crew and the town. The calendar has moved on, the warrant is gone, and you can walk out of the front door.',
      go: { arrest: 'medium', sim: s => { cash(s, 5000, 20000); const b = own(s, shop(s, 'corner', 'laundry', 'video', 'diner')); b.status = 'front'; hands(s, 2).forEach((p, i) => { p.met = true; p.rel = 50 - 30 * i; s.assign(p, 'guard', b.lot); }); s.bump('heists', 2); pressFile(s, 100, 'Two bank jobs with your face on them'); }, place: g => { pavement(g, home(g.sim)); const q = front(home(g.sim), 1.6, 4); face(g, q); person(g, 'cop', q.x, q.z, null); g.setWanted(1); } } },
    { id: 'wounded', title: 'Waking up wounded', todo: 'You have almost no health and somebody wants to fight. Let them knock you out.', expect: 'You see yourself go over backwards and hit the ground. Then you come round in the waiting room of the clinic, patched up and lighter in the pocket, and can walk out of the front door.',
      go: { sim: s => { cash(s, 1000); s.state.health = 8; }, place: g => { pavement(g, home(g.sim)); const q = front(home(g.sim), 1.6, 1.4); face(g, q); person(g, 'goon', q.x, q.z, null).gang = 1; g.crowd.list.at(-1)!.mode = 'fight'; } } },
    { id: 'feds', title: 'The federal case', todo: 'Open the phone (Tab), then Feds. Look for agents outside the marked place. Pay the lawyer. Try walking past the agents holding the crate of weed.', expect: 'The file shows its number and stage, a dark sedan and two agents watch the marked place, the lawyer takes the number down, and a photo adds to it.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = own(s, shop(s, 'corner', 'laundry', 'video', 'diner')); lot = b.lot; const f = furnish(s, lot, 'planter'); if (f) f.left = 40; cash(s, 3000, 8000); Object.assign(s.state.x.feds, { file: 56, told: 2, known: true, proof: ['Cash that nobody can explain'], watch: lot }); },
        place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!); stand(g, front(l, SIDEWALK + 6, -10)); face(g, lotPoint(l, 0)); mark(g, l, 'Watched place'); crate(g.sim, { x: g.player.x + 0.8, y: 0.02, z: g.player.z }, 'weed', 12); } }; })() },
  ]),
  ...group('New 10: how people look', [
    { id: 'gang-dress', title: 'Gangs by the way they dress', todo: 'The four gangs of this city stand in front of you in four groups, each with its boss in front. Walk round them, then look up their names on the phone.', expect: 'Each gang shares one signature piece, such as a hat, a bandana, a chain or dark glasses, and no two members are dressed the same. The bosses stand out. Nothing pokes through coats, hair or hats.',
      go: { sim: s => { s.state.hour = 12; }, place: g => lineup(g, ([1, 2, 3, 4] as const).flatMap(gang => [0, 1, 2, 3].map(i => ({ kind: 'goon' as const, gang, role: i ? '' : 'boss', look: gang * 1000 + i * 77 })))) } },
    { id: 'law-dress', title: 'Police, agents and security', todo: 'Look over the officers, federal agents and security guards in front of you.', expect: 'Police are in navy with a badge or POLICE on the back, agents in dark suits or FEDS windbreakers, and guards in grey or black with SECURITY across the back. You can tell them apart from across the street.',
      go: { sim: s => { s.state.hour = 12; }, place: g => lineup(g, [...Array.from({ length: 6 }, (_, i) => ({ kind: 'cop' as const, look: 40 + i * 13 })), ...Array.from({ length: 3 }, (_, i) => ({ kind: 'cop' as const, role: 'agent', look: 90 + i * 17 })), ...Array.from({ length: 5 }, (_, i) => ({ kind: 'security' as const, look: 200 + i * 19 }))]) } },
    { id: 'street-dress', title: 'People dressed for the place and the hour', todo: 'From left to right stand people from downtown, old town, the projects, the docks and the row houses, by day in front and by night behind.', expect: 'Office clothes downtown and party clothes there after dark, artists in old town, streetwear in the projects, work clothes by the docks. Faces, hair, height and build differ from one to the next, and everybody is an adult.',
      go: { sim: s => { s.state.hour = 12; }, place: g => lineup(g, [12, 23].flatMap(hour => (['downtown', 'oldtown', 'projects', 'industrial', 'rowhouse'] as const).flatMap(district => [0, 1].map(i => ({ kind: 'civ' as const, look: hour * 100 + district.length * 31 + i * 7, at: { district, hour } }))))) } },
    { id: 'people-animation', title: 'People animation', todo: 'Watch the busy street outside at midday. Walk up close to passers-by as they walk, stop, turn and chat, and step into a bar or diner to watch seated patrons.', expect: 'Planted feet stay steady on the pavement without skating when walking, stopping or turning. Nearby people vary their walk style, stance and upper-body habits (talking, waving, drinking) smoothly across the spine while standing, walking or seated. Everyone is an adult.',
      go: { sim: s => { s.state.hour = 12; }, place: (g: Game) => { const l = g.sim.lot(shop(g.sim, 'diner', 'bar', 'corner')); pavement(g, l); } } },
  ]),
  ...group('New 16: renting', [
    { id: 'rent', title: 'Renting a place', todo: 'You are at a locked backroom with $150 in the bank. Press E and choose Rent it. Go in, look at Empire on the phone and give the place a name under Your places, then sleep at home a few times without adding money.', expect: 'The deposit is two days of rent. Each morning the rent leaves your bank. When you are short, warnings count down three days, then you are evicted. Empire shows what is owed, and lets you pay it, buy the place or give it up. Your name for the place shows wherever it is listed, and goes when the place does.',
      go: rented(false) },
    { id: 'eviction', title: 'Evicted', todo: 'You were evicted and there is a chain across the door. You have bolt cutters: press 2 to hold them, then press E on the chain, cut it and get your things out. Then wait two days.', expect: 'Without the cutters in your hand the button is off. Cutting takes three links: close the jaws on the weld, then tap fast. Inside, your shelf, crates and goods are still there to carry out. Two days after the eviction the place is emptied and the rest is gone.',
      go: rented(true) },
    { id: 'bills', title: 'Unpaid upkeep', todo: 'You own this backroom and your bank is empty. Sleep at home until the utilities are cut off, then look at Empire on the phone. Go and look inside while the power is off. Put money in the bank and pay.', expect: 'Three days of warnings, then no power: machines stop and the room is dark. Paying brings both back at once. Left until ten days of upkeep are owed, it is foreclosed and chained, and you get half its price back less the debt.',
      go: rented(false, true) },
  ]),
  ...group('New 17: signs and adverts', [
    { id: 'signs-row', title: 'Shop signs that differ', todo: 'Walk along this street and read the signs over the shops, the small ones that stick out over the pavement, the awnings and the lettering on the windows. Then press M and point at the same shops.', expect: 'Every shop has its own logo, colors and lettering, and can be read from across the street. Nothing floats, flickers or covers a door or window. The name on the sign is the name on the map.',
      go: { sim: s => { s.state.hour = 13; }, place: g => { const l = signRow(g, 'oldtown'); stand(g, front(l, SIDEWALK + 6, -5)); face(g, { ...front(l, 0, 3), y: 3 }); } } },
    { id: 'signs-neon', title: 'Neon after dark', todo: 'It is night. Walk up to the neon sign in front of you, then along the street, and look for one with a letter that has gone out.', expect: 'Neon and lit boxes glow, painted signs stay darker. A dead letter is dim, and the name can still be read.',
      go: { sim: s => { s.state.hour = 22; }, place: g => { const l = lookFor(g, q => brandingOf(g.city, q).form === 'neon' && brandingOf(g.city, q).wear > 0.45); stand(g, front(l, SIDEWALK + 5)); face(g, { ...front(l, 0), y: 3.2 }); } } },
    { id: 'signs-chain', title: 'Chains look the same everywhere', todo: 'Look at the sign of this chain, then follow the marker to another branch.', expect: 'Both branches have the same logo, colors, lettering and awning.',
      go: { sim: s => { s.state.hour = 13; }, place: g => { const all = g.city.lots.filter(l => l.brand && streetShop(l) && !l.slant), l = all.find(q => all.some(o => o !== q && o.brand === q.brand)) ?? all[0], two = all.find(o => o !== l && o.brand === l.brand) ?? l; stand(g, front(l, SIDEWALK + 5)); face(g, { ...front(l, 0), y: 3.2 }); mark(g, two, two.name); } } },
    { id: 'ads-street', title: 'Billboards, bus stops and posters', todo: 'Look at the bus stop in front of you, then up at the roofs and along blank side walls as you walk. When an advert names a shop, find its address on the map. Buy supplies in a shop and look at who makes them.', expect: 'Adverts are for products, shops, radio stations and films made up for this city. A shop is at the address its advert gives. Products in adverts are the ones on shop windows and in the supply list.',
      go: { sim: s => { s.state.hour = 13; }, place: g => { const h = displaysOf(g.city).hung.find(q => q.where === 'bus')!; facing(g, h, 3); } } },
    { id: 'ads-vote', title: 'Adverts at election time', todo: 'Candidates are campaigning. Read this billboard, look for others, and compare the names with the City page on the phone. Then sleep until the vote on day 14 is over.', expect: 'Billboards, bus stops and posters show the candidates of the ward they are in. After the vote the winners say thank you for a few days, and then the usual adverts come back.',
      go: { sim: s => { s.state.day = 11; s.state.hour = 12; cash(s, 3000); }, place: g => { const { hung } = displaysOf(g.city), live = liveAds(g.sim, hung).ads(), i = [...live.keys()].find(n => hung[n].where === 'board' && live.get(n)!.kind === 'vote') ?? [...live.keys()][0]; facing(g, hung[i], hung[i].where === 'board' ? 19 : 3); } } },
    { id: 'ads-yours', title: 'Adverts for your own place', todo: 'You own a shop, and another one nearby has closed for good. Look at this advert, then walk round and look for others.', expect: 'Your shop is advertised near it with its own logo and address. Adverts for the closed shop now say "This space to let".',
      go: { sim: s => { s.state.hour = 13; own(s, shop(s, 'diner', 'bar', 'records')); for (const h of displaysOf(s.city).hung) if (h.ad.kind === 'shop') { const b = s.bizAt(h.ad.lot!); if (b && b.faction !== 0) { b.status = 'shut'; break; } } }, place: g => { const { hung } = displaysOf(g.city), live = liveAds(g.sim, hung).ads(), i = [...live.keys()].find(n => live.get(n)!.key.startsWith('m:'))!; facing(g, hung[i], hung[i].where === 'board' ? 19 : 3); } } },
    { id: 'signs-wear', title: 'Old posters, graffiti and painted walls', todo: 'Look at the wall in front of you. Then walk round the older and poorer districts, and look up at brick walls that stand over a lower neighbour.', expect: 'Some posters are torn with the wall showing through, and tags are sprayed beside them. High brick walls carry worn adverts from long ago. None of it floats or flickers.',
      go: { sim: s => { s.state.hour = 13; }, place: g => { const h = displaysOf(g.city).hung.find(q => q.where === 'poster' && q.torn > 0)!; facing(g, h, 4); } } },
  ]),
  ...group('New 18: pests', [
    { id: 'weed-farm', title: 'Growing takes three days', todo: 'Seven plants stand in a place you own, at every stage, with one fan too few and mold on one. Walk round them, water a dry one, sleep a day or two, then look at what the place says is unprotected under Empire (Tab).', expect: 'Seedlings, leafy plants and plants in flower look different, each under a pink grow light. The fan blades turn, with a soft sound of moving air. Looking at one gives its stage, hours left and any mold. Each morning the lights cost $8 a plant, mold spreads until there are enough fans, and smell and pests are warned about.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = own(s, shop(s, 'corner', 'laundry', 'video', 'diner')); lot = b.lot; b.store.water = 12; [68, 60, 40, 30, 16, 8, 2].forEach((left, i) => { const f = furnish(s, lot, 'planter'); if (f) Object.assign(f, { left, crop: true, wet: i % 3 === 1 ? 0.2 : 1, mold: i === 3 }); }); furnish(s, lot, 'fan'); cash(s, 1500); s.state.bag.water = 4; }, place: (g: Game) => inShop(g, 'planter', f => f.lot === lot) }; })() },
    { id: 'weed-juice', title: 'Juice on the weed chain', todo: 'At home, find the moldy plant. Then water a dry one, trim the ripe one, collect from the oven and the drying rack, and sell some to somebody in the street.', expect: 'Glowing green motes hang over the mold. Water, leaves and steam fly from what you work on, the hand-work picture jumps and stamps a result, and a sale brings a nod, bills and a cash sound. The game runs as smoothly as before.',
      go: { sim: (s: Sim) => { const lot = s.city.home; s.home().store.water = 12; [30, 0, 40].forEach((left, i) => { const f = furnish(s, lot, 'planter'); if (f) Object.assign(f, { left, crop: true, done: i === 1 ? 1 : 0, wet: i === 2 ? 0.2 : 1, mold: i === 0 }); }); const o = furnish(s, lot, 'oven'); if (o) o.done = 1; const d = furnish(s, lot, 'dryer'); if (d) d.done = 1; s.state.bag.water = 4; s.state.bag.weed = 12; s.state.hour = 13; }, place: (g: Game) => { atHome(g); const f = g.sim.state.furn.find(f => f.lot === g.city.home && f.mold)!, q = g.furnPoint(f); standBy(g, { x: q.x, y: CURB, z: q.z }, t => t.label.startsWith('Plant') || t.label.startsWith('seedling') || t.label.includes('Mold'), CURB); } } },
    { id: 'weed-spray', title: 'Fertilizer spray on weed', todo: 'At home, look at a growing plant and spray it: press Z, press E to back out, press Z again, click three times to pump, then hold and sweep over the leaves. Do the second plant patchily, and hold still on the third. Then try spraying the first one again.', expect: 'An even sweep takes up to 8 hours off and a patchy one less. Holding still burns leaves. A green mist drifts over the plant. The plant says "Sprayed today", and a second spray that day is offered as burning it. Only Z starts the spray, and it says whether the can is yours or off the racks. Backing out before misting uses no can. Garden supplies sell the spray.',
      go: { sim: (s: Sim) => { const lot = s.city.home; s.home().store.water = 12; [60, 48, 40].forEach((left, i) => { const f = i ? furnish(s, lot, 'planter') : s.state.furn.find(f => f.kind === 'planter' && f.lot === lot); if (f) Object.assign(f, { left, crop: true, wet: 1, care: 0.5 }); }); s.state.hand = null; Object.assign(s.state.bag, { fert: 6, soil: 0, seeds: 0, water: 0 }); s.state.hour = 13; s.state.x.pests.clear[lot] = s.state.day + 4; }, place: (g: Game) => { atHome(g); const f = g.sim.state.furn.find(f => f.lot === g.city.home && f.kind === 'planter')!, q = g.furnPoint(f); standBy(g, { x: q.x, y: CURB, z: q.z }, t => !!t.extra, CURB); } } },
    { id: 'pests', title: 'Rats, roaches and pest control', todo: 'You own this run-down place and it has rats and roaches. Press B for the sprayer, hold the left button and fog the area they are in. Then open Empire (Tab): under Pest control, say yes to a call and go spray it, or send your crew member from their card, or keep them on it.', expect: 'Vermin scurry about the floor and keep away from your feet. They drop inside the cloud, and one can does the whole place. Calls are marked once you say yes, the flat lets you in, and the pay is in cash. Corner stores and garden supplies sell spray.',
      go: (() => { let lot = -1; return {
        sim: (s: Sim) => { s.state.wealth = s.state.wealth.map(() => 0.8); const b = shops(s, (b, k) => ['corner', 'video', 'diner', 'bar', 'pawn', 'barber'].includes(k) && !!pestsAt(s, b.lot)?.rats)[0]; lot = own(s, b).lot; setDirt(s, lot, 100); cash(s, 500); s.state.hour = 12; s.state.bag.bugspray = 4; s.assign(hands(s, 1)[0], 'guard', lot); s.state.x.pests.calls = []; s.state.x.pests.filled = 0; pests.day(s); },
        place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!), r = mainRoom(g.city, lot), f = lotFrame(l), [x, z] = f.at((r.u0 + r.u1) / 2, r.v0 + 0.7), [tx, tz] = f.at((r.u0 + r.u1) / 2, r.v1), q = { x, z }, y = placeY(g.city, lot); stand(g, { x, y, z }); g.walls.resolve(q, 0.35, y); stand(g, { x: q.x, y, z: q.z }); face(g, { x: tx, z: tz, y }); },
      }; })() },
    { id: 'dirt-cleaning', title: 'Dirt, stains and cleaning', todo: 'This shop of yours is filthy from running machines and foot traffic, and has pests. Press B for the mop, hold the left button and wipe the floor, then look up and get the walls and webs. Hold the right button to see what you missed. Press B again for the sprayer, then open Empire (Tab) to check the dirt meter and assign your crew member to keep the shop clean.', expect: 'Brown dust hangs in the air, stains and litter cover the floor, marks run up the walls and webs hang in the corners. Grime comes away where the mop passes, suds fly, the mop head darkens, each patch ends in a shine, and the dust thins as you go until the place is spotless. Sprayed pests hop, roll over and shrivel. It all stays gone after a reload.', 
      go: (() => { let lot = -1; return {
        sim: (s: Sim) => {
          const b = own(s, shop(s, 'corner', 'diner', 'laundry', 'video')); lot = b.lot;
          const p1 = furnish(s, lot, 'planter'); if (p1) Object.assign(p1, { left: 24, crop: true, wet: 1 });
          const o1 = furnish(s, lot, 'oven'); if (o1) o1.left = 2;
          setDirt(s, lot, 100); s.state.x.dirt.tool = 'mop'; s.state.bag.bugspray = 3; cash(s, 500); s.state.hour = 12;
          s.assign(hands(s, 1)[0], 'guard', lot);
        },
        place: (g: Game) => {
          const l = g.sim.lot(g.sim.bizAt(lot)!), r = mainRoom(g.city, lot), f = lotFrame(l), y = placeY(g.city, lot);
          const [x, z] = f.at((r.u0 + r.u1) / 2, r.v0 + 1.4), q = { x, z };
          stand(g, { x, y, z }); g.walls.resolve(q, 0.35, y); stand(g, { x: q.x, y, z: q.z });
          const spots = dirtSpots(g.sim, lot).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z));
          if (spots[0]) face(g, { x: spots[0].x, y: y + 0.05, z: spots[0].z });
        },
      }; })() },
    { id: 'rundown', title: 'Rundown rooms', todo: 'Go into this building in the projects. Walk the hall and go into a flat.', expect: 'Windows are boarded up with gaps between the planks, cobwebs sit in the corners, walls, floors and ceilings are stained, and brown dust hangs in the air. Outside, the dust is gone. A room you own is clean.', go: finest({ size: 9 }, (g, l) => (rundown(g.city, l) && !l.biz ? l.floors : 0), 'A rundown building') },
    { id: 'landlord', title: 'Your own apartment building', todo: 'You have money in the bank. Open Empire (Tab), and under "Run-down buildings for sale" mark one, walk there and buy it. Plan the repairs on a flat, have the materials sent round, and do the walls at the ladder. Give the keys to somebody who is asking, then sleep.', expect: 'The flat is grimy until it is repaired and clean after. Applicants say something about themselves, and $40 tells you what they are really like. Rent comes into the bank each morning with a till sound. A late payer owes, and can be asked at the door or given notice.',
      go: { sim: (s: Sim) => { s.state.bank = 12000; s.state.dirty = 1500; s.state.hour = 10; }, place: (g: Game) => { atHome(g); const lot = forSale(g.sim)[0]; if (lot !== undefined) g.waypoint = { ...lotPoint(g.city.lots[lot], 0.8), label: 'A building for sale' }; } } },
  ]),
  ...group('New 19: corners', [
    { id: 'corner-selling', title: 'Selling on a corner', todo: 'Your runner sells weed on this corner of yours. Watch for a minute, then walk up and look at them and a customer. Open Empire (Tab), find Corners and pick this one: switch it to vapes or Brick, add a second product beside it, sleep a day or two, and look at the corner again.', expect: 'The seller stands on the pavement and customers dressed for the product come and go. Up close you hear quiet money when one is served, and both nod. The card shows sales, what is left on the racks, and how far the corner has turned relaxed, trendy or rough. It turns over some days, helps or hurts the shops listed there, and wears off slowly once you stop.',
      go: (() => { let at = -1; return { sim: (s: Sim) => { at = cornerSet(s, 'weed').at; }, place: (g: Game) => byCorner(g, at) }; })() },
    { id: 'corner-looks', title: 'Corners that have changed', todo: 'Brick has made this corner rough. Look at the walls and windows round it, then follow the mark to the next corner, which vapes have made trendy.', expect: 'Here some windows are boarded up, torn paper hangs on the walls, and a bigger, rougher crowd stands round the seller. The trendy corner has runs of bright new bills. Nothing covers a door or floats off a wall.',
      go: (() => { let at = -1, next = -1; return {
        sim: (s: Sim) => { at = cornerSet(s, 'chip').at; s.state.hour = 21; next = s.city.corners[at].adj[0]; s.state.x.corners.moods = { [at]: { relaxed: 0, trendy: 0, rough: 95 }, [next]: { relaxed: 0, trendy: 90, rough: 0 } }; },
        place: (g: Game) => { byCorner(g, at); const c = g.city.corners[next]; g.waypoint = { x: c.x, z: c.z, label: 'The trendy corner' }; },
      }; })() },
    { id: 'block-brick', title: 'A block on Brick', todo: 'This block has been selling a lot of Brick. Look round, listen, and walk the pavement past the fires and tents. Then try the two entries after this one, for vapes and weed.', expect: 'Rusted cars at the kerb, tents and tarps, trash and blowing paper, barrel fires, and stray cats and dogs. Where there were café seats there are fires and concrete barriers. Doors, alleys, driveways, the road and the walking room are clear.', go: blockLook('chip') },
    { id: 'block-vapes', title: 'A block on vapes', todo: 'This block has been selling a lot of vapes. Walk up to the boombox and then along the parked cars. Come back after dark.', expect: 'People hang about and dance round a boombox that plays a beat, rings and notes come off it, clouds of vapor drift up, and there is new graffiti. Tuned cars are parked at the kerb, with a meet in a parking lot if the block has one, and they glow at night.', go: blockLook('vapes') },
    { id: 'block-weed', title: 'A block on weed', todo: 'This block has been selling a lot of weed. Walk the pavement past the stands.', expect: 'Vendors sell CDs and racks of clothes, a perfume oil seller has a loud radio and incense smoke, and there are street performers and dog walkers. Nothing blocks a door or the way past.', go: blockLook('weed') },
    { id: 'corner-risks', title: 'A corner in trouble', todo: 'Everything goes wrong here at once. A gang sells a few steps from your seller, the money looks light, and police are close. Open this corner on the phone (Tab, Empire): check the count and deal with the seller, look at the lookout, and answer the gang. You can also knock their seller down. Then sleep a few nights with the lookout on, and a few with them sent back.', expect: 'A rival seller stands nearby with a customer or two, and leaves once you knock them down, make a deal or a guard sees them off. The count gives you a figure, and a warning brings half of it back. With the lookout a sweep costs two hours: near the corner you hear a whistle, the customers run and two officers look round. Without one, or when the lookout misses it, it costs goods, the day\'s money and sometimes your seller.',
      go: (() => { let at = -1; return {
        sim: (s: Sim) => {
          const { at: c, seller } = cornerSet(s, 'chip', 'weed'); at = c; const w = hands(s, 1)[0]; s.assign(w, 'guard', seller.post); postLookout(s, c, w); s.state.heat.fill(85); s.state.hostility[1] = 30; pushIn(s, c, 1);
          pitchAt(s, c)!.skim = { on: true, kept: 240, day: s.state.day - 3, told: true, caught: false }; seller.rel = 12;
        },
        place: (g: Game) => byCorner(g, at),
      }; })() },
    { id: 'guard-kit', title: 'Cheap muscle and good muscle', todo: 'Your new guard is watching this corner with nothing in their hands. Open Empire (Tab), find your crew and pick the guard. Read how good they are and the pay. Hand them your bat, then take it back and hand them your revolver. Open Empire, find this corner and look at the lookout.', expect: 'A new guard reads Green, still Green with a bat and Solid with a revolver, the share of sweeps they spot and the daily pay go up with it, and what you hand over leaves your pockets and comes back when you take it. The corner card gives the same figure.',
      go: (() => { let at = -1; return {
        sim: (s: Sim) => { const { at: c, seller } = cornerSet(s, 'weed'); at = c; const w = hands(s, 1)[0]; s.assign(w, 'guard', seller.post); postLookout(s, c, w); s.state.weapons.bat = true; giveWeapon(s, 'snub'); },
        place: (g: Game) => byCorner(g, at),
      }; })() },
    { id: 'corner-gangs', title: 'A corner a gang sells on', todo: 'This corner belongs to a gang, and they have been selling on it for a while. Watch from here, then open Rivals (Tab) and find what they sell.', expect: 'Their seller stands in gang clothes with customers of their own, in the hours their product sells. The corner has turned relaxed, trendy or rough to match, and Rivals names the product and how many corners they sell on.',
      go: (() => { let at = -1; return {
        sim: (s: Sim) => {
          const gang = GANGS.find(g => wareOf(s, g) === 'chip' && theirCorners(s, g).length) ?? GANGS.find(g => theirCorners(s, g).length)!, ware = SELL[wareOf(s, gang)]; at = theirCorners(s, gang)[0]; s.state.hour = (ware.peak[0] + 1) % 24; s.state.hostility.fill(10);
          s.state.x.corners.moods[at] = { relaxed: 0, trendy: 0, rough: 0, [ware.mood]: 60 }; seeGang(s, gang, false);
        },
        place: (g: Game) => byCorner(g, at, 9),
      }; })() },
  ]),
  ...group('New 20: bicycles', [
    { id: 'bicycle-ride', title: 'Riding a bicycle', todo: 'Get on the city bicycle at the kerb (E) and ride (W). Hold Shift to sprint, press Space to hop up a curb, and H for the bell. Coast for a while, turn tightly when slow, cut across a park, and ride along the pavement at people. Then ride hard into a wall.', expect: 'Legs turn the pedals and stop when you coast, and the chain ticks. It is well over running pace and well under a motorcycle. It leans, and wobbles a little when slow. People step aside and complain, and no police come after you for it. A crash tips you off with a scratch.',
      go: { place: g => { const l = home(g.sim), q = front(l, SIDEWALK - 0.9); add(g.sim, { grade: 1, x: q.x, z: q.z, yaw: outwardYaw(l) + Math.PI / 2, fit: { frame: 3, basket: true } }); stand(g, front(l, 1.4)); face(g, q); } } },
    { id: 'bicycle-store', title: 'The bicycle store', todo: 'Go in, look at the ones on show and talk to the clerk. Buy the used bicycle. Your road racer is outside: ask for work on it, turn it round, try colors, tires, saddle and spoke lights, then pay. Fit a basket and a lock.', expect: 'A sign, a logo and a room of its own, with bicycles on stands. Three grades with three prices. Every choice shows on the bicycle before you pay, and leaving without paying puts it back. What you buy stands outside the door and shows on the map (M).',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = shop(s, 'cycles'); lot = b.lot; owner(s, b).met = true; s.state.hour = 13; cash(s, 3000, 500); }, place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!); add(g.sim, { grade: 2, ...beside(g, lot), fit: { frame: 1 } }); stand(g, front(l, 2.4)); face(g, front(l, -4)); mark(g, l, g.sim.lotName(lot)); } }; })() },
    { id: 'bicycle-theft', title: 'Taking one, and losing one', todo: 'You are at a rack with bolt cutters in your bag. Take a bicycle that is not chained, then cut the chain off another. Open Bag (Tab) and look at yours. Leave one outside your home without a lock and sleep a few nights.', expect: 'A loose one is yours at once and counts as stolen until it is resprayed. A chained one needs the cutters in your hands and a steady click. The Bag page lists where each of yours stands, and says which is stolen. Sooner or later an unlocked one is gone in the morning, with a message. A locked one seldom is.',
      go: { sim: s => { s.state.hour = 13; giveWeapon(s, 'cutters'); }, place: g => { const spots = parkedSpots(g), h = front(home(g.sim), 1), near = (a: { x: number; z: number }) => (a.x - h.x) ** 2 + (a.z - h.z) ** 2, q = [...spots].sort((a, b) => near(a) - near(b)).find(a => !a.chained && spots.some(b => b.chained && (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 9)) ?? spots[0]; stand(g, { x: q.x + Math.sin(q.yaw) * 1.9, y: CURB, z: q.z + Math.cos(q.yaw) * 1.9 }); face(g, q); } } },
    { id: 'bicycle-shop', title: 'Your own bicycle shop', todo: 'This store is yours. The jig has pipes and paint, and the assembly stand has frames and parts. Start both, carry finished bicycles to the rack, press E at the rack to see the books, then wait an hour or two inside. Work on your own bicycle here too.', expect: 'Frames come out of the jig, bicycles off the stand, and they show on the rack. Buyers come in the daytime, each sale goes to the bank and the buyer rides off. The shop screen shows what sells, for how much and how fast. Work on your own costs half here.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = own(s, shop(s, 'cycles')); lot = b.lot; s.state.x.pests.clear[lot] = s.state.day + 4; for (const k of ['bikerack', 'bikestand', 'bikejig', 'shelf'] as const) furnish(s, lot, k); Object.assign(b.store, { bicycles: 3, bikeframes: 3, bikeparts: 6, pipes: 8, paint: 3 }); for (const f of s.furnIn(lot)) { if (f.kind === 'bikejig') f.load = { pipes: 4, paint: 1 }; if (f.kind === 'bikestand') f.load = { bikeframes: 3, bikeparts: 3 }; } s.state.hour = 11; cash(s, 3000, 500); },
        place: (g: Game) => { add(g.sim, { grade: 1, ...beside(g, lot), fit: { frame: 2 } }); const l = g.city.lots[lot]; stand(g, front(l, -2.2)); const r = g.sim.furnIn(lot).find(f => f.kind === 'bikerack'); if (r) face(g, g.furnPoint(r)); } }; })() },
  ]),
  ...group('New 21: taxis', [
    { id: 'taxi-wave', title: 'Waving down a taxi', todo: 'A free taxi is coming down your street, with its roof sign lit. Look at it and press E. When it stops, press E to get in the back, click a building on the map, look at the fare and press Go. Look around, and press E to stop early.', expect: 'It pulls in at the curb near you. The fare shows before you agree. The meter ticks, the driver talks, and it keeps to its side of the road, waits behind other cars and never gets stuck. Stopping early costs only what the meter shows. Taxis that are taken have a dark sign and drive past.',
      go: { sim: s => { s.state.hour = 13; cash(s, 200); bare(s); }, place: g => { pavement(g, home(g.sim)); face(g, bringCab(g, false)); } } },
    { id: 'taxi-call', title: 'Calling a taxi at night', todo: 'It is 1 AM and few taxis are about. Open the phone (Tab), Order, and call one. Wait by the curb. Then ask for the marked place.', expect: 'One always comes, within about a minute, even when none was near. The fare is half as much again after 10 PM. Your marker, jobs and own places are listed under the map with their fares.',
      go: { sim: s => { s.state.hour = 1; cash(s, 200); bare(s); }, place: g => { pavement(g, home(g.sim)); const b = shops(g.sim, (_, k) => k === 'garden')[0]; if (b) mark(g, g.sim.lot(b), g.sim.lotName(b.lot)); } } },
    { id: 'taxi-skip', title: 'Skipping the ride', todo: 'You are in the back, on the way to a shop across town. Note the time, then press X to skip ahead. Pay the fare.', expect: 'The screen goes dark for a moment and you are at the curb by the shop\'s door. The clock has moved on by about what the trip takes, and jobs and deliveries due in that time have happened. You get out on the pavement side.',
      go: { sim: s => { s.state.hour = 13; cash(s, 200); bare(s); }, place: g => { const h = home(g.sim), from = lotPoint(h, 0); pavement(g, h); getIn(g, bringCab(g, true)); const far = shops(g.sim, () => true).map(b => ({ b, q: lotPoint(g.sim.lot(b), 0) })).sort((a, b) => Math.hypot(b.q.x - from.x, b.q.z - from.z) - Math.hypot(a.q.x - from.x, a.q.z - from.z))[0]; setOff(g, { ...far.q, label: g.sim.lotName(far.b.lot) }); } } },
    { id: 'taxi-catch', title: 'What a driver notices', todo: 'You carry a lot of weed and a taxi is waiting. Ride somewhere near. If the driver says something about it, pay without a tip, and on another ride with a good one. Then try running off, taking their money, and dragging one out from the street.', expect: 'Without a good tip, a driver who saw it trusts you less, the area heats up a little and they may call the police. A good tip settles it. Running off is a small crime, and a driver you cheated or robbed won\'t take you again. A robbed one stays home for two days. With the police after you nobody stops.',
      go: { sim: s => { s.state.hour = 13; cash(s, 400); s.state.bag.weed = 25; }, place: g => { pavement(g, home(g.sim)); face(g, bringCab(g, true)); } } },
  ]),
  ...group('New 23: out of town', [
    { id: 'county-road', title: 'The road out of town', todo: 'You are at the wheel in front of the way out of town: a bridge over river or sea, a tunnel where hills ring the city. Drive on, look round the county on the other side, then turn back and drive through the other way. Then get out and walk on to it (E). Open the map as well (M).', expect: 'The screen fades and 20 minutes pass, or an hour and a half on foot. You come out among fields, woods, houses and hills, with nothing of the city in sight, and with your car. The map shows the county beside the city with the bridge as a deck or the tunnel as a dashed line, and a marker set out there leads you through it. The suburbs are out here and not in town.',
      go: { sim: s => { s.state.hour = 15; me(s).ride = { kind: 'pickup', color: 1, damage: 0, x: 0, z: 0, yaw: 0 }; }, place: g => { const q = comingOut(g, 0, -26, -1.9), yaw = q.yaw + Math.PI; g.traffic.cars = g.traffic.cars.filter(c => Math.hypot(c.x - q.x, c.z - q.z) > 16); const c = g.traffic.leave(q.x, q.z, yaw, 'pickup'); keepRide(g); g.lastCar = g.traffic.bring(me(g.sim).ride!, c); stand(g, { ...q, y: 0 }); enterCar(g, g.lastCar); } } },
    { id: 'county-farm', title: 'A farm in the county', todo: 'You are on a farm track in the county. Walk round the house, the barns and the fields, then find the lake and the shops on the main road. Go through the wide doors of each barn, look up at the roof, look in the stalls and climb the steps to the hayloft. Then buy a barn and set down a planter and a shelf.', expect: 'Each barn is one open floor, dirt or boards, with posts and beams up into a high roof, stalls down one side and a hayloft across the back. Planters and racks go anywhere but the stalls and the steps. A house, one or two barns with high roofs, rows of crops or bales, a silo and a fence by the road. Few people and cars about, crickets at night, and no city noise. The police boss here is a sheriff. A taxi only comes out here if you call one.',
      go: { sim: s => { s.state.hour = 16; }, place: g => { const c = g.city.country!, f = c.farms[0], d = f.dirt[0], b = g.city.blocks[f.block], z = Math.abs(d.z0 - b.z0) < 1 ? d.z0 - 1 : d.z1 + 1, x = (d.x0 + d.x1) / 2; stand(g, { x, y: 0, z }); g.traffic.resettle(); face(g, { x, z: (d.z0 + d.z1) / 2 }); } } },
    { id: 'county-life', title: 'Gangs and the sheriff out in the county', todo: 'You are by the roadhouse, a stranger with weed in your bag. Talk to the biker boss: pay the dues and sell to them. Look over the bikers, and find one of the sheriff\'s deputies walking the road. Walk to the farmhouse marked on your map and meet the family. In the roadhouse, talk to whoever runs it and take the room upstairs. Then go back to town over the bridge or through the tunnel and come out again with the weed still on you, a few times.', expect: 'The bikers wear patched vests, jeans and boots, and no two are alike. Deputies are in tan and brown with a wide hat and a star, unlike the police in town. Both gangs sell and collect only as they say. A line says you are a stranger here and the sheriff is watching. Now and then a deputy takes a look and you are wanted. The room passes eight hours. Punch one of them and they stop dealing for a week.',
      go: { sim: s => { s.state.hour = 15; cash(s, 1000); s.state.bag.weed = 30; }, place: g => { const bar = g.city.lots.find(l => l.biz === 'bar' && outOfTown(g.city, l.x0))!; stand(g, front(bar, 3)); g.traffic.resettle(); face(g, front(bar, 0)); const far = haunt(g, 'family')!; mark(g, far.lot, 'The family'); } } },
    { id: 'leave-country', title: 'Leaving the country', todo: 'The war is won, your berth is paid for and your papers are ready. Open the phone (Tab), go to Rivals, bring somebody or not, and set out. Lose the police, follow the mark to the end of the pier and go aboard.', expect: 'Two federal agents wait near the pier. Walking past is hold to walk, stand still when they look. Getting through ends the game on the stats screen, which can take you back to before you set out.',
      go: { sim: s => { afterTheWar(s); Object.assign(s.state.x.leaving, { route: 'ship', paid: true, papers: 1, party: [] }); }, place: g => pavement(g, home(g.sim)) } },
    { id: 'airfield', title: 'The county airfield', todo: 'A stolen sedan stands in the freight yard and you have a pistol and weed on you. Talk to the freight agent and send the car abroad. Go into the terminal by the front door, visit the ticket counter, walk through to security and out of the gate door at the back, then come back in. Pay the baggage handler by the carousel in baggage claim, send goods, and go through again. Airside, look over the apron and the jets, talk to the ramp chief and see the pilot in the hangar.', expect: 'A terminal you can walk through, with a ticket hall, security and baggage claim. A fence whose only gate is the terminal\'s back door, a tower, a hangar with a business jet and its steps, a second jet on the apron, a light plane, baggage carts, trucks, windsocks, and staff and pilots dressed for their jobs. The gate keeps your pistol and gives it back. Without the handler your weed is sometimes found. Climbing the fence raises the alarm, and so does any crime in front of the cameras. Nobody sells a way out until you have a reason to leave.',
      go: { sim: s => { s.state.hour = 13; cash(s, 1500); s.state.bag.weed = 25; s.state.weapons = { bat: false, pistol: true, ammo: 24 }; }, place: g => { const a = g.city.country!.airport!, c = park(g, home(g.sim), 'sedan')!; c.x = a.freight.x0 + 10; c.z = a.freight.z0 + 10; c.stolen = c.open = true; g.lastCar = c; const q = { x: a.freight.x0 - 4, y: 0, z: a.freight.z0 + 10 }; stand(g, q); g.traffic.resettle(); face(g, { x: c.x, z: c.z }); } } },
    { id: 'county-taxi', title: 'A taxi out of town and back', todo: 'You are in the back of a taxi in town. Pick a place out in the county on the map, check the fare and press Go. At the other end, pay, open the phone (Tab), Order, call a taxi and ride back to town. Try it once with Skip ahead (X). If you have a motorcycle, ride it across too.', expect: 'The fare includes the bridge toll or tunnel charge. The taxi drives out of town, the screen fades, and it comes out in the county and drives on to the door. The clock moves on. A taxi called from the county takes a little longer to come. The ride home works the same way. A motorcycle takes 20 minutes across, like a car.',
      go: { sim: s => { s.state.hour = 14; cash(s, 600); bare(s); }, place: g => { pavement(g, home(g.sim)); getIn(g, bringCab(g, true)); } } },
  ]),
  ...group('Getting around', [
    { id: 'crew-grown', title: 'A crew on its way up', todo: 'You back this crew, and they are one night from being a small gang. Look at them, talk to the leader and try everything under "Help them along". Open Rivals (Tab) and look at their card and what they buy. Then sleep one night and come back to this corner.', expect: 'Whoever joined them later dresses alike, and each other corner has a seller and customers. The card shows loyalty, how far they have come, and what they pay. After the night a message says they are a small gang, there are more of them, and the first time you walk up they whistle and wave you over.',
      go: (() => { let c: CornerCrew; return { sim: (s: Sim) => { c = crewSet(s, 1, (q, r) => { r.grown = 99; r.care = 8; r.loyalty = 82; r.shape.cash = 45; r.more.push(nextCorner(s, q)); }); s.state.bag.weed = 12; s.state.weapons = { bat: true, pistol: true, ammo: 24 }; const b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')); furnish(s, b.lot, 'shelf'); b.store.weed = 60; }, place: (g: Game) => byCrew(g, c) }; })() },
    { id: 'war-street', title: 'The war for the city', todo: 'You raised this crew into an armed small gang. Open Rivals (Tab), start the war yourself, and read the warning first. Fight at the flashpoint marked on the map, buy them guns, then try buying a gang off or a sit-down. Sleep through a few nights until it ends. Restart it and advise them to start it instead.', expect: 'Nothing starts until you say yes. Gangs pick sides, shops shut at 7 PM and more police are about. Each morning says who took what. It ends won, lost or settled within a week, leaves boarded windows where it was fought, and gives you 4 days before a federal warrant. In those days, paying a lawyer on the Feds page or burning their file stops the warrant.',
      go: (() => { let c: CornerCrew; return { sim: (s: Sim) => { c = crewSet(s, 2, (_, r) => { r.loyalty = 82; r.care = 8; r.shape.muscle = 45; }); cash(s, 6000); s.state.weapons = { bat: true, pistol: true, ammo: 72 }; for (const p of hands(s, 2)) s.assign(p, 'guard', s.city.home); }, place: (g: Game) => { byCrew(g, c); g.weapon = 1; } }; })() },
    { id: 'crew-trouble', title: 'A gang leaning on your crew', todo: 'Two people from a gang are leaning on a crew you back. Walk up and tell them to leave, and knock them down. Restart this one and send guards or money from Rivals (Tab) instead. Then restart it and just sleep.', expect: 'A line on screen says how long they have. Once both are down the crew thanks you and thinks more of you. Help from the phone shows its chance first. Sleep through it and they lose growth or a corner more often than not, and hold it against you.',
      go: (() => { let c: CornerCrew; return { sim: (s: Sim) => { const g = GANGS.find(f => !outfitOf(s, f).gone)!; c = crewSet(s, 1, (q, r) => { r.loyalty = 60; attacked(s, q, g); }); seeGang(s, g, false); s.state.weapons = { bat: true, pistol: true, ammo: 48 }; for (const p of hands(s, 2)) s.assign(p, 'guard', s.city.home); }, place: (g: Game) => { byCrew(g, c); g.weapon = 1; } }; })() },
    { id: 'crew-table', title: 'A crew that has had enough', todo: 'You took 40% of what they make and were not there when it mattered. Their leader waits at the table inside. Go in, sit down, and see what it takes. Try too little first. Restart it and look at the other answers under Rivals (Tab): back somebody else, cut them off, go to war.', expect: 'The table names why they are unhappy, and shows when your offer is enough. Two poor offers and they walk out to their car. A deal makes them loyal again, and breaking what you promised costs more than before. At war, they go for you on sight, come looking for you, and hit your places until they are beaten or you sit down.',
      go: (() => { const at = sitdown(m => m.place >= 0); return { sim: (s: Sim) => { at.sim!(s); const m = s.state.x.rivals.talk!; s.state.x.rivals.talk = null; const c = crewSet(s, 1, (_, r) => { r.loyalty = 24; r.sign = 2; r.signed = s.state.day; r.cut = 0.4; r.grudges = { cut: s.state.day, help: s.state.day - 1 }; }); s.state.x.rise.talk = { corner: c.corner, venue: m.venue, place: m.place, x: m.x, z: m.z, at: s.now(), until: s.now() + 8, told: true, met: false, patience: 2 }; }, place: at.place }; })() },
    { id: 'crew-hustle', title: 'What a hustle crew becomes', todo: 'A hustle crew you back is at the gaming den. Talk to the leader and give them phone parts, blank cards or SIM cards under "What they become". Give one kind twice. Then look at their card under Rivals (Tab).', expect: 'Computers and parts make hackers, printers and cards make forgers, phones and SIMs make hype sellers, and the last word goes to whatever they had most of. They have clients instead of corners. Jobs that suit their trade get better odds.',
      go: { sim: s => { const h = hangout('den', 16); h.sim!(s); crewSet(s, 0, (_, r) => { r.care = 6; }, true); s.state.hour = 16; Object.assign(s.state.bag, { parts: 12, cards: 32, sims: 24 }); }, place: hangout('den', 16).place } },
    { id: 'parkour', title: 'Sprinting, climbing and sliding', todo: 'Hold Shift and run at the low wall ahead, then hold Space to climb it. Sprint on open ground and press C to slide. Jump a few times.', expect: 'You pull up over the wall without snagging, the slide carries you and ducks your view, and energy drops a little.', go: { place: g => { if (!ledge(g)) pavement(g, home(g.sim)); } } },
    { id: 'stairs', title: 'Stairs and lifts', todo: 'Call the lift (E) and ride to the top floor. Go out on the roof if you can, then take the stairs all the way down to the basement.', expect: 'The lift lists every floor and puts you on the one you pick. Stairs are smooth, the roof door is clear from the inside, floors appear before you reach them and there are no holes.',
      go: { place: g => { const l = buildings(g.sim, l => !l.biz && !l.mark && !l.slant && l.floors > 3 && !!planOf(g.city, l.id).lift)[0]; giveFob(g.sim, l.id); const [x, z] = lotFrame(l).at(entryU(l), 1); stand(g, { x, y: CURB, z }); const q = g.interiors.landing(l.id, 0); if (!standBy(g, { x: q.button.x, y: CURB, z: q.button.z }, t => t.label === 'Call the lift', CURB)) stand(g, q); } } },
    { id: 'corners', title: 'Corner buildings', todo: 'Go in through the street door of this slanted building. Walk along the slanted wall, try the rooms, go upstairs.', expect: 'The slanted wall is solid and smooth to walk along, doors and stairs line up, and you never see outside through a gap.',
      go: { place: g => { const l = buildings(g.sim, l => !!l.slant)[0]; stand(g, front(l, 2.5)); face(g, front(l, 0)); } } },
    { id: 'chatter', title: 'Street chatter', todo: 'You are on the pavement. Stand about for half a minute and watch the people near you. Then take a swing at somebody.', expect: 'Short lines pop up over heads now and then, some of them answered by whoever is beside them, and nobody speaks through a wall. The ones who run shout as they go. Nobody walks through walls, fences or posts, even after running. Options turns the lines off.', go: flush(500, s => { s.state.hour = 13; }) },
    { id: 'cars', title: 'Stealing and driving cars', todo: 'Press E at the car: work the slim jim, then the wires. Drive it. T changes the radio, C looks behind, Space is the handbrake. Carry the crate to the back and load the trunk.', expect: 'Both mini games work, the car steers and crashes sensibly, the radio changes, and the crate goes in the trunk and comes out again.',
      go: { place: g => { const l = home(g.sim); park(g, l, 'sedan'); const q = front(l, SIDEWALK - 1); stand(g, q); face(g, front(l, SIDEWALK + 1.3)); crate(g.sim, front(l, SIDEWALK - 0.5, 1.5), 'snacks', 20); } } },
    { id: 'motorcycles', title: 'Motorcycles', todo: 'Three motorcycles are at the kerb. Press E at one and work the wires, then ride it. Lean into a few corners, then crash into a wall at speed. Stand the bike up again, and watch for other riders in the traffic.', expect: 'No door to force. You can see yourself on the bike, it eases into bends without sliding, and a crash sends you over the bars: you fly, land, get up, and the bike lies where it hit. Parked bikes rest on their stands. A garage sells them too.',
      go: { place: g => { const l = home(g.sim); park(g, l, 'roadster'); park(g, l, 'sportbike', 4); park(g, l, 'steambike', -4); const q = front(l, SIDEWALK - 1); stand(g, q); face(g, front(l, SIDEWALK + 1.3)); } } },
    { id: 'bust-up', title: 'Bust up a place', todo: 'Somebody has asked you to wreck the shop in front of you (the job is on your phone). Go in with the bat (key 2) and smash the two pieces of equipment by the side walls. Go back to whoever asked and get paid. Then smash one thing in some other shop for no reason, and shoot another. Sleep a few days and look in again. Another time, send a corner crew: their card has Bust and Collect.', expect: 'Up close, an orange arrow hops over each thing to wreck. The equipment cracks, then breaks, with glass, noise and a kick. The owner loses a lot of trust. If somebody saw, a line above your health counts down while they call the police, and leaving before it ends loses them; an officer who sees it comes at once. The job pays once both are wrecked, half if somebody got hurt. A wrecked shop shuts for the day and does less trade until it can pay for new things from its till.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const p = s.state.people.find(q => { if (q.job !== 'owner') return false; const was = q.rel; q.rel = BUST.trust + 10; for (let i = collectionsFor(s, q); i < BUST.collections; i++) noteCollection(s, q); const j = offerBust(s, q); if (typeof j !== 'string' && streetShop(s.city.lots[j.lot])) return true; q.rel = was; return false; })!; takeBust(s, p); lot = bustFrom(s, p)!.lot; openUp(s, s.bizAt(lot)!); s.state.weapons.bat = true; }, place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!); g.weapon = 1; stand(g, front(l, 1.8)); face(g, front(l, -4)); mark(g, l, g.sim.lotName(lot)); } }; })() },
    { id: 'hot-car', title: 'A stolen car that will not stay yours', todo: 'The sedan at the kerb was taken a while ago. Drive it and watch the line above your health bar. Get out near the officer. Then take it to a chop shop (marked on your map), talk to the owner and look at the respray and the price. Last, leave it outside home and sleep till tomorrow.', expect: 'The line says how hot it is, and it gets hotter with time. An officer who sees it may run the plates and come after you. Parked at the chop shop it is out of sight and the clock stops. One respray takes some of the heat off. The price drops as it gets hotter, and garages refuse a hot one. Left outside home overnight, police tow it with what is in the trunk.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = shop(s, 'chop'); lot = b.lot; openUp(s, b); cash(s, 1000); }, place: (g: Game) => { const l = home(g.sim), c = park(g, l, 'sedan')!; c.stolen = c.open = true; c.hot = { since: g.sim.now() - 2.5 }; g.lastCar = c; stand(g, front(l, SIDEWALK - 1)); face(g, front(l, SIDEWALK + 1.3)); const q = front(l, SIDEWALK - 1, 12); g.crowd.make('cop', q.x, q.z, null); const at = g.sim.lot(g.sim.bizAt(lot)!); mark(g, at, g.sim.lotName(lot)); } }; })() },
    { id: 'car-workshop', title: 'Work on your own car', todo: 'You are outside a chop shop after dark with your own muscle car at the kerb. Go in, talk to the owner and pick "Work on your muscle car" at the bottom. Try colors, rims, tint and neon, then spray it yourself. Fit an engine part, tune it yourself, and take the car for a drive.', expect: 'The view swings round your car while you pick, and shows each choice before you pay. Closing the screen without paying puts the car back as it was. Even sweeps give clean paint, and staying in one spot makes it run, which shows on the car. Faster parts can be felt at the wheel. A garage does the same, apart from neon and the race engine.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = shop(s, 'chop'); lot = b.lot; openUp(s, b); s.state.hour = Math.max(s.state.hour, 20); cash(s, 9000, 9000); me(s).ride = { kind: 'coupe', color: 0, damage: 0, x: 0, z: 0, yaw: 0 }; },
        place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!), c = park(g, l, 'coupe'); if (c) { g.lastCar = g.traffic.bring(me(g.sim).ride!, c); keepRide(g); } stand(g, front(l, 1.8)); face(g, front(l, -4)); mark(g, l, g.sim.lotName(lot)); } }; })() },
    { id: 'car-extras', title: 'A loud car with something to hide', todo: 'It is late, and your own car is at the kerb with a big sound system, a hidden compartment, full armor, run-flat tires and a scanner. There are five crates in its trunk, three of them illegal. Get in, press T for the radio, get out again and walk away from the music. T by the car turns it off. Then hit somebody near the car and let the police arrest you.', expect: 'The music plays on from the car when you get out, and you hear it from down the street before you see the car. While you drive, officers nearby show on the map. The police search the trunk when they arrest you by the car, take what is illegal, and miss the two crates in the hidden compartment. Late at night in a quiet neighborhood, neighbors call the police about the noise.',
      go: { sim: (s: Sim) => { s.state.hour = 22.5; cash(s, 3000, 3000); me(s).ride = { kind: 'coupe', color: 0, damage: 0, x: 0, z: 0, yaw: 0, tune: { paint: 12, rims: 4, neon: 1, parts: { sound: 3, stash: 1, armor: 2, flats: 1, scanner: 1 } } }; },
        place: (g: Game) => { const l = home(g.sim), c = park(g, l, 'coupe'); if (c) { g.lastCar = g.traffic.bring(me(g.sim).ride!, c); keepRide(g); } g.sim.state.trunk = [{ item: 'weed', furn: null, n: 10 }, { item: 'soil', furn: null, n: 4 }, { item: 'chip', furn: null, n: 20 }, { item: 'weed', furn: null, n: 4 }, { item: 'snacks', furn: null, n: 20 }]; stand(g, front(l, SIDEWALK - 1)); face(g, front(l, SIDEWALK + 1.3)); const q = front(l, SIDEWALK - 1, 9); g.crowd.make('cop', q.x, q.z, null); } } },
    { id: 'car-mend', title: 'Fix a car with your own hands', todo: 'You are outside a chop shop with your own car, dented and short of a front wheel. Look at the bare rim and put the spare on (E): tighten the nuts across from each other and let go in the green. Then go in, talk to the owner and pick "Hammer the dents out". Swing each time the ring meets the dent.', expect: 'The car sits level again once the wheel is on. Good blows take the dents out of the car you can see, and its condition goes up. Tightening nuts side by side or too far leaves the wheel wobbling. A car has one spare, and a garage sells more.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = shop(s, 'chop'); lot = b.lot; openUp(s, b); cash(s, 500, 500); me(s).ride = { kind: 'coupe', color: 0, damage: 0.42, harm: { ...fresh(), dents: [{ x: -0.8, z: -0.9, deep: 0.3 }, { x: 1, z: 0.1, deep: 0.25 }, { x: -1, z: 0.3, deep: 0.28 }, { x: 0.4, z: 1, deep: 0.25 }], tires: [1, 0, 0, 0] }, x: 0, z: 0, yaw: 0 }; },
        place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!), c = park(g, l, 'coupe'); if (c) { g.lastCar = g.traffic.bring(me(g.sim).ride!, c); keepRide(g); } stand(g, front(l, 1.8)); face(g, front(l, 4)); mark(g, l, g.sim.lotName(lot)); } }; })() },
    { id: 'race', title: 'A night at the races', todo: 'It is evening, and people with cars have met up. Yours is among them. Talk to the driver in front of you, look at both times and race for $50. Hold W to keep the needle in the green, press Space on the green light, press Space again at each green band to change up, and Shift for the boost. Then talk to whoever holds the money, bet on the next race and watch it.', expect: 'The race runs in its own window with your own car, paint and lights. A good start and clean shifts beat a slightly faster car. Going before the green light loses, and so does sitting in the red until the engine goes. The engine note climbs and drops with each gear. People cheer, and money changes hands afterwards.',
      go: { sim: s => { cash(s, 800); const x = s.state.x.racing; raceNight(s, { kind: 'coupe', tune: { paint: 6, stripe: 1, rims: 3, neon: 2, parts: { engine: 1 } } }, () => !x.meet!.trouble && !isBike(racerOf(s, x.meet!.who[0]).kind)); }, place: g => byRaces(g, racerKey(meetNow(g.sim)!.who[0])) } },
    { id: 'race-slip', title: 'A race for a car', todo: 'Talk to the driver in front of you and pick "Car against car". Read the warning, go back once, then do it. If you win, keep their car or sell it. Jump here again and lose on purpose by pressing Space before the light.', expect: 'A warning says plainly that this is the only car you own and that losing it is for good, before anything is agreed. Win and you choose: keep it, and your old one is sold, or sell it on the spot. Lose and your car is gone from the street and from your phone.',
      go: (() => { let id = -1; return { sim: (s: Sim) => { cash(s, 300); const x = s.state.x.racing; raceNight(s, { kind: 'coupe', tune: { paint: 2, parts: { engine: 2, tires: 1 } } }, () => { id = x.meet!.who.find(q => forCars(s, racerOf(s, q)) && !isBike(racerOf(s, q).kind)) ?? -1; return id >= 0 && !x.meet!.trouble; }); }, place: (g: Game) => byRaces(g, racerKey(id)) }; })() },
    { id: 'car-store', title: 'Cars put away', todo: 'You are inside a body shop of your own, with a car on its floor. Walk round it. Open your phone, Empire, and under Your cars put your saloon away here or in the warehouse, then have one brought round. Race for a car ("A race for a car") with this game\'s places to see "Send it to" when you win.', expect: 'Each car stands on the floor in its own paint, and you cannot walk through it or set furniture on it. The phone says where each one is. Bringing one round parks it at the kerb, and the car you were driving goes back to the same patch of floor. With no crew, a driver costs $40.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { lot = garage(s); s.buyFlat(shedFor(s), true); me(s).ride = { kind: 'sedan', color: 2, damage: 0, x: 0, z: 0, yaw: 0 }; const r = putAway(s, lot, { kind: 'coupe', color: 0, damage: 0, tune: { paint: 6, stripe: 1, rims: 3, parts: {} } }); if (!r.ok) throw new Error(r.text); },
        place: (g: Game) => { const c = g.sim.state.x.carstore.cars[0], l = g.city.lots[lotOf(c.place)], f = lotFrame(l), [x, z] = f.at(c.u + 3.2, 1.3), [tx, tz] = f.at(c.u, c.v), y = placeY(g.city, c.place); stand(g, { x, y, z }); face(g, { x: tx, z: tz, y: y + 0.6 }); const q = park(g, l, 'sedan'); if (q) { g.lastCar = g.traffic.bring(me(g.sim).ride!, q); keepRide(g); } } }; })() },
    { id: 'race-gang', title: 'Drive for a gang', todo: 'Somebody from a gang that trusts you has a car and no driver. Talk to them, look at the offer and at the note from the other side, and drive. Then jump here again, agree to lose, and lose.', expect: 'You drive their car, in their colors, with their money on it. Win and you get a share and they think better of you. Lose and you owe them, paid off day by day or at once from the phone (Empire, Racing). Agreeing to lose pays from the other side, and it can come out a day or so later: your word suffers and they turn on you.',
      go: { sim: s => { cash(s, 900); const f = GANGS[0], x = s.state.x.racing; for (const q of GANGS) seeGang(s, q); tieOf(s, f).face = 70; s.state.hostility[f] = 0; raceNight(s, { kind: 'sedan' }, () => { if (x.meet!.trouble) return false; arrive(s); return !!x.meet!.drive?.gang && !!x.meet!.drive.fix; }); }, place: g => byRaces(g, 'racejob') } },
    { id: 'exporter', title: 'The Exporter and the list', todo: 'You are on the lot on the quay with one car from the list parked behind you. Talk to the Exporter, read the list, and hand the car over. Then put another one on your map and go and find it.', expect: 'A clean lot whose paving and white lines hold still as you walk back from it, one calm person, and a list typed on paper with a color, a condition, a deadline and a price for each. The price shows what was taken off and why. A perfect car pays at least $1,500 and gets a stamp.',
      go: { sim: onList, place: g => atLot(g) } },
    { id: 'exporter-price', title: 'A scratched car costs you', todo: 'The car on the lot has been hit. Talk to the Exporter and look at the price before you hand it over.', expect: 'The full price is at the top, and under it what the dents cost. It pays much less than the same car without a mark.', go: { sim: onList, place: g => atLot(g, 0.16) } },
    { id: 'exporter-tower', title: 'A wanted car behind a garage door', todo: 'You are outside a tower. The car is in its garage. Open the roller door with the fob scanner (E), walk in, get in and drive it out.', expect: 'The door only shows on a tower with a listed car in it, with panels, tracks, handles and grime. Once the code is copied it rolls up on a real garage: the car nose out, tires, tools and oil stains round it, and solid walls. You drive it out yourself. Three mistakes set off the alarm.',
      go: { sim: s => { onList(s); const q = spotsFor(s, 'tower')[0], w = s.state.x.exporter.list[0]; Object.assign(w, { ...q, where: 'tower', kind: 'coupe' }); }, place: g => { const l = g.city.lots[g.sim.state.x.exporter.list[0].lot], d = garageDoor(l), f = lotFrame(l), [x, z] = f.at(d.u + d.w / 2, -1.7), [tx, tz] = f.at(d.u + d.w / 2, -0.1); stand(g, { x, y: CURB, z }); face(g, { x: tx, z: tz, y: CURB + 1.3 }); g['aim'](); } } },
    { id: 'strip-car', title: 'Take a stolen car apart', todo: 'A stolen muscle car stands outside your own garage. Go in, talk to whoever runs it and pick "Take it apart yourself". Pick a section by clicking its number on the car, and try the engine too early once. Then work down the list: undo bolts and let go in the green, black battery lead first, saw the exhaust, hoist the engine, cut the stereo wires, and loosen wheel nuts in a star.', expect: 'The car stands in a garage, not on the street. Each part you finish comes off the real car and drops onto the floor beside it, until a bare shell is left. The list shows what is off, what is left and what each is worth. Forcing a section out of order says what is in the way and costs you. You end up with car parts, and a neat job also saves a good part under "Good parts you saved".',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { lot = garage(s); }, place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!); lifted(g, l, 'coupe'); stand(g, front(l, 1.8)); face(g, front(l, -4)); mark(g, l, g.sim.lotName(lot)); } }; })() },
    { id: 'new-identity', title: 'A new identity for a stolen car', todo: 'The car behind your garage door has been there two days. Talk to whoever runs the garage and take it out. Then look at the line above your health bar and drive it to the Exporter.', expect: 'It comes out at the kerb with nobody looking for it. The papers hold for half a day, and after that it gets hotter like any stolen car. The Exporter pays for it even though it is not on the list.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { onList(s); lot = garage(s); s.state.x.carwork.rework.push({ lot, until: s.now(), told: true, car: { kind: 'cruiser', color: 2, damage: 0, mark: {} } }); }, place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!); stand(g, front(l, 1.8)); face(g, front(l, -4)); mark(g, l, g.sim.lotName(lot)); } }; })() },
    { id: 'car-tracker', title: 'Find the tracker', todo: 'The limousine at the kerb is stolen and something in it is calling home. Stand in front of it and look for the tracker (E). Follow the signal and hold to jam it before the big clock runs out. Restart the check and leave the car standing instead.', expect: 'It is the fob scanner with a large countdown that drains, turns red and shakes at the end, ticking faster. Found in time, the tracker is dead. Too late, or left alone for about half a minute, police come straight for the car.',
      go: { sim: s => { s.state.x.fobs.scanner = true; }, place: g => { const l = home(g.sim), c = lifted(g, l, 'limo', { tracker: 'live' }, 1.5); const q = c ? { x: c.x - Math.sin(c.yaw) * (SPECS[c.kind].len / 2 + 0.7), y: 0.02, z: c.z - Math.cos(c.yaw) * (SPECS[c.kind].len / 2 + 0.7) } : front(l, 2); stand(g, q); if (c) face(g, { x: c.x, z: c.z, y: 0.8 }); g['aim'](); } } },
    { id: 'bait-car', title: 'Too good to be true', todo: 'A showy car stands unlocked down the street. Walk to the front of it and look it over (E). Look at the van beside it too. Then take the car anyway.', expect: 'The look says what is wrong with it, and the van has people in it. A few seconds after you drive off the engine dies, the white van pulls up behind you and plain clothes detectives jump out, and police nearby come too. An ordinary car says nothing of the kind.',
      go: { sim: s => { s.state.stats.cars = 5; plantBait(s, new Rng(7)); }, place: g => { const b = g.sim.state.x.cartrouble.bait!; stand(g, { x: b.x + 200, y: 0.02, z: b.z }); cartroublePlay.step!(g, 2); const n = g.crowd.streetPoint(b.x, b.z, 9); stand(g, { x: n.x, y: g.ground(n.x, n.z), z: n.z }); face(g, b); } } },
    { id: 'boss-car', title: 'The wrong car', todo: 'The limousine you are beside belongs to a gang boss, and you have taken it. Drive it round the block and park it back on the mark on the street. Restart the check and keep it: sleep till tomorrow, then walk outside.', expect: 'A message says whose it is and how long you have. Put back without a dent, they let it go. Kept, they come for you, and the Exporter won\'t touch it.',
      go: { sim: s => { s.state.stats.cars = 5; const g = GANGS.find(q => shopsOf(s, q).length)!; plantBoss(s, new Rng(3), g); }, place: g => { const b = g.sim.state.x.cartrouble.boss!, away = g.crowd.streetPoint(b.x, b.z, 70); stand(g, { x: away.x, y: 0.02, z: away.z }); cartroublePlay.step!(g, 2); const c = g.traffic.cars.find(q => q.mark?.gang), n = g.crowd.streetPoint(b.x, b.z, 3); stand(g, { x: n.x, y: g.ground(n.x, n.z), z: n.z }); face(g, b); if (c) { c.stolen = c.open = true; g.lastCar = c; took(g, c); } } } },
    { id: 'carjack', title: 'Somebody wants your car', todo: 'You are sitting in your own showy car after dark and two people are walking up to it. Drive off. Restart the check and stay put instead, and pick what to do in the window that opens. Try fighting them, then hand it over and go and get the car back from where it is marked.', expect: 'There is time to drive away. If you wait, a window says they have the drop on you, with a fight, a gun if you have one, the gas pedal, paying them off or the keys. If they get the car they drive off, and a moment later the car is marked on your map some streets away, a little scratched, with one of them beside it. You never lose it for good.',
      go: { sim: s => { s.state.hour = 23; me(s).ride = { kind: 'coupe', color: 0, damage: 0, x: 0, z: 0, yaw: 0, tune: { paint: 12, rims: 4, neon: 1 } }; }, place: g => { const l = home(g.sim), c = park(g, l, 'coupe'); if (!c) return; const own = g.lastCar = g.traffic.bring(me(g.sim).ride!, c); keepRide(g); stand(g, front(l, SIDEWALK - 1)); enterCar(g, own); jack(g, own); } } },
    { id: 'custom-work', title: 'Customers in your garage', todo: 'Three people have left their cars at your garage. Go in, talk to whoever runs it and do the jobs under "Customers", or walk up to the front of a car and start there (E). Do one of them badly on purpose.', expect: 'Each job is one of the mini-games you know, with the car shown in your garage rather than on the street. Good work pays into the bank with a tip at the top, and bad work pays nothing. Your name with customers goes up and down with it.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { lot = garage(s); const b = s.bizAt(lot)!, r = new Rng(5); for (const w of ['paint', 'dents', 'tune'] as const) addOrder(s, b, r, w); }, place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!); stand(g, front(l, 1.8)); face(g, front(l, -4)); mark(g, l, g.sim.lotName(lot)); } }; })() },
    { id: 'wreck', title: 'Cargo in a battered car', todo: 'The car is badly dented and has crates in the trunk. Walk round it first, then drive it (E) and keep crashing into walls. If the engine catches fire, get out and try to unload the trunk before the car burns out.', expect: 'The car looks as battered as it is before you touch it. Hard knocks add dents, break glass and throw a crate out into the road. Once the car is wrecked or burned out, whatever is still in the trunk is destroyed.',
      go: { place: g => { const l = home(g.sim); const c = park(g, l, 'sedan')!; c.damage = 0.65; g.traffic.look(c); c.stolen = c.open = true; g.lastCar = c; g.sim.state.trunk = [{ item: 'soil', furn: null, n: 2 }, { item: 'snacks', furn: null, n: 20 }, { item: 'sugar', furn: null, n: 8 }]; stand(g, front(l, SIDEWALK - 1)); face(g, front(l, SIDEWALK + 1.3)); } } },
    { id: 'car-damage', title: 'Dents, glass, tires and engine fires', todo: 'Two cars are at the kerb. Drive the near one (E) and crash it nose first, then sideways, then into the other car. Keep hitting the same front corner until a tire comes off, and drive on. Keep crashing until the engine catches fire, then get out and stand back.', expect: 'Metal is pushed in where you hit, on both cars, and lamps go out there. Glass cracks first and smashes at the next hard hit on that side. A tire wobbles, then comes off and rolls away. The car sits low on that corner, throws sparks, is slower and pulls to that side. Past about 70% damage you are warned about the engine. A fire burns for 20 seconds, hurts you if you stay in, and leaves a black shell that does not drive.',
      go: { place: g => { const l = home(g.sim), c = park(g, l, 'sedan')!; c.damage = 0.3; g.traffic.look(c, { ...fresh(), dents: [{ x: -0.7, z: -1, deep: 0.12 }], tires: [0.7, 0, 0, 0] }); c.stolen = c.open = true; g.lastCar = c; park(g, l, 'taxi', 9); stand(g, front(l, SIDEWALK - 1)); face(g, front(l, SIDEWALK + 1.3)); } } },
    { id: 'car-cover', title: 'Cars as cover', todo: 'Two armed people are across the road behind a parked car. Crouch (C) behind the car on your side, then stand up and shoot back (3, right button). Aim at their car too: its body, a window twice, and a tire.', expect: 'With a car between you and a gunman, crouching keeps you from being hit, until they walk round it. The same goes for them. Cars dent where bullets land, windows crack, then smash and let the next round through, tires come off after a few hits, and a parked car sounds its alarm.',
      go: { sim: s => { s.state.weapons = { bat: true, pistol: true, ammo: 60 }; }, place: g => { const l = home(g.sim); park(g, l, 'sedan'); park(g, l, 'wagon', 7); stand(g, front(l, SIDEWALK - 0.5)); face(g, front(l, SIDEWALK + 8)); g.weapon = 2; for (const along of [-2, 3]) { const q = front(l, SIDEWALK + 8, along), a = g.crowd.goon(q.x, q.z, 1, -1); a.arms = 'pistol'; a.mode = 'fight'; a.kept = 'hunt'; } } } },
    { id: 'drone', title: 'The camera drone', todo: 'Press F. Fly with WASD, Space and C. Pass near police officers, or the gang members posted outside a rival shop, to tag them. Then press F again and open the map (M).', expect: 'The drone flies and the view follows, tagged people show on the map, and the battery runs down and recharges.', go: { sim: s => { s.state.drone = true; }, place: g => pavement(g, home(g.sim)) } },
  ]),
  ...group('Street crime', [
    { id: 'fighting', title: 'Fighting', todo: 'Take on the two gang members. 1 is fists, 2 the bat, 3 the pistol, click to hit or shoot. Watch your health and their hands.', expect: 'Once you attack, some lookouts grab a bat and now and then a pistol. You can see each punch or swing coming and step back from it, hits shove both ways, a gunshot brings police, and if you go down you wake at home with less cash.', go: lookouts() },
    { id: 'furniture-loot', title: 'Searching furniture and racks', todo: 'You are in a storage cage under a building. Press E on the rack and take something. Then go upstairs into a home, look at drawers, wardrobes, cupboards and the fridge and press E. Warehouses, stockrooms and offices work the same way.', expect: 'A rack opens with a different number of goods from the next one. Furniture gives up what is in it at once, or says there is nothing worth taking, and cannot be searched again for some days. Anybody who sees you, or a camera, reacts. Your own places are left alone.',
      go: { place: g => {
        for (const l of buildings(g.sim, l => !l.biz && !l.mark && !l.slant)) for (const level of planOf(g.city, l.id).levels.filter(v => v.rooms.some(r => r.kind === 'lockup'))) {
          const [x, z] = lotFrame(l).at(entryU(l), 1); stand(g, { x, y: level.y, z });
          for (const c of g.interiors.active.get(l.id)?.floors.get(level.n)?.caches ?? []) if (c.kind === 'rack' && c.room === 'lockup' && standBy(g, { x: c.x, y: c.y, z: c.z }, t => t.label.startsWith('Take from the rack'), level.y)) return;
        }
      } } },
    { id: 'locks', title: 'Lock picking', todo: 'Press E on the locked door, choose "Pick the lock" and play it. Look round the room afterwards.', expect: 'The lock game opens. Winning opens the door, leaves goods to take and some cash. Losing snaps the pick loudly. Somebody at home may call the police.',
      go: { place: g => {
        for (const l of buildings(g.sim, l => !l.biz && !l.mark && !l.slant)) {
          const [x, z] = lotFrame(l).at(entryU(l), 1);
          for (const level of planOf(g.city, l.id).levels.filter(v => v.n >= 0 && v.n < 3)) {
            stand(g, { x, y: level.y, z });
            for (const d of [...g.doors.all.values()]) if (d.lock?.kind === 'unit' && Math.abs(d.y - level.y) < 0.5 && !g.sim.bizAt(d.lock.place)) { const q = g.doors.point(d); if (standBy(g, { x: q.x, y: level.y, z: q.z }, t => t.label.startsWith('Try'), level.y)) return; }
          }
        }
      } } },
    { id: 'pickpocket', title: 'Picking pockets', todo: 'You are behind somebody with empty hands. Press X and lift what you can. Then look at the Bag page on your phone, and sell finds at a pawn shop.', expect: 'The pocket game opens, finds land in your bag, and you are caught if you push your luck.', go: passerby(true, 0) },
    { id: 'mugging', title: 'Mugging', todo: 'You have the bat out and somebody in front of you. Press X, then use E to let them go or X to hurry them.', expect: 'They put their hands up and hand things over, or fight, or run. Some go to the police afterwards.', go: passerby(false, 1) },
  ]),
  ...group('After hours', [
    { id: 'hours', title: 'Opening hours', todo: 'It is noon outside a bar. Look through the window and try the front door. Then sleep or wait until after 5 PM and try again. Look round other shops late at night.', expect: 'The bar is dark, empty and locked, and says when it opens. At opening time the lights come on and people are inside. Day shops lock up in the evening, and the night trades stay open into the small hours.',
      go: nightShop(12, ['bar'], 1) },
    { id: 'owned-things', title: 'Shoplifting', todo: 'The shop is open. Press E on a shelf and click goods to take them, first in front of the shopkeeper. Then take some where they cannot see you (crouch with C behind a shelf). Then go behind the counter and search the register and the drawer, and pick the lock on the safe. Walk off half way through one search.', expect: 'Shelves hold the goods that shop deals in, and each click takes one off for good. Nothing else lies about. Each search fills a bar for a couple of seconds, with rustling and scraps of paper, then what was found pops up and money flies to you. Walking off drops it. Seen: the owner is angry and police are called. Unseen: nothing happens.',
      go: nightShop(13, ['corner', 'diner', 'laundry', 'barber'], 0, true) },
    { id: 'break-in', title: 'Breaking into a closed shop', todo: 'It is late. Try the front door and pick the lock. Stay out of the red patch under the sweeping camera, or crouch behind the counter.', expect: 'A harder lock than a backroom, lights off, nobody inside, goods on the shelves, and an alarm if the camera holds you for a few seconds. Police take about 45 seconds to come.',
      go: nightShop(2, ['video', 'garage', 'print', 'streetwear'], 1) },
    { id: 'alarm', title: 'Keypad and lasers', todo: 'A guarded shop at night. Pick the lock, jump the low beam, crouch under the high one and reach the keypad at the back left within a minute. Find the order of the worn keys.', expect: 'The keypad beeps as you go in. The right code turns off camera and beams, and the camera leaves you alone while you type. A broken beam, a wrong code or running out of time rings the alarm. Police arrive about 45 seconds later, so you can still get away.',
      go: nightShop(2, ['jewelry', 'pawn', 'phones'], 3) },
  ]),
  ...group('Making and selling', [
    { id: 'growing', title: 'Growing plants', todo: 'You hold potting soil at your planter, with seeds and water in your pockets. Press E to plant. After about two minutes the soil can be watered. Then sleep in the bed, trim and harvest.', expect: 'The planting game runs, the plant shows as growing with hours left, and harvest gives at least 20 weed, more after good work. Planting soaks the soil by itself, and the watering game comes once it dries, about six hours later. Each planting uses 1 soil, 1 seed packet and 1 water.', go: workshop('planter', 'soil', 2) },
    { id: 'hand-truck', title: 'Hand truck', todo: 'You are at a garden supply with cash. Under "Tools", buy a hand truck, then buy four crates. Push it out (click or G lets go), load and unload it with E, wheel it up some stairs and along to your car or home. Park it and walk round it.', expect: 'What you buy lands on it, up to four crates, stacked where you can see them. It is slower than walking, slower still when full, and slowest on stairs, and it never gets stuck. You have no weapon out until you let go. From behind E takes the handles, from the front a crate. Empty, it folds into a trunk. Left loaded in the street for over half a day, crates start to go missing, with a warning first.',
      go: atShop(20, 0, 600, ['garden'], s => { s.state.hour = 11; }) },
    { id: 'handwork', title: 'Working a batch by hand', todo: 'Load the still with the sugar (E), then press E again to work it by hand. The oven beside it takes your weed and snacks.', expect: 'The heating game opens and reports how well you did. A good batch comes out bigger than the 8 it says. The still and the oven give off smoke while they work.', go: workshop('still', 'sugar', 8, ['oven']) },
    { id: 'deliveries', title: 'Jobs and deliveries', todo: 'Talk to the shopkeeper and "Ask for work". Read the terms, say "No thanks", ask again, then say "Yes". Follow the marker and finish it. Then order a drying rack from the phone (Order) and place it at home.', expect: 'The job is shown first with its pay, hours and what missing it costs. Saying no costs nothing, and asking again that day shows the same job. Once taken it appears with a marker and pays when done. A drone drops the order outside your place about an hour later as a box you can carry in. Left there more than half a day with nobody around, it can be stolen: you get a warning first.',
      go: atShop(20, 1, 1500, ['corner', 'diner', 'bar']) },
    { id: 'trust', title: 'Trust and favors', todo: 'Talk to the shopkeeper. Catch up, buy something, sell them weed at different prices, and use a favor for an introduction.', expect: 'Trust moves the way each row says, what they remember is listed, and the person you are introduced to is marked and warmer to you.',
      go: atShop(20, 3, 500, ['bar', 'diner', 'corner'], s => { s.state.bag.weed = 20; }) },
    { id: 'online', title: 'Online money', todo: 'Look over the machines and the computer, server rack and hard drives in the room. Box up the computer (X) and check the Online page on the phone (Tab). Put it back, sell coin and clicks, and take a render contract.', expect: 'All three need the computer, and the render node also needs the server rack and drives. Without them they stop and the Online page says what is missing. Saves that already had machines keep them working with nothing extra.',
      go: { sim: s => { const b = own(s, shop(s, 'corner', 'video', 'diner')); for (const k of ['computer', 'netrack', 'drives', 'rig', 'phonewall', 'node'] as const) { const f = furnish(s, b.lot, k); if (f && k === 'phonewall') f.load = { sims: 8 }; } s.state.online.coins = 4; s.state.online.clicks = 300; cash(s, 2000, 500); }, place: (g: Game) => { const l = g.sim.lot(g.sim.owned().find(b => g.sim.furnIn(b.lot).some(f => f.kind === 'rig'))!); stand(g, front(l, -1.5)); face(g, front(l, -5)); } } },
    { id: 'computer', title: 'Using a computer', todo: 'You are at your computer. Press E. Look through Coin, Clicks, Contracts, Machines and Anti-virus on its desktop, sell some coin, then Shut down. X boxes it up.', expect: 'A late-90s desktop opens. Machines shows 10 of 12 slots used: two rigs take 3 each and the phone wall 4. A third rig in this room would say it needs another computer. Selling moves money to the bank.',
      go: { sim: s => { const b = own(s, shop(s, 'corner', 'video', 'diner')); for (const k of ['computer', 'rig', 'rig', 'phonewall'] as const) { const f = furnish(s, b.lot, k); if (f && k === 'phonewall') f.load = { sims: 8 }; } s.state.online.coins = 4; s.state.online.clicks = 300; cash(s, 1000, 500); }, place: atComputer } },
    { id: 'hacking', title: 'Hackers and anti-virus', todo: 'Your computer has just been broken into. Press E on it, read the alert, and add anti-virus levels and watch the risk. Then give a worker the Cyber job here and look again, and check the phone\'s Online page (Tab).', expect: 'The computer opens on the alert with a sound. The risk a day is shown, higher the more its machines make. Each level halves it and costs $10 a day, and crew on Cyber lower it too. It never reaches zero.',
      go: { sim: s => { const b = own(s, shop(s, 'corner', 'video', 'diner')); for (const k of ['computer', 'rig', 'rig', 'phonewall'] as const) { const f = furnish(s, b.lot, k); if (f && k === 'phonewall') f.load = { sims: 8 }; } s.state.online.coins = 4; s.state.online.clicks = 300; cash(s, 1000, 500); const pc = s.state.furn.find(f => f.kind === 'computer'); if (pc) breakIn(s, pc, new Rng(7)); }, place: atComputer } },
    { id: 'machine-sounds', title: 'Computer and machine sounds', todo: 'Stand in your shop and walk up to the still, the DTG printer, the disc tower, the filter and the computer in turn. Turn round on the spot beside one. Go out to the pavement, let the door shut and listen again. Then sit down at the computer and click through it.', expect: 'The still bubbles, the printer whines across and back, the tower spins, the filter hums and the computer ticks. Each comes from where it stands, moves from ear to ear as you turn, and fades as you walk away. From outside they are faint and dull, and clearer while the door is open. The desktop starts with a chord, clicks like an old mouse, and chirps on Contracts.',
      go: { sim: s => { const b = own(s, shop(s, 'streetwear', 'corner', 'diner')); for (const k of ['computer', 'filter', 'still', 'press', 'burner'] as const) { const f = furnish(s, b.lot, k); if (f && (k === 'still' || k === 'press' || k === 'burner')) { f.left = FURN[k].recipe!.hours; f.load = k === 'press' ? { dtgink: 2 } : {}; } } cash(s, 1000, 500); }, place: (g: Game) => inShop(g, 'still') } },
    { id: 'ambience', title: 'The sound of the city', todo: 'Use headphones if you can. You are outside a bar at night. Listen to the street and turn round on the spot. Walk in, stand at the bar, then take the stairs or the lift to the club in the cellar. Listen in the corridor on the way, and come back out.', expect: 'Outside: the city all round, cars that pass from one side to the other, the bar and its music dull behind the glass, and a low thump from under your feet. The street drops away as the door shuts behind you. The bar is loud and close, the corridor echoes, and the club turns from a thump into full music as you reach it. Footsteps ring differently in each place. Nothing clicks, cuts out or stutters.',
      go: { sim: s => { s.state.hour = 22.5; cash(s, 200); }, place: (g: Game) => { const l = g.sim.lot(shops(g.sim, (b, k) => k === 'bar' && planOf(g.city, b.lot).levels.some(v => v.rooms.some(r => r.kind === 'club')))[0]); stand(g, front(l, 2.2)); face(g, front(l, -4)); } } },
    { id: 'vent-snap', title: 'Vent hood on the still', todo: 'You are holding a boxed vent hood next to your still. Look at the floor near the still and click to place it.', expect: 'The outline jumps onto the still and turns green. The hood sits over the head of the still. You can still load the still, and boxing the hood takes only the hood.',
      go: { sim: s => { const b = own(s, shop(s, 'corner', 'video', 'diner')); furnish(s, b.lot, 'still'); s.state.hand = { item: null, furn: 'vent', n: 1 }; cash(s, 500); }, place: (g: Game) => inShop(g, 'still') } },
    { id: 'protection', title: 'Risks and protection', todo: 'You are in your shop with a disc tower, a phone lab and a still. Open Empire on the phone to see what is unprotected. Order what is missing from Order, Protect, and place it.', expect: 'Empire lists the risk for each machine with no protection, and each line goes once the right piece stands in the room. The duplicator covers the discs on its computer. Without it some discs fail, without a SIM checker some phones brick, and a still with no vent or extinguisher can catch fire.',
      go: { sim: s => { const b = own(s, shop(s, 'corner', 'video', 'diner')); for (const k of ['computer', 'burner', 'lab', 'still'] as const) furnish(s, b.lot, k); cash(s, 3000); }, place: (g: Game) => inShop(g, 'burner') } },
    { id: 'dtg', title: 'DTG printer and ink', todo: 'You hold garment ink, with blank garments in your pockets. Load the DTG printer (E), then look at its ink level. Load more ink and run a batch with a full tank and one with a single cartridge.', expect: 'The prompt shows ink out of 4, and the four cartridges on top of the printer light up to match, over a strip that turns red when one or none is left. A batch makes 10 bootleg t-shirts and uses 1 ink. A full tank rarely misprints; the last cartridge ruins about a third.',
      go: { sim: s => { const b = own(s, shop(s, 'streetwear', 'corner', 'diner')); furnish(s, b.lot, 'press'); s.state.bag.tees = 20; s.state.hand = { item: 'dtgink', furn: null, n: 4 }; cash(s, 500); }, place: (g: Game) => inShop(g, 'press') } },
    { id: 'sewing', title: 'Sewing knockoff denim and bags', todo: 'Your shop has both sewing machines and the racks hold denim cloth, thread, faux leather and bag hardware. Load each machine (E), sleep or wait, and collect. Then order a stitching lamp (Order, Protect), place it and run another round. The streetwear shop sells the supplies and buys what you make.', expect: 'The denim machine turns 8 cloth and 1 thread into 8 knockoff denim, and the bag machine turns 4 leather and 4 hardware into 4 knockoff bags. Each takes 2 kW. Some come out with crooked seams until the lamp stands in the room, and Empire on the phone warns about it.',
      go: { sim: s => { const b = own(s, shop(s, 'streetwear', 'corner', 'diner')); for (const k of ['jeanssew', 'bagsew', 'shelf'] as const) furnish(s, b.lot, k); Object.assign(b.store, { rawdenim: 16, thread: 2, leather: 8, fittings: 8 }); cash(s, 1500); }, place: (g: Game) => inShop(g, 'jeanssew') } },
    { id: 'power', title: 'Power limits', todo: 'You are carrying a boxed car lift in a place with little power left. Read the line above your health bar and try to put it down (click). Then check the Order page on the phone.', expect: 'The line says what the lift takes and what is free, the outline is red and nothing is placed. The Order page shows the power used and free wherever you send a delivery.',
      go: { sim: s => { const b = own(s, shop(s, 'corner', 'video', 'diner')); furnish(s, b.lot, 'press'); for (const k of ['oven', 'crucible', 'still', 'printer', 'server', 'netrack', 'dryer', 'cutter', 'lab', 'drives', 'vaper'] as const) { if (powerFree(s, b.lot) < FURN.lift.draw!) break; furnish(s, b.lot, k); } s.state.hand = { item: null, furn: 'lift', n: 1 }; cash(s, 3000); }, place: (g: Game) => inShop(g, 'press') } },
    { id: 'place-charts', title: 'Charts of your places', todo: 'Press Tab and open the Empire page. Under the totals, each of your places has a card with bars named Power, Racks, Cash and Crew, and a row of small blocks named Risks. Hold the mouse over the Cash bar, then over a Risks block. Click the name at the top of a card. Then order a fire extinguisher (Order, Protect), place it by the still and look at Empire again.', expect: 'Holding the mouse over the Cash bar says how much is in safes, on racks and on the floor, and over a block names the risk and what stops it. Clicking the name marks that place on your map. With the extinguisher down, one more Risks block is filled in and the fire warning is gone.',
      go: { sim: s => { const b = own(s, shop(s, 'corner', 'video', 'diner')); for (const k of ['shelf', 'safe', 'still', 'computer', 'press'] as const) furnish(s, b.lot, k); b.store.weed = 20; toFloor(s, b.lot, 800); s.state.x.cash.rack[b.lot] = 1200; s.state.x.cash.safe[b.lot] = { cash: 2500, goods: {} }; s.state.people.filter(q => q.job === 'street').slice(-2).forEach(p => s.assign(p, 'operator', b.lot)); cash(s, 3000); }, place: (g: Game) => inShop(g, 'press') } },
    { id: 'place-output', title: 'What each place makes and sells', todo: 'Press Tab and open the Empire page. Look at the card for the shop with the still, then wait a few hours or sleep and look again.', expect: 'The card shows a pair of bars for each good: blue made, green sold, with how much is on the racks. It says which machines have stopped with three batches waiting. "An ordinary day" at the top counts the sales.',
      go: { sim: s => { const b = own(s, shop(s, 'corner', 'video', 'diner')); for (const k of ['shelf', 'planter', 'still'] as const) furnish(s, b.lot, k); b.store.weed = 64; b.store.hooch = 6; s.state.x.tally.since = s.state.day - 2; noteMade(s, b.lot, { weed: 40, hooch: 12 }); noteSold(s, b.lot, 'weed', 14, 260); noteSold(s, b.lot, 'hooch', 10, 300); s.state.day++; s.state.furn.find(f => f.lot === b.lot && f.kind === 'still')!.done = 3; cash(s, 3000); }, place: (g: Game) => inShop(g, 'still') } },
    { id: 'slim-menu', title: 'Less to read on the phone', todo: 'Press Tab and go through the pages. Press the "?" beside a heading. On Order, switch shelves and point at an item. Look through the four parts of Help.', expect: 'Pages show bars, tiles and short labels. Longer explanations appear only when you press "?" or point at a thing, and nothing you need has gone missing.',
      go: { sim: s => { const b = own(s, shop(s, 'corner', 'video', 'diner')); for (const k of ['shelf', 'safe', 'still', 'computer', 'press'] as const) furnish(s, b.lot, k); b.store.weed = 20; toFloor(s, b.lot, 800); s.state.x.cash.rack[b.lot] = 1200; s.state.x.cash.safe[b.lot] = { cash: 2500, goods: {} }; s.state.people.filter(q => q.job === 'street').slice(-2).forEach(p => s.assign(p, 'operator', b.lot)); cash(s, 3000); }, place: (g: Game) => inShop(g, 'press') } },
    { id: 'unlocks', title: 'Phone pages you earn', todo: 'You are at home with a boxed computer. Press Tab, look at the row of buttons and press the "locked" button at its end. Look through Empire and You. Close the phone, place the computer (click) and press Tab again. Then walk the streets until a message names a gang or a precinct.', expect: 'Only the pages you can use are shown, and the locked list says how to open each of the others. Placing the computer says "New on your phone (Tab): Online" and the Online button appears. Panels with nothing in them yet are not shown. Gangs and sergeants appear on the phone and the map only once you have run into them. Your own saved game shows what you have already earned.',
      go: { locked: true, sim: s => { s.state.hand = { item: null, furn: 'computer', n: 1 }; cash(s, 3000); }, place: (g: Game) => atHome(g) } },
    { id: 'burglars', title: 'Burglars at your safehouse', todo: 'There is cash on your rack and weed stored. Open Empire on the phone, then sleep for a week or two. Then add a camera, post a guard and lock things in a safe.', expect: 'Empire warns there is no camera or guard. Now and then somebody takes loose cash and stored goods. What is in the safe stays, and with a camera and a guard it rarely happens.',
      go: { sim: s => { const lot = s.city.home; furnish(s, lot, 'safe'); s.state.x.cash.rack[lot] = 900; s.home().store.weed = 30; cash(s, 3000); }, place: (g: Game) => atHome(g) } },
    { id: 'car-sale', title: 'Selling a stolen car', todo: 'The car outside has a dented nose and side, a cracked windscreen, no glass on the left and a front tire missing, and was seen being taken. Look it over, then talk to the shopkeeper, compare the list under "The car outside" with what you saw, and sell it.', expect: 'The condition is 65%. The list has one line for each thing you can see, with what it takes off the price, and one for the witnesses. The offer is what is left, give or take the usual haggling. A garage only takes it from somebody it trusts a lot (22 or more). With wanted stars, or while the car is on fire, they will not buy at all.', go: carSale() },
    { id: 'straight', title: 'Shopkeepers who keep it clean', todo: 'Talk to this shopkeeper, who likes you a lot. Look for anything to sell them, and try to make the place your front.', expect: 'They say they keep it clean: nothing to sell them and no front, however much they trust you. About one in five shopkeepers is like this. Ordinary buying and buying the business still work. Any jobs they ask for are honest ones: legal goods, a loan or guarding the shop.', go: straightShop() },
  ]),
  ...group('Your empire', [
    { id: 'fronts', title: 'Fronts and shops', todo: 'Talk to the shopkeeper. "Make this place my front", then "Buy the business". Launder some cash there and deposit some at the bank.', expect: 'Both deals go through, the shop counts as yours on the map, corners nearby start turning your way, and laundered money reaches the bank over time. The shopkeeper and Empire pages show what protection pays.',
      go: atShop(30, 2, 6000, ['laundry', 'corner', 'diner']) },
    { id: 'crew', title: 'Hiring crew', todo: 'Talk to the person in front of you and "Come work for me". Open their card from the phone (Empire) and try each role.', expect: 'They join for $100 and $60 a day. Guards stand outside their post, runners sell from racks, operators run their machines.',
      go: (() => { let who = -1; return { sim: (s: Sim) => { const p = s.state.people.find(q => q.job === 'street')!; who = p.id; p.rel = 18; p.met = true; cash(s, 1500); }, place: (g: Game) => { pavement(g, home(g.sim)); const q = front(home(g.sim), 1.6, 1.8), a = person(g, 'civ', q.x, q.z, g.sim.state.people[who]); face(g, { x: a.x, z: a.z, y: a.y + 1.4 }); a.yaw = g.player.yaw + Math.PI; g['aim'](); } }; })() },
    { id: 'crew-work', title: 'Crew at work', todo: 'Stand in your shop and watch. Then open a worker from the phone (Empire), give one "Fake top shelf" and pick single machines for another. Move somebody elsewhere and watch them leave.', expect: 'Operators walk between their own machines and the rack and work at each with their hands. The runner loads up, walks out of the door and off down the street, then walks back. Their card says what they are doing.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')); lot = b.lot; for (const k of ['still', 'bottler', 'dryer', 'shelf'] as const) furnish(s, lot, k); Object.assign(b.store, { sugar: 24, paper: 4, weed: 24 }); cash(s, 1500);
        s.state.people.filter(q => q.job === 'street').slice(-3).forEach((p, i) => s.assign(p, i < 2 ? 'operator' : 'runner', lot)); }, place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!); stand(g, front(l, -1.4)); face(g, front(l, -6)); } }; })() },
    { id: 'crew-crowd', title: 'Too many crew in one place', todo: 'Six people are posted at your home. Open Empire on the phone, then sleep for a few days and look at the Feds page. Give some the day off.', expect: 'Places show how many crew they can hide. Over that, you are warned and the federal file grows. Fewer on duty stops it.',
      go: { sim: s => { cash(s, 9000); s.state.people.filter(q => q.job === 'street').slice(-6).forEach(p => s.assign(p, 'guard', s.city.home)); Object.assign(s.state.x.feds, { file: 20, known: true }); }, place: atHome } },
    { id: 'turf', title: 'Taking corners', todo: 'Drop both guards, go in and talk to the clerk, then "You work for me now". Wait a day (sleep at home) and check the map.', expect: 'The shop becomes your front, the gang gets angrier, and your corner count goes up over the next day.', go: lookouts(0) },
    { id: 'guard-threats', title: 'Guards who see a threat', todo: 'Walk up to the guarded shop with empty hands, then press 2 to take out the bat. Try it again at another guarded shop: walk in armed, or threaten the clerk.', expect: 'Empty-handed you are left alone. A weapon close by or inside the shop, a threat that upsets the clerk, or violence in front of them brings the guards after you.', go: lookouts(0) },
    { id: 'loiter', title: 'Hanging about a guarded shop', todo: 'This gang has seen you around. Put no weapon in your hands and stand around by the door for half a minute. Then walk away down the street.', expect: 'One guard walks over after about 18 seconds and tells you to move, then shoves you if you stay. Leave and come back and they react sooner each time; keep it up and they attack.', go: lookouts(0, CHAIN.known) },
    { id: 'raid', title: 'Rival gang raid', todo: 'A gang is coming for your shop, marked on screen. Stay near it, watch the street for their car and beat them.', expect: 'They drive up along the streets, stop by the shop and get out. Beat them all, or all but one who runs back and drives off, and the raid is beaten back. Walking far away leaves the shop smashed up and they drive off.',
      go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')); lot = b.lot; furnish(s, lot, 'camera'); s.state.weapons = { bat: true, pistol: true, ammo: 48 }; s.callRaid(1, b); s.state.raid!.eta = 1.4; }, place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!); stand(g, front(l, 1.6, 8)); face(g, lotPoint(l, 0)); g.weapon = 1; } }; })() },
    { id: 'gambling', title: 'Running a gambling house', todo: 'Press E at the card table. Put money in the bank, leave the doors open, and wait for 6 PM. Try lending, taking money out and watching the tables.', expect: 'People turn up and sit down, the bank goes up and down, and the Tables page on the phone shows the house.', go: house(false) },
    { id: 'dice-table', title: 'The dice table', todo: 'You are in your own room with a dice table, just before 6 PM. Wait for it to open and watch. Then press E on the dice table and look under "Tables".', expect: 'Up to six stand round the table with a dealer behind it. It wins and loses in bigger steps than the card table, because everybody rides the same rolls.',
      go: house(false, (s, lot) => { furnish(s, lot, 'dicetable'); const p = s.state.people.filter(q => q.job === 'street' && !q.crew)[0]; p.crew = 'manager'; p.post = lot; }, 'dicetable') },
    { id: 'house-levels', title: 'A bigger gambling house and its bar', todo: 'You have rented a warehouse hall with five tables, a house bar and a manager. Press E on the bar and look at "The house". Build it up to a card club, then try a casino. Wait for 6 PM.', expect: 'A card club costs $1,500 and a casino $4,000 and needs a manager of house skill 2, which yours has. A bartender stands behind the bar, more people play for more money, and wages come out of the bank at closing.',
      go: house(false, (s, lot) => { // The bar goes in first facing the room, so the player sees the bartender across the counter.
        casinoFloor(s, lot); const p = s.state.people.filter(q => q.job === 'street' && !q.crew)[0]; p.crew = 'manager'; p.post = lot; s.state.x.gambling.days[p.id] = 10; cash(s, 6000); }, 'housebar', hall) },
    { id: 'station-house', title: 'The police station house', todo: 'You are outside Central Booking. Walk round it, then go in and through the front desk, squad room, captain\'s office and interrogation room. Take the stairs at the back down to the armory. Then get arrested somewhere and see where you come round.', expect: 'A brick station of its own with blue lamps and three police cars in a fenced lot behind, with a door out to them. Officers are on duty inside. An arrest leaves you at the front desk facing the door. A very small city with no open block keeps the old lobby station.',
      go: { sim: s => { s.state.hour = 13; }, place: g => { const l = g.city.lots.find(q => q.civic === 'police')!; outside(g, l); mark(g, l, l.name); } } },
    { id: 'branch-station', title: 'Branch police stations', todo: 'In a Medium or Large city you are outside a small station in another district. Walk round it and go in. Then set off a shop alarm nearby.', expect: 'A one-storey station with a front desk, holding cell, interrogation room, a back door and two police cars behind. An extra officer walks the district, and the alarm says police are about 34 seconds away instead of 45.',
      go: { sim: s => { s.state.hour = 13; }, place: g => { const l = g.city.lots.find(q => q.mark === 'substation') ?? g.city.lots.find(q => q.civic === 'police')!; outside(g, l); mark(g, l, l.name); } } },
    { id: 'art-gallery', title: 'Your own art gallery', todo: 'You own a gallery with a house bar and two pictures on the wall. Press E on the bar. Buy a piece at the dealers, with and without the appraiser, offer one to collectors, set the door price, then sleep a few days.', expect: 'Pictures hang on the left wall as you buy them. Guests pay at the door into your bank, a sale comes in clean a few days after you offer a piece, and without a camera or guard a painting is sometimes stolen. Now and then an invitation is to an opening at a gallery.', go: gallery() },
    { id: 'redecorate', title: 'Renovate a place', todo: 'You are in a shop of your own with materials on the racks and a worker on the payroll. Open the phone (Tab), Empire, and under "Walls and floors" pick this place and a look. Go to the ladder at the back and do a wall yourself. Then plan a look for your flat, where you have nothing yet: buy it, have it sent round, or lift some off a building site.', expect: 'The walls change one at a time and the floor last, with a ladder and drop cloth while it lasts. Nobody is let in until it is done. A planned job says what it still needs.', go: (() => { let lot = -1; return { sim: (s: Sim) => { const b = own(s, shop(s, 'diner', 'corner', 'bar')); lot = b.lot; openUp(s, b); cash(s, 6000, 20000); Object.assign(b.store, { paint: 30, lumber: 30, bricks: 30, tile: 30, marble: 12, sheet: 12 }); s.assign(hands(s, 1)[0], 'guard', b.lot); }, place: (g: Game) => counter(g, g.sim.bizAt(lot)!) }; })() },
    { id: 'debts', title: 'Collecting debts', todo: 'Press E at the card table and open a regular under "Regulars". Try asking for cash or goods, leaning on one and forgiving the other. For one you have not dealt with yet, mark their home, go there and take things of value.', expect: 'Each option says its chance and how long it takes, and what was promised arrives or they run. What you take from their home comes to you as money and off what they owe.', go: house(true) },
    { id: 'takings', title: 'Cash you have to move', todo: 'There is a crate of cash on the floor. Pick it up (E), then put it on the rack, take it off again and lock it in the safe. Take some out, carry it to the card table and see where "Takings" says it goes at closing. Open the Bag page to pocket it or bundle it up.', expect: 'Cash is a crate you carry, drop and store. Pockets take $5,000 from crates. The safe and the rack each say what they hold, and nothing goes missing on the way. Cash on the rack shows as bundles on it, and the safe shows its total in large figures.',
      go: house(false, (s, lot) => { for (const k of ['shelf', 'safe'] as const) furnish(s, lot, k); toFloor(s, lot, 3200); }) },
    { id: 'thieves', title: 'Thieves, cheats and drunks', todo: 'Sit the evening out. One regular has been caught stealing (red mark): talk to them and pick what to do. Another is drunk. Then post a guard from the house page, turn on "Pour freely" and watch another night.', expect: 'A caught thief offers different choices from somebody who owes. A drunk can be cut off, sent home or bedded on the sofa. With a camera and a guard, trouble is spotted and walked out without police. A guard posted during the night walks in through the door.',
      go: house(true, (s, lot) => { furnish(s, lot, 'camera'); furnish(s, lot, 'shelf'); s.state.hour = 19; s.state.x.gambling.dens[lot].crowd = 6; const [a, b] = s.state.x.gambling.regulars; Object.assign(a, { crook: 'thief', exposed: true, stolen: 300 }); Object.assign(b, { drunk: true }); s.bizAt(lot)!.store.hooch = 20; const g = s.state.people.filter(q => q.job === 'street').at(-1)!; g.crew = 'idle'; g.post = s.city.home; }) },
    { id: 'washing', title: 'Washing money through friends', todo: 'This shopkeeper trusts you a lot. Talk to them and hand over cash under "Wash money for you". Then sleep until morning.', expect: 'They take up to $2,000 a day and keep 30%. The rest is in your bank account the next morning.', go: atShop(30, 0, 3000, ['diner', 'corner']) },
  ]),
  ...group('You', [
    { id: 'energy', title: 'Energy', todo: 'You start tired. Try to slide and sprint. Then buy coffee and try dishes under "Eat something", and open the phone page "You".', expect: 'Tired means a slower sprint, no slide and shakier hands. Food and coffee raise energy. Each dish gives its own boost, shown above the health bar with the hours left, and only the last one counts.',
      go: atShop(20, 0, 300, ['diner', 'corner'], s => { me(s).energy = 18; }) },
    { id: 'sleep-time', title: 'Choosing how long to sleep', todo: 'You are tired, beside your bed late in the evening. Press E and try the hours, then sleep. Buy a sofa (Empire on the phone) and do the same on it.', expect: 'A small menu shows when you will get up and what energy and health you will have, before you choose. A bed gives more than a sofa for the same hours, and Till 7 AM sleeps through to morning.',
      go: { sim: s => { me(s).energy = 20; s.state.hour = 23; }, place: atBed } },
    { id: 'clothes', title: 'Clothes and style', todo: 'Buy a top and shoes here and change them on the "You" page. Then visit a barber and a laundromat: on the map they are marked BB and LN.', expect: 'The style number and rank change with each piece, a haircut adds to it, and washing restores dirty clothes.',
      go: atShop(20, 0, 3000, ['streetwear'], s => { me(s).clean = 0.5; }) },
    { id: 'jewelry', title: 'Jewelry', todo: 'Buy a chain and a watch, then take them off on the "You" page. Look at the Bag page, put one on again from there, and sell the other back over the counter.', expect: 'Each piece changes your style number. Taken off, it sits in your pockets without using up room, and it can be stored on a rack or in a safe like any goods.', go: atShop(20, 0, 9000, ['jewelry']) },
    { id: 'mugger', title: 'Being mugged yourself', todo: 'You are dressed up and alone, and somebody is coming up behind you. When they ask, press E to pay, or fight, run or draw a pistol (3).', expect: 'Paying costs what you have on and half your cash. Run or hit them and they come at you with a bat; beat them and they drop cash and a ring. Pay, then chase them down and beat them, and you get your things back. In a real game this only happens to a sharp dresser, alone on foot, away from their own corners.',
      go: { sim: s => { Object.assign(me(s).worn, { top: 'suit', shoes: 'loafers', chain: 'diamond', watch: 'iced' }); s.state.weapons.pistol = true; s.state.weapons.ammo = 6; cash(s, 600); }, place: g => { pavement(g, home(g.sim)); g.weapon = 0; sendMugger(g); } } },
  ]),
  ...group('New: Flash', [
    { id: 'flash', title: 'Looking the part', todo: 'You are dressed Flashy on the pavement by your own shop. Open the You page (Tab) and read the Flash section. Press X on your guard to have them walk with you, go round the block, then dress down.', expect: 'The corner of the screen shows your Flash, in red where you stand out. The guard keeps up and can be sent back. Dressing down puts the jewelry in your pockets, and an officer who stops you takes any contraband you are carrying.',
      go: (() => { let lot = -1; return {
        sim: (s: Sim) => { lot = own(s, shop(s, 'video', 'pawn', 'corner')).lot; const who = hands(s, 1)[0]; who.rel = s.trustFor('hire', who) + 20; s.assign(who, 'guard', lot); Object.assign(me(s).worn, { top: 'leather', shoes: 'trainers', chain: 'gold', watch: 'steel' }); cash(s, 900); s.state.bag.weed = 8; s.state.hour = 14; },
        place: (g: Game) => { const l = g.sim.lot(g.sim.bizAt(lot)!); stand(g, { ...lotPoint(l, -2.9), y: CURB }); const q = lotPoint(l, -1.1), y = outwardYaw(l); face(g, { x: q.x + Math.cos(y) * 2.4, z: q.z - Math.sin(y) * 2.4 }); },
      }; })() },
  ]),
  ...group('App and menu', [
    { id: 'title-screen', title: 'Title screen', todo: 'Start Justle World and look and listen on the title screen for a minute. Then turn Sound off under Options, and on again.', expect: 'A tilted, deep-sided logo with graffiti on brick for "Justle", shimmering gold for "World" and a chain swinging under it, pulsing gently in time with a 90s rap beat that loops without a gap. Sound off silences it.', menu: 'options' },
    { id: 'fullscreen', title: 'Full screen and quit', todo: 'Press F11 twice. Then quit with Ctrl+Q, start Justle World again and press Test tour.', expect: 'The window leaves and returns to full screen, the app closes, and your marks here are still there.' },
    { id: 'options', title: 'Options', todo: 'Change the picture and sound options and go back into a game. These are your real settings, so set them how you like after.', expect: 'The picture gets chunkier or sharper, sound turns off and on, and both are remembered after restarting.', menu: 'options' },
    { id: 'saving', title: 'Saving and continuing', todo: 'Put the crate somewhere odd and note your cash. Phone (Tab), Help, Settings, "Save and quit to the title". Press Test tour, then "Resume the tour game".', expect: 'You are where you left off, with the same cash and the crate where you put it. Your real Continue game is unchanged.',
      go: { sim: s => cash(s, 777), place: g => { atHome(g); const p = g.player; crate(g.sim, { x: p.x - Math.sin(p.yaw), y: CURB, z: p.z - Math.cos(p.yaw) }, 'snacks', 20); } } },
    { id: 'newgame', title: 'New game settings', todo: 'Choose Open city, go through the steps. Try unusual choices (Small or Large city, $5,000, $10,000 in the bank, Ruthless, Strict, Hard arrests) and Start. This builds a tour game, so your real save stays.', expect: 'The city size, cash, bank, gangs and goal in the game match what you chose.', menu: 'setup' },
  ]),
  ...group('New 24: a building that needs work', [
    { id: 'damage-walk', title: 'Walking round before you buy', todo: 'Open Empire (Tab). Under "Run-down buildings for sale" read what is wrong with one, borrow the keys, then walk the halls, a few flats, the basement and the roof.', expect: 'Holes, broken doors, boarded windows, a dead boiler, blown fuses, water in the basement or a leaking roof are where the page says. No broken door ever shuts you in or out. The price is under what a sound building would cost. Each broken thing is wrecked up close: a burst boiler, a scorched fuse box throwing sparks, lamps out or stuttering, water with ripples, drips and dust. A dead boiler is silent and blown fuses leave the building quiet.',
      go: { sim: (s: Sim) => { s.state.bank = 12000; s.state.dirty = 1500; s.state.hour = 10; }, place: (g: Game) => { atHome(g); const lot = forSale(g.sim)[0]; if (lot !== undefined) g.waypoint = { ...lotPoint(g.city.lots[lot], 0.8), label: 'A building for sale' }; } } },
    { id: 'repair-games', title: 'Repairs by hand', todo: 'This building is yours and your racks are full. Press E on the broken thing in front of you and play it through, then find the others from the Building page. Lose one on purpose too.', expect: 'Each kind of damage plays differently, with sparks, dust, shakes and stars. A clean job holds longer. Losing spoils a little material and nothing else, and E backs out without losing anything. A clean job looks clean and a botched one stays botched: crooked boards, lumpy plaster, a taped pipe, a door that hangs wrong, also after saving and loading. A mended boiler hums again.',
      go: { sim: (s: Sim) => { ownWreck(s); }, place: (g: Game) => atFault(g, ['windows', 'holes', 'door', 'boiler']) } },
    { id: 'repair-crew', title: 'Your people at work', todo: 'Two operators are on your building. Watch one walk to a job and work, then leave, sleep a day and come back. On the Building page change what comes first and give one of them a tool belt.', expect: 'They work where you can see them, one job each, water, power and heat first unless you say otherwise. Jobs get done while you are away and the page says who is on what. A tool belt makes one faster and tidier. Their work shows on the thing they fixed, neat or rough by how good they are.',
      go: { sim: (s: Sim) => { const lot = ownWreck(s); for (const p of s.state.people.filter(q => q.job === 'street' && !q.crew).slice(0, 2)) { p.met = true; s.assign(p, 'operator', lot); } }, place: (g: Game) => atFault(g, ['flood', 'boiler', 'fuses', 'leak']) } },
    { id: 'building-filth', title: 'A filthy building', todo: 'You have just bought this one and you have a mop and two cans of spray. Look down the hall, press B for the mop and hold the left button to wipe the floor, the walls and the webs. Hold the right button to see what is left. Press B again for the sprayer and fog anything that crawls, then read the Halls and Basement on the Building page. Put somebody on the building and sleep.', expect: 'The halls and basement are stained and dusty with rats or roaches. The dirt comes away where the mop passes, the dust in the air thins as you go, and it stays gone after a reload. The cloud drops whatever is in it. Left dirty, tenants complain and pay less. Your people clean when they have no repair to do, and a superintendent does a round each morning. A blown fuse box, a leak or a burst pipe in the same building sparks and drips while you clean.',
      go: { sim: (s: Sim) => { ownWreck(s); s.state.x.dirt.tool = 'mop'; s.state.bag.bugspray = 2; }, place: (g: Game) => atHall(g) } },
    { id: 'building-page', title: 'The building page', todo: 'Open Empire (Tab) and press "Building page". Read every area, press "Fix everything in order" with nobody posted, and let a few days pass.', expect: 'Every flat, the halls, the basement and the roof are listed with what is broken, what it costs, who is on it and what is next. Hired labor does the jobs one at a time for a fee. The page is not there before you own a building. A job shown as done looks done in the building, and a poor one looks poor.',
      go: { sim: (s: Sim) => { ownWreck(s); s.state.hour = 9; }, place: (g: Game) => atHome(g) } },
  ]),
];
