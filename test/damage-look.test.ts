import { describe, expect, it } from 'vitest';
import { Ambience } from '../src/game/ambience';
import type { Game } from '../src/game/game';
import { stateOf } from '../src/interiors/damage';
import { landOf } from '../src/sim/landlord';
import { FIX, gradeOf, hurtIn, hurtKey, mend } from '../src/sim/repairs';
import type { Fault } from '../src/sim/repairs';
import { Sim } from '../src/sim/sim';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { lotFrame } from '../src/world/city';
import { spotOf, type FaultKind } from '../src/world/damage';
import { levelY } from '../src/world/interior';
import { put, street } from './street';

const go = CHECKS.find(c => c.id === 'repair-games')!.go!;
const scene = () => { const g = street(0, tourSim(go)); setScene(g, go); return g; };

/** The loops running in the player's building, heard from the basement, with only these faults in it. */
function running(g: Game, faults: Fault[]) {
  const L = landOf(g.sim), lot = L.building!; L.faults = faults; L.wrecked = true;
  const s = spotOf(g.city, lot, 'basement', 'boiler')!, [x, z] = lotFrame(g.city.lots[lot]).at(s.u + s.du * 1.5, s.v + s.dv * 1.5), y = levelY(s.level);
  put(g, x, y, z);
  const a = new Ambience(g, () => {}); a.update(1, { x, y: y + 1.6, z }, 0, -1, 0);
  return (a['still'] as { id: string; loop: string }[]).filter(e => new RegExp(`^(r|hb|hv)${lot}(:|$)`).test(e.id));
}
const fault = (kind: FaultKind, quality?: number): Fault => ({ area: 'basement', kind, done: quality === undefined ? 0 : 1, ...(quality === undefined ? {} : { fixed: { day: 1, quality } }) });

describe('how a repair came out', () => {
  it('is clean, fair or bad by how well the work was done', () => {
    expect(gradeOf(1)).toBe('clean'); expect(gradeOf(FIX.hired)).toBe('fair'); expect(gradeOf(0.4)).toBe('bad');
  });
  it('keeps a bad repair looking bad through a save and reload', () => {
    let { sim } = scene();
    const lot = landOf(sim).building!, f = landOf(sim).faults!.find(q => q.kind === 'holes')!, id = `${f.area}:${f.kind}`;
    expect(mend(sim, id, 0.4).ok).toBe(true);
    const before = hurtKey(sim, lot); expect(before).toContain(`${id}=bad`);
    sim = new Sim(JSON.parse(JSON.stringify(sim.snapshot())));
    expect(hurtKey(sim, lot)).toBe(before);
    expect(stateOf(hurtIn(sim, lot)!.find(q => q.area === f.area && q.kind === f.kind)!)).toBe('bad');
  });
});

describe('what a broken thing sounds like', () => {
  it('is nothing from a dead boiler until it is put right, and a hiss from a badly taped one', () => {
    const g = scene();
    expect(running(g, [fault('boiler')]).some(e => e.loop === 'boiler')).toBe(false);
    const good = running(g, [fault('boiler', 1)]); expect(good.some(e => e.loop === 'boiler')).toBe(true); expect(good.some(e => e.loop === 'hiss' && e.id.startsWith('hb'))).toBe(false);
    expect(running(g, [fault('boiler', 0.4)]).some(e => e.id.startsWith('hb'))).toBe(true);
  });
  it('is nothing at all in a building with its fuses blown', () => {
    const g = scene();
    expect(running(g, [fault('fuses')])).toEqual([]);
    expect(running(g, [fault('fuses', 1)]).length).toBeGreaterThan(0);
  });
});
