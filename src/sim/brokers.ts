/**
 * Three-tier Information Brokers:
 * - Tier 1 (Street): diner by day, bar by night. Sells district heat, corner crew stashes, storage peeks, and score leads.
 * - Tier 2 (City): upstairs office during business hours. Retainer required after Tier 1 vouch. Sells citywide heat,
 *   precinct sergeant files, detective dossiers, rival gang supply/racks/lairs, and distressed business foreclosures.
 * - Tier 3 (High-Roller): supper club / upscale lounge at night. $10,000 clean bank buy-in + Flash >= 45 after Tier 2 intro.
 *   Sells Federal leaks (player + rival gang fed files), gang boss secrets, prime foreclosures, political dirt, and cartel/customs intel.
 *
 * Multi-day cooldowns keep brokers from being spammed, and fog of war hides what they sell until uncovered.
 */
import { money } from '../core/money';
import { Rng, hashSeed } from '../core/rng';
import { makeNamer } from '../world/names';
import { lotOf } from '../world/city';
import { planOf, unitOf } from '../world/interior';
import { BIZ } from './data';
import { clubLots, hallAt } from './clubs';
import { MOTIVES, nameOfSleuth, sleuths } from './detective';
import { clue, fieldOffice, gangFedFile, stageOf, STAGES } from './feds';
import { flash } from './flash';
import { armsRunLabel, gangOpsOf, heistLabel, revealGangOps } from './gangops';
import { PRINCIPLES, RACKETS, bossPrinciple, fileOf, learn } from './nemesis';
import { revealSecret, secretOf } from './leverage';
import { homeOf, nameOf, running, wards } from './politics';
import { POSTED, TEMPERS, officerOf, rankName, sergeantPost } from './precinct';
import { bossOf, isHideout, outfitOf } from './rivals';
import { within } from './schedule';
import { STORIES, contents, saleWhen, unitName as storageUnitName, worthOf } from './storage';
import { knownCop, knownCrew, knownGang, knowsHeat, seeCop, seeCrew, seeGang } from './unlocks';
import { standing } from './war';
import type { Feature } from './features';
import type { Person, Result, Sim } from './sim';

export type BrokerTier = 1 | 2 | 3;

/** 4th broker: a computer-only black-hat hacker paid exclusively in crypto coins. */
export const HACKER_CONF = {
  label: 'Black-hat broker',
  handles: ['nullbyte', 'zero_cool', 'kestrel98', 'ghostwire', 'hexline'] as const,
  buyIn: 15, cooldown: 3,
  prices: { atm: 4, shield: 5, scan: 6, scrub: 8, scanner: 5 },
} as const;

export interface HackerBroker {
  handle: string; known: boolean; paid: boolean; deals: number; nextDay: number;
}

export const BROKER_CONF = {
  1: {
    label: 'Street broker',
    venue: 'Diner by day (9 AM–2 PM), bar by night (8 PM–1 AM)',
    dayHours: [9, 14] as [number, number],
    nightHours: [20, 25] as [number, number],
    buyIn: 0, bankBuyIn: false, flashMin: 0, cooldown: 2, vouchAt: 2, resetDays: 15,
    prices: { heat: 150, stash: 300, storage: 200, gang: 250 },
  },
  2: {
    label: 'City broker',
    venue: 'Upstairs office (10 AM–4 PM)',
    hours: [10, 16] as [number, number],
    buyIn: 1500, bankBuyIn: false, flashMin: 0, cooldown: 4, vouchAt: 2, resetDays: 30,
    prices: { cityHeat: 500, precinct: 450, detective: 700, racks: 800, foreclosure: 650 },
  },
  3: {
    label: 'High-roller broker',
    venue: 'Supper club lounge (8 PM–1 AM)',
    hours: [20, 25] as [number, number],
    buyIn: 10000, bankBuyIn: true, flashMin: 45, cooldown: 5, vouchAt: 0, resetDays: 60,
    prices: { feds: 2500, secret: 3000, prime: 2500, politics: 2000, cartel: 1800 },
  },
} as const;

export interface Broker {
  tier: BrokerTier;
  first: string; last: string; look: number;
  /** Primary place: diner lot (T1), office unit place (T2), or supper club/upscale lot (T3). */
  lot: number;
  /** Night venue for T1 (a bar lot). -1 for T2 and T3. */
  nightLot: number;
  known: boolean; met: boolean; paid: boolean;
  deals: number;
  /** Earliest day this broker will take another meeting. */
  nextDay: number;
  /** Day until which they refuse you if spooked/crossed. */
  sourUntil: number;
  /** If killed, the day a replacement broker finally takes over this tier (15 / 30 / 60 days). */
  deadUntil?: number;
}
export interface BrokerNote { day: number; tier: BrokerTier | 'cyber'; text: string; lot?: number }
export interface Brokers {
  list: Broker[];
  /** 4th broker: computer-only black-hat hacker paid in crypto coins. */
  hacker: HackerBroker;
  /** Next ATM robbery bypasses silent alarm and dye packs. */ atmBypass: boolean;
  /** Last day all player computers have 0% hack risk. */ cyberShield: number;
  /** Last day ward polling is visible citywide. */ pollTip: number;
  /** Last day Federal case file + rival gang federal files are visible. */ fedTip: number;
  /** Distressed property buyout discounts: lot -> { until: day, off: 0.25 | 0.30 }. */
  deals: Record<number, { until: number; off: number }>;
  /** Cuts police risk in half on the next rail/sea smuggling run. */ customsTip: boolean;
  /** Last day each person was asked for a Tier 1 broker referral. */ askedRef: Record<number, number>;
  /** Recent intel notes bought from brokers. */ notes: BrokerNote[];
}

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const of = (sim: Sim): Brokers => sim.state.x.brokers;
export const brokerOf = (sim: Sim, tier: BrokerTier): Broker | undefined => of(sim).list.find(b => b.tier === tier);
export const brokerName = (b: Broker) => `${b.first} ${b.last}`;

/** Fog-of-war checks shared with the UI. */
export function knowsPolls(sim: Sim, district: number) {
  return sim.state.x.unlocks.all || sim.state.x.politics.wards[district]?.back >= 0 || sim.owned().some(b => sim.district(b.lot) === district) || (of(sim)?.pollTip ?? 0) >= sim.state.day;
}
export function knowsFeds(sim: Sim) {
  return sim.state.x.unlocks.all || (of(sim)?.fedTip ?? 0) >= sim.state.day || sim.state.day < sim.state.x.feds.stolen;
}
export function foreclosureOf(sim: Sim, lot: number) {
  const d = of(sim)?.deals[lot]; return d && d.until >= sim.state.day ? d : null;
}

/** Which place a broker is at right now, or -1 if they are off-hours or dead. */
export function brokerPlace(sim: Sim, b: Broker): number {
  if (b.deadUntil !== undefined && sim.state.day < b.deadUntil) return -1;
  const h = sim.state.hour;
  if (b.tier === 1) {
    if (within(h, BROKER_CONF[1].dayHours)) return b.lot;
    if (b.nightLot >= 0 && within(h, BROKER_CONF[1].nightHours)) return b.nightLot;
    return -1;
  }
  if (b.tier === 2) return within(h, BROKER_CONF[2].hours) ? b.lot : -1;
  return within(h, BROKER_CONF[3].hours) ? b.lot : -1;
}

/** Whether a broker is ready to sell intel right now (alive, past cooldown, paid buy-in, not sour, Flash met). */
export function brokerReady(sim: Sim, b: Broker): string | null {
  if (b.deadUntil !== undefined && sim.state.day < b.deadUntil) return `Gone. Nobody will take their seat for ${b.deadUntil - sim.state.day} more days.`;
  if (sim.state.day < b.sourUntil) return `Keeping their distance for ${b.sourUntil - sim.state.day} more days.`;
  if (!b.known && b.tier > 1) return b.tier === 2 ? 'Needs an introduction from a street broker.' : 'Needs an introduction from the city broker.';
  if (b.tier === 3 && flash(sim) < BROKER_CONF[3].flashMin) return `Needs Flash ${BROKER_CONF[3].flashMin}+ (you have ${flash(sim)}). Dress the part.`;
  if (!b.paid) return b.tier === 3 ? `Needs the ${money(BROKER_CONF[3].buyIn)} bank buy-in first.` : `Needs the ${money(BROKER_CONF[2].buyIn)} retainer first.`;
  if (sim.state.day < b.nextDay) { const d = b.nextDay - sim.state.day; return `Sources are quiet. Back in ${d} ${d === 1 ? 'day' : 'days'}.`; }
  return null;
}

/** Pulling a weapon or starting trouble around a broker burns your standing with them for a week. */
export function angerBroker(sim: Sim, tier: BrokerTier) {
  const b = brokerOf(sim, tier); if (!b) return;
  b.sourUntil = Math.max(b.sourUntil, sim.state.day + 7);
}

/** Killing a broker carries a heavy reset (15 / 30 / 60 days), loses any retainer/buy-in, and sours surviving brokers. */
export function killBroker(sim: Sim, tier: BrokerTier): string {
  const b = brokerOf(sim, tier); if (!b) return '';
  const wait = BROKER_CONF[tier].resetDays, name = brokerName(b);
  b.deadUntil = sim.state.day + wait; b.met = false; b.deals = 0; b.paid = tier === 1; b.nextDay = 0;
  for (const o of of(sim).list) if (o !== b) o.sourUntil = Math.max(o.sourUntil, sim.state.day + 7);
  if (tier === 3) {
    const f = sim.state.x.feds; f.known = true; f.file = Math.min(100, f.file + 18);
    if (!f.proof.includes('A high-level fixer turned up dead')) f.proof.unshift('A high-level fixer turned up dead');
  }
  const msg = `${name} is dead. The other brokers have gone cold, and nobody will fill that seat for ${wait} days.`;
  sim.report(msg); return msg;
}

/** Pay the one-time retainer / buy-in for Tier 2 (cash) or Tier 3 (clean bank money). */
export function payBuyIn(sim: Sim, tier: 2 | 3): Result {
  const b = brokerOf(sim, tier); if (!b) return no('Not in this city.');
  if (!b.known) return no('They do not know you.');
  if (b.paid) return no('You are already on their list.');
  if (tier === 3 && flash(sim) < BROKER_CONF[3].flashMin) return no(`"Not dressed for this floor. Come back at Flash ${BROKER_CONF[3].flashMin}+."`);
  const conf = BROKER_CONF[tier];
  if (conf.bankBuyIn) {
    if (sim.state.bank < conf.buyIn) return no(`They want ${money(conf.buyIn)} from your bank account. Clean money only.`);
    sim.state.bank -= conf.buyIn;
  } else {
    if (sim.state.dirty < conf.buyIn) return no(`They want ${money(conf.buyIn)} cash upfront.`);
    sim.state.dirty -= conf.buyIn;
  }
  b.paid = true; b.met = true;
  return ok(tier === 3 ? `${b.first} nods once. "You're on the list. One question per visit, and give me five days between them."` : `${b.first} pockets the retainer. "My door's open during office hours. One job every four days."`);
}

function record(sim: Sim, b: Broker, text: string, lot?: number) {
  b.deals++; b.met = true; b.nextDay = sim.state.day + BROKER_CONF[b.tier].cooldown;
  const notes = of(sim).notes; notes.unshift({ day: sim.state.day, tier: b.tier, text, lot }); if (notes.length > 14) notes.length = 14;
}
function charge(sim: Sim, b: Broker, cost: number): string | null {
  const why = brokerReady(sim, b); if (why) return why;
  if (sim.state.dirty < cost) return `Costs ${money(cost)} cash.`;
  sim.state.dirty -= cost; return null;
}

// ---------- Tier 1: Street Broker ----------
export function askBrokerReferral(sim: Sim, p: Person): Result {
  const x = of(sim), t1 = brokerOf(sim, 1); if (!t1) return no('Nobody like that around here.');
  x.askedRef[p.id] = sim.state.day;
  if (t1.known) return ok(`"You already know ${t1.first}. Back booth at ${sim.lotName(t1.lot)} by day."`);
  const rng = new Rng(hashSeed(`brokerref ${sim.state.seed} ${sim.state.day} ${p.id}`));
  const b = p.job === 'owner' ? sim.bizAt(p.lot) : undefined;
  const goodSpot = b && ['diner', 'bar', 'barber', 'pawn'].includes(sim.kind(b));
  const odds = goodSpot ? 0.85 : 0.45 + (p.rel >= 30 ? 0.25 : 0);
  if (!rng.chance(odds)) return no('"If somebody is selling word around here, they keep it quiet. Ask around diners or bars."');
  t1.known = true;
  const at = t1.nightLot >= 0 ? `${sim.lotName(t1.lot)} by day, or ${sim.lotName(t1.nightLot)} at night` : sim.lotName(t1.lot);
  return ok(`"Ask for ${brokerName(t1)} — ${at}. Don't waste their time."`);
}

export function buyDistrictHeat(sim: Sim, here: number): Result {
  const b = brokerOf(sim, 1)!; const unknown = sim.city.districts.filter(d => !knowsHeat(sim, d.id, here));
  if (!unknown.length) return no('You already know heat across every district.');
  const why = charge(sim, b, BROKER_CONF[1].prices.heat); if (why) return no(why);
  unknown.sort((a, c) => sim.state.heat[c.id] - sim.state.heat[a.id]);
  const pick = unknown[0], h = Math.round(sim.state.heat[pick.id]);
  (sim.state.x.unlocks.heatTip ??= {})[pick.id] = sim.state.day + 4;
  const text = `${pick.name}: police heat is ${h} of 100 (visible on your map for 4 days).`;
  record(sim, b, text); return ok(text);
}

export function buyCrewStash(sim: Sim): Result {
  const b = brokerOf(sim, 1)!;
  const crews = sim.state.x.rivals.crews.filter(c => c.state === 'here' && c.stash >= 0);
  if (!crews.length) return no('No active corner crew stashes to point out right now.');
  const pick = crews.find(c => !knownCrew(sim, c.corner)) ?? crews[0];
  const why = charge(sim, b, BROKER_CONF[1].prices.stash); if (why) return no(why);
  seeCrew(sim, pick.corner);
  const boss = sim.name(sim.state.people[pick.boss]), where = sim.lotName(pick.stash);
  const text = `${boss}'s crew keeps their stash at ${where}.`;
  record(sim, b, text, pick.stash); return ok(text);
}

export function buyStoragePeek(sim: Sim): Result {
  const b = brokerOf(sim, 1)!, sale = sim.state.x.storage.sale;
  if (!sale || !sale.units.some(u => u.state === 'open')) return no('No storage auction is lined up right now.');
  const why = charge(sim, b, BROKER_CONF[1].prices.storage); if (why) return no(why);
  const scored = sale.units.filter(u => u.state === 'open').map(u => {
    const c = contents(sim.state.seed, u.place, sale.day), value = c.things.reduce((a, t) => a + worthOf(t), 0), st = STORIES[c.story];
    return { name: storageUnitName(sim, u.place), value, risk: st.owner + st.police, hint: st.hint };
  }).sort((a, c) => c.value - a.value);
  const best = scored[0], risky = scored.find(u => u.risk >= 0.4);
  const text = `Next storage sale (${saleWhen(sim) ?? 'soon'}): ${best.name} looks best (~${money(best.value)}, ${best.hint}).${risky && risky !== best ? ` Watch out for ${risky.name} — trouble.` : ''}`;
  record(sim, b, text); return ok(text);
}

export function buyGangWord(sim: Sim): Result {
  const b = brokerOf(sim, 1)!;
  const active = standing(sim);
  const unknown = active.filter(g => !knownGang(sim, g));
  if (!active.length) return no('No rival gangs left to track.');
  const why = charge(sim, b, BROKER_CONF[1].prices.gang); if (why) return no(why);
  const g = unknown[0] ?? active[sim.state.day % active.length];
  seeGang(sim, g, false);
  revealGangOps(sim, g);
  const bf = bossOf(outfitOf(sim, g)); if (bf) { const f = fileOf(sim, bf.who); if (f) learn(sim, f, 'code'); }
  const shops = sim.state.biz.filter(q => q.faction === g && q.status !== 'shut').length;
  const ops = gangOpsOf(sim, g), bp = PRINCIPLES[bossPrinciple(sim, g)];
  const rackets = ops.rackets.map(r => RACKETS[r].label.toLowerCase()).join(', ');
  let extra = '';
  if (ops.armsRun) { ops.armsRun.known = true; extra += ` Arms shipment coming in: ${armsRunLabel(sim, ops.armsRun)}.`; }
  if (ops.heist) { ops.heist.known = true; extra += ` Planned score: ${heistLabel(sim, ops.heist)}.`; }
  const text = `${sim.factionName(g)} hold ${shops} shops, sit on about ${money(sim.state.gangCash[g] ?? 0)}, run ${rackets}, and live by "${bp.motto}".${extra}`;
  record(sim, b, text); return ok(text);
}

export function vouchTier2(sim: Sim): Result {
  const t1 = brokerOf(sim, 1)!, t2 = brokerOf(sim, 2)!;
  if (t2.known) return no(`You already know where to find ${brokerName(t2)}.`);
  if (t1.deals < BROKER_CONF[1].vouchAt) return no(`Do at least ${BROKER_CONF[1].vouchAt} jobs with ${t1.first} first.`);
  t2.known = true;
  const text = `${t1.first} gave you a name: ${brokerName(t2)}, upstairs at ${sim.lotName(t2.lot)} (10 AM–4 PM). Retainer is ${money(BROKER_CONF[2].buyIn)}.`;
  record(sim, t1, text, t2.lot); return ok(text);
}

// ---------- Tier 2: City Broker ----------
export function buyCityHeat(sim: Sim): Result {
  const b = brokerOf(sim, 2)!;
  const why = charge(sim, b, BROKER_CONF[2].prices.cityHeat); if (why) return no(why);
  const tip = (sim.state.x.unlocks.heatTip ??= {});
  for (const d of sim.city.districts) tip[d.id] = Math.max(tip[d.id] ?? 0, sim.state.day + 4);
  const hottest = [...sim.city.districts].sort((a, c) => sim.state.heat[c.id] - sim.state.heat[a.id])[0];
  const text = `Full city heat sheet on your map for 4 days. Hottest: ${hottest.name} (${Math.round(sim.state.heat[hottest.id])} of 100).`;
  record(sim, b, text); return ok(text);
}

export function buyPrecinctFile(sim: Sim): Result {
  const b = brokerOf(sim, 2)!;
  const unknown = sim.city.districts.filter(d => !knownCop(sim, d.id));
  if (!unknown.length) return no('You already know every precinct sergeant.');
  const why = charge(sim, b, BROKER_CONF[2].prices.precinct); if (why) return no(why);
  const d = unknown[0], o = officerOf(sim, d.id), post = sergeantPost(sim, d.id);
  seeCop(sim, d.id, false);
  const room = post.room ? POSTED[post.room] : 'at the station house';
  const text = `${d.name} precinct: ${rankName(o)} (${TEMPERS[o.temper].label}), ${room} at ${sim.lotName(post.lot.id)}.`;
  record(sim, b, text, post.lot.id); return ok(text);
}

export function buyDetectiveDossier(sim: Sim): Result {
  const b = brokerOf(sim, 2)!;
  const all = sleuths(sim); if (!all.length) return no('No city detective is active right now.');
  const target = all.find(d => !d.known) ?? all.find(d => MOTIVES[d.motive].crooked && !d.proof.includes('broker')) ?? all[0];
  const why = charge(sim, b, BROKER_CONF[2].prices.detective); if (why) return no(why);
  target.met = true; target.known = true;
  let extra = '';
  if (MOTIVES[target.motive].crooked && !target.proof.includes('broker')) { target.proof.push('broker'); extra = ' Included a paper trail you can use against them.'; }
  if (target.move?.kind === 'watch') extra += ` Currently watching ${sim.lotName(target.move.lot)}.`;
  const text = `${nameOfSleuth(target)}: ${MOTIVES[target.motive].label} — ${MOTIVES[target.motive].note}.${extra}`;
  record(sim, b, text); return ok(text);
}

export function buyRivalRacks(sim: Sim): Result {
  const b = brokerOf(sim, 2)!;
  const outfits = standing(sim).map(g => outfitOf(sim, g)).filter(o => o.lair >= 0);
  if (!outfits.length) return no('No rival gang hideouts left to uncover.');
  const pick = outfits.find(o => !o.found) ?? outfits[0];
  const why = charge(sim, b, BROKER_CONF[2].prices.racks); if (why) return no(why);
  seeGang(sim, pick.gang, false); pick.found = true; revealGangOps(sim, pick.gang);
  const ops = gangOpsOf(sim, pick.gang);
  const selling = ops.rackets.map(r => RACKETS[r].label.toLowerCase()).join(', ');
  const text = `${sim.factionName(pick.gang)} are running ${selling} (${money(sim.state.gangCash[pick.gang] ?? 0)} on hand). Their racks & lair are at ${sim.lotName(pick.lair)}.`;
  record(sim, b, text, pick.lair); return ok(text);
}

export function buyForeclosure(sim: Sim, prime: boolean): Result {
  const tier: BrokerTier = prime ? 3 : 2, b = brokerOf(sim, tier)!;
  const x = of(sim);
  const pool = sim.state.biz.filter(q => q.lot < 1000 && q.faction !== 0 && q.status !== 'owned' && !foreclosureOf(sim, q.lot) && (prime ? BIZ[sim.kind(q)].value >= 4200 : BIZ[sim.kind(q)].value > 0 && BIZ[sim.kind(q)].value < 5000));
  if (!pool.length) return no('No distressed properties on the books right now.');
  const why = charge(sim, b, prime ? BROKER_CONF[3].prices.prime : BROKER_CONF[2].prices.foreclosure); if (why) return no(why);
  pool.sort((a, c) => (a.status === 'shut' ? -1 : 1) - (c.status === 'shut' ? -1 : 1) || (prime ? BIZ[sim.kind(c)].value - BIZ[sim.kind(a)].value : BIZ[sim.kind(a)].value - BIZ[sim.kind(c)].value));
  const pick = pool[0], off = prime ? 0.30 : 0.25, days = prime ? 4 : 3;
  x.deals[pick.lot] = { until: sim.state.day + days, off };
  const text = `Foreclosure lead: ${sim.lotName(pick.lot)} is in debt. Buy it for ${Math.round(off * 100)}% off (${money(sim.buyValue(pick))}) over the next ${days} days.`;
  record(sim, b, text, pick.lot); return ok(text);
}

export function vouchTier3(sim: Sim): Result {
  const t2 = brokerOf(sim, 2)!, t3 = brokerOf(sim, 3)!;
  if (t3.known) return no(`You already know where to find ${brokerName(t3)}.`);
  if (t2.deals < BROKER_CONF[2].vouchAt) return no(`Do at least ${BROKER_CONF[2].vouchAt} jobs with ${t2.first} first.`);
  t3.known = true;
  const text = `${t2.first} slid over a card: ${brokerName(t3)}, at ${sim.lotName(t3.lot)} (8 PM–1 AM). Bring Flash ${BROKER_CONF[3].flashMin}+ and ${money(BROKER_CONF[3].buyIn)} in the bank.`;
  record(sim, t2, text, t3.lot); return ok(text);
}

// ---------- Tier 3: High-Roller Broker ----------
export function buyFedLeak(sim: Sim): Result {
  const b = brokerOf(sim, 3)!;
  const why = charge(sim, b, BROKER_CONF[3].prices.feds); if (why) return no(why);
  of(sim).fedTip = sim.state.day + 5;
  const f = sim.state.x.feds; f.known = true;
  const parts = [`Your file: ${Math.round(f.file)}/100 (${STAGES[stageOf(sim)]}).`];
  if (f.watch >= 0) parts.push(`Watching ${sim.lotName(f.watch)}.`);
  if (f.rat >= 0) { f.hint = true; parts.push(`Informant active: ${clue(sim, sim.state.people[f.rat])}`); }
  const hotGangs = standing(sim).filter(g => gangFedFile(sim, g) >= 35).sort((a, c) => gangFedFile(sim, c) - gangFedFile(sim, a));
  if (hotGangs.length) parts.push(`Rival targets: ${hotGangs.map(g => `${sim.factionName(g)} (${gangFedFile(sim, g)}/100)`).join(', ')}.`);
  const text = parts.join(' ');
  record(sim, b, text); return ok(text);
}

export function buyBossSecret(sim: Sim): Result {
  const b = brokerOf(sim, 3)!;
  const target = standing(sim).find(g => !secretOf(sim, g));
  if (!target) return no('No uncovered gang boss secrets left.');
  const why = charge(sim, b, BROKER_CONF[3].prices.secret); if (why) return no(why);
  seeGang(sim, target, false);
  const r = revealSecret(sim, target);
  if (!r.ok) { sim.state.dirty += BROKER_CONF[3].prices.secret; return r; }
  record(sim, b, r.text); return r;
}

export function buyPoliticalDirt(sim: Sim): Result {
  const b = brokerOf(sim, 3)!;
  const why = charge(sim, b, BROKER_CONF[3].prices.politics); if (why) return no(why);
  of(sim).pollTip = sim.state.day + 7;
  let text = 'Ward polling unlocked citywide for 7 days.'; let markLot: number | undefined;
  if (running(sim)) {
    const w = wards(sim).find(q => q.field.length > 1);
    if (w) {
      const rival = w.field.find((_, i) => i !== w.back) ?? w.field[0];
      const home = homeOf(sim, wards(sim).indexOf(w), rival);
      if (home >= 0) { text += ` ${nameOf(rival)}'s home is at ${sim.lotName(home)} — papers inside can sink them.`; markLot = home; }
    }
  }
  record(sim, b, text, markLot); return ok(text);
}

export function buyCartelBrief(sim: Sim): Result {
  const b = brokerOf(sim, 3)!;
  const why = charge(sim, b, BROKER_CONF[3].prices.cartel); if (why) return no(why);
  of(sim).customsTip = true;
  const brick = sim.state.x.cartel.brick, sparkle = sim.state.x.cartel.sparkle;
  const text = `Customs schedule secured: police risk halved on your next rail or dock smuggling run. Cartel standing — Brick: ${brick.orders} paid orders${brick.debt ? ' (debt owed)' : ''}; Salt: ${sparkle.orders} paid orders${sparkle.debt ? ' (debt owed)' : ''}.`;
  record(sim, b, text); return ok(text);
}

// ---------- 4th Broker: Black-Hat Hacker (computer-only, crypto coins) ----------
export const hackerOf = (sim: Sim): HackerBroker => of(sim).hacker;
export const hackerVisible = (sim: Sim) => hackerOf(sim).known || sim.state.online.coins >= 1 || sim.state.furn.some(f => f.kind === 'rig');

export function hackerReady(sim: Sim): string | null {
  const h = hackerOf(sim);
  if (!h.paid) return `Send ${HACKER_CONF.buyIn} coins to open a private channel.`;
  if (sim.state.day < h.nextDay) { const d = h.nextDay - sim.state.day; return `Channel quiet. Back in ${d} ${d === 1 ? 'day' : 'days'}.`; }
  return null;
}

export function payHackerBuyIn(sim: Sim): Result {
  const h = hackerOf(sim); h.known = true;
  if (h.paid) return no('Channel is already open.');
  if (sim.state.online.coins < HACKER_CONF.buyIn) return no(`Needs ${HACKER_CONF.buyIn} coins (you hold ${sim.state.online.coins.toFixed(2)}).`);
  sim.state.online.coins -= HACKER_CONF.buyIn; h.paid = true;
  return ok(`<${h.handle}> payment confirmed. one job every ${HACKER_CONF.cooldown} days. coin only.`);
}

function chargeCoin(sim: Sim, coins: number): string | null {
  const why = hackerReady(sim); if (why) return why;
  if (sim.state.online.coins < coins) return `Costs ${coins} coins (you hold ${sim.state.online.coins.toFixed(2)}).`;
  sim.state.online.coins -= coins; return null;
}
function recordCyber(sim: Sim, text: string, lot?: number) {
  const h = hackerOf(sim); h.deals++; h.known = true; h.nextDay = sim.state.day + HACKER_CONF.cooldown;
  const notes = of(sim).notes; notes.unshift({ day: sim.state.day, tier: 'cyber', text, lot }); if (notes.length > 14) notes.length = 14;
}

export function buyAtmBypass(sim: Sim): Result {
  if (of(sim).atmBypass) return no('An ATM network bypass is already active.');
  const why = chargeCoin(sim, HACKER_CONF.prices.atm); if (why) return no(why);
  of(sim).atmBypass = true;
  const text = 'ATM network window open: your next cash machine hit skips silent alarms and dye packs (no jammer needed).';
  recordCyber(sim, text); return ok(text);
}

export function buyCyberShield(sim: Sim): Result {
  const why = chargeCoin(sim, HACKER_CONF.prices.shield); if (why) return no(why);
  of(sim).cyberShield = sim.state.day + 5;
  const text = 'Zero-day shield deployed: 0% hack risk across all your computers for 5 days.';
  recordCyber(sim, text); return ok(text);
}

export function buyBankScan(sim: Sim): Result {
  const x = of(sim);
  const pool = sim.state.biz.filter(q => q.lot < 1000 && q.faction !== 0 && q.status !== 'owned' && !foreclosureOf(sim, q.lot) && BIZ[sim.kind(q)].value > 0);
  if (!pool.length) return no('No defaulting commercial accounts found right now.');
  const why = chargeCoin(sim, HACKER_CONF.prices.scan); if (why) return no(why);
  pool.sort((a, c) => BIZ[sim.kind(c)].value - BIZ[sim.kind(a)].value);
  const pick = pool[0]; x.deals[pick.lot] = { until: sim.state.day + 3, off: 0.25 };
  const text = `Bank ledger leak: ${sim.lotName(pick.lot)} is quietly defaulting. Buy it for 25% off (${money(sim.buyValue(pick))}) over the next 3 days.`;
  recordCyber(sim, text, pick.lot); return ok(text);
}

export function buyDigitalScrub(sim: Sim): Result {
  const why = chargeCoin(sim, HACKER_CONF.prices.scrub); if (why) return no(why);
  const pcDistricts = new Set(sim.state.furn.filter(f => f.kind === 'computer').map(f => sim.district(f.lot)));
  for (const d of pcDistricts) sim.state.heat[d] = Math.max(0, sim.state.heat[d] - 15);
  const f = sim.state.x.feds; f.file = Math.max(0, f.file - 8);
  const text = `Digital trails scrubbed: -15 heat in ${pcDistricts.size || 1} district(s) with your computers, and -8 off your federal file.`;
  recordCyber(sim, text); return ok(text);
}

export function buyScannerFeed(sim: Sim): Result {
  const why = chargeCoin(sim, HACKER_CONF.prices.scanner); if (why) return no(why);
  const tip = (sim.state.x.unlocks.heatTip ??= {});
  for (const d of sim.city.districts) tip[d.id] = Math.max(tip[d.id] ?? 0, sim.state.day + 4);
  const hottest = [...sim.city.districts].sort((a, c) => sim.state.heat[c.id] - sim.state.heat[a.id])[0];
  const text = `Police dispatch feed tapped for 4 days across all districts. Hottest: ${hottest.name} (${Math.round(sim.state.heat[hottest.id])} of 100).`;
  recordCyber(sim, text); return ok(text);
}

// ---------- setup & feature registration ----------
function pickVenue(sim: Sim, tier: BrokerTier, rng: Rng): { lot: number; nightLot: number } {
  const diners = sim.state.biz.filter(b => b.lot < 1000 && sim.kind(b) === 'diner');
  const bars = sim.state.biz.filter(b => b.lot < 1000 && sim.kind(b) === 'bar');
  const fallback = sim.state.biz.find(b => b.lot < 1000 && b.lot !== sim.city.home)?.lot ?? sim.city.home;
  if (tier === 1) return { lot: diners.length ? rng.pick(diners).lot : fallback, nightLot: bars.length ? rng.pick(bars).lot : -1 };
  if (tier === 2) {
    const offices = sim.city.lots.flatMap(l => [...planOf(sim.city, l.id).units.values()])
      .filter(u => u.kind === 'office' && !isHideout(sim, u.place) && u.place !== fieldOffice(sim) && !sim.bizAt(u.place));
    return { lot: offices.length ? rng.pick(offices).place : fallback, nightLot: -1 };
  }
  const clubs = clubLots(sim).filter(lot => hallAt(sim, lot).venue === 'supper' || sim.city.lots[lotOf(lot)].floors >= 4);
  const upscale = sim.state.biz.filter(b => b.lot < 1000 && ['gallery', 'jewelry', 'bar'].includes(sim.kind(b)));
  return { lot: clubs.length ? rng.pick(clubs) : upscale.length ? rng.pick(upscale).lot : fallback, nightLot: -1 };
}

function placeBrokers(sim: Sim) {
  const x = of(sim);
  if (!x.hacker?.handle) {
    const rngH = new Rng(sim.state.seed ^ 0x7a1c9e3);
    x.hacker = { handle: rngH.pick(HACKER_CONF.handles), known: false, paid: false, deals: 0, nextDay: 0 };
  }
  if (x.list.length === 3) return;
  const rng = new Rng(sim.state.seed ^ 0x5b4c2d9), names = makeNamer(rng);
  const mk = (tier: BrokerTier): Broker => {
    const v = pickVenue(sim, tier, rng);
    return { tier, first: names.first(), last: names.surname(), look: rng.int(0, 1e6), lot: v.lot, nightLot: v.nightLot, known: false, met: false, paid: tier === 1, deals: 0, nextDay: 0, sourUntil: 0 };
  };
  x.list = [mk(1), mk(2), mk(3)];
}

/** Replaces any dead broker once their 15 / 30 / 60-day reset period is up. */
function replaceDue(sim: Sim) {
  for (const b of of(sim).list) {
    if (b.deadUntil === undefined || sim.state.day < b.deadUntil) continue;
    const rng = new Rng(hashSeed(`broker-new ${sim.state.seed} ${sim.state.day} ${b.tier}`)), names = makeNamer(rng);
    const v = pickVenue(sim, b.tier, rng);
    Object.assign(b, { first: names.first(), last: names.surname(), look: rng.int(0, 1e6), lot: v.lot, nightLot: v.nightLot, known: false, met: false, paid: b.tier === 1, deals: 0, nextDay: 0, sourUntil: 0, deadUntil: undefined });
  }
}

/** Label for a broker's office/venue location. */
export function brokerWhere(sim: Sim, b: Broker) {
  if (b.tier === 1) return b.nightLot >= 0 ? `${sim.lotName(b.lot)} (9 AM–2 PM) or ${sim.lotName(b.nightLot)} (8 PM–1 AM)` : `${sim.lotName(b.lot)} (9 AM–2 PM)`;
  if (b.tier === 2) { const u = unitOf(sim.city, b.lot)?.name; return `${u ? `${u}, ` : ''}${sim.lotName(b.lot)} (10 AM–4 PM)`; }
  return `${sim.lotName(b.lot)} (8 PM–1 AM)`;
}

export const brokers = {
  fresh: (): Brokers => ({ list: [], hacker: { handle: '', known: false, paid: false, deals: 0, nextDay: 0 }, atmBypass: false, cyberShield: -1, pollTip: -1, fedTip: -1, deals: {}, customsTip: false, askedRef: {}, notes: [] }),
  ready: placeBrokers,
  day: replaceDue,
  bend(sim, what, _p, lot) {
    if (what === 'property' && lot !== undefined) {
      const d = foreclosureOf(sim, lot); if (d) return 1 - d.off;
    }
    return 1;
  },
} satisfies Feature<Brokers>;
