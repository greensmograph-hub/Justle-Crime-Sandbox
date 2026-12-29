import { money } from '../core/money';
import { Rng, hashSeed } from '../core/rng';
import { lotOf } from '../world/city';
import { hotelsOf } from '../world/hotels';
import { makeNamer } from '../world/names';
import { unlockArrival } from './arrivals';
import { brokerPlace, brokerWhere, vouchTier2 } from './brokers';
import { clubLots } from './clubs';
import { ITEMS, type Item } from './data';
import { fieldOffice } from './feds';
import { financeOf } from './finance';
import { denLots } from './gambling';
import { legalOf } from './legal';
import { BIG, tipped, unitsNear } from './missions';
import { style } from './needs';
import { ownerTodayLot, ownersByPersona, ownersOf } from './owners';
import { within, type Hours } from './schedule';
import type { Feature } from './features';
import type { Person, Result, Sim } from './sim';

/**
 * Concierge & Doorman Social Web (`0.92.0`):
 *
 * Turns hotel concierges (White-Glove) and residential/office tower doormen (Streetwise) into an
 * early-to-mid-game social hub that organically branches into Property Owners, Information Brokers,
 * Airport Arrivals, VIP Nightlife/Gambling, Private Banking/Legal specialists, and tactical favors.
 */

export type ConciergeKind = 'hotel' | 'tower';

export type ConciergeBridgeKind =
  | 'unit_tip'
  | 'landlord_word'
  | 'vip_guests'
  | 'airfield_tip'
  | 'elite_intro'
  | 'broker_word'
  | 'look_away';

export interface ConciergeErrand {
  item: Item;
  n: number;
  pay: number;
  label: string;
}

export interface ConciergeEntry {
  who: number;
  lot: number;
  kind: ConciergeKind;
  district: number;
  chatDay?: number;
  tipDay?: number;
  jobDay?: number;
  job?: ConciergeErrand | null;
  bridgeDay?: number;
  used?: Partial<Record<ConciergeBridgeKind, number>>;
  /** Cash stashed safely in the lobby desk (up to CONCIERGE.maxStash). */
  stashed?: number;
  /** Sim hour until which this tower doorman looks the other way. */
  blindUntil?: number;
}

export interface ConciergeState {
  list: ConciergeEntry[];
  /** Active VIP guest referral from a hotel concierge to a player club/den. */
  vipUntil?: number;
  vipLot?: number;
}

export interface ConciergeResult extends Result {
  markLot?: number;
  markLabel?: string;
}

export const CONCIERGE = {
  hours: [7, 23] as Hours,
  towerCount: 4,
  tipCost: { hotel: 50, tower: 30 } as Record<ConciergeKind, number>,
  tipTrust: 4,
  chatTrust: 2,
  errandTrust: 5,
  stashTrust: 10,
  maxStash: 5000,
  lookoutTrust: 10,
  lookAwayCost: 120,
  lookAwayHours: 12,
  vipDays: 3,
  vipMult: 1.15,
  bridgeCooldown: 4,
};

const ok = (text: string, markLot?: number, markLabel?: string): ConciergeResult => ({
  ok: true,
  text,
  ...(markLot !== undefined ? { markLot, markLabel } : {}),
});
const no = (text: string): ConciergeResult => ({ ok: false, text });

export const conciergeState = (sim: Sim): ConciergeState => sim.state.x.concierge;
export const conciergesOf = (sim: Sim): ConciergeEntry[] => conciergeState(sim)?.list ?? [];
export const conciergeByPerson = (sim: Sim, who: number): ConciergeEntry | undefined =>
  conciergesOf(sim).find(c => c.who === who);
export const conciergeAtLot = (sim: Sim, lot: number): ConciergeEntry | undefined =>
  conciergesOf(sim).find(c => c.lot === lot);
export const doormanOnDuty = (sim: Sim) => within(sim.state.hour, CONCIERGE.hours);

/** True if the building's doorman has been paid to step out for a smoke. */
export const isDoormanBlind = (sim: Sim, lot: number): boolean => {
  const c = conciergeAtLot(sim, lotOf(lot));
  return !!c && (c.blindUntil ?? 0) > sim.now();
};

/** Passive Lobby Lookout perk: any trusted concierge/doorman (10+ trust) warns you about snoops. */
export const hasLobbyLookout = (sim: Sim): boolean =>
  conciergesOf(sim).some(c => {
    const p = sim.state.people[c.who];
    return !!p && p.met && p.rel >= CONCIERGE.lookoutTrust;
  });

/** Active VIP guest referral status for UI / alerts. */
export const vipGuestBuff = (sim: Sim): { lot: number; daysLeft: number } | null => {
  const x = conciergeState(sim);
  if (!x?.vipUntil || x.vipLot === undefined || x.vipUntil < sim.state.day) return null;
  return { lot: x.vipLot, daysLeft: x.vipUntil - sim.state.day + 1 };
};

// ---------- setup ----------
function ensureConcierges(sim: Sim) {
  const x = conciergeState(sim);
  const { city, state: s } = sim;

  // 1. Register every Hotel Manager as a White-Glove Hotel Concierge.
  for (const h of s.x.missions?.hotels ?? []) {
    if (!x.list.some(c => c.who === h.who)) {
      x.list.push({
        who: h.who,
        lot: h.lot,
        kind: 'hotel',
        district: sim.district(h.lot),
      });
    }
  }

  // 2. Register the Sparkle desk concierge (if present) as a White-Glove Hotel Concierge too.
  const sparkleDesk = s.x.cartel?.sparkle?.desk;
  if (sparkleDesk && !x.list.some(c => c.who === sparkleDesk.who)) {
    x.list.push({
      who: sparkleDesk.who,
      lot: sparkleDesk.lot,
      kind: 'hotel',
      district: sim.district(sparkleDesk.lot),
    });
  }

  // 3. Spawn Streetwise Building Doormen at multi-story residential/office towers across town.
  const existingTowers = x.list.filter(c => c.kind === 'tower').length;
  if (existingTowers >= CONCIERGE.towerCount) return;

  const rng = new Rng(hashSeed(`concierge ${s.seed}`));
  const names = makeNamer(rng);
  const hotelLots = new Set(hotelsOf(city).map(h => h.lot));
  const usedLots = new Set(x.list.map(c => c.lot));
  const fedLot = lotOf(fieldOffice(sim));

  const candidates = city.lots.filter(
    l =>
      l.id !== city.home &&
      l.id !== fedLot &&
      !l.slant &&
      !l.mark &&
      !l.civic &&
      !city.corners[l.corner].roads &&
      !hotelLots.has(l.id) &&
      !usedLots.has(l.id) &&
      l.floors >= 3,
  );

  // Prefer distinct districts so doormen are spread naturally around town.
  const byDist = new Map<number, typeof candidates>();
  for (const l of rng.shuffle(candidates)) {
    const d = city.corners[l.corner].district;
    const arr = byDist.get(d) ?? [];
    arr.push(l);
    byDist.set(d, arr);
  }

  const picked: typeof candidates = [];
  const distOrder = rng.shuffle([...byDist.keys()]);
  for (const d of distOrder) {
    if (picked.length + existingTowers >= CONCIERGE.towerCount) break;
    const lot = byDist.get(d)?.[0];
    if (lot) picked.push(lot);
  }
  for (const l of rng.shuffle(candidates)) {
    if (picked.length + existingTowers >= CONCIERGE.towerCount) break;
    if (!picked.includes(l)) picked.push(l);
  }

  for (const lot of picked) {
    const id = s.people.length;
    const p: Person = {
      id,
      first: names.first(),
      last: names.surname(),
      family: 36000 + id,
      job: 'street',
      lot: lot.id,
      rel: 0,
      favors: 0,
      progress: 0,
      links: [],
      memory: [],
      met: false,
      chatDay: -1,
      leanDay: -9,
      look: rng.int(0, 1e6),
      crew: null,
      post: -1,
    };
    s.people.push(p);
    x.list.push({
      who: id,
      lot: lot.id,
      kind: 'tower',
      district: city.corners[lot.corner].district,
    });
  }
}

// ---------- early-game social loop ----------
export function conciergeChat(sim: Sim, c: ConciergeEntry): Result {
  const p = sim.state.people[c.who];
  if (!p) return no('Nobody at the desk.');
  if (c.chatDay === sim.state.day) return no(`You already caught up with ${p.first} today.`);
  c.chatDay = sim.state.day;
  sim.feel(p, CONCIERGE.chatTrust, 'Stopped to chat at the lobby', false);
  const dName = sim.city.districts[c.district]?.name ?? 'this block';
  const heat = Math.round(sim.state.heat[c.district] ?? 0);
  const lines =
    c.kind === 'hotel'
      ? [
          `"Quiet check-in today. High-rollers don't show up in ${dName} until after dark."`,
          `"You'd be surprised who leaves a business card at the front desk when they want discretion."`,
          heat >= 35
            ? `"Squad cars have been circling ${dName} all afternoon. Keep your collar clean in the lobby."`
            : `"Keep your shoes polished and your bills crisp — the right guests notice."`,
        ]
      : [
          `"Tenants come and go, landlords drop by, everybody forgets the guy holding the door sees it all."`,
          `"Half the units on the upper floors turn over every season. Ask me if you're hunting space."`,
          heat >= 35
            ? `"Detectives were asking questions down on ${dName} earlier. Nobody saw a thing from my door."`
            : `"Need a quiet word with somebody who knows the city? Stick around, I hear plenty."`,
        ];
  const pick = lines[(sim.state.day + c.lot) % lines.length];
  return ok(`${pick} (Trust +${CONCIERGE.chatTrust})`);
}

export function conciergeTip(sim: Sim, c: ConciergeEntry): Result {
  const p = sim.state.people[c.who];
  if (!p) return no('Nobody at the desk.');
  if (c.tipDay === sim.state.day) return no(`You already tipped ${p.first} today.`);
  const cost = CONCIERGE.tipCost[c.kind];
  if (sim.state.dirty < cost) return no(`You need ${money(cost)} cash.`);
  sim.state.dirty -= cost;
  c.tipDay = sim.state.day;
  const sharp = c.kind === 'hotel' && style(sim) >= 12;
  const gain = CONCIERGE.tipTrust + (sharp ? 1 : 0);
  sim.feel(p, gain, `Slipped them ${money(cost)} at the door`, false);
  return ok(
    c.kind === 'hotel'
      ? `${p.first} folds the bill smoothly into their cuff. "Much obliged.${sharp ? ' Looking sharp today.' : ''}" (Trust +${gain})`
      : `${p.first} pockets the ${money(cost)} with a wink. "I'll remember your face." (Trust +${gain})`,
  );
}

// ---------- discreet bellman / lobby errands ----------
const ERRAND_POOL: { item: Item; n: [number, number]; bonus: number; label: string }[] = [
  { item: 'snacks', n: [2, 4], bonus: 30, label: 'late-night snacks for a suite' },
  { item: 'water', n: [2, 4], bonus: 28, label: 'bottled water for the lobby' },
  { item: 'cards', n: [2, 4], bonus: 34, label: 'fresh decks for a private game upstairs' },
  { item: 'discs', n: [1, 3], bonus: 32, label: 'blank discs for a visiting executive' },
  { item: 'soil', n: [1, 2], bonus: 30, label: 'potting soil for the lobby planters' },
];

export function offerErrand(sim: Sim, c: ConciergeEntry): ConciergeErrand | null {
  if (c.job) return c.job;
  if (c.jobDay === sim.state.day) return null;
  const rng = new Rng(hashSeed(`concierge-errand ${sim.state.seed} ${sim.state.day} ${c.lot}`));
  const pick = rng.pick(ERRAND_POOL);
  const n = rng.int(pick.n[0], pick.n[1]);
  const pay = Math.round((ITEMS[pick.item].price * n + pick.bonus + (c.kind === 'hotel' ? 15 : 0)) / 5) * 5;
  return { item: pick.item, n, pay, label: pick.label };
}

export function takeErrand(sim: Sim, c: ConciergeEntry): Result {
  if (c.job) return no('You are already running an errand for them.');
  const e = offerErrand(sim, c);
  if (!e) return no('Nothing else needed at the desk today.');
  c.job = e;
  return ok(`Bring ${e.n} ${ITEMS[e.item].name.toLowerCase()} (${e.label}) back to ${sim.lotName(c.lot)} for ${money(e.pay)}.`);
}

export function finishErrand(sim: Sim, c: ConciergeEntry): Result {
  const e = c.job, p = sim.state.people[c.who];
  if (!e || !p) return no('No active errand here.');
  if (sim.carrying(e.item) < e.n) return no(`You need ${e.n} ${ITEMS[e.item].name.toLowerCase()} on you.`);
  sim.spend(e.item, e.n);
  sim.state.dirty += e.pay;
  c.job = null;
  c.jobDay = sim.state.day;
  sim.feel(p, CONCIERGE.errandTrust, 'Ran a discreet lobby errand', false);
  sim.bump('jobs');
  return ok(`${p.first} takes the parcel behind the desk and slips you ${money(e.pay)}. (Trust +${CONCIERGE.errandTrust})`);
}

// ---------- lobby drop cash safekeeping ----------
export function stashWithConcierge(sim: Sim, c: ConciergeEntry, amount: number): Result {
  const p = sim.state.people[c.who];
  if (!p || p.rel < CONCIERGE.stashTrust) return no(`Needs ${CONCIERGE.stashTrust} trust.`);
  const held = c.stashed ?? 0;
  const room = Math.max(0, CONCIERGE.maxStash - held);
  const put = Math.floor(Math.min(amount, sim.state.dirty, room));
  if (put < 10) return no(room < 10 ? 'Their desk safe is full.' : 'Not enough cash on you.');
  sim.state.dirty -= put;
  c.stashed = held + put;
  return ok(`${p.first} locks ${money(put)} in the lobby desk for you. (${money(c.stashed)} held.)`);
}

export function withdrawFromConcierge(sim: Sim, c: ConciergeEntry): Result {
  const p = sim.state.people[c.who];
  const held = c.stashed ?? 0;
  if (!p || held <= 0) return no('Nothing held for you at this desk.');
  c.stashed = 0;
  sim.state.dirty += held;
  return ok(`${p.first} slides the envelope back across the counter: ${money(held)}.`);
}

// ---------- social web bridges ----------
export interface BridgeMeta {
  kind: ConciergeBridgeKind;
  label: string;
  need: number;
  note: string;
}

export function bridgesFor(c: ConciergeEntry): BridgeMeta[] {
  if (c.kind === 'hotel') {
    return [
      { kind: 'unit_tip', label: 'Ask about quiet units for rent/sale', need: 6, note: 'Discounted empty unit tip on your map' },
      { kind: 'vip_guests', label: 'Send hotel high-rollers to your club or den', need: 10, note: '+15% club/gambling draw & income for 3 days' },
      { kind: 'airfield_tip', label: 'Ask about out-of-town VIP arrivals', need: 12, note: 'Bridge to County Airfield Stone Contact' },
      { kind: 'landlord_word', label: 'Ask for an Old Money introduction', need: 14, note: 'Style 14+ · vouches past the Old Money velvet rope' },
      { kind: 'elite_intro', label: 'Ask for a discreet banker or defense lawyer', need: 14, note: 'Style 14+ · vouches into Private Banker or White-Shoe Lawyer' },
    ];
  }
  return [
    { kind: 'unit_tip', label: 'Ask about empty apartments nearby', need: 6, note: 'Discounted empty unit tip on your map' },
    { kind: 'landlord_word', label: 'Ask who owns the big blocks around here', need: 8, note: 'Introduces a Shark Developer & marks their visit' },
    { kind: 'broker_word', label: 'Ask who trades info or handles legal trouble', need: 10, note: 'Points to a Broker or vouches Strip-Mall Lawyer' },
    { kind: 'look_away', label: `Pay them to step out for a smoke · ${money(CONCIERGE.lookAwayCost)}`, need: 12, note: '12h quiet access to this building (no lobby witness)' },
  ];
}

export function bridgeCooldownLeft(sim: Sim, c: ConciergeEntry, kind: ConciergeBridgeKind): number {
  const last = c.used?.[kind];
  if (last === undefined) return 0;
  return Math.max(0, last + CONCIERGE.bridgeCooldown - sim.state.day);
}

export function useConciergeBridge(sim: Sim, c: ConciergeEntry, kind: ConciergeBridgeKind): ConciergeResult {
  const p = sim.state.people[c.who];
  if (!p) return no('Nobody at the desk.');
  const meta = bridgesFor(c).find(b => b.kind === kind);
  if (!meta) return no('They cannot help with that.');
  if (p.rel < meta.need) return no(`Needs ${meta.need} trust with ${p.first}.`);
  const wait = bridgeCooldownLeft(sim, c, kind);
  if (wait > 0) return no(`Wait ${wait} more ${wait === 1 ? 'day' : 'days'} before asking again.`);

  const markUsed = () => {
    c.used ??= {};
    c.used[kind] = sim.state.day;
    c.bridgeDay = sim.state.day;
  };

  if (kind === 'unit_tip') {
    const units = unitsNear(sim, c.lot, 280, k => k !== 'penthouse').filter(u => !tipped(sim, u.place));
    if (!units.length) return no('"Nothing empty worth the lease around here right now."');
    const pick = units[0];
    sim.state.x.missions.tips[pick.place] = sim.now() + BIG.tipHours;
    markUsed();
    return ok(
      `"${sim.lotName(pick.place)} just opened up. Mention my name — they'll knock the price down for the next four days."`,
      lotOf(pick.place),
      sim.lotName(pick.place),
    );
  }

  if (kind === 'vip_guests') {
    const venues = [...denLots(sim), ...clubLots(sim)];
    if (!venues.length) return no('"You need a gambling den or cellar club first before I can send guests your way."');
    const target = venues[0];
    const x = conciergeState(sim);
    x.vipLot = target;
    x.vipUntil = sim.state.day + CONCIERGE.vipDays - 1;
    markUsed();
    return ok(
      `"I'll slip cards for ${sim.lotName(target)} under the right suite doors for the next ${CONCIERGE.vipDays} nights." (+15% draw & income.)`,
      lotOf(target),
      sim.lotName(target),
    );
  }

  if (kind === 'airfield_tip') {
    if (!sim.city.country?.airport) return no('"No private flights coming in around here."');
    const res = unlockArrival(sim, 'stone', 6, `${p.first} at ${sim.lotName(c.lot)}`);
    markUsed();
    return ok(
      `"We get a private gem & bullion buyer flying into the County Airfield every few days. ${res.text}"`,
    );
  }

  if (kind === 'landlord_word') {
    if (c.kind === 'hotel') {
      if (style(sim) < 14) return no('"Look, those Old Money families judge you by your coat. Get your style to 14+ first."');
      const oldMoney = ownersByPersona(sim, 'old_money')[0];
      if (!oldMoney) return no('"None of the old-money families are in town right now."');
      oldMoney.vouched = true;
      const op = sim.state.people[oldMoney.who];
      if (op) sim.feel(op, 8, `Vouched by ${p.first} at ${sim.lotName(c.lot)}`, false);
      const lot = ownerTodayLot(sim, oldMoney);
      markUsed();
      return ok(
        `"I'll put your name on the guest list for ${op ? sim.name(op) : 'an Old Money landlord'}. They're checking ${sim.lotName(lot)} today."`,
        lot,
        sim.lotName(lot),
      );
    } else {
      const devs = ownersByPersona(sim, 'developer');
      const target = devs[0] ?? ownersOf(sim).list[0];
      if (!target) return no('"Haven\'t seen the big landlords on this block lately."');
      target.vouched = true;
      const op = sim.state.people[target.who];
      if (op) sim.feel(op, 8, `Introduced by doorman ${p.first}`, false);
      const lot = ownerTodayLot(sim, target);
      markUsed();
      return ok(
        `"${op ? sim.name(op) : 'The developer'} owns half the office blocks around here. I put in a word — they're over by ${sim.lotName(lot)} today."`,
        lot,
        sim.lotName(lot),
      );
    }
  }

  if (kind === 'elite_intro') {
    if (style(sim) < 14) return no('"Downtown partners won\'t take a meeting unless you dress the part (Style 14+)."');
    const fin = financeOf(sim), leg = legalOf(sim);
    const banker = fin.banker, bankerP = banker ? sim.state.people[banker.who] : undefined;
    if (banker && bankerP && !banker.known) {
      banker.known = true;
      sim.feel(bankerP, 6, `Introduced by ${p.first} at ${sim.lotName(c.lot)}`, false);
      markUsed();
      return ok(
        `"I called ahead to ${sim.name(bankerP)}, a private banker downtown. Tell the lobby desk I sent you."`,
        lotOf(banker.lot),
        'Private Banker',
      );
    }
    const ws = leg.white_shoe, wsP = ws ? sim.state.people[ws.who] : undefined;
    if (ws && wsP) {
      ws.known = true;
      sim.feel(wsP, 6, `Introduced by ${p.first} at ${sim.lotName(c.lot)}`, false);
      markUsed();
      return ok(
        `"I sent a note to ${sim.name(wsP)}'s firm — top white-shoe defense counsel. They'll take your meeting."`,
        lotOf(ws.lot),
        'White-Shoe Defense Attorney',
      );
    }
    return no('"All my downtown contacts already know your name."');
  }

  if (kind === 'broker_word') {
    const leg = legalOf(sim);
    const brokers = sim.state.x.brokers?.list ?? [];
    const t1 = brokers.find(b => b.tier === 1 && !b.met);
    if (t1) {
      const place = brokerPlace(sim, t1), where = brokerWhere(sim, t1);
      markUsed();
      return ok(
        `"If you need street intel, ask for ${t1.first} ${t1.last} at ${where}. Quiet booth, knows everybody's business."`,
        lotOf(place),
        where,
      );
    }
    const sm = leg.strip_mall, smP = sm ? sim.state.people[sm.who] : undefined;
    if (sm && smP && !sm.known) {
      sm.known = true;
      sim.feel(smP, 6, `Referred by doorman ${p.first}`, false);
      markUsed();
      return ok(
        `"If the precinct starts breathing down your neck, ${sim.name(smP)} runs a strip-mall defense office nearby. Tell them I sent you."`,
        lotOf(sm.lot),
        'Strip-Mall Criminal Lawyer',
      );
    }
    vouchTier2(sim);
    const t2 = brokers.find(b => b.tier === 2);
    markUsed();
    if (t2) {
      const place = brokerPlace(sim, t2), where = brokerWhere(sim, t2);
      return ok(
        `"I passed your name up to a higher-tier broker — ${t2.first} ${t2.last}, working out of ${where}."`,
        lotOf(place),
        where,
      );
    }
    return ok('"I put your name around with the local info brokers."');
  }

  if (kind === 'look_away') {
    if (sim.state.dirty < CONCIERGE.lookAwayCost) return no(`You need ${money(CONCIERGE.lookAwayCost)} cash.`);
    sim.state.dirty -= CONCIERGE.lookAwayCost;
    c.blindUntil = sim.now() + CONCIERGE.lookAwayHours;
    markUsed();
    return ok(
      `${p.first} pockets the ${money(CONCIERGE.lookAwayCost)} and checks their watch. "I'm taking a long smoke break. Nobody's watching the lobby at ${sim.lotName(c.lot)} for the next ${CONCIERGE.lookAwayHours} hours."`,
    );
  }

  return no('Not available right now.');
}

// ---------- feature registration ----------
export const concierge = {
  fresh: (): ConciergeState => ({ list: [] }),
  ready: sim => ensureConcierges(sim),
  bend(sim, what, _p, lot) {
    if (lot === undefined) return 1;
    const buff = vipGuestBuff(sim);
    if (!buff || lotOf(buff.lot) !== lotOf(lot)) return 1;
    if (what === 'nightlife' || what === 'income') return CONCIERGE.vipMult;
    return 1;
  },
} satisfies Feature<ConciergeState>;
