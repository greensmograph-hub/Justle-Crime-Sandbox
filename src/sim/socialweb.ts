import { money } from '../core/money';
import { clamp } from '../core/rng';
import { lotOf } from '../world/city';
import { AIRPORT } from './airport';
import { brokerName, brokerOf, brokerPlace } from './brokers';
import { accountOf as cartelAccount } from './cartel';
import { covered, sore, type Outfit } from './county';
import { keeper as exporterKeeper, of as exporterOf, whereIs as exporterWhere } from './exporter';
import type { Feature } from './features';
import { buyer as hallBuyer } from './hall';
import { OWNER_PERSONAS, ownerGate, ownerTodayLot, ownersByPersona } from './owners';
import { STAGES as FED_STAGES, stageOf as fedStage } from './feds';
import { daysLeft as rareDaysLeft, rareOn } from './rare';
import { ITEMS } from './data';
import { risk as smuggleRisk } from './smuggling';
import { STORIES, keeperOf as storageKeeper } from './storage';
import { keeperOf as wholesaleKeeper, HOUSES, supplierOut } from './wholesale';
import type { Result, Sim } from './sim';

/**
 * 0.91.4 Specialist Social Depth, Network Buffs & Cross-Web Ripple Debuffs.
 *
 * Gives the 6 previously "vending machine" specialists (Storage Keeper, Wholesalers, Hall Steward,
 * Car Exporter, County Bikers/Bootleggers, Airport Baggage Handler) real social trust, daily chat/gifts,
 * signature intel, high-trust buffs, and cross-web referrals, plus passive network buffs & ripple debuffs.
 */

export interface SocialWebState {
  /** Last day of chat / gift / intel / referral by specialist key (e.g. 'storage', 'wholesale:0', 'hall', 'exporter', 'bikers', 'family', 'handler'). */
  chatDay: Record<string, number>;
  giftDay: Record<string, number>;
  intelDay: Record<string, number>;
  referred: string[];
  /** Standing (0..50) for specialists that don't have a Person entry in state.people. */
  countyRep: Record<Outfit, number>;
  handlerTrust: number;
  /** Tracks ripple debuffs already fired so they don't repeat every day. */
  firedDebuffs: Record<string, number>;
}

export interface WebResult extends Result {
  markLot?: number;
  markLabel?: string;
}

const ok = (text: string): WebResult => ({ ok: true, text }), no = (text: string): WebResult => ({ ok: false, text });
export const webOf = (sim: Sim): SocialWebState => sim.state.x.socialweb;

// ---------- 1. Storage Facility Keeper ----------

export function storageChat(sim: Sim): Result {
  const W = webOf(sim), p = storageKeeper(sim);
  if (W.chatDay.storage === sim.state.day) return no(`You already talked with ${p.first} today.`);
  W.chatDay.storage = sim.state.day;
  p.met = true;
  sim.feel(p, 2, 'Caught up at self storage');
  return ok('"Half these lockers are junk, half are somebody’s secrets. Stick around and I’ll tell you which." (+2 trust)');
}

export function storageGift(sim: Sim): Result {
  const W = webOf(sim), p = storageKeeper(sim);
  if (W.giftDay.storage === sim.state.day) return no(`You already treated ${p.first} today.`);
  if (sim.state.dirty < 75) return no('You need $75 in cash.');
  sim.state.dirty -= 75;
  W.giftDay.storage = sim.state.day;
  p.met = true;
  sim.feel(p, 6, 'Brought lunch to the storage desk');
  return ok('"Hot food on a slow shift—now you’re talking." (+6 trust)');
}

export function storageIntel(sim: Sim): Result {
  const W = webOf(sim), p = storageKeeper(sim), x = sim.state.x.storage;
  if (p.rel < 8) return no('Needs 8 trust with the storage manager.');
  if (W.intelDay.storage === sim.state.day) return no('Already checked the manifest today.');
  if (!x.sale) return no('No auction is on the board yet.');
  W.intelDay.storage = sim.state.day;
  const open = x.sale.units.filter(u => u.state === 'open');
  if (!open.length) return no('All units on this board are already settled.');
  const hot = open.filter(u => u.story === 'hot').length;
  const best = open.find(u => ['ride', 'jeweller', 'wall', 'trade'].includes(u.story)) ?? open[0];
  return ok(
    `Inside manifest: "${STORIES[best.story].hint}"${hot ? ` Warning: ${hot} unit(s) on this board smell hot (police risk).` : ' None of the open units look hot.'}`,
  );
}

export const storagePreferred = (sim: Sim) => (storageKeeper(sim)?.rel ?? 0) >= 15;

// ---------- 2. Wholesaler Keepers ----------

export function wholesaleChat(sim: Sim, i: number): Result {
  const W = webOf(sim), key = `wholesale:${i}`, p = wholesaleKeeper(sim, i);
  if (W.chatDay[key] === sim.state.day) return no(`You already spoke with ${p.first} today.`);
  W.chatDay[key] = sim.state.day;
  p.met = true;
  sim.feel(p, 2, `Caught up at ${HOUSES[i].name}`);
  return ok('"Reliable buyers get first crack off the morning lorry." (+2 trust)');
}

export function wholesaleGift(sim: Sim, i: number): Result {
  const W = webOf(sim), key = `wholesale:${i}`, p = wholesaleKeeper(sim, i);
  if (W.giftDay[key] === sim.state.day) return no(`You already did that for ${p.first} today.`);
  if (sim.state.dirty < 100) return no('You need $100 in cash.');
  sim.state.dirty -= 100;
  W.giftDay[key] = sim.state.day;
  p.met = true;
  sim.feel(p, 6, 'Tipped the wholesale dock');
  return ok('"I’ll set an extra crate aside when your truck rolls in." (+6 trust)');
}

export function wholesaleIntel(sim: Sim, i: number): WebResult {
  const W = webOf(sim), key = `wholesale:${i}`, p = wholesaleKeeper(sim, i);
  if (p.rel < 8) return no('Needs 8 trust with this wholesaler.');
  if (W.intelDay[key] === sim.state.day) return no('Already got supply word today.');
  W.intelDay[key] = sim.state.day;
  const goods = HOUSES[i].goods;
  const out = goods.filter(k => supplierOut(sim, k));
  // Find an independent shop that buys/uses goods from this wholesale house.
  const shop = sim.state.biz.find(b => b.lot < 1000 && b.faction === -1 && sim.uses(b).some(u => goods.includes(u)));
  if (shop) {
    return {
      ok: true,
      text: `${sim.lotName(shop.lot)} is burning through ${HOUSES[i].name.toLowerCase()} stock.${out.length ? ` Shortages right now: ${out.map(k => ITEMS[k].name.toLowerCase()).join(', ')}.` : ' All lines stocked.'}`,
      markLot: shop.lot,
      markLabel: sim.lotName(shop.lot),
    };
  }
  return ok(out.length ? `Shortages right now: ${out.map(k => ITEMS[k].name.toLowerCase()).join(', ')}.` : `${HOUSES[i].name} has full stock on every line today.`);
}

export const wholesalePreferred = (sim: Sim, i: number) => (wholesaleKeeper(sim, i)?.rel ?? 0) >= 14;

// ---------- 3. Longshoremen's Hall Steward ----------

export function hallChat(sim: Sim): Result {
  if (!sim.state.x.hall.vouched) return no('Get vouched into the hall first.');
  const W = webOf(sim), p = hallBuyer(sim);
  if (W.chatDay.hall === sim.state.day) return no(`You already spoke with ${p.first} today.`);
  W.chatDay.hall = sim.state.day;
  p.met = true;
  sim.feel(p, 2, 'Talked shop at the Longshoremen’s hall');
  return ok('"Union men remember who brings clean barrels on time." (+2 trust)');
}

export function hallGift(sim: Sim): Result {
  if (!sim.state.x.hall.vouched) return no('Get vouched into the hall first.');
  const W = webOf(sim), p = hallBuyer(sim);
  if (W.giftDay.hall === sim.state.day) return no('You already bought a round for the hall today.');
  if (sim.state.dirty < 120) return no('You need $120 in cash.');
  sim.state.dirty -= 120;
  W.giftDay.hall = sim.state.day;
  p.met = true;
  sim.feel(p, 6, 'Bought a round for the dock union');
  return ok('"Here’s to smooth tides and quiet piers." (+6 trust)');
}

export function hallIntel(sim: Sim): Result {
  if (!sim.state.x.hall.vouched) return no('Get vouched into the hall first.');
  const W = webOf(sim), p = hallBuyer(sim);
  if (p.rel < 10) return no('Needs 10 trust with the hall steward.');
  if (W.intelDay.hall === sim.state.day) return no('Already checked the shipping manifest today.');
  W.intelDay.hall = sim.state.day;
  const nextDay = sim.state.day + rareDaysLeft(sim.state.day);
  const nextGoods = rareOn(nextDay).map(k => ITEMS[k].name.toLowerCase()).join(', ');
  const seaRisk = Math.round(smuggleRisk(sim, 'sea') * 100);
  return ok(`Next ship (in ${rareDaysLeft(sim.state.day)}d) brings: ${nextGoods}. Current dock patrol risk: ${seaRisk}%.`);
}

// ---------- 4. The Car Exporter ----------

export function exporterChat(sim: Sim): Result {
  const p = exporterKeeper(sim);
  if (!p) return no('Not available.');
  const W = webOf(sim);
  if (W.chatDay.exporter === sim.state.day) return no(`You already spoke with ${p.first} today.`);
  W.chatDay.exporter = sim.state.day;
  p.met = true;
  sim.feel(p, 2, 'Caught up on the quay');
  return ok('"Bring them clean, no sirens behind you, and my lists get longer." (+2 trust)');
}

export function exporterGift(sim: Sim): Result {
  const p = exporterKeeper(sim);
  if (!p) return no('Not available.');
  const W = webOf(sim);
  if (W.giftDay.exporter === sim.state.day) return no(`You already did that for ${p.first} today.`);
  if (sim.state.dirty < 150) return no('You need $150 in cash.');
  sim.state.dirty -= 150;
  W.giftDay.exporter = sim.state.day;
  p.met = true;
  sim.feel(p, 6, 'Brought parts & grease for the quay');
  return ok('"Good timing. I’ll keep the best orders at the top for you." (+6 trust)');
}

export function exporterIntel(sim: Sim): WebResult {
  const p = exporterKeeper(sim);
  if (!p) return no('Not available.');
  if (p.rel < 8) return no('Needs 8 trust with the Exporter.');
  const W = webOf(sim);
  if (W.intelDay.exporter === sim.state.day) return no('Already got the hot sheet today.');
  const open = exporterOf(sim).list.filter(w => w.state === 'open');
  if (!open.length) return no('No open cars on the list right now.');
  W.intelDay.exporter = sim.state.day;
  const best = [...open].sort((a, b) => b.pay - a.pay)[0];
  const tracked = open.filter(w => w.tracker).length;
  return {
    ok: true,
    text: `Hot Sheet: Top payout is ${money(best.pay)} (${exporterWhere(sim, best)}). ${tracked ? `${tracked} open car(s) have a live GPS tracker — strip or disable before parking.` : 'None of the open cars have live trackers.'}`,
    markLot: best.lot >= 0 ? lotOf(best.lot) : undefined,
  };
}

export function exporterReferDeveloper(sim: Sim): WebResult {
  const p = exporterKeeper(sim);
  if (!p) return no('Not available.');
  if (p.rel < 12) return no('Needs 12 trust with the Exporter.');
  const W = webOf(sim);
  if (W.referred.includes('exporter:dev')) return no('Already got that introduction.');
  const dev = ownersByPersona(sim, 'developer')[0];
  if (!dev) return no('No Shark Developers in this city.');
  W.referred.push('exporter:dev');
  const boss = sim.state.people[dev.who];
  boss.met = true;
  sim.feel(boss, 6, `${p.first} (The Exporter) vouched for you`);
  const lot = ownerTodayLot(sim, dev);
  return {
    ok: true,
    text: `${p.first} introduced you to ${sim.name(boss)} (${OWNER_PERSONAS.developer.label}, +6 trust) — visiting ${sim.lotName(lot)}.`,
    markLot: lot,
    markLabel: sim.name(boss),
  };
}

// ---------- 5. County Bikers & Bootlegging Family ----------

export const countyRepOf = (sim: Sim, o: Outfit): number => webOf(sim).countyRep[o] ?? 0;

export function countyChat(sim: Sim, o: Outfit): Result {
  if (sore(sim, o)) return no('They are sore at you right now.');
  if (!covered(sim, o)) return no('Pay your weekly dues first.');
  const W = webOf(sim), key = `county:${o}`;
  if (W.chatDay[key] === sim.state.day) return no('You already drank with them today.');
  W.chatDay[key] = sim.state.day;
  W.countyRep[o] = clamp((W.countyRep[o] ?? 0) + 3, 0, 50);
  return ok(
    o === 'bikers'
      ? '"Good to see someone who pays dues on time instead of sneaking through the woods." (+3 standing)'
      : '"Our grandfather ran oak barrels down this ridge. Respect the woods and they respect you." (+3 standing)',
  );
}

export function countyGift(sim: Sim, o: Outfit): Result {
  if (sore(sim, o)) return no('They are sore at you right now.');
  if (!covered(sim, o)) return no('Pay your weekly dues first.');
  const W = webOf(sim), key = `county:${o}`;
  if (W.giftDay[key] === sim.state.day) return no('You already bought a round for them today.');
  if (sim.state.dirty < 100) return no('You need $100 in cash.');
  sim.state.dirty -= 100;
  W.giftDay[key] = sim.state.day;
  W.countyRep[o] = clamp((W.countyRep[o] ?? 0) + 7, 0, 50);
  return ok(o === 'bikers' ? '"Now that’s club hospitality." (+7 standing)' : '"A proper toast. You’re welcome at our table." (+7 standing)');
}

export function countyIntel(sim: Sim, o: Outfit): Result {
  if (sore(sim, o) || !covered(sim, o)) return no('Keep your dues paid and standing clean first.');
  if (countyRepOf(sim, o) < 10) return no('Needs 10 standing with this outfit.');
  const W = webOf(sim), key = `county:${o}`;
  if (W.intelDay[key] === sim.state.day) return no('Already heard the county word today.');
  W.intelDay[key] = sim.state.day;
  if (o === 'bikers') {
    const t1 = brokerOf(sim, 1);
    if (t1 && !t1.known) {
      t1.known = true;
      return ok(`Biker scout word: ${brokerName(t1)} (Tier 1 Street Broker) is working out of ${sim.lotName(lotOf(brokerPlace(sim, t1)))}.`);
    }
    return ok(`Biker scout word: highway patrols are quiet today. Your club standing (${countyRepOf(sim, o)}) gives you Safe Passage out here.`);
  }
  const wknd = sim.state.day % 7 === 6 || sim.state.day % 7 === 0;
  return ok(
    wknd
      ? 'Bootlegger tip: It’s the weekend — city bars are paying 50% higher volume for liquor & moonshine right now!'
      : 'Bootlegger tip: Stockpile aged moonshine & top-shelf for Saturday/Sunday when city bars surge 50%.',
  );
}

export function countyReferOwner(sim: Sim, o: Outfit): WebResult {
  if (sore(sim, o) || !covered(sim, o)) return no('Keep your dues paid first.');
  const need = o === 'bikers' ? 12 : 16;
  if (countyRepOf(sim, o) < need) return no(`Needs ${need} standing.`);
  const W = webOf(sim), key = `county:${o}:owner`;
  if (W.referred.includes(key)) return no('Already got that introduction.');
  const targetPersona = o === 'bikers' ? 'slumlord' : 'old_money';
  const target = ownersByPersona(sim, targetPersona)[0];
  if (!target) return no('No matching landlord in this city.');
  W.referred.push(key);
  const boss = sim.state.people[target.who];
  boss.met = true;
  if (targetPersona === 'old_money') target.vouched = true;
  sim.feel(boss, 6, o === 'bikers' ? 'County Bikers vouched for you' : 'County Bootlegging Family vouched for you');
  const lot = ownerTodayLot(sim, target);
  return {
    ok: true,
    text: `Introduced you to ${sim.name(boss)} (${OWNER_PERSONAS[targetPersona].label}, +6 trust${targetPersona === 'old_money' ? ', velvet rope unlocked' : ''}) — visiting ${sim.lotName(lot)}.`,
    markLot: lot,
    markLabel: sim.name(boss),
  };
}

// ---------- 6. Airport Baggage Handler ----------

export const handlerTrustOf = (sim: Sim) => webOf(sim).handlerTrust ?? 0;

/** Effective daily handler fee: $80 base, $40 at 15+ trust (Cleared Ramp), $0 at 25+ trust. */
export function handlerFee(sim: Sim): number {
  const t = handlerTrustOf(sim);
  if (t >= 25) return 0;
  if (t >= 15) return Math.round(AIRPORT.handler / 2);
  return AIRPORT.handler;
}

export function handlerChat(sim: Sim): Result {
  const W = webOf(sim);
  if (W.chatDay.handler === sim.state.day) return no('You already talked with the handler today.');
  W.chatDay.handler = sim.state.day;
  W.handlerTrust = clamp((W.handlerTrust ?? 0) + 3, 0, 50);
  return ok('"Keep your bags zipped and your name off the manifest—we’ll get along fine." (+3 trust)');
}

export function handlerGift(sim: Sim): Result {
  const W = webOf(sim);
  if (W.giftDay.handler === sim.state.day) return no('You already tipped the handler today.');
  if (sim.state.dirty < 100) return no('You need $100 in cash.');
  sim.state.dirty -= 100;
  W.giftDay.handler = sim.state.day;
  W.handlerTrust = clamp((W.handlerTrust ?? 0) + 7, 0, 50);
  return ok('"Appreciate the tip. Your luggage gets the quiet belt." (+7 trust)');
}

export function handlerIntel(sim: Sim): Result {
  if (handlerTrustOf(sim) < 10) return no('Needs 10 trust with the baggage handler.');
  const W = webOf(sim);
  if (W.intelDay.handler === sim.state.day) return no('Already checked customs chatter today.');
  W.intelDay.handler = sim.state.day;
  const f = sim.state.x.feds;
  const stage = FED_STAGES[fedStage(sim)];
  const watch = f.watch >= 0 ? ` Agents have eyes near ${sim.lotName(f.watch)}.` : ' No federal tail spotted on your lots.';
  return ok(`Customs & Fed chatter: Federal posture is "${stage}" (file ${Math.round(f.file)}/100).${watch}`);
}

// ---------- Cross-Web Passive Buffs & Daily Ripple Debuffs ----------

function dailySocialWeb(sim: Sim) {
  const W = webOf(sim), s = sim.state;

  // 1. Block Watch buff: met Block Steward at 20+ trust (while clean) cools district heat overnight by -4.
  for (const o of ownersByPersona(sim, 'neighborhood')) {
    const p = s.people[o.who];
    if (p?.met && p.rel >= 20 && !ownerGate(sim, o)) {
      s.heat[o.district] = Math.max(0, (s.heat[o.district] ?? 0) - 4);
    }
  }

  // 2. Ripple Debuff — Supper Club Gossip: missed Glint Salt debt leaks -6 trust to Old Money.
  const sparkle = cartelAccount(sim, 'sparkle');
  if (sparkle.debt && sparkle.debt.missed > 0) {
    const key = `sparkle_debt:${sparkle.debt.by}`;
    if (!W.firedDebuffs[key]) {
      W.firedDebuffs[key] = s.day;
      for (const om of ownersByPersona(sim, 'old_money')) {
        sim.feel(s.people[om.who], -6, 'Supper club gossip about unpaid salt debt');
      }
      sim.say('Word of your missed glint salt debt spread through the supper clubs (-6 trust with Old Money).', 'bad');
    }
  }

  // 3. Ripple Debuff — Supply Burn: holding up a wholesaler sours your voucher & Cut-Rate Slumlords.
  const wh = s.x.wholesale;
  if (wh && wh.barred > s.day) {
    const key = `wh_burn:${wh.barred}`;
    if (!W.firedDebuffs[key]) {
      W.firedDebuffs[key] = s.day;
      for (const sl of ownersByPersona(sim, 'slumlord')) {
        if (s.people[sl.who]?.met) sim.feel(s.people[sl.who], -10, 'Held up a wholesale house');
      }
    }
  }
}

export const socialweb = {
  fresh: (): SocialWebState => ({
    chatDay: {},
    giftDay: {},
    intelDay: {},
    referred: [],
    countyRep: { bikers: 0, family: 0 },
    handlerTrust: 0,
    firedDebuffs: {},
  }),
  day: dailySocialWeb,
  bend(sim, what, p) {
    const s = sim.state;
    // Contractor Rep buff: 5+ completed jobs grants +10% trust gain with shopkeepers & landlords.
    if (what === 'gain' && (s.stats.jobs ?? 0) >= 5 && p && !p.crew) {
      return 1.1;
    }
    // Old Money Credit buff: met Old Money at 20+ trust grants +25% daily clean bank deposit cap.
    if (what === 'deposit' && ownersByPersona(sim, 'old_money').some(o => s.people[o.who]?.met && s.people[o.who].rel >= 20)) {
      return 1.25;
    }
    // Union Standing (Hall Steward 16+ trust): +6% barrel payout, -10% rare/marble crate cost.
    if (p && s.x.hall?.who === p.id && p.rel >= 16) {
      if (what === 'price') return 1.06;
      if (what === 'cost') return 0.9;
    }
    // Wholesaler Preferred Account (14+ trust): -8% crate cost.
    if (p && s.x.wholesale?.who?.includes(p.id) && p.rel >= 14 && what === 'cost') {
      return 0.92;
    }
    return 1;
  },
} satisfies Feature<SocialWebState>;
