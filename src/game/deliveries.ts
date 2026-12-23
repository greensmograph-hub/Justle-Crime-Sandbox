import { dist2 } from '../core/rng';
import { canDeliver, deliver, goodsText, handover, owedTo } from '../sim/barter';
import { GANGS, type Gang } from '../sim/data';
import { yardBy, type Yard } from '../sim/handoff';
import { low, outfitOf } from '../sim/rivals';
import { CURB, lotOf } from '../world/city';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import type { Car } from './traffic';

/**
 * Goods change hands with a gang behind a building, see src/sim/handoff.ts: one or two of theirs wait there with a car,
 * to take what the player promised or to stand by the crate the player is owed. A crate in the hands counts.
 */
interface Wait { gang: Gang; car: Car | null }
const games = new WeakMap<Game, { think: number; at: Map<number, Wait> }>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { think: 0, at: new Map() }); return s; };
/** How near the player is when they turn up, how far off they are cleared away, and how close a crate has to be to be theirs to mind. */
export const HAND = { near: 60, far: 75, leave: 25, crate: 3 };

/** Where each gang has business with the player right now. */
function business(g: Game): { gang: Gang; yard: Yard }[] {
  const { sim } = g;
  return GANGS.flatMap(gang => {
    const o = outfitOf(sim, gang); if (o.gone || o.war) return [];
    const owed = owedTo(sim, gang), coming = sim.state.x.rivals.drops.find(d => d.gang === gang), yard = yardBy(g.city, owed?.lot ?? coming?.lot ?? handover(sim, gang));
    // Once the crate is down, they stay with it until it is picked up.
    const left = sim.state.crates.some(c => Math.hypot(c.x - yard.crate.x, c.z - yard.crate.z) < HAND.crate);
    return owed || coming || left ? [{ gang, yard }] : [];
  });
}
function hand(g: Game, gang: Gang) {
  const d = owedTo(g.sim, gang); if (!d) { g.hooks.toast(`"It's there. Take it and go."`); return; }
  const r = deliver(g.sim, gang); g.say(r); if (r.ok) g.sfx('latch');
}
function turnUp(g: Game, gang: Gang, yard: Yard, w: Wait) {
  const key = `hand${gang}`, c = yard.car;
  if (!w.car || !g.traffic.cars.includes(w.car)) { w.car = g.traffic.park(c.x, c.z, c.yaw, 'sedan', gang - 1); }
  if (g.crowd.list.some(a => a.kept === key)) return;
  const put = (x: number, z: number): Actor => {
    const at = { x, z }; g.walls.resolve(at, 0.3, CURB);
    const a = g.crowd.goon(at.x, at.z, gang, -1); a.kept = key; a.arms = 'pistol';
    // They face out from the wall, toward whoever comes looking.
    a.yaw = a.rest = Math.atan2(-(c.x - yard.x), -(c.z - yard.z)); a.title = `the ${g.sim.factionName(gang)}' man`; a.use = () => hand(g, gang); return a;
  };
  put(yard.x, yard.z);
  // The second one waits by the far end of the car.
  put(c.x - Math.sin(c.yaw) * 3, c.z - Math.cos(c.yaw) * 3);
}
export const deliveriesPlay: Play = {
  // Whoever is waiting for what was promised, or else where they will be. Crates left for the player are marked as crates.
  markers: g => business(g).flatMap(({ gang, yard }) => {
    if (!owedTo(g.sim, gang)) return []; const man = g.crowd.list.find(a => a.kept === `hand${gang}` && a.mode === 'stand');
    return [man ? { x: man.x, y: man.y + 2.1, z: man.z, kind: 'drop' as const } : { x: yard.x, y: 2.2, z: yard.z, kind: 'drop' as const }];
  }),
  step(g, dt) {
    const s = live(g); if ((s.think -= dt) > 0) return; s.think = 0.4;
    const p = g.player, now = business(g), off = (q: { x: number; z: number }) => Math.hypot(q.x - p.x, q.z - p.z);
    for (const { gang, yard } of now) if (off(yard) < HAND.near) { let w = s.at.get(yard.lot * 8 + gang); if (!w) s.at.set(yard.lot * 8 + gang, w = { gang, car: null }); turnUp(g, gang, yard, w); }
    for (const [key, w] of s.at) {
      const yard = yardBy(g.city, Math.floor(key / 8)), due = now.some(b => b.gang === w.gang && b.yard.lot === yard.lot), d = off(yard);
      // They don't vanish while somebody is looking on.
      if (d <= (due ? HAND.far : HAND.leave)) continue;
      g.crowd.list = g.crowd.list.filter(a => a.kept !== `hand${w.gang}` || dist2(a.x, a.z, yard.x, yard.z) > 100);
      const c = w.car; if (c && c !== g.driving && c !== g.lastCar) g.traffic.cars = g.traffic.cars.filter(o => o !== c);
      s.at.delete(key);
    }
  },
  targets(g, near, out) {
    for (const { gang, yard } of business(g)) {
      const d = owedTo(g.sim, gang), man = g.crowd.list.find(a => a.kept === `hand${gang}` && a.mode === 'stand');
      if (!d || !man || !canDeliver(g.sim, gang) || !near(man.x, man.z, 2.6) || Math.abs(g.player.y - man.y) > 1.5 || yard.lot !== lotOf(d.lot)) continue;
      out.push({ x: man.x, y: man.y + 1.4, z: man.z, reach: 2.6, label: `Hand ${low(g.sim, gang)} their ${goodsText(d.goods)}`, act: () => hand(g, gang) });
    }
  },
  home(g) { for (const [, w] of live(g).at) { g.crowd.list = g.crowd.list.filter(a => a.kept !== `hand${w.gang}`); if (w.car) g.traffic.cars = g.traffic.cars.filter(o => o !== w.car); } live(g).at.clear(); },
};
