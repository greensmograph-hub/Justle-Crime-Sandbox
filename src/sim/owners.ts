import { money } from '../core/money';
import { Rng, clamp, hashSeed } from '../core/rng';
import type { RepairKind, RepairMods } from '../game/handyRules';
import { REPAIR_NAMES } from '../game/handyRules';
import { lotOf, lotPoint, type BizKind } from '../world/city';
import { planOf } from '../world/interior';
import { brokerName, brokerOf, brokerPlace } from './brokers';
import { unlockArrival } from './arrivals';
import { accountOf } from './cartel';
import { away } from './crew';
import { sleuths } from './detective';
import type { Feature } from './features';
import { flash } from './flash';
import { buyer as hallBuyer, roomFor, vouchHall } from './hall';
import { denOf, hustlers } from './hangouts';
import { deskOf } from './hotels';
import { BIG, newcomer, unitsNear } from './missions';
import { pestsAt } from './pests';
import { officers, sergeantPost } from './precinct';
import type { Job, Person, Result, Sim } from './sim';
import { contact as smuggleContact, runs as smuggleRuns } from './smuggling';
import { seeCop, seeCrew } from './unlocks';
import { keeperOf as wholesaleKeeper } from './wholesale';

/**
 * Property owners, handyman tool gear, crew repair dispatch, and the cross-networking web.
 *
 * Four distinct landlord archetypes act as social hubs across the city:
 * - Cut-rate slumlord: hustler/counterfeiting hub (Wholesale, Print Shop plates, paperjam Forgers, Bikers, crooked sergeants).
 * - Block steward: anti-flash, clean-record community activist (block-wide tenant trust, grassroots politicians only, Sheriff/detective cover, Old Money intro).
 * - Shark developer: corporate 90s office/tech-startup & dockside speculator (Longshoremen's Hall, Black-Hat Broker, nullpigeon/dialtone hustle crews, Tier 2 broker, crew dispatch bonus, Old Money intro).
 * - Old money: billionaire velvet-rope tier (requires referral or $25k clean bank + 3 fronts; Tier 3 High-Roller Broker, Council Influence kingmaking, Jeweler, Hotel Managers, County Sheriff/Bootleggers, 30% prime foreclosures).
 */

export type ToolId = 'toolbelt' | 'multimeter' | 'driver';
export interface ToolSpec {
  id: ToolId;
  name: string;
  price: number;
  at: BizKind[];
  note: string;
}
export const HANDY_TOOLS: Record<ToolId, ToolSpec> = {
  toolbelt: {
    id: 'toolbelt',
    name: 'Utility tool belt',
    price: 110,
    at: ['garden', 'corner'],
    note: '+18% repair steadiness & +1 extra slip allowed on all repair mini-games',
  },
  multimeter: {
    id: 'multimeter',
    name: 'Insulated multimeter',
    price: 240,
    at: ['garden', 'pawn', 'phones'],
    note: '+22% steadiness on electrical/machine fixes (fuses, neon signs, coolers, AC) & reduces wire-rush shocks',
  },
  driver: {
    id: 'driver',
    name: 'Impact driver',
    price: 320,
    at: ['garden', 'pawn'],
    note: '+25% faster bolt/screw/pry work & +15% steadiness on structural repairs; speeds up crew repairs',
  },
};
export const TOOL_KEYS: ToolId[] = ['toolbelt', 'multimeter', 'driver'];

export type BridgeKind =
  | 'property'
  | 'hotel'
  | 'politics'
  | 'broker'
  | 'backchannel'
  | 'counterfeit'
  | 'docks'
  | 'hustle'
  | 'county'
  | 'jeweler'
  | 'old_money_intro';

export type OwnerPersona = 'old_money' | 'slumlord' | 'neighborhood' | 'developer';

export interface PersonaSpec {
  id: OwnerPersona;
  label: string;
  tagline: string;
  giftLabel: string;
  giftCost: number;
  giftTrust: number;
  chatLines: string[];
  /** Bridges available through this archetype (in display order). */
  bridges: BridgeKind[];
  /** Bridges this owner refuses on principle (or lacks access to), with an in-character reason. */
  refuses: Partial<Record<BridgeKind, string>>;
  /** Custom trust thresholds for bridges this owner excels at. */
  trustMod: Partial<Record<BridgeKind, number>>;
}

export const OWNER_PERSONAS: Record<OwnerPersona, PersonaSpec> = {
  slumlord: {
    id: 'slumlord',
    label: 'Cut-rate slumlord',
    tagline: 'Cash-only hustler wired into counterfeiting supplies, forgers, bikers & crooked sergeants',
    giftLabel: 'Slide cash under the table',
    giftCost: 100,
    giftTrust: 6,
    chatLines: [
      '"Paint over it, tighten the pipe, and don’t ask me for receipts."',
      '"City inspectors? I’ve got three sergeants on speed dial."',
      '"Need paper, ink, or a quiet basement? Everybody’s got a way to get over."',
    ],
    bridges: ['counterfeit', 'hustle', 'property', 'backchannel', 'county', 'broker'],
    refuses: {
      hotel: '"Do I look like I drink at uptown hotels? Ask somebody in a tuxedo."',
      jeweler: '"Diamonds? I deal in sheetrock and cash envelopes."',
      docks: '"Union docks are too rich for my blood."',
      old_money_intro: '"Those billionaires wouldn’t let me park on their curb."',
    },
    trustMod: { counterfeit: 12, hustle: 14, property: 10, backchannel: 15, county: 16, broker: 16 },
  },
  neighborhood: {
    id: 'neighborhood',
    label: 'Block steward',
    tagline: 'Community activist — anti-flash, anti-crime, backs grassroots politics & clean neighborhood work',
    giftLabel: 'Chip in for the block',
    giftCost: 80,
    giftTrust: 5,
    chatLines: [
      '"My father laid the brick on this corner. Keep the flash downtown and look after the shops."',
      '"Politicians only remember this street in election week—unless they’re one of ours."',
      '"Honest hands and a clean name mean more to me than a briefcase of dirty bills."',
    ],
    bridges: ['property', 'politics', 'backchannel', 'old_money_intro'],
    refuses: {
      broker: '"I don’t mix with information brokers. Keep it between neighbors."',
      counterfeit: '"Keep counterfeit schemes off my block."',
      hustle: '"I don’t steer people toward street hustlers or crooks."',
      county: '"I don’t deal with bikers or moonshiners out in the woods."',
      hotel: '"Those uptown hotels priced half our neighbors out."',
      docks: '"My business is right here on this block, not down at the piers."',
      jeweler: '"Take that uptown. We’re keeping storefronts open here."',
    },
    trustMod: { property: 10, politics: 14, backchannel: 16, old_money_intro: 18 },
  },
  developer: {
    id: 'developer',
    label: 'Shark developer',
    tagline: 'Corporate 90s office & tech-startup speculator with dockside warehouse, hacker & union pull',
    giftLabel: 'Pick up the power-lunch tab',
    giftCost: 200,
    giftTrust: 7,
    chatLines: [
      '"Time is equity, kid. Office suites, tech floors, dock warehouses—turn them fast."',
      '"Don’t swing a hammer yourself if you’ve got a crew. Think like a contractor."',
      '"Every dot-com kid in a leased floor thinks they’re a mogul. I own the floor."',
    ],
    bridges: ['docks', 'hustle', 'property', 'politics', 'broker', 'old_money_intro'],
    refuses: {
      counterfeit: '"Small-time counterfeiting? Don’t waste my lunch hour."',
      county: '"If it doesn’t have a fiber line or a loading dock, I’m not interested."',
      jeweler: '"Jewelry’s old money’s hobby. I buy square footage."',
    },
    trustMod: { docks: 12, hustle: 14, property: 10, politics: 14, broker: 15, old_money_intro: 18 },
  },
  old_money: {
    id: 'old_money',
    label: 'Old-money billionaire',
    tagline: 'Velvet-rope estate dynasty — Tier 3 high-roller brokers, council kingmaking, jewelers & hotels',
    giftLabel: 'Bring a bottle of vintage wine',
    giftCost: 150,
    giftTrust: 6,
    chatLines: [
      '"My family has held these deeds since the sixties. Introductions matter."',
      '"City Hall listens when the people who underwrite the city pick up the phone."',
      '"Clean craftsmanship and discretion open rooms money alone never will."',
    ],
    bridges: ['broker', 'politics', 'jeweler', 'hotel', 'property', 'county'],
    refuses: {
      counterfeit: '"Please. Don’t insult my table with street counterfeiting."',
      hustle: '"I don’t consort with basement hackers or forgers."',
      docks: '"My developers handle the piers. I handle the deeds."',
      old_money_intro: '"You’re already in the room."',
    },
    trustMod: { jeweler: 12, hotel: 12, politics: 14, property: 14, broker: 16, county: 16 },
  },
};

export interface PropertyOwner {
  who: number;
  district: number;
  /** Building lots owned by this landlord. */
  lots: number[];
  /** High-society uptown owner vs rough/slumlord district owner. */
  uptown: boolean;
  /** Personality & principle archetype governing dialogue, gifts, gates, and bridges. */
  persona?: OwnerPersona;
  /** Whether someone in the network formally introduced the player (unlocks Old Money velvet rope). */
  vouched?: boolean;
  /** Last day the player gave them a gift. */
  giftDay?: number;
  /** Last day a bridge favor was called in with this owner. */
  bridgeDay?: number;
  /** Bridges already unlocked/used with this owner. */
  used?: Partial<Record<BridgeKind, number>>;
}

export interface RepairErrand {
  jobId: number;
  left: number;
}

export interface OwnersState {
  list: PropertyOwner[];
  tools: ToolId[];
  errands: Record<number, RepairErrand>;
  /** Person IDs who have already given the player a Property Owner referral. */
  referredBy?: number[];
}

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const ownersOf = (sim: Sim): OwnersState => sim.state.x.owners;
export const hasTool = (sim: Sim, id: ToolId) => ownersOf(sim).tools.includes(id);

export function buyTool(sim: Sim, id: ToolId): Result {
  const spec = HANDY_TOOLS[id];
  if (hasTool(sim, id)) return no(`You already own a ${spec.name.toLowerCase()}.`);
  if (sim.state.dirty < spec.price) return no(`You need ${money(spec.price)} in cash.`);
  sim.state.dirty -= spec.price;
  ownersOf(sim).tools.push(id);
  return ok(`Bought ${spec.name.toLowerCase()}. ${spec.note}.`);
}

const ELECTRICAL = new Set<RepairKind>(['fuses', 'sign', 'cooler', 'ac']);
const STRUCTURAL = new Set<RepairKind>(['door', 'windows', 'stairs', 'holes', 'leak', 'vent', 'storage', 'flood', 'boiler']);

/** Computes steady bonus and RepairMods for a given repair kind and severity based on owned handyman gear. */
export function repairGearMods(sim: Sim, kind: RepairKind, severity: 1 | 2 | 3 = 1): { steadyBonus: number; mods: RepairMods } {
  const belt = hasTool(sim, 'toolbelt');
  const meter = hasTool(sim, 'multimeter');
  const driver = hasTool(sim, 'driver');
  let steadyBonus = 0;
  if (belt) steadyBonus += 0.18;
  if (meter && ELECTRICAL.has(kind)) steadyBonus += 0.22;
  if (driver && STRUCTURAL.has(kind)) steadyBonus += 0.15;
  return {
    steadyBonus: Math.min(0.42, steadyBonus),
    mods: {
      severity,
      extraSlips: belt ? 1 : 0,
      workSpeed: driver ? 1.25 : 1,
      safeWires: meter && ELECTRICAL.has(kind),
    },
  };
}

/** Appropriate repair kinds for a given shop trade. */
export function shopFaultPool(kind: BizKind): RepairKind[] {
  switch (kind) {
    case 'diner': case 'bar': return ['boiler', 'flood', 'cooler', 'sign'];
    case 'arcade': case 'video': case 'phones': return ['fuses', 'sign', 'cooler', 'ac'];
    case 'laundry': return ['boiler', 'flood', 'ac', 'fuses'];
    case 'corner': case 'liquor': return ['cooler', 'sign', 'door', 'fuses'];
    case 'garage': case 'chop': case 'cycles': return ['fuses', 'door', 'boiler', 'ac'];
    default: return ['fuses', 'door', 'sign', 'ac', 'holes', 'windows'];
  }
}

export const OWNER_FAULTS: RepairKind[] = [
  'windows', 'boiler', 'fuses', 'door', 'flood', 'holes', 'stairs', 'leak', 'vent', 'storage', 'sign', 'ac', 'cooler',
];

/** Modest honest pay for repair jobs (scaled lightly by severity so it never becomes an earning exploit). */
export const repairPay = (severity: 1 | 2 | 3, ownerBonus = false) =>
  (severity === 3 ? 85 : severity === 2 ? 65 : 45) + (ownerBonus ? 10 : 0);

export const severityLabel = (sev: 1 | 2 | 3 = 1) => (sev === 3 ? 'Severe' : sev === 2 ? 'Moderate' : 'Light');

// ---------- Property Owner spawning, specialization & gates ----------

export const personaOf = (o: PropertyOwner): OwnerPersona =>
  o.persona ?? (o.uptown ? (o.district % 2 === 0 ? 'old_money' : 'developer') : (o.district % 2 === 0 ? 'slumlord' : 'neighborhood'));

export const bridgeNeed = (o: PropertyOwner, kind: BridgeKind): number =>
  OWNER_PERSONAS[personaOf(o)].trustMod[kind] ?? BRIDGE_TRUST[kind];

/** Count of legitimate/owned non-home properties the player holds. */
const ownedFrontCount = (sim: Sim) =>
  sim.owned().filter(b => b.lot !== sim.city.home && sim.kind(b) !== 'home').length;

/**
 * Checks whether the player currently meets this Property Owner's access standards.
 * Returns null if welcome, or an in-character refusal string if gated.
 */
export function ownerGate(sim: Sim, o: PropertyOwner): string | null {
  const kind = personaOf(o);
  if (kind === 'neighborhood') {
    if (flash(sim) >= 35) {
      return '"Leave the gold and the flash downtown — dress down before you come talking business on my block." (Flash must be under 35)';
    }
    if ((sim.state.heat[o.district] ?? 0) >= 25) {
      return '"Too many sirens following your name around this district. Cool off before you knock on my door." (District heat must be under 25)';
    }
    if ((sim.state.x.feds?.file ?? 0) >= 20 || sim.state.x.feds?.indicted) {
      return '"Word is federal agents have a file on you. I keep this block clean." (Federal file must be under 20)';
    }
    if ((sim.state.x.finance?.accountant?.retainerUntil ?? -1) >= sim.state.day) {
      return '"Word is you’ve got a crooked accountant cooking shell books for you. Drop that retainer before coming onto my block."';
    }
    if ((sim.state.x.legal?.mob?.retainerUntil ?? -1) >= sim.state.day) {
      return '"You’ve got a mob consigliere on retainer. Drop that dirty lawyer before knocking on my door."';
    }
  }
  if (kind === 'old_money') {
    if (sim.state.x.feds?.indicted) {
      return '"You have an active federal warrant. My family doesn’t take meetings with fugitives."';
    }
    const selfMade = ownedFrontCount(sim) >= 3 && sim.state.bank >= 25000;
    if (!o.vouched && !selfMade) {
      return '"My estate manager handles contractors. Earn a formal introduction (from a Shark Developer, Block Steward, Hotel Manager, Jeweler, or Glint contact) — or build a real portfolio ($25,000 clean bank + 3 owned properties)."';
    }
  }
  return null;
}

/** Picks lots that match the archetype's real-estate specialization. */
function pickSpecializedLots(sim: Sim, rng: Rng, district: number, persona: OwnerPersona): number[] {
  const bizLots = sim.city.lots.filter(
    l => l.id !== sim.city.home && l.biz && l.biz !== 'bank' && l.biz !== 'home' && sim.district(l.id) === district,
  );
  const officeLots = sim.city.lots.filter(
    l => l.id !== sim.city.home && !l.grown && !l.mark && !l.civic && sim.district(l.id) === district && planOf(sim.city, l.id).use === 'offices',
  );
  const prefer = (l: typeof bizLots[number]): number => {
    const k = l.biz;
    if (persona === 'developer') {
      if (planOf(sim.city, l.id).use === 'offices') return 3;
      if (k && ['miner', 'render', 'clicks', 'phones', 'garage', 'chop'].includes(k)) return 2;
    } else if (persona === 'old_money') {
      if (k && ['gallery', 'jewelry', 'bar', 'diner', 'streetwear'].includes(k)) return 3;
      if (l.floors >= 3) return 2;
    } else if (persona === 'slumlord') {
      if (k && ['print', 'pawn', 'liquor', 'laundry', 'chop', 'tattoo'].includes(k)) return 3;
    } else if (persona === 'neighborhood') {
      if (k && ['corner', 'diner', 'barber', 'laundry', 'garden', 'video', 'records'].includes(k)) return 3;
    }
    return 1;
  };
  const pool = persona === 'developer' && officeLots.length
    ? [...new Set([...officeLots.map(l => l.id), ...bizLots.map(l => l.id)])]
    : bizLots.map(l => l.id);
  const scored = rng.shuffle(pool).sort((a, b) => prefer(sim.city.lots[b]) - prefer(sim.city.lots[a]));
  return scored.slice(0, Math.min(5, Math.max(2, Math.floor(scored.length / 3))));
}

function ensureOwners(sim: Sim) {
  const O = ownersOf(sim);
  if (O.list.length > 0) {
    for (const o of O.list) o.persona ??= personaOf(o);
    return;
  }
  const rng = new Rng(hashSeed(`owners:${sim.state.seed}`));
  const validDistricts = sim.city.districts.filter(d => {
    const n = sim.city.lots.filter(l => l.id !== sim.city.home && l.biz && l.biz !== 'bank' && l.biz !== 'home' && sim.district(l.id) === d.id).length;
    return n >= 2;
  });
  // Sort by wealth descending so the wealthiest districts host Old Money & Shark Developers, and local districts host Stewards & Slumlords.
  const byWealth = [...validDistricts].sort((a, b) => (sim.state.wealth[b.id] ?? 1) - (sim.state.wealth[a.id] ?? 1));
  const assigned = new Map<number, OwnerPersona>();
  const allFour: OwnerPersona[] = ['old_money', 'developer', 'neighborhood', 'slumlord'];
  byWealth.forEach((d, idx) => {
    if (idx < allFour.length) {
      assigned.set(d.id, allFour[idx]);
    } else {
      const uptown = (sim.state.wealth[d.id] ?? 1) >= 1.02;
      assigned.set(d.id, rng.pick(uptown ? (['old_money', 'developer'] as OwnerPersona[]) : (['slumlord', 'neighborhood', 'developer'] as OwnerPersona[])));
    }
  });

  for (const d of validDistricts) {
    const persona = assigned.get(d.id)!;
    const owned = pickSpecializedLots(sim, rng, d.id, persona);
    if (owned.length < 2) continue;
    const p = newcomer(sim, rng, owned[0]);
    p.job = 'street';
    for (const lot of owned) {
      const b = sim.bizAt(lot);
      if (b && b.owner >= 0 && b.owner !== p.id) {
        const tenant = sim.state.people[b.owner];
        if (!p.links.some(l => l.id === tenant.id)) p.links.push({ id: tenant.id, good: true });
        if (!tenant.links.some(l => l.id === p.id)) tenant.links.push({ id: p.id, good: true });
      }
    }
    const uptown = persona === 'old_money' || persona === 'developer' || (sim.state.wealth[d.id] ?? 1) >= 1.02;
    O.list.push({ who: p.id, district: d.id, lots: owned, uptown, persona });
  }
}

/** Personality-driven daily catch-up with a Property Owner. */
export function ownerChat(sim: Sim, o: PropertyOwner): Result {
  const gate = ownerGate(sim, o);
  if (gate) return no(gate);
  const p = sim.state.people[o.who];
  const r = sim.chat(p);
  if (!r.ok) return r;
  const kind = personaOf(o);
  const spec = OWNER_PERSONAS[kind];
  const line = spec.chatLines[(sim.state.day + o.who) % spec.chatLines.length];
  let extra = '';
  if (kind === 'developer' && sim.state.bank >= 5000) {
    sim.feel(p, 1, 'Respected your bankroll');
    extra = ' (+1 bonus trust — respects your bank balance)';
  } else if (kind === 'neighborhood') {
    const tLot = o.lots[(sim.state.day + 1) % o.lots.length];
    const b = sim.bizAt(tLot);
    if (b && b.owner >= 0) {
      sim.feel(sim.state.people[b.owner], 1, `${p.first} spoke well of you`);
      extra = ` (${p.first} put in a good word at ${sim.lotName(tLot)})`;
    }
  } else if (kind === 'old_money' && (sim.state.x.needs?.clean ?? 1) >= 0.85) {
    sim.feel(p, 1, 'Appreciated your presentation');
    extra = ' (+1 bonus trust — clean presentation)';
  } else if (kind === 'slumlord' && sim.state.dirty >= 1000) {
    sim.feel(p, 1, 'Liked seeing cash in hand');
    extra = ' (+1 bonus trust — cash in hand)';
  }
  return ok(`${line}${extra}`);
}

/** Personality-tailored gift / respect gesture for a Property Owner (once per day). */
export function ownerGift(sim: Sim, o: PropertyOwner): Result {
  const gate = ownerGate(sim, o);
  if (gate) return no(gate);
  const p = sim.state.people[o.who], kind = personaOf(o), spec = OWNER_PERSONAS[kind];
  if (o.giftDay === sim.state.day) return no(`You already did that for ${p.first} today.`);
  if (kind === 'old_money' && (sim.state.x.needs?.clean ?? 1) < 0.75) {
    return no('"Wash up first. I don’t take gifts from someone covered in street dust."');
  }
  if (sim.state.dirty < spec.giftCost) return no(`You need ${money(spec.giftCost)} in cash.`);
  sim.state.dirty -= spec.giftCost;
  o.giftDay = sim.state.day;
  sim.feel(p, spec.giftTrust, spec.giftLabel);
  return ok(
    kind === 'slumlord' ? `"Now you’re speaking my language." (+${spec.giftTrust} trust)`
      : kind === 'developer' ? `"Smart investment in the right handshake." (+${spec.giftTrust} trust)`
        : kind === 'neighborhood' ? `"The block appreciates it, kid." (+${spec.giftTrust} trust)`
          : `"Thoughtful. I’ll remember the courtesy." (+${spec.giftTrust} trust)`,
  );
}

export const ownerByPerson = (sim: Sim, personId: number): PropertyOwner | undefined =>
  ownersOf(sim).list.find(o => o.who === personId);

export const ownersByPersona = (sim: Sim, kind: OwnerPersona): PropertyOwner[] =>
  ownersOf(sim).list.filter(o => personaOf(o) === kind);

/** Which building lot a Property Owner is visiting today (rotates daily). */
export function ownerTodayLot(sim: Sim, o: PropertyOwner): number {
  if (!o.lots.length) return sim.city.home;
  return o.lots[(sim.state.day + o.district) % o.lots.length];
}

/** Daytime hours when Property Owners make their rounds (9 AM – 6 PM). */
export const ownerVisitingNow = (sim: Sim) => sim.state.hour >= 9 && sim.state.hour < 18;

// ---------- Completing & dispatching repair jobs ----------

/** Completes a 'fix' ped job by hand (after winning Handy) or by crew. */
export function completeFixJob(sim: Sim, j: Job, score: number, byCrew?: Person): Result {
  if (j.kind !== 'fix' || j.done) return no('That repair job is already finished.');
  const g = sim.state.people[j.giver];
  const owner = ownerByPerson(sim, j.giver);
  const persona = owner ? personaOf(owner) : null;
  const sev = j.sev ?? 1;
  const qualityPay = byCrew ? Math.max(25, j.pay - 15) : Math.round(j.pay * (0.85 + 0.25 * clamp(score, 0, 1)));
  const craftBonus = !byCrew && persona === 'old_money' && score >= 0.85 ? 3 : 0;
  // Shark Developers love seeing you operate at scale with a crew instead of swinging a hammer yourself.
  const scaleBonus = byCrew && persona === 'developer' ? 3 : 0;
  const trustGain = (byCrew ? 4 : (sev === 3 ? 12 : sev === 2 ? 10 : 8)) + craftBonus + scaleBonus;

  j.done = true;
  sim.state.dirty += qualityPay;
  sim.bump('earned', qualityPay);
  sim.bump('jobs');
  sim.feel(g, trustGain, byCrew ? (scaleBonus ? 'Impressed you dispatched a crew' : 'Your crew handled a repair for them') : 'You fixed up their property');

  if (owner) {
    const b = sim.bizAt(j.target);
    if (b && b.owner >= 0 && b.owner !== g.id) {
      sim.feel(sim.state.people[b.owner], 2, 'You repaired their building');
    }
  }
  sim.state.jobs = sim.state.jobs.filter(x => x !== j);
  const label = REPAIR_NAMES[j.fault ?? 'fuses'].toLowerCase();
  return ok(
    byCrew
      ? `${byCrew.first} finished fixing the ${label} at ${sim.lotName(j.target)} (+${money(qualityPay)}, +${trustGain} trust with ${g.first}${scaleBonus ? ' — loved the crew dispatch' : ''}).`
      : `Fixed the ${label}. ${g.first} pays ${money(qualityPay)} (+${trustGain} trust).`,
  );
}

/** Dispatches an on-clock/idle crew operator or runner to handle a 'fix' ped job (pseudo repair business path). */
export function sendRepairCrew(sim: Sim, p: Person, jobId: number): Result {
  const O = ownersOf(sim);
  const j = sim.state.jobs.find(q => q.id === jobId && q.kind === 'fix' && !q.done);
  if (!j) return no('No open repair job with that ID.');
  if (!p.crew) return no(`${p.first} does not work for you.`);
  if (p.crew !== 'operator' && p.crew !== 'runner' && p.crew !== 'idle') {
    return no('Assign them as Operator, Runner, or Off duty to send them on repair calls.');
  }
  if (away(sim, p)) return no(`${p.first} is unavailable right now.`);
  if (O.errands[p.id]) return no(`${p.first} is already out on a repair call.`);
  if (Object.values(O.errands).some(e => e.jobId === jobId)) return no('Somebody is already assigned to that repair.');

  const sev = j.sev ?? 1;
  const baseHours = sev === 3 ? 4 : sev === 2 ? 3 : 2;
  const speedCut = (p.crew === 'operator' ? 1 : 0) + (hasTool(sim, 'driver') ? 1 : 0);
  const hours = Math.max(1, baseHours - Math.min(1, speedCut));
  O.errands[p.id] = { jobId, left: hours };
  return ok(`${p.first} heads out to fix the ${REPAIR_NAMES[j.fault ?? 'fuses'].toLowerCase()} at ${sim.lotName(j.target)} (${hours}h).`);
}

export const repairCrewBusy = (sim: Sim, jobId: number) =>
  Object.entries(ownersOf(sim).errands).find(([, e]) => e.jobId === jobId)?.[0];

/** Generates a fixer-upper or pest job from a Property Owner. */
export function workFromOwner(sim: Sim, o: PropertyOwner): Job | string {
  const gate = ownerGate(sim, o);
  if (gate) return gate;
  const p = sim.state.people[o.who];
  if (p.rel < -8) return `${p.first} has no work for you.`;
  if (sim.jobFrom(p)) return 'You already have a job from them.';
  if (sim.state.jobs.length >= 5) return 'Finish what you started first.';
  const rng = new Rng(hashSeed(`ownerjob:${sim.state.seed}:${o.who}:${sim.state.day}:${sim.state.nextJob}`));
  const infested = o.lots.filter(lot => !!pestsAt(sim, lot));
  if (infested.length && rng.chance(0.32)) {
    const lot = rng.pick(infested);
    return {
      id: sim.state.nextJob, giver: p.id, kind: 'pest', target: lot, item: 'bugspray', n: 1,
      pay: Math.round(65 * sim.bend('job', p, lot)), due: sim.now() + 26, done: false,
    };
  }
  const target = ownerTodayLot(sim, o);
  const fault = rng.pick(OWNER_FAULTS);
  const sev = rng.weighted<1 | 2 | 3>([[1, 4], [2, 4], [3, p.rel >= 8 ? 3 : 1]]);
  return {
    id: sim.state.nextJob, giver: p.id, kind: 'fix', target, item: 'parcel', n: 0,
    fault, sev, pay: Math.round(repairPay(sev, true) * sim.bend('job', p, target)),
    due: sim.now() + 26, done: false,
  };
}

export function takeOwnerWork(sim: Sim, o: PropertyOwner): Result {
  const j = workFromOwner(sim, o);
  if (typeof j === 'string') return no(j);
  sim.state.nextJob++;
  sim.state.jobs.push(j);
  return ok(sim.jobText(j));
}

// ---------- Cross-Networked Outbound Bridges ----------

export const BRIDGE_TRUST: Record<BridgeKind, number> = {
  property: 12,
  counterfeit: 12,
  docks: 12,
  jeweler: 12,
  hotel: 14,
  hustle: 14,
  politics: 16,
  county: 16,
  broker: 18,
  old_money_intro: 18,
  backchannel: 20,
};

export interface BridgeResult extends Result {
  markLot?: number;
  markLabel?: string;
}

const GRASSROOTS_STYLES = new Set(['folksy', 'green', 'stickler', 'steady']);
const CORRUPT_STYLES = new Set(['crooked', 'hardnosed', 'connected']);

export function useOwnerBridge(sim: Sim, o: PropertyOwner, kind: BridgeKind): BridgeResult {
  const gate = ownerGate(sim, o);
  if (gate) return no(gate);
  const p = sim.state.people[o.who];
  const persona = personaOf(o), spec = OWNER_PERSONAS[persona];
  const refusal = spec.refuses[kind];
  if (refusal) return no(refusal);
  const need = bridgeNeed(o, kind);
  if (p.rel < need) return no(`Needs ${need} trust with ${p.first}.`);
  if (o.bridgeDay === sim.state.day) return no(`${p.first} already pulled a string for you today. Ask tomorrow.`);
  o.used ??= {};
  if ((o.used[kind] ?? -99) > sim.state.day - 4) return no(`${p.first} can't call that favor in again so soon.`);

  const markDone = () => {
    o.bridgeDay = sim.state.day;
    o.used![kind] = sim.state.day;
  };

  if (kind === 'counterfeit') {
    // Cut-rate Slumlord bridge to the counterfeiting chain: Wholesale + local Print Shop (Fine printing / plates).
    const w = sim.state.x.wholesale;
    const notes: string[] = [];
    let markLot: number | undefined;
    let markLabel: string | undefined;
    if (w && w.rooms.length) {
      if (w.voucher < 0 && sim.state.day >= w.barred) {
        w.voucher = p.id;
        w.deal = 'free';
        notes.push('vouched you into Dry Goods & Trade Wholesale (ink, paper, cards, tees, DTG ink by the crate)');
      } else {
        const k1 = wholesaleKeeper(sim, 1);
        sim.feel(k1, 8, `${p.first} vouched for you`);
        notes.push(`put in a word with ${sim.name(k1)} at Dry Goods Wholesale (+8 trust)`);
      }
      const room = w.rooms[1] ?? w.rooms[0];
      if (room >= 0) { markLot = lotOf(room); markLabel = 'Dry goods wholesale'; }
    }
    const printShop = sim.state.biz.find(b => b.lot < 1000 && b.owner >= 0 && sim.kind(b) === 'print' && b.faction <= 0);
    if (printShop) {
      const printer = sim.state.people[printShop.owner];
      printer.met = true;
      sim.feel(printer, 8, `${p.first} sent you for printing work`);
      notes.push(`introduced you to ${sim.name(printer)} at ${sim.lotName(printShop.lot)} (+8 trust toward Fine printing plates)`);
      if (markLot === undefined) { markLot = printShop.lot; markLabel = sim.lotName(printShop.lot); }
    }
    if (!notes.length) return no('No wholesale or print contacts available right now.');
    markDone();
    return { ok: true, text: `${p.first} ${notes.join(' and ')}.`, markLot, markLabel };
  }

  if (kind === 'docks') {
    // Shark Developer bridge to Longshoremen's Hall & Dockmaster/Station Master warehouses.
    const h = sim.state.x.hall;
    const notes: string[] = [];
    let markLot: number | undefined;
    let markLabel: string | undefined;
    if (h && h.who >= 0) {
      const hb = hallBuyer(sim);
      vouchHall(sim, hb);
      hb.met = true;
      sim.feel(hb, 8, `${p.first} vouched for you`);
      notes.push(`vouched you into the Longshoremen’s Hall (${sim.name(hb)}, +8 trust)`);
      const seaRoom = roomFor(sim, 'sea');
      if (seaRoom >= 0) { markLot = lotOf(seaRoom); markLabel = "Longshoremen's hall"; }
    }
    const dock = smuggleContact(sim, 'sea');
    if (dock) {
      dock.met = true;
      sim.feel(dock, 6, `${p.first} mentioned your warehouse business`);
      notes.push(`warmed up the dockmaster ${sim.name(dock)} (+6 trust)`);
    }
    if (!notes.length) return no('No dock or warehouse contacts available.');
    markDone();
    return { ok: true, text: `${p.first} ${notes.join(' and ')}.`, markLot, markLabel };
  }

  if (kind === 'hustle') {
    // Slumlord -> paperjam (Forgers); Shark Developer -> Black-Hat Broker + nullpigeon (Hackers) / dialtone (Hype).
    const crews = hustlers(sim);
    const den = denOf(sim);
    const notes: string[] = [];
    let markLot = den >= 0 ? lotOf(den) : undefined;
    let markLabel = den >= 0 ? 'Gaming den' : undefined;
    if (persona === 'developer') {
      const hb = sim.state.x.brokers?.hacker;
      if (hb && !hb.known) {
        hb.known = true;
        notes.push(`slipped you the Black-Hat Hacker Broker’s handle (${hb.handle}) for your PC`);
      }
      const target = crews.find(c => c.hustle === 'nullpigeon') ?? crews.find(c => c.hustle === 'dialtone') ?? crews[0];
      if (target) {
        seeCrew(sim, target.corner);
        const boss = sim.state.people[target.boss];
        boss.met = true;
        sim.feel(boss, 8, `${p.first} sent you from the office suites`);
        notes.push(`connected you to ${target.hustle} (${sim.name(boss)}, +8 trust) at the Gaming Den`);
      }
    } else {
      const forgers = crews.find(c => c.hustle === 'paperjam') ?? crews[0];
      if (forgers) {
        seeCrew(sim, forgers.corner);
        const boss = sim.state.people[forgers.boss];
        boss.met = true;
        sim.feel(boss, 8, `${p.first} vouched for you`);
        notes.push(`connected you to ${forgers.hustle} Forgers (${sim.name(boss)}, +8 trust) at the Gaming Den`);
      }
    }
    if (!notes.length) return no('No hustle crews or hacker contacts available right now.');
    markDone();
    return { ok: true, text: `${p.first} ${notes.join(' and ')}.`, markLot, markLabel };
  }

  if (kind === 'jeweler') {
    // Old Money -> Downtown Jewelry Store (+12 trust) AND unlocks the flying-in Stone Contact at County Airfield Arrivals!
    const jShop = sim.state.biz.find(b => b.lot < 1000 && b.owner >= 0 && sim.kind(b) === 'jewelry' && b.faction <= 0);
    const notes: string[] = [];
    let markLot: number | undefined;
    let markLabel: string | undefined;
    if (jShop) {
      const jeweler = sim.state.people[jShop.owner];
      jeweler.met = true;
      sim.feel(jeweler, 12, `${p.first} vouched for you`);
      markLot = jShop.lot;
      markLabel = sim.lotName(jShop.lot);
      notes.push(`vouched for you with ${sim.name(jeweler)} at ${sim.lotName(jShop.lot)} (+12 trust)`);
    }
    const stoneRes = unlockArrival(sim, 'stone', 6, p.first);
    if (stoneRes.ok) notes.push(`introduced you to the Stone Contact at County Airfield Arrivals`);
    if (!notes.length) return no('No jewelry or stone contacts available right now.');
    markDone();
    return { ok: true, text: `${p.first} ${notes.join(' and ')}.`, markLot, markLabel };
  }

  if (kind === 'county') {
    // Slumlord -> County Bikers (clears grudge / extends dues); Old Money -> County Sheriff (+8 trust) + Bootlegging Family.
    const c = sim.state.x.county;
    markDone();
    if (persona === 'old_money') {
      const sheriff = officers(sim).find(q => q.sheriff);
      if (sheriff) { sheriff.met = true; sheriff.rel += 8; }
      if (c?.deals?.family) {
        c.deals.family.grudge = 0;
        c.deals.family.paid = Math.max(c.deals.family.paid, sim.state.day + 5);
      }
      return ok(`${p.first} called out to the county estates: County Sheriff trust +8 (toward local status) and 5 days of goodwill with the Bootlegging Family.`);
    }
    if (c?.deals?.bikers) {
      c.deals.bikers.grudge = 0;
      c.deals.bikers.paid = Math.max(c.deals.bikers.paid, sim.state.day + 5);
    }
    return ok(`${p.first} squared you away with the County Bikers (grudge cleared & 5 days of dues covered).`);
  }

  if (kind === 'old_money_intro') {
    // Shark Developer or Block Steward introduces the player to an Old Money billionaire.
    if (persona === 'developer' && sim.state.bank < 5000) {
      return no('"Get at least $5,000 in a clean bank account first so I don’t look foolish introducing you."');
    }
    const target = ownersByPersona(sim, 'old_money').find(q => !q.vouched) ?? ownersByPersona(sim, 'old_money')[0];
    if (!target) return no('No Old Money estate owners in this city.');
    const boss = sim.state.people[target.who];
    target.vouched = true;
    boss.met = true;
    sim.feel(boss, 6, `${p.first} wrote a formal introduction`);
    markDone();
    const lot = ownerTodayLot(sim, target);
    return {
      ok: true,
      text: `${p.first} wrote a formal introduction to ${sim.name(boss)} (Old-money billionaire, velvet rope unlocked, +6 trust) — visiting ${sim.lotName(lot)}.`,
      markLot: lot,
      markLabel: sim.name(boss),
    };
  }

  if (kind === 'property') {
    if (persona === 'old_money') {
      // Prime 30% off-market foreclosure on a high-value property.
      const prime = sim.state.biz
        .filter(b => b.lot < 1000 && b.faction === -1 && b.status === 'free' && sim.kind(b) !== 'bank')
        .sort((a, b) => sim.buyValue(b) - sim.buyValue(a))[0];
      if (prime) {
        sim.state.x.brokers.deals[prime.lot] = { until: sim.state.day + 4, off: 0.3 };
        markDone();
        return {
          ok: true,
          text: `${p.first} tipped you to a private estate sale on ${sim.lotName(prime.lot)} (30% buyout discount for 4 days).`,
          markLot: prime.lot,
          markLabel: sim.lotName(prime.lot),
        };
      }
    }
    if (persona === 'neighborhood') {
      // Block Steward rallies their entire block of tenant shopkeepers (+5 trust to each).
      let n = 0;
      for (const lot of o.lots) {
        const b = sim.bizAt(lot);
        if (b && b.owner >= 0 && b.owner !== p.id) {
          const tenant = sim.state.people[b.owner];
          tenant.met = true;
          sim.feel(tenant, 5, `${p.first} vouched for you on the block`);
          n++;
        }
      }
      if (n > 0) {
        markDone();
        return ok(`${p.first} walked the block and vouched for you with ${n} local shopkeepers (+5 trust each).`);
      }
    }
    const tenantLots = o.lots.filter(lot => {
      const b = sim.bizAt(lot);
      return b && b.faction === -1 && b.owner >= 0 && b.status === 'free';
    });
    const units = unitsNear(sim, ownerTodayLot(sim, o), 280, k =>
      persona === 'developer' ? (k === 'office' || k === 'warehouse' || k === 'loft') : (k === 'studio' || k === 'flat' || k === 'loft' || k === 'warehouse' || k === 'lockup'),
    );
    const unit = units[0];
    if (unit) {
      sim.state.x.missions.tips[unit.place] = sim.now() + BIG.tipHours;
      markDone();
      return {
        ok: true,
        text: `${p.first} tipped you off to an off-market unit at ${sim.lotName(unit.place)} (18% off for 4 days).`,
        markLot: lotOf(unit.place),
        markLabel: sim.lotName(unit.place),
      };
    }
    if (tenantLots.length) {
      const lot = tenantLots[0];
      const b = sim.bizAt(lot)!;
      const tenant = sim.state.people[b.owner];
      sim.feel(tenant, 10, `${p.first} vouched for you`);
      sim.state.x.missions.tips[lot] = sim.now() + BIG.tipHours;
      markDone();
      return {
        ok: true,
        text: `${p.first} vouched for you with ${sim.name(tenant)} at ${sim.lotName(lot)} (+10 trust & 18% buyout discount).`,
        markLot: lot,
        markLabel: sim.lotName(lot),
      };
    }
    return no('No off-market units or independent tenants available right now.');
  }

  if (kind === 'hotel') {
    const hotels = sim.state.x.missions.hotels;
    const h = hotels.find(q => sim.state.people[q.who].rel < 25) ?? hotels[0];
    if (!h) return no('No hotel contacts in this city.');
    const mgr = sim.state.people[h.who];
    mgr.met = true;
    const gain = persona === 'old_money' ? 12 : 10;
    sim.feel(mgr, gain, `${p.first} introduced you`);
    markDone();
    return {
      ok: true,
      text: `${p.first} put in a good word with ${sim.name(mgr)} at ${sim.lotName(h.lot)} (+${gain} trust).`,
      markLot: h.lot,
      markLabel: sim.lotName(h.lot),
    };
  }

  if (kind === 'politics') {
    const d = o.district;
    const pol = sim.state.x.politics;
    const ward = pol.wards[d];
    const backedIdx = ward && ward.back >= 0 ? ward.back : -1;
    const backedCand = backedIdx >= 0 ? ward.field[backedIdx] : null;

    if (persona === 'neighborhood' && backedCand && CORRUPT_STYLES.has(backedCand.style)) {
      return no(`"I won’t campaign for a ${backedCand.style} politician like ${backedCand.first} ${backedCand.last}. Back someone who’s for the people."`);
    }

    sim.state.x.brokers.pollTip = Math.max(sim.state.x.brokers.pollTip ?? 0, sim.state.day + 5);
    const boost = persona === 'old_money' ? 9 : persona === 'developer' ? 8 : (backedCand && GRASSROOTS_STYLES.has(backedCand.style) ? 8 : 6);
    if (backedIdx >= 0 && ward.polls[backedIdx] !== undefined) {
      ward.polls[backedIdx] = clamp(ward.polls[backedIdx] + boost, 0, 100);
    }
    if (persona === 'old_money') {
      pol.influence += 4;
    }
    markDone();
    const dName = sim.city.districts[d].name;
    if (persona === 'old_money') {
      return ok(
        backedIdx >= 0
          ? `${p.first} made three calls at City Hall: +4 Council Influence, ward polls unlocked, and your candidate in ${dName} gained +${boost}%.`
          : `${p.first} pulled strings on the council: +4 Council Influence and citywide ward polls unlocked for 5 days.`,
      );
    }
    return ok(
      backedIdx >= 0
        ? `${p.first} worked the ${persona === 'neighborhood' ? 'neighborhood' : 'phones'} in ${dName}: ward polls unlocked and your candidate gained +${boost}% support.`
        : `${p.first} shared private ${dName} ward polling with you (visible on City Hall for 5 days).`,
    );
  }

  if (kind === 'broker') {
    const wantTier = persona === 'old_money' ? 3 : persona === 'slumlord' ? (p.rel >= 24 ? 2 : 1) : 2;
    const b = brokerOf(sim, wantTier) ?? brokerOf(sim, 2) ?? brokerOf(sim, 1);
    if (!b || (b.deadUntil !== undefined && sim.state.day < b.deadUntil)) return no('That broker is out of reach right now.');
    b.known = true;
    const place = brokerPlace(sim, b);
    markDone();
    return {
      ok: true,
      text: `${p.first} gave you a discreet intro to ${brokerName(b)} (Tier ${b.tier} broker) — marked on your map.`,
      markLot: lotOf(place),
      markLabel: brokerName(b),
    };
  }

  // 'backchannel'
  const d = o.district, dName = sim.city.districts[d].name;
  markDone();
  if (persona === 'slumlord') {
    const off = officers(sim)[d];
    seeCop(sim, d, false);
    if (off) {
      off.met = true;
      off.rel += 10;
      const post = sergeantPost(sim, d);
      return {
        ok: true,
        text: `${p.first} introduced you quietly to ${dName}'s precinct sergeant (${off.first} ${off.last}, +10 trust).`,
        markLot: post.lot.id,
        markLabel: `${dName} precinct`,
      };
    }
  }
  if (persona === 'neighborhood') {
    sim.state.heat[d] = Math.max(0, sim.state.heat[d] - 14);
    for (const det of sleuths(sim)) {
      if (det.lean > 0) det.lean = Math.max(0, det.lean - 12);
    }
    const sheriff = officers(sim).find(q => q.sheriff);
    if (sheriff) { sheriff.met = true; sheriff.rel += 6; }
    return ok(`${p.first} vouched for your clean reputation (${dName} heat -14, detective interest -12, County Sheriff +6 trust).`);
  }
  const cool = persona === 'old_money' ? 15 : 12;
  sim.state.heat[d] = Math.max(0, sim.state.heat[d] - cool);
  return ok(`${p.first} vouched for your standing with the ${dName} business association (district heat -${cool}).`);
}

// ---------- Inbound Cross-Network Referrals (Other Specialists -> Property Owners) ----------

export interface OwnerReferralSpec {
  target: PropertyOwner;
  needTrust: number;
  label: string;
  note: string;
  vouchesOldMoney?: boolean;
}

/**
 * Checks whether talking to `p` (a shopkeeper, hotel manager, storage keeper, dockmaster,
 * station master, or cartel contact) can yield an inbound referral to a Property Owner.
 */
export function ownerReferralFor(sim: Sim, p: Person): OwnerReferralSpec | null {
  const O = ownersOf(sim);
  if (O.referredBy?.includes(p.id)) return null;
  if (ownerByPerson(sim, p.id)) return null;

  const pickTarget = (persona: OwnerPersona) =>
    ownersByPersona(sim, persona).find(o => !o.vouched && !sim.state.people[o.who]?.met)
    ?? ownersByPersona(sim, persona)[0];

  // 1. Hotel Manager -> Old Money velvet-rope intro
  if (deskOf(sim, p)) {
    const target = pickTarget('old_money');
    if (target) {
      return {
        target,
        needTrust: 18,
        label: 'Ask for an Old Money introduction',
        note: 'Unlocks Old-money billionaire velvet rope (+6 trust)',
        vouchesOldMoney: true,
      };
    }
  }

  // 2. Cartel Contacts: Brick -> Cut-Rate Slumlord; Glint Salt -> Old Money velvet-rope intro
  if (accountOf(sim, 'brick').who === p.id) {
    const target = pickTarget('slumlord');
    if (target) {
      return {
        target,
        needTrust: 10,
        label: 'Ask about a no-questions landlord',
        note: 'Introduces you to a Cut-rate slumlord (+6 trust)',
      };
    }
  }
  if (accountOf(sim, 'sparkle').who === p.id) {
    const target = pickTarget('old_money');
    if (target) {
      return {
        target,
        needTrust: 16,
        label: 'Ask for a supper-club estate intro',
        note: 'Velvet-glove intro to an Old-money billionaire (+6 trust)',
        vouchesOldMoney: true,
      };
    }
  }

  // 3. Storage Facility Keeper -> Cut-Rate Slumlord
  if (sim.state.x.storage?.keeper === p.id) {
    const target = pickTarget('slumlord');
    if (target) {
      return {
        target,
        needTrust: 8,
        label: 'Ask who buys delinquent units',
        note: 'Points you to a Cut-rate slumlord (+6 trust)',
      };
    }
  }

  // 4. Dockmaster / Station Master -> Shark Developer
  if (smuggleRuns(sim, p)) {
    const target = pickTarget('developer');
    if (target) {
      return {
        target,
        needTrust: 10,
        label: 'Ask who flips the dockside warehouses',
        note: 'Introduces you to a Shark developer (+6 trust)',
      };
    }
  }

  // 5. Specialist Shopkeepers: Jeweler -> Old Money; Print/Chop -> Slumlord; Tenant -> Their Landlord
  const shop = sim.state.biz.find(b => b.owner === p.id && b.lot < 1000 && b.faction <= 0);
  if (shop) {
    const k = sim.kind(shop);
    if (k === 'jewelry') {
      const target = pickTarget('old_money');
      if (target) {
        return {
          target,
          needTrust: 18,
          label: 'Ask who buys the estate pieces',
          note: 'Discreet intro to an Old-money billionaire (+6 trust)',
          vouchesOldMoney: true,
        };
      }
    }
    if (k === 'print' || k === 'chop') {
      const target = pickTarget('slumlord');
      if (target) {
        return {
          target,
          needTrust: 10,
          label: k === 'print' ? 'Ask about a quiet basement landlord' : 'Ask about cheap lockup landlords',
          note: 'Introduces you to a Cut-rate slumlord (+6 trust)',
        };
      }
    }
    const landlord = O.list.find(o => o.lots.includes(shop.lot));
    if (landlord && personaOf(landlord) !== 'old_money') {
      return {
        target: landlord,
        needTrust: 8,
        label: `Ask about their landlord (${OWNER_PERSONAS[personaOf(landlord)].label})`,
        note: `Introduces you to ${sim.name(sim.state.people[landlord.who])} (+6 trust)`,
      };
    }
  }

  return null;
}

/** Executes an inbound referral from specialist `p` to the matching Property Owner. */
export function referToOwner(sim: Sim, p: Person): BridgeResult {
  const spec = ownerReferralFor(sim, p);
  if (!spec) return no(`${p.first} doesn’t have a landlord introduction for you.`);
  if (p.rel < spec.needTrust) return no(`Needs ${spec.needTrust} trust with ${p.first}.`);
  const O = ownersOf(sim);
  O.referredBy ??= [];
  O.referredBy.push(p.id);
  const boss = sim.state.people[spec.target.who];
  boss.met = true;
  if (spec.vouchesOldMoney) spec.target.vouched = true;
  sim.feel(boss, 6, `${p.first} introduced you`);
  const lot = ownerTodayLot(sim, spec.target);
  return {
    ok: true,
    text: `${p.first} put in a word with ${sim.name(boss)} (${OWNER_PERSONAS[personaOf(spec.target)].label}, +6 trust${spec.vouchesOldMoney ? ', velvet rope unlocked' : ''}) — visiting ${sim.lotName(lot)} (9 AM–6 PM).`,
    markLot: lot,
    markLabel: sim.name(boss),
  };
}

// ---------- Feature hooks ----------

export const owners = {
  fresh: (): OwnersState => ({ list: [], tools: [], errands: {}, referredBy: [] }),
  ready(sim) {
    ensureOwners(sim);
  },
  day(sim) {
    ensureOwners(sim);
    for (const o of ownersOf(sim).list) {
      const p = sim.state.people[o.who];
      if (p) p.lot = ownerTodayLot(sim, o);
    }
  },
  shift(sim, p) {
    const O = ownersOf(sim), e = O.errands[p.id];
    if (!e) return false;
    const j = sim.state.jobs.find(q => q.id === e.jobId && q.kind === 'fix' && !q.done);
    if (!j) { delete O.errands[p.id]; return false; }
    if (--e.left > 0) return true;
    delete O.errands[p.id];
    const r = completeFixJob(sim, j, 0.72, p);
    if (r.ok) sim.say(r.text, 'good');
    return true;
  },
} satisfies Feature<OwnersState>;

export const ownerDoor = (sim: Sim, o: PropertyOwner) => lotPoint(sim.city.lots[lotOf(ownerTodayLot(sim, o))], 0);
