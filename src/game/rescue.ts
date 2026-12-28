import { visibility, weatherNow } from '../sim/weather';
/**
 * The police step in when somebody goes for the player and the player is not the one making trouble. An officer who sees or
 * hears it comes straight over; otherwise somebody in the street rings it in. The attackers run, and one who is caught is put
 * on the ground. Nobody comes for a player who has hit them, robbed them, has a weapon out or is wanted.
 */
import { POLICING, policed } from '../world/precinct';
import { dist2 } from '../core/rng';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';

export const RESCUE = {
  /** How far off an officer sees an attack, and hears a shot. */ sees: 30, hears: 45,
  /** How near somebody has to be to ring it in, and how long the call takes. */ witness: 30, call: 7,
  /** How many officers come, and how far off one can be and still be the one sent. */ send: 2, nearest: 70,
  /** This close with a clear view, and the attackers break off: for how long they run, and how long before they would start again. */ scare: 14, run: 12, cowed: 60,
  /** How close an officer has to get to take somebody down, how fast they run, and when they give up. */ grab: 1.7, speed: 5, lost: 45, patience: 30,
};
interface Live { /** Seconds until the officers who were rung are sent, or null. */ call: number | null; /** Seconds since the last blow or shot. */ quiet: number; on: { cop: Actor; t: number }[]; told: boolean }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { call: null, quiet: 99, on: [], told: false }); return s; };

/** Whether the law is on the player's side against this one. */
const unprovoked = (g: Game, a: Actor) => !g.wanted && !g.weapon && !a.wronged && a.kind !== 'cop' && a.kind !== 'guard' && a.kind !== 'security';
const attackers = (g: Game) => g.crowd.list.filter(a => a.attacked && a.mode !== 'down' && dist2(a.x, a.z, g.player.x, g.player.z) < RESCUE.lost ** 2);
/** An officer on the beat: not a sergeant, an agent or one somebody else is looking after. */
const free = (a: Actor) => a.kind === 'cop' && !a.role && !a.kept && !a.nest && a.mode !== 'down' && !a.after;
const sees = (g: Game, a: Actor, far: number) => { const p = g.player; return Math.abs(a.y - p.y) < 2 && dist2(a.x, a.z, p.x, p.z) < far * far && g.walls.clear(a.x, a.z, p.x, p.z, p.y); };

function send(g: Game) {
  const s = live(g), p = g.player; s.call = null;
  while (s.on.length < RESCUE.send) {
    const near = g.crowd.list.filter(a => free(a) && dist2(a.x, a.z, p.x, p.z) < RESCUE.nearest ** 2).sort((a, b) => dist2(a.x, a.z, p.x, p.z) - dist2(b.x, b.z, p.x, p.z))[0];
    const cop = near ?? g.crowd.patrol(); if (!cop) return;
    Object.assign(cop, { mode: 'stand', visit: null, via: null, back: false, after: cop, kept: 'rescue' }); s.on.push({ cop, t: 0 });
    if (!s.told) { s.told = true; g.sfx('siren'); g.hooks.toast('The police are coming to help you', 'good'); }
  }
}

/** Somebody has just swung or fired at the player. */
export function attacked(g: Game, a: Actor, shot: boolean) {
  if (!unprovoked(g, a)) return;
  const s = live(g); a.attacked = true; s.quiet = 0;
  if (g.crowd.list.some(c => free(c) && (sees(g, c, RESCUE.sees) || (shot && dist2(c.x, c.z, g.player.x, g.player.z) < RESCUE.hears ** 2)))) send(g);
  else if (s.call === null && !s.on.length && (shot || g.crowd.list.some(c => (c.kind === 'civ' || c.kind === 'clerk') && c !== a && c.mode !== 'down' && sees(g, c, RESCUE.witness * visibility(weatherNow(g.sim)))))) s.call = RESCUE.call * (policed(g.city, g.corner().district) ? POLICING.response : 1);
}

/** The player has gone for this one, or robbed them: whatever they do back is the player's own trouble. Their friends nearby feel the same. */
export function wrong(g: Game, a: Actor) {
  for (const b of g.crowd.list) if (b === a || (a.kind === 'goon' && b.kind === 'goon' && b.gang === a.gang && dist2(a.x, a.z, b.x, b.z) < 400)) { b.wronged = true; b.cowed = 0; }
  a.wronged = true; a.cowed = 0;
}

function release(s: Live, i: number) { const { cop } = s.on[i]; Object.assign(cop, { mode: 'walk', back: true, after: undefined, kept: undefined, block: -1, via: null, holds: undefined }); s.on.splice(i, 1); }

function step(g: Game, dt: number) {
  const s = live(g); s.quiet += dt;
  if (s.call !== null && (s.call -= dt) <= 0) { if (attackers(g).some(a => unprovoked(g, a))) send(g); else s.call = null; }
  if (!s.on.length) { if (s.call === null && s.quiet > RESCUE.patience) { s.told = false; for (const a of g.crowd.list) a.attacked = false; } return; }
  // Only the ones the player still has clean hands with.
  const foes = attackers(g).filter(a => unprovoked(g, a));
  for (let i = s.on.length - 1; i >= 0; i--) {
    const o = s.on[i], { cop } = o; o.t += dt;
    if (g.wanted || cop.mode === 'down' || !g.crowd.list.includes(cop) || !foes.length || o.t > RESCUE.patience) { release(s, i); continue; }
    const foe = foes.reduce((m, a) => (dist2(cop.x, cop.z, a.x, a.z) < dist2(cop.x, cop.z, m.x, m.z) ? a : m));
    cop.after = foe; cop.mode = 'stand'; cop.rest = NaN;
    const d = Math.sqrt(dist2(cop.x, cop.z, foe.x, foe.z)), clear = Math.abs(cop.y - foe.y) < 1.6 && g.walls.clear(cop.x, cop.z, foe.x, foe.z, cop.y);
    if (clear && d < RESCUE.scare) for (const a of foes) if (!a.cowed && dist2(cop.x, cop.z, a.x, a.z) < RESCUE.scare ** 2) {
      Object.assign(a, { mode: 'flee', hold: RESCUE.run, cowed: RESCUE.cowed, windup: 0, armed: false, temper: undefined });
      g.hooks.toast('“Police! Break it up!” They run for it', 'good');
    }
    if (clear && d < RESCUE.grab) {
      cop.swing = 2; g.sfx('punch', 0.7, foe);
      // Held, not hurt: no gang loses a corner or a member over it.
      Object.assign(foe, { mode: 'down', timer: 40, swing: 0, windup: 0, armed: false, holds: undefined, attacked: false });
      g.hooks.toast(`The police put ${foe.person?.met ? foe.person.first : 'one of them'} on the ground`, 'good');
    } else if (!cop.stairs) g.crowd.travel(cop, foe, RESCUE.speed, dt);
    else g.crowd.travel(cop, { x: foe.x, y: foe.y, z: foe.z }, RESCUE.speed, dt);
  }
}

export const rescuePlay: Play = { step, home: g => { games.delete(g); } };
