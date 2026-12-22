import { HEIST } from '../sim/data';
import { money, type Result } from '../sim/sim';
import { me, piece } from '../sim/needs';
import { CURB, lotFrame, type Lot } from '../world/city';
import { tellerDrawers } from '../world/interior';
import type { Actor } from './actors';
import type { Game } from './game';
import { alarm, guardOf, setOn } from './heist';

/**
 * A bank guard and somebody on the wrong side of the counter. The guard walks over and asks them to leave, and what
 * happens next depends on the answer. Nothing is reported unless it goes as far as the guard drawing.
 */
export type Answer = 'leave' | 'bluff' | 'bribe' | 'refuse';
/** Staff side starts this far past where the drawers are. */
export const COUNTER_GAP = 0.1;
export const counterLine = (l: Lot) => tellerDrawers(l)[0].v + COUNTER_GAP;
interface Talk { lot: number; /** Seconds until something happens. */ t: number; /** 0 walking over, 1 waiting on an answer or on them leaving, 2 last warning. */ stage: 0 | 1 | 2; asked: number; /** Looking the other way. */ calm: number; /** Seconds back on the public side. */ out: number; home: { x: number; z: number; yaw: number } }
const talks = new WeakMap<Game, Talk>();
/** What the guard is up to with the player, if anything. */
export const talking = (g: Game) => talks.get(g) ?? null;

/** Whether the player is behind a bank's counter where the guard would mind. Crouching keeps them out of sight below it. */
function trespassing(g: Game, l: Lot, inside: boolean) {
  if (!inside || g.body.crouched || g.sim.bizAt(l.id)!.faction === 0) return false;
  const h = g.sim.state.x.heist; if (h.at === l.id && (h.police !== null || h.stormed || h.open)) return false;
  const f = lotFrame(l), [ox, oz] = f.at(0, 0), p = g.player;
  return (p.x - ox) * f.nx + (p.z - oz) * f.nz > counterLine(l);
}
function walk(a: Actor, x: number, z: number, dt: number): boolean {
  const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz); if (d < 0.08) return true;
  const k = Math.min(1, (1.9 * dt) / d); a.x += dx * k; a.z += dz * k; a.yaw = a.rest = Math.atan2(-dx, -dz); a.walk += dt * 6; return false;
}
export function confront(g: Game, l: Lot, a: Actor, dt: number, inside: boolean) {
  let t = talks.get(g); if (t && t.lot !== l.id) return;
  if (a.mode === 'fight' || a.mode === 'down') { talks.delete(g); return; }
  const there = trespassing(g, l, inside), p = g.player, f = lotFrame(l);
  if (!t) { if (!there || g.weapon) return; talks.set(g, t = { lot: l.id, t: 0, stage: 0, asked: 0, calm: 0, out: 0, home: { x: a.x, z: a.z, yaw: a.yaw } }); g.hooks.toast('"Hey. That side is staff only."', 'bad'); }
  t.calm = Math.max(0, t.calm - dt);
  if (!there) {
    if ((t.out += dt) < 2) return;
    // Back to the post, and then nothing happened.
    if (walk(a, t.home.x, t.home.z, dt) && t.calm <= 0) { a.yaw = a.rest = t.home.yaw; talks.delete(g); }
    return;
  }
  t.out = 0; a.y = CURB;
  const [ox, oz] = f.at(0, 0), u = (p.x - ox) * f.rx + (p.z - oz) * f.rz, [x, z] = f.at(Math.max(1.6, Math.min(f.w - 0.8, u)), counterLine(l) - 1.25);
  const arrived = walk(a, x, z, dt); if (arrived) a.yaw = a.rest = Math.atan2(-(p.x - a.x), -(p.z - a.z));
  if (t.calm > 0) return;
  if (t.stage === 0) { if (arrived) { t.stage = 1; t.asked++; t.t = 8; g.hooks.guard(l.id); } return; }
  if ((t.t -= dt) > 0) return;
  if (t.stage === 1) {
    // Asked once already: a second time round, or the last warning.
    if (t.asked < 2) { t.stage = 0; return; }
    t.stage = 2; t.t = 4; g.sfx('deny'); g.hooks.toast('"Last warning. Out. Now."', 'bad'); return;
  }
  talks.delete(g); setOn(g, l); alarm(g, l); g.commit(6);
}
/** How likely the guard is to swallow a story. Good clothes help. */
export function bluffChance(g: Game) { const w = me(g.sim).worn; return Math.min(0.85, 0.35 + (w.top === 'suit' ? 0.4 : piece(w.top ?? 'tee').cost / 2000)); }
export function answer(g: Game, l: Lot, what: Answer): Result {
  const t = talks.get(g), { sim } = g; if (!t || t.lot !== l.id || !guardOf(g, l)) return { ok: false, text: 'The guard has moved on.' };
  t.stage = 1;
  const last = () => { t.asked = 2; t.stage = 2; t.t = 6; };
  if (what === 'leave') { t.t = 10; t.asked = Math.max(t.asked, 1); return { ok: true, text: '"Good. Off you go."' }; }
  if (what === 'refuse') { t.asked = 2; t.t = 3; return { ok: false, text: '"Is that right?" Their hand goes to the holster.' }; }
  if (what === 'bluff') {
    if (sim.rng.chance(bluffChance(g))) { t.calm = 25; return { ok: true, text: '"Restroom\'s not back there. Be quick about it."' }; }
    last(); return { ok: false, text: '"Sure it is. Out, before I make you."' };
  }
  if (sim.state.dirty < HEIST.bribe) return { ok: false, text: `You don't have ${money(HEIST.bribe)} on you.` };
  // Guards at poor banks are paid worse.
  if (sim.rng.chance(0.85 - (l.wealth ?? 1) * 0.2)) { sim.state.dirty -= HEIST.bribe; t.calm = 60; return { ok: true, text: '"I didn\'t see anybody." You have about a minute.' }; }
  last(); return { ok: false, text: '"Keep your money. Out."' };
}
