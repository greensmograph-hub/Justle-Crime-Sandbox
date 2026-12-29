import { money } from '../core/money';
import { Rng, clamp } from '../core/rng';
import { WEAPONS, giveWeapon, type WeaponId } from './arms';
import { remember } from './bosses';
import { GANGS, ITEMS, type FurnKind, type Gang, type Item } from './data';
import { noteForensics, noteGangBackedRetaliation } from './detective';
import { bumpGangFed, gangFedFile } from './feds';
import type { Feature } from './features';
import { backExileReply, sellOutReply, snitchTipQuote } from './gangflavor';
import { markCrimeScene, noteGangCrime } from './infra';
import { mainRoom } from '../world/interior';
import {
  PRINCIPLES,
  RACKETS,
  bossPrinciple,
  crowned,
  dig,
  fileOf,
  filesOf,
  known,
  principleOf,
  scattered,
  underbossPrinciple,
  working,
  type Principle,
  type Racket,
} from './nemesis';
import { borders, bossOf, die, low, outfitOf, person, posts, shopsOf, spawnSplinterCrew, the, type Member } from './rivals';
import type { Result, Sim } from './sim';
import { seeCrew } from './unlocks';

/**
 * Autonomous rival gang production chains, supply lines, internal Boss vs. Underboss friction,
 * Arrested Boss -> Acting Boss -> Exiled Boss / Underboss splinter crews, and rival snitches.
 */
export type OpsStatus = 'running' | 'halved' | 'no_operator' | 'no_runner' | 'idle';
export type GangPosture = 'normal' | 'low' | 'heist' | 'rebuild';
export type HeistKind = 'bank' | 'dock' | 'safehouse';

export interface GangHeist {
  kind: HeistKind;
  lot: number;
  /** Target rival gang when `kind === 'safehouse'`, else 0. */
  targetGang?: Gang | 0;
  /** Day the heist executes if not intercepted or tipped off. */
  day: number;
  /** Estimated cash payout. */
  take: number;
  /** Whether the player has uncovered word of this heist. */
  known: boolean;
  /** Player agreed to partner on this score for a 50/50 split. */
  partnered?: boolean;
  /** Police were tipped off by the player — gang walks into a sting on heist day. */
  trapped?: boolean;
}

export interface GangArmsRun {
  /** Pickup lot (docks, industrial, or turf edge). */
  lot: number;
  /** Day the shipment arrives and arms gang members. */
  day: number;
  /** Heavy weapon being imported (matches Boss Principle). */
  heavy: WeaponId;
  /** Number of handguns in the shipment crate (4–7). */
  guns: number;
  /** Whether the player has uncovered word of this shipment. */
  known: boolean;
  /** Police tipped off -> shipment gets seized & gang Fed file spikes. */
  trapped?: boolean;
}

export interface ExiledLeader {
  who: number;
  role: 'boss' | 'underboss';
  since: number;
  /** Splinter corner crew id started by the exile, or -1 if none could be placed. */
  corner: number;
}

export interface GangChain {
  rackets: Racket[];
  stock: Partial<Record<Item, number>>;
  producedToday: number;
  soldToday: number;
  earnedToday: number;
  status: OpsStatus;
  knownRacket?: boolean;
  /** 0..100 internal tension between Boss and Right Hand. 40+ = grumbling, 70+ = power struggle. */
  friction?: number;
  /** Member `who` currently serving as Acting Boss while the real Boss is locked up. */
  actingBoss?: number | null;
  /** Tracks a jailed Right Hand so they can immediately splinter on release if unsatisfied. */
  jailedRight?: number | null;
  /** An exiled Boss or Underboss pushed out of this outfit (may start a splinter crew & seek comeback). */
  exiled?: ExiledLeader | null;
  /** Rackets temporarily shut down (by day) after the player physically smashed their safehouse machines. */
  pausedUntil?: Partial<Record<Racket, number>>;
  /** Last day this gang already reacted to a player principle offense (prevents toast spam). */
  offendedDay?: number;
  /** Current strategic posture: normal operations, laying low from Fed heat, or staging a heist. */
  posture?: GangPosture;
  /** Active planned heist/score staged over 2 days (player can tip off cops, ambush, or partner). */
  heist?: GangHeist | null;
  /** Last day this gang staged or resolved a heist (cooldown). */
  lastHeistDay?: number;
  /** Active 2-day arms shipment scheduled by a living Armorer (hijackable or tippable). */
  armsRun?: GangArmsRun | null;
  /** Last day this gang scheduled or resolved an arms shipment. */
  lastArmsDay?: number;
  /** Day until which this gang's war squads are starved of heavy weapons (from hijack or seizure). */
  armsStarvedUntil?: number;
}

/** Signature weapon pool for each Boss Principle (used when arming gang members & rearming). */
export const PRINCIPLE_ARMS: Record<Principle, readonly WeaponId[]> = {
  oldschool: ['snub', 'shotgun', 'pistol', 'smg', 'bat'],
  hustler: ['smg', 'carbine', 'pistol', 'magnum'],
  whitecollar: ['pistol', 'snub', 'blade', 'magnum'],
  neighborhood: ['bat', 'crowbar', 'machete', 'shotgun', 'pistol'],
};
export function principleWeapon(sim: Sim, g: Gang, rng: Rng): WeaponId {
  return rng.pick(PRINCIPLE_ARMS[activePrinciple(sim, g)]);
}
export const RACKET_MACHINE: Record<Racket, FurnKind> = {
  weed: 'planter',
  moonshine: 'still',
  counterfeit: 'press',
  phones: 'lab',
  bills: 'printer',
  brick: 'cutting',
  sparkle: 'dome',
};

export interface GangOps {
  byGang: Partial<Record<Gang, GangChain>>;
}

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): GangOps => sim.state.x.gangops;

function freshChain(sim: Sim, g: Gang): GangChain {
  const allowed = PRINCIPLES[bossPrinciple(sim, g)].allows;
  return {
    rackets: [allowed[0]],
    stock: {},
    producedToday: 0,
    soldToday: 0,
    earnedToday: 0,
    status: 'running',
    friction: 0,
    actingBoss: null,
    exiled: null,
  };
}

/** Returns (and initializes if needed) the autonomous operations record for a gang. */
export function gangOpsOf(sim: Sim, g: Gang): GangChain {
  const x = of(sim);
  x.byGang ??= {};
  return (x.byGang[g] ??= freshChain(sim, g));
}

/** Current Boss vs. Underboss friction (0..100). */
export const gangFriction = (sim: Sim, g: Gang): number => Math.round(gangOpsOf(sim, g).friction ?? 0);

/** Adds or reduces internal Boss vs. Underboss friction. */
export function stirFriction(sim: Sim, g: Gang, delta: number): number {
  const c = gangOpsOf(sim, g);
  c.friction = clamp((c.friction ?? 0) + delta, 0, 100);
  return c.friction;
}

/** Effective governing Principle: follows Acting Boss while real Boss is in jail, otherwise Boss. */
export function activePrinciple(sim: Sim, g: Gang): Principle {
  const c = gangOpsOf(sim, g);
  if (c.actingBoss != null) {
    const af = fileOf(sim, c.actingBoss);
    if (af && !af.dead) return principleOf(sim, af);
  }
  return bossPrinciple(sim, g);
}

/** Whether the player has uncovered enough intel to see this gang's active rackets and code. */
export function knowsGangOps(sim: Sim, g: Gang): boolean {
  const o = outfitOf(sim, g);
  const c = gangOpsOf(sim, g);
  if (c.knownRacket || o.found) return true;
  const b = bossOf(o);
  if (b && person(sim, b)?.met) return true;
  const knownJobs = filesOf(sim, g).filter(f => f.job && known(sim, f, 'job')).length;
  return knownJobs >= 2;
}

/** Marks a gang's rackets and code as uncovered on the Murder Board. */
export function revealGangOps(sim: Sim, g: Gang): void {
  gangOpsOf(sim, g).knownRacket = true;
}

/** True while a gang is laying low due to high Federal heat (pauses raids & border clashes). */
export const layingLow = (sim: Sim, g: Gang): boolean => gangOpsOf(sim, g).posture === 'low';
/** True while a gang is rebuilding lost leadership/ops staff (pauses raids, boosts hiring & rearming). */
export const rebuilding = (sim: Sim, g: Gang): boolean => gangOpsOf(sim, g).posture === 'rebuild';

/** Human-readable posture label for the Murder Board & Rivals UI. */
export function postureText(c: GangChain): string {
  if (c.posture === 'low') return 'Laying low (cooling Fed heat)';
  if (c.posture === 'rebuild') return 'Rebuilding & rearming';
  if (c.heist) return `Planning a ${c.heist.kind} score (day ${c.heist.day})`;
  return 'Operating normally';
}

/** Human-readable description of an active gang heist. */
export function heistLabel(sim: Sim, h: GangHeist): string {
  const what = h.kind === 'bank' ? 'bank job' : h.kind === 'dock' ? 'dock shipment hijack' : h.targetGang ? `raid on the ${sim.factionName(h.targetGang)}'s safehouse` : 'safehouse hit';
  return `${what} at ${sim.lotName(h.lot)} (~${money(h.take)}, day ${h.day})`;
}

/** Player tips off the police about a planned gang heist -> gang walks into a sting! */
export function tipOffPolice(sim: Sim, g: Gang): Result {
  const c = gangOpsOf(sim, g), h = c.heist, o = outfitOf(sim, g);
  if (!h || !h.known || o.gone) return no('No active heist to tip off.');
  if (h.trapped) return no('Police already have the trap set.');
  if (h.partnered) return no('You already agreed to run this score with them.');
  h.trapped = true;
  sim.report(`Police quietly staked out ${sim.lotName(h.lot)} on an anonymous tip`);
  return ok(`You tipped off the precinct about the ${sim.factionName(g)}'s ${h.kind} score. Officers will be waiting at ${sim.lotName(h.lot)}.`);
}

/** Player ambushes a planned gang heist and steals the take for themselves. */
export function interceptHeist(sim: Sim, g: Gang): Result {
  const c = gangOpsOf(sim, g), h = c.heist, o = outfitOf(sim, g);
  if (!h || !h.known || o.gone) return no('No active heist to intercept.');
  const prep = 300;
  if (sim.state.dirty < prep) return no(`Setting up the ambush takes ${money(prep)} in cash.`);
  sim.state.dirty -= prep;
  const take = Math.round(h.take * 0.65);
  sim.state.dirty += take;
  sim.bump('earned', take);
  c.heist = null;
  c.posture = 'normal';
  c.lastHeistDay = sim.state.day;
  sim.state.hostility[g] = clamp(sim.state.hostility[g] + 25, 0, 100);
  remember(sim, g, 'robbed');
  noteGangCrime(sim, g, h.lot, 'violence', 6, false);
  sim.crime(sim.district(h.lot), 6);
  const msg = `You ambushed the ${sim.factionName(g)}'s ${h.kind} score at ${sim.lotName(h.lot)} and walked away with ${money(take)}.`;
  sim.report(`A heist at ${sim.lotName(h.lot)} ended in a street ambush`);
  sim.say(msg, 'good');
  return ok(msg);
}

/** Player partners with a rival gang on their planned heist for a 50/50 split and goodwill. */
export function partnerHeist(sim: Sim, g: Gang): Result {
  const c = gangOpsOf(sim, g), h = c.heist, o = outfitOf(sim, g);
  if (!h || !h.known || o.gone) return no('No active heist to join.');
  if (h.trapped) return no('Too late—police already have the place staked out.');
  if (h.partnered) return no('You are already in on this score.');
  if (o.war || sim.state.hostility[g] >= 55) return no(`The ${sim.factionName(g)} hate you too much to work together.`);
  h.partnered = true;
  sim.state.hostility[g] = Math.max(0, sim.state.hostility[g] - 12);
  return ok(`You're in on the ${sim.factionName(g)}'s ${h.kind} score. You'll split the take 50/50 on day ${h.day}.`);
}

/** True while a gang's arms supply is starved after a hijacked or police-seized shipment. */
export const armsStarved = (sim: Sim, g: Gang): boolean => (gangOpsOf(sim, g).armsStarvedUntil ?? 0) > sim.state.day;

/** Human-readable description of an active gang arms shipment. */
export function armsRunLabel(sim: Sim, run: GangArmsRun): string {
  return `${run.guns} handguns & a ${WEAPONS[run.heavy].name.toLowerCase()} at ${sim.lotName(run.lot)} (day ${run.day})`;
}

/** Tactical war/raid squad role & loadout for each raider in a convoy. Visibly degrades when Armorer is down or arms are starved. */
export interface RaidLoadout {
  role: 'enforcer' | 'breacher' | 'shooter' | 'scrapper';
  weapon: WeaponId;
  hp: number;
  speed: number;
  starved: boolean;
}
export function raidLoadout(sim: Sim, g: Gang, index: number): RaidLoadout {
  const supplied = working(sim, g, 'armorer') && !armsStarved(sim, g);
  const pr = activePrinciple(sim, g);
  if (!supplied) {
    if (index === 0) return { role: 'enforcer', weapon: 'snub', hp: 85, speed: 3.9, starved: true };
    const melee: WeaponId[] = ['bat', 'crowbar', 'machete', 'blade'];
    return { role: 'scrapper', weapon: melee[(index + g) % melee.length], hp: 70, speed: 4.1, starved: true };
  }
  if (index === 0) {
    const heavy: Record<Principle, WeaponId> = { hustler: 'carbine', oldschool: 'smg', whitecollar: 'magnum', neighborhood: 'shotgun' };
    return { role: 'enforcer', weapon: heavy[pr], hp: 115, speed: 3.8, starved: false };
  }
  if (index === 1) {
    return { role: 'breacher', weapon: pr === 'neighborhood' ? 'machete' : 'shotgun', hp: 90, speed: 4.35, starved: false };
  }
  const side: Record<Principle, WeaponId> = { hustler: 'smg', oldschool: 'pistol', whitecollar: 'pistol', neighborhood: 'snub' };
  return { role: 'shooter', weapon: side[pr], hp: 80, speed: 3.95, starved: false };
}

/** Player tips off the police about a rival gang's scheduled arms shipment -> seized on arrival day! */
export function tipOffArmsRun(sim: Sim, g: Gang): Result {
  const c = gangOpsOf(sim, g), run = c.armsRun, o = outfitOf(sim, g);
  if (!run || !run.known || o.gone) return no('No active arms shipment to tip off.');
  if (run.trapped) return no('Police already have the drop staked out.');
  run.trapped = true;
  sim.report(`Detectives set up surveillance near ${sim.lotName(run.lot)} on an anonymous arms tip`);
  return ok(`You tipped off the precinct about the ${sim.factionName(g)}'s arms shipment at ${sim.lotName(run.lot)}.`);
}

/** Player hijacks a rival gang's scheduled arms shipment, stealing the hardware and starving their war squads. */
export function hijackArmsRun(sim: Sim, g: Gang): Result {
  const c = gangOpsOf(sim, g), run = c.armsRun, o = outfitOf(sim, g);
  if (!run || !run.known || o.gone) return no('No active arms shipment to hijack.');
  const prep = 250;
  if (sim.state.dirty < prep) return no(`Setting up the hijack takes ${money(prep)} in cash.`);
  sim.state.dirty -= prep;
  // Deliver stolen handguns to player's home rack and grant the heavy weapon + ammo.
  const home = sim.bizAt(sim.city.home);
  if (home && home.faction === 0) home.store.guns = (home.store.guns ?? 0) + run.guns;
  else sim.state.bag.guns = (sim.state.bag.guns ?? 0) + run.guns;
  giveWeapon(sim, run.heavy, 16);
  c.armsRun = null;
  c.lastArmsDay = sim.state.day;
  c.armsStarvedUntil = sim.state.day + 5;
  sim.state.hostility[g] = clamp(sim.state.hostility[g] + 25, 0, 100);
  remember(sim, g, 'robbed');
  noteGangCrime(sim, g, run.lot, 'contraband', 8, false);
  sim.crime(sim.district(run.lot), 8);
  const msg = `You hijacked the ${sim.factionName(g)}'s arms shipment — took ${run.guns} handguns and a ${WEAPONS[run.heavy].name.toLowerCase()} (+16 rounds). Their raids will be short on hardware for days.`;
  sim.report(`An illegal arms drop at ${sim.lotName(run.lot)} was hijacked in the night`);
  sim.say(msg, 'good');
  return ok(msg);
}

/** Handles rival gang arms shipments scheduled by living Armorers. */
function stepArmsRun(sim: Sim, g: Gang, c: GangChain): void {
  const o = outfitOf(sim, g), s = sim.state;
  const rng = new Rng(s.seed ^ Math.imul(s.day + 89, 0x9e3779b9) ^ (g * 6131));

  // 1. Resolve an active arms run on its arrival day.
  if (c.armsRun && s.day >= c.armsRun.day) {
    const run = c.armsRun;
    c.armsRun = null;
    c.lastArmsDay = s.day;
    if (run.trapped) {
      s.gangCash[g] = Math.max(0, s.gangCash[g] - 400);
      c.armsStarvedUntil = s.day + 4;
      bumpGangFed(sim, g, 12);
      noteGangCrime(sim, g, run.lot, 'contraband', 8, false);
      sim.report(`Police seized an illegal arms shipment meant for ${low(sim, g)} at ${sim.lotName(run.lot)}`);
      sim.say(`Your tip worked — police seized the ${sim.factionName(g)}'s arms drop and starved their supply.`, 'good');
      return;
    }
    // Shipment landed! Upgrade up to 2 members with the imported heavy weapon & handguns.
    let armed = 0;
    for (const m of o.members) {
      if (armed >= 2) break;
      if (!m.gun || WEAPONS[m.gun].slot === 'melee' || m.gun === 'snub') {
        m.gun = armed === 0 ? run.heavy : 'pistol';
        armed++;
      }
    }
    if (run.known) sim.say(`${the(sim, g)}'s arms shipment landed at ${sim.lotName(run.lot)} — their crews are packing heavier hardware.`, 'bad');
    return;
  }

  // 2. Schedule a new 2-day arms run if Armorer is active, gang is not laying low, has cash, and is off 5-day cooldown.
  if (!c.armsRun && c.posture !== 'low' && working(sim, g, 'armorer') && s.gangCash[g] >= 500 && s.day - (c.lastArmsDay ?? -99) >= 5 && rng.chance(0.22)) {
    const pr = activePrinciple(sim, g);
    const heavyByPr: Record<Principle, WeaponId> = { oldschool: 'shotgun', hustler: 'carbine', whitecollar: 'magnum', neighborhood: 'smg' };
    const dropLot = sim.city.lots.find(l => l.biz === 'garage' || l.biz === 'chop')?.id ?? shopsOf(sim, g)[0]?.lot ?? sim.city.home;
    const hasRat = filesOf(sim, g).some(f => f.snitch === 'player');
    const knownRun = hasRat || (knowsGangOps(sim, g) && rng.chance(0.55));
    c.armsRun = { lot: dropLot, day: s.day + 2, heavy: heavyByPr[pr], guns: rng.int(4, 7), known: knownRun };
    if (knownRun) {
      sim.say(`${hasRat ? 'Your informant' : 'Word on the street'} says ${low(sim, g)} have an arms shipment coming in (${armsRunLabel(sim, c.armsRun)}). Check your Murder Board or Rivals page.`, 'info');
    }
  }
}

/** Handles Heat Survival posture (laying low / laundering / deflecting heat) and Active Gang Heists. */
function stepPostureAndHeist(sim: Sim, g: Gang, c: GangChain): void {
  const o = outfitOf(sim, g), s = sim.state;
  const rng = new Rng(s.seed ^ Math.imul(s.day + 53, 0x94d049bb) ^ (g * 4999));
  const feds = gangFedFile(sim, g);
  const pr = activePrinciple(sim, g);
  const lowAt = pr === 'whitecollar' || o.temper === 'careful' ? 50 : 58;

  // 1. Heat Survival: high Fed heat puts the gang into Laying Low posture.
  if (c.posture === 'low') {
    if (feds <= 38) {
      c.posture = 'normal';
    } else {
      // Launder cash to cool Fed file.
      if (s.gangCash[g] >= 200) {
        s.gangCash[g] -= 200;
        const gf = (s.x.feds.gangFiles ??= {});
        gf[g] = clamp((gf[g] ?? 0) - 5.5, 0, 100);
      }
      // Cornered hustler / hothead gangs try to deflect heat onto another gang (or a hostile player).
      if (feds >= 62 && (pr === 'hustler' || o.temper === 'hothead') && rng.chance(0.25)) {
        const gf = (s.x.feds.gangFiles ??= {});
        gf[g] = clamp((gf[g] ?? 0) - 6, 0, 100);
        const rival = GANGS.find(q => q !== g && !outfitOf(sim, q).gone);
        if (s.hostility[g] >= 55 && rng.chance(0.45)) {
          const d = sim.district(sim.city.home);
          s.heat[d] = clamp(s.heat[d] + 8, 0, 100);
          noteForensics(sim, d, 8);
          sim.say(`Word is ${low(sim, g)} tipped off detectives about your blocks to take the Feds off their own back.`, 'bad');
        } else if (rival) {
          bumpGangFed(sim, rival, 7);
          sim.report(`Anonymous tips brought federal scrutiny onto ${low(sim, rival)}`);
        }
      }
      return;
    }
  } else if (feds >= lowAt && !c.heist) {
    c.posture = 'low';
    if (knowsGangOps(sim, g)) sim.say(`${the(sim, g)} are laying low and laundering cash to cool off the Feds.`, 'info');
    return;
  }

  // 1b. Rebuilding & Rearming posture when key officers (Enforcer / Operator / Runner) are down or headcount is thin.
  const needsRebuild = !working(sim, g, 'enforcer') || !working(sim, g, 'operator') || !working(sim, g, 'runner') || o.members.length <= 3;
  if (needsRebuild && !c.heist) {
    c.posture = 'rebuild';
    // Rearm unarmed members using the gang's Principle arsenal if they have cash.
    const unarmed = o.members.find(m => !m.gun || m.gun === 'bat' || m.gun === 'blade' || m.gun === 'crowbar');
    if (unarmed && s.gangCash[g] >= 350) {
      s.gangCash[g] -= 220;
      const guns = PRINCIPLE_ARMS[activePrinciple(sim, g)].filter(w => w !== 'bat' && w !== 'crowbar' && w !== 'blade' && w !== 'machete');
      unarmed.gun = guns.length ? rng.pick(guns) : 'pistol';
    }
    // Proactively seek a temporary peace sit-down if hostile/at war and not already asking.
    if (!o.wants && !s.x.rivals.talk && (o.war || s.hostility[g] >= 45) && rng.chance(0.25)) {
      o.wants = { kind: 'peace', against: 0, until: sim.now() + 72 };
      sim.say(`${the(sim, g)} are hurting and want a peace sit-down. Check Rivals on your phone.`, 'info');
    }
    return;
  } else if (c.posture === 'rebuild') {
    c.posture = 'normal';
  }

  // 2. Active Heist execution on heist.day.
  if (c.heist && s.day >= c.heist.day) {
    const h = c.heist;
    c.heist = null;
    c.posture = 'normal';
    c.lastHeistDay = s.day;
    if (h.trapped) {
      // Police sting! Lock up 1-2 members and spike Fed file.
      const now = sim.now();
      const caught = o.members.filter(m => m.cell <= now).slice(0, 2);
      for (const m of caught) m.cell = now + 72;
      bumpGangFed(sim, g, 14);
      noteGangCrime(sim, g, h.lot, 'violence', 7, false);
      sim.report(`Police ambushed ${low(sim, g)} during a ${h.kind} heist at ${sim.lotName(h.lot)}`);
      sim.say(`Your tip worked — police busted the ${sim.factionName(g)}'s ${h.kind} heist and locked up ${caught.length} of their people.`, 'good');
      if (rng.chance(0.2)) {
        s.hostility[g] = clamp(s.hostility[g] + 25, 0, 100);
        sim.say(`${the(sim, g)} suspect you tipped off the precinct.`, 'bad');
      }
      return;
    }
    if (h.partnered) {
      const split = Math.round(h.take * 0.5);
      s.dirty += split;
      s.gangCash[g] += split;
      sim.bump('earned', split);
      s.x.rivals.word = clamp(s.x.rivals.word + 4, 0, 100);
      remember(sim, g, 'kept');
      noteGangCrime(sim, g, h.lot, 'damage', 5, false);
      sim.say(`Your joint ${h.kind} score with ${low(sim, g)} paid off — your half is ${money(split)}.`, 'good');
      return;
    }
    // Autonomous execution by the gang!
    s.gangCash[g] += h.take;
    const fedHit = h.kind === 'bank' ? 14 : h.kind === 'dock' ? 9 : 10;
    bumpGangFed(sim, g, fedHit);
    noteGangCrime(sim, g, h.lot, 'violence', h.kind === 'bank' ? 8 : 6, h.kind === 'safehouse');
    if (h.kind === 'safehouse' && h.targetGang && !outfitOf(sim, h.targetGang).gone) {
      s.gangCash[h.targetGang] = Math.max(0, s.gangCash[h.targetGang] - Math.round(h.take * 0.6));
      sim.report(`${the(sim, g)} hit ${low(sim, h.targetGang)}'s safehouse for ${money(h.take)}`);
    } else {
      sim.report(`${the(sim, g)} pulled off a ${h.kind} score at ${sim.lotName(h.lot)}`);
    }
    return;
  }

  // 3. Stage a new 2-day heist if cash-strapped or aggressive/greedy and off cooldown (5 days).
  if (!c.heist && s.day - (c.lastHeistDay ?? -99) >= 5 && (s.gangCash[g] < 900 || o.temper === 'hothead' || o.temper === 'greedy' || pr === 'hustler') && rng.chance(0.18)) {
    const bankLot = sim.city.lots.find(l => l.biz === 'bank' || l.biz === 'checks')?.id;
    const rivalTarget = GANGS.find(q => q !== g && !outfitOf(sim, q).gone && outfitOf(sim, q).lair >= 0);
    const kind: HeistKind = bankLot !== undefined && rng.chance(0.4) ? 'bank' : rivalTarget && rng.chance(0.45) ? 'safehouse' : 'dock';
    const lot = kind === 'bank' && bankLot !== undefined ? bankLot : kind === 'safehouse' && rivalTarget ? outfitOf(sim, rivalTarget).lair : (shopsOf(sim, g)[0]?.lot ?? sim.city.home);
    const take = kind === 'bank' ? rng.int(1400, 2400) : kind === 'safehouse' ? rng.int(1100, 1900) : rng.int(1000, 1800);
    const hasRat = filesOf(sim, g).some(f => f.snitch === 'player');
    const knownHeist = hasRat || knowsGangOps(sim, g);
    c.heist = { kind, lot, targetGang: kind === 'safehouse' ? rivalTarget : 0, day: s.day + 2, take, known: knownHeist };
    c.posture = 'heist';
    if (knownHeist) {
      sim.say(`${hasRat ? 'Your informant' : 'Word on the street'} says ${low(sim, g)} are planning a ${heistLabel(sim, c.heist)}. Check your Murder Board or Rivals page.`, 'info');
    }
  }

  // 4. Arms shipments scheduled by living Armorers.
  stepArmsRun(sim, g, c);
}

/** Human-readable status line for the Murder Board. */
export function opsStatusText(c: GangChain): string {
  switch (c.status) {
    case 'no_operator': return 'Production stalled — Operator down';
    case 'no_runner': return 'Supply choked — Runner down';
    case 'halved': return 'Half output — Manager missing';
    case 'idle': return 'Operations shut down';
    default: return 'Supply chain flowing';
  }
}

export function frictionLabel(n: number): string {
  if (n >= 70) return `Power struggle (${n}%)`;
  if (n >= 40) return `Grumbling (${n}%)`;
  if (n >= 15) return `Uneasy (${n}%)`;
  return `United (${n}%)`;
}

/** Returns physical racket goods from a gang's lair stock when the player raids their safehouse. */
export function gangLootItems(sim: Sim, g: Gang, rng: Rng): { item: Item; n: number }[] {
  const c = gangOpsOf(sim, g);
  const out: { item: Item; n: number }[] = [];
  for (const r of c.rackets) {
    const spec = RACKETS[r];
    const have = Math.floor(c.stock[spec.item] ?? 0);
    const take = Math.max(2, Math.min(ITEMS[spec.item].crate, have || Math.round(ITEMS[spec.item].crate * rng.range(0.3, 0.6))));
    c.stock[spec.item] = Math.max(0, have - take);
    out.push({ item: spec.item, n: take });
  }
  return out.slice(0, 2);
}

function alignWithPrinciple(sim: Sim, g: Gang, c: GangChain): void {
  const allowed = PRINCIPLES[activePrinciple(sim, g)].allows;
  const kept = c.rackets.filter(r => allowed.includes(r));
  if (kept.length !== c.rackets.length) {
    c.rackets = kept.length ? kept : [allowed[0]];
  } else if (!c.rackets.length) {
    c.rackets = [allowed[0]];
  }
}

/** Pushes a Boss or Underboss out of the gang and organically spawns them a new splinter corner crew. */
export function exileLeader(sim: Sim, g: Gang, m: Member, role: 'boss' | 'underboss', reason: string): ExiledLeader {
  const o = outfitOf(sim, g), c = gangOpsOf(sim, g), p = person(sim, m);
  o.members = o.members.filter(q => q !== m);
  scattered(sim, g, reason, m.who);
  const f = fileOf(sim, m.who);
  if (f) f.job = null;
  const corner = spawnSplinterCrew(sim, m.who);
  if (corner >= 0) seeCrew(sim, corner);
  c.exiled = { who: m.who, role, since: sim.state.day, corner };
  c.friction = 15;
  posts(sim, o);
  const cornerNote = corner >= 0 ? ` and started a splinter crew on ${sim.city.corners[corner].name}` : '';
  const news = `${sim.name(p)} was forced out of ${low(sim, g)}${cornerNote}`;
  sim.report(news);
  sim.say(news, 'info');
  return c.exiled;
}

/** Player backs an Exiled Boss or Underboss to reclaim leadership of their old gang. */
export function backExile(sim: Sim, g: Gang): Result {
  const o = outfitOf(sim, g), c = gangOpsOf(sim, g), ex = c.exiled;
  if (!ex || o.gone) return no('Nobody is trying to reclaim this outfit.');
  const cost = 1200;
  if (sim.state.dirty < cost) return no(`Backing their comeback takes ${money(cost)}.`);
  sim.state.dirty -= cost;

  // Remove the current Boss (usurper / paranoid boss) with a crime scene at their lair.
  const cur = bossOf(o);
  if (cur) {
    noteGangCrime(sim, g, o.lair, 'violence', 7, true);
    die(sim, o, cur, false);
  }
  // Remove their splinter corner crew if active and restore them as Boss of gang `g`.
  if (ex.corner >= 0) {
    const crew = sim.state.x.rivals.crews.find(q => q.boss === ex.who && q.state === 'here');
    if (crew) crew.state = 'gone';
  }
  const p = sim.state.people[ex.who];
  if (p) { p.job = 'gang'; p.lot = o.lair; p.rel = clamp(p.rel + 25, -50, 50); }
  for (const m of o.members) m.boss = false;
  const restored: Member = { who: ex.who, boss: true, post: -1, gun: 'pistol', cell: 0 };
  o.members.unshift(restored);
  const rf = fileOf(sim, ex.who);
  if (rf) rf.dead = 0;
  crowned(sim, restored);
  c.exiled = null;
  c.actingBoss = null;
  c.friction = 0;
  alignWithPrinciple(sim, g, c);
  o.war = 0;
  sim.state.hostility[g] = Math.min(sim.state.hostility[g], 10);
  remember(sim, g, 'kept');
  remember(sim, g, 'enemy');
  posts(sim, o);
  const msg = backExileReply(sim.name(p), sim.factionName(g), activePrinciple(sim, g));
  sim.report(msg);
  sim.say(msg, 'good');
  return ok(msg);
}

/** Player sells out the exiled Boss/Underboss to the current Boss for cash and goodwill. */
export function sellOutExile(sim: Sim, g: Gang): Result {
  const o = outfitOf(sim, g), c = gangOpsOf(sim, g), ex = c.exiled;
  if (!ex || o.gone) return no('Nobody to sell out.');
  const pay = 800;
  sim.state.dirty += pay;
  if (ex.corner >= 0) {
    const crew = sim.state.x.rivals.crews.find(q => q.boss === ex.who && q.state === 'here');
    if (crew) crew.state = 'gone';
  }
  const f = fileOf(sim, ex.who);
  if (f) f.dead = sim.state.day;
  const p = sim.state.people[ex.who];
  c.exiled = null;
  sim.state.hostility[g] = Math.max(0, sim.state.hostility[g] - 25);
  remember(sim, g, 'gift');
  const msg = sellOutReply(sim.name(p), sim.factionName(g), activePrinciple(sim, g), o.temper, money(pay));
  sim.report(`${sim.name(p)} was quietly eliminated after their location leaked`);
  return ok(msg);
}

/** Handles Boss arrest -> Acting Boss takeover -> return/exile, plus Boss vs. Underboss friction & coups. */
function stepLeadership(sim: Sim, g: Gang, c: GangChain): void {
  const o = outfitOf(sim, g);
  const boss = bossOf(o);
  const right = o.members.find(m => !m.boss && fileOf(sim, m.who)?.job === 'right');
  const now = sim.now();
  const rng = new Rng(sim.state.seed ^ Math.imul(sim.state.day + 17, 0x9e3779b1) ^ (g * 7919));

  if (!boss) { c.actingBoss = null; return; }

  // 1. Arrested Boss -> Underboss takes over as Acting Boss and shifts principles/rackets.
  if (boss.cell > now) {
    if (right && right.cell <= now && c.actingBoss !== right.who) {
      c.actingBoss = right.who;
      const ap = activePrinciple(sim, g);
      alignWithPrinciple(sim, g, c);
      const news = `With ${sim.name(person(sim, boss))} locked up, ${sim.name(person(sim, right))} is acting boss of ${low(sim, g)} ("${PRINCIPLES[ap].motto}")`;
      sim.report(news);
      sim.say(news, 'info');
    }
    return;
  }

  // 2. Boss returns from jail while an Acting Boss was running the outfit!
  if (c.actingBoss != null) {
    const acting = o.members.find(m => m.who === c.actingBoss);
    c.actingBoss = null;
    if (acting && acting !== boss) {
      const clash = principleOf(sim, fileOf(sim, boss.who)!) !== principleOf(sim, fileOf(sim, acting.who)!);
      if (clash || (c.friction ?? 0) >= 45) {
        // Acting Boss refuses to step down and exiles the returning Old Boss!
        acting.boss = true;
        crowned(sim, acting);
        exileLeader(sim, g, boss, 'boss', 'Refused the chair after getting out of jail');
        alignWithPrinciple(sim, g, c);
        return;
      } else {
        sim.report(`${sim.name(person(sim, boss))} is out of jail and back at the head of ${low(sim, g)}`);
        alignWithPrinciple(sim, g, c);
      }
    }
  }

  // 3. Daily Boss vs. Underboss friction calculation & Underboss prison-release splinter trigger.
  if (!right) {
    c.jailedRight = null;
    c.friction = Math.max(0, (c.friction ?? 0) - 4);
    return;
  }
  const bp = bossPrinciple(sim, g), up = underbossPrinciple(sim, g);
  if (right.cell > now) {
    c.jailedRight = right.who;
    c.friction = clamp((c.friction ?? 0) + 5 + (up && up !== bp ? 4 : 0), 0, 100);
    return;
  }
  if (c.jailedRight === right.who) {
    c.jailedRight = null;
    if ((up && up !== bp) || (c.friction ?? 0) >= 40) {
      exileLeader(sim, g, right, 'underboss', 'Walked out after prison to start their own crew');
      return;
    }
  }
  let delta = 0;
  if (up && up !== bp) delta += 6; else delta -= 3;
  if (c.status === 'no_operator' || c.status === 'no_runner' || c.status === 'halved') delta += 4;
  if (gangFedFile(sim, g) >= 55) delta += 5;
  c.friction = clamp((c.friction ?? 0) + delta, 0, 100);

  // 4. High friction (70+) triggers either an autonomous Underboss coup OR a paranoid Boss exiling the Underboss.
  if (c.friction >= 70 && right.cell <= now && rng.chance(0.28)) {
    if (o.temper === 'hothead' || o.temper === 'proud') {
      // Paranoid Boss exiles the Underboss -> Underboss starts their own splinter crew!
      exileLeader(sim, g, right, 'underboss', 'Exiled by a paranoid boss');
    } else {
      // Underboss stages a coup against the Boss!
      noteGangCrime(sim, g, o.lair, 'violence', 7, true);
      if (rng.chance(0.5)) {
        actingCoupExile(sim, g, boss, right);
      } else {
        die(sim, o, boss, false);
        alignWithPrinciple(sim, g, c);
        c.friction = 15;
      }
    }
  }
}

function actingCoupExile(sim: Sim, g: Gang, boss: Member, right: Member) {
  const c = gangOpsOf(sim, g);
  right.boss = true;
  crowned(sim, right);
  exileLeader(sim, g, boss, 'boss', 'Pushed out in an internal coup');
  alignWithPrinciple(sim, g, c);
}

/** Handles rival gang police/Fed snitches and player-flipped informants. */
function stepSnitches(sim: Sim, g: Gang, c: GangChain): void {
  const o = outfitOf(sim, g);
  const rng = new Rng(sim.state.seed ^ Math.imul(sim.state.day + 41, 0x85ebca6b) ^ (g * 3571));
  const feds = gangFedFile(sim, g);
  const fric = c.friction ?? 0;

  for (const m of [...o.members]) {
    if (m.boss) continue;
    const f = fileOf(sim, m.who);
    if (!f || f.dead) continue;

    if (f.snitch === 'cops') {
      bumpGangFed(sim, g, 4);
      // Chance the gang catches their rat and executes them (creating a real crime scene at the lair).
      if (rng.chance(0.14)) {
        noteGangCrime(sim, g, o.lair, 'violence', 6, true);
        die(sim, o, m, false);
        sim.report(`${the(sim, g)} caught an informant in their ranks`);
      }
      continue;
    }

    if (f.snitch === 'player') {
      // Player's informant feeds free intel periodically.
      if (rng.chance(0.35)) {
        const got = dig(sim, g, 1, f.who, rng);
        if (got.length) sim.say(snitchTipQuote(sim.factionName(g), f.weak, got[0]), 'info');
      }
      continue;
    }

    // Vulnerable members (greedy, coward, or jailed) can flip to police/Feds under pressure.
    const vulnerable = f.weak === 'greedy' || f.weak === 'coward' || m.cell > sim.now();
    if (vulnerable && (feds >= 45 || fric >= 45) && rng.chance(0.08)) {
      f.snitch = 'cops';
      bumpGangFed(sim, g, 5);
    }
  }
}

/** Places/updates physical 3D production machines inside a gang's safehouse matching their active rackets. */
export function syncLairMachines(sim: Sim, g: Gang): void {
  const o = outfitOf(sim, g), c = gangOpsOf(sim, g);
  const s = sim.state;
  if (o.gone || o.lair < 0) return;
  const r = mainRoom(sim.city, o.lair);
  const paused = c.pausedUntil ?? {};
  const desired = c.rackets.filter(k => (paused[k] ?? 0) <= s.day).map(k => RACKET_MACHINE[k]);
  // Remove stale gang-lair machines no longer matching active rackets.
  const keep = new Set<FurnKind>(desired);
  s.furn = s.furn.filter(f => f.lot !== o.lair || !Object.values(RACKET_MACHINE).includes(f.kind) || keep.has(f.kind));
  const uSpan = Math.max(1.2, r.u1 - r.u0 - 1.6);
  desired.forEach((kind, idx) => {
    if (s.furn.some(f => f.lot === o.lair && f.kind === kind)) return;
    const u = r.u0 + 0.9 + ((idx + 0.5) / Math.max(1, desired.length)) * uSpan;
    const v = r.v0 + 0.9;
    s.furn.push({ id: s.nextId++, kind, lot: o.lair, u, v, rot: 0, load: {}, left: 0, done: 0 });
  });
}

/** Called when the player physically smashes a production machine inside a rival gang's safehouse. */
export function sabotageGangMachine(sim: Sim, g: Gang, kind: FurnKind): void {
  const c = gangOpsOf(sim, g), o = outfitOf(sim, g);
  const racket = (Object.keys(RACKET_MACHINE) as Racket[]).find(r => RACKET_MACHINE[r] === kind);
  if (racket) {
    (c.pausedUntil ??= {})[racket] = sim.state.day + 3;
    const item = RACKETS[racket].item;
    if (c.stock[item]) c.stock[item] = Math.floor(c.stock[item]! * 0.5);
  }
  stirFriction(sim, g, 12);
  sim.state.hostility[g] = clamp(sim.state.hostility[g] + 20, 0, 100);
  remember(sim, g, 'robbed');
  noteGangBackedRetaliation(sim, g);
  if (o.lair >= 0) markCrimeScene(sim, o.lair, 12);
  sim.say(`You wrecked the ${sim.factionName(g)}'s ${racket ? RACKETS[racket].label.toLowerCase() : 'equipment'} — that line is shut down for 3 days.`, 'good');
}

/**
 * Checks whether a player action (selling hard drugs or wrecking a shop) violates an Old-School
 * or Keep-the-Block gang's Principles on/near their turf, rippling into gang anger, local ped trust,
 * and crooked-detective retaliation.
 */
export function checkPrincipleOffense(sim: Sim, district: number, corner: number, kind: 'hard_drug' | 'wreck_shop'): void {
  const s = sim.state;
  for (const g of GANGS) {
    const o = outfitOf(sim, g);
    if (o.gone) continue;
    const c = gangOpsOf(sim, g);
    if (c.offendedDay === s.day) continue;
    const pr = activePrinciple(sim, g);
    const onTurf = corner >= 0 ? borders(sim, corner, g) : shopsOf(sim, g).some(b => sim.district(b.lot) === district);
    if (!onTurf) continue;

    if (kind === 'hard_drug' && (pr === 'oldschool' || pr === 'neighborhood')) {
      c.offendedDay = s.day;
      s.hostility[g] = clamp(s.hostility[g] + 10, 0, 100);
      remember(sim, g, 'poached');
      noteGangBackedRetaliation(sim, g);
      if (pr === 'neighborhood' && corner >= 0) {
        for (const b of s.biz) {
          if (b.lot < 1000 && b.owner >= 0 && sim.lot(b).corner === corner && s.people[b.owner].job !== 'gone') {
            sim.feel(s.people[b.owner], -2, 'You flooded their block with hard drugs');
          }
        }
      }
      sim.say(`${the(sim, g)} heard you pushing hard drugs on their turf — their ${PRINCIPLES[pr].label.toLowerCase()} boss won't let that slide.`, 'bad');
    } else if (kind === 'wreck_shop' && pr === 'neighborhood') {
      c.offendedDay = s.day;
      s.hostility[g] = clamp(s.hostility[g] + 12, 0, 100);
      remember(sim, g, 'shookdown');
      noteGangBackedRetaliation(sim, g);
      sim.say(`${the(sim, g)} heard you wrecked a shop in their ward.`, 'bad');
    }
  }
}

function stepGang(sim: Sim, g: Gang): void {
  const o = outfitOf(sim, g), c = gangOpsOf(sim, g);
  c.producedToday = 0;
  c.soldToday = 0;
  c.earnedToday = 0;

  if (o.gone) {
    c.status = 'idle';
    return;
  }

  stepLeadership(sim, g, c);
  if (o.gone) { c.status = 'idle'; return; }

  stepPostureAndHeist(sim, g, c);
  alignWithPrinciple(sim, g, c);

  const hasOp = !!working(sim, g, 'operator');
  const hasRunner = !!working(sim, g, 'runner');
  const hasMgr = !!working(sim, g, 'manager');
  const allowed = PRINCIPLES[activePrinciple(sim, g)].allows;

  // Autonomous expansion: invest surplus gangCash into additional allowed rackets.
  if ((hasOp || hasMgr) && c.rackets.length < Math.min(3, allowed.length)) {
    const next = allowed.find(r => !c.rackets.includes(r));
    if (next && sim.state.gangCash[g] >= RACKETS[next].setupCost + 450) {
      sim.state.gangCash[g] -= RACKETS[next].setupCost;
      c.rackets.push(next);
    }
  }

  // 1. Production (Operator required; Manager doubles efficiency from 0.5x to 1.0x; power struggle skims 25%; laying low slows to 0.6x; smashed lines pause).
  const mult = (hasMgr ? 1 : 0.5) * ((c.friction ?? 0) >= 70 ? 0.75 : 1) * (c.posture === 'low' ? 0.6 : 1);
  const paused = c.pausedUntil ?? {};
  const activeRackets = c.rackets.filter(r => (paused[r] ?? 0) <= sim.state.day);
  if (hasOp) {
    for (const r of activeRackets) {
      const spec = RACKETS[r];
      const made = Math.max(1, Math.round(spec.units * mult));
      c.stock[spec.item] = Math.min(48, (c.stock[spec.item] ?? 0) + made);
      c.producedToday += made;
      if (spec.hard) bumpGangFed(sim, g, 1.2);
    }
  }

  // 2. Distribution & Sales (Runner required; scaled by district street heat and district wealth/demand).
  const shops = shopsOf(sim, g).filter(b => b.status !== 'shut' && !sim.isClosed(b));
  const corners = sim.corners(g);
  const reach = Math.max(1, shops.length + Math.floor(corners / 2));
  const dists = shops.length ? shops.map(b => sim.district(b.lot)) : [0];
  const avgHeat = dists.reduce((sum, d) => sum + (sim.state.heat[d] ?? 0), 0) / dists.length;
  const kindWealth = (k?: string) => (k === 'downtown' || k === 'upscale' ? 1.5 : k === 'industrial' || k === 'docks' || k === 'oldtown' ? 0.7 : 1);
  const avgWealth = dists.reduce((sum, d) => sum + kindWealth(sim.city.districts[d]?.kind), 0) / dists.length;
  const heatMult = clamp(1.1 - avgHeat / 120, 0.35, 1.05);

  if (hasRunner) {
    for (const r of c.rackets) {
      const spec = RACKETS[r];
      const avail = Math.floor(c.stock[spec.item] ?? 0);
      if (avail <= 0) continue;

      if (shops.length) {
        const shop = shops[(sim.state.day + g) % shops.length];
        const drop = Math.min(avail, 2);
        shop.store[spec.item] = Math.min(18, (shop.store[spec.item] ?? 0) + drop);
      }

      // Rich districts pay a premium for upscale/white-collar/sparkle goods; rough districts move more street staples.
      const upscale = r === 'sparkle' || r === 'bills' || r === 'phones' || r === 'counterfeit';
      const demandMult = upscale ? clamp(0.85 + avgWealth * 0.2, 0.85, 1.25) : clamp(1.2 - avgWealth * 0.12, 0.9, 1.2);
      const sellQty = Math.min(avail, Math.max(1, Math.round(spec.units * 0.65 * Math.min(2.2, 0.7 + reach * 0.25) * heatMult)));
      c.stock[spec.item] = Math.max(0, avail - sellQty);
      const rev = Math.round(sellQty * spec.value * 0.65 * demandMult);
      sim.state.gangCash[g] += rev;
      c.soldToday += sellQty;
      c.earnedToday += rev;
    }
  }

  // Booming illegal production in an already-hot district draws local police & Fed attention.
  if (c.producedToday >= 10 && avgHeat >= 40) {
    const hotD = dists[0];
    sim.state.heat[hotD] = clamp(sim.state.heat[hotD] + 1.5, 0, 100);
    bumpGangFed(sim, g, 1.5);
  }

  syncLairMachines(sim, g);

  if (!hasOp) c.status = 'no_operator';
  else if (!hasRunner) c.status = 'no_runner';
  else if (!hasMgr) c.status = 'halved';
  else c.status = 'running';

  stepSnitches(sim, g, c);
}

export const gangops: Feature<GangOps> = {
  fresh: (): GangOps => ({ byGang: {} }),
  ready(sim) {
    for (const g of GANGS) if (!outfitOf(sim, g).gone) { gangOpsOf(sim, g); syncLairMachines(sim, g); }
  },
  day(sim) {
    for (const g of GANGS) stepGang(sim, g);
  },
};
