import { dist2 } from '../core/rng';
import { low } from '../sim/rivals';
import { backed } from '../sim/rise';
import { flashWon, warNow } from '../sim/war';
import { lotPoint } from '../world/city';
import type { Play } from './features';
import type { Game } from './game';
import { member } from './rise';
import { beside, outside } from './rivals';

/**
 * The war for the city in the street: the day's flashpoint, where a few of each side face each other until the player wades
 * in. The rules are in src/sim/war.ts. Everything else about the war is made of what was there already.
 */
const NEAR = 45, FAR = 62, /** This near, they stop talking. */ SIGHT = 14;
const key = 'war', mates = 'warside';
export function flashOut(g: Game) {
  const w = warNow(g.sim), f = w?.flash, there = g.crowd.list.filter(a => a.kept === key);
  const q = f && lotPoint(g.city.lots[f.lot], 0), d = q ? Math.hypot(q.x - g.player.x, q.z - g.player.z) : Infinity;
  // Put them down and the corner is held.
  if (f && !f.done && there.length && there.every(a => a.mode === 'down')) flashWon(g.sim);
  if (!f || f.done || d > FAR) { g.crowd.list = g.crowd.list.filter(a => (a.kept !== key && a.kept !== mates) || a.mode === 'down'); return; }
  if (!there.length && d < NEAR) {
    for (const [i, side] of [-4.2, -5.6, -7].entries()) { const a = outside(g, f.lot, side, f.gang, key, 2 + (i % 2)); a.arms = i ? 'bat' : 'pistol'; a.title = 'one of the gang'; }
    const mine = backed(g.sim).find(q => q.c.corner === w!.crew);
    if (mine) for (const side of [3.4, 4.8]) { const at = beside(g, f.lot, side, 2.4), a = member(g, mine.c, mine.r, at.x, at.z, f.lot); a.kept = mates; a.pose = { clip: 'wait' }; }
    return;
  }
  for (const a of there) if (a.mode === 'stand' && Math.abs(a.y - g.player.y) < 1.5 && dist2(a.x, a.z, g.player.x, g.player.z) < SIGHT ** 2 && !g.sheltered()) { a.mode = 'fight'; g.hooks.toast(`${low(g.sim, f.gang)[0].toUpperCase()}${low(g.sim, f.gang).slice(1)} see you`, 'bad'); }
}
const thinking = new WeakMap<Game, number>();
export const warPlay: Play = {
  step(g, dt) { const t = (thinking.get(g) ?? 0) - dt; if (t > 0) { thinking.set(g, t); return; } thinking.set(g, 0.5); flashOut(g); },
  markers(g) {
    const f = warNow(g.sim)?.flash; if (!f || f.done) return []; const q = lotPoint(g.city.lots[f.lot], -2);
    return [{ x: q.x, y: 2.4, z: q.z, kind: 'mark' }];
  },
};
