import { describe, expect, it } from 'vitest';
import { sleuths } from '../src/sim/detective';
import { gangFedFile } from '../src/sim/feds';
import {
  FED_ESCALATION,
  activeScenes,
  addTrace,
  cutBuildingPower,
  infra,
  leavePrint,
  noteGangCrime,
  noteMajorIncident,
  recordCameraFootage,
  tracesOf,
  wipeBackroomDvr,
} from '../src/sim/infra';
import { Sim } from '../src/sim/sim';

describe('tiered forensic escalation', () => {
  it('routes routine prints and single unwiped DVRs to local heat + City Detective pressure with zero Fed points', () => {
    const s = new Sim(23);
    const lot = s.city.lots.find(l => l.id !== s.city.home && l.biz)?.id ?? s.city.home;
    const d = s.district(lot);
    const heatBefore = s.state.heat[d];
    const leanBefore = sleuths(s).reduce((sum, q) => sum + q.lean, 0);

    leavePrint(s, lot, { x: 1, y: 0, z: 1 });
    recordCameraFootage(s, lot);
    s.state.day++;
    infra.day!(s);

    expect(s.state.heat[d]).toBeGreaterThan(heatBefore);
    expect(sleuths(s).reduce((sum, q) => sum + q.lean, 0)).toBeGreaterThan(leanBefore);
    expect(activeScenes(s).some(sc => sc.lot === lot)).toBe(true);
    // Petty prints & single shop DVR must NOT open or add to the Federal file.
    expect(s.state.x.feds.file).toBe(0);
    expect(s.state.x.feds.known).toBe(false);
  });

  it('escalates to the Feds on severe short-window violence without needing district heat to reach 100', () => {
    const s = new Sim(23);
    const lot = s.city.lots.find(l => l.id !== s.city.home && l.biz)?.id ?? s.city.home;
    addTrace(s, 'blood', lot, { x: 2, y: 0, z: 2 });
    addTrace(s, 'casing', lot, { x: 4, y: 0, z: 2 });
    noteMajorIncident(s, 'violence', 3.5, lot);
    s.state.day++;
    infra.day!(s);

    expect(s.state.heat[s.district(lot)]).toBeLessThan(100);
    expect(s.state.x.feds.file).toBeGreaterThan(0);
    expect(s.state.x.feds.known).toBe(true);
    expect(s.state.x.feds.proof[0]).toContain('violent crime scenes');
  });

  it('escalates to the Feds on severe property damage sprees, not a single loud breaker smash', () => {
    const s = new Sim(23);
    const lot = s.city.lots.find(l => l.id !== s.city.home && l.biz)?.id ?? s.city.home;
    cutBuildingPower(s, lot, true);
    wipeBackroomDvr(s, lot, true);
    s.state.day++;
    infra.day!(s);
    // One smashed breaker + one smashed DVR = 4 damage, well below FED_ESCALATION.damage (10).
    expect(s.state.x.feds.file).toBe(0);

    // A multi-site destructive spree crosses the threshold.
    noteMajorIncident(s, 'damage', FED_ESCALATION.damage, lot);
    s.state.day++;
    infra.day!(s);
    expect(s.state.x.feds.file).toBeGreaterThan(0);
    expect(s.state.x.feds.proof[0]).toContain('severe property destruction');
  });

  it('escalates to the Feds on heavy contraband seizures within 3 days, ignoring minor single confiscations', () => {
    const s = new Sim(23);
    noteMajorIncident(s, 'contraband', 4);
    s.state.day++;
    infra.day!(s);
    expect(s.state.x.feds.file).toBe(0);

    noteMajorIncident(s, 'contraband', 10);
    s.state.day++;
    infra.day!(s);
    expect(s.state.x.feds.file).toBeGreaterThan(0);
    expect(s.state.x.feds.proof[0]).toContain('high-volume contraband');
  });

  it('applies crime scenes, traces, district heat, and gang Fed pressure to rival gangs without blaming the player', () => {
    const s = new Sim(23);
    const lot = s.city.lots.find(l => l.id !== s.city.home && l.biz)?.id ?? s.city.home;
    const d = s.district(lot);
    const heatBefore = s.state.heat[d];
    const leanBefore = sleuths(s).reduce((sum, q) => sum + q.lean, 0);
    const gangBefore = gangFedFile(s, 1);

    noteGangCrime(s, 1, lot, 'violence', 8, true);
    expect(activeScenes(s).some(sc => sc.lot === lot)).toBe(true);
    expect(tracesOf(s).some(t => t.lot === lot && t.by === 'gang' && t.gang === 1)).toBe(true);
    expect(s.state.heat[d]).toBeGreaterThan(heatBefore);
    expect(gangFedFile(s, 1)).toBeGreaterThan(gangBefore);

    // Overnight forensics on rival gang traces must NOT blame the player's detective or player's Fed file.
    s.state.day++;
    infra.day!(s);
    expect(sleuths(s).reduce((sum, q) => sum + q.lean, 0)).toBe(leanBefore);
    expect(s.state.x.feds.file).toBe(0);
  });
});
