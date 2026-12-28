import { describe, expect, it } from 'vitest';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { street } from './street';
import { FURN, TALENT, type FurnKind } from '../src/sim/data';
import { memberOf } from '../src/sim/crew';
import { Sim, type State } from '../src/sim/sim';
import { catchKnown, gradeKnown, sign, spotAt, spotLots, standGame, talent, waitingAt, type Prospect } from '../src/sim/talent';
import { onFloor } from '../src/sim/cash';

function owned(...kinds: FurnKind[]) {
  const s = new Sim(1), b = s.state.biz.find(q => q.lot < 1000 && q.faction !== 0 && s.kind(q) !== 'bank')!; b.faction = 0; b.status = 'owned';
  kinds.forEach((kind, i) => s.state.furn.push({ id: s.state.nextId++, kind, lot: b.lot, u: 2 + i * 3, v: 3, rot: 0, load: {}, left: 0, done: 0 }));
  return { s, lot: b.lot };
}
/** Runs the hooks through so many days, with the clock on each hour. */
const days = (s: Sim, n: number) => { for (let d = 0; d < n; d++) { s.state.day++; talent.day(s); for (let h = 0; h < 24; h++) { s.state.hour = h; talent.hour(s); } } };

describe('the player\'s own pool hall and gaming den', () => {
  it('takes table money, leaves it as cash there, and draws people looking for work', () => {
    for (const [kinds, v, trades] of [[['pooltable'], 'hall', ['muscle']], [['arcade', 'gamedesk'], 'den', ['hustler', 'hacker']]] as const) {
      const { s, lot } = owned(...kinds); s.state.furn.push({ id: s.state.nextId++, kind: 'camera', lot, u: 1, v: 1, rot: 0, load: {}, left: 0, done: 0 });
      expect(spotLots(s, v)).toEqual([lot]); const before = onFloor(s, lot), crates = s.state.crates.length; let came = 0;
      for (let i = 0; i < 20; i++) { days(s, 1); came += waitingAt(s, lot, v).length; for (const p of waitingAt(s, lot, v)) expect(trades).toContain(p.trade); expect(waitingAt(s, lot, v).length).toBeLessThanOrEqual(TALENT.waiting); }
      expect(came).toBeGreaterThan(0); expect(spotAt(s, lot, v).last >= 0).toBe(true); expect(s.state.crates.length > crates || onFloor(s, lot) > before).toBe(true);
    }
  });
  it('lets the player size somebody up and sign them on', () => {
    const { s, lot } = owned('pooltable'), who = s.state.people.find(p => p.job === 'street' && !p.crew)!;
    const p: Prospect = { who: who.id, lot, trade: 'muscle', grade: 2, catch: 'thief', seen: 0, came: s.state.day, played: -1 };
    s.state.x.talent.waiting.push(p); s.state.dirty = 2000; expect(gradeKnown(p)).toBe(false);
    for (let i = 0; i < 3; i++) { expect(standGame(s, p).ok).toBe(true); expect(standGame(s, p).ok).toBe(false); s.state.day++; }
    expect(gradeKnown(p) && catchKnown(s, p)).toBe(true); expect(sign(s, p).ok).toBe(true);
    expect([who.crew, who.post, memberOf(s, who).level, memberOf(s, who).skills.tough]).toEqual(['guard', lot, 4, 2]); expect(s.state.x.talent.waiting).toHaveLength(0);
    const cash = s.state.dirty; s.state.day += TALENT.after[1]; talent.day(s); expect(who.crew).toBeNull(); expect(s.state.dirty).toBe(cash - TALENT.take);
  });
  it('keeps what was going on through a save, and old saves load', () => {
    const { s, lot } = owned('pooltable'); days(s, 6);
    const copy = () => JSON.parse(JSON.stringify(s.snapshot())) as State;
    expect(new Sim(copy()).state.x.talent).toEqual(s.state.x.talent);
    const old = copy(); delete (old.x as unknown as Record<string, unknown>).talent; expect(spotLots(new Sim(old), 'hall')).toEqual([lot]);
    for (const k of ['pooltable', 'punchbag', 'arcade', 'gamedesk'] as const) expect(FURN[k].hang).toBeTruthy();
  });
  it('seats people at the pieces', () => {
    for (const id of ['own-pool-hall', 'own-den']) {
      const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go)); setScene(g, go);
      for (let t = 0; t < 8; t += 1 / 30) g.update(1 / 30, { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false });
      expect(g.crowd.list.filter(a => a.title?.includes('looking for work')).length).toBeGreaterThan(0);
    }
  });
});
