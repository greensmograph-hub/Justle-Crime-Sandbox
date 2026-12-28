import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { ATM, atmAt, emptyAtm, outOfOrder, tripAlarm } from '../src/sim/atm';
import { BREAKING, damage } from '../src/sim/breaking';
import { CASH } from '../src/sim/data';

const loose = (s: Sim) => s.state.crates.reduce((n, c) => n + (c.item === 'cash' ? c.n : 0), 0);
const open = (s: Sim, lot: number) => { let hits = 0; while (damage(s, 'atm', lot, 0, 34, 'player')) hits++; return hits; };

describe('cash machines', () => {
  const sim = new Sim(12);
  it('stands at every bank and at shops spread about, the same after loading', () => {
    const atms = sim.city.atms!; expect(atms.length).toBeGreaterThan(3);
    expect(sim.city.props.filter(p => p.kind === 'atm').length).toBe(atms.length);
    for (const b of sim.city.lots.filter(l => l.biz === 'bank')) expect(atmAt(sim, b.id)).toBeTruthy();
    expect(new Sim(JSON.parse(JSON.stringify(sim.state))).city.atms).toEqual(atms);
  });
  it('takes several blows of a crowbar, then pays out dirty cash and rests', () => {
    const s = new Sim(12), lot = s.city.atms![0].lot, before = s.state.dirty + loose(s), bank = s.state.bank;
    expect(open(s, lot)).toBeGreaterThanOrEqual(Math.floor((BREAKING.tough * ATM.hard) / 34));
    const got = s.state.dirty + loose(s) - before;
    expect(got).toBeGreaterThan(0); expect(got).toBeLessThanOrEqual(ATM.loot[1]); expect(s.state.bank).toBe(bank);
    expect(outOfOrder(s, lot)).toBe(true); expect(emptyAtm(s, lot, 'drill')).toBe(0);
    s.state.day += ATM.rest; expect(outOfOrder(s, lot)).toBe(false);
  });
  it('rolls the alarm once a day, and a jammer holds it', () => {
    let jammed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = new Sim(seed), lot = s.city.atms![0].lot; s.state.bag.jammer = 1;
      const first = tripAlarm(s, lot); expect(tripAlarm(s, lot)).toBe('quiet');
      expect(s.state.bag.jammer).toBe(first === 'jammed' ? 0 : 1); if (first === 'jammed') jammed++;
    }
    expect(jammed).toBeGreaterThan(0);
  });
  it('spoils money with dye only when smashed, and each robbery leaves less about', () => {
    let dyed = 0; const amounts: number[] = [];
    for (let seed = 1; seed <= 20; seed++) {
      const s = new Sim(seed), [a, b] = s.city.atms!;
      emptyAtm(s, a.lot, 'smash'); if (s.state.x.atm.news.some(n => n.kind === 'open' && n.dyed)) dyed++;
      amounts.push(emptyAtm(s, b.lot, 'drill'));
      expect(s.state.x.atm.news.at(-1)).toMatchObject({ dyed: false });
    }
    expect(dyed).toBeGreaterThan(0); expect(dyed).toBeLessThan(20);
    expect(Math.max(...amounts)).toBeLessThanOrEqual(ATM.loot[1] * ATM.thinner);
    expect(CASH.bagMin).toBeLessThanOrEqual(ATM.loot[1]);
  });
  it('pays in under the same daily limit as the counter', () => {
    const s = new Sim(12); s.state.dirty = 100000;
    s.deposit(1e9); expect(s.state.deposited).toBe(s.depositCap()); expect(s.deposit(1).ok).toBe(false);
  });
});
