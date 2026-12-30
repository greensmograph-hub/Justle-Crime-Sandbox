import { checkPrincipleOffense } from './gangops';
import { noteGangCrime } from './infra';
import type { RepairKind } from '../game/handyRules';
import { REPAIR_NAMES } from '../game/handyRules';
import { repairPay, severityLabel, shopFaultPool } from './owners';
import { pestsAt } from './pests';
import { placeStorage } from '../world/storage';
import { retireHomemade } from './brick';
import type { Notice } from './notices';
import { lent } from './cartel';
import { mountOnWalls } from './wallfit';
import { giveHomePc } from './homepc';
import { flatAt } from './landlord';
import { CELLAR } from './dirt';
import { heatOf, isWeed, packOf } from './packaging';
import { curfew } from './war';
import { eventDemandMult, eventDistrictHeatMult, eventFootfallMult, eventPriceMult, eventShelfPriceMult, eventShopClosed, eventStreetPriceMult, eventSupplyShortage } from './scenarioEvents';
import { remember as bossRemembers } from './bosses';
import { board, handsFull, handy, inTheOpen, pushed, seizeLoad, settleHand, spendLoad } from './dolly';
import type { Mark as CarMark } from './exporter';
import { tradeLeft } from './shopfit';
import { dirtFootfall } from './dirt';
import { covered, owedOf } from './seize';
import type { HotCar } from './hotcar';
import { GROW_HOURS, SUPPLY } from './data';
import { withYou } from './flash';
import { WHOLESALE, soldTo, supplierOut } from './wholesale';
import { noteMarket } from './unlocks';
import { GROW, sow, tapWaterPlant } from './grow';
import { tenantOf } from '../world/tenants';
import { money } from '../core/money';
import { isTieredTech, onlineOutOfStock, techLabel, tierCapacity, tierOutput, tierPrice, type TechTier } from './tiers';
import { Rng, clamp, dist2, hashSeed } from '../core/rng';
import { generateCity, lotFrame, lotOf, lotPoint, shopDepth, type City, vacant } from '../world/city';
import { nameShops } from '../world/shopnames';
import { addressOf } from '../world/address';
import { layout, settleOld } from './layout';
import { pickNightspots, placeNightspots } from '../world/nightspots';
import { moveShops, pickMoves } from './bodyshops';
import { regrow } from './growth';
import { placeTerminal } from '../world/airport';
import { placeCarLots } from '../world/carlots';
import { placeAtms } from '../world/atms';
import { POLICING, placePrecinct, placeStations, policed } from '../world/precinct';
import { floorFree, roomsOf, mainRoom, placeY, unitOf } from '../world/interior';
import { makeNamer } from '../world/names';
import { onCar } from './carstore';
import { CREW, ambushed, arrest, captainFor, cutOf, extraFrom, fought, learn } from './crew';
import { noteMade, noteSold, OWN } from './tally';
import { canWork, cashOf, finishBatch, progress, trimmed, yieldOf } from './craft';
import { LIQUOR, SHINE, caught, firstJar, soured, weekend, workerPour, dueAt, setAside, shareOut, splits, useOf } from './shine';
import { DEFAULTS, POLICE, RIVALS, type Options } from './options';
import { looksAfter } from './posts';
import { dark, lockedOut } from './lease';
import { asTimePasses, eachDay, eachHour, fillExtras, onClaim, onCrime, onLoss, type Extras, bend, crewRoom, makeReady, onShift, onTurf, refusal, wants, type Ask, type Bend } from './features';
import { ENERGY, arrestTerms, bagBonus, charm, offence, perk, pocketOldJewelry } from './needs';
import { hooked, type Hardware } from './hardware';
import { finishRisk, inkFlaw, trackedCar } from './risks';
import { faultLine, type Harm } from './damage';
import { drawOf, powerFree, powerShort } from './power';
import { isStraight, keepsClean } from './straight';
import { PICKS } from './picks';
import { needsCollector, noteCollection } from './bust';
import { is } from './persona';
import { askOnTheirGround } from './fronts';
import { backing, groundOf, ringThem, squeeze } from './squeeze';
import { collected, cornerNote, riskPay, type Manner, type Push } from './collect';
import { crewBars, isHideout } from './rivals';
import { lastTable, loseBank } from './gambling';
import { loseCash, payFrom, safeCash, safeGoods, safeUnits, emptyRackCash, lockGoods, takeKept, washable, pocketCash } from './cash';
import { openAt } from './burglary';
import { shuttered } from './rundown';
import { SCHEDULE, crewFull, handsAt, onClock, shiftOf, startsOnDays, suits, working } from './schedule';
import { ROUTES, vanOf } from './routes';
import { QUIRKS, notice } from './persona';
import { agreed, askingPrice, opened, payDay, refused } from './fronts';
import { dealt, fieldOffice, stageOf } from './feds';
import { workplace } from './smuggling';
import { appetite, isTied } from './tied';
import { needsWord, vouchHall } from './hall';
import { remember } from './trust';
import { skillPace } from './skills';
import { batchDone, batchStarted, betterBy, bookPace, hiddenGoods, inWork, isDepot, rackRoom, shutters, workPace } from './upgrades';
import { contraband } from './laws';
import { PLAIN, story, type Start } from './story';
import { dailyOnline, newOnline, runOnline, type Online } from './online';
import { isSalvage, specOf, BIZ, BRIBE, CAR_TRUST, CASH, STREET, CHOP_PAY, CHOP_SHOP_BONUS, carWorth, type CarSale, DEPOSIT_CAP, DRONE_COST, FAVOR_STEP, FOREIGN, FRONT_COST, FURN, GANGS, ITEMS, ITEM_KEYS, isJewelry, JEWELRY, LAUNDER_CUT, MATERIALS, POCKET, PRODUCTS, PROTECTION, RARE, RISK, ONLINE,
  TIERS, TRADE_PACE, TRUCE, UNITS, TRUST_TO_DEAL, TRUST_TO_FRONT, TRUST_TO_HIRE, TRUST_TO_SELL_UP, GLUT, WAGE, INK_TANK, type FurnKind, type Gang, type Item, type Tier, } from './data';

/** The empire simulation: people, trade, turf, crew, rivals and police. Plain JSON state, no rendering, no DOM. */
import { customName } from './names';
import { leave } from './porch';
import { watching } from './pressure';
import { called, helper, standsBy } from './rise';
import { helpedRival } from './turning';
import { expectAt, whereToMeet } from './visits';
export type Faction = 0 | Gang; // 0 is the player
export type { Gang };
export type Role = 'idle' | 'guard' | 'runner' | 'operator' | 'manager' | 'hacker';
export type Bag = Record<Item, number>;
export interface Memory { day: number; text: string; delta: number; /** Trust that still rests on it, which wears off. Without it, a memory is for good. See trust.ts. */ held?: number; /** How often it has happened. */ times?: number }
export interface Person {
  id: number; first: string; last: string; family: number; job: 'owner' | 'street' | /** In a rival gang or a corner crew, or was until they died. */ 'gang' | /** Dead crew. Their id stays taken, and nothing else of them is left. */ 'gone'; lot: number; rel: number; favors: number; progress: number;
  links: { id: number; good: boolean }[]; memory: Memory[]; met: boolean; chatDay: number; leanDay: number; look: number;
  crew: Role | null; post: number;
}
/** A box you can carry, throw, stack or load: either goods or packed furniture. */
export interface Crate { id: number; item: Item | null; furn: FurnKind | null; n: number; x: number; y: number; z: number; /** A boxed computer with a licence for anti-virus, and the levels it subscribes to. */ av?: boolean; subs?: number; /** The machine inside has been improved. */ better?: boolean; /** Manufacturer tier for Circuit Shack tech hardware (1 ValueByte, 2 GateWayz, 3 Apex Silicon). */ tier?: TechTier; /** Draped with a canvas crate cover (tarp) to conceal contraband from police. */ covered?: boolean; /** Where it was dropped off for the player. It has a marker until it is moved. */ drop?: { x: number; z: number }; /** The hand truck it stands on, see dolly.ts. */ on?: number; /** Ordered and still waiting outside, see porch.ts. */ porch?: { lot: number; since: number; warned?: boolean }; /** Shop lot this crate was pulled from, if stolen/taken from a business stockroom. */ fromShop?: number; /** Hour a loose crate was left outdoors on public pavement, see porch.ts. */ outSince?: number }
export type Held = Pick<Crate, 'item' | 'furn' | 'n' | 'av' | 'subs' | 'better' | 'tier' | 'covered' | 'fromShop'>;
/** Placed furniture. u and v are metres inside the lot's room; quarter turns only. */
export interface Furn { id: number; kind: FurnKind; lot: number; u: number; v: number; rot: number; load: Partial<Record<Item, number>>; left: number; done: number;
  /** Manufacturer tier for Circuit Shack tech hardware (1 ValueByte, 2 GateWayz, 3 Apex Silicon). */ tier?: TechTier;
  /** Anti-virus on a computer, see hacking.ts: a licence bought outright, and daily levels on top. */ av?: boolean; subs?: number;
  /** Work by hand, see craft.ts: how well this batch was worked, extra goods waiting, and how wet the soil is. */ care?: number; extra?: number; wet?: number; /** Chance each garment of this batch is misprinted, set by the ink when it started. */ flaw?: number;
  /** Improved at a workbench, and the part of an extra unit left over from the last batch. See upgrades.ts. */ better?: boolean; part?: number;
  /** A plant in the ground, see grow.ts: hours it went dry, the share of it lost, and whether it has mold. */ crop?: boolean; parched?: number; hurt?: number; mold?: boolean;
  /** The day this crop was last sprayed with fertilizer, and the share of it a burn will leave dry. */ fed?: number; burnt?: number;
  /** Units waiting that came out as dry weed. */ shake?: number; /** The batch running was made from dry weed. */ dry?: boolean; /** What a batch begun under older rules makes over or under today's. */ was?: number;
  /** Depleted soil left in a harvested planter that can be reused at lower yield. */ spentSoil?: boolean;
  /** Planted in rough/unsterilized yard dirt (-20% yield, higher mold risk). */ roughSoil?: boolean;
  /** Planted with tap water (drains faster + toxic penalty on sow). */ tapStart?: boolean }
export interface Biz {
  lot: number; owner: number; status: 'free' | 'front' | 'owned' | 'gang' | 'shut'; faction: Faction | -1; since: number;
  demand: Partial<Record<Item, number>>; tier: Tier; tierUntil: number; goodwillDay: number; goodwill: number; dealDay: number; chopDay: number;
  protect: boolean; store: Bag; stock: Partial<Record<Item, number>>; till: number; wash: number; closedUntil: number;
}
/** A shopkeeper's small job: the hours to do it in, and the trust it costs to let it slide. */
export const JOB = { hours: 26, missed: 6 };
export interface Job { id: number; giver: number; kind: 'deliver' | 'fetch' | 'collect' | 'errand' | 'tab' | 'warn' | 'scout' | 'pest' | 'fix'; target: number; item: Item; n: number; pay: number; due: number; done: boolean; /** Repair fault kind & damage severity (1-3) for 'fix' jobs. */ fault?: RepairKind; sev?: 1 | 2 | 3; /** Dynamic 'scout' (size up) approach & intel summary. */ scoutMethod?: 'chat' | 'locks' | 'traffic'; scoutBonus?: number; scoutNote?: string; /** Value set aside toward a debt (collect), or 1 once picked up/scouted (errand/scout). */ got?: number; /** Extra pay, inside `pay`, for a collection on a gang's corner. */ risk?: number; /** How asking has gone, see collect.ts. */ push?: Push; /** It took more than asking. */ loud?: Manner; /** Their people have already been told. */ rang?: boolean }
export interface Raid { biz: number; gang: Gang; eta: number; active: boolean }
export interface State {
  version: 4; online: Online; seed: number; rng: number; day: number; hour: number; dirty: number; bank: number; deposited: number; bag: Bag;
  people: Person[]; biz: Biz[]; /** Per corner, then per faction. */ influence: number[][]; heat: number[]; bribedUntil: number[]; hostility: number[];
  jobs: Job[]; nextJob: number; raid: Raid | null; robbed: Record<number, number>; weapons: { bat: boolean; pistol: boolean; ammo: number };
  crates: Crate[]; hand: Held | null; furn: Furn[]; nextId: number; orders: { furn: FurnKind; lot: number; eta: number; tier?: TechTier }[];
  drone: boolean; trunk: Held[]; market: Partial<Record<Item, number>>[]; wealth: number[]; gangCash: number[]; news: string[];
  /** Popup messages, newest first. See notices.ts. */
  notices?: Notice[];
  car: { x: number; z: number; /** Set when it was left up a parking garage. */ y?: number; yaw: number; color: number; kind?: number; damage?: number; harm?: Harm; seen?: boolean; /** Missing on saves from before cars had heat. */ hot?: HotCar | null; mark?: CarMark } | null; at: { x: number; y: number; z: number; yaw: number } | null;
  /** When the station house joined the buildings: after this many finished construction sites. See growth.ts. */
  station?: { after: number; small?: number; terminal?: number };
  /** Whatever lay on the car lots has been moved off them. */ lotsCleared?: boolean;
  health: number; stats: Record<string, number>; goal: number; won: boolean;
  /** Places you have saved on the map. */
  pins?: { x: number; z: number; label: string }[];
  /** What the player chose for this city. Saves from before there was a choice have none. */
  options?: Options;
  /** What each feature keeps for itself. See features.ts. */ x: Extras;
}
export type Tone = 'info' | 'good' | 'bad';
export type Result = { ok: boolean; text: string };
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export { money };
/** Chance in trade. Foreign goods and building materials have their own, so that the rest of a city's economy runs the same with or without them. */
const OWN_LUCK: Item[] = [...FOREIGN, ...MATERIALS, 'chip', 'bugspray', 'handtruck', 'shake', 'paint', 'tile', 'fert', 'baggies', 'propane', 'empties', 'labels', 'rotgut', 'aged', 'drybags', 'picks'];
const roll = (rng: Rng, k: Item, lo: number, hi: number, salt: number) => (OWN_LUCK.includes(k) ? new Rng(Math.imul(salt + 1, 0x9e3779b1) ^ (OWN_LUCK.indexOf(k) + 1) * 7919).range(lo, hi) : rng.range(lo, hi));
/** What "empty my pockets" leaves on a rack: goods to sell, jewelry and supplies. Food and job things stay with you. */
/** What is put away from your pockets all at once: goods and the like, not your food or your picks. */
export const stowed = (k: Item) => PRODUCTS.includes(k) || RARE.includes(k) || JEWELRY.includes(k) || (ITEMS[k].pocket && !ITEMS[k].illegal && k !== 'snacks' && k !== 'picks');
const sameSpot = (f: Furn, u: number, v: number) => Math.abs(f.u - u) < 0.01 && Math.abs(f.v - v) < 0.01;
/** A vent hood that stands over a still. */
export const onStill = (furn: Furn[], f: Furn) => f.kind === 'vent' && furn.some(o => o.kind === 'still' && o.lot === f.lot && sameSpot(o, f.u, f.v));
/**
 * Ember clay and raw slabs are gone, but their turns of the luck are still taken, so that a seed gives the same city as before:
 * a slab's price had a turn before Brick's, garages bought slabs, and garden supplies and garages stocked clay.
 */
const spent = (rng: Rng, gone: boolean) => { if (gone) rng.next(); };
const emptyBag = () => Object.fromEntries(ITEM_KEYS.map(k => [k, 0])) as Bag;

export interface Goal { text: string; hint: string; done: (s: Sim) => boolean }
const SHARES: Record<number, string> = { 0.25: 'a quarter of', 0.5: 'half', 0.75: 'three quarters of' };
/** How many corners win the game in a city with this many. */
/** Corners that can be held: the ones with a road to them. */
export const turf = (city: City) => city.corners.filter(c => c.adj.length).length;
export const cornersToWin = (corners: number, share: number) => Math.round(corners * share);
/** The goals for one game: the turf targets follow the size of the city and how much of it you set out to take. */
export function goalsFor(corners: number, o: Options): Goal[] {
  const win = cornersToWin(corners, o.win), early = Math.round((win * 10) / 32);
  return [
    { text: 'Plant your planter', hint: 'A plant at your place is half grown: water it when the soil looks dry. Carry the potting soil to the planter so the next one is ready to go in. Order more on your computer at home.', done: s => (s.state.stats.started ?? 0) > 0 },
    { text: 'Sell weed to someone who trusts you', hint: 'Your cousin will buy once the bar opens at 5 PM. People on the street buy any time, but rarely loose: bag it first. Shops need trust first.', done: s => (s.state.stats.sales ?? 0) > 0 },
    { text: 'Spend a favor on an introduction', hint: 'Ask someone who owes you to vouch for you.', done: s => (s.state.stats.intros ?? 0) > 0 },
    { text: 'Turn a friendly shop into a front', hint: `Needs ${TRUST_TO_FRONT} trust, a favor and ${money(FRONT_COST)}.`, done: s => s.state.biz.some(b => b.status === 'front' && b.faction === 0) },
    { text: o.bank ? 'Put another $1,500 in the bank' : 'Put $1,500 in the bank', hint: `The bank takes ${money(DEPOSIT_CAP)} a day, no questions asked.`, done: s => s.state.bank >= o.bank + 1500 || s.state.biz.some(b => b.status === 'owned') },
    { text: 'Buy a business outright', hint: 'Owned shops launder cash and hide machines. Bank money only.', done: s => s.state.biz.some(b => b.status === 'owned') },
    { text: 'Hire your first crew member', hint: 'Street people with 10 trust will work for you.', done: s => s.crew().length > 0 },
    { text: `Control ${early} corners`, hint: 'Talk to the owner of a front about growing into the next corner. Shops you own spread respect by themselves.', done: s => s.corners(0) >= early },
    { text: 'Take a rival front', hint: 'Drop the guards, then lean on the clerk.', done: s => (s.state.stats.takeovers ?? 0) > 0 },
    { text: `Run ${SHARES[o.win]} the city`, hint: `Hold ${win} corners.`, done: s => s.corners(0) >= win },
  ];
}

export class Sim {
  readonly city: City;
  readonly options: Options;
  readonly goals: Goal[];
  state: State;
  /** Messages for the player since last drained. */
  feed: { text: string; tone: Tone }[] = [];
  readonly rng: Rng;
  private bizByLot = new Map<number, Biz>();

  /** `chosen` is what the new game screens ask: the map and how hard it is, then the type of city, the home neighborhood and the player's past. */
  constructor(seedOrState: number | State, chosen: Partial<Options> & Partial<Start> = {}) {
    const { city: type, from, past, ...options } = chosen, start: Start = { ...PLAIN, ...(type && { city: type }), ...(from && { from }), ...(past && { past }) };
    this.options = { ...DEFAULTS, ...(typeof seedOrState === 'number' ? options : seedOrState.options) };
    if (typeof seedOrState !== 'number' && !seedOrState.options?.clock && this.options.day === 480) this.options.day = DEFAULTS.day;
    this.options.clock = true; if (typeof seedOrState !== 'number') seedOrState.options = this.options;
    if (typeof seedOrState === 'number') {
      this.options.ring = this.options.banks = this.options.variety = this.options.fenced = this.options.branded = true; this.options.country = chosen.country ?? true; this.options.airport = chosen.airport ?? true; this.options.storage = true;
      this.city = generateCity(seedOrState, this.options.size, this.options.map, true, true, start.city, start.from, true, true, this.options.country, this.options.airport); nameShops(this.city); placePrecinct(this.city); placeStations(this.city); placeCarLots(this.city); placeTerminal(this.city);
      const moved = pickMoves(this.city); moveShops(this.city, moved); placeStorage(this.city);
      const spots = pickNightspots(this.city); placeNightspots(this.city, spots); placeAtms(this.city);
      this.rng = new Rng(seedOrState ^ 0x9e3779b9);
      this.state = this.populate(seedOrState); this.state.station = { after: 0, small: 0, terminal: 0 }; this.state.lotsCleared = true; this.state.x.story = { ...story.fresh(), ...start }; this.state.x.layout = { ...layout.fresh(), moved, spots };
    } else {
      this.state = seedOrState; retireHomemade(seedOrState);
      const t = seedOrState.x?.story as Partial<Start> | undefined; this.city = generateCity(seedOrState.seed, this.options.size, this.options.map, !!this.options.ring, !!this.options.banks, t?.city, t?.from, !!this.options.variety, !!this.options.fenced, !!this.options.country, !!this.options.airport); if (this.options.branded) nameShops(this.city);
      const moved = seedOrState.x?.layout?.moved ?? pickMoves(this.city, seedOrState); moveShops(this.city, moved);
      if (this.options.storage) placeStorage(this.city);
      placeNightspots(this.city, seedOrState.x?.layout?.spots ?? []);
      settleOld(this.city, seedOrState); seedOrState.x.layout!.moved = moved; regrow(this.city, seedOrState); placeAtms(this.city);
      this.rng = new Rng(seedOrState.rng);
      this.rng.state = seedOrState.rng;
    }
    this.upgrade(); this.openCorners();
    for (const b of this.state.biz) this.bizByLot.set(b.lot, b);
    this.goals = goalsFor(turf(this.city), this.options);
    makeReady(this);
    mountOnWalls(this);
    giveHomePc(this);
    // Recover player turf for saves started in an apartment homeUnit before buyFlat/setUpScenario seeded corner influence.
    if (this.state.x.scenario?.homeUnit !== undefined) {
      const h = this.home();
      if (h && h.faction === 0 && !this.offline(h)) {
        const c = this.lot(h).corner;
        if (!this.city.corners[c].roads && this.control(c) < 0 && this.state.influence[c][0] < 2.5) this.state.influence[c][0] = 3;
      }
    }
  }
  /** What every feature together makes of a number, 1 being ordinary. See Bend in features.ts. */
  bend(what: Bend, p?: Person, lot?: number) { return bend(this, what, p, lot); }
  /** Fills in what an older save does not have: goods and features that came later. New fields never need a new save version. */
  private upgrade() {
    const s = this.state;
    // Disc towers came to need computers, and shirt presses became DTG printers, after some saves were made.
    const before = !s.x?.risks, built = (s.x as { hardware?: Hardware } | undefined)?.hardware?.builtIn;
    if (built && built.burner === undefined) built.burner = [...s.furn.map(f => f.kind), ...[...s.crates, ...s.trunk, ...(s.hand ? [s.hand] : [])].map(c => c.furn), ...s.orders.map(o => o.furn)].filter(k => k === 'burner').length;
    if (before) for (const f of s.furn) if (f.kind === 'press') {
      const paper = f.load.paper ?? 0; delete f.load.paper;
      // It arrives with a full tank, and the transfer paper that was loaded goes back to the player.
      f.load.dtgink = INK_TANK;
      if (paper) { const [x, z] = lotFrame(this.city.lots[lotOf(f.lot)]).at(f.u, f.v - FURN.press.d); s.crates.push({ id: s.nextId++, item: 'paper', furn: null, n: paper, x, y: placeY(this.city, f.lot) + 0.05, z }); }
    }
    fillExtras(s);
    emptyRackCash(this);
    // There used to be two gangs.
    for (const v of s.influence) while (v.length <= GANGS.length) v.push(0);
    while (s.hostility.length <= GANGS.length) s.hostility.push(25); while (s.gangCash.length <= GANGS.length) s.gangCash.push(1500);
    // The bank's cellar used to have storage cages for sale. Whoever bought one gets the price back, and their machines too.
    for (const b of s.biz.filter(q => q.lot > 999 && !unitOf(this.city, q.lot))) { s.bank += UNITS.lockup.cost + s.furn.reduce((n, f) => n + (f.lot === b.lot ? FURN[f.kind].cost : 0), 0); s.furn = s.furn.filter(f => f.lot !== b.lot); s.orders = s.orders.filter(o => o.lot !== b.lot); s.biz = s.biz.filter(q => q !== b); for (const p of s.people) if (p.post === b.lot) p.post = this.city.home; if (s.raid?.biz === b.lot) s.raid = null; }
    s.bag.picks ??= PICKS.start;
    for (const bag of [s.bag, ...s.biz.map(b => b.store)]) for (const k of ITEM_KEYS) bag[k] ??= 0;
    this.unpackKits();
    this.swapStones();
    pocketOldJewelry(this);
    for (const b of s.biz) for (const k of BIZ[this.kind(b)].sells) b.stock[k] ??= this.stockMax(k);
    for (const m of s.market) {
      // A price left behind by a good that has been taken out of the game would crash whatever looks for the best one.
      for (const k of Object.keys(m)) if (!(k in ITEMS)) delete (m as Record<string, number>)[k];
      for (const k of PRODUCTS) m[k] ??= 1;
    }
  }
  /** Grow kits are now soil, seeds and water. Whatever kits an older save holds turns into the same number of plantings. */
  private unpackKits() {
    const s = this.state, KIT = 'kit' as Item, parts = [['seeds', 1], ['water', 2]] as const;
    const take = (bag: Partial<Record<Item, number>>) => { const n = bag[KIT] ?? 0; delete bag[KIT]; return n; };
    for (const bag of [s.bag, ...s.biz.map(b => b.store)]) { const n = take(bag); if (n) { bag.soil = (bag.soil ?? 0) + n; for (const [k, m] of parts) bag[k] = (bag[k] ?? 0) + n * m; } }
    for (const f of s.furn) { const n = take(f.load); if (n) for (const k of ['soil', 'seeds', 'water'] as const) f.load[k] = (f.load[k] ?? 0) + n; }
    for (const b of s.biz) delete b.stock[KIT];
    for (const j of s.jobs) if (j.item === KIT) j.item = 'soil';
    // A crate of kits becomes a crate of soil, with the seeds and water boxed up where it was, or at home.
    const home = lotFrame(this.city.lots[this.city.home]).at(lotFrame(this.city.lots[this.city.home]).w / 2 + 0.6, shopDepth(this.city.lots[this.city.home]) * 0.55);
    const boxed = [...s.crates, ...s.trunk, ...(s.hand ? [s.hand] : [])].filter(c => c.item === KIT);
    for (const c of boxed) {
      c.item = 'soil';
      const at = 'x' in c ? (c as Crate) : { x: home[0], y: 0.15, z: home[1] };
      for (const [k, m] of parts) s.crates.push({ id: s.nextId++, item: k, furn: null, n: c.n * m, x: at.x, y: at.y, z: at.z });
    }
  }
  /** Sparkle used to be finished with glass stones. Stones left waiting in an inhaler press become blank inhalers. */
  private swapStones() {
    for (const f of this.state.furn) if (f.kind === 'dome' && f.load.stones) { f.load.inhaler = (f.load.inhaler ?? 0) + f.load.stones * 4; delete f.load.stones; }
  }
  snapshot(): State { this.state.rng = this.rng.state; return this.state; }

  // ---------- setup ----------
  private populate(seed: number): State {
    const { city, rng } = this, names = makeNamer(rng), people: Person[] = [], biz: Biz[] = [];
    let family = -1, left = 0, last = '', familyOwners = 0;
    const person = (job: Person['job'], lot: number): Person => {
      // Keep related shop owners fairly rare (~18% chance for a family to run a second shop, max 2).
      const splitOwner = job === 'owner' && familyOwners > 0 && (familyOwners >= 2 || !rng.chance(0.18));
      if (left <= 0 || splitOwner) { family++; left = rng.int(2, 4); last = names.surname(); familyOwners = 0; }
      left--;
      if (job === 'owner') familyOwners++;
      const p: Person = { id: people.length, first: names.first(), last, family, job, lot, rel: 0, favors: 0, progress: 0, links: [], memory: [], met: false, chatDay: -1, leanDay: -9, look: rng.int(0, 1e6), crew: null, post: -1 };
      people.push(p);
      return p;
    };
    // People live on the side of the county line that they work on.
    const all = city.lots.filter(l => !l.biz && !l.slant && !l.mark && !l.barn), rural = (l: { corner: number }) => !!city.corners[l.corner].roads, inTown = all.filter(l => !rural(l)), outside = all.filter(rural);
    for (const l of city.lots) {
      if (!l.biz || l.slant) continue;
      const spec = BIZ[l.biz], owner = l.biz === 'home' ? -1 : person('owner', l.id).id, homes = rural(l) ? outside : inTown;
      if (rng.chance(0.75)) person('street', rng.pick(homes).id);
      if (rng.chance(0.75)) person('street', rng.pick(homes).id);
      const demand: Biz['demand'] = {};
      for (const k in spec.buys) demand[k as Item] = Math.round(spec.buys[k as Item]! * roll(rng, k as Item, 0.6, 1, l.id));
      spent(rng, l.biz === 'garage');
      biz.push({
        lot: l.id, owner, status: l.biz === 'home' ? 'owned' : 'free', faction: l.biz === 'home' ? 0 : -1, since: 0, demand, tier: 'standard', tierUntil: 0,
        goodwillDay: -1, goodwill: 0, dealDay: -1, chopDay: -1, protect: false, store: emptyBag(), stock: Object.fromEntries(spec.sells.map(k => [k, this.stockMax(k)])), till: rng.int(200, 900), wash: 0, closedUntil: 0,
      });
    }
    // Ties: relatives, neighbours in trade, a few friends across town, and some grudges.
    const tie = (a: Person, b: Person, good: boolean) => {
      if (a === b || a.links.some(l => l.id === b.id)) return;
      a.links.push({ id: b.id, good }); b.links.push({ id: a.id, good });
    };
    for (const p of people) for (const q of people) if (q.id > p.id && q.family === p.family) tie(p, q, true);
    const owners = people.filter(p => p.job === 'owner');
    for (const p of owners) {
      const a = lotPoint(city.lots[lotOf(p.lot)], 0);
      const near = owners.filter(q => q !== p).sort((q, r) => {
        const b = lotPoint(city.lots[lotOf(q.lot)], 0), c = lotPoint(city.lots[lotOf(r.lot)], 0);
        return dist2(a.x, a.z, b.x, b.z) - dist2(a.x, a.z, c.x, c.z);
      });
      tie(p, near[rng.int(0, 2)], rng.chance(0.82));
      tie(p, near[rng.int(3, 7)], rng.chance(0.82));
      if (rng.chance(0.4)) tie(p, rng.pick(people), rng.chance(0.75));
    }

    const s: State = {
      version: 4, online: newOnline(), seed, rng: 0, day: 1, hour: 9, dirty: this.options.cash, bank: this.options.bank, options: this.options, deposited: 0, bag: emptyBag(), people, biz,
      influence: city.corners.map(() => [0, 0, 0, 0, 0]), heat: city.districts.map(() => 0), bribedUntil: city.districts.map(() => 0), hostility: [0, ...GANGS.map(() => RIVALS[this.options.rivals].hostility)],
      crates: [], hand: null, furn: [], nextId: 1, orders: [], drone: false, trunk: [], news: [], car: null, at: null,
      market: city.districts.map(d => Object.fromEntries(PRODUCTS.map(k => { spent(rng, k === 'brick'); return [k, roll(rng, k, 0.85, 1.15, d.id)]; }))),
      wealth: city.districts.map(x => ({ downtown: 1.25, oldtown: 1, projects: 0.8, industrial: 0.85, rowhouse: 1.05, suburb: 1.15 })[x.kind]), gangCash: [0, ...GANGS.map(() => RIVALS[this.options.rivals].cash)],
      jobs: [], nextJob: 1, raid: null, robbed: {}, weapons: { bat: false, pistol: false, ammo: 0 }, health: 100, stats: {}, goal: 0, won: false, x: {} as Extras,
    };
    s.bag.weed = 4; s.bag.seeds = 2; s.bag.water = 4; s.bag.picks = PICKS.start;
    const homeLot = city.lots[city.home], hf = lotFrame(homeLot), hd = shopDepth(homeLot);
    const put = (kind: FurnKind, u: number, v: number, rot = 0) => s.furn.push({ id: s.nextId++, kind, lot: homeLot.id, u, v, rot, load: {}, left: 0, done: 0 });
    put('planter', 3.5, hd - 0.8); Object.assign(s.furn[0], { crop: true, wet: 1, left: GROW_HOURS / 2 }); put('shelf', 5.2, hd - 0.5); put('bed', hf.w - 1.3, 2.4); put('tv', 3.2, 2.2, 1);
    const [kx, kz] = hf.at(hf.w / 2 + 0.6, hd * 0.55);
    s.crates.push({ id: s.nextId++, item: 'soil', furn: null, n: 2, x: kx, y: 0.15, z: kz });

    // A cousin runs the nearest bar, so the first deal always has somewhere to go.
    const hp = lotPoint(city.lots[city.home], 0);
    const d = (b: Biz) => { const p = lotPoint(city.lots[lotOf(b.lot)], 0); return dist2(p.x, p.z, hp.x, hp.z); };
    const cousin = people[biz.filter(b => city.lots[lotOf(b.lot)].biz === 'bar').sort((a, b) => d(a) - d(b))[0].owner];
    cousin.rel = 20; cousin.favors = 1; cousin.met = true;
    cousin.memory.push({ day: 0, text: 'Family. You grew up on the same block', delta: 20 });

    // Two gangs open in corners of the map away from home. The other two arrive in rivals.ts.
    const free = biz.filter(b => !['home', 'bank'].includes(city.lots[lotOf(b.lot)].biz!) && !rural(city.lots[lotOf(b.lot)])).sort((a, b) => d(b) - d(a));
    const seat1 = free[0], q1 = lotPoint(city.lots[lotOf(seat1.lot)], 0);
    const from = (b: Biz, x: number, z: number) => { const p = lotPoint(city.lots[lotOf(b.lot)], 0); return dist2(p.x, p.z, x, z); };
    const seat2 = free.slice(0, 30).sort((a, b) => from(b, q1.x, q1.z) - from(a, q1.x, q1.z))[0];
    ([[1, seat1], [2, seat2]] as [Faction, Biz][]).forEach(([g, seat]) => {
      const p = lotPoint(city.lots[lotOf(seat.lot)], 0);
      free.filter(b => b.faction === -1 && d(b) > 80 ** 2 && people[b.owner] !== cousin).sort((a, b) => from(a, p.x, p.z) - from(b, p.x, p.z)).slice(0, RIVALS[this.options.rivals].shops)
        .forEach(b => { b.status = 'gang'; b.faction = g; });
    });
    this.state = s;
    for (let k = 0; k < 6; k++) this.spreadInfluence();
    return s;
  }

  /** Gives the shops in corner buildings an owner. They came later than the rest of the city, so a save from before them gets them when it loads. */
  private openCorners() {
    const { city, state: s } = this, known = new Set(s.biz.map(b => b.lot)), rng = new Rng(s.seed ^ 0x3c1fa7d), names = makeNamer(rng), at = (lot: number) => lotPoint(city.lots[lotOf(lot)], 0);
    const old = s.people.filter(p => p.job === 'owner');
    for (const l of city.lots) {
      if (!l.slant || !l.biz || known.has(l.id)) continue;
      const spec = BIZ[l.biz], a = at(l.id), id = s.people.length, p: Person = { id, first: names.first(), last: names.surname(), family: 10000 + l.id, job: 'owner', lot: l.id, rel: 0, favors: 0, progress: 0, links: [], memory: [], met: false, chatDay: -1, leanDay: -9, look: rng.int(0, 1e6), crew: null, post: -1 };
      s.people.push(p);
      // They know the two nearest shopkeepers, so somebody can vouch for you here too.
      for (const q of [...old].sort((q, r) => { const b = at(q.lot), c = at(r.lot); return dist2(a.x, a.z, b.x, b.z) - dist2(a.x, a.z, c.x, c.z); }).slice(0, 2)) { const good = rng.chance(0.82); p.links.push({ id: q.id, good }); q.links.push({ id, good }); }
      const demand: Biz['demand'] = {}; for (const k in spec.buys) demand[k as Item] = Math.round(spec.buys[k as Item]! * roll(rng, k as Item, 0.6, 1, l.id)); spent(rng, l.biz === 'garage');
      s.biz.push({ lot: l.id, owner: id, status: 'free', faction: -1, since: s.day, demand, tier: 'standard', tierUntil: 0, goodwillDay: -1, goodwill: 0, dealDay: -1, chopDay: -1, protect: false, store: emptyBag(), stock: Object.fromEntries(spec.sells.map(k => [k, this.stockMax(k)])), till: rng.int(200, 900), wash: 0, closedUntil: 0 });
    }
  }

  // ---------- lookups ----------
  say(text: string, tone: Tone = 'info') { this.feed.push({ text, tone }); }
  lot(b: Biz) { return this.city.lots[lotOf(b.lot)]; }
  kind(b: Biz) { return b.lot > 999 ? 'home' : this.lot(b).biz ?? 'home'; }
  bizAt(lot: number) { return this.bizByLot.get(lot); }
  /** A business in a building that has just gone up, see growth.ts. */
  addShop(b: Biz) { this.state.biz.push(b); this.bizByLot.set(b.lot, b); }
  lotName(id: number) {
    if (id < 0) return `the ${id === CELLAR ? 'basement' : 'halls'} of your building`;
    const own = customName(this, id); if (own) return own;
    const l = this.city.lots[lotOf(id)], u = unitOf(this.city, id), at = addressOf(this.city, l.id).text;
    return u ? `${specOf(u).label.toLowerCase()} ${u.name} at ${(!l.civic && l.name) || at}` : l.name || at;
  }
  /** What the building is called and where it is, for anything that sends you there. */
  directions(id: number) { const name = this.lotName(id), at = addressOf(this.city, lotOf(id)).text; return name.includes(at) ? name : `${name}, ${at}`; }
  name(p: Person) { return `${p.first} ${p.last}`; }
  home() { const u = this.state.x.scenario?.homeUnit; return (u !== undefined ? this.bizByLot.get(u) : undefined) ?? this.bizByLot.get(this.city.home)!; }
  owned() { return this.state.biz.filter(b => b.faction === 0); }
  crew() { return this.state.people.filter(p => p.crew); }
  crewCap() { return 2 + Math.floor(this.corners(0) / 4) + crewRoom(this); }
  corners(f: Faction) { let n = 0; for (let c = 0; c < this.city.corners.length; c++) if (this.control(c) === f) n++; return n; }
  control(corner: number): Faction | -1 {
    const v = this.state.influence[corner];
    let best: Faction = 0;
    for (const f of GANGS) if (v[f] > v[best]) best = f;
    return v[best] >= 2.5 ? best : -1;
  }
  factionName(f: Faction | -1) { return f === 0 ? 'You' : f === -1 ? 'Nobody' : this.city.gangs[f - 1]; }
  district(lot: number) { return this.city.corners[this.city.lots[lotOf(lot)].corner].district; }
  now() { return this.state.day * 24 + this.state.hour; }
  /** Nobody to deal with: smashed up, or gone home for the night. */
  isClosed(b: Biz) { return this.offline(b) || this.afterHours(b); }
  /** Out of action whatever the time, so it earns nothing and holds no corner. */
  offline(b: Biz) { return b.closedUntil > this.now() || dark(this, b.lot); }
  /** Outside opening hours, see burglary.ts, shut early for a war, see war.ts, or gated on a run-down block, see rundown.ts. Your own places open when you like. The bank's cash machine still works. */
  afterHours(b: Biz) { return b.faction !== 0 && (!openAt(this.kind(b), this.state.hour) || curfew(this) || shuttered(this, b) || eventShopClosed(this, b)); }
  /** The trust somebody wants before they agree to this. */
  trustFor(ask: Ask, p: Person) { return { deal: TRUST_TO_DEAL, front: TRUST_TO_FRONT, sellup: TRUST_TO_SELL_UP, hire: TRUST_TO_HIRE, protect: -5 }[ask] + wants(this, ask, p); }
  trustWord(r: number) { return r <= -25 ? 'Hates you' : r <= -8 ? 'Wary' : r < TRUST_TO_DEAL ? 'Stranger' : r < TRUST_TO_FRONT ? 'Friendly' : r < 30 ? 'Trusted' : 'Like family'; }
  bump(k: string, n = 1) { this.state.stats[k] = (this.state.stats[k] ?? 0) + n; }

  // ---------- trust ----------
  /** Change how someone feels, and let it reach the people one step away from them. Looking good softens the blows and sweetens the rest. */
  feel(p: Person, delta: number, text: string, spread = true) {
    p.met = true;
    // Trust stays in whole points. A fraction left over counts as a point now and then.
    const real = delta * (delta > 0 ? charm(this) * this.bend('gain', p) : offence(this) * this.bend('loss', p)), whole = Math.trunc(real);
    if (real !== delta) delta = whole + (this.rng.chance(Math.abs(real - whole)) ? Math.sign(real) : 0);
    remember(this, p, delta, text);
    if (delta > 0) {
      p.progress += delta;
      while (p.progress >= FAVOR_STEP) { p.progress -= FAVOR_STEP; if (p.favors < 3) { p.favors++; this.say(`${this.name(p)} owes you a favor`, 'good'); } }
    }
    if (!spread || Math.abs(delta) < 3) return;
    const reach = this.bend('gossip', p);
    for (const l of p.links) {
      const q = this.state.people[l.id], fam = q.family === p.family, d = Math.round(delta * reach * (fam ? 0.4 : 0.25) * (l.good ? 1 : -1));
      if (!d) continue;
      remember(this, q, d, `${delta > 0 ? 'You did right by' : 'You crossed'} ${p.first}${fam ? ', their family' : l.good ? ', their friend' : ', their enemy'}`);
    }
  }
  chat(p: Person): Result {
    if (p.chatDay === this.state.day) return no('You already caught up today.');
    p.chatDay = this.state.day;
    if (p.rel < -20) return no(`${p.first} turns away.`);
    this.feel(p, 2, 'You stopped to talk');
    const quirk = notice(this, p); if (quirk) return ok(`${p.first} seems ${QUIRKS[quirk].seems}. ${QUIRKS[quirk].note}.`);
    const known = p.links.filter(l => !this.state.people[l.id].met && this.state.people[l.id].job === 'owner');
    if (known.length) {
      const q = this.state.people[known[0].id];
      return ok(`"${known[0].good ? 'You should meet' : 'Watch out for'} ${this.name(q)}, over at ${workplace(this, q)}."`);
    }
    return ok('"Keep your head down out there."');
  }
  gift(p: Person): Result {
    if (this.state.dirty < 50) return no('You need $50.');
    this.state.dirty -= 50; this.feel(p, 5 * this.bend('gift', p), 'You slipped them $50');
    return ok(`${p.first} pockets it with a nod.`);
  }
  /** People this person could vouch for you with. */
  introductions(p: Person) { return p.links.filter(l => l.good).map(l => this.state.people[l.id]).filter(q => !q.crew && (q.rel < this.trustFor('deal', q) + 4 || needsWord(this, q))); }
  introduce(p: Person, q: Person): Result {
    if (p.favors < 1) return no(`${p.first} doesn't owe you a favor.`);
    p.favors--; this.bump('intros');
    this.feel(q, 12, `${p.first} vouched for you`, false); vouchHall(this, q);
    expectAt(this, q); const spot = whereToMeet(this, q);
    return ok(`${p.first} makes a call. ${this.name(q)} will hear you out.${spot ? (spot.public ? ` Meet them at ${spot.text}.` : ` They live at ${spot.text}.`) : ''}`);
  }
  coolHeat(p: Person, district: number): Result {
    if (p.favors < 1) return no('No favor to call in.');
    p.favors--; this.state.heat[district] = Math.max(0, this.state.heat[district] - 30);
    return ok(`${p.first} knows someone at the precinct. Things quiet down.`);
  }
  threaten(p: Person): Result {
    if (p.leanDay > this.state.day - 3) return no(`${p.first} has nothing left to give you.`);
    p.leanDay = this.state.day; this.feel(p, -18, 'You threatened them');
    const theirs = p.job === 'owner' ? this.bizByLot.get(p.lot) : undefined, was = groundOf(this, theirs);
    // Somebody with a gang behind them may well say no, and ring it.
    if (was && !is(p, 'timid') && this.rng.chance(backing(this, theirs) * 2)) {
      this.crime(this.district(p.lot), 8); const rung = ringThem(this, theirs, p, 'lean', 80, this.rng.next());
      return no(rung ? rung.text : `${p.first} keeps the register shut. "I have people."`);
    }
    const shop = p.job === 'owner' ? this.bizByLot.get(p.lot) : undefined, nerve = this.bend('scare', p), take = Math.round(shop ? clamp(this.rng.int(60, 180) * nerve, 0, Math.max(0, shop.till)) : this.rng.int(15, 70) * nerve);
    if (shop) shop.till -= take;
    this.state.dirty += take; this.crime(this.district(p.lot), 8); if (was) squeeze(this, shop, p, 'lean', take);
    return ok(`${p.first} hands over ${money(take)}. People will hear about this.`);
  }

  // ---------- trade ----------
  price(b: Biz, item: Item, tier: Tier = this.tierOf(b)) {
    // Supplies go at list price, so that carrying them from one shop to the next makes nothing.
    if (this.uses(b).includes(item)) return Math.round(ITEMS[item].price * (supplierOut(this, item, b.lot) ? WHOLESALE.scarce : 1) * eventPriceMult(this, b, item));
    const turf = this.control(this.lot(b).corner) === 0 ? 1.1 : 1, m = this.state.market[this.district(b.lot)];
    return Math.round(ITEMS[item].price * TIERS[tier].mult * turf * (m[item] ?? 1) * this.bend('price', this.keeper(b), b.lot) * eventPriceMult(this, b, item));
  }
  /** Whoever stands behind the counter for themselves. Nobody, once the place is the player's. */
  private keeper(b: Biz): Person | undefined { return b.faction === 0 ? undefined : this.state.people[b.owner]; }
  stockMax(k: Item) { return ITEMS[k].crate * 2; }
  /** A full shelf here. Working stock takes more room. */
  shelfMax(b: Biz, k: Item) { return this.uses(b).includes(k) ? ITEMS[k].crate * SUPPLY.crates : this.stockMax(k); }
  /** The supplies a shop works with. None once it is the player's: their own shops produce with their machines. */
  uses(b: Biz): Item[] { return b.faction === 0 ? [] : BIZ[this.kind(b)].uses ?? []; }
  /** How much of something a shop will sell: all of it, or for its own supplies only what is over what it holds back. */
  spare(b: Biz, k: Item) { const n = b.stock[k] ?? 0; return this.uses(b).includes(k) ? Math.max(0, n - Math.ceil(this.shelfMax(b, k) * SUPPLY.keep)) : n; }
  /** Whether they will buy supplies off the player. It is honest trade, so a shopkeeper who keeps it clean does too. */
  canSupply(b: Biz) { return b.faction === -1 && !crewBars(this, b) && this.state.people[b.owner].rel >= this.trustFor('deal', this.state.people[b.owner]); }
  /** What a shop might buy from the player: its goods, and the supplies it works with. */
  wantsFrom(b: Biz): Item[] { return [...Object.keys(BIZ[this.kind(b)].buys) as Item[], ...this.uses(b)]; }
  /** Shops charge more as their shelves empty. */
  shelfPrice(b: Biz, k: Item) { return Math.round(ITEMS[k].price * (1.4 - 0.4 * Math.min(1, (b.stock[k] ?? 0) / this.stockMax(k))) * this.bend('cost', this.keeper(b), b.lot) * eventShelfPriceMult(this, b, k)); }
  tierOf(b: Biz): Tier { return b.tierUntil > this.now() ? b.tier : 'standard'; }
  setTier(b: Biz, t: Tier): Result {
    b.tier = t; b.tierUntil = this.now() + 72;
    return ok(`${TIERS[t].label} for the next three days.`);
  }
  /** Supplies come in crates: into your hands if they are free, otherwise onto the floor beside you. */
  buyGoods(b: Biz, item: Item, n: number, at: { x: number; y: number; z: number }): Result {
    const each = this.shelfPrice(b, item);
    n = Math.min(n, ITEMS[item].crate, this.spare(b, item), Math.floor(this.state.dirty / each));
    if (n < 1) return no(this.spare(b, item) >= 1 ? 'Not enough cash.' : this.uses(b).includes(item) ? 'They need what they have. Come back after a delivery.' : 'Sold out until the next delivery.');
    this.state.dirty -= n * each; this.bump('paidSupplies', n * each); b.stock[item]! -= n; b.till += n * each * 0.4;
    const onto = this.give({ item, furn: null, n }, at, true);
    if (b.owner >= 0 && b.faction !== 0) {
      if (b.goodwillDay !== this.state.day) { b.goodwillDay = this.state.day; b.goodwill = 0; }
      if (b.goodwill < 2) { b.goodwill++; this.feel(this.state.people[b.owner], 2, 'You spent money in the shop'); }
    }
    return ok(`${n} ${ITEMS[item].name.toLowerCase()} for ${money(n * each)}${onto ? ', on the hand truck' : ''}.`);
  }
  canDeal(b: Biz) { return b.faction === 0 || (b.faction === -1 && !crewBars(this, b) && this.state.people[b.owner].rel >= this.trustFor('deal', this.state.people[b.owner]) && !isStraight(this, b)); }
  sell(b: Biz, item: Item): Result {
    const owner = this.state.people[b.owner], supply = this.uses(b).includes(item);
    if (!this.canDeal(b) && !(supply && this.canSupply(b))) return no(b.faction > 0 ? `This place answers to the ${this.factionName(b.faction)}.` : crewBars(this, b) ? 'A corner crew decides who sells here. Talk to them first.' : isStraight(this, b) ? `${owner.first} doesn't deal in that sort of thing.` : `${owner.first} doesn't trust you enough.`);
    if (caught(this, b, item)) return no(`${owner?.first ?? 'They'} looks hard at the label. "That is not what it says it is."`);
    const have = this.carrying(item), n = Math.min(have, b.demand[item] ?? 0);
    if (n < 1) return no((b.demand[item] ?? 0) < 1 ? 'Fully stocked. Come back in a day or two.' : "You don't have any.");
    const total = n * this.price(b, item), t = TIERS[this.tierOf(b)];
    this.spend(item, n); b.demand[item]! -= n; if (supply) b.stock[item] = Math.min(this.shelfMax(b, item), (b.stock[item] ?? 0) + n); this.state.dirty += total; noteSold(this, OWN, item, n, total); this.glut(this.district(b.lot), item, n); noteMarket(this, this.district(b.lot));
    this.bump('sales'); this.bump('earned', total);
    // Trust comes from doing business today, not from slicing one sale into ten.
    if (b.dealDay !== this.state.day || t.rel < 0) this.feel(owner, t.rel, `Bought ${n} ${ITEMS[item].name.toLowerCase()} at ${t.label.toLowerCase()}`);
    b.dealDay = this.state.day; if (isWeed(item)) this.bump('weedShop'); soured(this, b, item);
    if (supply) soldTo(this, b, total);
    if (contraband(this, item)) this.crime(this.district(b.lot), 1.5 * heatOf(item), this.keeper(b));
    if (item === 'brick' || item === 'chip' || item === 'sparkle') checkPrincipleOffense(this, this.district(b.lot), b.lot < 1000 ? this.lot(b).corner : -1, 'hard_drug');
    return ok(`Sold ${n} for ${money(total)}.${dealt(this, item, n) ? ' Federal agents will hear about it.' : ''}`);
  }
  /** A few small goods to somebody in the street, once a day each. */
  sellStreet(p: Person, item: Item = 'weed'): Result {
    // Nobody takes dry bud loose, and asking does not use them up for the day.
    if (item === 'shake') return no(`${p.first} won't touch loose dry weed. Bag it first.`);
    const each = STREET[item];
    if (!each || this.carrying(item) < 1) return no("You're not holding.");
    if (p.rel < -5) return no(`${p.first} isn't interested.`);
    if (p.chatDay === -this.state.day) return no(`${p.first} is good for today.`);
    p.chatDay = -this.state.day;
    // Loose bud is a hard sell to a stranger.
    const pack = packOf(item);
    if (pack && pack.takes < 1 && !this.rng.chance(pack.takes)) return no(`${p.first} doesn't buy it loose. Bag it first.`);
    const n = Math.min(this.carrying(item), this.rng.int(...(pack?.units ?? [1, 3]))), total = Math.round(n * each * this.state.market[this.district(p.lot)][item]! * eventStreetPriceMult(this, p.lot, item));
    this.spend(item, n); this.state.dirty += total; noteSold(this, OWN, item, n, total); noteMarket(this, this.district(p.lot)); this.bump('sales'); this.bump('earned', total);
    if (isWeed(item)) this.bump('weedStreet');
    this.feel(p, 2, 'You sorted them out'); if (contraband(this, item)) this.crime(this.district(p.lot), 2.5 * heatOf(item));
    return ok(`Sold ${n} for ${money(total)}.${dealt(this, item, n) ? ' Federal agents will hear about it.' : ''}`);
  }

  // ---------- property and turf ----------
  frontCost(b?: Biz) { return Math.round((FRONT_COST + 150 * Math.max(0, this.owned().length - 1)) * (b ? askingPrice(b, this.state.people[b.owner]) : 1)); }
  /** A thriving street costs more; a shop that went under goes for half. */
  buyValue(b: Biz) { return Math.round((BIZ[this.kind(b)].value * (b.status === 'front' ? 0.85 : b.status === 'shut' ? 0.5 : 1) * (0.6 + 0.4 * this.state.wealth[this.district(b.lot)]) * this.bend('property', undefined, b.lot)) / 50) * 50; }
  makeFront(b: Biz): Result {
    const p = this.state.people[b.owner], cost = this.frontCost(b);
    if (b.faction !== -1 || b.status === 'shut') return no('Not possible here.');
    if (isStraight(this, b)) return no(`${p.first} won't front for anybody.`);
    const never = refusal(this, 'front', p); if (never) return no(never);
    if (p.rel < this.trustFor('front', p)) return no(`${p.first} needs to trust you more.`);
    if (p.favors < 1) return no(`${p.first} doesn't owe you a favor yet.`);
    if (this.state.dirty < cost) return no(`You need ${money(cost)} in cash.`);
    this.state.dirty -= cost; p.favors--; this.claim(b, 'front');
    return ok(`${this.lotName(b.lot)} is your front. Ask ${p.first} about growing into the next corner.`);
  }
  buyOut(b: Biz): Result {
    const p = this.state.people[b.owner], cost = this.buyValue(b);
    if (b.faction > 0 || b.status === 'owned') return no("It's not for sale.");
    const never = b.status !== 'shut' && refusal(this, 'sellup', p); if (never) return no(never);
    if (p.rel < this.trustFor('sellup', p) && b.status !== 'shut') return no(`${p.first} won't sell to you yet.`);
    if (this.state.bank < cost) return no(`You need ${money(cost)} in the bank. Cash won't do.`);
    this.state.bank -= cost; this.claim(b, 'owned');
    return ok(`The deed to ${this.lotName(b.lot)} is yours.`);
  }
  private claim(b: Biz, status: 'front' | 'owned') {
    const from = b.faction, paying = b.protect; b.status = status; b.faction = 0; b.since = this.state.day; b.protect = false; b.closedUntil = 0;
    const v = this.state.influence[this.lot(b).corner]; v[0] = Math.max(v[0], 3); opened(this, b, paying); onClaim(this, b, from);
  }
  /** A shopkeeper hands their business over, to settle what they owe. */
  signOver(b: Biz, status: 'front' | 'owned') { this.claim(b, status); }
  /** Seize a rival front once its guards are down. */
  takeOver(b: Biz): Result {
    const g = b.faction;
    if (g === -1 || g === 0) return no('Nothing to take.');
    this.claim(b, 'front'); this.bump('takeovers');
    this.state.influence[this.lot(b).corner][g] *= 0.3;
    this.state.hostility[g] = clamp(this.state.hostility[g] + 30, 0, 100);
    this.crime(this.district(b.lot), 15);
    return ok(`${this.lotName(b.lot)} answers to you now. The ${this.factionName(g)} won't forget it.`);
  }
  askProtection(b: Biz): Result {
    const p = this.state.people[b.owner], was = groundOf(this, b);
    if (was && !b.protect) return askOnTheirGround(this, b, p, was);
    if (this.control(this.lot(b).corner) !== 0) return no("This isn't your corner yet.");
    const never = refusal(this, 'protect', p); if (never) { refused(this, b); return no(never); }
    if (p.rel < this.trustFor('protect', p)) { refused(this, b); return no(`${p.first} tells you to get lost.`); }
    return agreed(this, b);
  }
  /** What a place pays in protection each day. */
  protection(b: Biz) { return Math.round(PROTECTION * this.bend('protection', this.state.people[b.owner], b.lot)); }
  private spreadInfluence() {
    const { city, state } = this, target = city.corners.map(() => [0, 0, 0, 0, 0]);
    for (const b of state.biz) {
      if (b.faction < 0 || b.status === 'shut' || this.offline(b)) continue;
      const c = city.corners[this.lot(b).corner]; if (c.roads) continue; // out in the county there is no turf to hold
      const w = this.kind(b) === 'home' ? 3 : b.status === 'owned' ? 9 : 7;
      target[c.id][b.faction] += w;
      for (const n of c.adj) target[n][b.faction] += w * 0.55;
    }
    onTurf(this, target);
    state.influence.forEach((v, i) => { for (const f of [0, ...GANGS]) v[f] += (target[i][f] - v[f]) * 0.4; });
  }

  // ---------- money ----------
  /** What the bank takes in a day without asking. Less once federal agents read its reports. */
  depositCap() { return Math.round((stageOf(this) >= 2 ? DEPOSIT_CAP / 2 : DEPOSIT_CAP) * this.bend('deposit')); }
  deposit(n: number): Result {
    n = Math.min(n, this.state.dirty, this.depositCap() - this.state.deposited);
    if (n < 1) return no(this.state.dirty < 1 ? 'No cash to deposit.' : "That's the limit for today. Any more and they file a report.");
    this.state.dirty -= n; this.state.bank += n; this.state.deposited += n;
    return ok(`Deposited ${money(n)}.`);
  }
  withdraw(n: number): Result {
    n = Math.min(n, this.state.bank);
    if (n < 1) return no('The account is empty.');
    this.state.bank -= n; this.state.dirty += n;
    return ok(`Withdrew ${money(n)}.`);
  }
  washRoom(b: Biz) { return BIZ[this.kind(b)].launder * 2 * this.bend('launder', undefined, b.lot) - b.wash; }
  launder(b: Biz, n: number): Result {
    if (this.washRoom(b) < 1) return no('The books here are full.');
    n = Math.floor(Math.min(n, washable(this, b), this.washRoom(b)));
    if (n < 1) return no('No cash here to put through them.');
    b.wash += payFrom(this, b.lot, n);
    return ok(`${money(n)} is going through the books.`);
  }

  // ---------- goods, crates and rooms ----------
  /** What you can hand over right now: pockets, the crate in your arms, and what is on the hand truck you push. */
  carrying(k: Item) { return this.state.bag[k] + inTheOpen(this).reduce((n, c) => n + (c.item === k ? c.n : 0), 0); }
  /** How many more of these the pockets take. Jewelry never runs out of room. An older save can start a few over, with no room. */
  pocketCap() { return POCKET + bagBonus(this).pocket; }
  pocketRoom(k: Item) { return isJewelry(k) ? Infinity : Math.max(0, this.pocketCap() - this.pocketUsed()); }
  pocketUsed() { return ITEM_KEYS.reduce((n, k) => n + (isJewelry(k) ? 0 : this.state.bag[k]), 0); }
  /** Discards `n` units (or the whole stack) of an unwanted item from the player's pockets to free space. */
  dumpPocket(k: Item, n = 1): Result {
    const have = this.state.bag[k] ?? 0;
    if (have < 1) return no('Nothing there to dump.');
    const drop = Math.max(1, Math.min(have, Math.floor(n)));
    this.state.bag[k] = have - drop;
    return ok(`Dumped ${drop === have && drop > 1 ? `all ${drop}` : drop} ${ITEMS[k].name.toLowerCase()}.`);
  }
  /** Says how full, since the limit counts things and not kinds of thing. */
  private pocketsFull(): Result { return no(`Your pockets are full: ${this.pocketUsed()} of ${POCKET} things.`); }
  spend(k: Item, n: number) {
    const h = this.state.hand;
    if (h?.item === k) { const a = Math.min(h.n, n); h.n -= a; n -= a; if (!h.n) this.state.hand = null; }
    n = spendLoad(this, k, n);
    this.state.bag[k] -= n;
  }
  /** Into your hands, or onto the floor when they are full. A hand truck you push takes it first, and so does one parked close by when you are shopping. True if one did. */
  give(c: Held, at: { x: number; y: number; z: number }, shopping = false): boolean {
    const t = handy(this, c, at, shopping); if (t) return board(this, t, c);
    if (!pushed(this) && !this.state.hand) this.state.hand = { item: c.item, furn: c.furn, n: c.n, ...(c.av && { av: true }), ...(c.subs && { subs: c.subs }), ...(c.tier && { tier: c.tier }), ...(c.covered && { covered: true }) };
    else this.state.crates.push({ id: this.state.nextId++, item: c.item, furn: c.furn, n: c.n, ...(c.av && { av: true }), ...(c.subs && { subs: c.subs }), ...(c.tier && { tier: c.tier }), ...(c.covered && { covered: true }), ...at });
    return false;
  }
  pickUp(id: number): Result {
    const s = this.state, i = s.crates.findIndex(c => c.id === id);
    if (i < 0) return no('Gone.');
    const c = s.crates[i], full = handsFull(this, c); if (full) return no(full);
    s.crates.splice(i, 1); s.hand = { item: c.item, furn: c.furn, n: c.n, ...(c.av && { av: true }), ...(c.subs && { subs: c.subs }), ...(c.better && { better: true }), ...(c.tier && { tier: c.tier }), ...(c.covered && { covered: true }) };
    const name = this.heldName(s.hand); settleHand(this, { x: c.x, y: c.y, z: c.z, yaw: s.at?.yaw ?? 0 }); return ok(name);
  }
  drop(at: { x: number; y: number; z: number }): Crate | null {
    const h = this.state.hand; if (!h) return null;
    const c = { id: this.state.nextId++, item: h.item, furn: h.furn, n: h.n, ...(h.av && { av: true }), ...(h.subs && { subs: h.subs }), ...(h.better && { better: true }), ...(h.tier && { tier: h.tier }), ...(h.covered && { covered: true }), ...at };
    this.state.crates.push(c); this.state.hand = null;
    // Old litter goes to make room, but never money.
    if (this.state.crates.length > 80) this.state.crates.splice(Math.max(0, this.state.crates.findIndex(q => q.item !== 'cash' && q.on === undefined)), 1);
    return c;
  }
  /** Drapes a crate cover (tarp) over the crate in your hands or uncovered crates on your hand truck. */
  coverCarried(): Result {
    const s = this.state;
    if ((s.bag.tarp ?? 0) < 1) return no('You need a crate cover (sold at corner stores and garden supply).');
    if (s.hand && s.hand.item && !s.hand.covered) {
      s.bag.tarp--; s.hand.covered = true;
      return ok('Draped a cover over the crate. Police are far less likely to spot what is inside.');
    }
    const t = pushed(this);
    if (t) {
      const target = s.crates.find(c => c.on === t.id && c.item && !c.covered);
      if (target) {
        s.bag.tarp--; target.covered = true;
        return ok('Draped a cover over a crate on your hand truck.');
      }
    }
    return no('Hold an uncovered crate or push one on a hand truck first.');
  }
  heldName(h: Held) { return h.furn ? `${h.better ? `Improved ${techLabel(h.furn, h.tier).toLowerCase()}` : techLabel(h.furn, h.tier)} (boxed)` : h.item === 'cash' ? `${money(h.n)} in a duffel bag` : isSalvage(h.item) ? `${ITEMS[h.item!].name}, about ${money(h.n)}` : `${h.covered ? 'Covered ' : ''}${h.n} ${ITEMS[h.item!].name.toLowerCase()}`; }
  /** Move small goods from the crate in your hands into your pockets. */
  pocketHeld(): Result {
    const h = this.state.hand;
    if (h?.item === 'cash') return pocketCash(this);
    if (h?.item === 'brick') return no('Brick is cut into chips at a cutting table.');
    if (!h?.item || !ITEMS[h.item].pocket) return no("That won't fit in your pockets.");
    const n = Math.min(h.n, this.pocketRoom(h.item!));
    if (n < 1) return this.pocketsFull();
    this.state.bag[h.item] += n; h.n -= n; if (!h.n) this.state.hand = null;
    return ok(`Pocketed ${n}.`);
  }
  eat(): Result {
    if (this.carrying('snacks') < 1) return no('Nothing to eat.');
    this.spend('snacks', 1); this.state.health = Math.min(100, this.state.health + 12); perk(this, ENERGY.snack, 0.3);
    return ok('That helps.');
  }
  furnIn(lot: number) { return this.state.furn.filter(f => f.lot === lot); }
  has(lot: number, kind: FurnKind) { return this.state.furn.some(f => f.lot === lot && f.kind === kind); }
  storeRoom(b: Biz) { return Math.floor(this.state.furn.reduce((n, f) => n + (f.lot === b.lot && FURN[f.kind].stores ? Math.round(FURN[f.kind].stores! * tierCapacity(f.kind, f.tier)) : 0), 0) * rackRoom(this, b.lot)) - ITEM_KEYS.reduce((n, k) => n + b.store[k], 0); }
  /** Can this piece stand here? Rooms have walls, a counter and other furniture. */
  fits(lotId: number, kind: FurnKind, u: number, v: number, rot: number, ignore = -1): boolean {
    const b = this.bizAt(lotId);
    if (!b || b.status !== 'owned' || lockedOut(this, lotId)) return false;
    if (isDepot(this, lotId) && (FURN[kind].recipe || FURN[kind].runs || FURN[kind].game || FURN[kind].club)) return false;
    const size = (k: FurnKind, r: number) => (r % 2 ? [FURN[k].d, FURN[k].w] : [FURN[k].w, FURN[k].d]), [w, d] = size(kind, rot);
    if (!floorFree(this.city, lotId, { u0: u - w / 2, u1: u + w / 2, v0: v - d / 2, v1: v + d / 2 }) || onCar(this, lotId, kind, u, v, rot)) return false;
    return this.state.furn.every(f => {
      if (f.lot !== lotId || f.id === ignore) return true;
      if (kind === 'vent' && f.kind === 'still' && sameSpot(f, u, v)) return true;
      const [fw, fd] = size(f.kind, f.rot);
      return Math.abs(f.u - u) >= (fw + w) / 2 - 0.01 || Math.abs(f.v - v) >= (fd + d) / 2 - 0.01;
    });
  }
  place(lot: number, u: number, v: number, rot: number): Result {
    const h = this.state.hand;
    if (!h?.furn) return no('Nothing to place.');
    if (!this.fits(lot, h.furn, u, v, rot)) return no("It won't fit there.");
    if (powerShort(this, lot, h.furn, h.tier)) return no(`Not enough power here. It takes ${drawOf(h.furn, h.tier)} kW and ${powerFree(this, lot)} is free.`);
    this.state.furn.push({ id: this.state.nextId++, kind: h.furn, lot, u, v, rot, load: {}, left: 0, done: 0, ...(h.av && { av: true }), ...(h.subs && { subs: h.subs }), ...(h.better ? { better: true } : {}), ...(h.tier ? { tier: h.tier } : {}) });
    this.state.hand = null; this.bump('placed');
    return ok(`${techLabel(h.furn, h.tier)} placed.`);
  }
  /** Box a placed piece back up so it can be moved. */
  unplace(id: number): Result {
    const s = this.state, f = s.furn.find(x => x.id === id);
    if (!f) return no('Gone.');
    const full = handsFull(this, { furn: f.kind }); if (full) return no(full);
    if (f.left > 0 || f.done > 0) return no('Empty it first.');
    if (lastTable(this, f)) return no('Take the money out of the bank first.');
    if (f.kind === 'safe' && (safeCash(this, f.lot) > Math.round((safeUnits(this, f.lot) - tierCapacity('safe', f.tier)) * CASH.safe) || safeGoods(this, f.lot) > Math.round((safeUnits(this, f.lot) - tierCapacity('safe', f.tier)) * CASH.safeGoods))) return no('Empty the safe first.');
    if (inWork(this, f)) return no('It is being rebuilt. Wait until it is done, or call it off at the workbench.');
    // A club bar's stock can't be taken off it like a rack's, so say where the button is.
    if (this.storeRoom(this.bizAt(f.lot)!) < Math.ceil(Math.round((FURN[f.kind].stores ?? 0) * tierCapacity(f.kind, f.tier)) * rackRoom(this, f.lot))) return no(f.kind === 'clubbar' ? 'The bar is still stocked. Run the club and choose Take the stock out first.' : 'Clear some stock off the racks first.');
    s.furn = s.furn.filter(x => x !== f); s.hand = { item: null, furn: f.kind, n: 1, ...(f.av && { av: true }), ...(f.subs && { subs: f.subs }), ...(f.better && { better: true }), ...(f.tier && { tier: f.tier }) };
    settleHand(this); return ok(`${techLabel(f.kind, f.tier)} boxed up.`);
  }
  /** Put what you are holding into a machine or onto a rack. */
  load(f: Furn): Result {
    const b = this.bizAt(f.lot)!, h = this.state.hand, r = FURN[f.kind].recipe;
    if (r && dark(this, f.lot)) return no('There is no power. Pay what is owed on this place.');
    if (f.kind === 'safe') return lockGoods(this, f.lot);
    if (FURN[f.kind].stores) {
      if (h?.item === 'cash') return no('Cash does not go on racks. Set the duffel down, or lock it in a safe.');
      let n = 0;
      const put = (k: Item, want: number) => { const a = Math.max(0, Math.min(want, this.storeRoom(b))); b.store[k] += a; n += a; return a; };
      if (h?.item && h.item !== 'parcel') { h.n -= put(h.item, h.n); if (!h.n) this.state.hand = null; }
      else if (!h) return this.emptyPockets(b);
      return n ? ok(`Stored ${n}.`) : no(h ? 'No room left on the racks.' : 'Nothing to store.');
    }
    if (!r) return no('Nothing happens.');
    let moved = 0;
    for (const k of Object.keys(r.needs) as Item[]) {
      const a = Math.min(this.carrying(k), this.loadCap(f, k) - (f.load[k] ?? 0));
      if (a > 0) {
        this.spend(k, a); f.load[k] = (f.load[k] ?? 0) + a; moved += a;
        if (f.kind === 'planter' && k === 'soil') { delete f.spentSoil; delete f.roughSoil; }
        if (f.kind === 'planter' && k === 'water') { delete f.tapStart; const room = this.pocketRoom('empties'); if (room > 0) this.state.bag.empties += Math.min(a, room); }
      }
    }
    // Planters also accept free yard dirt (in place of potting soil) and tap water (in place of bottled water).
    if (f.kind === 'planter') {
      const needSoil = this.loadCap(f, 'soil') - (f.load.soil ?? 0);
      if (needSoil > 0 && this.carrying('yarddirt') > 0) {
        const a = Math.min(this.carrying('yarddirt'), needSoil);
        this.spend('yarddirt', a); f.load.soil = (f.load.soil ?? 0) + a; moved += a;
        f.roughSoil = true; delete f.spentSoil;
      }
      const needWater = this.loadCap(f, 'water') - (f.load.water ?? 0);
      if (needWater > 0 && this.carrying('tapwater') > 0) {
        const a = Math.min(this.carrying('tapwater'), needWater);
        this.spend('tapwater', a); f.load.water = (f.load.water ?? 0) + a; moved += a;
        f.tapStart = true;
      }
    }
    // What it takes instead goes in only when it is in hand, or there is none of the usual to put in.
    const alt = r.alt;
    if (alt && (h?.item === alt.take || !moved)) {
      const a = Math.min(this.carrying(alt.take), this.loadCap(f, Object.keys(r.needs)[0] as Item) - (f.load[alt.take] ?? 0));
      if (a > 0) { this.spend(alt.take, a); f.load[alt.take] = (f.load[alt.take] ?? 0) + a; moved += a; }
    }
    if (!moved) return no(`Needs ${(Object.keys(r.needs) as Item[]).map(k => `${r.needs[k]} ${ITEMS[k].name.toLowerCase()}`).join(' and ')}.`);
    this.work(f, 0);
    if (f.kind !== 'planter' || f.left > 0) this.bump('started');
    const lack = (Object.keys(r.needs) as Item[]).filter(k => (f.load[k] ?? 0) < r.needs[k]!);
    if (f.left <= 0 && alt && f.load[alt.take]) return ok(`Loaded. It needs ${r.needs[lack[0]]} ${ITEMS[alt.take].name.toLowerCase()} for a batch.`);
    return ok(f.left > 0 ? `${r.verb}. Ready in ${Math.ceil(f.left)} hours.` : `Loaded. It still needs ${lack.map(k => ITEMS[k].name.toLowerCase()).join(' and ')}.`);
  }
  /** Puts everything that is stored out of your pockets onto the racks, whatever is in your hands. */
  emptyPockets(b: Biz): Result {
    let n = 0, left = 0;
    for (const k of ITEM_KEYS.filter(stowed)) { const a = Math.max(0, Math.min(this.state.bag[k], this.storeRoom(b))); b.store[k] += a; this.state.bag[k] -= a; n += a; left += this.state.bag[k]; }
    return n ? ok(left ? `Stored ${n}. ${left} stayed in your pockets, the racks are full.` : `Stored ${n}.`) : no(left ? 'No room left on the racks.' : 'Nothing to store.');
  }
  /** The most of one supply a machine holds. */
  loadCap(f: Furn, k: Item) { return k === 'dtgink' ? INK_TANK : FURN[f.kind].recipe!.needs[k]! * 3; }
  /** `trim` is how well a harvest was trimmed, 0 to 1. */
  collect(f: Furn, at: { x: number; y: number; z: number }, trim = 0): Result {
    const r = FURN[f.kind].recipe;
    if (!r || !f.done) return no('Nothing ready.');
    if (trim) { const more = trimmed(f, trim), main = (Object.keys(r.out) as Item[])[0]; f.extra = (f.extra ?? 0) + more; if (main) noteMade(this, f.lot, { [main]: more }); }
    const cash = cashOf(f), got: string[] = [], out = yieldOf(f);
    for (const k of Object.keys(out) as Item[]) {
      let n = out[k]!; const a = ITEMS[k].pocket ? Math.max(0, Math.min(n, this.pocketRoom(k))) : 0;
      this.state.bag[k] += a; got.push(`${n} ${ITEMS[k].name.toLowerCase()}`); n -= a;
      while (n > 0) { const c = Math.min(n, ITEMS[k].crate); this.give({ item: k, furn: null, n: c }, at); n -= c; }
    }
    if (cash) { this.state.dirty += cash; got.push(money(cash)); }
    if (f.kind === 'planter') { this.bump('picked'); f.spentSoil = true; delete f.roughSoil; }
    f.done = 0; f.extra = 0; delete f.shake; this.work(f, 0);
    return ok(`Collected ${got.join(' and ')}.`);
  }
  takeFromStore(b: Biz, k: Item, at: { x: number; y: number; z: number }): Result {
    const n = Math.min(b.store[k], ITEMS[k].crate);
    if (n < 1) return no('None left.');
    const full = handsFull(this); if (full) return no(full);
    b.store[k] -= n; this.give({ item: k, furn: null, n }, at);
    return ok(`Took ${n} ${ITEMS[k].name.toLowerCase()}.`);
  }
  /** Sets everything on a place's racks and bar down as crates, leaving your hands free. */
  crateStock(b: Biz, at: { x: number; y: number; z: number }): Result {
    let crates = 0;
    for (const k of ITEM_KEYS) while (b.store[k] > 0) {
      const n = Math.min(b.store[k], ITEMS[k].crate);
      b.store[k] -= n; this.state.crates.push({ id: this.state.nextId++, item: k, furn: null, n, ...at }); crates++;
    }
    return crates ? ok(`Set down ${crates} ${crates === 1 ? 'crate' : 'crates'}.`) : no('Nothing in stock.');
  }
  /** Take a few small goods off the racks straight into your pockets, without lifting the crate. */
  pocketFromStore(b: Biz, k: Item, want: number): Result {
    if (!ITEMS[k].pocket) return no("That won't fit in your pockets.");
    if (b.store[k] < 1) return no('None left.');
    const n = Math.min(want, b.store[k], this.pocketRoom(k));
    if (n < 1) return this.pocketsFull();
    b.store[k] -= n; this.state.bag[k] += n;
    return ok(`Pocketed ${n} ${ITEMS[k].name.toLowerCase()}.`);
  }
  /** Puts a few small goods of one kind from your pockets onto the racks. */
  storeFromPocket(b: Biz, k: Item, want: number): Result {
    if (this.state.bag[k] < 1) return no('None in your pockets.');
    const n = Math.min(want, this.state.bag[k], this.storeRoom(b));
    if (n < 1) return no('No room left on the racks.');
    this.state.bag[k] -= n; b.store[k] += n;
    return ok(`Stored ${n} ${ITEMS[k].name.toLowerCase()}.`);
  }
  private clicksFull(f: Furn) { return !!FURN[f.kind].recipe?.clicks && this.state.online.clicks >= ONLINE.clickCap; }
  private work(f: Furn, h: number) {
    const r = FURN[f.kind].recipe; if (!r || !hooked(this, f) || dark(this, f.lot)) return;
    if (f.left > 0) {
      f.left -= progress(this, f, h) * skillPace(this, f.kind) * workPace(this, f.lot) * (r.clicks ? 1 : tierOutput(f.kind, f.tier));
      if (f.left <= 1e-6 && r.clicks) { f.left = 0; const n = Math.round(r.clicks * betterBy(this, f) * tierOutput('phonewall', f.tier)); this.state.online.clicks += n; noteMade(this, f.lot, {}, 0, n); }
      else if (f.left <= 1e-6) {
        const had = yieldOf(f), cash = cashOf(f), extra = f.extra ?? 0;
        f.left = 0; f.done++; const rough = firstJar(this, f), spoiled = finishBatch(f); if (spoiled) this.bump('weedSpoiled', spoiled); batchDone(this, f);
        // Everything a dry batch gives, extras and all, comes out dry.
        if (f.dry) { delete f.dry; f.shake = (f.shake ?? 0) + Math.max(0, Object.values(r.out).reduce((a, n) => a + n, 0) + (f.extra ?? 0) - extra); }
        const got = yieldOf(f); for (const k of Object.keys(got) as Item[]) got[k]! -= had[k] ?? 0;
        noteMade(this, f.lot, got, cashOf(f) - cash);
        if (f.kind === 'still') shareOut(this, f.lot, got.hooch ?? 0);
        const wrong = finishRisk(this, f); delete f.flaw;
        if (wrong || rough) this.say(wrong || rough, 'bad'); else this.say(`${FURN[f.kind].name} is done at ${this.lotName(f.lot)}`, 'good');
      }
    }
    // Machines stop when three batches are waiting to be emptied.
    const full = (Object.keys(r.needs) as Item[]).every(k => (f.load[k] ?? 0) >= r.needs[k]!), dry = !full && !!r.alt && (f.load[r.alt.take] ?? 0) >= Object.values(r.needs)[0]!;
    if (f.left <= 0 && f.done < 3 && !this.clicksFull(f) && (full || dry)) {
      if (f.kind === 'press') f.flaw = inkFlaw(f.load.dtgink ?? 0);
      if (dry) { f.load[r.alt!.take]! -= Object.values(r.needs)[0]!; f.dry = true; }
      else { delete f.dry; for (const k of Object.keys(r.needs) as Item[]) f.load[k]! -= r.needs[k]!; batchStarted(this, f); }
      const b = this.bizAt(f.lot);
      f.left = r.hours / (b && BIZ[this.kind(b)].works === f.kind ? TRADE_PACE : 1);
      if (f.kind === 'planter') {
        sow(f);
        if (f.roughSoil) f.hurt = Math.min(GROW.ruined, (f.hurt ?? 0) + GROW.yardDirtHurt);
        if (f.tapStart) { f.wet = GROW.tapSoak; tapWaterPlant(f); delete f.tapStart; }
        this.bump('sown');
      }
    }
  }
  orderPrice(furn: FurnKind, tier?: TechTier) { return tierPrice(furn, tier); }
  /** Ordered on the computer, flown in by courier drone. */
  order(furn: FurnKind, lot: number, tier?: TechTier): Result {
    if (lockedOut(this, lot)) return no('That place is chained up.');
    const t = isTieredTech(furn) && tier && tier !== 2 ? tier : undefined;
    const stock = onlineOutOfStock(this.state.seed, this.state.day, furn, t);
    if (stock.out) return no(`${techLabel(furn, t)} is temporarily out of stock online (back day ${stock.backDay}).`);
    const cost = tierPrice(furn, t);
    if (this.state.bank < cost) return no(`You need ${money(cost)} in the bank.`);
    if (this.state.orders.length >= 4) return no('Four deliveries are already on the way.');
    this.state.bank -= cost; this.bump('paidGear', cost); this.state.orders.push({ furn, lot, eta: 1, ...(t ? { tier: t } : {}) });
    return ok(`${techLabel(furn, t)} is on its way to ${this.lotName(lot)}.`);
  }
  /** Warehouses are priced by their floor space, since they come in every size. */
  unitCost(lot: number) { const u = unitOf(this.city, lot)!, { kind } = u, size = kind === 'warehouse' ? Math.min(2, Math.max(0.45, this.space(lot) / 110)) : 1; return Math.round(Math.round((specOf(u).cost * size) / 50) * 50 * this.bend('property', undefined, lot)); }
  /** Floor space of a place, in square metres. */
  space(lot: number) { return Math.round(roomsOf(this.city, lot).reduce((n, r) => n + (r.u1 - r.u0) * (r.v1 - r.v0), 0)); }
  /** Any unit in any building can become another place to fill. Clean money only. */
  buyFlat(lot: number, free = false): Result {
    if (unitOf(this.city, lot)?.kind === 'storage') return no('Units here are rented by the month, at the desk.');
    if (this.bizByLot.has(lot) || flatAt(this, lot)) return no('Already yours.');
    if (lot === fieldOffice(this) || isHideout(this, lot)) return no('That one is taken.');
    const firm = tenantOf(this.city, lot); if (firm) return no(`${firm.name} rents that one.`);
    const cost = free ? 0 : this.unitCost(lot);
    if (this.state.bank < cost) return no(`You need ${money(cost)} in the bank.`);
    this.state.bank -= cost;
    const b: Biz = { lot, owner: -1, status: 'owned', faction: 0, since: this.state.day, demand: {}, tier: 'standard', tierUntil: 0, goodwillDay: -1, goodwill: 0, dealDay: -1, chopDay: -1, protect: false, store: emptyBag(), stock: {}, till: 0, wash: 0, closedUntil: 0 };
    this.state.biz.push(b); this.bizByLot.set(lot, b);
    const c = this.lot(b).corner;
    if (!this.city.corners[c].roads) this.state.influence[c][0] = Math.max(this.state.influence[c][0], 3);
    return ok('The keys are yours. Fill it however you like.');
  }
  /** A rented place going back to its landlord, see lease.ts. */
  removePlace(lot: number) { this.state.biz = this.state.biz.filter(b => b.lot !== lot); this.bizByLot.delete(lot); }
  buyDrone(): Result {
    if (this.state.drone) return no('You already have one.');
    if (this.state.bank < DRONE_COST) return no(`You need ${money(DRONE_COST)} in the bank.`);
    this.state.bank -= DRONE_COST; this.state.drone = true;
    return ok('Drone bought. Press F to fly it.');
  }

  // ---------- jobs ----------
  jobFrom(p: Person) { return this.state.jobs.find(j => j.giver === p.id && !j.done); }
  /** The job somebody has for the player, or why they have none. Nothing is taken yet, and asking again gets the same one. */
  workFrom(p: Person): Job | string {
    if (p.rel < -8) return `${p.first} has nothing for you.`;
    if (this.jobFrom(p)) return 'You already have a job from them.';
    if (this.state.jobs.length >= 5) return 'Finish what you started first.';
        // Seeded by who is asked and the day, so that turning a job down is no way to shop for a better one.
    const rng = new Rng(Math.imul(this.state.seed ^ Math.imul(p.id + 5, 0x9e3779b1), 31) + this.state.day * 7919 + this.state.nextJob * 977);
    // Somebody who keeps it clean only asks for legal jobs (fetch, errand, tab, scout, fix, pest).
    const clean = keepsClean(this, p);
    const hasShop = p.job === 'owner' && !!this.bizAt(p.lot);
    const hasPests = hasShop && !!pestsAt(this, p.lot);
    const kind = clean
      ? rng.weighted<Job['kind']>([['fetch', 4], ['errand', 3], ['tab', 2], ['scout', 2], ['fix', hasShop ? 4 : 0], ['pest', hasPests ? 4 : 0]])
      : rng.weighted<Job['kind']>([['deliver', 4], ['collect', needsCollector(this, p) ? 7 : 3], ['fetch', 3], ['errand', 3], ['tab', 2], ['warn', 3], ['scout', 3], ['fix', hasShop ? 3 : 0], ['pest', hasPests ? 3 : 0]]);
    // A debt can be taken out of a place that has gone under; everything else needs somebody there.
    const others = this.state.biz.filter(b => b.faction === -1 && b.owner >= 0 && b.owner !== p.id && (b.status !== 'shut' || kind === 'collect') && this.kind(b) !== 'bank' && this.kind(b) !== 'home');
    const here = lotPoint(this.city.lots[lotOf(p.lot)], 0);
    const near = others.sort((a, b) => {
      const q = lotPoint(this.lot(a), 0), r = lotPoint(this.lot(b), 0);
      return dist2(q.x, q.z, here.x, here.z) - dist2(r.x, r.z, here.x, here.z);
    }).slice(2, 16);
    if (!near.length && kind !== 'fix' && kind !== 'pest') return `${p.first} has nothing for you.`;
    const target = near.length ? rng.pick(near) : this.bizAt(p.lot)!;
    const item = rng.pick((['soil', 'snacks', 'paper', 'weed', 'discs', 'sugar'] as Item[]).filter(k => !clean || !ITEMS[k].illegal)), n = item === 'soil' || item === 'paper' ? 2 : 8;
    const tabAmt = kind === 'tab' ? rng.pick([60, 80, 100, 120]) : 0;
    const fault = kind === 'fix' ? rng.pick(shopFaultPool(this.kind(this.bizAt(p.lot)!))) : undefined;
    const sev = kind === 'fix' ? rng.weighted<1 | 2 | 3>([[1, 5], [2, 4], [3, p.rel >= 10 ? 3 : 1]]) : undefined;
    const j: Job = {
      id: this.state.nextJob, giver: p.id, kind,
      target: kind === 'fetch' || kind === 'fix' || kind === 'pest' ? p.lot : target.lot,
      item: kind === 'deliver' || kind === 'errand' ? 'parcel' : kind === 'pest' ? 'bugspray' : item,
      n: kind === 'deliver' || kind === 'errand' || kind === 'pest' ? 1 : kind === 'tab' ? tabAmt : kind === 'warn' || kind === 'scout' || kind === 'fix' ? 0 : n,
      ...(fault ? { fault, sev } : {}),
      pay: 0, due: this.now() + JOB.hours, done: false,
    };
    const basePay = kind === 'fetch' ? n * ITEMS[item].price + 60
      : kind === 'collect' ? 110
      : kind === 'deliver' ? 80
      : kind === 'errand' ? 95
      : kind === 'tab' ? tabAmt + 80
      : kind === 'warn' ? 130
      : kind === 'pest' ? Math.round(45 + 25 * (this.state.wealth[this.district(p.lot)] ?? 1))
      : kind === 'fix' ? repairPay(sev ?? 1)
      : 105; // scout
    j.pay = Math.round(basePay * this.bend('job', p, p.lot));
    if (kind === 'collect') riskPay(this, j);
    return j;
  }
  /** Say yes to it. */
  askForWork(p: Person): Result {
    const j = this.workFrom(p); if (typeof j === 'string') return no(j);
    this.state.nextJob++; if (j.kind === 'deliver') this.state.bag.parcel++;
    this.state.jobs.push(j);
    return ok(this.jobText(j));
  }
  jobText(j: Job) {
    const g = this.state.people[j.giver], at = this.directions(j.target), name = this.lotName(j.target), where = addressOf(this.city, lotOf(j.target)).text;
    if (j.kind === 'deliver') return `Take a parcel to ${at}`;
    if (j.kind === 'collect') return `Collect the ${money(owedOf(j))} ${name} owes ${g.first}${name.includes(where) ? '' : `, at ${where}`}${this.bizAt(j.target)?.status === 'shut' ? '. It has closed down, so take it out in valuables' : ''}${cornerNote(this, j)}`;
    if (j.kind === 'errand') return j.got ? `Bring the parcel back to ${g.first}` : `Pick up ${g.first}'s parcel from ${at}`;
    if (j.kind === 'tab') return `Cover ${g.first}'s ${money(j.n)} tab at ${at}`;
    if (j.kind === 'warn') return `Deliver a warning for ${g.first} at ${at}`;
    if (j.kind === 'scout') return j.got ? `Report back to ${g.first} about ${name}` : `Size up ${at} for ${g.first}`;
    if (j.kind === 'pest') return `Clear the pests out of ${name}`;
    if (j.kind === 'fix') return `Fix ${REPAIR_NAMES[j.fault ?? 'fuses'].toLowerCase()} at ${name} (${severityLabel(j.sev ?? 1)})`;
    return `Bring ${j.n} ${ITEMS[j.item].name.toLowerCase()} to ${g.first}`;
  }
  /** Load what you're holding into the car you last drove. */
  toTrunk(): Result {
    if (!this.state.hand) return no('Nothing in your hands.');
    if (this.state.trunk.length + (this.state.x.arms.trunk?.length ?? 0) >= 8) return no('The trunk is full.');
    this.state.trunk.push(this.state.hand); this.state.hand = null;
    return ok('In the trunk.');
  }
  fromTrunk(i: number): Result {
    const c = this.state.trunk[i]; if (!c) return no('Empty.');
    const full = handsFull(this, c); if (full) return no(full);
    this.state.trunk.splice(i, 1); this.state.hand = c; settleHand(this);
    return ok(this.heldName(c));
  }
  /** Midpoint step for two-leg jobs: picking up a parcel (errand) or dynamically sizing up a shop (scout). */
  stepJob(j: Job, scoutMethod: 'chat' | 'locks' | 'traffic' = 'chat'): Result {
    if (j.done || j.got) return no('Already handled.');
    const g = this.state.people[j.giver];
    if (j.kind === 'errand') {
      j.got = 1;
      this.state.bag.parcel++;
      return ok(`Picked up ${g.first}'s parcel. Bring it back to ${this.lotName(g.lot)}.`);
    }
    if (j.kind === 'scout') {
      const b = this.bizAt(j.target), d = this.district(j.target), heat = Math.round(this.state.heat[d] ?? 0);
      const cams = this.state.furn.filter(f => f.lot === j.target && f.kind === 'camera').length;
      const guards = b ? this.guards(b).length : 0;
      const owner = b && b.owner >= 0 ? this.state.people[b.owner] : null;
      j.got = 1;
      j.scoutMethod = scoutMethod;
      if (scoutMethod === 'locks') {
        const spotted = heat >= 30 && new Rng(hashSeed(`scout:${this.state.seed}:${j.id}:${this.state.day}`)).chance(0.25);
        j.scoutBonus = 35;
        j.scoutNote = `${cams ? `${cams} camera(s)` : 'no cameras'}, ${guards ? `${guards} guard(s)` : 'unguarded'} & back-door lock checked`;
        if (spotted && owner) {
          this.feel(owner, -2, 'Caught you checking their locks');
          return ok(`Scoped the back door & locks (${j.scoutNote}), though ${owner.first} gave you a suspicious look (-2 trust). Head back to ${g.first} (+${money(35)} bonus).`);
        }
        return ok(`Scoped the back door & locks cleanly (${j.scoutNote}). Report back to ${g.first} for +${money(35)} bonus pay.`);
      }
      if (scoutMethod === 'traffic') {
        const hasCam = (this.state.x.street?.loot ?? []).some(x => x.kind === 'camera');
        j.scoutBonus = hasCam ? 25 : 15;
        const turf = b && b.faction > 0 ? `controlled by ${this.factionName(b.faction)}` : b?.protect ? 'paying protection' : 'independent';
        j.scoutNote = `${turf}, district heat ${heat}`;
        return ok(`Timed foot traffic & patrols${hasCam ? ' (snapped a discreet photo)' : ''}: ${j.scoutNote}. Report back to ${g.first} (+${money(j.scoutBonus)} bonus).`);
      }
      // 'chat' — smooth casual cover
      j.scoutBonus = 0;
      j.scoutNote = `${cams ? 'has cameras' : 'no cameras'}, counter layout mapped`;
      if (owner) this.feel(owner, 1, 'Friendly chat at the counter');
      return ok(`Chatted casually at ${this.lotName(j.target)} (${j.scoutNote}${owner ? `, +1 trust with ${owner.first}` : ''}). Report back to ${g.first}.`);
    }
    return no('Nothing to do here.');
  }
  finishJob(j: Job): Result {
    const g = this.state.people[j.giver];
    if (j.kind === 'deliver' || j.kind === 'fetch') {
      if (this.carrying(j.item) < j.n) return no(`You need ${j.n} ${ITEMS[j.item].name.toLowerCase()}.`);
      this.spend(j.item, j.n);
    } else if (j.kind === 'errand') {
      if (!j.got) return no(`Pick up the parcel at ${this.lotName(j.target)} first.`);
      if (this.carrying('parcel') < 1) return no("You don't have the parcel.");
      this.spend('parcel', 1);
    } else if (j.kind === 'scout') {
      if (!j.got) return no(`Check out ${this.lotName(j.target)} first.`);
    } else if (j.kind === 'tab') {
      if (this.state.dirty < j.n) return no(`You need ${money(j.n)} in cash to cover the tab.`);
      this.state.dirty -= j.n;
      const b = this.bizAt(j.target);
      if (b && b.owner >= 0) this.feel(this.state.people[b.owner], 3, `You settled ${g.first}'s tab`);
    } else if (j.kind === 'warn') {
      const b = this.bizAt(j.target);
      if (b && b.owner >= 0) this.feel(this.state.people[b.owner], -5, `You delivered a warning from ${g.first}`);
      this.crime(this.district(j.target), 2);
    } else if (j.kind === 'collect') {
      const b = this.bizAt(j.target), inGoods = covered(j);
      if (!inGoods && b?.status === 'shut') return no('Nobody is here to pay. Take valuables from the place instead.');
      // Goods were already answered for when they were taken.
      if (b && b.owner >= 0) this.feel(this.state.people[b.owner], inGoods ? -8 : -4, inGoods ? `You cleared out valuables for ${g.first}` : `You collected a debt for ${g.first}`);
      if (!inGoods) this.crime(this.district(j.target), 3);
    }
    if (j.kind === 'collect') noteCollection(this, g);
    const scoutBonus = j.kind === 'scout' ? (j.scoutBonus ?? 0) : 0;
    const totalPay = j.pay + scoutBonus;
    j.done = true; this.state.dirty += totalPay; this.bump('jobs'); if (j.kind === 'collect') collected(this, j);
    this.feel(g, 8 + (j.kind === 'scout' && j.scoutMethod === 'locks' ? 3 : 0), j.kind === 'scout' && j.scoutNote ? `Detailed recon (${j.scoutNote})` : 'You did a job for them');
    this.state.jobs = this.state.jobs.filter(x => x !== j);
    if (j.kind === 'scout' && j.scoutNote) {
      return ok(`Reported to ${g.first}: "${j.scoutNote}." Paid ${money(totalPay)}${scoutBonus ? ` (includes ${money(scoutBonus)} intel bonus)` : ''}.`);
    }
    return ok(j.kind === 'tab' ? `Tab covered. ${g.first} sends ${money(j.pay)} (${money(j.pay - j.n)} profit).` : `Job done. ${money(j.pay)} from ${g.first}.`);
  }

  // ---------- crew ----------
  recruit(p: Person): Result {
    if (p.job !== 'street') return no(`${p.first} has a business to run.`);
    if (crewFull(this)) return no('Hold more corners to run a bigger crew.');
    const never = refusal(this, 'hire', p); if (never) return no(never);
    if (p.rel < this.trustFor('hire', p)) return no(`${p.first} needs to trust you more.`);
    if (this.state.dirty < 100) return no('You need $100 up front.');
    this.state.dirty -= 100; this.bump('paidWages', 100); p.crew = 'idle'; p.post = this.city.home; startsOnDays(this, p);
    return ok(`${p.first} is with you, working days. ${money(this.wage(p))} a day.`);
  }
  assign(p: Person, role: Role, post = this.city.home) { p.crew = role; p.post = post; suits(this, p, role); }
  dismiss(p: Person) { p.crew = null; this.feel(p, -6, 'You cut them loose'); }
  /** What somebody on the payroll costs a day, and all of them together. */
  wage(p: Person) { return Math.round(WAGE * this.bend('wage', p, p.post) * (shiftOf(this, p) === 'all' ? 1 : SCHEDULE.pay)); }
  payroll() { return this.crew().reduce((n, p) => n + this.wage(p), 0); }
  /** Guards on their shift at a place. */
  guards(b: Biz) { return this.state.people.filter(p => p.crew === 'guard' && p.post === b.lot && working(this, p) && watching(this, p) < 0 && !withYou(this, p) && !lent(this, p.id)); }

  // ---------- police ----------
  /** Raises the heat of a district. `by` is whoever did it for the player, or the other side of the deal. */
  crime(district: number, amount: number, by?: Person) {
    amount *= this.bend('heat', by) * eventDistrictHeatMult(this, district);
    const bribed = this.state.bribedUntil[district] > this.now();
    this.state.heat[district] = clamp(this.state.heat[district] + amount * POLICE[this.options.police].heat * (policed(this.city, district) ? POLICING.heat : 1) * (bribed ? 0.4 : 1), 0, 100);
    onCrime(this, district, amount);
  }
  /** What any officer takes to look away for three days. A sergeant's deal lasts longer: see precinct.ts. */
  bribeCost() { return Math.round(BRIBE * this.bend('bribe')); }
  bribe(district: number): Result {
    const cost = this.bribeCost(); if (this.state.dirty < cost) return no(`It costs ${money(cost)}.`);
    this.state.dirty -= cost; this.state.bribedUntil[district] = Math.max(this.state.bribedUntil[district], this.now() + 72);
    this.state.heat[district] = Math.max(0, this.state.heat[district] - 25);
    return ok(`The precinct in ${this.city.districts[district].name} looks away for three days.`);
  }
  busted(): string {
    const s = this.state, terms = arrestTerms(this), fine = Math.round(s.dirty * Math.min(1, terms.fine * this.bend('fine'))), all = terms.takes === 'all', took = (k: Item) => all || (terms.takes === 'illegal' && (contraband(this, k) || k === 'picks'));
    let n = 0;
    for (const k of ITEM_KEYS) if (took(k)) { n += s.bag[k]; if (isWeed(k)) this.bump('weedSeized', s.bag[k]); s.bag[k] = 0; }
    let bundles = 0;
    if (s.hand && (s.hand.item ? took(s.hand.item) : all)) { if (s.hand.item === 'cash') bundles = s.hand.n; else { n += s.hand.n; if (s.hand.item && isWeed(s.hand.item)) this.bump('weedSeized', s.hand.n); } s.hand = null; }
    for (const c of seizeLoad(this, q => (q.item ? took(q.item) : all))) { if (c.item === 'cash') bundles += c.n; else { n += c.n; if (c.item && isWeed(c.item)) this.bump('weedSeized', c.n); } }
    if (all) s.weapons = { bat: false, pistol: false, ammo: 0 };
    if (took('parcel')) s.jobs = s.jobs.filter(j => { if (j.kind === 'deliver') this.feel(this.state.people[j.giver], -5, 'You lost their parcel'); return j.kind !== 'deliver'; });
    s.dirty -= fine; this.bump('paidFines', fine); this.advance(terms.hours);
    return `Busted. You lost ${money(fine)}${bundles ? `, the ${money(bundles)} you were carrying` : ''}${all ? ' and everything you were carrying' : n ? ` and ${n} illegal items` : ''}.${onLoss(this, 'busted')}`;
  }
  downed(): string {
    const fine = Math.round(this.state.dirty * 0.2);
    this.state.dirty -= fine; this.state.health = 70; this.advance(5);
    return `You wake up patched up, ${money(fine)} lighter.${onLoss(this, 'downed')}`;
  }
  /** Break into a unit, a shop's back room or an empty shop. What is worth taking is left lying in the room. */
  burgle(lot: number, from: 'unit' | 'stock' | 'shop' = 'unit'): Result {
    const s = this.state;
    if ((s.robbed[lot] ?? -9) > s.day - 4) return no('You were here a few days ago. Nothing left worth taking.');
    s.robbed[lot] = s.day;
    const f = lotFrame(this.city.lots[lotOf(lot)]), r = from === 'stock' && roomsOf(this.city, lot).find(q => q.kind === from) || mainRoom(this.city, lot), sells = from === 'stock' ? BIZ[this.lot(this.bizAt(lot)!).biz!].sells : [], floor = placeY(this.city, lot) + 0.05;
    for (let k = this.rng.int(1, 3); k > 0; k--) {
      const [x, z] = f.at(this.rng.range(r.u0 + 0.8, r.u1 - 0.8), this.rng.range(r.v0 + 0.8, r.v1 - 0.8)), item = sells.length && this.rng.chance(0.65) ? this.rng.pick(sells) : this.rng.weighted<Item>([['hot', 5], ['burners', 1], ['weed', 2], ['discs', 1]]);
      s.crates.push({ id: s.nextId++, item, furn: null, n: item === 'hot' ? this.rng.int(1, 3) : this.rng.int(2, 6), x, y: floor, z });
    }
    const cash = this.rng.int(15, 90); s.dirty += cash; this.crime(this.district(lot), 9); this.bump('burglaries');
    const victim = from === 'shop' ? undefined : s.people.find(p => p.lot === lot && p.job !== 'gone');
    if (victim && this.rng.chance(0.5)) this.feel(victim, -20, from === 'unit' ? 'You broke into their home' : 'You broke into their back room');
    return ok(`You're in. ${money(cash)} was by the door.`);
  }
  /** Cash to cool a gang off for a while. A treaty is something else: see rivals.ts. */
  sitDown(g: Gang): Result {
    if (this.state.dirty < TRUCE) return no(`They want ${money(TRUCE)} to talk.`);
    this.state.dirty -= TRUCE; this.state.gangCash[g] += TRUCE; this.state.hostility[g] = Math.max(0, this.state.hostility[g] - 45); bossRemembers(this, g, 'truce');
    return ok(`The ${this.factionName(g)} will leave you be for a while.`);
  }
  /** Gangs buy in bulk below street price. No trust needed, but it pays for their next move. */
  wholesale(g: Gang, k: Item): Result {
    const n = this.carrying(k); if (n < 1) return no("You don't have any.");
    const total = Math.round(n * ITEMS[k].price * 0.65);
    if (this.state.gangCash[g] < total) return no("They can't cover that much today.");
    this.spend(k, n); this.state.dirty += total; noteSold(this, OWN, k, n, total); this.state.gangCash[g] -= total; this.bump('sales'); this.bump('earned', total);
    this.state.hostility[g] = Math.max(0, this.state.hostility[g] - 4);
    dealt(this, k, n); helpedRival(this, g);
    return ok(`Sold ${n} in bulk for ${money(total)}.`);
  }
  /** Bail out a struggling shop. */
  lend(b: Biz): Result {
    if (this.state.dirty < 300) return no('You need $300.');
    this.state.dirty -= 300; b.till += 300; this.feel(this.state.people[b.owner], 14, 'You kept their shop open');
    return ok("They won't forget it.");
  }
  /** A lift in this shop with room for another car, if it is yours. */
  freeLift(b: Biz) { return b.faction === 0 && ['garage', 'chop'].includes(this.kind(b)) ? this.furnIn(b.lot).find(f => f.kind === 'lift' && (f.load.ride ?? 0) < 3) : undefined; }
  /** A hot car is a bigger thing to ask than a bag of goods. */
  takesCars(b: Biz) { return this.canDeal(b) && (b.faction === 0 || this.state.people[b.owner].rel >= CAR_TRUST); }
  /** Each garage only has room for one car a day. Your own lifts strip cars for parts instead. */
  chopCar(b: Biz, car: CarSale = {}): Result {
    if (car.wanted) return no('Not with the police after you. Lose them first.');
    if (car.harm?.fire) return no('Not while it is on fire.');
    const lift = this.freeLift(b);
    if (lift) {
      if (car.tracker === 'live' ? !this.furnIn(b.lot).some(f => f.kind === 'scanner') && (this.crime(this.district(b.lot), 25), true) : !car.tracker && trackedCar(this, b.lot)) { this.bump('cars'); return ok('There was a tracker in it. Police took the car back and are asking questions. A signal scanner would have found it.'); }
      lift.load.ride = (lift.load.ride ?? 0) + 1; this.work(lift, 0); this.crime(this.district(b.lot), 5); this.bump('cars'); this.bump('started');
      return ok(`On the lift. ${lift.load.ride ? `${lift.load.ride} waiting behind it.` : `Parts in ${Math.ceil(lift.left)} hours.`}`);
    }
    if ((car.heat ?? 0) >= 2 && b.faction !== 0 && this.kind(b) === 'garage') return no('Too hot for a garage. A chop shop might still take it.');
    if (b.chopDay === this.state.day) return no('The bay is full. Try again tomorrow.');
    if (!this.canDeal(b)) return no(isStraight(this, b) ? "They only fix cars with papers." : "They don't know you well enough for that.");
    if (!this.takesCars(b)) return no(`${this.state.people[b.owner].first} won't touch a stolen car until they trust you much more.`);
    const pay = Math.round(this.rng.int(...CHOP_PAY) * (this.kind(b) === 'chop' ? CHOP_SHOP_BONUS : 1) * carWorth(car)); b.chopDay = this.state.day;
    this.state.dirty += pay; this.crime(this.district(b.lot), 5); this.bump('cars');
    this.feel(this.state.people[b.owner], 2, 'You brought in a car');
    const off = [(car.damage ?? 0) > 0.05 && `the damage (${faultLine(car.damage!, car.harm).toLowerCase()})`, car.seen && 'people having seen it taken'].filter(Boolean).join(' and ');
    return ok(`Stripped by morning. ${money(pay)}${off ? `, marked down for ${off}` : ''}.`);
  }

  // ---------- time ----------
  /** Changes how long a day lasts from here on, and keeps it with the save. */
  setDay(seconds: number) { this.options.day = seconds; this.state.options = this.options; }
  /** Advance by real seconds of play. */
  tick(seconds: number) { this.advance((seconds / this.options.day) * 24); }
  advance(hours: number) {
    const s = this.state;
    while (hours > 0) {
      const step = Math.min(hours, 1 - (s.hour % 1));
      const before = Math.floor(s.hour + 1e-9);
      s.hour += step; hours -= step;
      this.flow(step); asTimePasses(this, step);
      if (Math.floor(s.hour + 1e-9) !== before) { s.hour = Math.round(s.hour); this.hourly(); eachHour(this); }
      if (s.hour >= 24) { s.hour = 0; s.day++; this.daily(); eachDay(this); }
      if (step <= 0) break;
    }
    const goals = this.goals;
    while (s.goal < goals.length && goals[s.goal].done(this)) {
      this.say(`Done: ${goals[s.goal].text}`, 'good'); s.goal++;
      if (s.goal === goals.length && !s.won) { s.won = true; const share = SHARES[this.options.win]; this.say(`${share[0].toUpperCase()}${share.slice(1)} the city is yours. Keep going for the rest.`, 'good'); }
    }
  }
  private flow(h: number) {
    const s = this.state;
    for (const b of s.biz) {
      if (b.faction !== 0) continue;
      if (b.wash > 0) { const n = Math.min(b.wash, (BIZ[this.kind(b)].launder / 24) * bookPace(this, b.lot) * h); b.wash -= n; s.bank += n * (1 - LAUNDER_CUT); }
    }
    for (const f of s.furn) this.work(f, h);
    runOnline(this, h);
    for (const o of s.orders) {
      o.eta -= h;
      if (o.eta <= 0) { const c: Crate = { id: s.nextId++, item: null, furn: o.furn, n: 1, ...(o.tier ? { tier: o.tier } : {}), ...lotPoint(this.city.lots[lotOf(o.lot)], -1.6), y: 14 }; leave(this, c, o.lot); s.crates.push(c); this.say(`${techLabel(o.furn, o.tier)} dropped off outside ${this.lotName(o.lot)}`, 'good'); }
    }
    s.orders = s.orders.filter(o => o.eta > 0);
    for (let i = 0; i < s.heat.length; i++) s.heat[i] = Math.max(0, s.heat[i] - 0.9 * POLICE[this.options.police].cool * h);
    if (s.raid && !s.raid.active) { s.raid.eta -= h; if (s.raid.eta <= 0) this.resolveRaid(false); }
  }
  private hourly() {
    const s = this.state;
    for (const p of this.crew()) {
      // Whoever is off goes home, but a driver finishes the round first.
      const on = onClock(this, p); if ((!on && !vanOf(this, p)?.run) || onShift(this, p) || !on) continue;
      if (p.crew === 'runner') this.runRoute(p);
      if (p.crew === 'operator') this.tend(p);
    }
    for (const j of s.jobs) if (this.now() > j.due) {
      j.done = true; if (j.kind === 'deliver') s.bag.parcel = Math.max(0, s.bag.parcel - 1);
      this.feel(s.people[j.giver], -JOB.missed, 'You let a job slide'); this.say(`Job expired: ${this.jobText(j)}`, 'bad');
    }
    s.jobs = s.jobs.filter(j => !j.done);
  }
  /** What sellers leave on the racks at a place: two batches of anything the machines there still need. */
  keptBack(lot: number) {
    const keep: Partial<Record<Item, number>> = {};
    for (const f of this.furnIn(lot)) { const needs = FURN[f.kind].recipe?.needs ?? {}; for (const k of Object.keys(needs) as Item[]) keep[k] = (keep[k] ?? 0) + needs[k]! * 2; }
    // Where there is a still, the player's choice says how much moonshine stays for the table and the oak.
    if (splits(this, lot)) keep.hooch = setAside(this, lot);
    return keep;
  }
  /** Runners work a real route: stock comes from their post, buyers must trust you and still want goods. */
  private runRoute(p: Person) {
    const from = this.bizAt(p.post) ?? this.home(), s = this.state, keep = this.keptBack(from.lot);
    for (const item of [...PRODUCTS].sort((a, b) => ITEMS[b].price - ITEMS[a].price)) {
      const spare = from.store[item] - (keep[item] ?? 0); if (spare < 1) continue;
      const b = s.biz.filter(x => this.canDeal(x) && !this.isClosed(x) && (x.demand[item] ?? 0) >= 2).sort((a, c) => (c.demand[item] ?? 0) - (a.demand[item] ?? 0))[0];
      if (!b) continue;
      if (caught(this, b, item)) { this.say(`${this.lotName(b.lot)} saw through the label on ${p.first}'s bottles`, 'bad'); continue; }
      const car = vanOf(this, p), n = Math.min(Math.floor(5 * this.bend('work', p, p.post) * (car && car.wear < 1 ? ROUTES.runner : 1) + this.rng.next()), spare, b.demand[item]!), d = this.district(b.lot);
      from.store[item] -= n; if (car) car.wear = Math.min(1, car.wear + 0.003); if (ambushed(this, p, this.lot(b).corner)) return;
      if (contraband(this, item) && this.rng.chance((s.heat[d] / 400) * this.bend('heat', p, b.lot) * heatOf(item))) { b.demand[item]! -= n; if (isWeed(item)) this.bump('weedSeized', n); this.say(`${p.first} was stopped by police and lost ${n} ${ITEMS[item].name.toLowerCase()}`, 'bad'); if (this.rng.chance(CREW.arrest)) arrest(this, p); return; }
      const took = this.handOver(p, b, item, n, cutOf(this, p)); s.dirty += took; noteSold(this, from.lot, item, n, took); if (isWeed(item)) this.bump('weedRun'); learn(this, p, CREW.learn.sale, 'sales');
      return;
    }
  }
  /** Somebody on the payroll sells to a shop. Returns what they bring back, which is `share` of the price. */
  handOver(p: Person, b: Biz, item: Item, n: number, share: number) {
    const d = this.district(b.lot), total = Math.round(n * this.price(b, item) * share);
    b.demand[item]! -= n; this.glut(d, item, n); this.bump('earned', total); if (contraband(this, item)) this.crime(d, heatOf(item), p); dealt(this, item, n); soured(this, b, item);
    return total;
  }
  /** Operators run the machines that are theirs from the racks, so chains feed themselves, and they buy supplies that run out. */
  private tend(p: Person) {
    const b = this.bizAt(p.post) ?? this.home(), s = this.state;
    for (const f of this.furnIn(b.lot)) {
      const r = FURN[f.kind].recipe; if (!r || !looksAfter(this, p, f)) continue;
      if (f.done) {
        const out = yieldOf(f), main = (Object.keys(out) as Item[])[0], more = main && main !== 'mash' ? extraFrom(this, p, out[main]!) : 0 /* a barrel of mash is one thing, and can't be half spilled */; if (main) out[main]! += more; const n = Object.values(out).reduce((a, c) => a + c, 0);
        if (n <= this.storeRoom(b)) { for (const k of Object.keys(out) as Item[]) b.store[k] += out[k]!; if (main) noteMade(this, b.lot, { [main]: more }); s.dirty += cashOf(f); for (let i = 0; i < f.done; i++) learn(this, p, CREW.learn.batch, 'batches'); f.done = 0; f.extra = 0; delete f.shake; }
      }
      // Keep water on the racks for the plants already growing.
      if (f.kind === 'planter' && b.store.water < 1) { const n = 2 - b.store.water, cost = Math.ceil(n * ITEMS.water.price * 1.15); if (s.dirty > cost + 100) { s.dirty -= cost; this.bump('paidSupplies', cost); b.store.water += n; } }
      this.pourOff(p, f);
      if (f.left > 0 || this.clicksFull(f)) continue;
      const keys = Object.keys(r.needs) as Item[], want = (k: Item) => (k === 'dtgink' ? INK_TANK : r.needs[k]!);
      // A table or an oak barrel only takes the moonshine set aside for it.
      const use = splits(this, b.lot) ? useOf(f.kind) : null, have = (k: Item) => (use && k === 'hooch' ? Math.min(b.store[k], Math.floor(dueAt(this, b.lot)[use])) : b.store[k]);
      for (const k of keys) {
        const lack = want(k) - (f.load[k] ?? 0) - b.store[k], cost = Math.ceil(lack * ITEMS[k].price * 1.15 * this.bend('cost', undefined, b.lot));
        if (lack > 0 && !ITEMS[k].illegal && s.dirty > cost + 100) { s.dirty -= cost; b.store[k] += lack; }
      }
      if (keys.every(k => (f.load[k] ?? 0) + have(k) >= r.needs[k]!)) for (const k of keys) { const a = Math.max(0, Math.min(have(k), want(k) - (f.load[k] ?? 0))); b.store[k] -= a; f.load[k] = (f.load[k] ?? 0) + a; if (use && k === 'hooch') dueAt(this, b.lot)[use] -= a; }
      this.work(f, 0); this.pourOff(p, f);
    }
  }
  /** An operator at a still pours off the first jar, better with experience. */
  private pourOff(p: Person, f: Furn) { if (f.kind === 'still' && canWork(f)) f.care = workerPour(this, p); }
  private daily() {
    const s = this.state;
    s.deposited = 0;
    let clean = 0; const tribute = payDay(this);
    for (const b of s.biz) {
      if (b.status === 'shut' || this.offline(b)) continue;
      if (b.faction === 0 && b.status === 'owned') {
        clean += Math.round(BIZ[this.kind(b)].income * this.footfall(b) * this.bend('income', undefined, b.lot));
        const srv = s.furn.filter(f => f.lot === b.lot && f.kind === 'server');
        if (srv.length) {
          const mult = Math.max(...srv.map(f => tierOutput('server', f.tier)));
          b.wash += takeKept(this, b.lot, Math.max(0, Math.round(this.washRoom(b) * mult)));
        }
      }
    }
    dailyOnline(this, this.rng); this.economy(); this.gossip();
    s.bank += clean;
    const crew = this.crew(); let paid = 0;
    for (const p of crew) {
      const due = this.wage(p); if (s.dirty >= due) { s.dirty -= due; paid += due; this.bump('paidWages', due); }
      else { p.crew = null; this.feel(p, -8, "You couldn't pay them"); this.say(`${this.name(p)} walked. You couldn't make payroll.`, 'bad'); }
    }
    this.spreadInfluence();
    if (clean + tribute + crew.length) this.say(`Day ${s.day}: ${money(clean)} to the bank, ${money(tribute)} in envelopes, ${money(paid)} wages`);
    giveHomePc(this);
  }
  /** How busy a shop is: rich, quiet districts bring customers; police heat keeps them home. */
  footfall(b: Biz) { const d = this.district(b.lot); return this.state.wealth[d] * (1 - this.state.heat[d] / 160) * ((this.state.online.hype[b.lot] ?? 0) > this.now() ? ONLINE.hypeBoost : 1) * tradeLeft(this, b.lot) * dirtFootfall(this, b.lot) * eventFootfallMult(this, b); }
  /** Selling a lot in a district brings the price down there. It comes back over the days after, see `economy`. */
  glut(d: number, k: Item, n: number) {
    const m = this.state.market[d]; if (m[k]) m[k] = Math.max(0.5, m[k]! - n * ITEMS[k].price * GLUT * (LIQUOR.includes(k) ? SHINE.glut : 1));
  }
  report(text: string, about: Person[] = []) {
    this.state.news.unshift(`Day ${this.state.day}: ${text}`); this.state.news.length = Math.min(this.state.news.length, 14);
    if (about.some(p => p.met)) this.say(text);
  }
  /** One day of trade for the whole town, whether or not you take part. */
  private economy() {
    const { state: s, city, rng } = this, shut = city.districts.map(() => 0), all = city.districts.map(() => 0);
    for (const b of s.biz) {
      const k = this.kind(b), spec = BIZ[k], d = this.district(b.lot), foot = this.footfall(b), owner = s.people[b.owner];
      if (k === 'home' || k === 'bank') continue;
      // A shop nobody has moved into yet is not one that failed.
      if (vacant(this.lot(b), b.lot)) continue;
      all[d]++;
      if (b.status === 'shut') {
        shut[d]++;
        // An empty shop waits a few days, then someone who knows the last owner takes it on.
        if (this.now() - b.closedUntil > 72 && rng.chance(0.3 * s.wealth[d])) {
          const heir = s.people.find(p => p.job === 'street' && !p.crew && (p.family === owner.family || p.links.some(l => l.id === owner.id && l.good))) ?? rng.pick(s.people.filter(p => p.job === 'street' && !p.crew));
          if (heir) { owner.job = 'street'; heir.job = 'owner'; heir.lot = b.lot; b.owner = heir.id; b.status = 'free'; b.till = 400; b.closedUntil = 0; this.report(`${this.name(heir)} reopened ${this.lotName(b.lot)}`, [heir, owner]); }
        }
        continue;
      }
      // Customers use up what the shop bought from you, and suppliers refill its own shelves.
      const rival = this.control(this.lot(b).corner), supplied = rival > 0 && !isTied(this, b.lot);
      for (const i of Object.keys(spec.buys) as Item[]) {
        const usual = Math.round(spec.buys[i]! * appetite(this, b.lot) * eventDemandMult(this, b, i)), max = k === 'bar' && weekend(s.day) && LIQUOR.includes(i) ? Math.round(usual * SHINE.weekend) : usual, used = Math.ceil(usual * 0.45 * foot * (supplied ? 0.6 : 1)) + max - usual;
        b.demand[i] = Math.min(max, (b.demand[i] ?? 0) + used);
      }
      const uses = this.uses(b); let lacked = 0;
      const kind = this.kind(b); spent(rng, kind === 'garage');
      for (const i of spec.sells) {
        spent(rng, kind === 'garden' && i === 'lumber');
        const max = this.stockMax(i), sold = Math.round(max * roll(rng, i, 0.1, 0.35, s.seed + s.day * 31 + b.lot) * foot), had = b.stock[i] ?? 0;
        const short = eventSupplyShortage(this, i, b);
        if (!uses.includes(i)) { b.stock[i] = clamp(had - sold + (short ? 0 : Math.ceil(max * 0.35)), 0, max); continue; }
        // Here `sold` is what the shop worked through. Its deliveries have their own luck.
        const full = this.shelfMax(b, i);
        const van = new Rng(hashSeed(`delivery ${s.seed} ${s.day} ${b.lot} ${i}`)), brought = short || supplierOut(this, i, b.lot) || van.chance(SUPPLY.missed) ? 0 : Math.round((full - Math.max(0, had - sold)) * van.range(...SUPPLY.brings));
        if (sold > had) lacked += (sold - had) / sold / uses.length;
        b.stock[i] = clamp(had - sold + brought, 0, full); b.demand[i] = Math.max(0, Math.floor(full * SUPPLY.wants) - b.stock[i]!);
      }
      // These sold glint salts once. The draw they used is still taken, so the rest of the city runs as it did.
      if (k === 'arcade' || k === 'garden') rng.next();
      b.till -= Math.round(spec.income * SUPPLY.short * lacked);
      // Shops of the same kind split the same customers, and now and then something breaks.
      const same = s.biz.filter(x => x !== b && x.status !== 'shut' && this.kind(x) === k && this.district(x.lot) === d).length;
      b.till += Math.round(spec.income * (foot * (1.2 - 0.07 * Math.min(same, 6)) * rng.range(0.7, 1.3) - 0.9));
      if (rng.chance(0.025)) b.till -= rng.int(250, 700);
      b.till = Math.min(b.till, 3000);
      if (b.faction > 0) { s.gangCash[b.faction] += 40; b.till = Math.max(b.till, 0); }
      if (b.faction === -1 && b.till < 0) {
        // Friends with money step in first, which costs or cements the friendship.
        const friend = owner.links.filter(l => l.good).map(l => s.biz.find(x => x.owner === l.id && x.till > 700)).find(x => x);
        if (friend && rng.chance(0.6)) { friend.till -= 250; b.till += 250; }
        else if (b.till < -250) { b.status = 'shut'; b.closedUntil = this.now(); b.protect = false; shut[d]++; this.report(`${this.lotName(b.lot)} went out of business`, [owner]); }
      }
    }
    for (let d = 0; d < s.wealth.length; d++) {
      const base = { downtown: 1.25, oldtown: 1, projects: 0.8, industrial: 0.85, rowhouse: 1.05, suburb: 1.15 }[city.districts[d].kind], health = 1 - (shut[d] / Math.max(1, all[d])) * 0.8 - s.heat[d] / 260;
      s.wealth[d] = clamp(s.wealth[d] + (base * (health + 0.1) - s.wealth[d]) * 0.12 + rng.range(-0.02, 0.02), 0.45, 1.6);
      for (const k of PRODUCTS) { spent(rng, k === 'brick'); s.market[d][k] = clamp(s.market[d][k]! + (0.75 + 0.3 * s.wealth[d] - s.market[d][k]!) * 0.18 + roll(rng, k, -0.05, 0.05, s.seed + s.day * 31 + d), 0.5, 1.6); }
    }
  }
  /** People fall out and make up without you. */
  private gossip() {
    const { rng } = this, ps = this.state.people;
    for (let t = 0; t < 2; t++) {
      const p = rng.pick(ps); if (!p.links.length) continue;
      const l = rng.pick(p.links), q = ps[l.id]; if (q.family === p.family) continue;
      l.good = !l.good; const back = q.links.find(x => x.id === p.id); if (back) back.good = l.good;
      this.report(l.good ? `${this.name(p)} and ${this.name(q)} patched things up` : `${this.name(p)} and ${this.name(q)} had a falling out`, [p, q]);
    }
  }
  callRaid(gang: Gang, b: Biz) {
    this.state.raid = { biz: b.lot, gang, eta: (this.has(b.lot, 'camera') ? 8 : 5) + (captainFor(this, 'eyes') ? 3 : 0) + (this.has(b.lot, 'fobdoor') ? RISK.fobDelay : 0), active: false };
    this.say(`The ${this.factionName(gang)} are coming for ${this.lotName(b.lot)}. Get there.`, 'bad');
  }
  /** Settle a raid. If you weren't there, your guards decide it. */
  resolveRaid(defended: boolean) {
    const r = this.state.raid; if (!r) return;
    const b = this.bizAt(r.biz)!, guards = this.guards(b), h = helper(this), friend = h && called(this, h.c);
    this.state.raid = null;
    noteGangCrime(this, r.gang, r.biz, defended ? 'violence' : 'damage', defended ? 5 : 9, true);
    if (defended || this.rng.chance(guards.reduce((n, p) => n + this.bend('fight', p), 0) * 0.38 + (this.has(b.lot, 'camera') ? 0.25 : 0) + (this.has(b.lot, 'fobdoor') ? RISK.fobHold : 0) + shutters(this, b.lot) + Math.min(2, handsAt(this, b.lot)) * SCHEDULE.stands + standsBy(this))) {
      this.state.hostility[r.gang] = clamp(this.state.hostility[r.gang] - 20, 0, 100);
      this.feel(this.state.people[b.owner], 6, 'You kept the shop safe');
      this.say(`The raid on ${this.lotName(b.lot)} was beaten back${defended ? '' : guards.length ? ' by your guards' : friend ? ` by ${friend}` : ''}`, 'good'); if (!defended && guards.length && friend) this.say(`${friend[0].toUpperCase()}${friend.slice(1)} turned up to help them`, 'good');
      if (defended) for (const p of guards) learn(this, p, CREW.learn.raid, 'fights'); else fought(this, guards, true, this.lotName(b.lot));
      return;
    }
    fought(this, guards, false, this.lotName(b.lot));
    b.store = { ...emptyBag(), ...hiddenGoods(this, b) }; b.wash = 0; loseBank(this, b.lot); loseCash(this, b.lot);
    for (const f of this.furnIn(b.lot)) { f.done = 0; f.left = 0; f.load = {}; f.care = undefined; f.extra = 0; delete f.shake; delete f.was; }
    b.closedUntil = this.now() + 48;
    if (b.status === 'front' && this.rng.chance(0.4)) { b.status = 'gang'; b.faction = r.gang; this.say(`You lost ${this.lotName(b.lot)} to the ${this.factionName(r.gang)}`, 'bad'); }
    else this.say(`${this.lotName(b.lot)} was smashed up. Closed for two days.`, 'bad');
  }
}
