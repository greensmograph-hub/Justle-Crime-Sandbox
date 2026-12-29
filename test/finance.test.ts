import { describe, expect, it } from 'vitest';
import { brokerOf } from '../src/sim/brokers';
import {
  contactOf,
  dropRetainer,
  finance,
  financeBridge,
  financeChat,
  financeGate,
  financeGift,
  financeIntel,
  financePerson,
  financeReferralFor,
  loanFor,
  paperTrailScrub,
  referToFinance,
  repayLoan,
  retainerActive,
  signRetainer,
  startShellWash,
  takeLoan,
} from '../src/sim/finance';
import { ownerGate, ownersByPersona } from '../src/sim/owners';
import { Sim } from '../src/sim/sim';

describe('0.91.0 financial specialists: Private Banker (clean) & Crooked Accountant (dirty)', () => {
  it('spawns both specialists, supports inbound referrals, and enforces clean/dirty access gates', () => {
    const s = new Sim(11);
    const banker = contactOf(s, 'banker')!;
    const acct = contactOf(s, 'accountant')!;
    expect(banker).not.toBeNull();
    expect(acct).not.toBeNull();
    expect(banker.lot).not.toBe(acct.lot);

    // Gated until introduced or self-discovered
    expect(financeGate(s, 'banker')).toMatch(/introduction/i);
    expect(financeGate(s, 'accountant')).toMatch(/introduction/i);

    // Inbound referral from Block Steward -> Private Banker, Slumlord -> Crooked Accountant
    const steward = ownersByPersona(s, 'neighborhood')[0];
    const sp = s.state.people[steward.who];
    sp.rel = 15;
    expect(financeReferralFor(s, sp)?.role).toBe('banker');
    expect(referToFinance(s, sp).ok).toBe(true);
    expect(banker.known).toBe(true);
    expect(financeGate(s, 'banker')).toBeNull();

    const slumlord = ownersByPersona(s, 'slumlord')[0];
    const slp = s.state.people[slumlord.who];
    slp.rel = 15;
    expect(financeReferralFor(s, slp)?.role).toBe('accountant');
    expect(referToFinance(s, slp).ok).toBe(true);
    expect(acct.known).toBe(true);

    // Private Banker freezes out if Fed file >= 25
    s.state.x.feds.file = 28;
    expect(financeGate(s, 'banker')).toMatch(/compliance/i);
    s.state.x.feds.file = 0;
  });

  it('applies retainer buffs and enforces Clean vs Dirty rivalry friction with Banker & Block Stewards', () => {
    const s = new Sim(11);
    contactOf(s, 'banker')!.known = true;
    contactOf(s, 'accountant')!.known = true;
    s.state.dirty = 2000;
    s.state.bank = 2000;

    // Sign Crooked Accountant's Cooked Books retainer -> +30% launder bend
    expect(signRetainer(s, 'accountant').ok).toBe(true);
    expect(retainerActive(s, 'accountant')).toBe(true);
    expect(finance.bend!(s, 'launder', undefined, undefined)).toBeCloseTo(1.3);

    // Clashes with Private Banker & Block Steward!
    expect(signRetainer(s, 'banker').ok).toBe(false);
    const steward = ownersByPersona(s, 'neighborhood')[0];
    expect(ownerGate(s, steward)).toMatch(/crooked accountant/i);

    // Drop Cooked Books -> Private Banker Preferred Client retainer works (+45% deposit cap, +8% income, -8% property)
    expect(dropRetainer(s, 'accountant').ok).toBe(true);
    expect(ownerGate(s, steward)).toBeNull();
    expect(signRetainer(s, 'banker').ok).toBe(true);
    expect(finance.bend!(s, 'deposit', undefined, undefined)).toBeCloseTo(1.45);
    expect(finance.bend!(s, 'income', undefined, undefined)).toBeCloseTo(1.08);
    expect(finance.bend!(s, 'property', undefined, undefined)).toBeCloseTo(0.92);
  });

  it('handles shell-LLC bulk laundering, marked heist bill lockout, paper-trail scrub, and intel/bridges', () => {
    const s = new Sim(11);
    const banker = contactOf(s, 'banker')!;
    const acct = contactOf(s, 'accountant')!;
    banker.known = true;
    acct.known = true;

    // Marked heist bills spook Crooked Accountant for 4 days
    s.state.dirty = 5000;
    s.state.x.heist.marked = s.now() + 24;
    expect(startShellWash(s, 2500).ok).toBe(false);
    expect(acct.spookedUntil).toBeGreaterThan(s.state.day);
    s.state.x.heist.marked = 0;
    acct.spookedUntil = 0;

    // Clean shell wash settles into clean bank after 2 days
    const bankBefore = s.state.bank;
    expect(startShellWash(s, 2500).ok).toBe(true);
    s.state.day += 2;
    finance.day!(s);
    expect(s.state.bank).toBeGreaterThan(bankBefore + 2000);

    // Paper-trail scrub cuts Federal file
    financePerson(s, 'accountant')!.rel = 20;
    s.state.x.feds.file = 30;
    s.state.dirty = 3000;
    expect(paperTrailScrub(s).ok).toBe(true);
    expect(s.state.x.feds.file).toBe(18);

    // Bridges: Banker -> Old Money velvet rope; Accountant -> Shark Developer & Tier 2 Broker
    financePerson(s, 'banker')!.rel = 20;
    expect(financeBridge(s, 'banker').ok).toBe(true);
    expect(ownersByPersona(s, 'old_money')[0].vouched).toBe(true);

    expect(financeBridge(s, 'accountant').ok).toBe(true);
    expect(brokerOf(s, 2)?.known).toBe(true);

    // Intel & social chat/gift
    s.state.bank = 20000;
    expect(financeIntel(s, 'banker').ok).toBe(true);
    expect(financeIntel(s, 'accountant').ok).toBe(true);
    expect(financeChat(s, 'banker').ok).toBe(true);
    expect(financeGift(s, 'banker').ok).toBe(true);
  });

  it('triggers cross-web default debuffs when a loan goes overdue and clears on repayment', () => {
    const s = new Sim(11);
    contactOf(s, 'banker')!.known = true;
    const oldMoney = ownersByPersona(s, 'old_money')[0];
    const omBefore = s.state.people[oldMoney.who].rel;

    expect(takeLoan(s, 'banker', 5000).ok).toBe(true);
    expect(loanFor(s, 'banker')?.principal).toBe(5000);

    // Advance past 7-day due date -> default debuff (-40% deposit cap & Old Money trust hit)
    s.state.day += 8;
    finance.day!(s);
    expect(loanFor(s, 'banker')?.defaulted).toBe(true);
    expect(finance.bend!(s, 'deposit', undefined, undefined)).toBeCloseTo(0.6);
    expect(s.state.people[oldMoney.who].rel).toBeLessThan(omBefore);

    // Repay overdue loan -> restores standing
    s.state.bank = 10000;
    expect(repayLoan(s, 'banker').ok).toBe(true);
    expect(loanFor(s, 'banker')).toBeUndefined();
    expect(finance.bend!(s, 'deposit', undefined, undefined)).toBe(1);
  });
});
