import type { Biz, Faction, Person, State, Sim } from './sim';
import { arms } from './arms';
import { art } from './art';
import { craft } from './craft';
import { feds } from './feds';
import { gambling } from './gambling';
import { heist } from './heist';
import { laws } from './laws';
import { needs } from './needs';
import { politics } from './politics';
import { precinct } from './precinct';
import { detective } from './detective';
import { street } from './street';
import { persona } from './persona';
import { said } from './said';
import { missions } from './missions';
import { crew } from './crew';
import { schedule } from './schedule';
import { wellbeing } from './wellbeing';
import { orders } from './orders';
import { fronts } from './fronts';
import { rivals } from './rivals';
import { barter } from './barter';
import { nemesis } from './nemesis';
import { gangops } from './gangops';
import { chain } from './chain';
import { outreach } from './outreach';
import { clubs } from './clubs';
import { routes } from './routes';
import { rough } from './rough';
import { scores } from './scores';
import { sabotage } from './sabotage';
import { smuggling } from './smuggling';
import { hall } from './hall';
import { rare } from './rare';
import { county } from './county';
import { airport } from './airport';
import { tied } from './tied';
import { schemes } from './schemes';
import { upgrades } from './upgrades';
import { story } from './story';
import { ranks } from './ranks';
import { layout } from './layout';
import { council } from './council';
import { hangouts } from './hangouts';
import { lease } from './lease';
import { talent } from './talent';
import { tally } from './tally';
import { growth } from './growth';
import { pests } from './pests';
import { dirt } from './dirt';
import { grow } from './grow';
import { shine } from './shine';
import { decor } from './decor';
import { reno } from './reno';
import { landlord } from './landlord';
import { fobs } from './fobs';
import { names } from './names';
import { porch } from './porch';
import { dolly } from './dolly';
import { bicyclesPart } from './bicycles';
import { trial } from './trial';
import { scenario } from './scenario';
import { grade } from './grade';
import { corners } from './corners';
import { rise } from './rise';
import { war } from './war';
import { bosses } from './bosses';
import { poach } from './poach';
import { pricewar } from './pricewar';
import { ways } from './ways';
import { leverage } from './leverage';
import { alliance } from './alliance';
import { meeting } from './meeting';
import { prison } from './prison';
import { endings } from './endings';
import { handover } from './handover';
import { leaving } from './leaving';
import { visits } from './visits';
import { racing } from './racing';
import { carstore } from './carstore';
import { carlots } from './carlots';
import { dealing } from './dealing';
import { registration } from './registration';
import { hotcar } from './hotcar';
import { exporter } from './exporter';
import { carwork } from './carwork';
import { cartrouble } from './cartrouble';
import { breaking } from './breaking';
import { atm } from './atm';
import { bust } from './bust';
import { brokers } from './brokers';
import { infra } from './infra';
import { taxi } from './taxi';
import { flashPart } from './flash';
import { wholesale } from './wholesale';
import { brick } from './brick';
import { cartel } from './cartel';
import { sparkle } from './sparkle';
import { drybuyer } from './drybuyer';
import { bulkbuyers } from './bulkbuyers';
import { sidejobs } from './sidejobs';
import { storage } from './storage';
import { nightlife } from './nightlife';

/**
 * Numbers that any feature may scale. `sim.ts` asks for the product of everybody's answers, so traits, laws, captains and
 * upgrades add up without knowing about each other. 1 changes nothing.
 */
export type Bend =
  | 'price' /** what buyers pay the player */ | 'cost' /** what shops charge */ | 'gift' /** trust from a present */ | 'gain' | 'loss' /** trust won and lost */ | 'gossip' /** how far news of the player travels */
  | 'wage' | 'work' /** how much crew get done */ | 'fight' /** crew in a fight */ | 'heat' /** from a crime */ | 'scare' /** cash from a threat */ | 'rat' /** odds of talking to federal agents */
  | 'property' /** price of a business */ | 'income' /** of shops the player owns */ | 'protection' | 'launder' /** how much a business can wash */ | 'deposit' /** what the bank takes in a day */ | 'bribe' | 'job' /** pay for odd jobs */ | 'fine'
  | 'port' /** what trains and boats cost, and what foreign buyers hold back */ | 'nightlife' /** how many people clubs and gambling draw */;
/** Things people agree to only once they trust the player enough. */
export type Ask = 'deal' | 'front' | 'sellup' | 'hire' | 'protect';
import { burglary } from './burglary';
import { cash } from './cash';
import { posts } from './posts';
import { hardware } from './hardware';
import { hacking } from './hacking';
import { risks } from './risks';
import { owners } from './owners';
import { finance } from './finance';
import { legal } from './legal';
import { socialweb } from './socialweb';
import { concierge } from './concierge';
import { unlocks } from './unlocks';

/**
 * A part of the simulation that lives in its own file and keeps its own part of the save, at `state.x.<name>`.
 * Hooks run in the order of FEATURES. All are optional apart from `fresh`.
 */
export interface Feature<T extends object> {
  /** What a new game starts with. Old saves get it too, and fields added later are filled in from here. Plain JSON only. */
  fresh(state: State): T;
  /** Once a new game is made or a save is loaded, when the city and everything in it can be looked up. May add people, at the end of `state.people`, with random numbers of its own. Must do nothing the second time. */
  ready?(sim: Sim): void;
  /** Once every in-game hour, and once every morning, after the rest of the simulation. */
  hour?(sim: Sim): void; day?(sim: Sim): void;
  /** As time passes, in in-game hours. Called every frame while playing, and in steps of up to an hour when time skips. Keep it cheap. */
  flow?(sim: Sim, hours: number): void;
  /** After a crime raised the heat of a district by this much. */
  crime?(sim: Sim, district: number, amount: number): void;
  /** Scales one of the numbers above. `p` is the person it is about, and `lot` the place, when there is one. Called often, so keep it cheap. */
  bend?(sim: Sim, what: Bend, p?: Person, lot?: number): number;
  /** Trust somebody wants on top of the usual, which may be negative. And a flat no, as a sentence, whatever the trust. */
  wants?(sim: Sim, ask: Ask, p: Person): number; refuses?(sim: Sim, ask: Ask, p: Person): string | null;
  /** Extra places on the payroll. */
  crewRoom?(sim: Sim): number;
  /** Adds to the respect each corner is heading for, once a day. `target[corner][faction]`. */
  turf?(sim: Sim, target: number[][]): void;
  /** One hour of somebody on the payroll. True if they are spoken for, and their usual work is skipped: in hospital, in jail, out driving. */
  shift?(sim: Sim, p: Person): boolean;
  /** After a shop became the player's, however that happened. `from` is the gang that had it, or -1. */
  claimed?(sim: Sim, b: Biz, from: Faction | -1): void;
  /** After an arrest, and after being knocked out. A returned sentence is added to what the player reads. */
  busted?(sim: Sim): string | void; downed?(sim: Sim): string | void;
}

export const FEATURES = {
  needs, arms, heist, feds, craft, street, gambling, persona, said,
  missions,
  crew, schedule, wellbeing, orders,
  fronts,
  rivals, barter, nemesis, gangops, chain, outreach,
  clubs, nightlife,
  routes, rough, scores,
  smuggling, hall, rare, tied,
  schemes,
  upgrades,
  story, ranks,
  laws, precinct, detective, politics,
  burglary, cash, posts, hardware, hacking, risks,
  layout, tally, lease, growth,
  // After everything that takes a room for itself.
  council,
  hangouts, talent, art, bicycles: bicyclesPart,
  dirt, pests, grow, shine, names, porch, dolly, fobs, decor, reno, landlord, trial, scenario, grade, visits, hotcar, taxi, breaking, atm, bust, exporter, carwork, cartrouble, flash: flashPart,
  // Takes rooms too, after the others have theirs.
  wholesale, cartel, brick, sparkle, drybuyer, bulkbuyers, sidejobs, storage, brokers, infra, owners, finance, legal, socialweb, concierge,
  // After everything else somebody on the payroll may be out doing.
  corners, rise, bosses, poach, pricewar, sabotage, leverage, alliance, meeting, ways, war, endings, handover, prison, racing, carstore, carlots, dealing, registration,
  county, airport, leaving,
  // Last, so it sees what everything else has set up.
  unlocks,
};
export type Extras = { [K in keyof typeof FEATURES]: ReturnType<(typeof FEATURES)[K]['fresh']> };
const all = Object.values(FEATURES) as Feature<object>[], bends = all.filter(f => f.bend);

/** Gives a save everything it does not have yet, so old saves keep working without a new version. */
export function fillExtras(s: State) {
  const x = (s.x ??= {} as Extras) as Record<string, object>;
  // Up to 0.9.0 the jobs given to crew were kept under `crew`, which is now what the crew themselves have become.
  const old = x.crew as { jobs?: object; told?: number[] } | undefined;
  if (old?.jobs && !x.posts) { x.posts = { jobs: old.jobs, told: old.told ?? [] }; delete old.jobs; delete old.told; }
  for (const [k, f] of Object.entries(FEATURES)) x[k] = { ...(f as Feature<object>).fresh(s), ...x[k] };
}
export const onClaim = (sim: Sim, b: Biz, from: Faction | -1) => { for (const f of all) f.claimed?.(sim, b, from); };
export const eachHour = (sim: Sim) => { for (const f of all) f.hour?.(sim); };
export const eachDay = (sim: Sim) => { for (const f of all) f.day?.(sim); };
export const asTimePasses = (sim: Sim, hours: number) => { for (const f of all) f.flow?.(sim, hours); };
export const onCrime = (sim: Sim, district: number, amount: number) => { for (const f of all) f.crime?.(sim, district, amount); };
export const onLoss = (sim: Sim, how: 'busted' | 'downed') => all.map(f => f[how]?.(sim)).filter(Boolean).map(t => `\n${t}`).join('');
/** Features call this as `sim.bend`, because importing from this file while it loads them would go round in a circle. */
export const bend = (sim: Sim, what: Bend, p?: Person, lot?: number) => bends.reduce((n, f) => n * f.bend!(sim, what, p, lot), 1);
export const wants = (sim: Sim, ask: Ask, p: Person) => all.reduce((n, f) => n + (f.wants?.(sim, ask, p) ?? 0), 0);
export const refusal = (sim: Sim, ask: Ask, p: Person) => all.reduce<string | null>((t, f) => t ?? f.refuses?.(sim, ask, p) ?? null, null);
export const onTurf = (sim: Sim, target: number[][]) => { for (const f of all) f.turf?.(sim, target); };
export const onShift = (sim: Sim, p: Person) => all.some(f => f.shift?.(sim, p));
export const makeReady = (sim: Sim) => { for (const f of all) f.ready?.(sim); };
export const crewRoom = (sim: Sim) => all.reduce((n, f) => n + (f.crewRoom?.(sim) ?? 0), 0);
