import { dist2, hashSeed } from '../core/rng';
import { landOf } from '../sim/landlord';
import { dexterity, tire } from '../sim/needs';
import { repairGearMods } from '../sim/owners';
import { DIRT, dirtAt, dirtSpots, sharedPlaces } from '../sim/dirt';
import { FAULTS, areaName, assignments, botched, broken, cantMend, faultBy, faultName, faultsIn, gradeOf, hands, idOf, mend, type Fault } from '../sim/repairs';
import { jobAt, stepOf } from '../sim/reno';
import { working } from '../sim/schedule';
import { Handy } from '../ui/handy';
import { CURB, frontDoors, lotFrame } from '../world/city';
import { sagOf } from '../interiors/damage';
import { spotOf, type Spot } from '../world/damage';
import { floorY, mainRoom, planOf, unitOf } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { Repair } from './handyRules';
import { puff, type PuffKind } from './juice';
import { OFF, REST, SPELL, SWEEP_OFF, busy, ply, toWorld, type Busy } from './trades';
import { release } from './posts';
import { ladderAt } from './reno';
import { unseen, wayInto } from './schedule';

/**
 * The apartment building in the street: the till when rent comes in, the broken things the player can put right by hand, and
 * the people they have on it, who walk from job to job and can be watched at work. The rules are in src/sim/landlord.ts and
 * src/sim/repairs.ts.
 */
const EFFORT = 6, REACH = 2.3, HIRED = -1;
const heard = new WeakMap<Game, number>();

/** Where somebody stands to work on a thing, and which way they face. */
export function standBy(g: Game, lot: number, s: Spot, off = 0.75) {
  const f = lotFrame(g.city.lots[lot]), [x, z] = f.at(s.u + s.du * off, s.v + s.dv * off);
  return { x, y: floorY(g.city, lot, s.level), z, yaw: Math.atan2(f.rx * s.du + f.nx * s.dv, f.rz * s.du + f.nz * s.dv), level: s.level };
}
export function faultAt(g: Game, f: Fault) {
  const lot = landOf(g.sim).building, s = spotOf(g.city, lot, f.area, f.kind);
  return s && standBy(g, lot, s, f.kind === 'flood' ? 0.6 : f.kind === 'door' ? 0.5 : 0.75);
}

/** The broken thing itself, which is what the player looks at to work on it. */
export function thingAt(g: Game, f: Fault) {
  const lot = landOf(g.sim).building, s = spotOf(g.city, lot, f.area, f.kind);
  return s && standBy(g, lot, s, 0);
}

const DUST: Record<Fault['kind'], PuffKind> = {
  flood: 'splash', leak: 'splash', fuses: 'zap', boiler: 'steam', door: 'chips', windows: 'shards', holes: 'grit', stairs: 'chips', vent: 'weld', storage: 'weld',
};

function play(g: Game, f: Fault) {
  if (g.mini) return; const id = idOf(f), why = cantMend(g.sim, id); if (why) { g.hooks.toast(why, 'bad'); return; }
  const { steadyBonus, mods } = repairGearMods(g.sim, f.kind, 2);
  const at = faultAt(g, f)!, game = new Repair(f.kind, hashSeed(`${g.city.seed}:${id}:${g.sim.state.day}:${g.sim.state.stats.botched ?? 0}`), dexterity(g.sim) + steadyBonus, mods);
  g.startMini(new Handy(game, `${areaName(g.sim, f.area)}: ${faultName(f).toLowerCase()}`, (n, v) => g.sfx(n, v)), o => {
    if (o === 'quit' || f.fixed) return;
    tire(g.sim, EFFORT);
    if (o === 'lost') { g.say(botched(g.sim, id)); return; }
    if (!g.say(mend(g.sim, id, game.score))) return;
    const d = DUST[f.kind]; for (const [dx, dz] of [[-0.5, 0], [0, 0.3], [0.5, -0.3]]) puff(g, { x: at.x + dx, y: at.y + 1.1, z: at.z + dz }, d, at.y);
    g.sfx('done', 1, at); if (game.stars === 3) g.sfx('cheer', 0.6, at);
  });
}

// ---------- the people on it ----------
interface Hand { actor: Actor; key: string; level: number; leaving: boolean; wait: number; spent: number; work: Busy; cheer: number }
const gangs = new WeakMap<Game, Map<number, Hand>>();
const teamOf = (g: Game) => { let t = gangs.get(g); if (!t) gangs.set(g, (t = new Map())); return t; };
/** Up to whatever stands in front of a spot: a boiler or a shelf holds somebody off the wall, and then that is what they work on. */
function against(g: Game, lot: number, s: Spot) {
  let q = standBy(g, lot, s, OFF);
  for (let off = OFF + 0.1; off < 1.7 && g.walls.resolve({ x: q.x, z: q.z }, 0.27, q.y); off += 0.1) q = standBy(g, lot, s, off);
  return q;
}
/** Where a job is, how high up, and what trade it takes. */
function jobSpot(g: Game, key: string) {
  const lot = landOf(g.sim).building;
  if (key.startsWith('clean:')) {
    const [, place, n] = key.split(':').map(Number), spots = dirtSpots(g.sim, place).filter(d => d.kind === 'floor'), d = spots[n % Math.max(1, spots.length)]; if (!d) return null;
    const level = planOf(g.city, lot).levels.find(v => Math.abs(floorY(g.city, lot, v.n) - d.y) < 0.6); if (!level) return null;
    // Stood back from the patch, toward the middle of its room.
    const room = level.rooms[d.roomIndex], f = lotFrame(g.city.lots[lot]), [cx, cz] = f.at((room.u0 + room.u1) / 2, (room.v0 + room.v1) / 2), far = Math.hypot(cx - d.x, cz - d.z);
    const [ux, uz] = far > 0.2 ? [(cx - d.x) / far, (cz - d.z) / far] : [f.nx, f.nz], q = { x: d.x + ux * SWEEP_OFF, z: d.z + uz * SWEEP_OFF }; g.walls.resolve(q, 0.3, d.y);
    return { x: q.x, y: d.y, z: q.z, yaw: Math.atan2(q.x - d.x, q.z - d.z), level: level.n, trade: 'clean' as const, done: 1 - dirtAt(g.sim, place) / 100 };
  }
  if (key.startsWith('walls:')) {
    const place = Number(key.slice(6)), q = ladderAt(g, place), j = jobAt(g.sim, place);
    // At the wall beside the ladder, not inside it.
    const room = mainRoom(g.city, place), f = lotFrame(g.city.lots[lot]), level = unitOf(g.city, place)!.level;
    const u = (q.x - f.at(0, 0)[0]) * f.rx + (q.z - f.at(0, 0)[1]) * f.rz, v = (q.x - f.at(0, 0)[0]) * f.nx + (q.z - f.at(0, 0)[1]) * f.nz, back = v > (room.v0 + room.v1) / 2;
    const wall: Spot = { level, room, u: u + Math.sign((room.u0 + room.u1) / 2 - u) * 0.8, v: back ? room.v1 - 0.03 : room.v0 + 0.03, du: 0, dv: back ? -1 : 1 };
    return { ...against(g, lot, wall), level, trade: j && stepOf(j) >= 4 ? 'floor' as const : 'walls' as const, done: j ? stepOf(j) / 5 : 0 };
  }
  const f = broken(g.sim).find(q => idOf(q) === key), s = f && spotOf(g.city, lot, f.area, f.kind);
  if (!f || !s) return null;
  return { ...against(g, lot, s), trade: f.kind, done: f.done };
}
const up = (g: Game, lot: number, level: number) => !!g.interiors.active.get(lot)?.floors.has(level);
function drop(g: Game, team: Map<number, Hand>, id: number) { const h = team.get(id)!; g.crowd.list = g.crowd.list.filter(a => a !== h.actor); team.delete(id); }
/** Seconds of being pleased with a finished job. */
const CHEER = 2.6;

/** Everybody with a job in the building: the repairs as they are handed out, and whoever has none on the dirtiest shared floor. */
function rounds(g: Game): Record<number, string> {
  const on: Record<number, string> = { ...assignments(g.sim) }, dirty = sharedPlaces(g.sim).filter(q => dirtAt(g.sim, q) > DIRT.dustFrom).sort((a, b) => dirtAt(g.sim, b) - dirtAt(g.sim, a))[0];
  if (dirty === undefined) return on;
  // A new patch every round of the two tools.
  const n = Math.floor(g.sim.now() * 60 / ((SPELL + REST) * 2));
  for (const p of hands(g.sim)) if (!on[p.id] && working(g.sim, p)) on[p.id] = `clean:${dirty}:${n + p.id}`;
  return on;
}

function work(g: Game, dt: number) {
  const { sim } = g, L = landOf(sim), team = teamOf(g);
  if (!L || L.building < 0) { for (const id of [...team.keys()]) drop(g, team, id); return; }
  const lot = L.building, on = rounds(g);
  for (const [who, key] of Object.entries(on)) {
    const id = +who, spot = jobSpot(g, key); if (!spot || !up(g, lot, spot.level)) continue;
    const p = id === HIRED ? null : sim.state.people[id];
    // The superintendent leaves whatever they were at while there is work to do.
    if (p) release(g, p);
    if (team.has(id)) continue;
    // Somebody already in sight walks over. Anybody else comes up the stairs or in off the street.
    let a = p ? g.crowd.list.find(q => q.person === p) : undefined;
    if (a && (a.mode !== 'stand' || Math.abs(a.y - spot.y) > 1.5)) { if (!unseen(g, a)) continue; g.crowd.list = g.crowd.list.filter(q => q !== a); a = undefined; }
    if (!a) {
      const door = wayInto(g, lot, spot.level, false), from = dist2(g.player.x, g.player.z, door.x, door.z) > 9 ? door : spot;
      a = g.crowd.make('resident', from.x, from.z, p, lot); a.y = from.y; a.floor = spot.level ? from.y : null;
      // Hired labor comes dressed for it.
      if (!p) a.at = { ...a.at, dress: ['maintenance', 'mechanic'] };
    }
    Object.assign(a, { kind: 'resident', nest: `${lot}:${spot.level}`, lot, place: lot, role: 'crew', mode: 'stand', visit: null, via: null });
    team.set(id, { actor: a, key, level: spot.level, leaving: false, wait: 0, spent: 0, work: busy(), cheer: 0 });
  }
  for (const [id, h] of team) {
    const a = h.actor, key = on[id];
    if (!g.crowd.list.includes(a)) { team.delete(id); continue; }
    a.working = false; a.trade = undefined; a.pose = undefined;
    // Hurt or frightened, they are on their own.
    if (a.mode !== 'stand') { team.delete(id); continue; }
    if (a.greet > 0) { a.errand = false; continue; }
    // A repair they were on has just been finished: a moment to be pleased with it.
    if (h.key !== key && !h.cheer && !h.leaving && faultBy(sim, h.key)?.fixed && h.work.t > 0) {
      h.cheer = CHEER; const at = toWorld(a, h.work.job.tip);
      g.sfx('done', 0.8, at); for (const dy of [0, 0.35, 0.7]) puff(g, { x: at.x, y: at.y + dy, z: at.z }, 'shine', a.y);
    }
    if (h.cheer > 0) { h.cheer = Math.max(0, h.cheer - dt); a.pose = { upper: 'wave', upperWeight: 1 }; if (h.cheer) continue; h.key = key ?? ''; h.work = busy(); }
    const spot = key ? jobSpot(g, key) : null;
    // Done for the day, or wanted on another floor: off to the stairs, and gone once nobody is looking.
    if (!spot || spot.level !== h.level) {
      const door = wayInto(g, lot, h.level, false); h.leaving = true; h.wait += dt;
      if (!g.crowd.travel(a, door, 1.8, dt)) { if (h.wait > 25 && unseen(g, a)) drop(g, team, id); }
      else if (unseen(g, a) || h.wait > 4) drop(g, team, id);
      continue;
    }
    if (h.key !== key) { h.work = busy(); h.spent = 0; }
    h.leaving = false; h.wait = 0; h.key = key;
    if (dist2(a.x, a.z, spot.x, spot.z) > 0.04 && !g.crowd.travel(a, spot, 1.7, dt)) {
      // Stuck behind a piece of furniture: after a while they are simply there.
      if ((h.spent += dt) > (dist2(a.x, a.z, spot.x, spot.z) < 2.6 ? 3 : 20)) { Object.assign(a, { x: spot.x, y: spot.y, z: spot.z, stairs: null, via: null }); h.spent = 0; }
      a.rest = a.yaw; continue;
    }
    h.spent = 0; a.working = true; a.rest = a.yaw = spot.yaw; a.trade = h.work.job;
    ply(g, a, h.work, spot.trade, spot.done, dt);
  }
}

/** A broken front door stands open: nobody is shut in or out by it. */
function frontDoor(g: Game) {
  const L = landOf(g.sim); if (!L || L.building < 0 || !L.faults) return;
  for (const q of frontDoors(g.city.lots[L.building])) {
    const d = q.place < 0 ? g.doors.all.get(q.key) : undefined; if (!d) continue;
    const wrecked = faultsIn(g.sim, 'common').some(f => f.kind === 'door');
    if (wrecked) { d.closer = false; if (!d.open) g.doors.set(d, true, { x: d.x, z: d.z - 1 }); }
    else if (L.faults.some(f => f.area === 'common' && f.kind === 'door') && d.open && !d.closer) d.closer = true;
    const hung = L.faults.find(f => f.area === 'common' && f.kind === 'door')?.fixed;
    g.doors.hang(q.key, hung ? sagOf(gradeOf(hung.quality)) : 0);
  }
}

export const landlordPlay: Play = {
  step(g, dt) {
    const n = g.sim.state.stats.rentIn ?? 0, was = heard.get(g);
    if (n !== was) { heard.set(g, n); if (was !== undefined && n > was) g.sfx('cash', 0.6); }
    work(g, dt); frontDoor(g);
  },
  targets(g, near, out) {
    for (const f of broken(g.sim)) {
      const at = thingAt(g, f); if (!at || !near(at.x, at.z, REACH + 0.5) || Math.abs(g.player.y - (at.level ? at.y : Math.max(CURB, at.y))) > 1.6) continue;
      const short = cantMend(g.sim, idOf(f));
      out.push({ x: at.x, y: at.y + (f.kind === 'windows' ? 1.5 : 1), z: at.z, reach: REACH, label: `Repair: ${faultName(f).toLowerCase()} (${Object.entries(FAULTS[f.kind].needs).map(([k, n]) => `${n} ${k}`).join(', ')})${short ? ' · short of materials' : ''}`, act: () => play(g, f) });
    }
  },
  markers(g) {
    const L = landOf(g.sim); if (!L || L.building < 0) return [];
    // Only from close by, and only on this floor.
    // No mark over a job somebody is at work on: their own bar is there.
    const taken = new Set([...(gangs.get(g)?.values() ?? [])].filter(h => h.actor.working).map(h => h.key));
    return broken(g.sim).filter(f => !taken.has(idOf(f))).flatMap(f => { const at = faultAt(g, f); return at && dist2(at.x, at.z, g.player.x, g.player.z) < 225 && Math.abs(at.y - g.player.y) < 1.5 ? [{ x: at.x, y: at.y + 1.9, z: at.z, kind: 'mark' as const }] : []; });
  },
  home(g) { gangs.delete(g); },
};
/** Whether this worker is being drawn at a job in the building. */
export const onTheJob = (g: Game, id: number) => !!gangs.get(g)?.has(id);
/** Everybody who has a job in the building is walked here, and not at a post. */
export const busyHere = (g: Game, id: number) => !!landOf(g.sim)?.on?.[id] || onTheJob(g, id) || (landOf(g.sim)?.building ?? -1) >= 0 && hands(g.sim).some(p => p.id === id && p.post === landOf(g.sim).building);
