import type { Hum } from '../audio';
import type { FurnKind } from '../sim/data';
import type { Furn } from '../sim/sim';
import type { Game } from './game';

/** How far off a machine can still be heard, in metres. */
const EARSHOT = 7;
/** What each machine sounds like, and whether only while it is working. */
const VOICES: Partial<Record<FurnKind, { hum: Hum; working?: boolean }>> = {
  computer: { hum: 'hdd' }, filter: { hum: 'filter' }, still: { hum: 'still', working: true }, burner: { hum: 'tower', working: true }, press: { hum: 'printer', working: true },
};
const working = (f: Furn) => f.left > 0;

/** How loud each kind of machine is where the player stands: the closest of each, indoors and on the same floor. */
export function machineHums(g: Game): Partial<Record<Hum, number>> {
  const p = g.player, out: Partial<Record<Hum, number>> = {};
  if (g.drone.on || g.driving || !g.roomAt(p.x, p.z, p.y)) return out;
  for (const f of g.sim.state.furn) {
    const v = VOICES[f.kind]; if (!v || (v.working && !working(f))) continue;
    const q = g.furnPoint(f), d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d >= EARSHOT || Math.abs(q.y - p.y) > 2) continue;
    out[v.hum] = Math.max(out[v.hum] ?? 0, Math.min(1, (1 - d / EARSHOT) * 1.3) ** 2);
  }
  return out;
}
