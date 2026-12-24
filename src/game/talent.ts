import { punchBag } from '../sim/needs';
import { HANG_PLACES } from '../render/hangout';
import type { HangKind } from '../sim/data';
import { inUse, prospectOf, spotAt, spotLots, waitingAt, whyClosed, VENUE, type Venue } from '../sim/talent';
import type { Play } from './features';
import type { Game } from './game';
import { floorOf, seat, seated, type Seat, type Seated } from './seating';

/** The people at the player's own pool tables and machines: whoever is looking for work, and the rest who just play. */
interface Room extends Seated { clock: number }
const rooms = new WeakMap<Game, Room>();

function fill(g: Game, h: Room, passed: number) {
  const { sim } = g, wanted = new Map<string, Seat>(), loaded = new Set<number>();
  for (const v of ['hall', 'den'] as Venue[]) for (const lot of spotLots(sim, v)) {
    const on = floorOf(g, h, lot); if (!on) continue;
    loaded.add(lot); if (whyClosed(sim, lot, v)) continue;
    const { nest, fresh } = on, looking = waitingAt(sim, lot, v).map(p => p.who); let { room } = on, left = Math.max(spotAt(sim, lot, v).crowd, looking.length);
    for (const f of inUse(sim, lot, v)) HANG_PLACES[f.kind as HangKind].forEach((s, i) => { if (left < 1 || room < 1) return; left--; room--; wanted.set(`${f.id}:${i}`, { f, s, who: looking.shift() ?? -1, role: 'gambler', nest, fresh }); });
  }
  seat(g, h, wanted, loaded, passed);
  for (const a of h.people.values()) a.title = a.person && prospectOf(sim, a.person.id) ? `${sim.name(a.person)}, looking for work` : undefined;
}
/** A punch or a swing that met nobody: true if it met a punching bag of the player's instead. */
export function hitBag(g: Game, reach: number): boolean {
  const p = g.player, dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw), tall = Math.tan(p.pitch), eye = p.y + g.body.eye;
  for (const f of g.sim.state.furn) {
    if (f.kind !== 'punchbag') continue;
    const q = g.furnPoint(f), t = (q.x - p.x) * dx + (q.z - p.z) * dz, h = eye + tall * t - q.y;
    if (t <= 0 || t > reach || Math.hypot(p.x + dx * t - q.x, p.z + dz * t - q.z) > 0.5 || h < 0.55 || h > 2) continue;
    g.sfx('hit', 0.6); g.body.kick(0.03); g.say(punchBag(g.sim)); return true;
  }
  return false;
}
export const talentPlay: Play = {
  step(g, dt) {
    let h = rooms.get(g); if (!h) rooms.set(g, (h = { ...seated(), clock: 0 }));
    if ((h.clock += dt) < 0.4) return; const passed = h.clock; h.clock = 0;
    if (h.people.size || Object.keys(g.sim.state.x.talent.spots).length) fill(g, h, passed);
  },
  person(g, a) { return a.person && prospectOf(g.sim, a.person.id) ? { label: 'Size them up', act: () => g.hooks.talk(a) } : null; },
  furn(g, f) {
    const hang = f.kind in HANG_PLACES, { sim } = g; if (!hang || sim.bizAt(f.lot)?.status !== 'owned') return null;
    const v: Venue = f.kind === 'pooltable' || f.kind === 'punchbag' ? 'hall' : 'den', why = whyClosed(sim, f.lot, v), n = waitingAt(sim, f.lot, v).length;
    return { label: `${f.kind === 'punchbag' ? 'Click to punch · ' : ''}Your ${VENUE[v]}${n ? `, ${n} looking for work` : why ? `. ${why}` : ''}`, act: () => g.hooks.rack(f) };
  },
};
