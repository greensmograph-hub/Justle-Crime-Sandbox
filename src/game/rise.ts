import { dist2 } from '../core/rng';
import type { Gang } from '../sim/data';
import { low, type CornerCrew } from '../sim/rivals';
import { backed, bossOfCrew, called, like, settleTrouble, turfOf, type Rise } from '../sim/rise';
import { laidUp } from '../sim/rough';
import { hallOf } from '../sim/hangouts';
import { JOBS, within } from '../sim/schedule';
import type { RackName } from '../render/wardrobe';
import { lotPoint } from '../world/city';
import type { Actor } from './actors';
import { standsOf } from './corners';
import type { Play } from './features';
import type { Game } from './game';
import { NOD, paid } from './juice';
import { beside, corners, outside } from './rivals';
import { unseen } from './schedule';

/**
 * What the player sees of the crews they back: more people as they grow, all dressed alike, a stranger beside them once they are
 * nearly gone, gang members leaning on them, and a crew at war out looking for the player. The rules are in src/sim/rise.ts.
 * Their leader is put there by rivals.ts, and whoever sells on their corners by corners.ts.
 */
const NEAR = 45, FAR = 62, /** How near the player is for them to say hello. */ HELLO = 13, HUNT = [280, 480], /** Up to this near, a crew at war goes for the player on sight. */ SIGHT = 13;
/** How each of the five colors dresses. */
export const DRESS: readonly (readonly RackName[])[] = [['hooper'], ['bluecollar'], ['street'], ['sharp'], ['punk']];
interface Live { think: number; hunt: number; /** The stage each crew had when the player last saw it. */ seen: Map<number, number>; /** What crews have paid in all, last time it was looked at. */ pay: number }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, (s = { think: 0, hunt: HUNT[0], seen: new Map(backed(g.sim).map(({ c, r }) => [c.corner, r.stage])), pay: g.sim.state.stats.crewPay ?? 0 })); return s; };
const kept = (g: Game, key: string) => g.crowd.list.filter(a => a.kept === key);
/** One of a crew, in its clothes. On the player's side they are ordinary people hanging around, and at war they are fighters like any gang's. */
export function member(g: Game, c: CornerCrew, r: Rise, x: number, z: number, lot: number): Actor {
  if (r.standing === 'war') return g.crowd.goon(x, z, 0, lot);
  const a = g.crowd.make('civ', x, z, null, lot); a.at = { ...a.at, dress: DRESS[r.color % DRESS.length] }; a.title = 'one of the crew';
  a.use = () => g.hooks.toast(r.sign > 1 || r.standing !== 'with' ? '"We\'re not supposed to talk to you."' : `"${bossOfCrew(g.sim, c).first} is the one you want."`); return a;
}

/** Those besides the leader and the first friend: one more for each stage, somebody by the seller on each other corner, and whoever they should not be talking to. */
function people(g: Game, c: CornerCrew, r: Rise) {
  const { sim } = g, q = lotPoint(g.city.lots[c.lot], 0), d = Math.hypot(q.x - g.player.x, q.z - g.player.z), up = c.state === 'here' && !laidUp(sim, c) && within(sim.state.hour, hallOf(sim) < 0 ? JOBS.corner : JOBS.street);
  const put = (key: string, on: boolean, far: number, make: () => Actor[]) => {
    const there = kept(g, key); if (on && !there.length && far < NEAR) { make(); return; }
    if (there.length && (!on || far > FAR) && !there.some(a => a.mode === 'fight' && far < FAR) && (far > FAR || there.every(a => unseen(g, a)))) g.crowd.list = g.crowd.list.filter(a => a.kept !== key || a.mode === 'down');
  };
  put(`more${c.corner}`, up && r.stage > 0, d, () => Array.from({ length: r.stage }, (_, i) => { const at = beside(g, c.lot, 2.1 - i * 1.2, 1.9 + i * 0.3), a = member(g, c, r, at.x, at.z, c.lot); a.kept = `more${c.corner}`; a.yaw = a.rest = at.yaw + (i ? -0.7 : 0.8); a.pose = { clip: i ? 'talk' : 'wait' }; return a; }));
  put(`stray${r.gang}of${c.corner}`, up && r.sign === 3 && r.gang > 0 && r.standing === 'with', d, () => { const a = outside(g, c.lot, 4, r.gang as Gang, `stray${r.gang}of${c.corner}`, 2.9); a.yaw += Math.PI; a.title = 'somebody from another gang'; a.pose = { clip: 'talk' }; return [a]; });
  for (const corner of c.hustle ? [] : r.more) { const at = standsOf(g, corner)[1]; if (!at) continue; put(`more${c.corner}at${corner}`, up, Math.hypot(at.x - g.player.x, at.z - g.player.z), () => { const a = member(g, c, r, at.x, at.z, at.lot); Object.assign(a, { kept: `more${c.corner}at${corner}`, yaw: at.yaw, rest: at.yaw, pose: { clip: 'wait' } }); return [a]; }); }
}
/** Two from the gang that is after them, until the player or the crew deals with it. */
function leaning(g: Game, c: CornerCrew, r: Rise) {
  const key = `lean${c.corner}`, there = kept(g, key), t = r.trouble; if (!t || c.hustle) { if (there.length) g.crowd.list = g.crowd.list.filter(a => a.kept !== key || a.mode !== 'stand' || !unseen(g, a)); return; }
  // Knocked down by the player, or by anybody who was with them.
  if (there.length && there.every(a => a.mode === 'down')) { for (const a of there) a.kept = undefined; settleTrouble(g.sim, c, r, true, true); const p = g.crowd.list.find(a => a.person === bossOfCrew(g.sim, c)); if (p) { p.greet = 2.5; p.nod = NOD; } return; }
  const q = lotPoint(g.city.lots[c.lot], 0), d = Math.hypot(q.x - g.player.x, q.z - g.player.z);
  if (d > FAR && there.length) g.crowd.list = g.crowd.list.filter(a => a.kept !== key); if (d > NEAR || there.length) return;
  for (const side of [2.6, 4.4]) { const a = outside(g, c.lot, side, t.gang, key, 3.2); a.yaw += Math.PI; a.arms = 'bat'; a.title = 'one of the gang'; a.pose = { clip: 'talk' }; }
}
/** A crew that turned on the player goes for them on sight, and now and then comes looking. */
function war(g: Game, s: Live, list: { c: CornerCrew; r: Rise }[], dt: number) {
  const p = g.player, foes = list.filter(({ c, r }) => r.standing === 'war' && !c.hustle && !laidUp(g.sim, c)); if (!foes.length || g.mini || g.drone.on || g.sheltered()) return;
  const keys = new Set(foes.flatMap(({ c }) => [`crew${c.corner}`, `more${c.corner}`, ...turfOf(g.sim, c).flatMap(q => [`own${q}`, `more${c.corner}at${q}`])]));
  for (const a of g.crowd.list) if (a.kept && keys.has(a.kept) && a.mode === 'stand' && Math.abs(a.y - p.y) < 1.5 && dist2(a.x, a.z, p.x, p.z) < SIGHT ** 2) { a.pose = undefined; a.mode = a.kind === 'goon' ? 'fight' : 'flee'; }
  if (g.wanted || g.driving || g.sim.state.raid?.active || g.roomAt(p.x, p.z, p.y) || (s.hunt -= dt) > 0) return;
  s.hunt = HUNT[0] + Math.random() * (HUNT[1] - HUNT[0]); const { c, r } = foes[Math.floor(Math.random() * foes.length)], at = g.crowd.streetPoint(p.x, p.z, 24);
  for (let i = 0; i < 2 + (r.stage > 1 ? 1 : 0); i++) { const q = { x: at.x + (i - 1) * 0.9, z: at.z }; g.walls.resolve(q, 0.35, 0.15); const a = g.crowd.goon(q.x, q.z, 0, -1); a.kept = 'hunt'; a.arms = !i && r.shape.muscle > 30 ? 'pistol' : 'bat'; a.mode = 'fight'; }
  g.hooks.toast(`${called(g.sim, c)[0].toUpperCase()}${called(g.sim, c).slice(1)} have found you`, 'bad');
}
/** The first time the player sees them after they grew, they make sure it is noticed. */
function hello(g: Game, s: Live, c: CornerCrew, r: Rise) {
  const was = s.seen.get(c.corner); if (was === undefined || r.stage < was) { s.seen.set(c.corner, r.stage); return; } if (r.stage === was || r.standing !== 'with' || r.sign) return;
  const all = g.crowd.list.filter(a => (a.kept === `crew${c.corner}` || a.kept === `more${c.corner}` || a.kept === `hang${c.corner}`) && a.mode === 'stand'), near = all.find(a => a.person && Math.abs(a.y - g.player.y) < 1.5 && dist2(a.x, a.z, g.player.x, g.player.z) < HELLO ** 2); if (!near) return;
  s.seen.set(c.corner, r.stage); for (const a of all) { a.greet = 3; a.nod = NOD; } g.sfx('whistle', 0.8, { x: near.x, y: near.y + 1.6, z: near.z }); g.bursts.push({ x: near.x, y: near.y + 1.1, z: near.z, n: 8, wait: 0.3 }); g.hooks.toast(`"There they are." ${near.person!.first} waves you over`, 'good');
}
export const risePlay: Play = {
  step(g, dt) {
    const s = live(g); if ((s.think -= dt) > 0) return; const gap = 0.5 - s.think; s.think = 0.5; const { sim } = g, list = backed(sim), pay = sim.state.stats.crewPay ?? 0;
    if (pay > s.pay) paid(g, Math.min(400, pay - s.pay)); s.pay = pay; if (!list.length) return;
    for (const { c, r } of list) { people(g, c, r); leaning(g, c, r); hello(g, s, c, r); }
    war(g, s, list, gap);
  },
  targets(g, near, out) {
    for (const { c, r } of backed(g.sim)) if (r.trouble) for (const a of kept(g, `lean${c.corner}`)) if (a.mode === 'stand' && Math.abs(a.y - g.player.y) < 1.2 && near(a.x, a.z, 2.6)) { const { gang } = r.trouble; out.push({ x: a.x, y: a.y + 1.3, z: a.z, label: 'Tell them to leave', act: () => { for (const b of kept(g, `lean${c.corner}`)) if (b.mode === 'stand') { b.pose = undefined; b.mode = 'fight'; } g.hooks.toast(`"You should have stayed out of this." ${low(g.sim, gang)[0].toUpperCase()}${low(g.sim, gang).slice(1)} come for you`, 'bad'); } }); }
  },
  home(g) { live(g).hunt = HUNT[1]; },
};
/** Puts everybody in place at once, for the test tour. */
export function crewsOut(g: Game) { corners(g); live(g).think = 0; risePlay.step!(g, 0.5); }
/** The seller on a crew's corner was knocked down. They know who did it. */
export function sellerDown(g: Game, c: CornerCrew, r: Rise) { if (r.standing === 'with') { like(r, -14); g.hooks.toast(`${called(g.sim, c)[0].toUpperCase()}${called(g.sim, c).slice(1)} will hear about this`, 'bad'); } }
