import { describe, expect, it } from 'vitest';
import { fieldOffice } from '../src/sim/feds';
import { accountOf, buyOut, chained, dark, giveUp, lease, LEASE, lockedOut, payDebt, rentOf, rentUnit } from '../src/sim/lease';
import { isHideout } from '../src/sim/rivals';
import { Sim } from '../src/sim/sim';
import { planOf } from '../src/world/interior';
import { tenantOf } from '../src/world/tenants';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { cutChain, isLocked } from '../src/game/locks';
import { street } from './street';

const spare = (s: Sim) => s.city.lots.filter(l => !l.mark).flatMap(l => [...planOf(s.city, l.id).units.values()]).find(u => u.kind === 'flat' && !s.bizAt(u.place) && !tenantOf(s.city, u.place) && u.place !== fieldOffice(s) && !isHideout(s, u.place))!.place;
const sleep = (s: Sim, hours: number) => { for (let i = 0; i < hours; i++) s.advance(1); };

describe('renting', () => {
  it('costs a deposit, then rent each morning', () => {
    const s = new Sim(3), p = spare(s), { rent, deposit } = rentOf(s, p);
    expect(deposit).toBeLessThan(s.unitCost(p) / 5);
    s.state.bank = deposit - 1; expect(rentUnit(s, p).ok).toBe(false); expect(s.bizAt(p)).toBeUndefined();
    s.state.bank = deposit + rent; expect(rentUnit(s, p).ok).toBe(true); expect(s.state.bank).toBe(rent);
    lease.day(s); expect(s.state.bank).toBe(0); expect(accountOf(s, p)!.owed).toBe(0);
  });
  it('gives three days to pay, then evicts and empties the place two days later', () => {
    const s = new Sim(3), p = spare(s); s.state.bank = rentOf(s, p).deposit; rentUnit(s, p);
    s.bizAt(p)!.store.weed = 20;
    for (let i = 0; i < LEASE.grace; i++) lease.day(s); expect(lockedOut(s, p)).toBe(false);
    lease.day(s); expect(chained(s, p)).toBe(true); expect(s.offline(s.bizAt(p)!)).toBe(true);
    sleep(s, LEASE.clear - 1); expect(s.bizAt(p)).toBeDefined();
    sleep(s, 2); expect(s.bizAt(p)).toBeUndefined(); expect(accountOf(s, p)).toBeUndefined();
  });
  it('cuts the utilities of an owned place, restores them on payment and forecloses a big debt', () => {
    const s = new Sim(3), p = spare(s); s.state.bank = s.unitCost(p); s.buyFlat(p);
    for (let i = 0; i < LEASE.grace; i++) lease.day(s); expect(dark(s, p)).toBe(false);
    lease.day(s); expect(dark(s, p)).toBe(true); expect(lockedOut(s, p)).toBe(false);
    s.state.bank = accountOf(s, p)!.owed; expect(payDebt(s, p).ok).toBe(true); expect(dark(s, p)).toBe(false); expect(accountOf(s, p)).toBeUndefined();
    for (let i = 0; i <= LEASE.foreclose; i++) lease.day(s); expect(chained(s, p)).toBe(true);
    const back = Math.round(s.unitCost(p) * LEASE.back) - accountOf(s, p)!.owed; s.state.bank = 0;
    accountOf(s, p)!.out = s.now(); lease.hour(s); expect(s.bizAt(p)).toBeUndefined(); expect(s.state.bank).toBe(back);
  });
  it('can be paid late, bought out or given back', () => {
    const s = new Sim(3), p = spare(s), { rent, deposit } = rentOf(s, p); s.state.bank = deposit; rentUnit(s, p);
    lease.day(s); s.state.bank = rent * 2; lease.day(s); expect(accountOf(s, p)!.owed).toBe(0); expect(lockedOut(s, p)).toBe(false);
    expect(giveUp(s, p).ok).toBe(true); expect(s.state.bank).toBe(deposit); expect(s.bizAt(p)).toBeUndefined();
    rentUnit(s, p); s.state.bank = 1e6; expect(buyOut(s, p).ok).toBe(true); expect(s.state.bank).toBe(1e6 - s.unitCost(p) + deposit); expect(accountOf(s, p)).toBeUndefined();
  });
  it('chains the door until it is cut', () => {
    const go = CHECKS.find(c => c.id === 'eviction')!.go!, g = street(0, tourSim(go)); setScene(g, go);
    const d = [...g.doors.all.values()].find(d => d.lock?.kind === 'unit' && chained(g.sim, d.lock.place) && Math.abs(d.y - g.player.y) < 1 && Math.hypot(d.x - g.player.x, d.z - g.player.z) < 2)!;
    expect(d).toBeDefined(); expect(isLocked(g, d)).toBe(true);
    cutChain(g, d); expect(g.mini).toBeFalsy(); // Not with bare hands.
    g.weapon = 1; cutChain(g, d); const mini = g.mini!.game as unknown as { rules: { state: string; jaws: number; weld: number; biting: boolean; press(): void; step(dt: number): void } };
    for (let i = 0; i < 5000 && mini.rules.state === 'open'; i++) { const r = mini.rules; if (r.biting || Math.abs(r.jaws - r.weld) < 0.05) r.press(); else r.step(0.01); }
    expect(mini.rules.state).toBe('won'); g.endMini('won'); expect(chained(g.sim, d.lock!.place)).toBe(false); expect(isLocked(g, d)).toBe(false);
  });
});
