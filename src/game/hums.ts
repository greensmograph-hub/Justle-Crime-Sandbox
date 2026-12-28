import { pickRadio, type Loop } from '../audio';
import type { FurnKind } from '../sim/data';
import type { Furn } from '../sim/sim';
import { dark } from '../sim/lease';
import type { Point } from './acoustics';
import type { Game } from './game';

/** Something that keeps sounding, and where it is. */
export interface Emitter extends Point { id: string; loop: Loop; /** How loud it is up close. */ level: number; /** Metres at which it is still that loud, and at which it is gone. */ ref: number; reach: number; rate?: number }

/** What each machine sounds like, and when: always, only while it works, or only with guests in. */
const VOICES: Partial<Record<FurnKind, { loop: Loop; level: number; rate?: number; reach?: number; when?: 'working' | 'guests' | 'power' }>> = {
  computer: { loop: 'hdd', level: 0.07 }, filter: { loop: 'filter', level: 0.08 }, burner: { loop: 'tower', level: 0.09, when: 'working' },
  mashbarrel: { loop: 'still', level: 0.07, rate: 0.55, when: 'working' }, still: { loop: 'still', level: 0.16, when: 'working' }, press: { loop: 'printer', level: 0.11, when: 'working' }, printer: { loop: 'printer', level: 0.1, rate: 0.82, when: 'working' },
  jeanssew: { loop: 'stitch', level: 0.1, when: 'working' }, bagsew: { loop: 'stitch', level: 0.1, rate: 0.88, when: 'working' },
  bikejig: { loop: 'filter', level: 0.08, rate: 1.5, when: 'working' },
  rig: { loop: 'fans', level: 0.09, rate: 1.12 }, node: { loop: 'fans', level: 0.07 }, netrack: { loop: 'fans', level: 0.06, rate: 0.92 }, server: { loop: 'fans', level: 0.05, rate: 0.85 }, drives: { loop: 'hdd', level: 0.06, rate: 1.1 },
  fan: { loop: 'filter', level: 0.055, rate: 1.4, when: 'power' }, // air moving, lighter than a carbon filter
  cooler: { loop: 'filter', level: 0.14, rate: 1.3 }, vent: { loop: 'filter', level: 0.06, rate: 1.15 }, pump: { loop: 'fridge', level: 0.05, rate: 1.4 },
  oven: { loop: 'boiler', level: 0.05, rate: 1.3, when: 'working' }, crucible: { loop: 'boiler', level: 0.08, rate: 1.2, when: 'working' },
  tv: { loop: 'tv', level: 0.05 }, grandclock: { loop: 'clock', level: 0.09 }, fishtank: { loop: 'still', level: 0.03, rate: 1.5 }, neonsign: { loop: 'tube', level: 0.03 },
  jukebox: { loop: 'radio0', level: 0.16, reach: 26, when: 'guests' }, decks: { loop: 'club', level: 0.34, reach: 45, when: 'guests' }, stage: { loop: 'club', level: 0.26, rate: 0.94, reach: 40, when: 'guests' }, clubbar: { loop: 'murmur', level: 0.14, reach: 22, when: 'guests' },
  cardtable: { loop: 'murmur', level: 0.05, when: 'guests' }, roulette: { loop: 'murmur', level: 0.08, rate: 1.05, when: 'guests' }, blackjack: { loop: 'murmur', level: 0.06, rate: 0.97, when: 'guests' }, housebar: { loop: 'murmur', level: 0.07, rate: 0.9, when: 'guests' }, dicetable: { loop: 'murmur', level: 0.09, rate: 1.1, when: 'guests' },
};
const working = (f: Furn) => f.left > 0;
/** Guests in a place's club or at its tables. */
export const guests = (g: Game, lot: number) => { const x = g.sim.state.x; return (x.clubs.halls[lot]?.crowd ?? 0) + (x.gambling.dens[lot]?.crowd ?? 0); };

/** The machines near a point, on this floor or the ones above and below. */
export function machineHums(g: Game, ear: Point, out: Emitter[]) {
  const { seed, day, hour } = g.sim.state;
  for (const f of g.sim.state.furn) {
    const v = VOICES[f.kind]; if (!v || (v.when === 'working' && !working(f)) || (v.when === 'guests' && !guests(g, f.lot)) || (v.when === 'power' && dark(g.sim, f.lot))) continue;
    const q = g.furnPoint(f), reach = v.reach ?? 16; if (Math.hypot(q.x - ear.x, q.z - ear.z) > reach || Math.abs(q.y + 1.4 - ear.y) > 4.5) continue;
    const loop = v.loop.startsWith('radio') ? pickRadio(seed, f.id * 17 + 5, day, hour) : v.loop;
    out.push({ id: `f${f.id}`, loop, x: q.x, y: q.y + 0.9, z: q.z, level: v.level, rate: v.rate, ref: 1.7, reach });
  }
}
