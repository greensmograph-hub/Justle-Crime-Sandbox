/**
 * The lookouts a gang posts outside its shops. They go for anyone who comes armed or starts trouble, and walk up to
 * anyone who hangs about too long.
 */
import { dist2 } from '../core/rng';
import { CHAIN, stranger, tieOf } from '../sim/chain';
import type { Gang } from '../sim/data';
import { atPeace } from '../sim/rivals';
import { lotOf, lotPoint } from '../world/city';
import { arm, type Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { wrong } from './rescue';

export const GUARD = {
  /** A weapon out this close is enough, and takes this long to register. */ armed: 9, notice: 0.5,
  /** Crimes this bad set them off, if seen this close. Shots are heard further. */ crime: 6, sees: 16, hears: 30,
  /** How far trust has to fall before the shopkeeper calls them in. */ upset: 8,
  /** Hanging about within this many metres of the door: seconds before one walks over, and before they push. */ loiter: 7, ask: 18, push: 32, again: 10,
  /** Heat builds a second for each second hanging about and cools this fast once away. Each point brings the warning and
   * the shove this much sooner, never under the least, and at the limit they go for the player. */ cool: 0.25, sooner: 0.35, soonest: 4, apart: 5, boil: 70,
  /** How much faster it builds for somebody the gang doesn't know. */ stranger: 2.2,
};
interface Watch { armed: number; waited: number; asked: boolean; /** Seconds since the last shove. */ since: number; trust: number; walker: Actor | null; heat: number }
const watches = new WeakMap<Game, Map<number, Watch>>();
const ASK = ['A lookout: “You looking for something? Keep it moving.”', 'A lookout: “This ain’t a bus stop. Walk.”', 'A lookout: “I see you. Buy something or go.”'];
const PUSH = ['The lookout shoves you: “I said move.”', 'The lookout shoves you: “Last time I ask nicely.”'];

const posted = (g: Game) => g.crowd.list.filter(a => a.kind === 'goon' && !a.raider && a.home >= 0 && a.mode !== 'down');
/** Sets a shop's lookouts on the player. */
export function alarm(g: Game, lot: number, why: string) {
  let any = false;
  for (const a of posted(g)) if (a.home === lot && a.mode !== 'fight') { a.mode = 'fight'; a.via = null; a.hold = 0.6; any = true; }
  if (any) g.hooks.toast(why, 'bad');
}

function step(g: Game, dt: number) {
  const mine = posted(g); if (!mine.length) return;
  let all = watches.get(g); if (!all) watches.set(g, (all = new Map()));
  const p = g.player, room = g.roomAt(p.x, p.z, p.y);
  for (const lot of new Set(mine.map(a => a.home))) {
    const b = g.sim.bizAt(lot); if (!b || b.faction < 1) continue;
    const men = mine.filter(a => a.home === lot), owner = g.sim.state.people[b.owner];
    let w = all.get(lot); if (!w) all.set(lot, (w = { armed: 0, waited: 0, asked: false, since: 0, trust: owner?.rel ?? 0, walker: null, heat: 0 }));
    for (const a of men) a.post ??= { x: a.x, y: a.y, z: a.z, yaw: a.yaw };
    const door = lotPoint(g.city.lots[lotOf(lot)], -1), inside = room?.building === lotOf(lot) && room.kind === 'shop' && Math.abs(p.y - men[0].post!.y) < 1.5;
    const near = (r: number) => men.some(a => Math.abs(a.y - p.y) < 1.6 && dist2(a.x, a.z, p.x, p.z) < r * r && g.walls.clear(a.x, a.z, p.x, p.z, a.y));
    if (men.some(a => a.mode === 'fight')) { w.waited = w.armed = 0; w.asked = false; w.walker = null; continue; }
    w.armed = g.weapon && !g.driving && (inside || near(GUARD.armed)) ? w.armed + dt : 0;
    if (w.armed > GUARD.notice) { alarm(g, lot, inside ? 'You walked in armed. The lookouts are coming for you' : 'The lookouts saw your weapon'); continue; }
    const rel = owner?.rel ?? 0;
    if (rel <= w.trust - GUARD.upset && (inside || near(14))) { w.trust = rel; alarm(g, lot, `${owner.first} calls the lookouts on you`); continue; }
    w.trust = Math.max(w.trust, rel);
    // Hanging about.
    // Somebody the gang trusts can stand around as long as they like. See src/sim/chain.ts.
    const gang = b.faction as Gang, by = !g.driving && tieOf(g.sim, gang).face < CHAIN.trusted && !atPeace(g.sim, gang) && (inside || (Math.abs(p.y - men[0].post!.y) < 1.6 && dist2(door.x, door.z, p.x, p.z) < GUARD.loiter ** 2));
    // The more they have seen of the player, the less patience they have. It is never shown.
    w.heat = by ? w.heat + dt * (stranger(g.sim, gang) ? GUARD.stranger : 1) : Math.max(0, w.heat - dt * GUARD.cool);
    if (by && w.heat >= GUARD.boil) { w.heat = GUARD.boil * 0.7; w.waited = 0; w.asked = false; w.walker = null; alarm(g, lot, 'The lookouts have had enough of you'); continue; }
    const ask = Math.max(GUARD.soonest, GUARD.ask - w.heat * GUARD.sooner), push = ask + Math.max(GUARD.apart, GUARD.push - GUARD.ask - w.heat * GUARD.sooner);
    w.since += dt;
    // Well clear of the door, the lookout who came over drops it, though not what they think of the player.
    if (!by && dist2(door.x, door.z, p.x, p.z) > (GUARD.loiter * 2) ** 2) { w.walker = null; w.asked = false; }
    w.waited = by ? Math.min(w.waited + dt, push + GUARD.again) : Math.max(0, w.waited - dt * 3);
    if (w.waited >= ask && by && !w.walker) w.walker = men.reduce((m, a) => (dist2(a.x, a.z, p.x, p.z) < dist2(m.x, m.z, p.x, p.z) ? a : m));
    if (w.walker && (w.waited < ask / 2 || !men.includes(w.walker))) { w.walker = null; w.asked = false; }
    const a = w.walker; if (!a) continue;
    const d = Math.sqrt(dist2(a.x, a.z, p.x, p.z)); a.rest = NaN;
    if (d > 1.75 || Math.abs(a.y - p.y) > 1) g.crowd.travel(a, { x: p.x + ((a.x - p.x) / d) * 1.3, y: p.y, z: p.z + ((a.z - p.z) / d) * 1.3 }, 1.7, dt);
    else {
      a.yaw = Math.atan2(-(p.x - a.x), -(p.z - a.z));
      if (!w.asked) { w.asked = true; w.since = GUARD.again; a.greet = 3; g.hooks.toast(ASK[lot % ASK.length], 'info'); }
      else if (w.waited >= push && w.since >= Math.max(GUARD.apart, GUARD.again - w.heat * 0.1)) {
        w.since = 0; w.waited = push; a.swing = 2; g.sfx('punch', 0.5, a); g.body.kick(0.04);
        p.x += ((p.x - a.x) / d) * 0.5; p.z += ((p.z - a.z) / d) * 0.5; g.walls.resolve(p, 0.3, p.y);
        g.hooks.toast(PUSH[lot % PUSH.length], 'bad');
      }
    }
  }
  // Anybody away from their post with nothing to do walks back to it.
  for (const a of mine) {
    const q = a.post; if (!q || a.mode !== 'stand' || all.get(a.home)?.walker === a) continue;
    if (dist2(a.x, a.z, q.x, q.z) > 0.2 || Math.abs(a.y - q.y) > 0.6) { a.rest = NaN; if (g.crowd.travel(a, q, 1.5, dt)) a.rest = q.yaw; }
    else if (Number.isNaN(a.rest)) a.rest = q.yaw;
  }
}

/** Violence or theft in front of them brings every lookout who sees it, and they pick up what is to hand. */
function crime(g: Game, severity: number) {
  if (severity < GUARD.crime) return;
  const p = g.player, shot = g.weapon === 2;
  for (const a of posted(g)) {
    const d = dist2(a.x, a.z, p.x, p.z);
    if ((shot && d < GUARD.hears ** 2) || (d < GUARD.sees ** 2 && Math.abs(a.y - p.y) < 2 && g.walls.clear(a.x, a.z, p.x, p.z, p.y))) { wrong(g, a); arm(a); alarm(g, a.home, 'The lookouts saw that'); }
  }
}

export const guardsPlay: Play = { step, crime, home: g => { watches.delete(g); } };
