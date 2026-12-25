import { describe, expect, it } from 'vitest';
import { arrest, arrivesKnowing, memberOf } from '../src/sim/crew';
import { pastBosses } from '../src/sim/endings';
import { HANDOVER, HANDOVER_WAY, bossNow, handOver, held } from '../src/sim/handover';
import { Sim, type State } from '../src/sim/sim';
import { cannot, standIns, standing } from '../src/sim/standin';
import { WAR, WAYS_OUT, windowOpen } from '../src/sim/war';
import { rivalsScreen } from '../src/ui/rivals';
import { warRows } from '../src/ui/war';
import { street } from './street';

/** Three on the payroll, the first ready to run it and the last not at all. */
function staffed(seed = 7) {
  const s = new Sim(seed), [a, b, c] = s.state.people.filter(p => p.job === 'street' && !p.crew); s.state.dirty = 8000;
  for (const p of [a, b, c]) s.assign(p, 'guard', s.city.home);
  a.rel = 45; arrivesKnowing(s, a, 7, 'careful', 2); b.rel = 24; arrivesKnowing(s, b, 3, 'talker', 1); c.rel = 10;
  return { s, a, b, c };
}

/** The war is won and its four days are running. */
function afterwar(s: Sim) {
  const due = s.now() + WAR.window * 24;
  s.state.x.war.over = { outcome: 'won', by: 'you', day: s.state.day, due, closed: false, text: 'The city is yours' };
  Object.assign(s.state.x.feds, { hold: 'window', known: true, file: WAR.top });
}

describe('handing over to somebody in the crew', () => {
  it('ranks who could by loyalty and skill, and leaves out who is not there', () => {
    const { s, a, b, c } = staffed();
    expect(standIns(s).map(q => q.p)).toEqual([a, b, c]); expect([a, b, c].map(p => standing(s, p).fit)).toEqual(['smooth', 'shaky', 'rough']);
    arrest(s, a); expect(cannot(s, a)).toContain('jail'); expect(standIns(s).map(q => q.p)).toEqual([b, c]); expect(handOver(s, a.id).ok).toBe(false);
    expect(held(new Sim(7))).toContain('Nobody');
  });
  it('is offered on the war’s hook, and closes the window once taken', () => {
    const { s, a } = staffed(); afterwar(s); expect(WAYS_OUT).toContain(HANDOVER_WAY); expect(s.state.x.feds.file).toBe(WAR.top);
    expect(HANDOVER_WAY.choices!(s)[0].take(s).ok).toBe(true); expect(windowOpen(s)).toBe(false); expect(s.state.x.feds.hold).toBeUndefined();
    expect(bossNow(s)).toEqual({ seed: a.look, first: a.first });
    s.advance(24 * 6); expect(s.state.x.feds.indicted).toBe(false);
  });
  it('always drops the federal chase to half or less', () => {
    for (const fit of Object.values(HANDOVER)) expect(fit.chase).toBeLessThanOrEqual(0.5);
    for (const i of [0, 1, 2]) {
      const k = staffed(), p = [k.a, k.b, k.c][i]; afterwar(k.s); Object.assign(k.s.state.x.feds, { file: 100, indicted: true, search: { lot: k.s.city.home, eta: 3 }, rat: -1 }); k.s.state.heat.fill(80);
      expect(handOver(k.s, p.id).ok).toBe(true); const f = k.s.state.x.feds; expect(f.file).toBeLessThanOrEqual(50); expect(f.indicted).toBe(false); expect(f.search).toBeNull(); expect(Math.max(...k.s.state.heat)).toBeLessThanOrEqual(40);
    }
  });
  it('turns the chosen one into the player, and keeps the old boss on record', () => {
    const { s, a, b } = staffed(); s.bump('sales', 12); expect(handOver(s, a.id).ok).toBe(true);
    expect(s.state.x.handover.scene).toMatchObject({ first: a.first, fit: 'smooth', lost: 0, walked: [] }); expect(s.crew()).not.toContain(a); expect(a.job).toBe('gone'); expect(s.state.x.crew.lost).toEqual([]); expect(s.state.x.handover.boss).toMatchObject({ id: a.id, skills: { careful: 2 } });
    expect(pastBosses(s)).toEqual([expect.objectContaining({ way: 'handover', title: 'The first boss stepped down', days: 1 })]); expect(pastBosses(s)[0].crew).toHaveLength(2);
    expect(s.state.dirty).toBe(8000); expect(s.crew()).toHaveLength(2);
    // And the one after that keeps both.
    b.rel = 40; expect(handOver(s, b.id).ok).toBe(true); expect(pastBosses(s).map(r => r.title)).toEqual(['The first boss stepped down', `${s.name(a)} stepped down`]);
  });
  it('costs more the worse the choice', () => {
    const good = staffed(), bad = staffed(), friend = (s: Sim) => s.state.people.find(p => p.job === 'owner')!;
    for (const k of [good, bad]) friend(k.s).rel = 40;
    handOver(good.s, good.a.id); handOver(bad.s, bad.c.id);
    expect(friend(good.s).rel).toBeGreaterThan(friend(bad.s).rel); expect(bad.s.state.dirty).toBe(6000); expect(bad.s.state.hostility[1]).toBeGreaterThan(good.s.state.hostility[1]);
    expect(memberOf(good.s, good.b).level).toBe(3);
  });
  it('goes badly with whoever was talking to the agents', () => {
    const { s, a } = staffed(); s.state.x.feds.rat = a.id; expect(handOver(s, a.id).ok).toBe(true); expect(s.state.dirty).toBe(6000); expect(s.state.x.feds.rat).toBe(-1);
  });
  it('survives a save and a load, and old saves have never handed over', () => {
    const { s, a } = staffed(); handOver(s, a.id); const again = new Sim(JSON.parse(JSON.stringify(s.snapshot())));
    expect(again.state.x.handover).toEqual(s.state.x.handover); expect(again.state.people[a.id].job).toBe('gone'); again.advance(48);
    const old = JSON.parse(JSON.stringify(new Sim(7).snapshot())) as State; delete (old.x as { handover?: unknown }).handover; expect(bossNow(new Sim(old))).toBeNull();
  });
  it('asks twice on the phone', () => {
    const { s, a } = staffed(); afterwar(s); const g = street(7, s), rows = () => warRows(g) as { label?: string; run?: () => unknown }[], press = (start: string) => rows().find(r => r.label?.startsWith(start))!.run!();
    press(`Hand it to ${s.name(a)}`); press('Not yet'); expect(bossNow(s)).toBeNull();
    press(`Hand it to ${s.name(a)}`); press('Yes: Hand it'); expect(bossNow(s)?.first).toBe(a.first); expect(rivalsScreen.tab!.rows(g, {} as never).length).toBeGreaterThan(0);
  });
});
