/** The city's detectives in the street: on their beat, waiting at a door, watching a place, and what happens to them there. */
import { dist2 } from '../core/rng';
import { greet, nameOfSleuth, remove, sleuths, type Sleuth } from '../sim/detective';
import { FLASH, frisk } from '../sim/flash';
import { streetPosts } from '../sim/precinct';
import { within } from '../sim/schedule';
import { lotOf, outwardYaw } from '../world/city';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import type { Marker } from './markers';
import { standAt } from './politics';

/** Metres: how near before one is put there, at which they speak up, and at which they stop the player. */
const NEAR = 58, HAIL = 4, STOP = 5, /** Hours of an ordinary day on the beat. */ BEAT: [number, number] = [11, 22];
interface Live { people: Map<number, Actor>; clock: number }
const games = new WeakMap<Game, Live>(), ids = new WeakMap<Actor, number>();
const liveOf = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { people: new Map(), clock: 0 }); return s; };
export const sleuthIdOf = (a: Actor) => ids.get(a);

/** The place one is to be found right now, or null when they are off the street. A visit or a watch beats the beat. */
export function whereIs(g: Game, d: Sleuth): number | null {
  if (d.move) return d.move.lot; if (d.visit) return d.visit.lot;
  return within(g.sim.state.hour, BEAT) ? streetPosts(g.sim, d.district)[1 + (d.id % 3)]?.id ?? null : null;
}
function fill(g: Game, s: Live) {
  const { sim, player: p } = g, here = new Set(g.crowd.list), all = sleuths(sim);
  for (const [id, a] of s.people) {
    // Down is down, whoever did it.
    if (a.mode === 'down') { if (all.some(d => d.id === id)) g.say(remove(sim, id, 'violence')); if (sim.state.x.detective.due.length) g.setWanted(3); s.people.delete(id); continue; }
    if (!here.has(a)) { s.people.delete(id); continue; }
    const d = all.find(q => q.id === id), lot = d ? whereIs(g, d) : null, q = lot === null ? null : standAt(sim.city.lots[lotOf(lot)], -1);
    if (q && dist2(a.x, a.z, q.x, q.z) < 4) continue;
    if (a.mode === 'stand' && dist2(a.x, a.z, p.x, p.z) > 20 ** 2) { s.people.delete(id); g.crowd.list = g.crowd.list.filter(o => o !== a); }
  }
  for (const d of all) {
    const lot = whereIs(g, d); if (s.people.has(d.id) || lot === null) continue;
    const l = sim.city.lots[lotOf(lot)], q = standAt(l, -1); if (dist2(q.x, q.z, p.x, p.z) > NEAR * NEAR) continue;
    const a = g.crowd.make('cop', q.x, q.z, null); Object.assign(a, { look: d.look, yaw: outwardYaw(l), rest: outwardYaw(l), role: 'gumshoe', at: { ...a.at, signature: { rank: 'detective', code: d.motive } }, title: nameOfSleuth(d), first: d.first }); ids.set(a, d.id); s.people.set(d.id, a);
  }
}
function meetings(g: Game, s: Live) {
  const { sim, player: p } = g; if (g.driving || g.riding || g.drone.on || g.wanted) return;
  for (const d of sleuths(sim)) {
    const a = s.people.get(d.id); if (!a || a.mode !== 'stand' || Math.abs(a.y - p.y) > 1.5) continue;
    const far = dist2(a.x, a.z, p.x, p.z);
    if (d.visit && far < HAIL * HAIL) { a.greet = 3; g.hooks.toast(`${nameOfSleuth(d)}: ${greet(sim, d)}`, 'info'); }
    else if (d.move && far < STOP * STOP && sim.now() >= sim.state.x.flash.stopped + FLASH.rest) { sim.state.x.flash.stopped = sim.now(); a.greet = 2.5; g.hooks.toast(frisk(sim, g.corner().district), 'bad'); }
  }
}

export const detectivePlay: Play = {
  step(g, dt) {
    const s = liveOf(g); if ((s.clock -= dt) > 0) return; s.clock = 0.5; fill(g, s); meetings(g, s);
    // A warrant waits for the player to be out in the open.
    const x = g.sim.state.x.detective; if (x.collar && !g.roomAt(g.player.x, g.player.z, g.player.y) && !g.fallen) { x.collar = 0; g.setWanted(2); }
  },
  markers(g): Marker[] {
    return sleuths(g.sim).flatMap((d): Marker[] => {
      const lot = d.visit?.lot ?? d.move?.lot; if (lot === undefined) return [];
      const q = standAt(g.sim.city.lots[lotOf(lot)], -1); return [{ x: q.x, y: 2.4, z: q.z, kind: d.visit && d.visit.why !== 'warn' ? 'meet' : 'danger' }];
    });
  },
};
