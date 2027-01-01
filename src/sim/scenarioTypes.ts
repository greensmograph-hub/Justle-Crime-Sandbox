/**
 * Standard scenario file format (version 1) and runtime state types.
 * Scenarios are plain JSON files in src/scenarios/ — no code, no eval.
 */
import type { BizKind, DistrictKind } from '../world/city';
import type { WeaponId } from './arms';
import type { Fit, Grade } from './bicycles';
import type { Deed } from './bosses';
import type { FurnKind, Gang, Item } from './data';
import type { Rules } from './laws';
import type { Length } from './lengths';
import type { Level } from './options';
import type { Role } from './sim';
import type { Outcome } from './war';

export const SCENARIO_FORMAT_VERSION = 1 as const;

export const WEAPON_IDS: readonly WeaponId[] = [
  'bat', 'crowbar', 'cutters', 'shovel', 'blade', 'machete', 'baton', 'pistol', 'snub', 'magnum', 'shotgun', 'smg', 'rifle', 'carbine',
];

export const DEED_IDS: readonly Deed[] = [
  'killed', 'killedBoss', 'shop', 'robbed', 'police', 'broke', 'faithless', 'stoodUp',
  'kept', 'truce', 'gift', 'enemy', 'noise', 'spurned', 'sent', 'plotted',
  'threatened', 'sided', 'walkedOut',
  'exposed', 'leaked', 'poached', 'collected', 'shookdown', 'undercut', 'eased',
];

export const KNOWN_STATS: ReadonlySet<string> = new Set([
  'alarms', 'armory', 'art', 'artSold', 'backed', 'baited', 'bets', 'bicycles', 'bicyclesSold', 'bicyclesTaken',
  'bigJobs', 'botched', 'breakages', 'broughtDown', 'buildings', 'built', 'burglaries', 'busts', 'captains',
  'carJobPay', 'carJobs', 'cars', 'carsBought', 'carsLost', 'carsWon', 'cartelOrders', 'caught', 'checked',
  'cityBacked', 'cityFlash', 'cityWars', 'cleanedPlaces', 'cleanedSpots', 'clubNights', 'clubRaids', 'clubSize',
  'clubSold', 'complaints', 'cornerCash', 'cornerSales', 'counts', 'crewAdvice', 'crewCleaned', 'crewGear',
  'crewHelped', 'crewMended', 'crewPay', 'crewPromises', 'crews', 'crewStages', 'crewSupply', 'crewTrouble',
  'crewTurned', 'deals', 'debts', 'denRaids', 'dodged', 'dollies', 'donated', 'dressedDown', 'drives', 'dryPillows',
  'earned', 'ending:abroad', 'ending:handover', 'ending:prison', 'endings', 'envelopes', 'exportClean', 'exported',
  'exporterMet', 'exportPay', 'fakesSpotted', 'fallen', 'faultsFixed', 'flashCash', 'flooded', 'frisked', 'gambling',
  'gangs', 'growBusts', 'grown', 'hall', 'hallHeld', 'heists', 'hotels', 'intros', 'jacked', 'jackEscaped',
  'jarsPoured', 'jobs', 'lairs', 'laws', 'leaveCaught', 'leaveSetOut', 'legacy', 'lettings', 'lifted', 'lost',
  'lostCases', 'mashed', 'mendedByHand', 'muggings', 'paidFines', 'paidGear', 'paidLights', 'paidProperty',
  'paidSupplies', 'paidTaxi', 'paidUpkeep', 'paidWages', 'parties', 'persuaded', 'pestjobs', 'picked', 'picksBroken',
  'placed', 'plantsStolen', 'points', 'prisonYears', 'pushed', 'raceBets', 'raceBook', 'races', 'racesWon', 'racing',
  'rare', 'rareSold', 'renders', 'renoByCrew', 'renoByHand', 'renoLifted', 'renoPlanned', 'renoSent', 'renoStocked',
  'renovated', 'rentIn', 'repaired', 'residencyNights', 'reworked', 'rides', 'roughBatches', 'sales', 'salvaged',
  'schemed', 'schemes', 'secrets', 'seenOff', 'shineAged', 'shineBottled', 'shineCash', 'shineSold', 'ships:rail',
  'ships:sea', 'skills', 'skimmed', 'smashed', 'smuggling', 'sown', 'sparkleHand', 'sprayed', 'started', 'stashHeld',
  'stashLost', 'stripped', 'sweeps', 'swept', 'sweptCash', 'sweptGoods', 'takenOver', 'takeovers', 'taxiRides',
  'taxis', 'taxiStiffed', 'thrown', 'tied', 'tiedHotel', 'tills', 'tookAlong', 'traces', 'trackers', 'trades',
  'treaties', 'turned', 'unitsWon', 'viewed', 'wantSeen', 'wantTaken', 'wars', 'washed', 'weedBagged', 'weedCash',
  'weedGrown', 'weedRun', 'weedSeized', 'weedShop', 'weedSold', 'weedSpoiled', 'weedStreet', 'wholeBuilding',
  'wholesaleCrates', 'wholesaleRobbed', 'wholesaleWord', 'afterLooked',
]);

export const CONDITION_TYPES = [
  'statAtLeast', 'daysPassed', 'daysSinceBeat', 'goalsReached', 'cashAtLeast',
  'hasItem', 'hasWeapon', 'ownsFurniture', 'ownsPlaces', 'crewCount',
  'hasBackedCrew', 'gangGone', 'gangOpinionAtLeast', 'gangOpinionAtMost',
  'gangHostilityAtLeast', 'bossDeed', 'cornersHeldAtLeast',
  'warActive', 'warEnded', 'warOutcome',
  'heatAtLeast', 'fedsFileAtLeast', 'encounterDown', 'flagSet',
  'eventActive', 'eventEnded', 'eventCountAtLeast', 'runLost',
] as const;

export const ONE_SHOT_EFFECT_TYPES = [
  'giveCash', 'giveItem', 'giveWeapon', 'changeTrust', 'changeHeat',
  'pressFedsFile', 'lockUpGang', 'pickGang', 'replaceCousin', 'placeEncounter',
  'startRecurring', 'stopRecurring', 'addWaypoint', 'setFlag', 'say',
  'triggerRaid', 'offerJob',
] as const;

export const ONGOING_EFFECT_TYPES = [
  'modifyPrice', 'modifyDemand', 'supplyShortage', 'extraPolice', 'tempLaw',
  'shopHours', 'gangMood', 'crowdPresence', 'jobPay', 'modifyGoal',
] as const;

// ---------- Conditions ----------

export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  | { type: 'statAtLeast'; stat: string; value: number; /** When true, uses run.want if present (for legacy saves). */ useLegacyWant?: boolean }
  | { type: 'daysPassed'; days: number }
  | { type: 'daysSinceBeat'; beat: string; days: number }
  | { type: 'goalsReached'; count: number }
  | { type: 'cashAtLeast'; amount: number; includeBank?: boolean }
  | { type: 'hasItem'; item: Item; count?: number; where?: 'bag' | 'home' | 'any' }
  | { type: 'hasWeapon'; weapon: WeaponId }
  | { type: 'ownsFurniture'; kind: FurnKind; count?: number; at?: 'home' | 'any' }
  | { type: 'ownsPlaces'; count: number }
  | { type: 'crewCount'; count: number; role?: Role }
  | { type: 'hasBackedCrew'; minStage?: 0 | 1 | 2; standing?: 'with' | 'any' }
  | { type: 'gangGone'; gang: string | Gang }
  | { type: 'gangOpinionAtLeast'; gang: string | Gang | 'any'; value: number }
  | { type: 'gangOpinionAtMost'; gang: string | Gang | 'any'; value: number }
  | { type: 'gangHostilityAtLeast'; gang: string | Gang | 'any'; value: number }
  | { type: 'bossDeed'; gang: string | Gang | 'any'; deed: Deed }
  | { type: 'cornersHeldAtLeast'; count: number }
  | { type: 'warActive'; minDays?: number }
  | { type: 'warEnded' }
  | { type: 'warOutcome'; outcomes: Outcome[] }
  | { type: 'heatAtLeast'; value: number; where?: 'home' | 'max' }
  | { type: 'fedsFileAtLeast'; value: number }
  | { type: 'encounterDown'; id: string }
  | { type: 'flagSet'; flag: string }
  | { type: 'eventActive'; event: string }
  | { type: 'eventEnded'; event: string }
  | { type: 'eventCountAtLeast'; event: string; count: number }
  | { type: 'runLost' };

// ---------- Effects ----------

export type OneShotEffect =
  | { type: 'giveCash'; amount: number; bank?: boolean }
  | { type: 'giveItem'; item: Item; count: number; where?: 'bag' | 'home' }
  | { type: 'giveWeapon'; weapon: WeaponId; ammo?: number }
  | { type: 'changeTrust'; who: 'cousin' | 'nearestShop' | 'nearestStreet'; delta: number; reason?: string }
  | { type: 'changeHeat'; delta: number; where?: 'home' | 'all' | 'scope' }
  | { type: 'pressFedsFile'; delta: number; reason?: string }
  | { type: 'lockUpGang'; which: 'nearestHome' | 'strongest' | Gang; saveAs?: string }
  | { type: 'pickGang'; which: 'strongest' | 'nearestHome' | Gang; saveAs: string; mustFall?: boolean }
  | { type: 'replaceCousin'; first: string; last: string; keepDealing?: boolean; report?: string }
  | {
      type: 'placeEncounter';
      id: string;
      name: string;
      friendTitle?: string;
      friends?: number;
      where: 'farBar' | 'nearBar' | 'scopeShop';
      hp?: number;
      arms?: 'pistol' | 'bat';
      onlyDuringWar?: boolean;
      fileOnDown?: number;
      fileReason?: string;
      downMessage?: string;
      stopRecurring?: string;
    }
  | {
      type: 'startRecurring';
      id: string;
      kind: 'cashShare' | 'heat';
      everyDays: number;
      share?: number;
      max?: number;
      amount?: number;
      message: string;
      tone?: 'good' | 'bad' | 'info';
      stopWhen?: Condition;
    }
  | { type: 'stopRecurring'; id: string }
  | { type: 'addWaypoint'; target: 'shopKind' | 'nearestCrew' | 'place'; shopKind?: BizKind; placeKey?: string; label: string; onlyIfNoBackedCrew?: boolean }
  | { type: 'setFlag'; flag: string; value?: boolean }
  | { type: 'say'; text: string; tone?: 'good' | 'bad' | 'info' }
  | { type: 'triggerRaid'; gang?: string | Gang }
  | { type: 'offerJob'; kind?: 'deliver' | 'fetch' | 'collect'; item?: Item; count?: number; pay?: number; hours?: number };

export type OngoingEventEffect =
  | { type: 'modifyPrice'; items?: Item[]; multiplier: number; side?: 'sell' | 'buy' | 'both' }
  | { type: 'modifyDemand'; items?: Item[]; multiplier: number }
  | { type: 'supplyShortage'; items: Item[]; costMultiplier?: number }
  | { type: 'extraPolice'; cops?: number; heatMultiplier?: number; heatPerDay?: number }
  | {
      type: 'tempLaw';
      legal?: Item[];
      banned?: Item[];
      rules?: Partial<Pick<Rules, 'supplies' | 'property' | 'vehicles' | 'bribe' | 'deal' | 'heat' | 'nightlife' | 'patrols' | 'donation' | 'gaming' | 'commission'>>;
    }
  | { type: 'shopHours'; closed?: boolean; shutFrom?: number; openAt?: number; kinds?: BizKind[] }
  | { type: 'gangMood'; gang?: string | Gang | 'all'; opinionDelta?: number; hostilityPerDay?: number; raidsPaused?: boolean; raidChanceMultiplier?: number; reason?: string }
  | { type: 'crowdPresence'; footfallMultiplier?: number; nightlifeMultiplier?: number }
  | { type: 'jobPay'; multiplier: number }
  | { type: 'modifyGoal'; goalId?: string; targetMultiplier?: number; targetDelta?: number; overrideText?: string; overrideHint?: string };

export type ScenarioEffect = OneShotEffect | OngoingEventEffect;

// ---------- Start Setup ----------

export interface StartFurniture {
  kind: FurnKind;
  at?: 'home' | 'ownedShop';
  done?: number;
  left?: number;
}

export interface StartVehicle {
  kind: 'handtruck' | 'bicycle' | 'car';
  at?: 'homeDoor' | 'homeKerb';
  grade?: Grade;
  fit?: Partial<Fit>;
  carKind?: string;
}

export interface StartShopGroup {
  count: number;
  kinds: BizKind[];
  near?: 'home';
  trust?: 'deal' | 'front';
  excludeStraight?: boolean;
  owned?: boolean;
}

export interface StartPersonGroup {
  count: number;
  role: 'street';
  near?: 'home';
  trust?: 'hire';
  assign?: Role;
}

export interface StartPlacement {
  at: 'home';
  face?: FurnKind;
  waypoint?: { shopKind: BizKind; label: string };
}

export interface ScenarioStart {
  cash: number;
  bank?: number;
  rivals?: Level;
  hour?: number;
  pestsClearDays?: number;
  /** Start the player in a small apartment unit instead of the ground-floor safehouse storefront. */
  homeUnit?: 'studio' | 'flat';
  /** Strip all default starter home furniture except the bed. */
  bedOnly?: boolean;
  items?: { bag?: Partial<Record<Item, number>>; home?: Partial<Record<Item, number>> };
  weapons?: { id: WeaponId; ammo?: number }[];
  furniture?: StartFurniture[];
  vehicles?: StartVehicle[];
  shops?: StartShopGroup[];
  people?: StartPersonGroup[];
  place?: StartPlacement;
}

// ---------- Goals, Beats, Lose Rules, Closing ----------

export type GoalProgress =
  | { type: 'stat'; stat: string; format?: 'money' | 'number'; suffix?: string }
  | { type: 'crewRaising' }
  | { type: 'warProgress' }
  | { type: 'static'; text: string };

export interface ScenarioGoal {
  id: string;
  text: string;
  /** Short clause used in New game goal line summary. */
  summary?: string;
  when: Condition;
  progress: GoalProgress;
  /** Phrase used in endLine after winning (e.g. "you sold {goal.want} of weed"). */
  endLine?: string;
  /** Alternative endLine when condition matches (e.g. settled war). */
  endLineIf?: { when: Condition; text: string }[];
  /** Effects run once when this goal is completed. */
  onComplete?: OneShotEffect[];
}

export interface ScenarioLoseRule {
  when: Condition;
  say: string;
  endLine: string;
}

export interface ScenarioBeat {
  id: string;
  from: string;
  text: string;
  when?: Condition;
  /** Effects run right before rendering `from` and `text` (e.g. placing a hideout whose name appears in the text). */
  prepare?: OneShotEffect[];
  /** Effects run when the beat is heard. */
  then?: OneShotEffect[];
}

export type ClosingLine = string | { when?: Condition; text: string };

// ---------- Events ----------

export type EventScope =
  | { type: 'city' }
  | { type: 'district'; district: 'home' | DistrictKind | number }
  | { type: 'exceptDistrict'; district: 'home' | DistrictKind | number }
  | { type: 'gangTurf'; gang: string | Gang }
  | { type: 'shop'; shop: 'cousin' | 'nearestHome' | BizKind };

export type EventTrigger =
  | { type: 'dayHour'; day: number; hour?: number; onlyIf?: Condition }
  | { type: 'randomDay'; minDay: number; maxDay: number; hour?: number; onlyIf?: Condition }
  | { type: 'onGoal'; goalId: string; afterDays?: number; afterHours?: number; onlyIf?: Condition }
  | { type: 'afterEvent'; event: string; after?: 'start' | 'end'; afterDays?: number; afterHours?: number; onlyIf?: Condition }
  | { type: 'when'; condition: Condition; onlyIf?: Condition };

export type EventDuration =
  | { type: 'once' }
  | { type: 'hours'; hours: number }
  | { type: 'days'; days: number }
  | { type: 'until'; condition: Condition }
  | { type: 'forever' };

export interface EventRepeat {
  everyDays?: number;
  everyHours?: number;
  maxTimes?: number;
  stopWhen?: Condition;
}

export interface EventMessage {
  headline?: string;
  notice?: { text: string; tone?: 'info' | 'good' | 'bad' };
  call?: { from: string; text: string };
}

export interface EventWarning extends EventMessage {
  hoursBefore?: number;
  daysBefore?: number;
}

export interface ScenarioEvent {
  id: string;
  title: string;
  start: EventTrigger;
  warn?: EventWarning;
  duration: EventDuration;
  repeat?: EventRepeat;
  scope?: EventScope;
  /** Ongoing world modifiers while active, plus one-shot effects run on start. */
  effects: ScenarioEffect[];
  /** Optional one-shot effects run when the event ends. */
  endEffects?: OneShotEffect[];
  onStart?: EventMessage;
  onEnd?: EventMessage;
}

// ---------- Top-level Scenario File ----------

export interface ScenarioGroup {
  id: string;
  name: string;
  note: string;
}

export interface ScenarioLegacy {
  id: string;
  length: Length;
  firstGoalWas?: number;
}

export interface ScenarioFile {
  $schema?: string;
  formatVersion: 1;
  id: string;
  title: string;
  note: string;
  blurb: string;
  brief: string;
  kit: string;
  /** Optional grouping so related lengths (e.g. Grow house Quick/Medium/Full) share one menu entry. */
  group?: ScenarioGroup;
  length?: Length;
  /** Expected days for a good run (informational). */
  parDays: number;
  /** Optional mapping for saves made before JSON scenarios. */
  legacy?: ScenarioLegacy;
  /** Set false to keep a scenario out of the New game steps (e.g. examples). Defaults to true. */
  listed?: boolean;
  start: ScenarioStart;
  cityChanges?: OneShotEffect[];
  goals: ScenarioGoal[];
  loseWhen?: ScenarioLoseRule[];
  beats?: ScenarioBeat[];
  events?: ScenarioEvent[];
  closing: ClosingLine[];
}

// ---------- Runtime Saved State ----------

export interface ActiveEventState {
  id: string;
  startedAt: number;
  /** Absolute sim hour when it ends, or null for until/forever. */
  endsAt: number | null;
  scope: { kind: 'city' | 'district' | 'exceptDistrict' | 'gangTurf' | 'shop'; district?: number; gang?: Gang; lot?: number; label: string };
  /** True while currently active. */
  active: boolean;
  /** Absolute sim hour when it ended (if ended). */
  endedAt?: number;
}

export interface EventTracker {
  /** Number of times this event has started. */
  count: number;
  /** Pre-rolled trigger hour for randomDay / delayed triggers. */
  scheduledAt?: number;
  /** Whether the advance warning was sent for the current scheduled occurrence. */
  warned?: boolean;
  /** Last start / end hour. */
  lastStart?: number;
  lastEnd?: number;
}

export interface RecurringState {
  id: string;
  kind: 'cashShare' | 'heat';
  everyDays: number;
  lastDay: number;
  share?: number;
  max?: number;
  amount?: number;
  message: string;
  tone?: 'good' | 'bad' | 'info';
  stopWhen?: Condition;
}

export interface EncounterState {
  id: string;
  name: string;
  friendTitle: string;
  friends: number;
  lot: number;
  hp: number;
  arms: 'pistol' | 'bat';
  onlyDuringWar: boolean;
  fileOnDown: number;
  fileReason?: string;
  downMessage?: string;
  stopRecurring?: string;
  down: number;
}

export interface PendingWaypoint {
  target: 'shopKind' | 'nearestCrew' | 'place';
  shopKind?: BizKind;
  placeKey?: string;
  label: string;
  onlyIfNoBackedCrew?: boolean;
}
