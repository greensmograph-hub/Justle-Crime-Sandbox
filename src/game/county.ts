import { dist2 } from '../core/rng';
import { COUNTY, crossed, local, outfits, stopped, type Outfit } from '../sim/county';
import { officerOf, rankName } from '../sim/precinct';
import { contraband } from '../sim/laws';
import { ITEM_KEYS } from '../sim/data';
import { lotFrame, outwardYaw, type Lot } from '../world/city';
import { outOfTown } from '../world/country';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { unseen } from './schedule';

/** The two county gangs in the world, and what happens when a stranger comes through the tunnel. */
const NEAR = 60;
interface Live { out: boolean | null; clock: number; people: Map<string, Actor> }
const games = new WeakMap<Game, Live>(), belongs = new WeakMap<Actor, Outfit>();
export const outfitOf = (a: Actor) => belongs.get(a) ?? null;

/** Where each of them is found: the club outside the roadhouse, and the family by the house on the furthest farm. */
export function haunt(g: Game, o: Outfit): { x: number; z: number; yaw: number; lot: Lot } | null {
  const { city } = g, c = city.country; if (!c) return null;
  const out = city.lots.filter(l => outOfTown(city, l.x0));
  const lot = o === 'bikers' ? out.find(l => l.biz === 'bar') : [...out].reverse().find(l => l.yard === 10 && !l.biz); if (!lot) return null;
  const f = lotFrame(lot), [x, z] = o === 'bikers' ? f.at(1.2, -0.9) : f.at(f.w * 0.75, -3);
  return { x, z, yaw: outwardYaw(lot), lot };
}

function fill(g: Game, s: Live) {
  const { player: p, sim } = g;
  for (const o of ['bikers', 'family'] as const) for (const i of o === 'bikers' ? [0, 1, 2, 3] : [0, 1]) {
    const key = `${o}${i}`, q = haunt(g, o); if (!q) continue;
    let a = s.people.get(key); if (a && !g.crowd.list.includes(a)) { s.people.delete(key); a = undefined; }
    const x = q.x + i * 1.1, z = q.z + (i % 2) * 0.6, near = dist2(x, z, p.x, p.z) < NEAR * NEAR;
    if (a) {
      if (a.mode === 'down') crossed(sim, o);
      else if (!near && unseen(g, a)) { g.crowd.list = g.crowd.list.filter(b => b !== a); s.people.delete(key); }
      continue;
    }
    if (!near) continue;
    a = g.crowd.make('civ', x, z, null); const who = outfits(sim)[o];
    Object.assign(a, { look: (sim.city.seed + (o === 'bikers' ? 40 : 90) + i) >>> 0, yaw: q.yaw, rest: q.yaw, title: i ? `one of ${who.gang.replace(/^The /, 'the ')}` : who.boss, kept: 'county' });
    // The club dresses as one, patch and all, however differently each of them wears it.
    if (o === 'bikers') { a.at = { ...a.at, dress: ['biker'] }; a.wears = { word: who.gang.split(' ').at(-1)!.toUpperCase() }; }
    g.walls.resolve(a, 0.35, a.y); belongs.set(a, o); s.people.set(key, a);
  }
}

/** A stranger with something to find, seen coming out of the tunnel. */
function arrive(g: Game) {
  const { sim } = g, held = sim.state.hand, hot = !!g.driving && !!g.lastCar?.stolen;
  const load = ITEM_KEYS.reduce((n, k) => n + (contraband(sim, k) ? sim.state.bag[k] : 0), 0) + (held?.item && held.item !== 'cash' && contraband(sim, held.item) ? held.n : 0);
  if (stopped(sim, load, hot)) { g.hooks.toast(`One of ${rankName(officerOf(sim, sim.city.country!.district))}'s deputies did not like the look of a stranger`, 'bad'); g.setWanted(1); return; }
  if (!local(sim)) g.hooks.toast('Nobody knows you out here. The sheriff notices strangers', 'info');
  else g.hooks.toast(`Out of town. The city forgets ${COUNTY.lieLow + 1} times as fast while you are here`, 'good');
}

export const countyPlay: Play = {
  step(g, dt) {
    if (!g.city.country) return;
    let s = games.get(g); if (!s) games.set(g, s = { out: null, clock: 0, people: new Map() });
    const at = g.driving && g.lastCar ? g.lastCar : g.player, out = outOfTown(g.city, at.x);
    if (s.out !== out) { g.sim.state.x.county.out = out; if (out && s.out !== null) arrive(g); s.out = out; }
    if ((s.clock -= dt) > 0) return; s.clock = 0.5; if (out) fill(g, s);
  },
};
