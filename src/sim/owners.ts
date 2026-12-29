import { money } from '../core/money';
import { Rng, clamp, hashSeed } from '../core/rng';
import type { RepairKind, RepairMods } from '../game/handyRules';
import { REPAIR_NAMES } from '../game/handyRules';
import { lotOf, lotPoint, type BizKind } from '../world/city';
import { away } from './crew';
import type { Feature } from './features';
import { brokerName, brokerOf, brokerPlace } from './brokers';
import { BIG, newcomer, unitsNear } from './missions';
import { pestsAt } from './pests';
import { officers, sergeantPost } from './precinct';
import type { Job, Person, Result, Sim } from './sim';
import { seeCop } from './unlocks';

/**
 * Property owners, handyman tool gear, and crew repair dispatch.
 *
 * - Each district has a named Property Owner who owns several storefront/apartment buildings,
 *   is directly linked (`p.links`) to their tenant shopkeepers, and visits one of their
 *   properties each day (9 AM – 6 PM).
 * - They offer modest-pay, zero-heat, high-trust honest fixer-upper jobs (reusing and expanding
 *   the Handy repair mini-games, scaled by damage severity 1–3) and pest clearing jobs.
 * - Players can buy Handyman buff gear (Utility tool belt, Insulated multimeter, Impact driver)
 *   to offset severe repairs, and can dispatch crew operators/runners to run a pseudo repair business.
 * - High trust with Property Owners unlocks 5 discreet bridges to higher-tier contacts:
 *   Information Brokers, Hotels/Parties, Ward Politics, Off-Market Property/Tenant Vouches,
 *   and Back-Channel Precinct/Clean-Front pull.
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

export type BridgeKind = 'broker' | 'hotel' | 'politics' | 'property' | 'backchannel';

export type OwnerPersona = 'old_money' | 'slumlord' | 'neighborhood' | 'developer';

export interface PersonaSpec {
  id: OwnerPersona;
  label: string;
  tagline: string;
  giftLabel: string;
  giftCost: number;
  giftTrust: number;
  chatLines: string[];
  /** Bridges this owner refuses on principle (or lacks access to), with an in-character reason. */
  refuses: Partial<Record<BridgeKind, string>>;
  /** Custom trust thresholds for bridges this owner excels at. */
  trustMod: Partial<Record<BridgeKind, number>>;
}

export const OWNER_PERSONAS: Record<OwnerPersona, PersonaSpec> = {
  old_money: {
    id: 'old_money',
    label: 'Old-money landlord',
    tagline: 'Measured, image-conscious, respects clean style & spotless work',
    giftLabel: 'Bring a bottle of vintage wine',
    giftCost: 150,
    giftTrust: 6,
    chatLines: [
      '"Presentation is half the lease. Keep your coat pressed and your work quiet."',
      '"My family has held these deeds since the sixties. Good help is rare."',
      '"Clean craftsmanship opens doors money alone never will."',
    ],
    refuses: {},
    trustMod: { hotel: 12, politics: 14, broker: 16 },
  },
  slumlord: {
    id: 'slumlord',
    label: 'Cut-rate slumlord',
    tagline: 'Cynical, tight-fisted, wired into crooked cops & distressed leases',
    giftLabel: 'Slide cash under the table',
    giftCost: 100,
    giftTrust: 6,
    chatLines: [
      '"Paint over it, tighten the pipe, and don’t ask me for receipts."',
      '"City inspectors? I’ve got three sergeants on speed dial."',
      '"Tenants complain, roofs leak, rent’s still due on the first."',
    ],
    refuses: { hotel: '"Do I look like I drink at uptown hotels? Ask somebody in a tuxedo."' },
    trustMod: { backchannel: 15, property: 10, broker: 16 },
  },
  neighborhood: {
    id: 'neighborhood',
    label: 'Block steward',
    tagline: 'Old-school local owner, loyal to tenants & protective of the block',
    giftLabel: 'Chip in for the block',
    giftCost: 80,
    giftTrust: 5,
    chatLines: [
      '"My father laid the brick on this corner. Look after the shops here and I’ll look after you."',
      '"Good tenants keep a street alive. I remember who treats them right."',
      '"Honest hands are worth more than flash around here."',
    ],
    refuses: { broker: '"I don’t mix with information brokers. Keep it between neighbors."' },
    trustMod: { property: 10, politics: 14 },
  },
  developer: {
    id: 'developer',
    label: 'Shark developer',
    tagline: 'Fast-talking 90s speculator, respects bankroll, speed & City Hall pull',
    giftLabel: 'Pick up the power-lunch tab',
    giftCost: 200,
    giftTrust: 7,
    chatLines: [
      '"Time is equity, kid. Turn the unit around before the inspector blinks."',
      '"You want real scale? Stop thinking in storefronts and start thinking in blocks."',
      '"Everything in this city is for sale if you know which room to walk into."',
    ],
    refuses: {},
    trustMod: { broker: 15, politics: 14, property: 10 },
  },
};

export interface PropertyOwner {
  who: number;
  district: number;
  /** Building lots owned by this landlord. */
  lots: number[];
  /** High-society uptown owner vs rough/slumlord district owner. */
  uptown: boolean;
  /** Personality & principle archetype governing dialogue, gifts, and bridges. */
  persona?: OwnerPersona;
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

// ---------- Property Owner spawning & daily rotation ----------

export const personaOf = (o: PropertyOwner): OwnerPersona =>
  o.persona ?? (o.uptown ? (o.district % 2 === 0 ? 'old_money' : 'developer') : (o.district % 2 === 0 ? 'slumlord' : 'neighborhood'));

export const bridgeNeed = (o: PropertyOwner, kind: BridgeKind): number =>
  OWNER_PERSONAS[personaOf(o)].trustMod[kind] ?? BRIDGE_TRUST[kind];

function ensureOwners(sim: Sim) {
  const O = ownersOf(sim);
  if (O.list.length > 0) {
    // Backfill persona for saves created before 0.90.12.
    for (const o of O.list) o.persona ??= personaOf(o);
    return;
  }
  const rng = new Rng(hashSeed(`owners:${sim.state.seed}`));
  const uptownPool: OwnerPersona[] = ['old_money', 'developer'];
  const localPool: OwnerPersona[] = ['slumlord', 'neighborhood', 'developer'];
  for (const d of sim.city.districts) {
    const lots = sim.city.lots
      .filter(l => l.id !== sim.city.home && l.biz && l.biz !== 'bank' && l.biz !== 'home' && sim.district(l.id) === d.id)
      .map(l => l.id);
    if (lots.length < 2) continue;
    const owned = rng.shuffle(lots).slice(0, Math.min(5, Math.max(2, Math.floor(lots.length / 3))));
    const p = newcomer(sim, rng, owned[0]);
    p.job = 'street';
    // Direct social links to the tenant shopkeepers in their buildings.
    for (const lot of owned) {
      const b = sim.bizAt(lot);
      if (b && b.owner >= 0 && b.owner !== p.id) {
        const tenant = sim.state.people[b.owner];
        if (!p.links.some(l => l.id === tenant.id)) p.links.push({ id: tenant.id, good: true });
        if (!tenant.links.some(l => l.id === p.id)) tenant.links.push({ id: p.id, good: true });
      }
    }
    const uptown = (sim.state.wealth[d.id] ?? 1) >= 1.02;
    const persona = rng.pick(uptown ? uptownPool : localPool);
    O.list.push({ who: p.id, district: d.id, lots: owned, uptown, persona });
  }
}

/** Personality-driven daily catch-up with a Property Owner. */
export function ownerChat(sim: Sim, o: PropertyOwner): Result {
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
  }
  return ok(`${line}${extra}`);
}

/** Personality-tailored gift / respect gesture for a Property Owner (once per day). */
export function ownerGift(sim: Sim, o: PropertyOwner): Result {
  const p = sim.state.people[o.who], kind = personaOf(o), spec = OWNER_PERSONAS[kind];
  if (o.giftDay === sim.state.day) return no(`You already did that for ${p.first} today.`);
  if (kind === 'old_money' && (sim.state.x.needs?.clean ?? 1) < 0.7) {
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
  const sev = j.sev ?? 1;
  const qualityPay = byCrew ? Math.max(25, j.pay - 15) : Math.round(j.pay * (0.85 + 0.25 * clamp(score, 0, 1)));
  const craftBonus = !byCrew && owner && personaOf(owner) === 'old_money' && score >= 0.85 ? 3 : 0;
  const trustGain = (byCrew ? 4 : (sev === 3 ? 12 : sev === 2 ? 10 : 8)) + craftBonus;

  j.done = true;
  sim.state.dirty += qualityPay;
  sim.bump('earned', qualityPay);
  sim.bump('jobs');
  sim.feel(g, trustGain, byCrew ? 'Your crew handled a repair for them' : 'You fixed up their property');

  // If this was a Property Owner's building, the tenant shopkeeper appreciates the honest fix too.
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
      ? `${byCrew.first} finished fixing the ${label} at ${sim.lotName(j.target)} (+${money(qualityPay)}, +${trustGain} trust with ${g.first}).`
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

// ---------- The 5 High-Tier & Discreet Property Owner Bridges ----------

export const BRIDGE_TRUST: Record<BridgeKind, number> = {
  property: 12,
  hotel: 14,
  politics: 16,
  broker: 18,
  backchannel: 20,
};

export interface BridgeResult extends Result {
  markLot?: number;
  markLabel?: string;
}

export function useOwnerBridge(sim: Sim, o: PropertyOwner, kind: BridgeKind): BridgeResult {
  const p = sim.state.people[o.who];
  const persona = personaOf(o), spec = OWNER_PERSONAS[persona];
  const refusal = spec.refuses[kind];
  if (refusal) return no(refusal);
  const need = bridgeNeed(o, kind);
  if (p.rel < need) return no(`Needs ${need} trust with ${p.first}.`);
  if (o.bridgeDay === sim.state.day) return no(`${p.first} already pulled a string for you today. Ask tomorrow.`);
  o.used ??= {};
  if ((o.used[kind] ?? -99) > sim.state.day - 4) return no(`${p.first} can't call that favor in again so soon.`);

  if (kind === 'property') {
    // Tip off an empty unit for 18% off + vouch to one of their tenant shopkeepers (+10 trust).
    const tenantLots = o.lots.filter(lot => {
      const b = sim.bizAt(lot);
      return b && b.faction === -1 && b.owner >= 0 && b.status === 'free';
    });
    const units = unitsNear(sim, ownerTodayLot(sim, o), 280, k => k === 'studio' || k === 'flat' || k === 'loft' || k === 'warehouse' || k === 'lockup');
    const unit = units[0];
    if (unit) {
      sim.state.x.missions.tips[unit.place] = sim.now() + BIG.tipHours;
      o.bridgeDay = sim.state.day;
      o.used[kind] = sim.state.day;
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
      o.bridgeDay = sim.state.day;
      o.used[kind] = sim.state.day;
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
    sim.feel(mgr, 10, `${p.first} introduced you`);
    o.bridgeDay = sim.state.day;
    o.used[kind] = sim.state.day;
    return {
      ok: true,
      text: `${p.first} put in a good word with ${sim.name(mgr)} at ${sim.lotName(h.lot)} (+10 trust).`,
      markLot: h.lot,
      markLabel: sim.lotName(h.lot),
    };
  }

  if (kind === 'politics') {
    const d = o.district;
    const pol = sim.state.x.politics;
    const ward = pol.wards[d];
    sim.state.x.brokers.pollTip = Math.max(sim.state.x.brokers.pollTip ?? 0, sim.state.day + 5);
    const boost = persona === 'developer' ? 8 : 6;
    const backed = ward && ward.back >= 0 && ward.polls[ward.back] !== undefined;
    if (backed) ward.polls[ward.back] = clamp(ward.polls[ward.back] + boost, 0, 100);
    o.bridgeDay = sim.state.day;
    o.used[kind] = sim.state.day;
    const dName = sim.city.districts[d].name;
    return ok(
      backed
        ? `${p.first} worked the phones in ${dName}: ward polls unlocked and your candidate gained +${boost}% support.`
        : `${p.first} shared private ${dName} ward polling with you (visible on City Hall for 5 days).`,
    );
  }

  if (kind === 'broker') {
    const wantTier = (o.uptown || persona === 'developer') && p.rel >= 26 ? 3 : 2;
    const b = brokerOf(sim, wantTier) ?? brokerOf(sim, 2) ?? brokerOf(sim, 1);
    if (!b || (b.deadUntil !== undefined && sim.state.day < b.deadUntil)) return no('That broker is out of reach right now.');
    b.known = true;
    const place = brokerPlace(sim, b);
    o.bridgeDay = sim.state.day;
    o.used[kind] = sim.state.day;
    return {
      ok: true,
      text: `${p.first} gave you a discreet intro to ${brokerName(b)} (Tier ${b.tier} broker) — marked on your map.`,
      markLot: lotOf(place),
      markLabel: brokerName(b),
    };
  }

  // 'backchannel'
  const d = o.district, dName = sim.city.districts[d].name;
  o.bridgeDay = sim.state.day;
  o.used[kind] = sim.state.day;
  if (persona === 'slumlord' || (!o.uptown && persona !== 'old_money')) {
    const off = officers(sim)[d];
    seeCop(sim, d, false);
    if (off) {
      off.met = true;
      off.rel += persona === 'slumlord' ? 10 : 8;
      const post = sergeantPost(sim, d);
      return {
        ok: true,
        text: `${p.first} introduced you quietly to ${dName}'s precinct sergeant (${off.first} ${off.last}, +${persona === 'slumlord' ? 10 : 8} trust).`,
        markLot: post.lot.id,
        markLabel: `${dName} precinct`,
      };
    }
  }
  const cool = persona === 'old_money' ? 15 : 12;
  sim.state.heat[d] = Math.max(0, sim.state.heat[d] - cool);
  return ok(`${p.first} vouched for your standing with the ${dName} business association (district heat -${cool}).`);
}

// ---------- Feature hooks ----------

export const owners = {
  fresh: (): OwnersState => ({ list: [], tools: [], errands: {} }),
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
