import { money } from '../core/money';
import { Rng, hashSeed } from '../core/rng';
import { lotOf, lotPoint } from '../world/city';
import { planOf } from '../world/interior';
import { brokerName, brokerOf, brokerPlace } from './brokers';
import { accountOf } from './cartel';
import { acquit, inJail } from './crew';
import { sleuths } from './detective';
import type { Feature } from './features';
import { contactOf as financeContact, financeRoleOf, retainerActive as financeRetainer } from './finance';
import { deskOf } from './hotels';
import { newcomer } from './missions';
import { OWNER_PERSONAS, ownerTodayLot, ownersByPersona } from './owners';
import { officers, sergeantPost } from './precinct';
import type { Person, Result, Sim } from './sim';
import { seeCop } from './unlocks';

/**
 * Legal specialists: 3-tier / clean-vs-dirty defense attorneys wired into the social web.
 *
 * 1. Strip-Mall Criminal Lawyer (Entry-Level, 9 AM – 7 PM):
 *    - Approachable right away (cash or bank). Covers all bases modestly: Fed motion (-8), warrant defense (-22),
 *      crew bailout ($900), light detective cool-off (-10 lean), basic retainer (-12% fines).
 *    - At 14+ trust, can refer you up to either the White-Shoe Defense Attorney (if clean) or Mob Defense Attorney.
 *
 * 2. White-Shoe Defense Attorney (Elite Clean Mirror, 9 AM – 5 PM):
 *    - Clean bank only. Gated by clean intro (Old Money, Private Banker, Block Steward, Hotel, Strip-Mall) or $20k clean bank.
 *    - Pluses: strong Fed motions (-16) & warrant dismissal (-38), fast crew acquittal ($700), Legal Shield retainer
 *      (-30% fines, -20% owned-business heat), and vouches to Old Money, Private Banker & City Hall (+3 Council Influence).
 *    - Minuses: refuses dirty cash & witness suppression; clashes with Mob Attorney & Crooked Accountant retainers.
 *
 * 3. Mob Defense Attorney (Elite Dirty Mirror / Consigliere, 10 AM – 6 PM):
 *    - Dirty cash friendly. Gated by underworld intro (Slumlord, Shark Developer, Crooked Accountant, Cartel, Strip-Mall)
 *      or $25k earned / 2+ fronts.
 *    - Pluses: Fix the Docket (-16 Fed / -38 warrant in cash), Suppress Evidence (-25 detective lean, clears open thefts,
 *      -15 district heat), fast crew spring ($800), Consigliere retainer (-25% fines, -20% bribes, -35% rat odds),
 *      and bridges to Crooked Accountant, Crooked Sergeants, Shark Developer & Tier 2/3 Brokers.
 *    - Minuses: Consigliere retainer clashes with White-Shoe Attorney, Private Banker & Block Stewards.
 */

export type LawyerRole = 'strip_mall' | 'white_shoe' | 'mob';
export const LAWYER_ROLES: LawyerRole[] = ['strip_mall', 'white_shoe', 'mob'];

export interface LawyerContact {
  role: LawyerRole;
  who: number;
  lot: number;
  known: boolean;
  chatDay?: number;
  giftDay?: number;
  motionDay?: number;
  suppressDay?: number;
  bridgeDay?: number;
  retainerUntil?: number;
}

export interface LegalState {
  strip_mall: LawyerContact | null;
  white_shoe: LawyerContact | null;
  mob: LawyerContact | null;
  referredBy: number[];
}

export interface LawyerSpec {
  role: LawyerRole;
  label: string;
  tagline: string;
  hours: [number, number];
  /** Whether services are paid strictly from clean bank ('bank'), dirty cash ('cash'), or either ('any'). */
  payMode: 'bank' | 'cash' | 'any';
  giftLabel: string;
  giftCost: number;
  giftTrust: number;
  retainerCost: number;
  retainerDays: number;
  motionCost: number;
  motionCut: number;
  motionCool: number;
  warrantCost: number;
  warrantTrustedCost: number;
  warrantCut: number;
  bailCost: number;
  suppressCost: number;
  suppressLean: number;
}

export const LAWYER_CONF: Record<LawyerRole, LawyerSpec> = {
  strip_mall: {
    role: 'strip_mall',
    label: 'Strip-mall criminal lawyer',
    tagline: 'Entry-level bus-bench attorney — covers all bases modestly (cash or bank) and knows who to call next',
    hours: [9, 19],
    payMode: 'any',
    giftLabel: 'Bring coffee & a fresh box of cigars',
    giftCost: 90,
    giftTrust: 5,
    retainerCost: 250,
    retainerDays: 7,
    motionCost: 1200,
    motionCut: 8,
    motionCool: 4,
    warrantCost: 3500,
    warrantTrustedCost: 2900,
    warrantCut: 22,
    bailCost: 900,
    suppressCost: 650,
    suppressLean: 10,
  },
  white_shoe: {
    role: 'white_shoe',
    label: 'White-shoe defense attorney',
    tagline: 'Elite clean downtown partner — powerhouse federal dismissals, crew acquittals, Legal Shield & Old Money ties',
    hours: [9, 17],
    payMode: 'bank',
    giftLabel: 'Send vintage scotch to the firm',
    giftCost: 220,
    giftTrust: 6,
    retainerCost: 550,
    retainerDays: 7,
    motionCost: 1800,
    motionCut: 16,
    motionCool: 3,
    warrantCost: 4200,
    warrantTrustedCost: 3200,
    warrantCut: 38,
    bailCost: 700,
    suppressCost: 0,
    suppressLean: 0,
  },
  mob: {
    role: 'mob',
    label: 'Mob defense attorney',
    tagline: 'High-powered dirty consigliere — cash-only federal fixes, witness suppression, anti-rat retainer & crooked cop pull',
    hours: [10, 18],
    payMode: 'cash',
    giftLabel: 'Leave an unmarked envelope on the desk',
    giftCost: 200,
    giftTrust: 6,
    retainerCost: 500,
    retainerDays: 7,
    motionCost: 2000,
    motionCut: 16,
    motionCool: 3,
    warrantCost: 4800,
    warrantTrustedCost: 3600,
    warrantCut: 38,
    bailCost: 800,
    suppressCost: 1400,
    suppressLean: 25,
  },
};

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const legalOf = (sim: Sim): LegalState => sim.state.x.legal;
export const lawyerContact = (sim: Sim, role: LawyerRole): LawyerContact | null => legalOf(sim)[role];
export const lawyerPerson = (sim: Sim, role: LawyerRole): Person | undefined => {
  const c = lawyerContact(sim, role);
  return c ? sim.state.people[c.who] : undefined;
};
export const lawyerRoleOf = (sim: Sim, personId: number): LawyerRole | null => {
  const L = legalOf(sim);
  for (const r of LAWYER_ROLES) if (L[r]?.who === personId) return r;
  return null;
};

export const legalRetainerActive = (sim: Sim, role: LawyerRole): boolean =>
  (lawyerContact(sim, role)?.retainerUntil ?? -1) >= sim.state.day;

export const lawyerOpenNow = (sim: Sim, role: LawyerRole): boolean => {
  const [from, to] = LAWYER_CONF[role].hours;
  return sim.state.hour >= from && sim.state.hour < to;
};

/** Helper to charge clean bank, dirty cash, or either ('any' tries cash first, then bank). */
function charge(sim: Sim, mode: LawyerSpec['payMode'], amount: number): string | null {
  if (mode === 'bank') {
    if (sim.state.bank < amount) return `Requires ${money(amount)} in your clean bank account.`;
    sim.state.bank -= amount;
    return null;
  }
  if (mode === 'cash') {
    if (sim.state.dirty < amount) return `Requires ${money(amount)} in cash.`;
    sim.state.dirty -= amount;
    return null;
  }
  if (sim.state.dirty >= amount) { sim.state.dirty -= amount; return null; }
  if (sim.state.bank >= amount) { sim.state.bank -= amount; return null; }
  return `Requires ${money(amount)} (cash or clean bank).`;
}

export function canAfford(sim: Sim, mode: LawyerSpec['payMode'], amount: number): boolean {
  if (mode === 'bank') return sim.state.bank >= amount;
  if (mode === 'cash') return sim.state.dirty >= amount;
  return sim.state.dirty >= amount || sim.state.bank >= amount;
}

// ---------- Spawning & self-discovery ----------

function pickLawLot(sim: Sim, rng: Rng, role: LawyerRole, avoid: number[]): number {
  const offices = sim.city.lots.filter(
    l => l.id !== sim.city.home && !avoid.includes(l.id) && !l.grown && !l.mark && !l.civic && planOf(sim.city, l.id).use === 'offices',
  );
  if (role === 'white_shoe' && offices.length) {
    return [...offices].sort((a, b) => (sim.state.wealth[sim.district(b.id)] ?? 1) - (sim.state.wealth[sim.district(a.id)] ?? 1))[0].id;
  }
  if (role === 'mob' && offices.length) {
    return [...offices].sort((a, b) => (sim.state.wealth[sim.district(a.id)] ?? 1) - (sim.state.wealth[sim.district(b.id)] ?? 1))[0].id;
  }
  const storefronts = sim.city.lots.filter(
    l => l.id !== sim.city.home && !avoid.includes(l.id) && l.biz && l.biz !== 'bank' && l.biz !== 'home',
  );
  if (storefronts.length) return rng.pick(storefronts).id;
  return sim.city.home;
}

function ensureLawyers(sim: Sim) {
  const L = legalOf(sim);
  const rng = new Rng(hashSeed(`legal:${sim.state.seed}`));
  const used: number[] = [];
  if (L.strip_mall) used.push(L.strip_mall.lot);
  if (L.white_shoe) used.push(L.white_shoe.lot);
  if (L.mob) used.push(L.mob.lot);

  if (!L.strip_mall) {
    const lot = pickLawLot(sim, rng, 'strip_mall', used);
    used.push(lot);
    const p = newcomer(sim, rng, lot);
    p.job = 'street';
    // Stays hidden from the People page until met in person, arrested, or a Federal/jail issue arises.
    L.strip_mall = { role: 'strip_mall', who: p.id, lot, known: false };
  }
  if (!L.white_shoe) {
    const lot = pickLawLot(sim, rng, 'white_shoe', used);
    used.push(lot);
    const p = newcomer(sim, rng, lot);
    p.job = 'street';
    L.white_shoe = { role: 'white_shoe', who: p.id, lot, known: false };
  }
  if (!L.mob) {
    const lot = pickLawLot(sim, rng, 'mob', used);
    used.push(lot);
    const p = newcomer(sim, rng, lot);
    p.job = 'street';
    L.mob = { role: 'mob', who: p.id, lot, known: false };
  }

  // Organic discovery once the player needs legal help or reaches scale.
  if (!L.strip_mall.known && (sim.state.x.feds?.known || (sim.state.x.feds?.file ?? 0) > 0 || jailedCrew(sim).length > 0)) {
    L.strip_mall.known = true;
    const p = sim.state.people[L.strip_mall.who];
    sim.say(`Need legal help? ${sim.name(p)} (Strip-mall criminal lawyer) works out of ${sim.lotName(L.strip_mall.lot)}, 9 AM–7 PM.`, 'good');
  }
  if (!L.white_shoe.known && sim.state.bank >= 20000 && (sim.state.x.feds?.file ?? 0) < 25) {
    L.white_shoe.known = true;
    const p = sim.state.people[L.white_shoe.who];
    sim.say(`${sim.name(p)} (White-shoe defense attorney at ${sim.lotName(L.white_shoe.lot)}, 9 AM–5 PM) sent a partner’s card.`, 'good');
  }
  if (!L.mob.known && ((sim.state.stats.earned ?? 0) >= 25000 || sim.owned().filter(b => b.status === 'front').length >= 2)) {
    L.mob.known = true;
    const p = sim.state.people[L.mob.who];
    sim.say(`Word on the street points to ${sim.name(p)} (Mob defense attorney at ${sim.lotName(L.mob.lot)}, 10 AM–6 PM).`, 'good');
  }
}

// ---------- Access Gates & Clean/Dirty Rivalry ----------

export function lawyerGate(sim: Sim, role: LawyerRole): string | null {
  const c = lawyerContact(sim, role);
  if (!c) return 'Not available in this city.';
  if (role === 'strip_mall') return null;
  if (!c.known) {
    return role === 'white_shoe'
      ? '"By partner referral only — earn an introduction from Old Money, the Private Banker, a Block Steward, or a Strip-Mall Lawyer (or hold $20,000 clean bank)."'
      : '"I don’t take walk-ins off the street. Get an introduction from a Slumlord, Shark Developer, Crooked Accountant, Cartel, or Strip-Mall Lawyer."';
  }
  if (role === 'white_shoe') {
    if (legalRetainerActive(sim, 'mob') || financeRetainer(sim, 'accountant')) {
      return '"Conflict of interest. Drop your dirty retainers (Mob Attorney / Crooked Accountant) before stepping into our firm."';
    }
  }
  return null;
}

// ---------- Chat & Gift ----------

export function lawyerChat(sim: Sim, role: LawyerRole): Result {
  const gate = lawyerGate(sim, role);
  if (gate) return no(gate);
  const c = lawyerContact(sim, role)!, p = sim.state.people[c.who];
  if (c.chatDay === sim.state.day) return no(`You already spoke with ${p.first} today.`);
  c.chatDay = sim.state.day;
  sim.feel(p, 2, 'Caught up');
  let extra = '';
  if (role === 'white_shoe' && sim.state.bank >= 20000) {
    sim.feel(p, 1, 'Solid clean retainer base');
    extra = ' (+1 bonus trust — clean bankroll)';
  } else if (role === 'mob' && sim.state.dirty >= 4000) {
    sim.feel(p, 1, 'Serious cash client');
    extra = ' (+1 bonus trust — cash ready)';
  }
  const line = role === 'strip_mall'
    ? '"Saw my face on the bus bench, huh? Don’t talk to cops—talk to me."'
    : role === 'white_shoe'
      ? '"The law is written in clean ink. Keep your accounts spotless and judges listen."'
      : '"Evidence disappears, witnesses get forgetful, and dockets get delayed. That’s what you pay me for."';
  return ok(`${line}${extra}`);
}

export function lawyerGift(sim: Sim, role: LawyerRole): Result {
  const gate = lawyerGate(sim, role);
  if (gate) return no(gate);
  const c = lawyerContact(sim, role)!, p = sim.state.people[c.who], conf = LAWYER_CONF[role];
  if (c.giftDay === sim.state.day) return no(`You already did that for ${p.first} today.`);
  const err = charge(sim, conf.payMode, conf.giftCost);
  if (err) return no(err);
  c.giftDay = sim.state.day;
  sim.feel(p, conf.giftTrust, conf.giftLabel);
  return ok(
    role === 'strip_mall' ? `"Appreciate it! Keep my card in your wallet." (+${conf.giftTrust} trust)`
      : role === 'white_shoe' ? `"Generous. Our firm values loyal clients." (+${conf.giftTrust} trust)`
        : `"Smart move. My phone stays on for you day and night." (+${conf.giftTrust} trust)`,
  );
}

// ---------- Retainers ----------

export function signLegalRetainer(sim: Sim, role: LawyerRole): Result {
  const gate = lawyerGate(sim, role);
  if (gate) return no(gate);
  const c = lawyerContact(sim, role)!, conf = LAWYER_CONF[role];
  if (legalRetainerActive(sim, role)) return no(`Your retainer is already active through day ${c.retainerUntil}.`);
  if (role === 'white_shoe' && (legalRetainerActive(sim, 'mob') || financeRetainer(sim, 'accountant'))) {
    return no('"Cancel your Mob Attorney or Crooked Accountant retainer first."');
  }
  const err = charge(sim, conf.payMode, conf.retainerCost);
  if (err) return no(err);
  c.retainerUntil = sim.state.day + conf.retainerDays;
  sim.feel(sim.state.people[c.who], 3, 'Signed legal retainer');
  return ok(
    role === 'strip_mall' ? `Basic Legal Retainer active for ${conf.retainerDays} days (-12% arrest fines).`
      : role === 'white_shoe' ? `Legal Shield Retainer active for ${conf.retainerDays} days (-30% arrest fines, -20% heat at owned properties).`
        : `Consigliere Retainer active for ${conf.retainerDays} days (-25% arrest fines, -20% bribe costs, -35% crew rat odds). Note: clashes with White-Shoe Attorney, Private Banker & Block Stewards.`,
  );
}

export function dropLegalRetainer(sim: Sim, role: LawyerRole): Result {
  const c = lawyerContact(sim, role);
  if (!c || !legalRetainerActive(sim, role)) return no('No active retainer to cancel.');
  c.retainerUntil = sim.state.day - 1;
  return ok(`Cancelled your ${LAWYER_CONF[role].label.toLowerCase()} retainer.`);
}

// ---------- Core Legal Services: Federal Motions, Crew Bailout, Suppress Evidence ----------

export function fileFedMotion(sim: Sim, role: LawyerRole): Result {
  const gate = lawyerGate(sim, role);
  if (gate) return no(gate);
  const c = lawyerContact(sim, role)!, p = sim.state.people[c.who], conf = LAWYER_CONF[role];
  const f = sim.state.x.feds;
  if ((c.motionDay ?? -99) > sim.state.day - conf.motionCool) {
    return no(`Motions are pending. Wait ${conf.motionCool - (sim.state.day - (c.motionDay ?? 0))} more day(s).`);
  }
  if (!f.indicted && f.file < 1) return no('Federal agents have nothing on you right now.');
  const isWarrant = f.indicted;
  const cost = isWarrant ? (p.rel >= 18 ? conf.warrantTrustedCost : conf.warrantCost) : conf.motionCost;
  const cut = isWarrant ? conf.warrantCut : conf.motionCut;
  const err = charge(sim, conf.payMode, cost);
  if (err) return no(err);

  c.motionDay = sim.state.day;
  f.indicted = false;
  f.file = Math.max(0, f.file - cut);
  f.lawyer = Math.max(f.lawyer, sim.state.day + conf.motionCool);
  sim.feel(p, 3, isWarrant ? 'Fought off federal indictment' : 'Filed federal motion');
  return ok(
    isWarrant
      ? `${p.first} got the federal warrant thrown out (${money(cost)}, Federal file -${cut}).`
      : `${p.first} filed suppression motions (${money(cost)}, Federal file -${cut}).`,
  );
}

export const jailedCrew = (sim: Sim): Person[] => sim.crew().filter(p => inJail(sim, p));

export function bailOutCrew(sim: Sim, role: LawyerRole, crewId: number): Result {
  const gate = lawyerGate(sim, role);
  if (gate) return no(gate);
  const c = lawyerContact(sim, role)!, p = sim.state.people[c.who], conf = LAWYER_CONF[role];
  const target = sim.state.people[crewId];
  if (!target || !target.crew || !inJail(sim, target)) return no('That crew member is not in jail.');
  const err = charge(sim, conf.payMode, conf.bailCost);
  if (err) return no(err);
  acquit(sim, target);
  sim.feel(p, 2, `Sprung ${target.first} from jail`);
  sim.feel(target, 6, `${p.first} got you out of jail`);
  return ok(`${p.first} got ${sim.name(target)} acquitted and released (${money(conf.bailCost)}).`);
}

export function suppressDetectives(sim: Sim, role: LawyerRole): Result {
  const gate = lawyerGate(sim, role);
  if (gate) return no(gate);
  const c = lawyerContact(sim, role)!, p = sim.state.people[c.who], conf = LAWYER_CONF[role];
  if (role === 'white_shoe') return no('"Our firm does not lean on witnesses or tamper with active detective files."');
  if ((c.suppressDay ?? -99) > sim.state.day - 4) return no('Too hot to pull that again so soon — wait a few days.');
  const list = sleuths(sim);
  const hasHeat = list.some(d => d.lean > 0) || sim.state.x.detective.thefts.length > 0;
  if (!hasHeat && role === 'strip_mall') return no('No active detective pressure to cool off right now.');
  const err = charge(sim, conf.payMode, conf.suppressCost);
  if (err) return no(err);

  c.suppressDay = sim.state.day;
  for (const d of list) {
    d.lean = Math.max(0, d.lean - conf.suppressLean);
    if (role === 'mob' && d.stage > 0 && d.lean < 20) d.stage = 0;
  }
  if (role === 'mob') {
    sim.state.x.detective.thefts = [];
    const dist = sim.district(c.lot);
    sim.state.heat[dist] = Math.max(0, (sim.state.heat[dist] ?? 0) - 15);
  }
  sim.feel(p, 2, 'Suppressed detective case');
  return ok(
    role === 'mob'
      ? `${p.first} leaned on witnesses and buried the case file (all detectives -${conf.suppressLean} pressure, open theft trails wiped, local heat -15).`
      : `${p.first} tied the precinct up in procedural filings (all detectives -${conf.suppressLean} pressure).`,
  );
}

// ---------- Outbound Web Bridges ----------

export interface LegalResult extends Result {
  markLot?: number;
  markLabel?: string;
}

export function lawyerBridge(sim: Sim, role: LawyerRole, targetKind?: 'clean' | 'dirty'): LegalResult {
  const gate = lawyerGate(sim, role);
  if (gate) return no(gate);
  const c = lawyerContact(sim, role)!, p = sim.state.people[c.who];
  if ((c.bridgeDay ?? -99) > sim.state.day - 4) return no(`${p.first} already made an introduction recently.`);

  if (role === 'strip_mall') {
    if (p.rel < 14) return no(`Needs 14 trust with ${p.first}.`);
    const nextRole: LawyerRole = targetKind === 'clean' ? 'white_shoe' : 'mob';
    if (nextRole === 'white_shoe' && (sim.state.x.feds?.file ?? 0) >= 25) {
      return no('"The downtown partners won’t touch you while your federal file is that hot. Try my other contact instead."');
    }
    const next = lawyerContact(sim, nextRole)!;
    const boss = sim.state.people[next.who];
    next.known = true;
    boss.met = true;
    sim.feel(boss, 6, `${p.first} referred you up the ladder`);
    c.bridgeDay = sim.state.day;
    return {
      ok: true,
      text: `${p.first} passed your file up to ${sim.name(boss)} (${LAWYER_CONF[nextRole].label}, +6 trust) — at ${sim.lotName(next.lot)}.`,
      markLot: next.lot,
      markLabel: sim.name(boss),
    };
  }

  if (role === 'white_shoe') {
    if (p.rel < 16) return no(`Needs 16 trust with ${p.first}.`);
    const notes: string[] = [];
    let markLot: number | undefined;
    let markLabel: string | undefined;
    const om = ownersByPersona(sim, 'old_money').find(o => !o.vouched) ?? ownersByPersona(sim, 'old_money')[0];
    if (om) {
      const boss = sim.state.people[om.who];
      om.vouched = true;
      boss.met = true;
      sim.feel(boss, 6, `${p.first} (White-shoe partner) vouched for you`);
      markLot = ownerTodayLot(sim, om);
      markLabel = sim.name(boss);
      notes.push(`vouched you into ${sim.name(boss)} (${OWNER_PERSONAS.old_money.label}, velvet rope unlocked)`);
    }
    const pb = financeContact(sim, 'banker');
    if (pb) {
      pb.known = true;
      sim.feel(sim.state.people[pb.who], 8, `${p.first} sent you`);
      notes.push(`warmed up the Private Banker (+8 trust)`);
    }
    sim.state.x.politics.influence += 3;
    notes.push('+3 City Council Influence');
    c.bridgeDay = sim.state.day;
    return { ok: true, text: `${p.first} worked the downtown partners: ${notes.join(', ')}.`, markLot, markLabel };
  }

  // Mob Defense Attorney -> Crooked Accountant (+8), Crooked Precinct Sergeant (+10), Shark Developer (+8) & Tier 2/3 Broker
  if (p.rel < 16) return no(`Needs 16 trust with ${p.first}.`);
  const notes: string[] = [];
  let markLot: number | undefined;
  let markLabel: string | undefined;
  const acct = financeContact(sim, 'accountant');
  if (acct) {
    acct.known = true;
    sim.feel(sim.state.people[acct.who], 8, `${p.first} sent you`);
    markLot = acct.lot;
    markLabel = sim.name(sim.state.people[acct.who]);
    notes.push('connected you to the Crooked Accountant (+8 trust)');
  }
  const d = sim.district(c.lot);
  const off = officers(sim)[d];
  if (off) {
    seeCop(sim, d, false);
    off.met = true;
    off.rel += 10;
    notes.push(`greased ${off.first} ${off.last} (${sim.city.districts[d].name} sergeant, +10 trust)`);
    if (markLot === undefined) { markLot = sergeantPost(sim, d).lot.id; markLabel = `${sim.city.districts[d].name} precinct`; }
  }
  const b = brokerOf(sim, p.rel >= 24 ? 3 : 2) ?? brokerOf(sim, 2);
  if (b) {
    b.known = true;
    notes.push(`slipped you ${brokerName(b)} (Tier ${b.tier} broker)`);
    if (markLot === undefined) { markLot = lotOf(brokerPlace(sim, b)); markLabel = brokerName(b); }
  }
  c.bridgeDay = sim.state.day;
  return { ok: true, text: `${p.first} made three quiet calls: ${notes.join(', ')}.`, markLot, markLabel };
}

// ---------- Inbound Referrals into White-Shoe & Mob Attorneys ----------

export interface LegalReferralSpec {
  role: LawyerRole;
  needTrust: number;
  label: string;
  note: string;
}

export function legalReferralFor(sim: Sim, p: Person): LegalReferralSpec | null {
  const L = legalOf(sim);
  if (L.referredBy.includes(p.id) || lawyerRoleOf(sim, p.id)) return null;

  // Clean Path -> White-Shoe Defense Attorney: Old Money, Block Steward, Private Banker, Hotel Manager
  const owner = sim.state.x.owners?.list.find(o => o.who === p.id);
  const finRole = financeRoleOf(sim, p.id);
  if (!L.white_shoe?.known && (owner?.persona === 'old_money' || owner?.persona === 'neighborhood' || finRole === 'banker' || deskOf(sim, p))) {
    return {
      role: 'white_shoe',
      needTrust: 12,
      label: 'Ask for a downtown law-firm introduction',
      note: 'Unlocks the White-Shoe Defense Attorney (clean elite legal shield, +6 trust)',
    };
  }

  // Dirty Path -> Mob Defense Attorney: Slumlord, Shark Developer, Crooked Accountant, Brick / Glint Cartel
  const isCartel = accountOf(sim, 'brick').who === p.id || accountOf(sim, 'sparkle').who === p.id;
  if (!L.mob?.known && (owner?.persona === 'slumlord' || owner?.persona === 'developer' || finRole === 'accountant' || isCartel)) {
    return {
      role: 'mob',
      needTrust: 12,
      label: 'Ask who handles their heavy criminal defense',
      note: 'Unlocks the Mob Defense Attorney (dirty elite consigliere, +6 trust)',
    };
  }
  return null;
}

export function referToLawyer(sim: Sim, p: Person): LegalResult {
  const spec = legalReferralFor(sim, p);
  if (!spec) return no(`${p.first} doesn’t have a lawyer referral for you.`);
  if (p.rel < spec.needTrust) return no(`Needs ${spec.needTrust} trust with ${p.first}.`);
  const L = legalOf(sim), c = lawyerContact(sim, spec.role);
  if (!c) return no('Contact unavailable.');
  L.referredBy.push(p.id);
  c.known = true;
  const target = sim.state.people[c.who];
  target.met = true;
  sim.feel(target, 6, `${p.first} referred you`);
  return {
    ok: true,
    text: `${p.first} introduced you to ${sim.name(target)} (${LAWYER_CONF[spec.role].label}, +6 trust) — at ${sim.lotName(c.lot)}.`,
    markLot: c.lot,
    markLabel: sim.name(target),
  };
}

// ---------- Feature Hooks ----------

export const legal = {
  fresh: (): LegalState => ({ strip_mall: null, white_shoe: null, mob: null, referredBy: [] }),
  ready: ensureLawyers,
  day: ensureLawyers,
  hour: ensureLawyers,
  busted(sim) {
    const c = lawyerContact(sim, 'strip_mall');
    if (c && !c.known) {
      c.known = true;
      const p = sim.state.people[c.who];
      return `Someone slipped ${sim.name(p)}’s card under your door — Strip-mall criminal lawyer at ${sim.lotName(c.lot)} (9 AM–7 PM).`;
    }
  },
  bend(sim, what, _p, lot) {
    const L = legalOf(sim);
    if (!L) return 1;
    if (what === 'fine') {
      if (legalRetainerActive(sim, 'white_shoe')) return 0.7;
      if (legalRetainerActive(sim, 'mob')) return 0.75;
      if (legalRetainerActive(sim, 'strip_mall')) return 0.88;
    }
    if (what === 'heat' && legalRetainerActive(sim, 'white_shoe') && lot !== undefined && sim.bizAt(lot)?.faction === 0) return 0.8;
    if (what === 'bribe' && legalRetainerActive(sim, 'mob')) return 0.8;
    if (what === 'rat' && legalRetainerActive(sim, 'mob')) return 0.65;
    return 1;
  },
} satisfies Feature<LegalState>;

export const lawyerDoor = (sim: Sim, role: LawyerRole) => {
  const c = lawyerContact(sim, role);
  return c ? lotPoint(sim.city.lots[lotOf(c.lot)], 0) : null;
};
