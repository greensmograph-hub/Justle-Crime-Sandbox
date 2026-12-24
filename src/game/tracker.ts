/** Trackers in stolen cars: a hidden one brings police wherever the car stops, until somebody finds it. */
import { dist2 } from '../core/rng';
import { TRACKED } from '../sim/exporter';
import { hasScanner } from '../sim/fobs';
import { dexterity } from '../sim/needs';
import { HotWire } from '../ui/hotwire';
import { SPECS } from './carPhysics';
import type { Play } from './features';
import type { Game } from './game';
import { tow, yardOf as shopOf } from './hotcar';
import { Sweep } from './theft';
import type { Car } from './traffic';

/** Hours a car can stand before the call brings somebody, how near the player has to be to be caught with it, and how it feels to a shop that let it in. */
export const TRACKER = { calls: 1.5, near: 45, shop: -6, /** What a chop shop asks to look for one. */ price: 90 };
/** Decides whether a car the player has just taken carries one. Only what they know afterwards counts as "none". */
export function onTracked(_g: Game, c: Car, listed?: boolean) { const m = (c.mark ??= {}); if (m.tracker || m.bait || m.papers || SPECS[c.kind].pedal) return; if (listed ?? Math.random() < (TRACKED[c.kind] ?? 0)) m.tracker = 'live'; }
/** What a look for one turns up, with the right gear or by somebody who knows where they hide. */
export function settle(g: Game, c: Car) { g.sim.bump('swept'); const m = (c.mark ??= {}), was = m.tracker === 'live'; m.tracker = was ? 'dead' : 'none'; return was; }
export function sweep(g: Game, c: Car) {
  if (!hasScanner(g.sim)) { g.sfx('tick'); g.hooks.toast('You see nothing, which proves nothing. A fob scanner would hear one, and chop shops look for a price'); return; }
  if (c.mark?.tracker !== 'live') { settle(g, c); g.sfx('tick'); g.hooks.toast('Not a sound on any band. This one is clean', 'good'); return; }
  g.hooks.toast('Something in it is calling home', 'bad');
  g.startMini(new HotWire(new Sweep(SPECS[c.kind].lock, Math.random, dexterity(g.sim)), n => g.sfx(n)), o => {
    if (o === 'won') { settle(g, c); g.sim.bump('trackers'); g.hooks.toast('You pull a tracker out from behind the dash and stamp on it', 'good'); }
    else if (o === 'lost') { c.seen = true; (c.mark ??= {}).chased = true; g.hooks.toast('It got its call out. Police know where you are', 'bad'); g.setWanted(Math.max(g.wanted, 1)); }
  });
}
const since = new WeakMap<Car, number>(); let t = 0;
export const trackerPlay: Play = {
  step(g, dt) {
    if ((t -= dt) > 0) return; t = 1; const now = g.sim.now();
    for (const c of [...g.traffic.cars]) {
      if (c.mark?.tracker !== 'live' || !c.hot) continue; if (c === g.driving || c.mode !== 'parked') { since.delete(c); continue; }
      const from = since.get(c); if (from === undefined || now < from) { since.set(c, now); continue; } if (now - from < TRACKER.calls || g.mini) continue; since.set(c, now);
      const shop = shopOf(g, c); if (shop && shop.faction !== 0) g.sim.feel(g.sim.state.people[shop.owner], TRACKER.shop, 'You brought police to their door');
      if (now - from < TRACKER.calls * 2 && dist2(c.x, c.z, g.player.x, g.player.z) < TRACKER.near ** 2) { c.seen = true; c.mark.chased = true; g.hooks.toast(`Police are coming straight for the ${SPECS[c.kind].name}. Something in it is calling home`, 'bad'); g.setWanted(Math.max(g.wanted, 1)); }
      else { g.hooks.toast(`A tracker brought police to the ${SPECS[c.kind].name}`, 'bad'); tow(g, c); }
    }
  },
  /** From in front of the car, with an ear to the hood. */
  targets(g, near, out) {
    for (const c of g.traffic.cars) {
      if (!c.hot || c.bought || c.mode !== 'parked' || c.harm.burnt || c.mark?.tracker === 'dead' || c.mark?.tracker === 'none' || g.sim.state.hand || !near(c.x, c.z, 5)) continue;
      const s = SPECS[c.kind], sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), dx = g.player.x - c.x, dz = g.player.z - c.z, along = dx * sn + dz * cs; if (along > -s.len / 2 + 0.2 || Math.abs(dx * cs - dz * sn) > s.wide / 2 + 0.8) continue;
      out.push({ x: c.x - sn * (s.len / 2 - 0.3), y: c.y + 0.85, z: c.z - cs * (s.len / 2 - 0.3), reach: 2.8, label: 'Look for a tracker', act: () => sweep(g, c) });
    }
  },
};
