import { dist2 } from '../core/rng';
import { NEMESIS } from '../sim/data';
import { boardName, factText, fileOf, finish, form, fullName, isBoss, learn, principleOf, spot, taunt, type File } from '../sim/nemesis';
import { atPeace, memberBy } from '../sim/rivals';
import type { Gang } from '../sim/data';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';

/** Named people in rival gangs, at street level: getting a look at them, how they fight, and the ones who come back. The rules are in src/sim/nemesis.ts. */
interface Live { think: number; /** Seconds each of them has been in view, and fighting the player. */ seen: Map<number, number>; fought: Map<number, number> }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { think: 0, seen: new Map(), fought: new Map() }); return s; };
const TICK = 0.3;
const fileFor = (g: Game, a: Actor) => (a.person?.job === 'gang' ? fileOf(g.sim, a.person.id) : undefined);

/** Gives somebody the strengths and weaknesses in their file. Called once, when they turn up. */
export function shapeUp(g: Game, a: Actor) {
  const f = fileFor(g, a); if (!f) return;
  const q = form(g.sim, f); a.hp = a.full = Math.round(a.hp * q.hp); a.pace = q.pace; a.aim = q.aim;
  const rank = a.role === 'boss' || isBoss(g.sim, f) ? 'boss' : f.job === 'right' ? 'underboss' : null;
  // Older saves can lack the code. Resolve it on a copy so dressing never writes to the file.
  if (rank) a.at = { ...a.at, signature: { rank, code: f.principle ?? principleOf(g.sim, { ...f }) } };
}
/** What they say as they come at the player. */
export const shout = (g: Game, f: File) => g.hooks.toast(`${fullName(g.sim, f)}: "${taunt(g.sim, f)}"`, 'bad');
/** Whether somebody who is down can still be finished off. */
export const breathing = (g: Game, a: Actor) => !!fileFor(g, a)?.hurt;
export function makeSure(g: Game, a: Actor) { if (a.person && finish(g.sim, a.person.id)) { g.sfx('hit', 1, a); g.commit(14); } }

/** A look from close by, or from the drone, puts a face on the board. */
function look(g: Game, s: Live, a: Actor, f: File) {
  const from = g.drone.on ? g.drone : g.player, near = dist2(a.x, a.z, from.x, from.z) < (g.drone.on ? NEMESIS.near + 6 : NEMESIS.near) ** 2;
  if (!near || (!g.drone.on && (Math.abs(a.y - g.player.y) > 2 || !g.walls.clear(a.x, a.z, from.x, from.z, a.y)))) { s.seen.delete(f.who); return; }
  const t = (s.seen.get(f.who) ?? 0) + TICK; s.seen.set(f.who, t); if (t < NEMESIS.look) return;
  if (spot(g.sim, f.who, a.home)) g.hooks.toast(`A new face in the ${g.sim.factionName(f.gang)}. ${boardName(g.sim, f) === 'Name unknown' ? 'You don\'t have a name yet' : boardName(g.sim, f)}`, 'info');
}
/** Trading blows teaches the player what somebody carries and what they are good at. */
function trade(g: Game, s: Live, a: Actor, f: File) {
  const t = (s.fought.get(f.who) ?? 0) + TICK; s.fought.set(f.who, t); if (t > 1) learn(g.sim, f, 'gun'); if (t > 4) learn(g.sim, f, 'strong');
  if (f.weak !== 'coward' || a.kept === 'bolt' || a.place >= 0 || a.hp > (a.full ?? 90) * 0.45) return;
  a.mode = 'flee'; a.hold = 9; const told = learn(g.sim, f, 'weak'); if (told) g.hooks.toast(`${factText(g.sim, f, 'weak')}`, 'good');
}
/** Some of them have a friend beside them wherever they stand. */
function company(g: Game, a: Actor, f: File) {
  const key = `with${f.who}`; if (f.strong !== 'guarded' || a.home < 0 || a.mode !== 'stand' || g.crowd.list.some(b => b.kept === key)) return;
  const side = Math.cos(a.yaw), q = { x: a.x + side * 0.9, z: a.z - Math.sin(a.yaw) * 0.9 }; g.walls.resolve(q, 0.35, a.y); const b = g.crowd.goon(q.x, q.z, a.gang, a.lot); b.yaw = a.yaw; b.kept = key;
}
/** Somebody with a score to settle finds the player. */
function reckon(g: Game) {
  const x = g.sim.state.x.nemesis, p = g.player, f = x.due >= 0 ? fileOf(g.sim, x.due) : undefined, q = f && memberBy(g.sim, f.who); if (x.due < 0) return;
  if (!f || !q || f.hurt || atPeace(g.sim, f.gang)) { x.due = -1; return; }
  if (g.wanted || g.mini || g.driving || g.drone.on || g.sheltered() || g.sim.state.raid?.active || g.roomAt(p.x, p.z, p.y) || g.crowd.list.some(a => a.person?.id === f.who || (a.kind === 'goon' && a.mode === 'fight'))) return;
  const c = g.crowd.streetPoint(p.x, p.z, 22);
  for (let i = 0; i < 2; i++) { const at = { x: c.x + i, z: c.z }; g.walls.resolve(at, 0.35, 0.15); const a = g.crowd.goon(at.x, at.z, f.gang, -1); a.kept = 'hunt'; if (i) a.arms = 'bat'; else g.crowd.name(a, f.who, q.m.gun, q.m.boss); a.mode = 'fight'; }
  x.due = -1; f.grudge = 30; learn(g.sim, f, 'name'); shout(g, f);
}

export const nemesisPlay: Play = {
  step(g, dt) {
    const s = live(g); if ((s.think -= dt) > 0) return; s.think = TICK; const x = g.sim.state.x.nemesis, p = g.player; let foe: typeof x.foe = null, least = 26 * 26;
    for (const a of [...g.crowd.list]) {
      if (a.kind !== 'goon' || !a.gang || a.mode === 'down') continue; const f = fileFor(g, a), d = dist2(a.x, a.z, p.x, p.z);
      if (a.mode === 'fight' && Math.abs(a.y - p.y) < 3 && d < least) { least = d; foe = { gang: a.gang as Gang, who: f?.who ?? -1 }; }
      if (!f) continue; look(g, s, a, f); company(g, a, f); if (a.mode === 'fight' && d < 20 * 20) trade(g, s, a, f);
    }
    // Friends leave with whoever they came with.
    g.crowd.list = g.crowd.list.filter(a => !a.kept?.startsWith('with') || a.mode !== 'stand' || g.crowd.list.some(b => b.person && a.kept === `with${b.person.id}` && b.mode !== 'down'));
    x.foe = foe; reckon(g);
  },
  furn(g, f) { return f.kind === 'corkboard' ? { label: 'Look at the murder board', act: () => g.hooks.rack(f) } : null; },
  home(g) { const s = live(g); s.seen.clear(); s.fought.clear(); g.sim.state.x.nemesis.foe = null; },
};
