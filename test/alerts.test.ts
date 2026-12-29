import { describe, expect, it } from 'vitest';
import { ALERT_PRIORITY, collectSimAlerts } from '../src/sim/alerts';
import { contactOf as financeContact, takeLoan } from '../src/sim/finance';
import { ownersOf } from '../src/sim/owners';
import { Sim } from '../src/sim/sim';

describe('0.91.3 live simulation alerts', () => {
  it('produces zero alerts on a clean Day 1 start (no fog-of-war leaks)', () => {
    const s = new Sim(11);
    expect(collectSimAlerts(s)).toEqual([]);
  });

  it('surfaces live threats, deadlines, ready payouts, and social fade reminders and drops them once resolved', () => {
    const s = new Sim(11);

    // 1. Critical red alerts: Federal warrant, power cut, defaulted loan
    financeContact(s, 'banker')!.known = true;
    expect(takeLoan(s, 'banker', 5000).ok).toBe(true);
    s.state.x.finance.loans[0].defaulted = true;
    s.state.x.feds.indicted = true;
    s.state.online.dark = true;

    // 2. Actionable orange alert: job due soon
    s.state.jobs.push({ id: 99, giver: 0, kind: 'fix', target: s.city.home, item: 'parcel', n: 0, pay: 60, due: s.now() + 4, done: false });

    // 3. Ready green alert: shell-LLC wash clearing today
    s.state.x.finance.washes.push({ amount: 2500, net: 2125, dueDay: s.state.day });

    // 4. Social blue alert: met Property Owner with fading positive memory
    const o = ownersOf(s).list[0], op = s.state.people[o.who];
    op.met = true; op.rel = 16;
    op.memory.push({ day: s.state.day - 25, text: 'Fixed their building', delta: 8, held: 8 });

    const list = collectSimAlerts(s);
    expect(list.some(a => a.tone === 'bad' && /Federal warrant/i.test(a.head))).toBe(true);
    expect(list.some(a => a.tone === 'bad' && /Power cut off/i.test(a.head))).toBe(true);
    expect(list.some(a => a.tone === 'bad' && /defaulted/i.test(a.head))).toBe(true);
    expect(list.some(a => a.tone === 'goal' && /Job due soon/i.test(a.head))).toBe(true);
    expect(list.some(a => a.tone === 'cash' && /Shell invoice/i.test(a.head))).toBe(true);
    expect(list.some(a => a.tone === 'you' && /hasn’t heard from you/i.test(a.head))).toBe(true);

    // Priority order check: bad < goal < bank < cash < you
    expect(ALERT_PRIORITY.bad).toBeLessThan(ALERT_PRIORITY.goal);
    expect(ALERT_PRIORITY.goal).toBeLessThan(ALERT_PRIORITY.bank);
    expect(ALERT_PRIORITY.bank).toBeLessThan(ALERT_PRIORITY.cash);
    expect(ALERT_PRIORITY.cash).toBeLessThan(ALERT_PRIORITY.you);

    // Resolving issues removes them automatically (zero accumulation)
    s.state.x.feds.indicted = false;
    s.state.online.dark = false;
    s.state.x.finance.loans = [];
    s.state.x.finance.washes = [];
    s.state.jobs = [];
    op.memory = [];
    expect(collectSimAlerts(s)).toEqual([]);
  });
});
