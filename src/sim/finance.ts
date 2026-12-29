import { money } from '../core/money';
import { Rng, clamp, hashSeed } from '../core/rng';
import { lotOf, lotPoint } from '../world/city';
import { planOf } from '../world/interior';
import { brokerName, brokerOf, brokerPlace } from './brokers';
import { accountOf } from './cartel';
import { evidenceAt } from './feds';
import type { Feature } from './features';
import { theBank } from './heist';
import { deskOf } from './hotels';
import { BIG, newcomer } from './missions';
import { OWNER_PERSONAS, ownerTodayLot, ownersByPersona } from './owners';
import type { Person, Result, Sim } from './sim';

/**
 * Financial specialists: two contrasting high-level money peds with real trade-offs in the social web.
 *
 * 1. Private Banker (Clean):
 *    - Low-interest clean bridge loans into `state.bank`, Preferred Client retainer (+45% deposit cap, +8% clean income, -8% property cost),
 *      tax-lien intel, and direct vouches into Old Money, Hotels, and Jewelers.
 *    - Minuses: refuses dirty laundering, freezes out if Fed file >= 25 or indicted, refuses preferred status while retaining the
 *      Crooked Accountant, and loan default tanks bank deposit cap (-40%) & sours Old Money + Block Stewards (-10 trust).
 *
 * 2. Crooked Accountant (Dirty):
 *    - Shell-LLC bulk cash laundering ($2.5k–$15k into `state.bank` in 2 days at 15%->9% fee), fast dirty juice loans with no record check,
 *      Cooked Books retainer (+30% front laundering, -15% front heat), Paper-Trail Scrub (-12 Fed file), and bridges to Shark Developers,
 *      Slumlords, and Tier 2 Broker.
 *    - Minuses: refuses marked bank-heist bills (4-day lockout), Cooked Books clashes with Private Banker & Block Stewards,
 *      and loan default raises heat & sours Shark Developers + Slumlords (-10 trust).
 */

export type FinanceRole = 'banker' | 'accountant';

export interface FinanceLoan {
  role: FinanceRole;
  principal: number;
  owed: number;
  dueDay: number;
  defaulted?: boolean;
}

export interface ShellWash {
  amount: number;
  net: number;
  dueDay: number;
}

export interface FinanceContact {
  role: FinanceRole;
  who: number;
  lot: number;
  known: boolean;
  /** Last day of chat / gift / intel / bridge / scrub. */
  chatDay?: number;
  giftDay?: number;
  intelDay?: number;
  bridgeDay?: number;
  scrubDay?: number;
  /** Active weekly retainer expires after this day. */
  retainerUntil?: number;
  /** Lockout day (e.g., spooked by marked heist bills). */
  spookedUntil?: number;
}

export interface FinanceState {
  banker: FinanceContact | null;
  accountant: FinanceContact | null;
  loans: FinanceLoan[];
  washes: ShellWash[];
  referredBy: number[];
}

export const FINANCE_CONF = {
  banker: {
    label: 'Private banker',
    hours: [9, 17] as [number, number],
    giftLabel: 'Send a fine desk fountain pen',
    giftCost: 180,
    giftTrust: 6,
    retainerCost: 450,
    retainerDays: 7,
    loans: [5000, 15000, 30000] as const,
    baseRate: 0.08,
    trustedRate: 0.05,
    maxFedFile: 25,
  },
  accountant: {
    label: 'Crooked accountant',
    hours: [10, 18] as [number, number],
    giftLabel: 'Drop a discreet cash retainer envelope',
    giftCost: 150,
    giftTrust: 6,
    retainerCost: 350,
    retainerDays: 7,
    loans: [4000, 10000] as const,
    baseRate: 0.18,
    trustedRate: 0.14,
    washBatches: [2500, 7500, 15000] as const,
    washBaseFee: 0.15,
    washTrustedFee: 0.09,
    washDays: 2,
    scrubCost: 1200,
    scrubTrust: 18,
    scrubCool: 5,
    scrubCut: 12,
  },
} as const;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const financeOf = (sim: Sim): FinanceState => sim.state.x.finance;
export const contactOf = (sim: Sim, role: FinanceRole): FinanceContact | null => financeOf(sim)[role];
export const financePerson = (sim: Sim, role: FinanceRole): Person | undefined => {
  const c = contactOf(sim, role);
  return c ? sim.state.people[c.who] : undefined;
};
export const financeRoleOf = (sim: Sim, personId: number): FinanceRole | null => {
  const f = financeOf(sim);
  if (f.banker?.who === personId) return 'banker';
  if (f.accountant?.who === personId) return 'accountant';
  return null;
};

export const retainerActive = (sim: Sim, role: FinanceRole): boolean =>
  (contactOf(sim, role)?.retainerUntil ?? -1) >= sim.state.day;

export const loanFor = (sim: Sim, role: FinanceRole): FinanceLoan | undefined =>
  financeOf(sim).loans.find(l => l.role === role);

export const financeOpenNow = (sim: Sim, role: FinanceRole): boolean => {
  const [from, to] = FINANCE_CONF[role].hours;
  return sim.state.hour >= from && sim.state.hour < to;
};

// ---------- Spawning & self-discovery ----------

function pickOfficeLot(sim: Sim, rng: Rng, clean: boolean, avoid = -1): number {
  if (clean) {
    const bank = theBank(sim.city);
    if (bank) return bank.id;
  }
  const offices = sim.city.lots.filter(
    l => l.id !== sim.city.home && l.id !== avoid && !l.grown && !l.mark && !l.civic && planOf(sim.city, l.id).use === 'offices',
  );
  if (offices.length) {
    const sorted = [...offices].sort((a, b) =>
      clean ? (sim.state.wealth[sim.district(b.id)] ?? 1) - (sim.state.wealth[sim.district(a.id)] ?? 1)
        : (sim.state.wealth[sim.district(a.id)] ?? 1) - (sim.state.wealth[sim.district(b.id)] ?? 1),
    );
    return sorted[0].id;
  }
  const biz = sim.city.lots.filter(l => l.id !== sim.city.home && l.id !== avoid && l.biz && l.biz !== 'home');
  return biz.length ? rng.pick(biz).id : sim.city.home;
}

function ensureFinance(sim: Sim) {
  const F = financeOf(sim);
  const rng = new Rng(hashSeed(`finance:${sim.state.seed}`));
  const isBookkeeper = sim.state.x.story?.past === 'bookkeeper';
  if (!F.banker) {
    const lot = pickOfficeLot(sim, rng, true);
    const p = newcomer(sim, rng, lot);
    p.job = 'street';
    F.banker = { role: 'banker', who: p.id, lot, known: isBookkeeper };
    if (isBookkeeper) { p.met = true; sim.feel(p, 6, 'Former bookkeeper colleague', false); }
  }
  if (!F.accountant) {
    const lot = pickOfficeLot(sim, rng, false, F.banker.lot);
    const p = newcomer(sim, rng, lot);
    p.job = 'street';
    F.accountant = { role: 'accountant', who: p.id, lot, known: isBookkeeper };
    if (isBookkeeper) { p.met = true; sim.feel(p, 6, 'Old accounting circles', false); }
  }
  // Organic self-discovery once the player reaches scale.
  if (!F.banker.known && sim.state.bank >= 10000) {
    F.banker.known = true;
    const p = sim.state.people[F.banker.who];
    sim.say(`${sim.name(p)} (Private banker at ${sim.lotName(F.banker.lot)}, 9 AM–5 PM) sent a card after seeing your bank balance.`, 'good');
  }
  if (!F.accountant.known && ((sim.state.stats.earned ?? 0) >= 10000 || sim.owned().some(b => b.status === 'front'))) {
    F.accountant.known = true;
    const p = sim.state.people[F.accountant.who];
    sim.say(`Word got around about ${sim.name(p)} (Crooked accountant at ${sim.lotName(F.accountant.lot)}, 10 AM–6 PM).`, 'good');
  }
}

// ---------- Access Gates & Web Rivalry Checks ----------

export function financeGate(sim: Sim, role: FinanceRole): string | null {
  const c = contactOf(sim, role);
  if (!c) return 'Not available in this city.';
  if (!c.known) {
    return role === 'banker'
      ? '"Private banking is by introduction only — or $10,000 in clean deposits."'
      : '"I don’t take walk-ins. Get an introduction from a landlord, front shop, or cartel contact."';
  }
  if ((c.spookedUntil ?? -1) > sim.state.day) {
    return `"Not right now. Come back in ${c.spookedUntil! - sim.state.day} day(s) when the heat cools off."`;
  }
  if (role === 'banker') {
    if (sim.state.x.feds?.indicted) {
      return '"You have an active federal warrant. Our bank cannot touch your accounts."';
    }
    if ((sim.state.x.feds?.file ?? 0) >= FINANCE_CONF.banker.maxFedFile) {
      return `"Federal compliance flagged your name (Fed file ${Math.round(sim.state.x.feds.file)}/${FINANCE_CONF.banker.maxFedFile}). Clear it up before coming back."`;
    }
  }
  return null;
}

// ---------- Social Chat & Gift ----------

export function financeChat(sim: Sim, role: FinanceRole): Result {
  const gate = financeGate(sim, role);
  if (gate) return no(gate);
  const c = contactOf(sim, role)!, p = sim.state.people[c.who];
  if (c.chatDay === sim.state.day) return no(`You already spoke with ${p.first} today.`);
  c.chatDay = sim.state.day;
  sim.feel(p, 2, 'Caught up');
  let bonus = '';
  if (role === 'banker' && sim.state.bank >= 15000) {
    sim.feel(p, 1, 'Strong clean balance');
    bonus = ' (+1 bonus trust — strong clean balance)';
  } else if (role === 'accountant' && sim.state.dirty >= 3000) {
    sim.feel(p, 1, 'Heavy cash flow');
    bonus = ' (+1 bonus trust — serious cash volume)';
  }
  const line = role === 'banker'
    ? '"Clean statements open doors that cash in a shoebox never will."'
    : '"Every dollar has a story. My job is writing the one the IRS likes."';
  return ok(`${line}${bonus}`);
}

export function financeGift(sim: Sim, role: FinanceRole): Result {
  const gate = financeGate(sim, role);
  if (gate) return no(gate);
  const c = contactOf(sim, role)!, p = sim.state.people[c.who], conf = FINANCE_CONF[role];
  if (c.giftDay === sim.state.day) return no(`You already did that for ${p.first} today.`);
  if (role === 'banker') {
    if (sim.state.bank < conf.giftCost) return no(`You need ${money(conf.giftCost)} in your clean bank account.`);
    sim.state.bank -= conf.giftCost;
  } else {
    if (sim.state.dirty < conf.giftCost) return no(`You need ${money(conf.giftCost)} in cash.`);
    sim.state.dirty -= conf.giftCost;
  }
  c.giftDay = sim.state.day;
  sim.feel(p, conf.giftTrust, conf.giftLabel);
  return ok(
    role === 'banker'
      ? `"Tasteful. I’ll keep your file on the top of my desk." (+${conf.giftTrust} trust)`
      : `"Appreciated. Everything stays strictly off the ledger." (+${conf.giftTrust} trust)`,
  );
}

// ---------- Retainers (Active Buffs & Rivalry Trade-Off) ----------

export function signRetainer(sim: Sim, role: FinanceRole): Result {
  const gate = financeGate(sim, role);
  if (gate) return no(gate);
  const c = contactOf(sim, role)!, conf = FINANCE_CONF[role];
  if (retainerActive(sim, role)) return no(`Your retainer is already active through day ${c.retainerUntil}.`);
  if (role === 'banker' && (retainerActive(sim, 'accountant') || (sim.state.x.legal?.mob?.retainerUntil ?? -1) >= sim.state.day)) {
    return no('"Drop your dirty retainers (Crooked Accountant / Mob Attorney) first. I cannot certify accounts tied to underworld fixers."');
  }
  if (role === 'banker') {
    if (sim.state.bank < conf.retainerCost) return no(`Requires ${money(conf.retainerCost)} in your clean bank account.`);
    sim.state.bank -= conf.retainerCost;
  } else {
    if (sim.state.dirty < conf.retainerCost) return no(`Requires ${money(conf.retainerCost)} in cash.`);
    sim.state.dirty -= conf.retainerCost;
  }
  c.retainerUntil = sim.state.day + conf.retainerDays;
  sim.feel(sim.state.people[c.who], 3, 'Signed weekly retainer');
  return ok(
    role === 'banker'
      ? `Preferred Client retainer active for ${conf.retainerDays} days (+45% bank deposit cap, +8% clean shop income, -8% property buyout cost).`
      : `Cooked Books retainer active for ${conf.retainerDays} days (+30% front laundering speed, -15% heat at owned properties). Note: Private Banker & Block Stewards dislike shell books.`,
  );
}

export function dropRetainer(sim: Sim, role: FinanceRole): Result {
  const c = contactOf(sim, role);
  if (!c || !retainerActive(sim, role)) return no('No active retainer to cancel.');
  c.retainerUntil = sim.state.day - 1;
  return ok(`Cancelled your ${FINANCE_CONF[role].label.toLowerCase()} retainer.`);
}

// ---------- Loans (Clean Bridge Loan vs Dirty Juice Loan) ----------

export function loanRate(sim: Sim, role: FinanceRole): number {
  const p = financePerson(sim, role);
  const conf = FINANCE_CONF[role];
  return (p?.rel ?? 0) >= 16 ? conf.trustedRate : conf.baseRate;
}

export function takeLoan(sim: Sim, role: FinanceRole, amount: number): Result {
  const gate = financeGate(sim, role);
  if (gate) return no(gate);
  if (loanFor(sim, role)) return no('Pay off your current balance before borrowing again.');
  if (role === 'banker' && (retainerActive(sim, 'accountant') || (sim.state.x.legal?.mob?.retainerUntil ?? -1) >= sim.state.day)) {
    return no('"Cancel your dirty retainers (Crooked Accountant / Mob Attorney) first — underwriting won’t approve this."');
  }
  const p = financePerson(sim, role)!;
  if (amount >= 15000 && p.rel < 10) return no(`Needs 10 trust with ${p.first} for a ${money(amount)} line.`);
  if (amount >= 30000 && p.rel < 18) return no(`Needs 18 trust with ${p.first} for a ${money(amount)} line.`);
  const rate = loanRate(sim, role);
  const owed = Math.round(amount * (1 + rate));
  if (role === 'banker') sim.state.bank += amount;
  else sim.state.dirty += amount;
  financeOf(sim).loans.push({ role, principal: amount, owed, dueDay: sim.state.day + 7 });
  return ok(
    role === 'banker'
      ? `${money(amount)} wired into your clean bank account. Repay ${money(owed)} (${Math.round(rate * 100)}%) by day ${sim.state.day + 7}.`
      : `${money(amount)} handed over in cash. Repay ${money(owed)} (${Math.round(rate * 100)}% juice) by day ${sim.state.day + 7}.`,
  );
}

export function repayLoan(sim: Sim, role: FinanceRole): Result {
  const F = financeOf(sim);
  const loan = loanFor(sim, role);
  if (!loan) return no('You have no open balance here.');
  if (role === 'banker') {
    if (sim.state.bank < loan.owed) return no(`You need ${money(loan.owed)} in your clean bank account.`);
    sim.state.bank -= loan.owed;
  } else {
    if (sim.state.dirty < loan.owed) return no(`You need ${money(loan.owed)} in cash.`);
    sim.state.dirty -= loan.owed;
  }
  F.loans = F.loans.filter(l => l !== loan);
  const p = financePerson(sim, role);
  if (p) sim.feel(p, loan.defaulted ? 2 : 5, loan.defaulted ? 'Settled overdue debt' : 'Repaid loan on time');
  return ok(`Paid ${money(loan.owed)} in full. Your credit line is clear.`);
}

// ---------- Crooked Accountant: Shell-LLC Bulk Laundering & Paper-Trail Scrub ----------

export function washFee(sim: Sim): number {
  const p = financePerson(sim, 'accountant');
  return (p?.rel ?? 0) >= 18 ? FINANCE_CONF.accountant.washTrustedFee : FINANCE_CONF.accountant.washBaseFee;
}

export function startShellWash(sim: Sim, amount: number): Result {
  const gate = financeGate(sim, 'accountant');
  if (gate) return no(gate);
  const c = contactOf(sim, 'accountant')!, p = sim.state.people[c.who];
  if (sim.state.x.heist?.marked > sim.now()) {
    c.spookedUntil = sim.state.day + 4;
    sim.feel(p, -8, 'Brought marked heist bills into their office');
    return no('"Are you insane?! Those bills are marked from a bank job! Get out — don’t come back for 4 days."');
  }
  if (sim.state.dirty < amount) return no(`You need ${money(amount)} in cash.`);
  const fee = washFee(sim);
  const net = Math.round(amount * (1 - fee));
  sim.state.dirty -= amount;
  financeOf(sim).washes.push({ amount, net, dueDay: sim.state.day + FINANCE_CONF.accountant.washDays });
  // Minimal Federal exposure compared to raw bank deposits.
  if (sim.state.x.feds) sim.state.x.feds.file = clamp(sim.state.x.feds.file + 1, 0, 100);
  sim.feel(p, 2, 'Routed cash through shell invoices');
  return ok(`${money(amount)} routed through shell LLCs. ${money(net)} (${Math.round(fee * 100)}% fee) clears into your bank on day ${sim.state.day + FINANCE_CONF.accountant.washDays}.`);
}

export function paperTrailScrub(sim: Sim): Result {
  const gate = financeGate(sim, 'accountant');
  if (gate) return no(gate);
  const c = contactOf(sim, 'accountant')!, p = sim.state.people[c.who], conf = FINANCE_CONF.accountant;
  if (p.rel < conf.scrubTrust) return no(`Needs ${conf.scrubTrust} trust with ${p.first}.`);
  if ((c.scrubDay ?? -99) > sim.state.day - conf.scrubCool) return no(`Wait ${conf.scrubCool - (sim.state.day - (c.scrubDay ?? 0))} more day(s) before filing another scrub.`);
  if (sim.state.dirty < conf.scrubCost) return no(`Requires ${money(conf.scrubCost)} in cash.`);
  if ((sim.state.x.feds?.file ?? 0) < 1) return no('Your federal file is already clean.');
  sim.state.dirty -= conf.scrubCost;
  c.scrubDay = sim.state.day;
  sim.state.x.feds.file = Math.max(0, sim.state.x.feds.file - conf.scrubCut);
  return ok(`${p.first} buried the paper trail under three shell filings (Federal file -${conf.scrubCut}).`);
}

// ---------- Financial Intel & Outbound Web Bridges ----------

export interface FinanceResult extends Result {
  markLot?: number;
  markLabel?: string;
}

export function financeIntel(sim: Sim, role: FinanceRole): FinanceResult {
  const gate = financeGate(sim, role);
  if (gate) return no(gate);
  const c = contactOf(sim, role)!, p = sim.state.people[c.who];
  if (c.intelDay === sim.state.day) return no(`${p.first} already briefed you today.`);
  c.intelDay = sim.state.day;

  if (role === 'banker') {
    const prime = sim.state.biz
      .filter(b => b.lot < 1000 && b.faction === -1 && b.status === 'free' && sim.kind(b) !== 'bank')
      .sort((a, b) => sim.buyValue(b) - sim.buyValue(a))[0];
    const fedNote = (sim.state.x.feds?.file ?? 0) >= 15
      ? `Compliance warning: federal file at ${Math.round(sim.state.x.feds.file)}/100.`
      : 'Your clean statements look spotless to compliance.';
    const coin = sim.state.online;
    const coinTrend = coin.coinPrice > coin.coinWas ? 'trending up' : coin.coinPrice < coin.coinWas ? 'dipping' : 'flat';
    if (prime) {
      sim.state.x.missions.tips[prime.lot] = sim.now() + BIG.tipHours;
      return {
        ok: true,
        text: `Tax-lien tip: ${sim.lotName(prime.lot)} is 18% off for 4 days. ${fedNote} Coin is ${money(coin.coinPrice)} (${coinTrend}).`,
        markLot: prime.lot,
        markLabel: sim.lotName(prime.lot),
      };
    }
    return ok(`${fedNote} Coin is ${money(coin.coinPrice)} (${coinTrend}).`);
  }

  // Crooked Accountant: audit exposure scan across player's owned businesses.
  const owned = sim.owned().filter(b => b.lot !== sim.city.home);
  const hot = owned
    .map(b => ({ b, ev: evidenceAt(sim, b) }))
    .sort((a, b) => (b.ev.machines.length * 10 + b.ev.goods) - (a.ev.machines.length * 10 + a.ev.goods))[0];
  if (!hot || (hot.ev.machines.length === 0 && hot.ev.goods === 0)) {
    return ok(`Audit scan clean — none of your properties show exposed contraband or shady equipment. Fed file: ${Math.round(sim.state.x.feds?.file ?? 0)}/100.`);
  }
  return {
    ok: true,
    text: `Audit warning: ${sim.lotName(hot.b.lot)} is your biggest federal exposure (${hot.ev.machines.length} shady machines, ${hot.ev.goods} unhidden contraband). Fed file: ${Math.round(sim.state.x.feds?.file ?? 0)}/100.`,
    markLot: hot.b.lot,
    markLabel: sim.lotName(hot.b.lot),
  };
}

export function financeBridge(sim: Sim, role: FinanceRole): FinanceResult {
  const gate = financeGate(sim, role);
  if (gate) return no(gate);
  const c = contactOf(sim, role)!, p = sim.state.people[c.who];
  if ((c.bridgeDay ?? -99) > sim.state.day - 4) return no(`${p.first} already made an introduction recently.`);

  if (role === 'banker') {
    if (p.rel < 16) return no(`Needs 16 trust with ${p.first}.`);
    const oldMoney = ownersByPersona(sim, 'old_money').find(o => !o.vouched) ?? ownersByPersona(sim, 'old_money')[0];
    if (oldMoney) {
      const boss = sim.state.people[oldMoney.who];
      oldMoney.vouched = true;
      boss.met = true;
      sim.feel(boss, 6, `${p.first} (Private banker) vouched for you`);
      c.bridgeDay = sim.state.day;
      const lot = ownerTodayLot(sim, oldMoney);
      return {
        ok: true,
        text: `${p.first} introduced you to ${sim.name(boss)} (${OWNER_PERSONAS.old_money.label}, velvet rope unlocked, +6 trust) — visiting ${sim.lotName(lot)}.`,
        markLot: lot,
        markLabel: sim.name(boss),
      };
    }
    return no('No Old Money contacts to introduce right now.');
  }

  // Crooked Accountant -> Shark Developer (+8) & Tier 2 City Broker
  if (p.rel < 14) return no(`Needs 14 trust with ${p.first}.`);
  const dev = ownersByPersona(sim, 'developer')[0];
  const t2 = brokerOf(sim, 2);
  const notes: string[] = [];
  let markLot: number | undefined;
  let markLabel: string | undefined;
  if (dev) {
    const boss = sim.state.people[dev.who];
    boss.met = true;
    sim.feel(boss, 8, `${p.first} vouched for your numbers`);
    markLot = ownerTodayLot(sim, dev);
    markLabel = sim.name(boss);
    notes.push(`introduced you to ${sim.name(boss)} (Shark developer, +8 trust)`);
  }
  if (t2) {
    t2.known = true;
    if (markLot === undefined) { markLot = lotOf(brokerPlace(sim, t2)); markLabel = brokerName(t2); }
    notes.push(`passed along ${brokerName(t2)}’s upstairs office (Tier 2 City broker)`);
  }
  if (!notes.length) return no('No contacts available right now.');
  c.bridgeDay = sim.state.day;
  return { ok: true, text: `${p.first} ${notes.join(' and ')}.`, markLot, markLabel };
}

// ---------- Inbound Referrals into Banker / Accountant ----------

export interface FinanceReferralSpec {
  role: FinanceRole;
  needTrust: number;
  label: string;
  note: string;
}

export function financeReferralFor(sim: Sim, p: Person): FinanceReferralSpec | null {
  const F = financeOf(sim);
  if (F.referredBy.includes(p.id) || financeRoleOf(sim, p.id)) return null;

  // Hotel Manager or Jewelry Store -> Private Banker
  if (!F.banker?.known && (deskOf(sim, p) || sim.state.biz.some(b => b.owner === p.id && sim.kind(b) === 'jewelry'))) {
    return {
      role: 'banker',
      needTrust: 12,
      label: 'Ask for a private banker introduction',
      note: 'Unlocks the Clean Private Banker (bridge loans, deposit cap & Old Money path)',
    };
  }
  // Laundromat / Print / Pawn / Cartel -> Crooked Accountant
  const isDirtyShop = sim.state.biz.some(b => b.owner === p.id && ['laundry', 'print', 'pawn'].includes(sim.kind(b)));
  const isCartel = accountOf(sim, 'brick').who === p.id || accountOf(sim, 'sparkle').who === p.id;
  if (!F.accountant?.known && (isDirtyShop || isCartel)) {
    return {
      role: 'accountant',
      needTrust: 10,
      label: 'Ask who handles their off-the-books accounting',
      note: 'Unlocks the Crooked Accountant (shell laundering, cooked books & Fed scrub)',
    };
  }
  // Property Owners -> Old Money / Steward refer Banker; Slumlord / Developer refer Accountant
  const owner = sim.state.x.owners?.list.find(o => o.who === p.id);
  if (owner) {
    if ((owner.persona === 'old_money' || owner.persona === 'neighborhood') && !F.banker?.known) {
      return {
        role: 'banker',
        needTrust: 10,
        label: 'Ask for a private banker referral',
        note: 'Unlocks the Clean Private Banker (+6 trust)',
      };
    }
    if ((owner.persona === 'slumlord' || owner.persona === 'developer') && !F.accountant?.known) {
      return {
        role: 'accountant',
        needTrust: 10,
        label: 'Ask who structures their shell LLCs',
        note: 'Unlocks the Crooked Accountant (+6 trust)',
      };
    }
  }
  return null;
}

export function referToFinance(sim: Sim, p: Person): FinanceResult {
  const spec = financeReferralFor(sim, p);
  if (!spec) return no(`${p.first} doesn’t have a financial contact for you.`);
  if (p.rel < spec.needTrust) return no(`Needs ${spec.needTrust} trust with ${p.first}.`);
  const F = financeOf(sim), c = contactOf(sim, spec.role);
  if (!c) return no('Contact unavailable.');
  F.referredBy.push(p.id);
  c.known = true;
  const target = sim.state.people[c.who];
  target.met = true;
  sim.feel(target, 6, `${p.first} referred you`);
  return {
    ok: true,
    text: `${p.first} introduced you to ${sim.name(target)} (${FINANCE_CONF[spec.role].label}, +6 trust) — at ${sim.lotName(c.lot)}.`,
    markLot: c.lot,
    markLabel: sim.name(target),
  };
}

// ---------- Daily Settlement & Feature Hooks ----------

function dailyFinance(sim: Sim) {
  ensureFinance(sim);
  const F = financeOf(sim), day = sim.state.day;

  // 1. Settle completed shell-LLC washes into clean bank.
  const remaining: ShellWash[] = [];
  for (const w of F.washes) {
    if (day >= w.dueDay) {
      sim.state.bank += w.net;
      sim.say(`Shell invoice cleared: ${money(w.net)} landed in your clean bank account.`, 'good');
    } else {
      remaining.push(w);
    }
  }
  F.washes = remaining;

  // 2. Check overdue loans & trigger cross-web default debuffs.
  for (const loan of F.loans) {
    if (day > loan.dueDay && !loan.defaulted) {
      loan.defaulted = true;
      const p = financePerson(sim, loan.role);
      if (p) sim.feel(p, -15, 'Defaulted on loan');
      if (loan.role === 'banker') {
        for (const o of [...ownersByPersona(sim, 'old_money'), ...ownersByPersona(sim, 'neighborhood')]) {
          sim.feel(sim.state.people[o.who], -10, 'Heard you defaulted at the private bank');
        }
        sim.say(`Defaulted on your Private Banker loan (${money(loan.owed)})! Bank deposit cap slashed (-40%) and word leaked to Old Money & Block Stewards.`, 'bad');
      } else {
        for (const o of [...ownersByPersona(sim, 'developer'), ...ownersByPersona(sim, 'slumlord')]) {
          sim.feel(sim.state.people[o.who], -10, 'Heard you stiffed the accountant');
        }
        const d = sim.district(contactOf(sim, 'accountant')?.lot ?? sim.city.home);
        sim.state.heat[d] = clamp((sim.state.heat[d] ?? 0) + 12, 0, 100);
        sim.say(`Defaulted on your Crooked Accountant juice loan (${money(loan.owed)})! Heat spiked and word reached Shark Developers & Slumlords.`, 'bad');
      }
    }
  }
}

export const finance = {
  fresh: (): FinanceState => ({ banker: null, accountant: null, loans: [], washes: [], referredBy: [] }),
  ready: ensureFinance,
  hour: ensureFinance,
  day: dailyFinance,
  bend(sim, what, _p, lot) {
    const F = financeOf(sim);
    if (!F) return 1;
    if (what === 'deposit') {
      if (loanFor(sim, 'banker')?.defaulted) return 0.6;
      if (retainerActive(sim, 'banker')) return 1.45;
    }
    if (what === 'income' && retainerActive(sim, 'banker')) return 1.08;
    if (what === 'property' && retainerActive(sim, 'banker')) return 0.92;
    if (what === 'launder' && retainerActive(sim, 'accountant')) return 1.3;
    if (what === 'heat' && retainerActive(sim, 'accountant') && lot !== undefined && sim.bizAt(lot)?.faction === 0) return 0.85;
    return 1;
  },
} satisfies Feature<FinanceState>;

export const financeDoor = (sim: Sim, role: FinanceRole) => {
  const c = contactOf(sim, role);
  return c ? lotPoint(sim.city.lots[lotOf(c.lot)], 0) : null;
};
