import { ITEMS, type Item } from './data';
import type { Bend, Feature } from './features';
import type { Sim } from './sim';
import { applyEventLawOverlay } from './scenarioEvents';

/**
 * City laws. Politics gets them passed; everything else only asks what they do, with `law(sim)` and `contraband(sim, item)`.
 * Every multiplier is 1 in a new game, so nothing changes until the player changes a law.
 */
export interface Rules {
  /** What shops charge for supplies. */ supplies: number; /** What businesses and units cost. */ property: number; /** What cars cost at a garage. */ vehicles: number;
  /** What police deals and bribes cost, and how long a deal lasts. */ bribe: number; deal: number; /** How fast crimes raise heat. */ heat: number;
  /** How many guests gambling houses and clubs draw. */ nightlife: number; /** How strict customs and patrols are at the station and the piers. */ patrols: number;
  /** How far a campaign donation goes. */ donation: number; /** Goods the police no longer care about. */ legal: Item[]; /** Police leave gambling houses alone. */ gaming: boolean;
  /** Campaigns may use these. */ print: boolean; radio: boolean; /** Every detective takes a deal, whatever happened between you. */ commission: boolean;
}
const PLAIN: Rules = { supplies: 1, property: 1, vehicles: 1, bribe: 1, deal: 1, heat: 1, nightlife: 1, patrols: 1, donation: 1, legal: [], gaming: false, print: false, radio: false, commission: false };

export interface Law {
  name: string; /** Influence it takes. */ cost: number; /** What the player gets. */ note: string; does?: Partial<Rules>;
  /** In force when the game starts. All you can do is repeal it, and `does` is what repealing brings. */ standing?: boolean;
  /** Runs out when the next candidates are named. */ temp?: boolean; /** Only one law of a group at a time. */ group?: 'legal';
  /** Paid out once, the moment it passes. */ grant?: number; claim?: boolean; /** Wards whose seat you must hold. */ seats?: number; /** Another feature it is about. Hidden until that feature exists. */ about?: string;
}
export const LAWS = {
  integrity: { name: 'Police Integrity Board', cost: 14, note: 'Police deals and bribes cost 25% less', does: { bribe: 0.75 }, standing: true },
  tipline: { name: 'Crime Tip Line Fund', cost: 14, note: 'Crimes raise 20% less heat', does: { heat: 0.8 }, standing: true },
  saletax: { name: 'Property Sale Tax', cost: 18, note: 'Businesses and units cost 10% less', does: { property: 0.9 }, standing: true },
  levy: { name: 'Vehicle Levy', cost: 12, note: 'Cars cost 25% less', does: { vehicles: 0.75 }, standing: true },
  storage: { name: 'Stockroom Inspections', cost: 14, note: 'Supplies cost 12% less', does: { supplies: 0.88 }, standing: true },
  licensing: { name: 'Late Night Licensing', cost: 14, note: 'Gambling houses and clubs draw 20% more guests', does: { nightlife: 1.2 }, standing: true },
  cargo: { name: 'Port and Rail Inspections', cost: 14, note: 'Patrols at the station and piers are 30% weaker', does: { patrols: 0.7 }, standing: true, about: 'smuggling' },
  fairvote: { name: 'Clean Elections Act', cost: 10, note: 'Campaign donations go 25% further', does: { donation: 1.25 }, standing: true },
  streetads: { name: 'Street Advertising Act', cost: 8, note: 'Campaigns can buy newspaper ads', does: { print: true } },
  airtime: { name: 'Broadcast Advertising Act', cost: 20, note: 'Campaigns can buy radio ads', does: { radio: true } },
  weed: { name: 'Cannabis Reform', cost: 30, note: 'Weed, bags and jars are legal: no heat for selling them, and nobody takes them off you', does: { legal: ['weed', 'shake', 'drybags', 'baggies', 'jars'] }, group: 'legal' },
  spirits: { name: 'Home Distilling Act', cost: 30, note: 'Moonshine is legal: no heat for selling it, and nobody takes it off you', does: { legal: ['hooch', 'rotgut', 'aged', 'mash'] }, group: 'legal' },
  media: { name: 'Open Media Act', cost: 30, note: 'Bootleg discs are legal: no heat for selling them, and nobody takes them off you', does: { legal: ['bootlegs'] }, group: 'legal' },
  gaming: { name: 'Social Gaming Act', cost: 32, note: 'Police stop raiding gambling houses. Federal agents still care', does: { gaming: true } },
  commission: { name: 'Police Commission Seat', cost: 18, note: 'Deals last twice as long, and even detectives who hate you will take one', does: { deal: 2, commission: true }, temp: true },
  relief: { name: 'Shop Relief Act', cost: 14, note: 'Supplies cost another 20% less', does: { supplies: 0.8 }, temp: true },
  rebate: { name: 'Home Buyer Rebate', cost: 24, note: 'Businesses and units cost another 25% less', does: { property: 0.75 }, temp: true },
  vacant: { name: 'Vacant Property Order', cost: 16, note: 'Claim one empty property for nothing', temp: true, claim: true },
  fund: { name: 'Small Business Fund', cost: 10, note: '$1,500 of city money goes straight to your bank', temp: true, grant: 1500 },
  mayor: { name: 'Appoint a Friendly Mayor', cost: 60, note: 'Crimes raise 15% less heat, and every election brings 6 more influence', does: { heat: 0.85 }, seats: 4 },
} satisfies Record<string, Law>;
export type LawId = keyof typeof LAWS;
export const LAW_KEYS = Object.keys(LAWS) as LawId[];
export const lawOf = (id: LawId): Law => LAWS[id];

export interface Laws { /** Laws you had passed, by the day they were. */ passed: Partial<Record<LawId, number>>; /** Standing laws you had repealed. */ repealed: Partial<Record<LawId, number>>; /** Empty properties you may still claim. */ claims: number }
/** The numbers sim.ts already asks every feature to scale. The rest is read with `law(sim)`. */
const BENT = { cost: 'supplies', property: 'property', bribe: 'bribe', heat: 'heat' } as const;
export const laws = {
  fresh: (): Laws => ({ passed: {}, repealed: {}, claims: 0 }),
  bend: (sim: Sim, what: Bend) => (what in BENT ? law(sim)[BENT[what as keyof typeof BENT]] : 1),
} satisfies Feature<Laws>;

const cache = new WeakMap<Laws, { key: string; rules: Rules }>();
/** What the laws in force do, all together. Cheap to ask as often as you like. */
export function law(sim: Sim): Rules {
  const s = sim.state.x.laws, had = cache.get(s), key = Object.keys(s.passed).join() + '|' + Object.keys(s.repealed).join();
  let r: Rules;
  if (had?.key === key) {
    r = had.rules;
  } else {
    r = { ...PLAIN, legal: [] };
    const all = r as unknown as Record<string, unknown>;
    for (const id of LAW_KEYS) if (id in s.passed || id in s.repealed) for (const [k, v] of Object.entries(lawOf(id).does ?? {})) all[k] = typeof v === 'number' ? (all[k] as number) * v : Array.isArray(v) ? [...(all[k] as Item[]), ...v] : v;
    cache.set(s, { key, rules: r });
  }
  return applyEventLawOverlay(sim, r);
}
/** Whether police and agents care about these goods today. What shops trade in does not change, so keep using ITEMS for that. */
export const contraband = (sim: Sim, k: Item) => ITEMS[k].illegal && !law(sim).legal.includes(k);
/** Whether a change has been made: a standing law repealed, or a new one passed. */
export const changed = (sim: Sim, id: LawId) => id in sim.state.x.laws.passed || id in sim.state.x.laws.repealed;
