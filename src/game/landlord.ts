import type { Sfx } from '../audio';
import { dist2, hashSeed } from '../core/rng';
import { landOf } from '../sim/landlord';
import { dexterity, tire } from '../sim/needs';
import { FAULTS, areaName, assignments, botched, broken, cantMend, faultName, faultsIn, gradeOf, hands, idOf, mend, type Fault } from '../sim/repairs';
import { Handy } from '../ui/handy';
import { CURB, frontDoors, lotFrame } from '../world/city';
import { sagOf } from '../interiors/damage';
import { spotOf, type Spot } from '../world/damage';
import { floorY, unitOf } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { Repair } from './handyRules';
import { puff, type PuffKind } from './juice';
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

const DUST: Record<Fault['kind'], { puff: PuffKind; sound: Sfx }> = {
  flood: { puff: 'water', sound: 'pour' }, leak: { puff: 'steam', sound: 'drip' }, fuses: { puff: 'spark', sound: 'crackle' }, boiler: { puff: 'steam', sound: 'crank' }, door: { puff: 'soil', sound: 'latch' },
  windows: { puff: 'soil', sound: 'snap' }, holes: { puff: 'mist', sound: 'step' }, stairs: { puff: 'soil', sound: 'crank' }, vent: { puff: 'spark', sound: 'rattle' }, storage: { puff: 'soil', sound: 'rattle' },
};

function play(g: Game, f: Fault) {
  if (g.mini) return; const id = idOf(f), why = cantMend(g.sim, id); if (why) { g.hooks.toast(why, 'bad'); return; }
  const at = faultAt(g, f)!, game = new Repair(f.kind, hashSeed(`${g.city.seed}:${id}:${g.sim.state.day}:${g.sim.state.stats.botched ?? 0}`), dexterity(g.sim));
  g.startMini(new Handy(game, `${areaName(g.sim, f.area)}: ${faultName(f).toLowerCase()}`, (n, v) => g.sfx(n, v)), o => {
    if (o === 'quit' || f.fixed) return;
    tire(g.sim, EFFORT);
    if (o === 'lost') { g.say(botched(g.sim, id)); return; }
    if (!g.say(mend(g.sim, id, game.score))) return;
    const d = DUST[f.kind]; for (const [dx, dz] of [[-0.5, 0], [0, 0.3], [0.5, -0.3]]) puff(g, { x: at.x + dx, y: at.y + 1.1, z: at.z + dz }, d.puff);
    g.sfx('done', 1, at); if (game.stars === 3) g.sfx('cheer', 0.6, at);
  });
}

// ---------- the people on it ----------
interface Hand { actor: Actor; key: string; level: number; leaving: boolean; wait: number; spent: number }
const gangs = new WeakMap<Game, Map<number, Hand>>();
const teamOf = (g: Game) => { let t = gangs.get(g); if (!t) gangs.set(g, (t = new Map())); return t; };
/** Where a job is, and how high up. */
function jobSpot(g: Game, key: string) {
  if (key.startsWith('walls:')) { const place = Number(key.slice(6)), q = ladderAt(g, place); return { ...q, yaw: 0, level: unitOf(g.city, place)!.level }; }
  const f = broken(g.sim).find(q => idOf(q) === key); return f ? faultAt(g, f) : null;
}
const up = (g: Game, lot: number, level: number) => !!g.interiors.active.get(lot)?.floors.has(level);
function drop(g: Game, team: Map<number, Hand>, id: number) { const h = team.get(id)!; g.crowd.list = g.crowd.list.filter(a => a !== h.actor); team.delete(id); }

function work(g: Game, dt: number) {
  const { sim } = g, L = landOf(sim), team = teamOf(g);
  if (!L || L.building < 0) { for (const id of [...team.keys()]) drop(g, team, id); return; }
  const lot = L.building, on = assignments(sim);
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
    }
    Object.assign(a, { kind: 'resident', nest: `${lot}:${spot.level}`, lot, place: lot, role: 'crew', mode: 'stand', visit: null, via: null });
    team.set(id, { actor: a, key, level: spot.level, leaving: false, wait: 0, spent: 0 });
  }
  for (const [id, h] of team) {
    const a = h.actor, key = on[id];
    if (!g.crowd.list.includes(a)) { team.delete(id); continue; }
    a.working = false;
    // Hurt or frightened, they are on their own.
    if (a.mode !== 'stand') { team.delete(id); continue; }
    if (a.greet > 0) { a.errand = false; continue; }
    const spot = key ? jobSpot(g, key) : null;
    // Done for the day, or wanted on another floor: off to the stairs, and gone once nobody is looking.
    if (!spot || spot.level !== h.level) {
      const door = wayInto(g, lot, h.level, false); h.leaving = true; h.wait += dt;
      if (!g.crowd.travel(a, door, 1.8, dt)) { if (h.wait > 25 && unseen(g, a)) drop(g, team, id); }
      else if (unseen(g, a) || h.wait > 4) drop(g, team, id);
      continue;
    }
    h.leaving = false; h.wait = 0; h.key = key;
    if (!g.crowd.travel(a, spot, 1.7, dt)) {
      // Stuck behind a piece of furniture: after a while they are simply there.
      if ((h.spent += dt) > 20) { Object.assign(a, { x: spot.x, y: spot.y, z: spot.z, stairs: null, via: null }); h.spent = 0; }
      a.rest = a.yaw; continue;
    }
    h.spent = 0; a.working = true; a.rest = a.yaw = spot.yaw;
    // Now and then the job makes a noise and throws something up.
    if (Math.floor((sim.now() * 60 + id * 7) / 3) !== Math.floor(((sim.now() - dt / 60) * 60 + id * 7) / 3) && dist2(a.x, a.z, g.player.x, g.player.z) < 144) {
      const d = key.startsWith('walls:') ? { puff: 'mist' as PuffKind, sound: 'step' as Sfx } : DUST[key.split(':')[1] as Fault['kind']];
      puff(g, { x: a.x - Math.sin(a.yaw) * 0.5, y: a.y + 1.1, z: a.z - Math.cos(a.yaw) * 0.5 }, d.puff); g.sfx(d.sound, 0.5, { x: a.x, y: a.y + 1, z: a.z });
    }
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
    return broken(g.sim).flatMap(f => { const at = faultAt(g, f); return at && dist2(at.x, at.z, g.player.x, g.player.z) < 225 && Math.abs(at.y - g.player.y) < 1.5 ? [{ x: at.x, y: at.y + 1.9, z: at.z, kind: 'mark' as const }] : []; });
  },
  home(g) { gangs.delete(g); },
};
/** Whether this worker is being drawn at a job in the building. */
export const onTheJob = (g: Game, id: number) => !!gangs.get(g)?.has(id);
/** Everybody who has a job in the building is walked here, and not at a post. */
export const busyHere = (g: Game, id: number) => !!landOf(g.sim)?.on?.[id] || onTheJob(g, id) || (landOf(g.sim)?.building ?? -1) >= 0 && hands(g.sim).some(p => p.id === id && p.post === landOf(g.sim).building);
