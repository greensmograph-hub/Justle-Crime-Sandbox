import { dist2 } from '../core/rng';
import { tillOf, waiting } from '../sim/fronts';
import { accounts } from '../sim/lease';
import { untouched } from '../sim/smuggling';
import { lotOf } from '../world/city';
import { doorOf } from '../sim/missions';
import { meetY } from '../sim/sitdown';
import { envelopeSpot } from './fronts';
import type { Game } from './game';
import { servicePoint } from './missions';
import { fixSpot } from './owners';

/**
 * A floating marker over somewhere the player has something to do: `y` is what it hangs above. src/render/markers.ts draws them.
 * A feature with tasks of its own lists them in `markers` on its Play, or is added to `tasks` below.
 * `markers` in features.ts puts them together.
 */
export interface Marker { x: number; y: number; z: number; kind: 'pickup' | 'drop' | 'meet' | 'danger' | 'mark' | 'smash' }
type At = { x: number; y: number; z: number };
export const MARKS = { /** Money waiting in envelopes is only marked from this near, in meters. */ envelopes: 60, /** The least in an envelope that is worth a marker. */ worth: 20 };

export const inside = (g: Game, place: number) => { const p = g.player; return g.roomAt(p.x, p.z, p.y)?.building === lotOf(place); };
export const doorway = (g: Game, lot: number): At => ({ ...doorOf(g.sim, lot), y: 2.2 });
/** Business at a shop: its door from the street, and whoever is at the counter once inside. */
export function counter(g: Game, lot: number): At {
  const clerk = inside(g, lot) ? g.crowd.list.find(a => a.kind === 'clerk' && a.lot === lot && a.mode !== 'down') : undefined;
  return clerk ? { x: clerk.x, y: clerk.y + 2, z: clerk.z } : doorway(g, lot);
}

/** Everything that is not some feature's own business. */
export function tasks(g: Game): Marker[] {
  const { sim } = g, s = sim.state, x = s.x, out: Marker[] = [], add = (at: At, kind: Marker['kind']) => out.push({ x: at.x, y: at.y, z: at.z, kind });
  // Small jobs: where to take it or collect, and back to whoever asked once you have what they want.
  for (const j of s.jobs) {
    if (j.done) continue;
    if (j.kind === 'fetch') { if (sim.carrying(j.item) >= j.n) add(counter(g, j.target), 'drop'); }
    else if (j.kind === 'errand' || j.kind === 'scout') add(counter(g, j.got ? s.people[j.giver].lot : j.target), j.got ? 'drop' : 'pickup');
    else if (j.kind === 'fix') add(inside(g, j.target) ? { ...fixSpot(g, j), y: fixSpot(g, j).y + 0.65 } : doorway(g, j.target), 'pickup');
    else add(counter(g, j.target), j.kind === 'collect' || j.kind === 'warn' ? 'pickup' : 'drop');
  }
  // Bigger jobs that end with whoever asked. Parcels are marked in stash.ts.
  for (const j of x.missions.jobs) {
    const lot = s.people[j.giver].lot;
    if (j.ready) add(counter(g, lot), 'meet'); else if (j.kind === 'stock' || j.kind === 'money' || j.kind === 'car') add(counter(g, lot), 'drop'); else if (j.kind === 'guard') add(doorway(g, lot), 'danger');
  }
  if (x.missions.party?.going && !inside(g, x.missions.party.place)) add(doorway(g, x.missions.party.place), 'meet');
  for (const h of x.missions.hotels) if (h.deal && h.deal.got < h.deal.n) add({ ...servicePoint(g, h.lot), y: 2.2 }, 'drop');
  if (s.raid) add(doorway(g, s.raid.biz), 'danger');
  // A place chained up over unpaid bills, until it is emptied.
  for (const { place, account } of accounts(sim)) if (account.out !== undefined && !inside(g, place)) add(doorway(g, lotOf(place)), 'danger');
  // A sit-down: the door from outside, the table once in.
  const t = x.rivals.talk ?? x.rise.talk;
  if (t && !t.met) { const y = meetY(sim, t); add(t.place < 0 ? { x: t.x, y: 1.6, z: t.z } : inside(g, t.place) ? { x: t.x, y: (y ?? 0) + 1.6, z: t.z } : doorway(g, t.place), 'meet'); }
  // Crates that were dropped off for the player and have not been moved, and what has landed by train or boat.
  for (const c of s.crates) if (c.drop && dist2(c.x, c.z, c.drop.x, c.drop.z) < 1) add({ x: c.x, y: c.y + 0.9, z: c.z }, 'pickup');
  for (const h of x.smuggling.ships) { const c = h.until > sim.now() ? untouched(sim, h)[0] : undefined; if (c) add({ x: c.x, y: c.y + 0.9, z: c.z }, 'pickup'); }
  // Envelopes, when passing: the ones on the map, so money worth having or a shop that has not paid.
  for (const lot of waiting(sim)) {
    const n = tillOf(sim, lot), door = doorOf(sim, lot); if (n >= 0 && n < MARKS.worth) continue; if (dist2(door.x, door.z, g.player.x, g.player.z) > MARKS.envelopes ** 2) continue;
    const e = inside(g, lot) ? envelopeSpot(g, lot) : null; add(e ? { x: e.x, y: e.y + 0.6, z: e.z } : doorway(g, lot), n < 0 ? 'danger' : 'pickup');
  }
  return out;
}
