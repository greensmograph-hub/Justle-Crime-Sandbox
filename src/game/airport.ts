import { dist2 } from '../core/rng';
import { checkGuns, filmed, returnGuns, screen } from '../sim/airport';
import { inStrip, type Airport } from '../world/airport';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { unseen } from './schedule';

/** The airfield in the world: who stands where, and what happens at the fence. */
export type Staff = 'clerk' | 'security' | 'handler' | 'freight' | 'pilot';
const TITLES: Record<Staff, string> = { clerk: 'the ticket clerk', security: 'airport security', handler: 'the baggage handler', freight: 'the freight agent', pilot: 'the pilot' };
const NEAR = 70;
interface Live { airside: boolean | null; at: { x: number; z: number }; clock: number; people: Map<Staff, Actor> }
const games = new WeakMap<Game, Live>(), posts = new WeakMap<Actor, Staff>();
export const staffOf = (a: Actor) => posts.get(a) ?? null;
export const airfieldOf = (g: Game): Airport | undefined => g.city.country?.airport;
/** Anywhere on the airfield's block, where the cameras can see. */
export function onField(g: Game, x: number, z: number) { const a = airfieldOf(g); return !!a && inStrip(g.city.blocks[a.block], x, z); }

function fill(g: Game, s: Live, a: Airport) {
  const p = g.player;
  for (const k of Object.keys(TITLES) as Staff[]) {
    const q = a.spots[k], near = dist2(q.x, q.z, p.x, p.z) < NEAR * NEAR; let who = s.people.get(k);
    if (who && !g.crowd.list.includes(who)) { s.people.delete(k); who = undefined; }
    if (who) { if (!near && unseen(g, who)) { g.crowd.list = g.crowd.list.filter(b => b !== who); s.people.delete(k); } continue; }
    if (!near) continue;
    who = g.crowd.make(k === 'security' ? 'cop' : 'civ', q.x, q.z, null);
    Object.assign(who, { look: (g.city.seed + 200 + k.length * 7) >>> 0, yaw: 0, rest: 0, title: TITLES[k], kept: 'airport' }); posts.set(who, k); s.people.set(k, who);
  }
}

/** Somebody has gone from one side of the fence to the other. Through the gate they are screened. Any other way raises the alarm. */
function cross(g: Game, a: Airport, inside: boolean, from: { x: number; z: number }) {
  const { sim, player: p } = g, gate = { x0: a.gate.x0 - 1, x1: a.gate.x1 + 1, z0: a.gate.z0 - 3, z1: a.gate.z1 + 3 }, through = inStrip(gate, from.x, from.z) && inStrip(gate, p.x, p.z);
  if (!inside) { if (returnGuns(sim)) g.hooks.toast('Security hands your guns back', 'good'); return; }
  if (!through || g.driving) { g.hooks.toast('Alarm: somebody is airside who did not come through security', 'bad'); filmed(sim, 'Cameras caught you airside'); g.setWanted(2); return; }
  if (checkGuns(sim)) g.hooks.toast('No guns past security. They are kept at the gate until you leave', 'info');
  const took = screen(sim); if (took !== null) { g.hooks.toast(`Security found ${took} illegal items in your things`, 'bad'); g.setWanted(1); }
}

export const airportPlay: Play = {
  step(g, dt) {
    const a = airfieldOf(g); if (!a) return;
    const at = g.driving ?? g.player, inside = inStrip(a.airside, at.x, at.z);
    let s = games.get(g); if (!s) games.set(g, s = { airside: null, at: { x: at.x, z: at.z }, clock: 0, people: new Map() });
    // Loaded or sent straight there: nothing was crossed.
    if (s.airside !== inside) { if (s.airside !== null && dist2(at.x, at.z, s.at.x, s.at.z) < 100) cross(g, a, inside, s.at); else if (!inside) returnGuns(g.sim); s.airside = inside; }
    s.at.x = at.x; s.at.z = at.z;
    if ((s.clock -= dt) > 0) return; s.clock = 0.5; fill(g, s, a);
  },
  crime(g, severity) { if (severity > 0 && onField(g, g.player.x, g.player.z)) { filmed(g.sim, 'Cameras at the airfield'); g.setWanted(2); } },
};
