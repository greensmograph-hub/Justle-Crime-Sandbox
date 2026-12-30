import { isIn, livesAt } from '../sim/visits';
/** Businesses after hours, as met on foot: cameras, laser beams, the alarm keypad, and the loose things that belong to somebody. */
import { cartelOpen } from './cartel';
import { policeResponse, type ResponseMod } from '../sim/dispatch';
import type { Cache } from '../interiors/build';
import { Rng, clamp, wrapAngle } from '../core/rng';
import { streetShopMesh, Surfaces } from './surfaces';
import { dexterity, maskBonus } from '../sim/needs';
import { isPowerCut, markCrimeScene, recordCameraFootage } from '../sim/infra';
import { type Ware, hush, isQuiet, markTaken, ownedIn, ownerOf, pocketWare, securityOf, shelfStock, whose, type Owned, type Tier, type Unit, FURNISHING, RESTOCK, SEARCH_TIME, hasOwed, isLocked, isOf, markSearched, search, stashKey, stashStock, worthOf, type Stash } from '../sim/burglary';
import { collecting, seize } from '../sim/seize';
import { BIZ, ITEMS } from '../sim/data';
import { stageOf } from '../sim/breaking';
import type { Hittable } from './breaking';
import { FINDS, keep, type Find } from '../sim/street';
import { inRoom } from '../sim/schedule';
import type { Biz } from '../sim/sim';
import { KeypadView } from '../ui/keypad';
import { lotFrame, lotOf } from '../world/city';
import { placeY, planOf, type Room } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { KeypadRules } from './keypad';
import { startPick } from './pick';
import { picksLeft } from '../sim/picks';
import { GRADES, type Grade } from './lockpick';
import { paid, puff } from './juice';
import { comeIn, commuting, goHome } from './schedule';

export const ENTRY_DELAY = 60, SWEEP = 0.85, CONE = 0.4, SEE = 9, PERIOD = 7, SPOT = 2.5;
/** Beam heights above the floor: one to jump over, one to crouch under. */
export const LOW_BEAM = 0.35, HIGH_BEAM = 1.35;
/** How long the police take to reach a shop whose alarm has gone, and how far off the player has to be by then to have got away. */
export const CALL = 45;
const GRACE = 8, GONE = 40;

export interface Camera { x: number; y: number; z: number; /** The middle of its sweep. */ yaw: number }
export interface Beam { x0: number; z0: number; x1: number; z1: number; y: number; /** Where it runs, in the lot's v. */ v: number; high: boolean }
export interface System { biz: Biz; tier: Tier; floor: number; room: Room; camera: Camera | null; keypad: { x: number; y: number; z: number } | null; beams: Beam[] }

/** Where a business keeps its devices. Null when it has nothing but a lock. */
export function systemOf(g: Game, b: Biz): System | null {
  const tier = securityOf(g.city, b.lot), l = g.city.lots[lotOf(b.lot)], kind = g.sim.kind(b); if (!tier || kind === 'bank' || kind === 'home') return null;
  const room = planOf(g.city, l.id).levels.find(v => v.n === 0)?.rooms.find(r => r.kind === 'shop'); if (!room) return null;
  const f = lotFrame(l), floor = placeY(g.city, b.lot), at = (u: number, v: number) => { const [x, z] = f.at(u, v); return { x, z }; };
  const eye = at(room.u1 - 0.3, room.v1 - 0.3), aim = at(room.u0 + (room.u1 - room.u0) * 0.35, room.v0 + 1);
  const beam = (v: number, high: boolean): Beam => { const a = at(room.u0, v), c = at(room.u1, v); return { x0: a.x, z0: a.z, x1: c.x, z1: c.z, y: floor + (high ? HIGH_BEAM : LOW_BEAM), v, high }; };
  const deep = room.v1 - room.v0;
  const camOut = stageOf(g.sim, 'sec', b.lot, 0) >= 2, padOut = stageOf(g.sim, 'sec', b.lot, 1) >= 2;
  return {
    biz: b, tier, floor, room,
    camera: camOut ? null : { x: eye.x, y: floor + 2.35, z: eye.z, yaw: Math.atan2(-(aim.x - eye.x), -(aim.z - eye.z)) },
    keypad: tier >= 2 && !padOut ? { ...at(room.u0 + 0.5, room.v1 - 0.08), y: floor + 1.35 } : null,
    beams: tier >= 3 ? [beam(room.v0 + 1.5, false), beam(room.v0 + Math.max(2.5, deep - 3.6), true)] : [],
  };
}
/** Whether the devices are watching: after hours, in somebody else's business, and not switched off. */
export const armed = (g: Game, b: Biz) => b.status !== 'shut' && b.faction !== 0 && g.sim.afterHours(b) && !isQuiet(g.sim, b.lot) && !isPowerCut(g.sim, lotOf(b.lot));
export const cameraYaw = (c: Camera, t: number, lot: number) => c.yaw + Math.sin(((t + lot) / PERIOD) * Math.PI * 2) * SWEEP;

type Searchable = Cache & { stash: Stash };
export interface Rummage { q: Searchable; t: number; need: number; x: number; z: number; health: number; beat: number }
interface Live {
  t: number; /** The business the player is in. */ lot: number; /** Seconds before the keypad gives up waiting, or null. */ delay: number | null;
  seen: number; grace: number; wasOpen: boolean; beep: number; /** Police on their way. */ call: number | null; callTotal: number; callMods: ResponseMod[]; /** Where they are headed. */ at: { x: number; z: number }; ring: number; lamp: number; loose: Loose[]; shelves: Shelf[];
  /** The search under way, which takes a moment and is dropped by walking off. */ rummaging: Rummage | null; /** Locks picked, by building and number, and the game hour until which they stay open. */ picked: Map<string, number>;
  /** People sent home from a closed business, who come back when it opens. */ home: { a: Actor; floor: object }[];
}
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { t: 0, lot: -1, delay: null, seen: 0, grace: 0, wasOpen: false, beep: 0, call: null, callTotal: CALL, callMods: [], at: { x: 0, z: 0 }, ring: 0, lamp: 0, loose: [], shelves: [], rummaging: null, picked: new Map(), home: [] }); return s; };
export const clockOf = (g: Game) => live(g).t;
export const delayOf = (g: Game) => live(g).delay;
export function securityDispatch(g: Game) {
  const s = live(g);
  if (s.call === null || s.call <= 0) return null;
  const far = Math.max(0, Math.ceil(GONE - Math.hypot(g.player.x - s.at.x, g.player.z - s.at.z)));
  return { label: 'SHOP ALARM · POLICE INBOUND', sub: `Get ${far} m clear of the shop`, left: s.call, total: s.callTotal, mods: s.callMods };
}

/** The shop or stockroom the player is standing in, if it belongs to a business. */
function inside(g: Game): Biz | null {
  const p = g.player, r = g.roomAt(p.x, p.z, p.y); if (!r || (r.kind !== 'shop' && r.kind !== 'stock')) return null;
  // The back room a cartel has arranged is not watched.
  if (r.kind === 'stock' && cartelOpen(g, { id: 0, kind: 'stock', place: r.lot })) return null;
  return g.sim.bizAt(r.lot) ?? null;
}
/** Whether a camera has a clear sight of the player right now. Crouching behind the counter hides you. */
export function onCamera(g: Game, sys: System): boolean {
  const c = sys.camera, p = g.player; if (!c) return false;
  const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d > SEE || Math.abs(p.y - sys.floor) > 1.6) return false;
  if (Math.abs(wrapAngle(Math.atan2(-dx, -dz) - cameraYaw(c, live(g).t, sys.biz.lot))) > CONE) return false;
  return d < 0.8 || g.walls.clear(c.x, c.z, p.x, p.z, p.y - (g.body.crouched ? 0.65 : 0));
}
/** Which beam the player's body is breaking, if any. */
export function crossing(g: Game, sys: System): Beam | null {
  const p = g.player, f = lotFrame(g.city.lots[lotOf(sys.biz.lot)]), [ox, oz] = f.at(0, 0), v = (p.x - ox) * f.nx + (p.z - oz) * f.nz;
  const feet = p.y - sys.floor, head = feet + (g.body.crouched ? 1.15 : 1.7);
  return sys.beams.find(b => Math.abs(v - b.v) < 0.22 && feet < b.y - sys.floor && head > b.y - sys.floor) ?? null;
}

function alarm(g: Game, sys: System, why: string) {
  const s = live(g), b = sys.biz, mb = maskBonus(g.sim); s.delay = null;
  const r = policeResponse(g.sim, g.sim.district(b.lot), CALL);
  const call = Math.round(r.seconds); s.call = r.seconds; s.callTotal = r.seconds; s.callMods = r.mods; s.at = { x: g.player.x, z: g.player.z }; s.ring = 12; hush(g.sim, b.lot, g.sim.kind(b));
  if (g.mini?.game instanceof KeypadView) g.endMini('quit');
  g.sfx('horn', 1, s.at); g.hooks.toast(`${why} The alarm is ringing. Police will be here in about ${call} seconds${mb.name ? ` (${mb.name})` : ''}`, 'bad'); g.sim.crime(g.sim.district(b.lot), Math.round(10 * mb.heat)); g.sim.bump('alarms'); markCrimeScene(g.sim, b.lot);
}

function watch(g: Game, dt: number) {
  const s = live(g), b = inside(g), sys = b && armed(g, b) ? systemOf(g, b) : null;
  if (s.ring > 0 && (s.ring -= dt) > 0 && Math.floor(s.ring) !== Math.floor(s.ring + dt) && Math.floor(s.ring) % 2 === 0) g.sfx('horn', 0.8, s.at);
  if (s.call !== null && (s.call -= dt) <= 0) {
    s.call = null;
    if (Math.hypot(g.player.x - s.at.x, g.player.z - s.at.z) > GONE) g.hooks.toast('The police reached the shop after you had gone', 'good'); else g.setWanted(2);
  }
  const lot = b?.lot ?? -1;
  if (lot !== s.lot) { s.lot = lot; s.delay = null; s.seen = 0; s.grace = 0; s.wasOpen = !!b && !g.sim.afterHours(b); }
  // Somebody still in the shop at closing time gets a moment to leave.
  if (b && s.wasOpen && g.sim.afterHours(b) && b.faction !== 0) { s.wasOpen = false; s.grace = GRACE; g.hooks.toast('Closing time. The place is being locked up', 'info'); }
  if (!sys) { s.delay = null; s.seen = 0; return; }
  if (s.grace > 0) { s.grace -= dt; return; }
  if (sys.tier >= 2 && stageOf(g.sim, 'sec', sys.biz.lot, 1) >= 2) { alarm(g, sys, 'Tamper signal — smashing an advanced alarm still alerts the police.'); return; }
  if (sys.keypad) {
    if (s.delay === null) { s.delay = ENTRY_DELAY; g.hooks.toast(`The alarm keypad is beeping. ${ENTRY_DELAY} seconds`, 'bad'); }
    if ((s.beep -= dt) <= 0) { s.beep = s.delay < 8 ? 0.5 : 1; g.sfx('tick'); }
    if ((s.delay -= dt) <= 0) { alarm(g, sys, 'Too slow.'); return; }
  }
  if (crossing(g, sys)) { alarm(g, sys, 'You broke a beam.'); return; }
  // Somebody busy at the keypad gets to finish: the camera is what they are switching off.
  if (g.mini?.game instanceof KeypadView) return;
  if (onCamera(g, sys)) {
    if (!s.seen) { g.sfx('tick'); g.hooks.toast('The camera is on you', 'bad'); }
    if ((s.seen += dt) >= SPOT * maskBonus(g.sim).delay) { const mb = maskBonus(g.sim), p = ownerOf(g.sim, sys.biz.lot); if (p && !mb.hideId) g.sim.feel(p, -10, 'Their camera caught you inside'); recordCameraFootage(g.sim, sys.biz.lot); alarm(g, sys, mb.hideId ? 'The camera spotted an intruder.' : 'The camera saw you.'); }
  } else s.seen = Math.max(0, s.seen - dt);
}

function disarm(g: Game, sys: System) {
  const b = sys.biz, pad = new KeypadRules(sys.tier >= 3 ? 4 : 5);
  if (dexterity(g.sim) < 1) g.hooks.toast('Your hands are shaking', 'info');
  g.startMini(new KeypadView(pad, () => live(g).delay, n => g.sfx(n)), o => {
    if (o === 'won') { live(g).delay = null; hush(g.sim, b.lot, g.sim.kind(b)); g.hooks.toast('Disarmed. The cameras and beams are off until opening time', 'good'); }
    else if (o === 'lost') alarm(g, sys, 'Wrong code.');
  });
}

// ---------- loose things ----------
export interface Loose { x: number; y: number; z: number; place: number; item: Owned }
/** How big each thing lying about is drawn: half across, half back, and height. */
export function looseSize(kind: Find): [number, number, number] {
  const r = 0.05 + FINDS[kind].wide * 0.35;
  return [r, r * 0.7, kind === 'bills' || kind === 'card' || kind === 'photo' ? 0.025 : kind === 'ring' || kind === 'coins' ? 0.035 : 0.08];
}
const drawn = new WeakMap<object, Surfaces>();
/** Everything drawn on a floor, worked out once for as long as the floor is loaded. */
export function surfacesOf(g: Game, lot: number, n: number): Surfaces {
  const floor = g.interiors.active.get(lot)!.floors.get(n)!;
  let s = drawn.get(floor);
  if (!s) {
    drawn.set(floor, (s = new Surfaces())); s.add(floor.mesh.geometry);
    const street = n === 0 ? streetShopMesh(g.city.lots[lot], planOf(g.city, lot).levels.find(v => v.n === 0)!.y) : null;
    if (street) { s.add(street); street.dispose(); }
  }
  return s;
}
/** Where the owned things lie on the floors that are loaded: flat on a counter or table where there is one, otherwise on the floor. */
function findLoose(g: Game): Loose[] {
  const out: Loose[] = [];
  for (const a of g.interiors.active.values()) for (const n of a.floors.keys()) {
    const level = a.plan.levels.find(v => v.n === n)!, f = lotFrame(a.plan.lot);
    for (const place of new Set(level.rooms.map(r => r.place))) {
      if (place < 0) continue;
      const rooms = level.rooms.filter(r => r.place === place), main = rooms.find(r => r.kind === 'shop') ?? rooms.reduce((m, r) => ((r.u1 - r.u0) * (r.v1 - r.v0) > (m.u1 - m.u0) * (m.v1 - m.v0) ? r : m));
      const W = main.u1 - main.u0, D = main.v1 - main.v0, shop = main.kind === 'shop';
      for (const item of ownedIn(g.sim, place)) {
        const u = main.u0 + clamp(0.35 + item.u * (W - 0.7), 0.3, W - 0.3), surfaces = surfacesOf(g, a.plan.lot.id, n), [hx, hz, tall] = looseSize(item.thing.kind);
        // In a shop most things are on or behind the counter. Try places further and further from there until one is flat and clear.
        const wanted = shop && item.v < 0.6 ? D - 2.1 : 0.7 + item.v * (D - 1.4);
        const spot = (du: number, v: number) => {
          const [x, z] = f.at(clamp(u + du, main.u0 + 0.25, main.u1 - 0.25), main.v0 + clamp(v, 0.4, D - 0.4)), y = surfaces.tops(x, z, level.y - 0.05, level.y + 1.25)[0];
          if (y === undefined || g.walls.resolve({ x, z }, 0.06, y, 0.15, 0.3) || !surfaces.rests(x, y, z, hx, hz, tall)) return false;
          out.push({ x, y, z, place, item }); return true;
        };
        let found = [wanted, D - 2.1, D / 2, 1, D - 0.7].some(v => spot(0, v));
        for (let r = 0.2; !found && r < Math.max(W, D); r += 0.2) found = [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]].some(([du, dv]) => spot(du, wanted + dv));
      }
    }
  }
  return out;
}
export const looseThings = (g: Game) => live(g).loose;
/** Looks for them again at once, rather than at the next glance. */
export const lookAround = (g: Game) => { live(g).shelves = findShelves(g); return (live(g).loose = findLoose(g)); };

/** Who sees the player pocket something: somebody looking their way, or a camera. */
export function witness(g: Game, place: number) {
  const p = g.player, low = g.body.crouched ? 0.65 : 0;
  const who = g.crowd.list.find(a => {
    if (a.mode === 'down' || a.kind === 'goon' || a.kind === 'guard' || Math.abs(a.y - p.y) > 1.5) return false;
    const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz); if (d > (low ? 6 : 10)) return false;
    return (d < 0.9 || (dx * -Math.sin(a.yaw) + dz * -Math.cos(a.yaw)) / d > 0.25) && g.walls.clear(a.x, a.z, p.x, p.z, p.y - low);
  });
  if (who) return who;
  const b = g.sim.bizAt(place), sys = b && armed(g, b) ? systemOf(g, b) : null;
  return sys && onCamera(g, sys) ? 'camera' as const : null;
}
export function take(g: Game, q: Loose) {
  const { sim } = g, owner = ownerOf(sim, q.place), seen = witness(g, q.place), name = FINDS[q.item.thing.kind].name.toLowerCase();
  markTaken(sim, q.place, q.item.id); const s = live(g); s.loose = s.loose.filter(k => k !== q);
  const aside = seize(sim, q.place, worthOf(q.item.thing.kind, q.item.thing.cash), FINDS[q.item.thing.kind].name);
  g.say(aside ? { ok: true, text: aside } : keep(sim, q.item.thing, null)); if (q.item.thing.cash) g.sfx('cash', 0.5);
  if (seen && owner) sim.feel(owner, -12, `You pocketed their ${name}`);
  report(g, seen);
}
/** What follows from taking something, depending on who saw it. */
function report(g: Game, seen: ReturnType<typeof witness>) {
  const district = g.corner().district;
  if (!seen) { g.sim.crime(district, 0.5); return false; }
  g.hooks.toast(seen === 'camera' ? 'The camera saw you take it' : '"Hey! That\'s not yours!"', 'bad');
  g.sim.crime(district, 5); g.setWanted(1); return true;
}

// ---------- shelves ----------
/** `turn` sets the goods out along z rather than along x, to fit the surface they are on. */
export interface Shelf { x: number; y: number; z: number; place: number; index: number; turn: boolean; /** A rack in a back room or a store, rather than a shop's own shelf. */ rack?: Stash }
export const stockOf = (g: Game, shelf: Shelf) => (shelf.rack ? stashStock(g.sim, shelf.rack) : shelfStock(g.sim, shelf.place, shelf.index));
/** Half the floor that a shelf's goods cover, along and across, and the height of the tallest. */
export const GOODS = { along: 0.156, across: 0.106, tall: 0.14 };
/** Goods are set out no lower than this, which keeps them off chair seats and the floor. */
const COUNTER_HIGH = 0.6;
const MOST_SHELVES = 7, APART = 1.1;
const found = new WeakMap<object, Shelf[]>();
/** The tops of the shop's own fittings that can be reached from the floor: that is where its goods are set out. */
function shelvesOn(g: Game, floor: object, lot: number): Shelf[] {
  let out = found.get(floor); if (out) return out;
  found.set(floor, out = []);
  const b = g.sim.state.biz.find(k => lotOf(k.lot) === lot), l = g.city.lots[lot]; if (!b) return out;
  const level = planOf(g.city, lot).levels.find(v => v.n === 0)!, room = level.rooms.find(r => r.kind === 'shop' && r.place === b.lot); if (!room) return out;
  const f = lotFrame(l), at = (u: number, v: number) => { const [x, z] = f.at(u, v); return { x, z }; }, y = level.y, surfaces = surfacesOf(g, lot, 0);
  const open = (x: number, z: number) => !g.walls.resolve({ x, z }, 0.2, y, 0.3, 1.7);
  const spots: [u: number, v: number][] = [];
  for (let v = room.v0 + 0.5; v < room.v1 - 0.2; v += 0.1) for (let u = room.u0 + 0.2; u < room.u1 - 0.15; u += 0.1) spots.push([u, v]);
  for (const [u, v] of new Rng(b.lot + 1).shuffle(spots)) {
    if (out.length >= MOST_SHELVES) break;
    const q = at(u, v); if (!out.every(o => Math.hypot(o.x - q.x, o.z - q.z) > APART)) continue;
    // Somewhere to stand next to it.
    if (![[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].some(([du, dv]) => { const p = at(clamp(u + du, room.u0 + 0.25, room.u1 - 0.25), clamp(v + dv, room.v0 + 0.25, room.v1 - 0.25)); return open(p.x, p.z); })) continue;
    for (const top of surfaces.tops(q.x, q.z, y + COUNTER_HIGH, y + 1.75)) {
      // Not a surface that is shut up inside something solid.
      if (g.walls.resolve({ ...q }, 0.02, top, 0.3, 0.4)) continue;
      const turn = [false, true].find(t => surfaces.rests(q.x, top, q.z, t ? GOODS.across : GOODS.along, t ? GOODS.along : GOODS.across, GOODS.tall));
      if (turn !== undefined) { out.push({ ...q, y: top, place: b.lot, index: out.length, turn }); break; }
    }
  }
  return out;
}
function findShelves(g: Game): Shelf[] {
  const out: Shelf[] = [];
  for (const a of g.interiors.active.values()) { const floor = a.floors.get(0); if (floor) out.push(...shelvesOn(g, floor, a.plan.lot.id).filter(s => shelfStock(g.sim, s.place, s.index).length)); }
  return out;
}
export const shelvesNear = (g: Game) => live(g).shelves;
/** Takes one thing off a shelf. Returns what to say, and whether somebody saw. */
export function takeWare(g: Game, shelf: Shelf, unit: Unit): { ok: boolean; text: string; seen: boolean } {
  const owner = ownerOf(g.sim, shelf.place), seen = witness(g, shelf.place), r = pocketWare(g.sim, shelf.rack?.key ?? shelf.place, unit);
  if (!r.ok) return { ...r, seen: false };
  g.sfx('tick'); g.sfx('pickup', 0.6); g.hooks.found([unit.ware]); lookAround(g);
  if (seen && owner) g.sim.feel(owner, -12, shelf.rack ? 'You took goods off their racks' : 'You took goods off their shelves');
  return { ...r, seen: report(g, seen) };
}

// ---------- furniture and racks ----------
/** What can be searched on the floors that are loaded, leaving out the player's own places and whatever is empty. */
export function searchables(g: Game, nearby: (c: Cache) => boolean = () => true): (Cache & { stash: Stash })[] {
  const out: (Cache & { stash: Stash })[] = [], { sim } = g;
  for (const a of g.interiors.active.values()) {
    if (a.plan.lot.biz === 'bank') continue;
    for (const floor of a.floors.values()) for (const c of floor.caches) {
      if (!nearby(c)) continue;
      const b = c.place >= 0 ? sim.bizAt(c.place) : undefined; if (b && (b.faction === 0 || (b.status === 'shut' && !collecting(sim, c.place)))) continue;
      const stash: Stash = { key: stashKey(c.place, a.plan.lot.id), id: c.id, kind: c.kind };
      // Furniture stays to be searched until it has been: only then is it known to be bare.
      const gone = sim.state.x.burglary.taken[stash.key], done = !!gone && sim.state.day - gone.day < RESTOCK && gone.ids.some(id => isOf(id, c.id));
      if (c.kind === 'rack' ? stashStock(sim, stash).length : !done || hasOwed(sim, stash)) out.push({ ...c, stash });
    }
  }
  return out;
}
/** Nothing solid between the player and it, stopping short of the piece itself. */
function reachable(g: Game, c: Cache) {
  const p = g.player, d = Math.hypot(c.x - p.x, c.z - p.z), k = d > 0.3 ? (d - 0.3) / d : 0;
  return g.walls.clear(p.x, p.z, p.x + (c.x - p.x) * k, p.z + (c.z - p.z) * k, p.y);
}
/** The lock on a shop's safe or display case: harder where there is more security. */
const lockOn = (g: Game, q: Searchable): Grade => (q.kind === 'case' ? GRADES.plain : [GRADES.plain, GRADES.good, GRADES.heavy, GRADES.high][securityOf(g.city, q.place)]);
const lockKey = (q: Searchable) => `${q.stash.key}:${q.id}`;
export const isPicked = (g: Game, q: Searchable) => (live(g).picked.get(lockKey(q)) ?? 0) > g.sim.now();
export const rummagingOf = (g: Game) => live(g).rummaging;
/** Starts on something. A home is gone through at once; in a business it takes a few seconds, and a lock has to be picked first. */
export function startSearch(g: Game, q: Searchable) {
  const b = q.place >= 0 ? g.sim.bizAt(q.place) : undefined;
  if (!b || g.sim.kind(b) === 'home') { rummage(g, q); return; }
  if (isLocked(q.kind) && !isPicked(g, q)) {
    const grade = { ...lockOn(g, q), name: q.kind === 'safe' ? 'Safe lock' : 'Case lock' };
    startPick(g, grade, q.kind === 'safe' ? 'The safe' : 'The display case', o => {
      if (o === 'quit') return;
      if (o === 'lost') { g.hooks.toast('The pick snapped', 'bad'); report(g, witness(g, q.place)); return; }
      live(g).picked.set(lockKey(q), g.sim.now() + 12); spark(g, q); begin(g, q);
    });
    return;
  }
  begin(g, q);
}
function begin(g: Game, q: Searchable) {
  const s = live(g), p = g.player;
  s.rummaging = { q, t: 0, need: SEARCH_TIME[q.kind], x: p.x, z: p.z, health: g.sim.state.health, beat: 0 };
  g.hooks.reach(false); g.sfx('latch', 0.8, { x: q.x, y: q.y, z: q.z });
}
const spark = (g: Game, q: Searchable) => puff(g, { x: q.x, y: q.y, z: q.z }, 'spark');
/** The rustle of a search, and its end. Walking off, or being hurt or cuffed, drops it. */
function rummageStep(g: Game, dt: number) {
  const s = live(g), r = s.rummaging; if (!r) return;
  const p = g.player;
  if (Math.hypot(p.x - r.x, p.z - r.z) > 0.45 || g.sim.state.health < r.health - 1 || g.cuffing > 0 || g.fallen || g.mini) { s.rummaging = null; g.hooks.search(null); return; }
  r.t += dt;
  if ((r.beat -= dt) <= 0 && r.t < r.need) {
    r.beat = 0.32; g.sfx(r.q.kind === 'register' || r.q.kind === 'coinbox' ? 'tick' : 'drop', 0.35, { x: r.q.x, y: r.q.y, z: r.q.z });
    puff(g, { x: r.q.x, y: r.q.y, z: r.q.z }, 'paper'); g.player.lag += 0.012;
  }
  if (r.t < r.need) { g.hooks.search({ label: `Searching ${FURNISHING[r.q.kind]}`, k: r.t / r.need }); return; }
  s.rummaging = null; g.hooks.search(null); rummage(g, r.q);
}
/** Goes through a piece of furniture, in view of whoever is looking. */
export function rummage(g: Game, q: Cache & { stash: Stash }) {
  const owner = q.place >= 0 ? ownerOf(g.sim, q.place) : null, seen = witness(g, q.place), r = search(g.sim, q.stash);
  if (r.ok) markSearched(g.sim, q.stash);
  g.say(r); if (r.took.length) turnedUp(g, q, r.took, r.cash, r.worth); else g.sfx('shut', 0.5, { x: q.x, y: q.y, z: q.z });
  if (seen && owner) g.sim.feel(owner, -12, 'You went through their things');
  report(g, seen);
}

/** What a find gives back: money flies up, the till rings louder for more, and what was taken pops up on screen. */
function turnedUp(g: Game, q: Searchable, took: Ware[], cash: number, worth: number) {
  const at = { x: q.x, y: q.y + 0.1, z: q.z };
  if (cash) { g.bursts.push({ ...at, n: Math.round(Math.min(22, 4 + cash / 12)), wait: 0.05 }); if (g.bursts.length > 6) g.bursts.shift(); paid(g, cash, at); }
  else g.sfx('pickup', 0.9, at);
  if (worth >= 100) { spark(g, q); g.sfx('chime', 0.6); }
  g.player.lag -= 0.035; g.hooks.found(took);
}

// ---------- closed for the night ----------
/** Whether a place is a business that is not serving anybody: nobody stands about in it, and its lights are off. */
export const closedPlace = (g: Game, place: number) => { const b = g.sim.bizAt(place); return !!b && b.faction !== 0 && (b.status === 'shut' || g.sim.isClosed(b)); };
const wasOpen = new WeakSet<Actor>();
/** Whether somebody has any business in the room they are in at this hour. */
// The station house is never off duty.
// Whoever really lives there keeps their own hours, the same ones they are out on the street.
const offHours = (g: Game, a: Actor) => a.role === 'resident' && a.person && livesAt(g.sim, a.person) === a.place ? !isIn(g.sim, a.person) : closedPlace(g, a.place) || (!!a.here && a.here.role !== 'officer' && !inRoom(a.here.role, a.here.room, g.sim.state.hour, a.here.id));
/** Sends the people in closed businesses, offices and empty homes away, and brings them back when it is time. */
function hours(g: Game) {
  const s = live(g);
  const floorOf = (nest: string) => { const [lot, n] = nest.split(':').map(Number); return g.interiors.active.get(lot)?.floors.get(n); };
  g.crowd.list = g.crowd.list.filter(a => {
    if (a.kind !== 'resident' || !a.nest || a.place < 0 || a.mode === 'down' || commuting(g, a)) return true;
    if (!offHours(g, a)) { wasOpen.add(a); return true; }
    // Nobody vanishes in front of the player at closing time. They finish up and leave.
    if (wasOpen.has(a) && !goHome(g, a)) return true;
    const floor = floorOf(a.nest); if (floor) s.home.push({ a, floor }); return false;
  });
  s.home = s.home.filter(({ a, floor }) => {
    if (floorOf(a.nest!) !== floor) return false;
    if (offHours(g, a)) return true;
    g.crowd.list.push(a); if (a.mode === 'stand' && comeIn(g, a)) return false;
    g.crowd.list.pop(); return true;
  });
}

export const securityPlay: Play = {
  step(g, dt) {
    const s = live(g); s.t += dt; watch(g, dt); hours(g); rummageStep(g, dt);
    if ((s.lamp -= dt) <= 0) { s.lamp = 0.4; lookAround(g); }
  },
  targets(g, near, out) {
    const p = g.player, s = live(g);
    for (const q of s.loose) {
      if (Math.abs(q.y - p.y) > 1.7 || !near(q.x, q.z, 1.9)) continue;
      out.push({ x: q.x, y: q.y + 0.08, z: q.z, reach: 2.2, label: `Take ${FINDS[q.item.thing.kind].name.toLowerCase()} (${whose(g.sim, q.place)})`, act: () => take(g, q) });
    }
    for (const q of s.shelves) {
      if (Math.abs(q.y - p.y) > 2 || !near(q.x, q.z, 1.9)) continue;
      out.push({ x: q.x, y: q.y + 0.08, z: q.z, reach: 2.2, label: `Take from the shelf (${whose(g.sim, q.place)})`, act: () => g.hooks.shelf(q) });
    }
    // Not through a wall, from the room next door.
    for (const q of searchables(g, c => Math.abs(c.y - p.y - 0.8) <= 1.3 && near(c.x, c.z, 1.7) && reachable(g, c))) {
      if (q.behind && (p.x - q.behind.px) * q.behind.nx + (p.z - q.behind.pz) * q.behind.nz < 0) continue;
      if (s.rummaging?.q.id === q.id && s.rummaging.q.stash.key === q.stash.key) continue;
      const name = FURNISHING[q.kind], belongs = q.place >= 0 ? whose(g.sim, q.place) : "the building's";
      out.push({ x: q.x, y: q.y, z: q.z, reach: 2, label: q.kind === 'rack' ? `Take from ${name} (${belongs})` : isLocked(q.kind) && !isPicked(g, q) ? `Pick the lock on ${name} (${belongs}) · ${picksLeft(g.sim)}` : `Search ${name} (${belongs})`, act: () => (q.kind === 'rack' ? g.hooks.shelf({ x: q.x, y: q.y, z: q.z, place: q.place, index: -1, turn: false, rack: q.stash }) : startSearch(g, q)) });
      if (q.kind === 'rack' && q.room === 'stock' && q.place >= 0 && q.place < 1000 && !g.sim.state.hand) {
        const sb = g.sim.bizAt(q.place), sells = sb && sb.faction !== 0 ? BIZ[g.sim.kind(sb)].sells : [];
        if (sells.length) {
          out.push({ x: q.x, y: q.y + 0.4, z: q.z, reach: 2, label: `Pull stock crate (${belongs})`, act: () => {
            const item = sells[q.id % sells.length], n = Math.min(4, ITEMS[item].crate);
            markSearched(g.sim, q.stash);
            g.sim.state.hand = { item, furn: null, n, fromShop: q.place };
            g.sfx('pickup', 0.8, { x: q.x, y: q.y, z: q.z });
            g.hooks.toast(`Pulled a crate of ${ITEMS[item].name.toLowerCase()} off the rack`, 'info');
            const seen = witness(g, q.place), ow = ownerOf(g.sim, q.place);
            if (seen && ow) g.sim.feel(ow, -12, 'You pulled stock off their backroom rack');
            report(g, seen);
          } });
        }
      }
    }
    const b = inside(g), sys = b && armed(g, b) ? systemOf(g, b) : null;
    if (sys?.keypad && near(sys.keypad.x, sys.keypad.z, 2)) out.push({ ...sys.keypad, label: 'Disarm the alarm', act: () => disarm(g, sys) });
  },
  breakables(g): Hittable[] {
    const b = inside(g), sys = b ? systemOf(g, b) : null;
    if (!sys) return [];
    const out: Hittable[] = [];
    if (sys.camera) {
      const c = sys.camera;
      out.push({ site: 'sec', id: b!.lot, i: 0, x0: c.x - 0.25, y0: c.y - 0.25, z0: c.z - 0.25, x1: c.x + 0.25, y1: c.y + 0.25, z1: c.z + 0.25 });
    }
    if (sys.keypad) {
      const k = sys.keypad;
      out.push({ site: 'sec', id: b!.lot, i: 1, x0: k.x - 0.2, y0: k.y - 0.25, z0: k.z - 0.2, x1: k.x + 0.2, y1: k.y + 0.25, z1: k.z + 0.2 });
    }
    return out;
  },
  home(g) { games.delete(g); },
};
