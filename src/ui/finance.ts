import { money } from '../core/money';
import type { Game } from '../game/game';
import {
  FINANCE_CONF,
  contactOf,
  dropRetainer,
  financeBridge,
  financeChat,
  financeGate,
  financeGift,
  financeIntel,
  financeOf,
  financeReferralFor,
  financeRoleOf,
  loanFor,
  loanRate,
  paperTrailScrub,
  referToFinance,
  repayLoan,
  retainerActive,
  signRetainer,
  startShellWash,
  takeLoan,
  washFee,
  type FinanceRole,
} from '../sim/finance';
import { meet } from '../sim/needs';
import type { Person } from '../sim/sim';
import { memoryText } from '../sim/trust';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import { legalReferralRows } from './legal';
import type { Row, View } from './panel';

const signed = (n: number) => (n > 0 ? '+' : '') + n;
const mark = (g: Game, lot: number, label?: string) => {
  const q = lotPoint(g.city.lots[lotOf(lot)], 0);
  g.waypoint = { x: q.x, z: q.z, label: label ?? g.sim.lotName(lot) };
};

/** Reusable inbound referral rows for specialist peds (property owners, hotel managers, jewelers, laundromats, cartel). */
export function financeReferralRows(g: Game, p: Person): Row[] {
  const { sim } = g;
  const spec = financeReferralFor(sim, p);
  if (!spec) return [];
  const locked = p.rel < spec.needTrust;
  return [
    { h: 'Financial contacts', tone: 'bank' },
    {
      label: spec.label,
      note: locked ? `Needs ${spec.needTrust} trust with ${p.first}` : spec.note,
      off: locked,
      run: () => {
        const res = referToFinance(sim, p);
        if (res.ok && res.markLot !== undefined) mark(g, res.markLot, res.markLabel);
        return res;
      },
    },
  ];
}

function financeView(g: Game, p: Person, role: FinanceRole): View {
  const { sim } = g, s = sim.state;
  const c = contactOf(sim, role)!, conf = FINANCE_CONF[role];
  const gate = financeGate(sim, role);
  const loan = loanFor(sim, role);
  const activeRet = retainerActive(sim, role);

  const rows: Row[] = [
    {
      p: role === 'banker'
        ? 'Clean wealth manager — low-interest bridge loans, higher bank deposit caps & Old Money access. Refuses dirty cash, high Federal heat & cooked books.'
        : 'Off-the-books fixer — shell-LLC bulk cash laundering, fast juice loans, Cooked Books front buff & Federal paper-trail scrubs. Refuses marked heist bills.',
    },
  ];

  // Allow repaying an overdue loan even if gated!
  if (loan) {
    const canPay = role === 'banker' ? s.bank >= loan.owed : s.dirty >= loan.owed;
    rows.push(
      { h: loan.defaulted ? 'Overdue balance (DEFAULTED)' : 'Open credit line', tone: loan.defaulted ? 'bad' : 'goal', n: money(loan.owed) },
      {
        label: `Repay ${money(loan.owed)} (${role === 'banker' ? 'from clean bank' : 'in cash'})`,
        main: true,
        off: !canPay,
        note: loan.defaulted ? 'Settle to restore standing & deposit cap' : `Due by day ${loan.dueDay}`,
        run: () => { const r = repayLoan(sim, role); if (r.ok) g.sfx('cash'); return r; },
      },
    );
  }

  if (gate) {
    rows.push({ h: 'Access restricted', tone: 'bad' }, { p: gate });
    return {
      title: sim.name(p),
      tone: role === 'banker' ? 'bank' : 'goal',
      sub: `${conf.label} · ${sim.trustWord(p.rel)} (${signed(p.rel)})`,
      rows,
    };
  }

  // Talk & Trust
  rows.push(
    { h: 'Talk & trust' },
    {
      label: 'Catch up',
      note: role === 'banker' ? 'Trust +2 (+1 if $15k+ clean bank)' : 'Trust +2 (+1 if carrying $3k+ cash)',
      off: c.chatDay === s.day,
      run: () => financeChat(sim, role),
    },
    {
      label: `${conf.giftLabel} · ${money(conf.giftCost)}`,
      note: `Trust +${conf.giftTrust} (${role === 'banker' ? 'clean bank' : 'cash'})`,
      off: c.giftDay === s.day || (role === 'banker' ? s.bank < conf.giftCost : s.dirty < conf.giftCost),
      run: () => { const r = financeGift(sim, role); if (r.ok) g.sfx('cash'); return r; },
    },
  );

  // Weekly Retainer (Buff + Rivalry Trade-Off)
  rows.push({ h: role === 'banker' ? 'Preferred Client retainer' : 'Cooked Books retainer', tone: 'bank' });
  if (activeRet) {
    rows.push(
      { p: `Active through day ${c.retainerUntil}. ${role === 'banker' ? '+45% bank deposit cap, +8% clean shop income, -8% property cost.' : '+30% front laundering speed, -15% front heat.'}` },
      { label: 'Cancel retainer', note: role === 'accountant' ? 'Lets you work cleanly with Private Banker & Block Stewards again' : 'Ends weekly perks', run: () => dropRetainer(sim, role) },
    );
  } else {
    const clash = role === 'banker' && retainerActive(sim, 'accountant');
    rows.push({
      label: `Sign 7-day retainer · ${money(conf.retainerCost)}`,
      note: clash ? 'Cancel Crooked Accountant retainer first' : role === 'banker' ? '+45% deposit cap, +8% clean income, -8% property cost (clean bank)' : '+30% front laundering, -15% front heat (clashes with Banker & Block Stewards)',
      off: clash || (role === 'banker' ? s.bank < conf.retainerCost : s.dirty < conf.retainerCost),
      run: () => { const r = signRetainer(sim, role); if (r.ok) g.sfx('cash'); return r; },
    });
  }

  // Crooked Accountant: Shell-LLC Bulk Laundering & Paper-Trail Scrub
  if (role === 'accountant') {
    const fee = washFee(sim);
    const pending = financeOf(sim).washes;
    rows.push({ h: 'Shell-LLC bulk laundering', tone: 'cash', n: `${Math.round(fee * 100)}% fee · 2 days` });
    if (pending.length) {
      for (const w of pending) rows.push({ p: `Pending: ${money(w.net)} clearing into clean bank on day ${w.dueDay}.` });
    }
    for (const amt of FINANCE_CONF.accountant.washBatches) {
      const net = Math.round(amt * (1 - fee));
      rows.push({
        label: `Route ${money(amt)} cash → ${money(net)} bank`,
        note: `Clears in 2 days · minimal Federal exposure (${p.rel >= 18 ? 'trusted 9% rate' : '15% rate, 9% at 18+ trust'})`,
        off: s.dirty < amt,
        run: () => { const r = startShellWash(sim, amt); if (r.ok) g.sfx('cash'); return r; },
      });
    }
    const scrubCool = (c.scrubDay ?? -99) > s.day - FINANCE_CONF.accountant.scrubCool;
    rows.push(
      { h: 'Federal paper-trail scrub', tone: 'bad' },
      {
        label: `File shell scrub · ${money(FINANCE_CONF.accountant.scrubCost)}`,
        note: p.rel < FINANCE_CONF.accountant.scrubTrust ? `Needs ${FINANCE_CONF.accountant.scrubTrust} trust` : scrubCool ? 'Recently filed — wait a few days' : `Cuts Federal file by -${FINANCE_CONF.accountant.scrubCut}`,
        off: p.rel < FINANCE_CONF.accountant.scrubTrust || scrubCool || s.dirty < FINANCE_CONF.accountant.scrubCost || (s.x.feds?.file ?? 0) < 1,
        run: () => { const r = paperTrailScrub(sim); if (r.ok) g.sfx('cash'); return r; },
      },
    );
  }

  // Credit Lines / Loans
  if (!loan) {
    const rate = loanRate(sim, role);
    rows.push({ h: role === 'banker' ? 'Clean bridge loans' : 'Fast cash juice loans', tone: 'goal', n: `${Math.round(rate * 100)}% · 7 days` });
    for (const amt of conf.loans) {
      const needRel = amt >= 30000 ? 18 : amt >= 15000 ? 10 : 0;
      const owed = Math.round(amt * (1 + rate));
      rows.push({
        label: `Borrow ${money(amt)} (${role === 'banker' ? 'into clean bank' : 'dirty cash'})`,
        note: p.rel < needRel ? `Needs ${needRel} trust` : `Repay ${money(owed)} within 7 days`,
        off: p.rel < needRel || (role === 'banker' && retainerActive(sim, 'accountant')),
        run: () => { const r = takeLoan(sim, role, amt); if (r.ok) g.sfx('cash'); return r; },
      });
    }
  }

  // Intel & Web Connections
  const bridgeNeed = role === 'banker' ? 16 : 14;
  const bridgeCool = (c.bridgeDay ?? -99) > s.day - 4;
  rows.push(
    { h: 'Intel & connections', tone: 'bank' },
    {
      label: role === 'banker' ? 'Ask for tax-lien & market brief' : 'Run federal audit exposure scan',
      note: c.intelDay === s.day ? 'Already briefed today' : role === 'banker' ? '18% tax-lien property tip, compliance & coin trend' : 'Pinpoints your hottest business for Federal agents',
      off: c.intelDay === s.day,
      run: () => {
        const res = financeIntel(sim, role);
        if (res.ok && res.markLot !== undefined) mark(g, res.markLot, res.markLabel);
        return res;
      },
    },
    {
      label: role === 'banker' ? 'Ask for an Old Money introduction' : 'Ask for Shark Developer & City Broker intros',
      note: p.rel < bridgeNeed ? `Needs ${bridgeNeed} trust` : bridgeCool ? 'Recently used' : role === 'banker' ? 'Unlocks Old-money billionaire velvet rope (+6 trust)' : 'Warms up Shark Developer (+8) & reveals Tier 2 Broker',
      off: p.rel < bridgeNeed || bridgeCool,
      run: () => {
        const res = financeBridge(sim, role);
        if (res.ok && res.markLot !== undefined) mark(g, res.markLot, res.markLabel);
        return res;
      },
    },
  );

  rows.push(...legalReferralRows(g, p));
  if (p.memory.length) {
    rows.push({ h: 'What they remember', tone: 'you' }, ...p.memory.slice(0, 4).map(m => ({ mem: [signed(m.delta), memoryText(sim, p, m)] as [string, string] })));
  }

  return {
    title: sim.name(p),
    tone: role === 'banker' ? 'bank' : 'goal',
    sub: `${conf.label} · ${sim.trustWord(p.rel)} (${signed(p.rel)})`,
    rows,
  };
}

export const financeScreen: Screen = {
  meet(g, a) {
    if (!a.person || a.role !== 'finance') return null;
    const role = financeRoleOf(g.sim, a.person.id);
    if (!role) return null;
    meet(g.sim, a.person);
    return financeView(g, a.person, role);
  },
  talk(g, p) {
    return financeReferralRows(g, p);
  },
  shop(g, b, p) {
    if (b.faction > 0 || b.owner !== p.id) return [];
    return financeReferralRows(g, p);
  },
  page: {
    People(g) {
      const { sim } = g;
      const list = (['banker', 'accountant'] as FinanceRole[])
        .map(r => contactOf(sim, r))
        .filter((c): c is NonNullable<typeof c> => !!c && c.known);
      if (!list.length) return [];
      return [
        { h: 'Financial specialists', tone: 'bank' },
        ...list.map(c => {
          const p = sim.state.people[c.who], conf = FINANCE_CONF[c.role];
          const [h0, h1] = conf.hours;
          return {
            label: sim.name(p),
            note: `${conf.label} · ${sim.trustWord(p.rel)} (${signed(p.rel)}) · ${sim.lotName(c.lot)} (${h0} AM–${h1 - 12} PM)`,
            run: () => { mark(g, c.lot, sim.name(p)); return 'Marked on your map.'; },
          };
        }),
      ];
    },
  },
};
