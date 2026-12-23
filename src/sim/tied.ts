import { money } from '../core/money';
import { Rng, clamp } from '../core/rng';
import { away } from './crew';
import { BIZ, GANGS, ITEMS, type Gang, type Item } from './data';
import type { Feature } from './features';
import { deskOf, type HotelDesk } from './hotels';
import { knownGang } from './unlocks';
import type { Biz, Person, Result, Sim } from './sim';

/**
 * Exclusive deals, after City of Gangsters' tied houses. A shop that agrees buys only from the player for a while: it
 * wants more, pays a little better, and no gang can sell there or move in. A hotel can be tied too, once it has had an order
 * or two from the player. It costs money up front, less if somebody on the crew is close to the owner.
 */
export interface Tied { /** When each deal runs out, by the place's id. */ until: Record<number, number>; /** The day somebody who said no can be asked again. */ rest: Record<number, number>; /** Deals the player has been reminded of. */ told: number[] }
export const TIED = {
  /** Days a deal lasts, days before the end that it can be renewed, and days until somebody who said no will hear it again. */ days: 10, renew: 2, rest: 2,
  /** Trust they want beyond what it takes to sell to them. */ trust: 6,
  /** How likely a yes is at that trust, what each point more adds, and what the street outside does to it. */ yes: 0.45, perTrust: 0.03, mine: 0.12, theirs: -0.2, friend: 0.15, least: 0.05, most: 0.95,
  /** Days' worth of what they buy that it costs, at least and at most, and what is left of it when a friend of theirs works for the player. */ cost: 0.5, low: 150, high: 700, close: 0.65,
  /** How much more they take, and what they pay on top. */ wants: 1.5, pays: 1.08,
  /** What a hotel costs, the trust it wants, orders it wants to have had, and how much bigger the next ones are. */ hotel: { cost: 1500, trust: 22, orders: 2, wants: 1.4 },
  /** How much angrier it makes a gang that holds the corner. */ anger: 6,
};
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text }), of = (sim: Sim) => sim.state.x.tied;

export const isTied = (sim: Sim, lot: number) => (of(sim).until[lot] ?? 0) > sim.now();
export const daysLeft = (sim: Sim, lot: number) => Math.max(0, Math.ceil((of(sim).until[lot] - sim.now()) / 24 - 1e-6));
/** Every place with a deal, soonest to run out first. */
export const tiedLots = (sim: Sim) => Object.keys(of(sim).until).map(Number).filter(l => isTied(sim, l)).sort((a, b) => of(sim).until[a] - of(sim).until[b]);
export const canRenew = (sim: Sim, lot: number) => !isTied(sim, lot) || of(sim).until[lot] - sim.now() <= TIED.renew * 24;

/** Somebody on the crew, free to go along, who is family or a friend of the owner. */
export const goBetween = (sim: Sim, p: Person) => sim.crew().find(q => !away(sim, q) && (q.family === p.family || p.links.some(l => l.good && l.id === q.id) || q.links.some(l => l.good && l.id === p.id)));
const buys = (b: Biz, sim: Sim) => Object.entries(BIZ[sim.kind(b)].buys) as [Item, number][];
/** What the owner wants for it, up front. */
export function tiedCost(sim: Sim, lot: number, p: Person): number {
  const b = sim.bizAt(lot), full = b ? clamp(buys(b, sim).reduce((n, [k, max]) => n + ITEMS[k].price * max, 0) * 0.45 * TIED.cost * sim.state.wealth[sim.district(lot)], TIED.low, TIED.high) : TIED.hotel.cost;
  return Math.round((full * sim.bend('cost', p, lot) * (goBetween(sim, p) ? TIED.close : 1)) / 10) * 10;
}
const wanted = (sim: Sim, lot: number, p: Person) => (sim.bizAt(lot) ? sim.trustFor('deal', p) + TIED.trust : TIED.hotel.trust);
const inTheWay = (sim: Sim, lot: number) => { const c = sim.control(sim.city.lots[lot].corner); return (GANGS as readonly number[]).includes(c) ? (c as Gang) : null; };
/** The chance that they say yes. Everybody has seen what you did for them, so it goes by trust first. */
export function chance(sim: Sim, lot: number, p: Person) {
  const T = TIED, c = sim.control(sim.city.lots[lot].corner);
  return clamp(T.yes + (p.rel - wanted(sim, lot, p)) * T.perTrust + (c === 0 ? T.mine : c > 0 ? T.theirs : 0) + (goBetween(sim, p) ? T.friend : 0) + (isTied(sim, lot) ? T.friend : 0), T.least, T.most);
}
/** Whether a place is the kind that could be tied at all: it buys something, it is nobody's, and it does that sort of business. */
export const couldTie = (sim: Sim, b: Biz) => b.faction === -1 && b.status === 'free' && sim.kind(b) !== 'bank' && sim.canDeal(b) && buys(b, sim).length > 0;
/** Why they can't be asked right now, or an empty string. */
export function tiedBlock(sim: Sim, lot: number, p: Person): string {
  const b = sim.bizAt(lot), rest = (of(sim).rest[lot] ?? 0) - sim.state.day, desk = deskOf(sim, p), T = TIED.hotel;
  if (b ? !couldTie(sim, b) : !desk) return `${p.first} can't make a deal like that.`;
  if (!canRenew(sim, lot)) return `${p.first} buys only from you. Ask again in the last ${TIED.renew} days.`;
  if (desk && (desk.deal?.filled ?? 0) < T.orders) return `Fill ${T.orders} of their orders first.`;
  if (p.rel < wanted(sim, lot, p)) return `Needs ${wanted(sim, lot, p)} trust.`;
  return rest > 0 ? `${p.first} said no. Ask again in ${rest} ${rest === 1 ? 'day' : 'days'}.` : '';
}
/** Asking. They only take the money if they agree. */
export function askTied(sim: Sim, lot: number, p: Person): Result {
  const why = tiedBlock(sim, lot, p), s = sim.state, x = of(sim), cost = tiedCost(sim, lot, p); if (why) return no(why);
  if (s.dirty < cost) return no(`${p.first} wants ${money(cost)} up front.`);
  const n = Math.floor(s.day / TIED.rest); // the same answer however often a game is loaded
  if (new Rng((s.seed ^ Math.imul(lot + 11, 0x9e3779b1) ^ Math.imul(n + 3, 0x5bd1e995)) >>> 0).next() >= chance(sim, lot, p)) { x.rest[lot] = s.day + TIED.rest; return no(`"I like to keep my options open. Ask me again some other time."`); }
  const again = isTied(sim, lot), gang = inTheWay(sim, lot); s.dirty -= cost; x.until[lot] = Math.max(sim.now(), again ? x.until[lot] : 0) + TIED.days * 24; x.told = x.told.filter(l => l !== lot); delete x.rest[lot];
  sim.bump('tied'); s.stats.tiedMost = Math.max(s.stats.tiedMost ?? 0, tiedLots(sim).length); if (!sim.bizAt(lot)) sim.bump('tiedHotel'); sim.feel(p, 3, 'You made an exclusive deal');
  if (gang && !again) { s.hostility[gang] = Math.min(100, s.hostility[gang] + TIED.anger); if (knownGang(sim, gang)) sim.say(`The ${sim.factionName(gang)} hear that ${sim.lotName(lot)} buys only from you now`, 'bad'); }
  return ok(`"From now on I buy from you and nobody else." ${again ? `${TIED.days} more days` : `That goes for ${TIED.days} days`}.`);
}
/** How much more a tied place takes. */
export const appetite = (sim: Sim, lot: number) => (isTied(sim, lot) ? TIED.wants : 1);
export const hotelAppetite = (sim: Sim, h: HotelDesk) => (isTied(sim, h.lot) ? TIED.hotel.wants : 1);

export const tied = {
  fresh: (): Tied => ({ until: {}, rest: {}, told: [] }),
  bend(sim, what, _p, lot): number { return what === 'price' && lot !== undefined && isTied(sim, lot) ? TIED.pays : 1; },
  hour(sim) {
    const x = of(sim), now = sim.now();
    for (const lot of Object.keys(x.until).map(Number)) {
      const b = sim.bizAt(lot), desk = b ? undefined : sim.state.x.missions.hotels.find(h => h.lot === lot), p = sim.state.people[b ? b.owner : desk?.who ?? -1], name = sim.lotName(lot);
      const over = x.until[lot] <= now, off = b ? b.faction !== -1 || b.status !== 'free' : !desk?.deal, cross = !!p && p.rel < 0;
      if (over || off || cross) {
        delete x.until[lot]; x.told = x.told.filter(l => l !== lot); if (b?.faction === 0) continue; // it is the player's own now
        sim.say(cross && !over && !off ? `${p.first} at ${name} wants nothing more to do with your deal` : `Your exclusive deal with ${name} is over${over && p ? `. Ask ${p.first} again` : ''}`, 'bad');
      } else if (x.until[lot] - now <= 24 && !x.told.includes(lot)) { x.told.push(lot); sim.say(`${name} buys only from you for one more day. Renew it in person`); }
    }
    for (const lot of Object.keys(x.rest).map(Number)) if (x.rest[lot] <= sim.state.day) delete x.rest[lot];
  },
} satisfies Feature<Tied>;
