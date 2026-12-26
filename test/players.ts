import { HAZARDS } from '../src/sim/risks';
import { GROW } from '../src/sim/grow';
import { RISK } from '../src/sim/data';
import { powerShort } from '../src/sim/power';
import { WASH, me } from '../src/sim/needs';
import { Rng, dist2 } from '../src/core/rng';
import { lotFrame, lotOf, lotPoint } from '../src/world/city';
import { planOf, unitOf } from '../src/world/interior';
import { Sim, type Biz, type Furn, type Result } from '../src/sim/sim';
import type { Start } from '../src/sim/story';
import { boxCount, buyDrill, countOut, cutAlarm, emptyBox, endHeist, isFull, openStrongroom, ring, theBank } from '../src/sim/heist';
import { CAUGHT as CAUGHT_LIFTING, LOOT_ROOM, isEmptied, keep, mugged, pawn, pawnQuote, rollPockets, rollWorn, sellJewelry } from '../src/sim/street';
import { canWork, watered, wetness, workByHand, drawWater, rackWater } from '../src/sim/craft';
import { JEWELRY } from '../src/sim/data';
import { looksAfter } from '../src/sim/posts';
import { pestsAt, spray } from '../src/sim/pests';
import { DIRT, buyTool, cleanSpot, dirtAt, hasTool, setCleaner, FULL, patchesOf, wipedOf } from '../src/sim/dirt';
import { jewelryPrice } from '../src/sim/needs';
import { isStraight } from '../src/sim/straight';
import { coming, contact, districtOf, exports, imports, openUp, risk, sendFor, sendOut, steps, swap } from '../src/sim/smuggling';
import { VIAS } from '../src/world/landings';
import { CREW, POST_KEYS, SKILL_KEYS, bail, bailCost, callDoctor, doctorCost, isHurt, inJail, memberOf, missing as lacks, promote, teach, type Skill } from '../src/sim/crew';
import { capacity, clubLots, clubPrice, emptyTill, expand, hallAt, menu, missing } from '../src/sim/clubs';
import { collect } from '../src/sim/stash';
import { claimBig, bigFrom, dropOff, giveBig, guardEnd, handCar, offerFrom, rewardsOf, takeBig, type Big } from '../src/sim/missions';
import { accept, join, mingle, partyOn, thankHost } from '../src/sim/parties';
import { HOTEL, hotelPrice, orderSize, signHotel, supply, tastesOf } from '../src/sim/hotels';
import { ask, asksFor, denAt, denLots, forgive, managerOf, putBank, running, tablesIn, takeBank, throwOut, type Gambler } from '../src/sim/gambling';
import { cashAway, keptAt, pocketRoom, takeKept } from '../src/sim/cash';
import { wiring } from '../src/sim/hardware';
import { HACK, addAntivirus, unprotected } from '../src/sim/hacking';
import { FLEET, buyVan, draft, forecourt, giveKeys, haul, mendCost, newRoute, noSpace, startRoute, tow, vanOf } from '../src/sim/routes';
import { crewFull, setShift, shiftOf, working } from '../src/sim/schedule';
import { refusal } from '../src/sim/features';
import { around, canPush, cornerCost, dailyTake, frontAt, grit, grow, push, refusalOf, settle, tillOf, waiting } from '../src/sim/fronts';
import { conductSearch, drawsAgents, payLawyer, stageOf } from '../src/sim/feds';
import { clickQuote, cooling, renderPower, sellClicks, sellCoins, takeGig } from '../src/sim/online';
import { blocked, cantHelp, cantImprove, count, deliver, improve, lendHand, siteAt, startUpgrade, takeWaiting } from '../src/sim/upgrades';
import {
  BIZ, CHOP_PAY, CHOP_SHOP_BONUS, CLUB, CLUB_KEYS, CLUB_SIZES, DAY_SECONDS, FEDS, FURN, ITEMS, ONLINE, PROTECTION, MATERIALS, SMUGGLING, UPGRADES,
  type FurnKind, type Gang, type Item, type Tier, type UpgradeId,
} from '../src/sim/data';
import { crewAt, permit } from '../src/sim/rivals';
import { SCHEMES, blocked as stuckOn, cant, choose, ideas, oddsOf, runOf, start, stepOf, targets, type SchemeId } from '../src/sim/schemes';

/**
 * Simulated players. Each one is a greedy planner limited to the moves its route allows: it lists everything it could
 * do next, values each in dollars, and does whatever pays best per hour. They only use the Sim's public methods.
 *
 * The parts of the game that live outside the Sim are stand-ins, and are guesses until they can be measured in play:
 * the extra heat for each crime matches src/game, but how fast you cross town, how long a deal takes, how often police catch you, and how often you win a fight.
 */
export const SPEED = 9; // metres a second, a mix of walking and driving
export const THEFT = 1; // game hours to get a door open and an engine running, about twenty real seconds
export const FUMBLE = 0.2; // chance of setting a car alarm off on the way
export const ACT = 0.1; // game hours for one interaction, about two real seconds
export const HANDS = 0.5; // game hours for one job by hand, about ten real seconds
export const SKILL = 0.8; // how well those jobs usually go
export const WAKE = 8, AWAKE = 16; // up at eight, in bed at midnight
export const CAUGHT = 0.12; // chance of a bust for each crime in a district at full heat
export const SAFE_HEAT = 35; // below this, police never catch you
export const HEIST_HOURS = 12, QUIET = 0.65, RAIDED = 0.45; // a bank job takes about four real minutes; how often it stays quiet, and how often the police catch you when it does not
export const LIFT = 1.4; // game hours to find somebody, get behind them and go through a pocket, about half a minute
export const HOLDUP = 0.25; // share of victims who are held up instead, for everything they have
export const FELT = 0.15; // chance of being caught with a hand in a pocket
const TRADE_CASH = 500; // cash a smuggler wants in hand for the first trade at the docks
export const PICKUP = 1; // game hours to carry a shipment from the platform or the pier to the car
export const SPOTTED = 0.5; // chance of being caught when officers are waiting beside the crates
export const WRECK = 1.2; // game hours to smash up a shop and get away, about 25 real seconds
export const CLEARED = 0.75; // how often a hunted player empties a place before a search
export const FIGHT = 0.6; // chance of winning a raid or a takeover in person

export interface Route {
  /** Machines to buy, by weight. The first entries are bought first when weights tie. */
  build: Partial<Record<FurnKind, number>>;
  tier?: Tier;
  jobs?: boolean; burgle?: boolean; chop?: boolean; threaten?: boolean; pockets?: boolean; protect?: boolean; takeover?: boolean; wholesale?: boolean; heist?: boolean;
  /** Take shops as fronts, up to this many. */
  fronts?: number;
  /** Smashes up the shops of owners who will not pay protection, until they do. */
  smash?: boolean;
  /** Buy shops outright, best first. */
  buys?: 'income' | 'laundry';
  /** Works batches by hand: plants, trims, watches the heat, fills to the line. */
  hands?: boolean;
  /** Trades in what federal agents chase: pays the lawyer, lies low while the file is thick, and may be picked up on a warrant. */
  hunted?: boolean;
  /** Runs gambling houses: keeps their banks full, hires managers and calls in debts. */
  house?: boolean;
  /** Opens the station and the docks, and lives off what comes in and goes out. */
  smuggle?: boolean;
  /** Has crew drive planned rounds in cars and vans, instead of sending runners. */
  vans?: boolean;
  /** Runs a club: builds it up, keeps it stocked and hires a manager. */
  club?: boolean;
  /** Has captains run schemes, one after another. */
  schemes?: boolean;
  /** Takes bigger jobs, goes to evenings out and supplies hotels. */
  fixer?: boolean;
  /** Puts a workbench in every place with machines, builds upgrades and collects what shops make on the side. */
  builds?: boolean;
  /** Most machines to run. */
  machines?: number;
}
const chain = (build: Route['build'], more: Partial<Route> = {}): Route => ({ build, jobs: true, fronts: 3, buys: 'income', machines: 16, ...more });
export const ROUTES: Record<string, Route> = {
  trader: { build: { planter: 1 }, machines: 3, jobs: true, tier: 'discount', fronts: 8, buys: 'income' },
  extortionist: { build: {}, jobs: true, threaten: true, protect: true, takeover: true, fronts: 12, buys: 'income' },
  racketeer: { build: {}, jobs: true, protect: true, smash: true, fronts: 8, buys: 'income' },
  thief: { build: {}, burgle: true, chop: true, wholesale: true, fronts: 3, buys: 'income' },
  robber: { build: {}, burgle: true, jobs: true, heist: true, fronts: 3, buys: 'income' },
  pickpocket: { build: { planter: 1 }, machines: 3, jobs: true, pockets: true, fronts: 5, buys: 'income' },
  launderer: { build: { planter: 1 }, machines: 6, jobs: true, fronts: 2, buys: 'laundry' },
  weed: chain({ planter: 1 }),
  edibles: chain({ planter: 1, oven: 1 }),
  vapes: chain({ planter: 1, vaper: 1 }),
  bags: chain({ planter: 1, bagger: 1 }),
  jars: chain({ planter: 1, dryer: 1 }),
  handmade: chain({ planter: 1, dryer: 1 }, { hands: true }),
  brick: chain({ kneader: 1, kiln: 1 }, { hunted: true, machines: 4 }),
  sparkle: chain({ trap: 1, dome: 1 }, { hunted: true, machines: 4 }),
  moonshine: chain({ mashbarrel: 3, still: 1 }),
  topshelf: chain({ mashbarrel: 6, still: 1, bottler: 1 }),
  counterfeit: chain({ printer: 2, cutter: 1 }),
  ids: chain({ laminator: 1 }),
  bootlegs: chain({ burner: 1 }),
  phones: chain({ strip: 1, lab: 3 }, { burgle: true }),
  streetwear: chain({ press: 1 }),
  jewelry: chain({ crucible: 1, setter: 2 }, { burgle: true }),
  chopshop: { build: { lift: 1 }, machines: 8, jobs: true, chop: true, fronts: 3, buys: 'income' },
  crypto: chain({ rig: 1 }),
  clickfarm: chain({ phonewall: 1 }),
  renderfarm: chain({ node: 1 }),
  haulier: chain({ mashbarrel: 4, still: 1, bottler: 1, planter: 1 }, { vans: true }),
  gambling: { build: { cardtable: 3, blackjack: 2, slots: 2, bookdesk: 1, roulette: 1 }, machines: 10, jobs: true, fronts: 3, buys: 'income', house: true },
  smuggler: { build: { planter: 1 }, machines: 8, jobs: true, fronts: 3, buys: 'income', smuggle: true },
  club: chain({ mashbarrel: 4, still: 1, bottler: 1, planter: 1 }, { club: true }),
  builder: chain({ planter: 1, dryer: 1 }, { builds: true }),
  schemer: chain({ mashbarrel: 4, still: 1, bottler: 1, planter: 1 }, { schemes: true }),
  fixer: { build: { planter: 1, dryer: 1 }, machines: 6, jobs: true, fronts: 4, buys: 'income', fixer: true },
};
/** Production routes, whose machines are what set them apart. */
export const CHAINS = ['weed', 'bags', 'edibles', 'vapes', 'jars', 'handmade', 'brick', 'sparkle', 'moonshine', 'topshelf', 'counterfeit', 'ids', 'bootlegs', 'phones', 'streetwear', 'jewelry', 'chopshop', 'crypto', 'clickfarm', 'renderfarm'];

interface Move { value: number; lot: number; hours: number; run: () => void }
const keys = <K extends string>(o: Partial<Record<K, unknown>>) => Object.keys(o) as K[];
const needsOf = (k: FurnKind) => FURN[k].recipe?.needs ?? {};

export class Player {
  readonly s: Sim;
  /** Net worth at the end of each day. */
  readonly worth: number[] = [];
  /** Hours of play and count for each kind of move, to see how a route is spent. */
  readonly spent: Record<string, number> = {};
  readonly cash: Record<string, number> = {};
  /** The federal file each night, and how many searches there were. */ readonly file: number[] = []; searches = 0;
  busts = 0; firstShop = 0;
  private rng: Rng;
  private at: number;
  private assets = 0;
  private stuck = new Map<number, number>();
  private taken = new Map<number, number>();
  private scared = new Map<number, number>(); /** Owners who will never pay for protection. */ private never = new Set<number>();

  constructor(seed: number, readonly route: Route, start?: Start) {
    this.s = new Sim(seed, start); this.rng = new Rng(seed ^ 0x51ed270b); this.at = this.s.city.home;
  }

  play(days: number): this {
    for (let d = 0; d < days; d++) {
      const s = this.s, bed = s.state.day * 24 + WAKE + AWAKE;
      for (let guard = 0; s.now() < bed && guard < 400; guard++) this.step(bed);
      if (this.route.hunted) { const f = s.state.x.feds; if (stageOf(s) >= 2 && s.state.day >= f.lawyer) payLawyer(s); if (f.indicted && this.rng.chance(0.5)) { s.busted(); this.busts++; this.at = s.city.home; } this.file.push(Math.round(f.file)); if (f.searched.n) this.searches = f.searched.n; }
      this.goTo(s.city.home);
      const wake = (Math.floor(s.now() / 24 - 1e-6) + 1) * 24 + WAKE;
      if (wake - s.now() < 24) this.pass(wake - s.now());
      this.worth.push(this.netWorth());
    }
    return this;
  }
  /** Cash is worth a little less than bank money. Shops count at what was paid, machines at half. */
  netWorth() {
    const { state } = this.s;
    let n = state.dirty * 0.9 + state.bank + this.assets + this.stash * ITEMS.loot.price * 0.65;
    for (const b of state.biz) n += b.faction === 0 ? b.wash * 0.9 : 0;
    for (const f of state.furn) n += FURN[f.kind].cost / 2;
    for (const v of haul(this.s).vans) n += v.cash * 0.9 + FLEET[v.kind].cost * 0.25 * (1 - v.wear);
    for (const d of Object.values(state.x.gambling.dens)) n += d.bank * 0.9;
    n += cashAway(this.s) * 0.9;
    for (const h of Object.values(state.x.clubs.halls)) n += h.till * 0.9;
    return n;
  }

  // ---------- time and place ----------
  private point(lot: number) { return lotPoint(this.s.city.lots[lotOf(lot)], 0); }
  private away(lot: number) {
    const a = this.point(this.at), b = this.point(lot);
    return ((Math.abs(a.x - b.x) + Math.abs(a.z - b.z)) / SPEED / DAY_SECONDS) * 24;
  }
  private pass(h: number) {
    const s = this.s;
    s.advance(Math.max(h, 0.001));
    const r = s.state.raid;
    // Someone who is awake and close enough turns up for a raid; the rest is up to the guards.
    if (r && r.eta < 1.5 && this.awake() && this.away(r.biz) < r.eta) {
      this.at = r.biz;
      if (this.rng.chance(FIGHT)) s.resolveRaid(true); else { s.resolveRaid(false); s.downed(); this.at = s.city.home; }
    }
  }
  private awake() { return this.s.state.hour >= WAKE || this.s.state.hour < (WAKE + AWAKE) % 24; }
  private goTo(lot: number) { const h = this.away(lot); this.at = lot; if (h > 0) this.pass(h); }
  private did(r: Result) { this.pass(ACT); return r.ok; }
  /** A move that police might see. */
  private risky(lot: number, r: Result) {
    const heat = this.s.state.heat[this.s.district(lot)];
    if (r.ok && this.rng.chance((Math.max(0, heat - SAFE_HEAT) / (100 - SAFE_HEAT)) * CAUGHT)) { this.s.busted(); this.busts++; this.at = this.s.city.home; }
    return this.did(r);
  }
  private get spot() { const p = this.point(this.at); return { x: p.x, y: 0.2, z: p.z }; }

  /** Word of a warrant came. Most of the time the machines and goods are out of the building before the agents are in it. */
  private clearOut() {
    const s = this.s, st = s.state, r = st.x.feds.search; if (!r || r.lot === this.warned) return;
    this.warned = r.lot; if (!this.rng.chance(CLEARED)) return;
    const b = s.bizAt(r.lot), p = this.point(r.lot); if (!b) return;
    this.goTo(r.lot); this.pass(1.5); if (st.x.feds.search !== r) return;
    const near = (c: { x: number; z: number }) => dist2(c.x, c.z, p.x, p.z) < 400, machines = st.furn.filter(f => f.lot === r.lot), crates = st.crates.filter(near), store = { ...b.store };
    st.furn = st.furn.filter(f => f.lot !== r.lot); st.crates = st.crates.filter(c => !near(c)); for (const k of keys<Item>(b.store)) b.store[k] = 0;
    conductSearch(s); this.warned = -1;
    st.furn.push(...machines); st.crates.push(...crates); Object.assign(b.store, store); this.pass(1.5);
  }
  private warned = -1;
  private step(bed: number) {
    if (this.route.hunted) { if (!this.s.state.x.feds.search) this.warned = -1; this.clearOut(); }
    if (me(this.s).clean < 0.75 && this.s.state.dirty > 100) { this.s.state.dirty -= WASH; me(this.s).clean = 1; } // some laundromat is always on the way

    const s = this.s, moves = this.moves().filter(m => m.value > 0);
    let best: [string, Move] | null = null, top = 0;
    for (const m of moves) {
      const rate = m.value / (this.away(m.lot) + m.hours + 0.05);
      if (rate > top) { top = rate; best = [m.label, m]; }
    }
    if (!best) return this.pass(Math.min(0.5, Math.max(0.01, bed - s.now())));
    const t = s.now(), was = s.state.dirty + s.state.bank, [label, m] = best;
    this.goTo(m.lot); m.run(); this.pass(0.02);
    this.spent[label] = (this.spent[label] ?? 0) + s.now() - t;
    this.cash[label] = (this.cash[label] ?? 0) + s.state.dirty + s.state.bank - was;
  }

  // ---------- what the player holds ----------
  /** Rooms with machines, or that could have them. */
  private rooms() { return this.s.state.biz.filter(b => b.status === 'owned'); }
  private machines() { return this.s.state.furn.filter(f => FURN[f.kind].recipe); }
  private manned(lot: number) { return this.s.crew().some(p => p.crew === 'operator' && p.post === lot && working(this.s, p)); }
  /** Whether somebody gets round to this machine, so the player can leave it alone. */
  private tended(f: Furn) { return this.s.crew().some(p => p.crew === 'operator' && p.post === f.lot && working(this.s, p) && looksAfter(this.s, p, f)); }
  private onMe(k: Item) { return this.s.carrying(k) + this.s.state.trunk.reduce((n, c) => n + (c.item === k ? c.n : 0), 0); }
  /** Stock to hold back so the next machine in the chain is never idle. */
  private keep(k: Item) { return (k === 'weed' && this.firstTrade ? SMUGGLING.swaps[0].n : 0) + this.machines().reduce((n, f) => n + 2 * (needsOf(f.kind)[k] ?? 0), 0); }
  /** The docks are open, but want to see goods before they send for any. Somebody who can't pay for the trade yet sells first. */
  private get firstTrade() { const x = this.s.state.x.smuggling; return !!this.route.smuggle && x.open.sea && !x.swaps && this.s.state.dirty >= TRADE_CASH; }
  private spare(k: Item) {
    const rest = this.s.state.crates.reduce((n, c) => n + (c.item === k ? c.n : 0), 0) + this.rooms().reduce((n, b) => n + b.store[k], 0);
    return Math.max(0, Math.min(this.onMe(k), this.onMe(k) + rest - this.keep(k)));
  }
  private worthOf(k: Item) { return ITEMS[k].price * 0.85; }
  /** What this route has to sell. */
  private low = false;
  /** Lying low: sells nothing agents chase from the time they talk to judges until the file has thinned out. */
  private hiding() { const n = this.s.state.x.feds.file; this.low = !!this.route.hunted && (this.low ? n > 45 : n > 62); return this.low; }
  private wares(): Item[] {
    const r = this.route, out = new Set<Item>();
    for (const f of this.machines()) for (const k of keys<Item>(FURN[f.kind].recipe!.out)) out.add(k);
    if (out.has('weed')) out.add('shake');
    if (r.burgle) for (const k of ['hot', 'weed', 'burners'] as Item[]) out.add(k);
    const open = this.s.state.x.smuggling.open; if (r.smuggle && (open.sea || open.rail)) for (const k of ['whisky', 'cigars', 'watches', ...SMUGGLING.imports.rail, ...SMUGGLING.swaps.map(w => w.get)] as Item[]) out.add(k);
    return this.hiding() ? [...out].filter(k => !FEDS.dealt[k]) : [...out];
  }
  private margin(kind: FurnKind) {
    const r = FURN[kind].recipe!;
    return r.cash + (r.clicks ?? 0) * 3.5 + keys<Item>(r.out).reduce((n, k) => n + r.out[k]! * this.worthOf(k), 0) - keys<Item>(r.needs).reduce((n, k) => n + r.needs[k]! * ITEMS[k].price, 0);
  }
  /** Put a crate from the trunk in your hands if it holds this. */
  private fetch(k: Item) {
    const s = this.s, i = s.state.trunk.findIndex(c => c.item === k);
    if (i < 0) return false;
    this.freeHands();
    return !s.state.hand && this.did(s.fromTrunk(i));
  }
  private freeHands() {
    const s = this.s;
    if (!s.state.hand) return;
    if (!this.did(s.toTrunk())) s.drop(this.spot);
  }

  // ---------- choosing ----------
  private moves(): (Move & { label: string })[] {
    const { s, route } = this, st = s.state, out: (Move & { label: string })[] = [];
    const add = (label: string, lot: number, value: number, hours: number, run: () => void) => { if (value > 0) out.push({ label, lot, value, hours, run }); };
    // They keep to town: an errand through the tunnel takes hours, and these players would make one for a single sale.
    const wares = this.wares(), here = st.biz.filter(b => !s.city.corners[s.lot(b).corner].roads && b.status !== 'shut' && (!s.isClosed(b) || (s.afterHours(b) && b.closedUntil <= s.now()))); // the bank has a cash machine

    // Sell.
    for (const b of here) {
      if (b.owner < 0 || !s.canDeal(b)) continue;
      let v = 0, n = 0;
      for (const k of wares) if (b.demand[k]) { const q = Math.min(this.spare(k), b.demand[k]!); if (q) { v += q * s.price(b, k); n++; } }
      if (n) add('sell', b.lot, v, ACT * (n + 1), () => this.sellAt(b, wares));
    }
    if (route.wholesale) for (const b of here) {
      if (b.faction < 1) continue;
      const g = b.faction as Gang, k = wares.sort((x, y) => this.spare(y) * ITEMS[y].price - this.spare(x) * ITEMS[x].price)[0];
      if (!k || this.spare(k) < 4) continue;
      const v = this.spare(k) * ITEMS[k].price * 0.65;
      if (v <= st.gangCash[g]) add('wholesale', b.lot, v * 0.8, ACT * 2, () => { for (let i = 0; i < 9 && this.spare(k) > 0; i++) if ((s.carrying(k) < 1 && !this.fetch(k)) || !this.risky(b.lot, s.wholesale(g, k))) break; });
    }

    // Money made online needs a phone, not a trip.
    const o = st.online, coins = o.coins * o.coinPrice, dump = Math.min(o.clicks, Math.max(0, (o.clickRate - 0.55) / ONLINE.clickWear)), ads = clickQuote(s, dump);
    if (coins > 60 && o.coinPrice > 30) add('online', this.at, coins, ACT, () => { this.did(sellCoins(s, 1e9)); });
    if (ads.pay > 100) add('online', this.at, ads.pay, ACT, () => { this.did(sellClicks(s, dump)); });
    const power = renderPower(s), owed = o.gigs.reduce((n, g) => n + (g.taken ? g.left : 0), 0);
    if (power) for (const g of o.gigs) if (!g.taken && o.gigs.filter(x => x.taken).length < 3 && owed + g.frames < power * g.days * 0.9) add('online', this.at, g.pay, ACT, () => { this.did(takeGig(s, g.id)); });

    // Work the machines, and unpack anything delivered.
    for (const b of this.rooms()) {
      let v = 0, t = ACT;
      for (const f of s.furnIn(b.lot)) {
        const r = FURN[f.kind].recipe; if (!r) continue;
        if (f.done && !this.tended(f)) { v += f.done * (r.cash + keys<Item>(r.out).reduce((n, k) => n + r.out[k]! * this.worthOf(k), 0)); t += ACT * 2; }
        const lots = Math.min(3, ...keys<Item>(r.needs).map(k => Math.floor((this.near(k, b) + (f.load[k] ?? 0)) / r.needs[k]!)));
        const has = Math.min(...keys<Item>(r.needs).map(k => Math.floor((f.load[k] ?? 0) / r.needs[k]!)));
        if (lots > has && (!this.tended(f) || keys<Item>(r.needs).some(k => ITEMS[k].illegal && this.onMe(k) > 0))) { v += (lots - has) * this.margin(f.kind); t += ACT * 2; }
      }
      const front = this.point(b.lot);
      const boxes = st.crates.filter(c => c.furn && dist2(c.x, c.z, front.x, front.z) < 100);
      if (boxes.length) { v += 400 * boxes.length; t += ACT * 3 * boxes.length; }
      // Nothing more fits in a full trunk, so what is in it is sold first.
      if (st.trunk.length < 7) for (const k of wares) { const q = Math.min(24, this.loose(k, b) - this.keep(k)); if (q >= 5 && this.onMe(k) < 12) { v += q * this.worthOf(k) * 0.7; t += ACT * 2; } }
      if (v && (this.stuck.get(b.lot) ?? 0) < s.now()) add('work', b.lot, v, t, () => this.workAt(b, wares));
    }

    // Buy supplies.
    const wants = this.supplies();
    for (const b of here) {
      let v = 0, n = 0;
      if (st.trunk.length < 7 && (b.faction <= 0)) for (const k of BIZ[s.kind(b)].sells) if (wants[k] && b.stock[k] && st.dirty > s.shelfPrice(b, k)) { v += wants[k]!.value * Math.min(1, (b.stock[k]! + 0.01) / wants[k]!.n); n++; }
      if (n) add('supplies', b.lot, v * 0.8, ACT * 2 * n, () => {
        for (const k of BIZ[s.kind(b)].sells) for (let i = 0; i < 3 && (this.supplies()[k]?.n ?? 0) > 0; i++) { this.freeHands(); const n = this.supplies()[k]?.n ?? 0; if (n <= 0 || !this.did(s.buyGoods(b, k, n, this.spot))) break; }
        this.freeHands(); this.greet(b);
      });
    }

    // Jobs.
    if (route.jobs) {
      for (const j of st.jobs) if (j.kind !== 'fetch' || s.carrying(j.item) >= j.n) add('jobs', j.target, j.pay + 30, ACT * 2, () => { this.risky(j.target, s.finishJob(j)); });
      if (st.jobs.length < 3) for (const b of here) {
        const p = st.people[b.owner];
        if (b.faction === -1 && p && p.rel >= 0 && !s.jobFrom(p)) add('jobs', b.lot, 45, ACT * 2, () => { this.greet(b); this.did(s.askForWork(p)); });
      }
    }

    // Crime.
    if (route.burgle && st.trunk.length < 6) for (const l of s.city.lots) {
      if (l.biz) continue;
      // One home in each building: its ground-floor flat, or the first one upstairs.
      const place = unitOf(s.city, l.id) ? l.id : [...planOf(s.city, l.id).units.values()].find(u => u.level > 0)?.place;
      if (place === undefined) continue;
      if (s.bizAt(place) || (st.robbed[place] ?? -9) > st.day - 4) continue;
      const heat = st.heat[s.district(place)];
      if (heat < 60) add('burgle', place, (route.build.strip || route.build.crucible ? 450 : 200) * (1 - heat / 120), 1, () => this.burgleAt(place));
    }
    if (route.heist && isFull(s) && st.dirty > (this.drill ? 0 : 1000) && s.state.heat[s.district(theBank(s.city)!.id)] < 60) add('heist', theBank(s.city)!.id, 6000, HEIST_HOURS, () => this.rob());
    if (this.stash && st.x.heist.marked < s.now() && !st.hand) add('count', s.city.home, this.stash * ITEMS.loot.price, ACT * 4, () => { for (; this.stash > 0;) { const n = Math.min(this.stash, ITEMS.loot.crate); this.stash -= n; st.hand = { item: 'loot', furn: null, n }; this.did(countOut(s)); } });
    if (route.chop) this.chopMoves(here, add);
    if (route.threaten) for (const b of here) {
      const p = st.people[b.owner];
      if (b.faction !== -1 || !p || p.rel >= s.trustFor('deal', p) || (this.scared.get(p.id) ?? -9) > st.day - 3 || st.heat[s.district(b.lot)] > 60) continue;
      add('threaten', b.lot, 65, ACT, () => { this.scared.set(p.id, st.day); s.crime(s.district(b.lot), 10); this.risky(b.lot, s.threaten(p)); });
    }
    if (route.pockets) {
      const district = s.district(this.at), heat = st.heat[district], b = here.filter(q => pawnQuote(s, q).pay > 40).sort((x, y) => pawnQuote(s, y).pay - pawnQuote(s, x).pay)[0];
      if (b) add('pawn', b.lot, pawnQuote(s, b).pay, ACT, () => { this.did(pawn(s, b)); });
      // Found jewelry rides in the pockets and sells piece by piece.
      for (const item of JEWELRY) if (st.bag[item] > 0) { const q = here.find(x => jewelryPrice(s, x, item) > 0 && !isStraight(s, x)); if (q) add('pawn', q.lot, jewelryPrice(s, q, item) * st.bag[item], ACT, () => { while (st.bag[item] > 0 && this.did(sellJewelry(s, q, item))); }); }
      if (heat < 60 && st.x.street.loot.length < LOOT_ROOM) add('pockets', this.at, 30 * (1 - heat / 120), LIFT, () => this.robSomebody(district));
    }
    this.rackets(here, add);
    if (route.takeover && st.health > 60 && st.day > 5) for (const b of here) if (b.faction > 0 && st.influence[s.lot(b).corner][0] > 0.5)
      add('takeover', b.lot, 160, 1, () => { if (this.rng.chance(FIGHT)) { s.crime(s.district(b.lot), 6); this.risky(b.lot, s.takeOver(b)); } else { s.downed(); this.at = s.city.home; } });

    if (route.house) this.houseMoves(add);
    this.crewMoves(add); if (route.schemes) this.schemeMoves(add);
    if (route.vans) this.vanMoves(here, add);
    if (route.club) this.clubMoves(wares, add);
    if (route.fixer) this.fixerMoves(here, add);
    if (route.builds) this.upgradeMoves(here, add);
    if (route.smuggle) this.smuggleMoves(add);
    // A smuggler saves up for the first way in before putting money into anything else.
    const saving = route.smuggle && !st.x.smuggling.open.sea; this.growth(here, wares, saving ? (label, ...m) => { if (!['fronts', 'shops', 'bank', 'launder'].includes(label)) add(label, ...m); } : add);
    return out;
  }
  /** Envelopes to pick up, corners to grow into, and shops that should be paying. */
  private rackets(here: Biz[], add: (label: string, lot: number, value: number, hours: number, run: () => void) => void) {
    const { s, route } = this, st = s.state;
    for (const lot of waiting(s)) {
      const n = tillOf(s, lot);
      if (n >= 50) add('envelopes', lot, n, ACT, () => { this.did(settle(s, lot)); });
      else if (n < 0 && st.dirty > -n + 60 && (frontAt(s, lot)?.red ?? 0) >= 2) add('envelopes', lot, 150, ACT, () => { this.did(settle(s, lot)); });
    }
    // More corners mean more crew and more shops that can pay, as long as the front can carry them.
    for (const b of here) if (b.status === 'front' && b.faction === 0) {
      const f = frontAt(s, b.lot)!; if (f.next >= 0 || f.grown.length >= f.most) continue;
      const best = around(s, b.lot).filter(c => c.is === 'open').sort((x, y) => y.shops.length - x.shops.length)[0], floor = route.protect ? -45 : -15;
      if (best && dailyTake(s, b.lot) - cornerCost(s, best.id) > floor) add('grow', b.lot, 60 + (route.protect ? best.shops.length * 60 : 0), ACT, () => { this.did(grow(s, b.lot, best.id)); });
    }
    if (route.protect) for (const b of here) {
      const p = st.people[b.owner]; if (b.faction !== -1 || !p || b.protect || s.isClosed(b) || s.control(s.lot(b).corner) !== 0) continue;
      const said = refusalOf(s, b.lot);
      if (!said || p.rel >= s.trustFor('protect', p)) { if (!this.never.has(p.id)) add('protect', b.lot, PROTECTION * 5, ACT, () => { if (!this.did(s.askProtection(b)) && !Number.isFinite(grit(p))) this.never.add(p.id); }); }
      else if (route.smash && canPush(s, b) && !this.never.has(p.id) && st.health > 50 && st.heat[s.district(b.lot)] < 60) add('smash', b.lot, PROTECTION * 5, WRECK, () => { this.pass(WRECK); s.crime(s.district(b.lot), 16); const r = push(s, b); this.did(r); this.risky(b.lot, { ok: true, text: '' }); });
    }
  }
  private near(k: Item, b: Biz) { return this.onMe(k) + this.loose(k, b); }
  /** Goods lying in a room or on its racks. */
  private loose(k: Item, b: Biz) {
    const p = this.point(b.lot);
    return (this.pours(b, k) ? 0 : b.store[k]) + this.s.state.crates.reduce((n, c) => n + (c.item === k && dist2(c.x, c.z, p.x, p.z) < 400 ? c.n : 0), 0);
  }
  private supplies() {
    const out: Partial<Record<Item, { n: number; value: number }>> = {};
    for (const f of this.machines()) {
      if (this.tended(f)) continue;
      const r = FURN[f.kind].recipe!;
      for (const k of keys<Item>(r.needs)) if (!ITEMS[k].illegal) {
        const w = (out[k] ??= { n: 0, value: 0 }), lack = 3 * r.needs[k]! - (f.load[k] ?? 0);
        if (lack > 0) { w.n += lack + (k === 'water' ? 1 : 0); w.value += (lack / r.needs[k]! / keys(r.needs).length) * Math.max(0, this.margin(f.kind)); }
      }
    }
    for (const k of keys<Item>(out)) {
      const w = out[k]!, have = this.onMe(k) + this.s.state.crates.reduce((n, c) => n + (c.item === k ? c.n : 0), 0), want = w.n;
      w.n -= have; if (w.n <= 0) delete out[k]; else w.value *= w.n / want;
    }
    return out;
  }

  // ---------- doing ----------
  private greet(b: Biz) {
    const s = this.s, p = s.state.people[b.owner];
    if (!p) return;
    if (p.chatDay !== s.state.day) this.did(s.chat(p));
    // Favors buy introductions to people who would trade.
    const wares = this.wares();
    while (p.favors > (this.route.fronts && p.rel >= s.trustFor('front', p) && b.status === 'free' ? 1 : 0)) {
      const q = s.introductions(p).map(x => ({ x, v: x.job === 'owner' && x.rel > -5 ? this.appeal(s.bizAt(x.lot), wares) : 0 })).sort((a, c) => c.v - a.v)[0];
      if (!q || q.v <= 0) break;
      this.did(s.introduce(p, q.x));
    }
  }
  /** What a shop would pay this route on one full visit. */
  private appeal(b: Biz | undefined, wares: Item[]) {
    if (!b || b.faction > 0 || b.status === 'shut') return 0;
    const buys = BIZ[this.s.kind(b)].buys;
    return wares.reduce((n, k) => n + (buys[k] ?? 0) * 0.6 * ITEMS[k].price, 0);
  }
  private sellAt(b: Biz, wares: Item[]) {
    const s = this.s;
    if (this.route.tier && s.tierOf(b) !== this.route.tier) this.did(s.setTier(b, this.route.tier));
    for (const k of wares) for (let i = 0; i < 8 && this.spare(k) > 0 && (b.demand[k] ?? 0) > 0; i++) {
      if (s.carrying(k) < 1 && !this.fetch(k)) break;
      if (!this.risky(b.lot, s.sell(b, k))) break;
      if (this.at !== b.lot) return;
    }
    this.greet(b);
  }
  private workAt(b: Biz, wares: Item[]) {
    const { s } = this, st = s.state, p = this.point(b.lot), manned = this.manned(b.lot), before = this.sign(b), lying = this.hiding();
    // Pests would eat the plants: buy a can off the shelf if there is none in the pockets, and spray.
    if (this.s.furnIn(b.lot).some(f => f.kind === 'planter') && pestsAt(this.s, b.lot) && this.s.state.dirty > 100) { if (!this.s.state.bag.bugspray) { this.s.state.dirty -= ITEMS.bugspray.price; this.s.state.bag.bugspray++; this.pass(ACT); } spray(this.s, b.lot); }
    // Keep dirty places swept with a broom so filth doesn't bring pests or cost customers.
    if (dirtAt(s, b.lot) >= DIRT.warnAt && (hasTool(s) || st.dirty > 100)) {
      if (!hasTool(s)) { buyTool(s, 'broom'); this.pass(ACT); }
      for (let i = 0; i < 30 && dirtAt(s, b.lot) >= 20; i++) {
        const spot = patchesOf(s, b.lot).find(p => wipedOf(s, b.lot, p.id) !== FULL);
        if (!spot) break;
        cleanSpot(s, b.lot, spot.id);
      }
    }
    this.freeHands();
    // Leave junk, boxed furniture and, when the trunk is crowded, supplies.
    for (let i = st.trunk.length - 1; i >= 0; i--) {
      const { item } = st.trunk[i], junk = !item || (!wares.includes(item) && !this.keep(item));
      if ((junk || (st.trunk.length > 3 && this.keep(item))) && this.did(s.fromTrunk(i))) { if (junk && item) st.hand = null; else s.drop(this.spot); }
    }
    for (const c of st.crates.filter(x => x.furn && dist2(x.x, x.z, p.x, p.z) < 100)) {
      const spot = this.space(b.lot, c.furn!);
      if (!spot) continue;
      if (this.did(s.pickUp(c.id)) && !this.did(s.place(b.lot, ...spot))) s.drop(this.spot);
    }
    const mine = s.furnIn(b.lot).filter(f => FURN[f.kind].recipe), rack = s.furnIn(b.lot).find(f => f.kind === 'shelf');
    for (const f of mine) if (f.done && !this.tended(f)) { const trim = this.route.hands && f.kind === 'planter'; if (trim) this.pass(HANDS); this.did(s.collect(f, this.spot, trim ? SKILL : 0)); this.freeHands(); }
    for (const f of mine) for (const k of keys<Item>(needsOf(f.kind))) if ((!this.tended(f) || ITEMS[k].illegal) && !(lying && drawsAgents(f.kind))) this.feed(b, f, k);
    if (this.route.hands) for (const f of mine) if (canWork(f)) { this.pass(HANDS); workByHand(f, SKILL); }
    for (const f of mine) if (f.kind === 'planter' && f.left && wetness(f) < 0.4 && !(watered(s, f) && rackWater(s, b.lot)) && drawWater(s, b.lot, true)) { this.pass(HANDS / 2); f.wet = 0.9; }
    // Load up to sell, and rack the rest where a crew can use it.
    this.freeHands();
    for (const k of wares.sort((x, y) => ITEMS[y].price - ITEMS[x].price)) {
      const free = () => this.loose(k, b) - this.keep(k);
      while (this.onMe(k) < ITEMS[k].crate * 2 && st.trunk.length < 7 && free() >= 5) {
        const c = st.crates.find(x => x.item === k && dist2(x.x, x.z, p.x, p.z) < 400);
        if (!this.did(c ? s.pickUp(c.id) : s.takeFromStore(b, k, this.spot))) break;
        this.freeHands();
      }
    }
    if (rack && manned) for (const c of st.crates.filter(x => x.item && dist2(x.x, x.z, p.x, p.z) < 400)) {
      if (s.storeRoom(b) < c.n + 12 || !this.did(s.pickUp(c.id))) break;
      this.did(s.load(rack)); this.freeHands();
    }
    if (this.sign(b) === before) this.stuck.set(b.lot, s.now() + 3);
  }
  /** Changes whenever a visit got something done. */
  private sign(b: Biz) {
    const st = this.s.state;
    return JSON.stringify([st.trunk, st.bag, b.store, st.crates.length, this.s.furnIn(b.lot).map(f => [f.load, f.done])]);
  }
  private feed(b: Biz, f: Furn, k: Item) {
    const { s } = this, need = needsOf(f.kind)[k]!, p = this.point(b.lot);
    for (let i = 0; i < 6 && (f.load[k] ?? 0) < need * 3 - 0.5; i++) {
      if (s.carrying(k) < 1 && !this.fetch(k)) {
        const c = s.state.crates.find(x => x.item === k && dist2(x.x, x.z, p.x, p.z) < 400);
        this.freeHands();
        if (s.state.hand || !(c ? this.did(s.pickUp(c.id)) : !this.manned(b.lot) && this.did(s.takeFromStore(b, k, this.spot)))) return;
      }
      if (!this.did(s.load(f))) return;
    }
  }
  /** Somebody on the pavement: most have a pocket picked, and some are held up. */
  private robSomebody(district: number) {
    const s = this.s, who = this.rng.pick(s.state.people.filter(p => p.job === 'street' && !p.crew && !isEmptied(s, p))), m = { person: who ?? null, kind: 'civ', bag: this.rng.chance(0.4), district }, rand = () => this.rng.next();
    this.pass(LIFT); if (!who) return; const all = rollPockets(s, m, rand);
    if (this.rng.chance(HOLDUP)) { all.push(...rollWorn(s, m, rand)); s.crime(district, 3); mugged(s, who, district); for (const t of all) keep(s, t, who); this.risky(this.at, { ok: true, text: '' }); return; }
    const n = Math.min(all.length, this.rng.int(2, 4)); for (const t of all.slice(0, n)) keep(s, t, who); s.crime(district, 1 + n * 0.5);
    if (this.rng.chance(FELT)) { s.crime(district, 5); s.feel(who, -10, CAUGHT_LIFTING); this.risky(this.at, { ok: true, text: '' }); }
  }
  private burgleAt(lot: number) {
    const { s } = this, from = s.state.nextId;
    if (!this.risky(lot, s.burgle(lot)) || this.at !== lot) return;
    // A third of the time somebody is home and calls it in.
    s.crime(s.district(lot), 9);
    this.pass(ACT * (this.rng.chance(0.35) ? 11 : 6));
    for (const c of s.state.crates.filter(x => x.id >= from && this.wares().includes(x.item!))) { this.freeHands(); if (!this.did(s.pickUp(c.id))) return; if (s.state.trunk.length > 6) break; }
    this.freeHands();
  }
  private drill = false; private stash = 0;
  /** At night, by the side door. When the alarm goes, half the boxes are left behind. */
  private rob() {
    const { s } = this; this.freeHands(); if (!this.drill) { if (!buyDrill(s, this.spot).ok) return; s.state.hand = null; this.drill = true; }
    const quiet = this.rng.chance(QUIET), n = Math.ceil(boxCount(s) * (quiet ? 1 : 0.5)); cutAlarm(s); openStrongroom(s); this.pass(HEIST_HOURS); if (!quiet) ring(s);
    let got = 0; for (let i = 0; i < n; i++) got += emptyBox(s, i);
    if (!quiet && this.rng.chance(RAIDED)) { s.busted(); this.busts++; this.drill = false; this.at = s.city.home; return; }
    endHeist(s, true); this.stash += got;
  }
  /** Each parked car can be taken once every three days. */
  private chopMoves(here: Biz[], add: (label: string, lot: number, value: number, hours: number, run: () => void) => void) {
    const { s } = this, p = this.point(this.at);
    if (s.state.trunk.length && !this.machines().some(f => f.kind === 'lift')) return; // a stolen car comes with its own, empty trunk
    const shops = here.filter(b => (s.kind(b) === 'garage' || s.kind(b) === 'chop') && (s.takesCars(b) || !!s.freeLift(b)) && (b.chopDay !== s.state.day || s.freeLift(b))); if (!shops.length) return;
    let car = -1, near = 1e9;
    s.city.parked.forEach((c, i) => { const d = Math.abs(c.x - p.x) + Math.abs(c.z - p.z); if (d < near && (this.taken.get(i) ?? -9) < s.state.day - 3) { near = d; car = i; } });
    if (car < 0) return;
    const get = (near / SPEED / DAY_SECONDS) * 24 + ACT * 2 + THEFT;
    for (const b of shops) if (s.state.heat[s.district(b.lot)] < 70) add('chop', b.lot, s.freeLift(b) ? 200 : ((CHOP_PAY[0] + CHOP_PAY[1]) / 2) * (s.kind(b) === 'chop' ? CHOP_SHOP_BONUS : 1), get + ACT * 2, () => { this.taken.set(car, s.state.day); this.pass(get); s.crime(s.district(b.lot), this.rng.chance(FUMBLE) ? 11 : 7); this.risky(b.lot, s.chopCar(b)); this.greet(b); });
  }

  /** Bail, doctors, skills and promotions, all by phone. */
  private crewMoves(add: (label: string, lot: number, value: number, hours: number, run: () => void) => void) {
    const { s } = this, st = s.state, likes: Record<string, Skill[]> = { runner: ['quick', 'talker', 'careful'], operator: ['quick', 'solid', 'tough'], guard: ['tough', 'solid', 'careful'], manager: ['solid', 'careful', 'tough'] };
    for (const p of s.crew()) {
      const m = memberOf(s, p), spare = st.dirty - 200;
      if (inJail(s, p) && spare > bailCost(s, p)) add('crew', this.at, 400, ACT, () => { this.did(bail(s, p)); });
      if (isHurt(s, p) && !inJail(s, p) && !m.doctor && spare > doctorCost(s, p)) add('crew', this.at, 300, ACT, () => { this.did(callDoctor(s, p)); });
      if (m.points) { const k = [...(likes[p.crew!] ?? []), ...SKILL_KEYS].find(q => (m.skills[q] ?? 0) < CREW.steps); if (k) add('crew', this.at, 300, ACT, () => { this.did(teach(s, p, k)); }); }
      if (m.level >= CREW.captain && !m.captain) { const post = POST_KEYS.find(k => !lacks(s, p, k) && !s.crew().some(q => memberOf(s, q).captain === k)); if (post) add('crew', this.at, 400, ACT, () => { this.did(promote(s, p, post)); }); }
    }
  }
  /** Starts whatever a captain has in mind and answers by phone, for the best odds that don't cost too much. Bundles left outside are counted out once nobody looks for the numbers. */
  private schemeMoves(add: (label: string, lot: number, value: number, hours: number, run: () => void) => void) {
    const { s } = this, st = s.state, r = runOf(s), home = s.city.home, best: SchemeId[] = ['payroll', 'deeds', 'inside', 'suburbs', 'tip', 'seat', 'outpost', 'dirt'];
    const loot = st.crates.find(c => c.item === 'loot'); if (loot && !this.route.heist && s.now() > st.x.heist.marked) add('schemes', home, loot.n * 90, ACT * 2, () => { st.crates = st.crates.filter(c => c !== loot); st.hand = { item: 'loot', furn: null, n: loot.n }; this.did(countOut(s)); });
    if (r?.asks) { const all = stepOf(r).choices.map((c, i) => ({ i, n: oddsOf(s, r, c, false) - (c.cost ?? 0) / 4000 + (c.goods ?? 0) / 4000, no: cant(s, c) || st.dirty < (c.cost ?? 0) + s.payroll() })).filter(q => !q.no).sort((a, b) => b.n - a.n)[0]; if (all) add('schemes', this.at, 500, ACT, () => { this.did(choose(s, all.i)); }); }
    if (r) return; const id = best.find(q => ideas(s).includes(q) && st.dirty > SCHEMES[q].start + 600 + s.payroll() && !stuckOn(s, q)); if (id) add('schemes', this.at, 500, ACT, () => { this.did(start(s, id, targets(s, id)[0].id)); this.tried[id] = (this.tried[id] ?? 0) + 1; });
  }
  /** Schemes begun, by kind. */ readonly tried: Partial<Record<SchemeId, number>> = {};
  /** Buys something with wheels for each busy place, finds it a driver, and plans the round again every other day as more people come to trust the player. */
  private vanMoves(here: Biz[], add: (label: string, lot: number, value: number, hours: number, run: () => void) => void) {
    const { s } = this, st = s.state, H = haul(s), busy = this.rooms().filter(b => this.manned(b.lot) && s.furnIn(b.lot).some(f => f.kind === 'shelf'));
    for (const v of H.vans) if (v.wear > 0.6 && st.dirty > mendCost(v, 2) + 100) add('vans', this.at, 300, ACT, () => { this.did(tow(s, v)); });
    if (H.vans.length < busy.length) for (const b of here) { if (b.faction > 0) continue; const o = forecourt(s, b).filter(q => !noSpace(s, q.kind) && st.dirty > q.cost + 300 + s.payroll() * 2).sort((x, y) => FLEET[y.kind].room - FLEET[x.kind].room)[0]; if (o) add('vans', b.lot, 700, ACT, () => { this.did(buyVan(s, b, o.kind)); }); }
    const spare = H.vans.find(v => v.driver < 0);
    if (spare) {
      const free = s.crew().find(p => p.crew === 'idle' && !vanOf(s, p)); if (free) add('vans', this.at, 700, ACT, () => { this.did(giveKeys(s, spare, free)); });
      else if (!crewFull(s) && st.dirty > 400) for (const p of st.people) if (p.job === 'street' && !p.crew && p.rel >= -5) add('crew', p.lot, 500, ACT * 4, () => { for (let i = 0; i < 4 && p.rel < 10; i++) if (!this.did(s.gift(p))) return; this.did(s.recruit(p)); });
    }
    busy.forEach((b, i) => {
      let r = H.list.find(q => q.stops[0]?.at === b.lot); const v = r ? vanOf(s, r.driver) : H.vans.find(q => q.driver >= 0 && !H.list.some(x => x.driver === q.driver)); if (!v || (v.run && (this.planned.get(b.lot) ?? -9) > st.day - 2)) return;
      add('vans', this.at, 600 - i, ACT * 6, () => { r ??= newRoute(s); r.driver = v.driver; draft(s, r, b.lot); this.planned.set(b.lot, st.day); if (!v.run) startRoute(s, r); else v.run.stop = Math.min(v.run.stop, r.stops.length - 1); this.pass(ACT * 6); });
    });
  }
  private planned = new Map<number, number>();

  /** What a house should keep in the bank for the tables it has. */
  private float(lot: number) { return 400 + running(this.s, lot).reduce((n, f) => n + ({ cardtable: 60, slots: 250, blackjack: 350, roulette: 1800, dicetable: 700, bookdesk: 450 } as Record<string, number>)[f.kind], 0); }
  private houseMoves(add: (label: string, lot: number, value: number, hours: number, run: () => void) => void) {
    const { s } = this, st = s.state, G = st.x.gambling;
    for (const lot of denLots(s)) {
      const d = denAt(s, lot), want = this.float(lot), lack = want - d.bank, over = d.bank - want; d.float = Math.max(want, 500);
      if (lack > want * 0.4 && st.dirty > 250) add('house', lot, 300, ACT, () => { this.did(putBank(s, lot, Math.min(lack, st.dirty - 100))); });
      if (over > 300) add('house', lot, over * 0.5, ACT, () => { this.did(takeBank(s, lot, over)); });
      // Takings lie about the house in crates until somebody pockets them.
      const loose = Math.min(keptAt(s, lot), pocketRoom(s));
      if (loose > 200) add('house', lot, loose * 0.5, ACT, () => { s.state.dirty += takeKept(s, lot, Math.min(keptAt(s, lot), pocketRoom(s))); this.pass(ACT); });
      if (!managerOf(s, lot) && tablesIn(s, lot).length >= 2 && !crewFull(s) && st.dirty > 500) {
        const free = s.crew().find(p => p.crew === 'idle');
        if (free) add('crew', this.at, 500, ACT, () => { s.assign(free, 'manager', lot); });
        else for (const p of st.people) if (p.job === 'street' && !p.crew && p.rel >= -5 && !G.regulars.some(r => r.who === p.id)) add('crew', p.lot, 500, ACT * 4, () => { for (let i = 0; i < 4 && p.rel < s.trustFor('hire', p); i++) if (!this.did(s.gift(p))) return; if (this.did(s.recruit(p))) s.assign(p, 'manager', lot); });
      }
      const due = G.regulars.filter(r => r.den === lot && !r.promise && (r.stuck >= 0 || (r.trait === 'sharp' && r.nights > 2 && r.up > 100)));
      if (due.length) add('debts', lot, due.reduce((n, r) => n + 100 + r.debt * 0.5, 0), ACT * 2 * due.length, () => { for (const r of due) this.settle(r); });
    }
  }
  /** Winning over the two contacts, then one shipment after another, fetched in person. */
  private smuggleMoves(add: (label: string, lot: number, value: number, hours: number, run: () => void) => void) {
    const { s } = this, st = s.state, x = st.x.smuggling;
    for (const via of VIAS) {
      const p = contact(s, via), h = coming(s, via), d = steps(s, via);
      if (!x.open[via]) {
        if (st.dirty > SMUGGLING.entry * 1.3) add('smuggle', p.lot, 900, ACT * 6, () => { for (let i = 0; i < 9 && p.rel < s.trustFor('deal', p); i++) if (!this.did(s.gift(p))) return; if (!d[1].done && !this.did(s.bribe(districtOf(s, via)))) return; if (this.did(openUp(s, via))) this.assets += SMUGGLING.entry; }); // counted at what it cost, like a shop
        continue;
      }
      if (h?.until && st.trunk.length < 6) add('fetch', p.lot, h.n * this.worthOf(h.item), PICKUP, () => {
        if (h.watched && this.rng.chance(SPOTTED)) { st.crates = st.crates.filter(c => !h.crates.includes(c.id)); s.busted(); this.busts++; this.at = s.city.home; return; }
        for (const c of st.crates.filter(q => h.crates.includes(q.id))) { this.freeHands(); if (!this.did(s.pickUp(c.id))) break; this.freeHands(); }
      });
      if (h || p.rel < 0) continue;
      const stock = this.wares().reduce((n, k) => n + this.onMe(k) * ITEMS[k].price, 0), offers = imports(s, via).map(o => ({ o, v: (o.n * this.worthOf(o.item) - o.cost) * (1 - risk(s, via) * SPOTTED) })).sort((a, b) => b.v - a.v);
      if (offers[0] && stock < 3500 && st.dirty > offers[0].o.cost + 200) add('order', p.lot, offers[0].v, PICKUP + ACT, () => { this.did(sendFor(s, via, offers[0].o.item)); });
      else if (via === 'sea' && !x.swaps) {
        const w = SMUGGLING.swaps[0], home = s.bizAt(s.city.home)!; if (this.near(w.give, home) < w.n || st.dirty < TRADE_CASH) continue;
        add('order', home.lot, 1500, PICKUP + ACT * 6, () => {
          const at = this.point(home.lot); this.freeHands();
          for (const c of st.crates.filter(q => q.item === w.give && dist2(q.x, q.z, at.x, at.z) < 400)) { if (this.onMe(w.give) >= w.n || !this.did(s.pickUp(c.id))) break; this.freeHands(); }
          while (this.onMe(w.give) < w.n && this.did(s.takeFromStore(home, w.give, this.spot))) this.freeHands();
          this.goTo(p.lot); this.did(swap(s, 0, { car: true }));
        });
      }
      else if (via === 'rail') for (const o of exports(s)) { const n = Math.min(o.left, this.spare(o.item)); if (n > 4) add('export', p.lot, n * o.price, ACT * 2, () => { this.risky(p.lot, sendOut(s, o.item, { car: true })); }); }
    }
  }
  /** Goods on a club's racks are for its guests. */
  private pours(b: Biz, k: Item) { return clubLots(this.s).includes(b.lot) && menu(this.s, b.lot).includes(k); }
  private clubMoves(wares: Item[], add: (label: string, lot: number, value: number, hours: number, run: () => void) => void) {
    const { s } = this, st = s.state, lots = clubLots(s), waiting = [...st.orders.map(o => o.furn), ...st.crates.map(c => c.furn), ...st.trunk.map(c => c.furn)].some(k => k && (CLUB_KEYS as string[]).includes(k));
    const buy = (k: FurnKind, lot: number) => { if (!waiting && st.dirty > FURN[k].cost + 200) add('club', this.at, 900, ACT, () => { this.did(s.order(k, lot)); }); };
    if (!lots.length) { if (this.machines().length > 3) { const b = this.rooms().find(r => this.space(r.lot, 'clubbar')); if (b) buy('clubbar', b.lot); } return; }
    for (const lot of lots) {
      const h = hallAt(s, lot), b = s.bizAt(lot)!, next = CLUB_SIZES[h.size + 1], last = h.size + 1 === CLUB_SIZES.length - 1;
      if (h.till > 150) add('club', lot, h.till * 0.8, ACT, () => { this.did(emptyTill(s, lot)); });
      for (const k of menu(s, lot)) {
        const n = Math.min(CLUB.par * 1.5 - b.store[k], s.storeRoom(b), wares.includes(k) ? this.onMe(k) : 0);
        if (n >= 3) add('stock', lot, n * clubPrice(s, lot, k) * 0.7, ACT * 2, () => { let left = Math.floor(n); for (let i = 0; i < 6 && left > 0; i++) { if (s.carrying(k) < 1 && !this.fetch(k)) break; const q = Math.min(left, s.carrying(k)); if (!q) break; s.spend(k, q); b.store[k] += q; left -= q; this.pass(ACT); } this.freeHands(); });
      }
      if (!s.crew().some(p => p.crew === 'manager' && p.post === lot) && capacity(s, lot) >= CLUB.alone && !crewFull(s) && st.dirty > 500) {
        const free = s.crew().find(p => p.crew === 'idle');
        if (free) add('crew', this.at, 500, ACT, () => { s.assign(free, 'manager', lot); });
        else for (const p of st.people) if (p.job === 'street' && !p.crew && p.rel >= -5) add('crew', p.lot, 500, ACT * 4, () => { for (let i = 0; i < 5 && p.rel < s.trustFor('hire', p); i++) if (!this.did(s.gift(p))) return; if (this.did(s.recruit(p))) s.assign(p, 'manager', lot); });
      }
      if (!next || h.work) continue;
      if (!missing(s, lot, h.size + 1, last ? 'supper' : null).length) { if (st.dirty > next.cost + 300) add('club', lot, 1500, ACT, () => { this.did(expand(s, lot, last ? 'supper' : null)); }); continue; }
      const got = (k: FurnKind) => s.furnIn(lot).filter(f => f.kind === k).length, k: FurnKind = next.music && !got('jukebox') ? 'jukebox' : got('booth') < 3 || !this.space(lot, 'dancefloor') ? 'booth' : 'dancefloor';
      if (this.space(lot, k)) buy(k, lot);
    }
  }
  private fixerMoves(here: Biz[], add: (label: string, lot: number, value: number, hours: number, run: () => void) => void) {
    const { s } = this, st = s.state, m = st.x.missions, now = s.now(), giver = (j: Big) => st.people[j.giver];
    for (const j of m.jobs) {
      const lot = giver(j).lot;
      if (j.ready) { add('bigger jobs', lot, 500, ACT, () => { const r = rewardsOf(s, j); this.did(claimBig(s, j, r.find(x => x.kind === 'skill') ?? r.find(x => x.kind === 'cash') ?? r[0])); }); continue; }
      if (j.pick && !j.pick.taken) add('bigger jobs', j.pick.lot, 260, ACT * 2, () => { this.did(collect(s, j)); });
      else if (j.kind === 'run' || j.kind === 'fetch') add('bigger jobs', j.stops[0], 250, ACT, () => { this.risky(j.stops[0], dropOff(s, j, j.stops[0])); });
      if (j.kind === 'stock' && this.onMe(j.item) >= 1) add('bigger jobs', lot, Math.min(this.onMe(j.item), j.n - j.got) * ITEMS[j.item].price * 1.4, ACT * 3, () => { for (let i = 0; i < 6 && !j.ready; i++) { if (s.carrying(j.item) < 1 && !this.fetch(j.item)) break; if (!this.did(giveBig(s, j))) break; } this.freeHands(); });
      if (j.kind === 'money' && st.dirty > j.n + 200) add('bigger jobs', lot, 300, ACT, () => { this.did(giveBig(s, j)); });
      if (j.kind === 'guard' && now > j.due - 1) add('bigger jobs', lot, 600, 1, () => { this.pass(Math.max(0, j.due - s.now()) + 1); if (!m.jobs.includes(j) || j.ready) return; const won = this.rng.chance(FIGHT); guardEnd(s, j, won); if (!won) { s.downed(); this.at = s.city.home; } });
      if (j.kind === 'car') add('bigger jobs', lot, 300, THEFT * 2, () => { this.pass(THEFT * 2); this.risky(lot, handCar(s, j, j.car)); });
    }
    if (m.jobs.length < 3) for (const b of here) {
      const p = st.people[b.owner]; if (b.faction !== -1 || !p || bigFrom(s, p)) continue; const o = offerFrom(s, p); if (typeof o === 'string' || o.kind === 'turf' || (o.kind === 'stock' && !this.wares().includes(o.item)) || (o.kind === 'money' && st.dirty < o.n * 3)) continue;
      add('bigger jobs', b.lot, 200, ACT * 2, () => { this.greet(b); this.did(takeBig(s, p)); });
    }
    const q = m.party; if (q && !q.going && st.dirty > q.cost * 3) accept(s);
    if (q?.going && partyOn(s) && !q.met.length && st.dirty > q.cost) add('evenings out', q.place, 400, 1, () => { if (!this.did(join(s))) return; for (const i of q.guests) if (q.talks > 0) this.did(mingle(s, st.people[i])); this.did(thankHost(s)); });
    for (const h of m.hotels) {
      const p = st.people[h.who], d = h.deal, want = tastesOf(s, h).find(k => this.wares().includes(k)); if (!want && !d) continue;
      if (d && d.got < d.n && this.onMe(d.item) >= 1) add('hotels', h.lot, Math.min(this.onMe(d.item), d.n - d.got) * hotelPrice(s, h, d.item), ACT * 3, () => { for (let i = 0; i < 6 && d.got < d.n; i++) { if (s.carrying(d.item) < 1 && !this.fetch(d.item)) break; if (!this.did(supply(s, h))) break; } this.freeHands(); });
      if (!d && want && p.rel >= HOTEL.trust && this.machines().length > 3) add('hotels', h.lot, orderSize(h, want) * ITEMS[want].price, ACT, () => { this.did(signHotel(s, h, want)); });
      if (!d && want && p.rel < HOTEL.trust && p.chatDay !== st.day && st.dirty > 300) add('hotels', h.lot, 120, ACT * 2, () => { this.did(s.chat(p)); this.did(s.gift(p)); });
    }
  }
  /** What a builder puts in first. */
  private readonly plans: UpgradeId[] = ['line', 'filters', 'wiring', 'racks'];
  private upgradeMoves(here: Biz[], add: (label: string, lot: number, value: number, hours: number, run: () => void) => void) {
    const { s } = this, st = s.state, want: Partial<Record<Item, number>> = {}, spareCash = st.dirty - s.payroll() * 2 - 500;
    for (const b of this.rooms()) {
      const w = siteAt(s, b.lot), busy = s.furnIn(b.lot).filter(f => FURN[f.kind].recipe), shop = BIZ[s.kind(b)].income > 0;
      if (w?.work && count(w.work.need)) {
        const { need } = w.work, have = keys<Item>(need).filter(k => this.onMe(k) > 0); for (const k of keys<Item>(need)) want[k] = (want[k] ?? 0) + need[k]!;
        if (have.length) add('building', b.lot, 300 * have.length, ACT * 3 * have.length, () => { for (const k of have) for (let i = 0; i < 6 && w.work && need[k]; i++) { if (s.carrying(k) < 1 && !this.fetch(k)) break; if (!this.did(deliver(s, b.lot))) break; } this.freeHands(); });
      } else if (w?.work && !cantHelp(s, b.lot)) add('building', b.lot, 60, HANDS, () => { this.pass(HANDS); this.did(lendHand(s, b.lot, SKILL)); });
      if (w && count(w.waiting)) for (const k of keys<Item>(w.waiting)) if (st.trunk.length < 5 && (this.supplies()[k] || want[k])) add('side goods', b.lot, w.waiting[k]! * ITEMS[k].price, ACT * 2, () => { this.freeHands(); this.did(takeWaiting(s, b.lot, k, this.spot)); this.freeHands(); });
      if (w?.work || spareCash < 0 || (busy.length < 4 && !shop)) continue;
      if (!s.has(b.lot, 'workbench')) { if (!st.orders.some(o => o.furn === 'workbench') && !st.crates.some(c => c.furn === 'workbench') && this.space(b.lot, 'workbench')) add('building', this.at, 400, ACT, () => { this.did(s.order('workbench', b.lot)); }); continue; }
      const next = busy.find(f => !cantImprove(s, f)), id = ([...(busy.length >= 4 ? this.plans : []), ...(shop ? ['refit' as const] : [])]).find(k => !blocked(s, b, k) && UPGRADES[k].cost < spareCash);
      if (id) add('building', b.lot, 400, ACT, () => { this.did(startUpgrade(s, b, id)); }); else if (next) add('building', b.lot, 300, ACT, () => { this.did(improve(s, next)); });
    }
    const lacks = (k: Item) => (want[k] ?? 0) - this.onMe(k);
    for (const b of here) if (b.faction <= 0 && st.trunk.length < 6) { const got = MATERIALS.filter(k => lacks(k) > 0 && (b.stock[k] ?? 0) >= 1 && BIZ[s.kind(b)].sells.includes(k) && st.dirty > s.shelfPrice(b, k) * 4); if (got.length) add('materials', b.lot, 250 * got.length, ACT * 2 * got.length, () => { for (const k of got) for (let i = 0; i < 2 && lacks(k) > 0; i++) { this.freeHands(); if (!this.did(s.buyGoods(b, k, lacks(k), this.spot))) break; } this.freeHands(); }); }
  }
  private settle(r: Gambler) {
    const { s } = this; if (r.stuck < 0) { this.did(throwOut(s, r)); return; }
    const asks = asksFor(s, r), pick = (['shop', 'front', 'cash'] as const).map(k => asks.find(a => a.kind === k)).find(Boolean)!, owner = s.state.people[r.who].job === 'owner';
    // Somebody with a business is worth more once they owe more.
    if (owner && r.tier < 2 && asks.length) this.did(forgive(s, r)); else this.did(ask(s, r, pick.kind));
  }

  // ---------- growing ----------
  private space(lot: number, kind: FurnKind): [number, number, number] | null {
    if (powerShort(this.s, lot, kind)) return null;
    const w = lotFrame(this.s.city.lots[lot]).w;
    for (const rot of [0, 1]) for (let v = 0.9; v < 7; v += 0.35) for (let u = 0.7; u < w; u += 0.35) if (this.s.fits(lot, kind, u, v, rot)) return [u, v, rot];
    return null;
  }
  private full = new Map<string, number>();
  private roomFor(kind: FurnKind) {
    const st = this.s.state;
    return this.rooms().find(b => {
      const coming = st.orders.filter(o => o.lot === b.lot).length + st.crates.filter(c => c.furn).length, key = `${b.lot}${kind}`, count = this.s.furnIn(b.lot).length;
      if (coming > 1 || count >= 14 || this.full.get(key) === count) return false;
      if (kind === 'lift' && !['garage', 'chop'].includes(this.s.kind(b))) return false;
      if (this.space(b.lot, kind)) return true;
      this.full.set(key, count); return false;
    });
  }
  private growth(here: Biz[], wares: Item[], add: (label: string, lot: number, value: number, hours: number, run: () => void) => void) {
    const { s, route } = this, st = s.state, at = this.at;
    const made = (k: FurnKind) => st.furn.filter(f => f.kind === k).length + st.orders.filter(o => o.furn === k).length + st.crates.filter(c => c.furn === k).length;
    const kinds = keys<FurnKind>(route.build), total = kinds.reduce((n, k) => n + made(k), 0);
    const stock = wares.reduce((n, k) => n + ITEMS[k].price * Math.max(0, this.onMe(k) + this.rooms().reduce((q, b) => q + this.loose(k, b), 0) - this.keep(k)), 0);
    const resting = this.machines().filter(f => !f.left && !f.done).length;
    const flow = Math.max(300, total * 160), glut = stock > flow * 2, crew = s.crew(), wages = s.payroll() * 2;

    // Machines come by phone, so ordering takes no travel.
    if (kinds.length && total < (route.machines ?? 0) && !glut && resting < 3 && st.orders.length < 3) {
      const k = kinds.sort((a, b) => made(a) / route.build[a]! - made(b) / route.build[b]!)[0], b = st.dirty >= FURN[k].cost + 60 + wages ? this.roomFor(k) : undefined;
      if (b) add('machines', at, 1000, ACT, () => { this.did(s.order(k, b.lot)); });
    }
    // A sensible player protects each computer once it is worth something.
    for (const pc of unprotected(s)) if (st.bank + st.dirty > HACK.av.fee * 40) addAntivirus(s, pc.id);
    // and puts in whatever protects the machines it runs.
    for (const b of this.rooms()) {
      const here = s.furnIn(b.lot);
      for (const h of HAZARDS) {
        const k = h.guard[0];
        // Fans and filters each cover only so many plants, so a full room wants several.
        const need = k === 'fan' ? Math.ceil(here.filter(f => f.kind === 'planter').length / GROW.fan) : k === 'filter' ? Math.ceil(here.filter(f => h.machines.includes(f.kind)).length / RISK.filtered) : 1;
        if (!here.some(f => h.machines.includes(f.kind)) || here.filter(f => h.guard.includes(f.kind)).length >= need) continue;
        if (st.dirty > FURN[k].cost * 3 && !st.orders.some(q => q.furn === k) && !st.crates.some(q => q.furn === k) && this.space(b.lot, k)) add('machines', at, 1050, ACT, () => { this.did(s.order(k, b.lot)); });
      }
    }
    // A farm wants a camera over it before the crop is ripe.
    for (const b of this.rooms()) if (s.furnIn(b.lot).filter(f => f.kind === 'planter').length >= GROW.farm && !s.has(b.lot, 'camera') && st.dirty > FURN.camera.cost * 3 && !st.orders.some(q => q.furn === 'camera') && !st.crates.some(q => q.furn === 'camera') && this.space(b.lot, 'camera')) add('machines', at, 1050, ACT, () => { this.did(s.order('camera', b.lot)); });
    // Online machines sit idle until their computer, rack or drives are in the room.
    for (const b of this.rooms()) {
      const short = wiring(s).short, lack = s.furnIn(b.lot).flatMap(f => short.get(f.id) ?? [])[0];
      if (lack && st.dirty > FURN[lack].cost + 60 && !st.orders.some(q => q.furn === lack) && !st.crates.some(q => q.furn === lack) && this.space(b.lot, lack)) add('machines', at, 1100, ACT, () => { this.did(s.order(lack, b.lot)); });
    }
    for (const b of this.rooms()) { const c = cooling(s, b.lot); if (c.hot > c.room && st.dirty > 450 && !st.orders.some(q => q.furn === 'cooler') && !st.crates.some(q => q.furn === 'cooler') && this.space(b.lot, 'cooler')) add('machines', at, 950, ACT, () => { this.did(s.order('cooler', b.lot)); }); }
    // One operator and one runner for each busy room.
    for (const b of this.rooms()) {
      const n = s.furnIn(b.lot).filter(f => FURN[f.kind].recipe).length;
      if (n < 3) continue;
      const shelves = s.furnIn(b.lot).filter(f => f.kind === 'shelf').length + st.orders.filter(o => o.furn === 'shelf' && o.lot === b.lot).length + st.crates.filter(c => c.furn === 'shelf').length;
      if (shelves < Math.ceil(n / 4) && st.dirty > 300 && this.space(b.lot, 'shelf')) add('machines', at, 900, ACT, () => { this.did(s.order('shelf', b.lot)); });
      const roles = (route.vans ? (['operator'] as const) : (['operator', 'runner'] as const));
      // Both jobs by day first, and then a second pair for the nights.
      const jobs = (['day', 'night'] as const).flatMap(shift => roles.filter(r => !crew.some(p => p.crew === r && p.post === b.lot && [shift, 'all'].includes(shiftOf(s, p)))).map(r => ({ r, shift })));
      if (shelves && jobs.length && st.dirty > 400 + wages && !crewFull(s)) for (const p of st.people) {
        if (p.job !== 'street' || p.crew || p.rel < -5) continue;
        add('crew', p.lot, 500, ACT * 4, () => {
          for (let i = 0; i < 4 && p.rel < s.trustFor('hire', p); i++) if (!this.did(s.gift(p))) return;
          if (this.did(s.recruit(p))) { s.assign(p, jobs[0].r, b.lot); setShift(s, p, jobs[0].shift); if (jobs[0].r === 'operator') setCleaner(s, p, b.lot); }
        });
      }
    }
    // Two guards at most, once there is something to lose.
    if (route.protect && crew.length < 2 && !crewFull(s) && st.dirty > 700) {
      const b = s.owned().find(x => s.kind(x) !== 'home');
      if (b) for (const p of st.people) if (p.job === 'street' && !p.crew && p.rel >= -5) add('crew', p.lot, 150, ACT * 4, () => { for (let i = 0; i < 4 && p.rel < s.trustFor('hire', p); i++) if (!this.did(s.gift(p))) return; if (this.did(s.recruit(p))) { s.assign(p, 'guard', b.lot); setShift(s, p, 'night'); } });
    }

    const fronts = s.owned().filter(b => b.status === 'front').length, target = this.target(here);
    for (const b of here) {
      const p = st.people[b.owner];
      if (!p || b.faction > 0) continue;
      // Nobody courts a shopkeeper who has said they keep it clean.
      if (b.faction === -1 && !isStraight(s, b)) {
        // Win over people who would buy, one or two gifts at a time.
        const v = p.rel < s.trustFor('deal', p) && p.rel > -12 ? this.appeal(b, wares) + (route.chop && s.kind(b) === 'garage' ? 250 : 0) : 0;
        if (v > 40 && st.dirty > 110) add('trust', b.lot, Math.min(250, v) * (glut ? 2 : 1), ACT * 3, () => { this.greet(b); for (let i = 0; i < 2 && p.rel < s.trustFor('deal', p) && st.dirty > 60; i++) this.did(s.gift(p)); });
        const crew = crewAt(s, s.lot(b).corner); if (crew && !crew.paid && v > 40 && st.dirty > 300) add('permit', b.lot, 150, ACT * 2, () => { this.did(permit(s, crew)); });
        if ((route.fronts ?? 0) > fronts && p.rel > -5 && !crew && (!refusal(s, 'front', p) || (p.rel > 15 && s.control(s.lot(b).corner) !== 0))) {
          const cost = s.frontCost(b);
          if (p.rel >= s.trustFor('front', p) && p.favors > 0) { if (st.dirty > cost + 150 + wages) add('fronts', b.lot, 350, ACT, () => { this.did(s.makeFront(b)); }); }
          else if (st.dirty > cost + 450 + wages && s.control(s.lot(b).corner) !== 0) add('fronts', b.lot, 90 + Math.max(0, p.rel) * 6, ACT * 5, () => { this.greet(b); for (let i = 0; i < 5 && (p.rel < s.trustFor('front', p) || p.favors < 1) && st.dirty > 60; i++) this.did(s.gift(p)); });
        }
      }
      if (b === target) {
        if (p.rel >= s.trustFor('sellup', p)) { if (st.bank >= s.buyValue(b)) add('shops', b.lot, 1500, ACT, () => { const v = s.buyValue(b); if (this.did(s.buyOut(b))) { this.assets += v; this.firstShop ||= st.day; } }); }
        else if (st.dirty > 350 + wages) add('shops', b.lot, 200, ACT * 5, () => { this.greet(b); for (let i = 0; i < 5 && p.rel < s.trustFor('sellup', p) && st.dirty > 60; i++) this.did(s.gift(p)); });
      }
    }

    // Move cash to the bank: a free allowance each day, then through the books at a cut.
    const idle = st.dirty - 400 - wages - (route.smuggle ? SMUGGLING.imports.seaCost : 0) - (glut ? 0 : total < (route.machines ?? 0) ? 500 : 0);
    if (idle > 200) {
      if (st.deposited < s.depositCap()) for (const b of here) if (s.kind(b) === 'bank') add('bank', b.lot, Math.min(idle, s.depositCap() - st.deposited) * 0.4, ACT, () => { this.did(s.deposit(idle)); });
      for (const b of this.rooms()) if (s.lot(b).biz && s.kind(b) !== 'home') {
        const n = Math.min(idle, s.washRoom(b));
        if (n > 200) add('launder', b.lot, n * 0.25, ACT, () => { this.did(s.launder(b, idle)); });
        if (idle > 3000 && !s.has(b.lot, 'server') && !st.orders.some(o => o.furn === 'server') && !st.crates.some(c => c.furn === 'server') && this.space(b.lot, 'server')) add('machines', at, 800, ACT, () => { this.did(s.order('server', b.lot)); });
      }
    }
  }
  /** The next shop to buy: the quickest to pay for itself, leaning toward people who already like you. */
  private target(here: Biz[]) {
    const { s, route } = this;
    if (!route.buys) return null;
    let best: Biz | null = null, top = 0;
    for (const b of here) {
      const p = s.state.people[b.owner], k = s.kind(b);
      if (!p || b.faction > 0 || b.status === 'owned' || k === 'bank' || p.rel < -5) continue;
      const v = ((BIZ[k].income * s.footfall(b) + (route.buys === 'laundry' ? BIZ[k].launder * 0.03 : 0)) / s.buyValue(b)) * (1 + Math.max(0, p.rel) / 40);
      const w = route.build.lift && (k === 'garage' || k === 'chop') ? v * 3 : v;
      if (w > top) { top = w; best = b; }
    }
    return best;
  }
}

export const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };
