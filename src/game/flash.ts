/** Flash in the street: heads turning, the guard at the player's side, and police who want a word. Rules in src/sim/flash.ts. */
import { dist2 } from '../core/rng';
import { FLASH, LEVELS, escort, flash, frisk, levelOf, of, sendBack, standsOut, takeAlong, withYou } from '../sim/flash';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { turnHeads } from './juice';

interface Live { look: number; /** The officer on the way over, and the seconds they have left to get there. */ cop: { a: Actor; t: number } | null }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { look: 0, cop: null }); return s; };
/** Meters: how close the guard keeps, and how far before they have to catch up out of sight. */
const BY = 2.4, LOST = 30;

const walking = (g: Game) => g.crowd.list.find(a => a.kept === 'escort');
/** Somewhere clear behind the player, where nobody is looking. */
function behind(g: Game, far: number) {
  const p = g.player;
  for (const turn of [Math.PI, Math.PI - 0.6, Math.PI + 0.6]) for (const d of [far, far * 0.6, 1.6]) {
    const yaw = p.yaw + turn, at = { x: p.x - Math.sin(yaw) * d, z: p.z - Math.cos(yaw) * d };
    if (g.walls.clear(p.x, p.z, at.x, at.z, p.y) && !g.walls.resolve({ ...at }, 0.35, p.y)) return at;
  }
  return null;
}
function follow(g: Game, dt: number) {
  const p = escort(g.sim); let a = walking(g);
  // Laid up, let go or knocked down: that is the end of the walk.
  if (a && (!p || a.person !== p || a.mode === 'down')) { a.kept = undefined; if (of(g.sim).escort >= 0) sendBack(g.sim); a = undefined; }
  if (!p) return;
  // In a car, a taxi or the drone they ride along, and step out behind the player afterwards.
  const riding = !!g.driving || !!g.riding || g.drone.on;
  if (a && (riding || (a.mode !== 'fight' && dist2(a.x, a.z, g.player.x, g.player.z) > LOST ** 2))) { g.crowd.list = g.crowd.list.filter(q => q !== a); return; }
  if (riding) return;
  if (!a) {
    if (g.player.y > 1 || g.roomAt(g.player.x, g.player.z, g.player.y)) return;
    const at = behind(g, 5); if (!at) return;
    // Drop whichever copy of them was standing about.
    g.crowd.list = g.crowd.list.filter(q => q.person !== p);
    a = g.crowd.make('guard', at.x, at.z, p); a.kept = 'escort'; a.hp = 90;
  }
  if (a.mode === 'fight') return;
  a.mode = 'stand';
  const d = Math.sqrt(dist2(a.x, a.z, g.player.x, g.player.z));
  if (d > BY || Math.abs(a.y - g.player.y) > 1.5) g.crowd.travel(a, g.player, d > 7 ? 5.5 : d > 4 ? 3.4 : 1.8, dt);
}

const onFoot = (g: Game) => !g.driving && !g.riding && !g.drone.on && !g.mini && !g.wanted && g.player.y < 1 && !g.roomAt(g.player.x, g.player.z, g.player.y);
function police(g: Game, s: Live, dt: number) {
  const p = g.player, c = s.cop, district = g.corner().district, x = of(g.sim);
  if (!c) return;
  const { a } = c, d = Math.sqrt(dist2(a.x, a.z, p.x, p.z));
  if (!g.crowd.list.includes(a) || a.mode === 'down' || g.wanted) { s.cop = null; return; }
  c.t -= dt;
  if (d > 18 || g.driving || c.t <= 0) { s.cop = null; a.mode = 'walk'; g.sim.crime(district, FLASH.walked); g.hooks.toast('You walked off on an officer. They will remember the face', 'bad'); return; }
  if (d > 2.2) { a.mode = 'stand'; g.crowd.travel(a, p, 2.6, dt); return; }
  s.cop = null; a.greet = 2.5; a.mode = 'walk'; x.stopped = g.sim.now(); g.hooks.toast(frisk(g.sim, district), 'bad');
}
function lookForTrouble(g: Game, s: Live) {
  const p = g.player, district = g.corner().district, sim = g.sim;
  if (s.cop || !onFoot(g) || standsOut(sim, district) < FLASH.stop || sim.now() < of(sim).stopped + FLASH.rest || sim.state.bribedUntil[district] > sim.now()) return;
  const a = g.crowd.list.find(q => q.kind === 'cop' && !q.role && (q.mode === 'walk' || q.mode === 'stand') && dist2(q.x, q.z, p.x, p.z) < 196 && g.walls.clear(q.x, q.z, p.x, p.z, p.y));
  if (a && Math.random() < FLASH.odds) { s.cop = { a, t: 14 }; of(sim).stopped = sim.now(); g.hooks.toast('"Hold up. Come here a second." An officer is looking at what you have on', 'bad'); }
}

export const flashPlay: Play = {
  step(g, dt) {
    const s = live(g), x = of(g.sim);
    follow(g, dt); police(g, s, dt);
    if ((s.look -= dt) > 0) return; s.look = 1;
    const now = levelOf(flash(g.sim));
    if (now > x.level) { x.seen = true; turnHeads(g); g.hooks.toast(`Heads turn. You look ${LEVELS[now].name.toLowerCase()}`, 'good'); }
    x.level = now;
    lookForTrouble(g, s);
  },
  person(g, a) {
    const p = a.person; if (!p || p.crew !== 'guard') return null;
    return withYou(g.sim, p) ? { label: 'Send back to post', act: () => { if (g.say(sendBack(g.sim)) && a.kept === 'escort') g.crowd.list = g.crowd.list.filter(q => q !== a); } }
      : { label: 'Walk with me', act: () => { if (g.say(takeAlong(g.sim, p))) { a.kept = 'escort'; a.kind = 'guard'; a.seat = undefined; a.nest = ''; a.mode = 'stand'; } } };
  },
  // Arrested or knocked out, the player comes to alone, and the guard finds them at home.
  home(g) { const a = walking(g); if (a) g.crowd.list = g.crowd.list.filter(q => q !== a); games.delete(g); },
};
