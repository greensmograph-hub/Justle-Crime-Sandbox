/** The mugger in the street: they walk up, make their demand, and either get paid or swing. Rules in src/sim/mugger.ts. */
import { dist2 } from '../core/rng';
import { MUGGER, muggerOdds, recover, robbed, type Loot } from '../sim/mugger';
import { me } from '../sim/needs';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game, Target } from './game';

interface Live { a: Actor; stage: 'closing' | 'asking' | 'fighting'; t: number }
const games = new WeakMap<Game, { m: Live | null; look: number; /** Somebody making off with the player's things. */ thief: { a: Actor; loot: Loot } | null }>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { m: null, look: 0, thief: null }); return s; };
export const muggerOn = (g: Game) => live(g).m;

/** Nobody close enough to step in, and no officer in earshot. */
const alone = (g: Game) => { const p = g.player; return !g.crowd.list.some(a => a.mode !== 'down' && a.kept !== 'escort' && Math.abs(a.y - p.y) < 2 && dist2(a.x, a.z, p.x, p.z) < (a.kind === 'cop' ? 900 : a.person?.crew ? 225 : 64)); };
const onFoot = (g: Game) => !g.driving && !g.drone.on && !g.mini && !g.wanted && g.player.y < 1 && !g.roomAt(g.player.x, g.player.z, g.player.y);

/** Puts one on the pavement behind the player, or to the side when there is a wall at their back. */
export function sendMugger(g: Game, far = 11): Actor | null {
  const p = g.player;
  for (const turn of [Math.PI, Math.PI - 0.7, Math.PI + 0.7, Math.PI / 2, -Math.PI / 2, 0]) {
    const yaw = p.yaw + turn, x = p.x - Math.sin(yaw) * far, z = p.z - Math.cos(yaw) * far;
    if (!g.walls.clear(p.x, p.z, x, z, p.y) || g.roomAt(x, z, p.y) || g.walls.resolve({ x, z }, 0.4, 0.15)) continue;
    const a = g.crowd.make('civ', x, z, null); a.role = 'mugger'; a.mode = 'stand'; a.hp = 55; a.arms = 'bat';
    live(g).m = { a, stage: 'closing', t: 20 }; me(g.sim).jumped = g.sim.now();
    return a;
  }
  return null;
}
function flee(g: Game, m: Live, hold = 9) { m.a.mode = 'flee'; m.a.hold = hold; m.a.holds = undefined; live(g).m = null; }
function pay(g: Game, m: Live) {
  const loot: Loot = { cash: 0, items: [] }; g.hooks.toast(robbed(g.sim, loot), 'bad'); g.sfx('cash', 0.6);
  live(g).thief = { a: m.a, loot }; flee(g, m, 14);
}
function swing(g: Game, m: Live) { m.stage = 'fighting'; m.a.mode = 'fight'; m.a.temper = 14; m.a.hold = 0.4; g.hooks.toast('"Wrong answer."', 'bad'); }

export const muggerPlay: Play = {
  targets(g, _near, out) {
    const m = live(g).m; if (!m || m.stage !== 'asking') return; const { a } = m;
    out.push({ x: a.x, y: a.y + 1.4, z: a.z, reach: 6, label: `Hand it over (${Math.ceil(m.t)})`, act: () => pay(g, m) } satisfies Target);
  },
  step(g, dt) {
    const s = live(g), m = s.m, p = g.player, t = s.thief;
    if (t) {
      // Run down and beaten before they get clear, and it all comes back.
      if (t.a.mode === 'down') { g.hooks.toast(recover(g.sim, t.loot), 'good'); g.sfx('cash', 0.6); s.thief = null; }
      else if (!g.crowd.list.includes(t.a)) s.thief = null;
    }
    if (!m) {
      if ((s.look -= dt) > 0) return; s.look = 2;
      if (onFoot(g) && alone(g) && Math.random() < muggerOdds(g.sim, g.corner().id) && sendMugger(g)) g.hooks.toast('Somebody is following you', 'bad');
      return;
    }
    const { a } = m, d = Math.sqrt(dist2(a.x, a.z, p.x, p.z));
    if (!g.crowd.list.includes(a)) { s.m = null; return; }
    if (a.mode === 'down') {
      // Beaten: they drop what the last one lost.
      const cash = 20 + Math.floor(Math.random() * 60); g.sim.state.dirty += cash; g.sim.state.bag.j_ring++;
      g.hooks.toast(`The mugger is down. They dropped $${cash} and a ring`, 'good'); s.m = null; return;
    }
    if (m.stage === 'fighting') { if (a.mode !== 'fight') { flee(g, m); return; } a.holds = 'bat'; return; }
    // A blow from the player, or a gun in the hand, settles it before the question is asked.
    if (a.hp < 55) { swing(g, m); return; }
    if (g.weapon === 2 && d < 12) { g.hooks.toast('They see the pistol and think better of it', 'good'); flee(g, m); return; }
    m.t -= dt; a.holds = 'bat';
    if (m.stage === 'closing') {
      if (g.driving || g.drone.on || d > 30 || m.t <= 0 || g.roomAt(p.x, p.z, p.y)) { flee(g, m); return; }
      if (d > 2.6) { a.mode = 'stand'; g.crowd.travel(a, p, 3.4, dt); return; }
      m.stage = 'asking'; m.t = MUGGER.patience; g.hooks.toast('"Nice things. Hand them over, and the cash." Press E, or make your move', 'bad');
      return;
    }
    a.yaw = Math.atan2(-(p.x - a.x), -(p.z - a.z));
    if (d > 7 || m.t <= 0 || g.driving) swing(g, m);
  },
  // Knocked out by them, or hauled off: either way they are gone, and after a beating so are your things.
  home(g) { const m = live(g).m; if (m?.stage === 'fighting') g.hooks.toast(robbed(g.sim), 'bad'); games.delete(g); },
};
