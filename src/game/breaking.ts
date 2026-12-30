import { dist2 } from '../core/rng';
import type { Breakable } from '../interiors/build';
import { WEAPONS, carriedLongGun, inSlot, isLongGun } from '../sim/arms';
import { BREAKING, damage, smashableFurn, stageOf, type SiteKind } from '../sim/breaking';
import { FURN, ITEMS } from '../sim/data';
import { inTheOpen } from '../sim/dolly';
import { contraband } from '../sim/laws';
import { policeResponse, type ResponseMod } from '../sim/dispatch';
import { maskBonus } from '../sim/needs';
import { checkPrincipleOffense } from '../sim/gangops';
import { cutBuildingPower, leavePrint, noteMajorIncident, wipeBackroomDvr } from '../sim/infra';
import { bustText, checkBusts } from '../sim/bust';
import { lotFrame, lotOf, lotPoint } from '../world/city';
import { placeY } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Marker } from './markers';
import type { Game } from './game';
import { puff } from './juice';

/**
 * Hitting things that can be broken, with fists, a weapon or a bullet. It works on anything with a box round it and a
 * site in src/sim/breaking.ts: what is in buildings comes from the interiors, the rest from `Play.breakables`.
 */
export type Hittable = Pick<Breakable, 'site' | 'id' | 'i' | 'x0' | 'y0' | 'z0' | 'x1' | 'y1' | 'z1'>;

export const SMASH = {
  /** Seconds it takes somebody to get the police on the line, and how far off the player has to be by then to be missed. */ call: 25, gone: 45,
  /** How near a job's shop has to be before its equipment is pointed out. */ near: 35,
};
/** Somebody who saw it is ringing it in: seconds left, and where it happened. */
const calls = new WeakMap<Game, { t: number; total: number; mods: ResponseMod[]; x: number; z: number }>();
/** Per-game street contraband tracking: line-of-sight memory for ditching, and patrol sweep tick. */
const streetMem = new WeakMap<Game, { sawCarry: number; tick: number; lastCount: number }>();
const mem = (g: Game) => { let m = streetMem.get(g); if (!m) streetMem.set(g, (m = { sawCarry: 0, tick: 0, lastCount: g.sim.state.crates.length })); return m; };
export const callingIn = (g: Game) => calls.get(g)?.t ?? null;
export function breakingDispatch(g: Game) {
  const c = calls.get(g);
  if (!c || c.t <= 0) return null;
  return { label: 'POLICE DISPATCH · DISTURBANCE', sub: 'Finish up and get clear of the block', left: c.t, total: c.total, mods: c.mods };
}
export function ring(g: Game, at: { x: number; z: number }) {
  if (calls.has(g)) return;
  const r = policeResponse(g.sim, g.corner().district, SMASH.call), mb = maskBonus(g.sim);
  calls.set(g, { t: r.seconds, total: r.seconds, mods: r.mods, x: at.x, z: at.z }); g.sfx('alert'); g.hooks.toast(`Somebody is calling the police. Finish up and get out${mb.name ? ` (${mb.name} buys extra time)` : ''}`, 'bad');
}
function streetContraband(g: Game, dt: number) {
  const m = mem(g), p = g.player, s = g.sim.state;
  const outdoors = !g.roomAt(p.x, p.z, p.y);
  // Carrying a long gun (shotgun, SMG, rifle, carbine) on foot outdoors is visible even when slung/holstered — stash it in a car trunk or safehouse rack to walk clean.
  if (outdoors && !g.driving) {
    const drawnGun = g.weapon === 2 ? inSlot(g.sim, 2) : null;
    const visibleLong = isLongGun(drawnGun) ? drawnGun! : carriedLongGun(g.sim);
    if (visibleLong) {
      const drawn = visibleLong === drawnGun;
      const copR = drawn ? 26 : 18;
      const civR = drawn ? 12 : 8;
      if (!g.wanted) {
        const spotCop = g.crowd.list.find(a => a.kind === 'cop' && !a.role && a.mode !== 'down' && Math.abs(a.y - p.y) < 2 && dist2(a.x, a.z, p.x, p.z) < copR ** 2 && g.walls.clear(a.x, a.z, p.x, p.z, p.y));
        if (spotCop) {
          g.hooks.toast(drawn
            ? `An officer spotted your ${WEAPONS[visibleLong].name.toLowerCase()} in the open!`
            : `An officer spotted the ${WEAPONS[visibleLong].name.toLowerCase()} slung on you! Keep long guns in your trunk or safehouse.`, 'bad');
          g.sim.crime(g.corner().district, 8);
          g.setWanted(1);
        }
      }
      for (const a of g.crowd.list) {
        if (a.kind !== 'civ' || a.mode === 'down' || a.mode === 'flee') continue;
        if (Math.abs(a.y - p.y) < 2 && dist2(a.x, a.z, p.x, p.z) < civR ** 2 && g.walls.clear(a.x, a.z, p.x, p.z, p.y)) {
          a.mode = 'flee'; a.hold = 6;
        }
      }
    }
  }
  const open = inTheOpen(g.sim);
  const holdingHot = open.some(h => h.item && !h.covered && contraband(g.sim, h.item));
  const holdingUncoveredGuns = open.some(h => h.item === 'guns' && !h.covered);
  const holdingCovered = !holdingHot && open.some(h => h.item && h.covered && contraband(g.sim, h.item));
  const copSeesPlayer = outdoors && g.crowd.list.some(a => a.kind === 'cop' && !a.role && a.mode !== 'down' && Math.abs(a.y - p.y) < 2 && dist2(a.x, a.z, p.x, p.z) < 22 ** 2 && g.walls.clear(a.x, a.z, p.x, p.z, p.y));
  const copClose = holdingCovered && outdoors && g.crowd.list.some(a => a.kind === 'cop' && !a.role && a.mode !== 'down' && Math.abs(a.y - p.y) < 2 && dist2(a.x, a.z, p.x, p.z) < 5.5 ** 2 && g.walls.clear(a.x, a.z, p.x, p.z, p.y));
  if (holdingUncoveredGuns && copSeesPlayer && !g.wanted) {
    g.hooks.toast('An officer spotted an uncovered crate of handguns!', 'bad');
    g.sim.crime(g.corner().district, 10);
    g.setWanted(1);
  }
  if (holdingHot && copSeesPlayer) m.sawCarry = 4;
  else if (copClose && Math.random() < dt * 0.16) { m.sawCarry = 3; g.hooks.toast('An officer is eyeing your covered crate closely...', 'bad'); }
  else m.sawCarry = Math.max(0, m.sawCarry - dt);
  // If the player just dropped a contraband crate while a cop had eyes on them carrying it, they saw you ditch it.
  if (s.crates.length > m.lastCount && m.sawCarry > 0 && !g.wanted) {
    const newest = s.crates[s.crates.length - 1];
    if (newest?.item && !newest.covered && contraband(g.sim, newest.item) && dist2(newest.x, newest.z, p.x, p.z) < 9) {
      m.sawCarry = 0;
      g.hooks.toast('An officer saw you ditching contraband!', 'bad');
      g.setWanted(1);
    }
  }
  m.lastCount = s.crates.length;
  // Once per second: patrol cops confiscate unattended loose contraband crates outdoors without blaming the player.
  if ((m.tick -= dt) > 0) return;
  m.tick = 1;
  for (let i = s.crates.length - 1; i >= 0; i--) {
    const c = s.crates[i];
    if (c.on !== undefined || !c.item || !contraband(g.sim, c.item) || g.roomAt(c.x, c.z, c.y)) continue;
    const spotR = c.covered ? 5 : 14;
    const cop = g.crowd.list.find(a => a.kind === 'cop' && a.mode !== 'down' && Math.abs(a.y - c.y) < 2 && dist2(a.x, a.z, c.x, c.z) < spotR ** 2 && g.walls.clear(a.x, a.z, c.x, c.z, c.y + 0.4));
    if (!cop) continue;
    if (c.covered && Math.random() > 0.22) continue;
    s.crates.splice(i, 1);
    m.lastCount = s.crates.length;
    cop.mode = 'stand'; cop.hold = 12;
    const d = g.city.corners[g.city.corners.reduce((best, k, idx) => (dist2(k.x, k.z, c.x, c.z) < dist2(g.city.corners[best].x, g.city.corners[best].z, c.x, c.z) ? idx : best), 0)].district;
    const isGuns = c.item === 'guns';
    g.sim.crime(d, isGuns ? 12 : 6);
    // Repeated contraband found right outside a player-owned building raises Fed attention on the pattern; loose guns draw double Fed weight.
    const nearOwn = s.biz.some(b => { if (b.faction !== 0) return false; const q = lotPoint(g.city.lots[lotOf(b.lot)], 0); return dist2(q.x, q.z, c.x, c.z) < 18 ** 2; });
    const fedWeight = isGuns ? (nearOwn ? Math.ceil(c.n * 2.5) : c.n * 2) : (nearOwn ? Math.ceil(c.n * 1.5) : c.n);
    noteMajorIncident(g.sim, 'contraband', fedWeight);
    g.sfx('pickup', 0.4);
    g.hooks.toast(`Police confiscated an unattended crate of ${ITEMS[c.item].name.toLowerCase()} in the street`, 'bad');
  }
}
function onTheLine(g: Game, dt: number) {
  streetContraband(g, dt);
  const c = calls.get(g); if (!c) return;
  if (g.wanted) { calls.delete(g); return; }
  if ((c.t -= dt) > 0) return; calls.delete(g);
  if (dist2(c.x, c.z, g.player.x, g.player.z) > SMASH.gone ** 2) g.hooks.toast('You were gone before anybody got here', 'good'); else g.setWanted(1);
}

/** How far along a line, in units of its direction, it enters a box. -1 if it misses. */
export function enters(q: Hittable, x: number, y: number, z: number, dx: number, dy: number, dz: number): number {
  const from = [x, y, z], by = [dx, dy, dz], lo = [q.x0, q.y0, q.z0], hi = [q.x1, q.y1, q.z1];
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(by[i]) < 1e-9) { if (from[i] < lo[i] || from[i] > hi[i]) return -1; continue; }
    const a = (lo[i] - from[i]) / by[i], b = (hi[i] - from[i]) / by[i];
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); if (t0 > t1) return -1;
  }
  return t0;
}
function nearest(list: Hittable[], x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number) {
  let best: Hittable | null = null, t = max;
  for (const q of list) { const k = enters(q, x, y, z, dx, dy, dz); if (k >= 0 && k < t) { t = k; best = q; } }
  return best && { q: best, t };
}
/** The first thing in the way of a round's step, as a share of the step. It is solid too, so where the walls stopped the round is its own face. */
export const inTheWay = (g: Game, x: number, y: number, z: number, sx: number, sy: number, sz: number, stop: number) => nearest(g.hittable(), x, y, z, sx, sy, sz, stop + 0.05 / (Math.hypot(sx, sy, sz) || 1));
/** A swing from the player's eye that hit nobody. True if it landed on something. */
export function swingAt(g: Game, reach: number, amount: number, x: number, y: number, z: number, dx: number, dy: number, dz: number): boolean {
  const hit = nearest(g.hittable(), x, y, z, dx, dy, dz, Math.max(reach, 2.2));
  // A counter or a wall in front of it stops the swing first.
  if (!hit || g.walls.ray(x, y, z, dx, dy, dz, hit.t + 0.2) < hit.t - 0.1) return false;
  return strike(g, hit.q, amount);
}

/** Damage done by the player, and everything that follows at street level. False if there was nothing left to hurt. */
export function strike(g: Game, q: Hittable, amount: number): boolean {
  const at = { x: (q.x0 + q.x1) / 2, y: q.y0 + (q.y1 - q.y0) * 0.7, z: (q.z0 + q.z1) / 2 };
  if ((q.site as string) === 'breaker') {
    cutBuildingPower(g.sim, q.id, true);
    leavePrint(g.sim, q.id, { x: at.x, y: g.player.y, z: at.z });
    puff(g, at, 'spark');
    g.sfx('crash', 0.9, at);
    ring(g, at);
    g.hooks.toast('Main breaker smashed! Power is out across the building (loud).', 'bad');
    return true;
  }
  if ((q.site as string) === 'dvr') {
    const had = wipeBackroomDvr(g.sim, q.id, true);
    leavePrint(g.sim, q.id, { x: at.x, y: g.player.y, z: at.z });
    puff(g, at, 'spark');
    g.sfx('crash', 0.9, at);
    ring(g, at);
    g.hooks.toast(had ? 'Backroom DVR smashed! Security footage destroyed (loud).' : 'Backroom DVR smashed! Cameras here won\'t log footage.', 'bad');
    return true;
  }
  const ownCrate = q.site === 'crate' && g.sim.state.crates.find(c => c.id === q.id)?.fromShop === undefined;
  const ownFurn = q.site === 'furn' && g.sim.bizAt(g.sim.state.furn.find(f => f.id === q.id)?.lot ?? -1)?.faction === 0;
  const blow = damage(g.sim, q.site as SiteKind, q.id, q.i, amount, 'player'); if (!blow) return false;
  if (q.site === 'furn' && blow.destroyed) g.syncRooms(true);
  const fx = q.site === 'crate' ? 'paper' : 'spark';
  puff(g, at, fx);
  if (blow.destroyed) { g.sfx('crash', 0.8, at); if (q.site !== 'crate') g.sfx('glass', 0.8, at); } else g.sfx('hit', 0.9, at);
  // Police hear of the first blow somewhere and of each thing finished off, if anybody saw it (never for smashing your own stuff).
  if (!ownCrate && !ownFurn) {
    if (blow.first) {
      g.commit(BREAKING.crime, undefined, () => ring(g, at));
      for (const a of g.crowd.list) if (a.kind === 'civ' && a.mode === 'walk' && dist2(a.x, a.z, at.x, at.z) < 100) { a.mode = 'flee'; a.hold = 6; }
    } else if (blow.destroyed) g.commit(BREAKING.more, undefined, () => ring(g, at));
  }
  if (blow.destroyed) {
    if (!ownCrate && !ownFurn) {
      noteMajorIncident(g.sim, 'damage', q.site === 'furn' ? 2 : 1, q.id);
      if (q.site === 'shop') {
        const d = g.sim.district(q.id), c = q.id < 1000 ? g.city.lots[q.id].corner : -1;
        checkPrincipleOffense(g.sim, d, c, 'wreck_shop');
      }
    }
    g.body.kick(0.03); puff(g, { x: at.x, y: q.y0 + 0.2, z: at.z }, fx);
    g.hooks.toast(q.site === 'crate' ? `Smashed the ${blow.piece.name}` : `You wrecked the ${blow.piece.name}`, blow.all ? 'good' : 'info');
    for (const j of checkBusts(g.sim)) g.hooks.toast(bustText(g.sim, j), 'good');
  }
  return true;
}
/** Somebody got hurt in a place the player was paid to smash up, not to hurt anybody in. */
export function hurtInShop(g: Game, a: Actor) {
  const open = g.sim.state.x.bust.jobs.filter(j => !j.done); if (!open.length || a.kind === 'cop') return;
  const here = g.roomAt(a.x, a.z, a.y);
  for (const j of open) if (here?.building === lotOf(j.lot)) j.hurt = true;
}

/** An arrow over each thing a job wants wrecked, once the player is close. From farther off, one marker on the door. */
function bustMarkers(g: Game): Marker[] {
  const jobs = g.sim.state.x.bust.jobs; if (!jobs.length) return [];
  const p = g.player, pieces = g.hittable(), out: Marker[] = [];
  for (const j of jobs) {
    const at = lotPoint(g.city.lots[lotOf(j.done ? g.sim.state.people[j.giver].lot : j.lot)], 0);
    const site = j.kind === 'club' ? 'club' : 'shop';
    const left = j.done || dist2(at.x, at.z, p.x, p.z) > SMASH.near ** 2 ? [] : pieces.filter(q => q.site === site && q.id === j.lot && stageOf(g.sim, site, q.id, q.i) < 2);
    // A piece can have more than one box; one arrow each, over the highest.
    const tops = new Map<number, Hittable>(); for (const q of left) if (!tops.has(q.i) || q.y1 > tops.get(q.i)!.y1) tops.set(q.i, q);
    if (tops.size) for (const q of tops.values()) out.push({ x: (q.x0 + q.x1) / 2, y: q.y1, z: (q.z0 + q.z1) / 2, kind: 'smash' });
    else out.push({ x: at.x, y: 2.2, z: at.z, kind: j.done ? 'drop' : 'mark' });
  }
  return out;
}
function crateAndFurnBoxes(g: Game): Hittable[] {
  const p = g.player, out: Hittable[] = [];
  for (const c of g.sim.state.crates) {
    if (c.item === 'cash' || c.on !== undefined) continue;
    if (Math.abs(c.y - p.y) > 3 || dist2(c.x, c.z, p.x, p.z) > 25 ** 2) continue;
    out.push({ site: 'crate', id: c.id, i: 0, x0: c.x - 0.34, y0: c.y - 0.15, z0: c.z - 0.34, x1: c.x + 0.34, y1: c.y + 0.45, z1: c.z + 0.34 });
  }
  for (const f of g.sim.state.furn) {
    if (!smashableFurn(f.kind)) continue;
    const spec = FURN[f.kind], y = placeY(g.city, f.lot);
    if (Math.abs(y - p.y) > 3.5) continue;
    const fr = lotFrame(g.city.lots[lotOf(f.lot)]), [w, d] = f.rot % 2 ? [spec.d, spec.w] : [spec.w, spec.d];
    const [ax, az] = fr.at(f.u - w / 2, f.v - d / 2), [bx, bz] = fr.at(f.u + w / 2, f.v + d / 2);
    const cx = (ax + bx) / 2, cz = (az + bz) / 2;
    if (dist2(cx, cz, p.x, p.z) > 25 ** 2) continue;
    out.push({ site: 'furn', id: f.id, i: 0, x0: Math.min(ax, bx), y0: y, z0: Math.min(az, bz), x1: Math.max(ax, bx), y1: y + spec.h, z1: Math.max(az, bz) });
  }
  return out;
}
export const breakingPlay: Play = { step: onTheLine, home: g => { calls.delete(g); }, markers: bustMarkers, breakables: crateAndFurnBoxes };
