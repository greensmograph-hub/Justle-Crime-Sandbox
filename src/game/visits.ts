import { dist2 } from '../core/rng';
import type { Door } from '../render/doors';
import { fieldOffice } from '../sim/feds';
import { chained, inPlace } from '../sim/lease';
import { lairAt } from '../sim/rivals';
import { clock, outHours } from '../sim/schedule';
import type { Person, Result } from '../sim/sim';
import { VISITS, awaited, homeLotOf, isHome, isIn, livesAt, residentsOf } from '../sim/visits';
import { lotOf, vacant } from '../world/city';
import { planOf, unitOf } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { doorway } from './markers';
import { settle, spotsIn } from './missions';

/**
 * Knocking. Whoever is in comes to the door and talks, and may ask the player in, which is no break-in and no trespass.
 * Who lives where and when they are in is in src/sim/visits.ts.
 */
export interface Visit { place: number; door: number; actor: Actor; invited: boolean; /** Whether an invited player has been in. */ been: boolean; /** Seconds inside without being asked, and on the step since the talk. */ inside: number; idle: number }
const visiting = new WeakMap<Game, Visit>();
const knockLog = new WeakMap<Game, { at: number; lot: number; place: number }[]>();
export const visitAt = (g: Game) => visiting.get(g) ?? null;
/** Seconds somebody gives an uninvited player to get out, and keeps the door open for. */
const LEAVE = 6, OPEN = 4;

/** Applies minor noise-complaint heat when knocking during quiet hours (9 PM–8 AM) or going door-to-door in a hallway. */
function knockNoise(g: Game, lot: number, place: number, exempt: boolean) {
  if (exempt) return;
  const now = g.sim.now(), h = g.sim.state.hour, quiet = h >= 21 || h < 8;
  const log = (knockLog.get(g) ?? []).filter(k => now - k.at < 2);
  log.push({ at: now, lot, place });
  knockLog.set(g, log);
  const distinctDoors = new Set(log.filter(k => k.lot === lot).map(k => k.place)).size;
  const spam = distinctDoors >= 3;
  if (!quiet && !spam) return;
  const heat = quiet && spam ? 5 : spam ? 3 : 2;
  g.sim.crime(g.sim.district(lot), heat);
  g.hooks.toast(
    spam
      ? `Neighbors in the hall are calling in noise complaints over all the knocking (+${heat} heat)`
      : `Late-night knocking draws a noise complaint from down the hall (+${heat} heat)`,
    'bad',
  );
}

const knockable = (g: Game, d: Door) => {
  const k = d.lock; if (k?.kind !== 'unit' || !isHome(g.sim, k.place) || chained(g.sim, k.place) || k.place === fieldOffice(g.sim) || lairAt(g.sim, k.place)) return false;
  return !vacant(g.city.lots[lotOf(k.place)], k.place);
};
export function knockLabel(g: Game, d: Door): string | null {
  if (!knockable(g, d)) return null;
  const { place } = d.lock!, who = residentsOf(g.sim, place), p = who.find(q => awaited(g.sim, q)) ?? who.find(q => q.met);
  return p ? `Knock. ${g.sim.name(p)} lives here` : `Knock on ${unitOf(g.city, place)!.name}`;
}

/** Why the door stays shut to the player, if it does. */
function turnedAway(g: Game, p: Person): string | null {
  if (p.crew) return null;
  if (g.wanted) return '"Not with the police looking for you. Go away."';
  if (p.rel < VISITS.cold) return '"I know who you are. Go away."';
  const [from, to] = VISITS.late, h = g.sim.state.hour;
  return (h >= from || h < to) && p.rel < VISITS.night && !awaited(g.sim, p) ? '"Do you know what time it is? Come back in the day."' : null;
}
/** Somebody to answer: whoever is expecting the player, then whoever is in the room, then anybody else who lives there and is in. */
function answerer(g: Game, place: number): Actor | Person | null {
  const home = residentsOf(g.sim, place).filter(p => isIn(g.sim, p)), there = g.crowd.list.filter(a => a.place === place && a.role === 'resident' && a.mode !== 'down' && a.person);
  const wanted = home.find(p => awaited(g.sim, p));
  if (wanted) return there.find(a => a.person === wanted) ?? wanted;
  return there[0] ?? home[0] ?? null;
}
/** Where somebody stands to talk through the doorway. */
function inside(g: Game, d: Door, place: number): { x: number; z: number } | null {
  const l = g.city.lots[d.lot], level = planOf(g.city, d.lot).levels.find(v => Math.abs(v.y - d.y) < 0.4); if (!level) return null;
  const spots = level.rooms.filter(r => r.place === place).flatMap(r => spotsIn(g, l, r, level.y, 40));
  return spots.sort((a, b) => dist2(a.x, a.z, d.x, d.z) - dist2(b.x, b.z, d.x, d.z))[0] ?? null;
}
function nobody(g: Game, place: number) {
  const p = residentsOf(g.sim, place)[0];
  if (!p) return 'Nobody answers. Try again in the evening';
  return `Nobody answers. ${p.met ? p.first : 'Whoever lives here'} ${isIn(g.sim, p) ? 'may be asleep. Try again shortly' : `is usually back after ${clock(outHours(p)[1])}`}`;
}

export function knock(g: Game, d: Door) {
  const { place } = d.lock!; g.sfx('drop', 0.7, d);
  const found = answerer(g, place);
  const actor = found && 'person' in found ? found : null, p = actor ? actor.person! : (found as Person | null);
  const exempt = !!p && (!!p.crew || awaited(g.sim, p));
  knockNoise(g, d.lot, place, exempt);
  if (!found || !p) { g.hooks.toast(nobody(g, place)); return; }
  const no = turnedAway(g, p);
  if (no) { g.hooks.toast(no, 'bad'); return; }
  const at = inside(g, d, place); if (!at) { g.hooks.toast(nobody(g, place)); return; }
  end(g);
  const yaw = Math.atan2(-(d.x - at.x), -(d.z - at.z)), n = planOf(g.city, d.lot).levels.find(v => Math.abs(v.y - d.y) < 0.4)!;
  const a = actor ?? settle(g, p, d.lot, n.n, place, 'resident', at, n.y, yaw);
  Object.assign(a, at, { yaw, rest: yaw, seat: 0, visit: null, via: null, mode: 'stand', greet: 2.5 });
  // Keep the apartment door closed until the resident actually invites the player inside.
  visiting.set(g, { place, door: d.key, actor: a, invited: false, been: false, inside: 0, idle: 0 });
  const w = g.sim.state.x.visits.waiting[p.id]; if (w) w.seen = true;
  g.hooks.talk(a);
}

export function askIn(g: Game, p: Person): Result {
  const v = visitAt(g); if (!v || v.actor.person !== p) return { ok: false, text: 'Knock first.' };
  const [from, to] = VISITS.late, h = g.sim.state.hour, need = (h >= from || h < to) ? VISITS.night : VISITS.invite;
  if (p.rel < need && !awaited(g.sim, p) && !p.crew) return { ok: false, text: '"I don\'t let strangers in. We can talk here."' };
  v.invited = true; v.inside = 0; g.unlocked.add(v.place);
  const d = g.doors.all.get(v.door);
  if (d && !d.open) { g.doors.set(d, true, g.player); d.closer = false; g.sfx('latch', 1, d); }
  return { ok: true, text: '"Come on in."' };
}
/** The visit is over: the door is shut again and locks as it did. */
function end(g: Game) {
  const v = visiting.get(g); if (!v) return; visiting.delete(g);
  if (v.invited) g.unlocked.delete(v.place);
  const d = g.doors.all.get(v.door); if (d && d.open) { g.doors.set(d, false); g.sfx('shut', 1, d); }
}

function step(g: Game, dt: number) {
  const v = visiting.get(g); if (!v) return;
  const d = g.doors.all.get(v.door); if (!d || !g.crowd.list.includes(v.actor) || v.actor.mode === 'down') { end(g); return; }
  const p = g.player, here = inPlace(g.sim, v.place, p), far = dist2(p.x, p.z, d.x, d.z);
  if (v.invited && g.wanted) { v.invited = false; g.unlocked.delete(v.place); }
  if (v.invited) {
    v.been ||= here;
    if (!here && far > (v.been ? 16 : 36)) end(g);
    return;
  }
  if (here) {
    if (!v.inside && !g.wanted) g.hooks.toast('"Hey! I didn\'t ask you in. Out."', 'bad');
    if ((v.inside += dt) < LEAVE) return;
    const who = v.actor.person!; g.sim.feel(who, -10, 'You walked into their home'); g.hooks.toast(`${who.first} is calling the police`, 'bad'); end(g); g.setWanted(1);
    return;
  }
  v.inside = 0;
  if ((v.idle += dt) > OPEN || far > 9) { if (far > 1.4) end(g); }
}

export const visitsPlay: Play = {
  step,
  markers(g) {
    const out: ReturnType<NonNullable<Play['markers']>> = [], { sim } = g, waiting = sim.state.x.visits.waiting;
    for (const id in waiting) {
      const p = sim.state.people[id]; if (waiting[id].seen || !awaited(sim, p)) continue;
      const door = [...g.doors.all.values()].find(d => d.lock?.kind === 'unit' && d.lock.place === livesAt(sim, p)), lot = homeLotOf(sim, p), here = door && g.roomAt(g.player.x, g.player.z, g.player.y)?.building === lot;
      out.push({ ...(here ? { x: door.x, y: door.y + 2.2, z: door.z } : doorway(g, lot)), kind: 'meet' });
    }
    return out;
  },
  home(g) { end(g); },
};
