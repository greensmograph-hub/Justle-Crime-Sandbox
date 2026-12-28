import { money } from '../core/money';
import { dist2, hashSeed, Rng } from '../core/rng';
import { lotOf, lotPoint } from '../world/city';
import { mainRoom, type UnitKind } from '../world/interior';
import { landingOf } from '../world/landings';
import { hasWeapon } from './arms';
import { ITEMS, TRUST_TO_DEAL, type Item } from './data';
import type { Feature } from './features';
import { newcomer, unitsNear } from './missions';
import { is } from './persona';
import type { Biz, Person, Result, Sim } from './sim';
import { eventSupplyShortage } from './scenarioEvents';

/**
 * Wholesalers: where the shops that make things get their deliveries, see `economy` in sim.ts. They sell the player crates
 * too, under shop price, to somebody with a shop of their own or a shopkeeper's good word. That shopkeeper minds being cut
 * out, each in their own way. Holding a wholesaler up stops its deliveries for a few days.
 */
export interface Wholesale {
  /** The rooms, by place id, and who runs each, by person id. */ rooms: number[]; who: number[];
  /** Whose good word got the player in, or -1, and what is settled with them. */ voucher: number; deal: 'none' | 'share' | 'free' | 'refused';
  /** The day each wholesaler delivers again, and the day they serve the player again. */ out: number[]; barred: number;
  /** Crates sold to the player today, and the day the voucher last took offence or a share. */ bought: Partial<Record<Item, number>>; told: number;
}
export const HOUSES: { name: string; goods: Item[] }[] = [
  { name: 'Trade supply', goods: ['bikeparts', 'pipes', 'sheet', 'paint', 'tees', 'dtgink', 'rawdenim', 'thread', 'leather', 'fittings'] },
  { name: 'Dry goods wholesale', goods: ['sugar', 'sims', 'ink', 'paper', 'cards', 'stones'] },
];
export const WHOLESALE = {
  /** Their price as a part of the list price, and crates of one thing in a day. */ cut: 0.75, crates: 3,
  /** Days without deliveries after a hold-up, days they will not serve whoever did it, and after a voucher turns them against the player. */ out: 3, barred: 10, grudge: 8,
  /** Part of a sale a voucher takes, how often a friend of theirs tells them, and what shops pay for supplies while the wholesaler is out. */ share: 0.2, talk: 0.5, scarce: 1.3,
  far: 170, kinds: ['warehouse', 'office'] as UnitKind[], take: 3, heat: 8,
};
/** How a shopkeeper takes being cut out: they stand by their supplier, want a share, or are glad of cheaper stock. */
export type Stance = 'loyal' | 'share' | 'free';
export function stanceOf(p: Person): Stance {
  if (is(p, 'loyal') || is(p, 'upright')) return 'loyal';
  if (is(p, 'greedy') || is(p, 'crooked')) return 'share';
  if (is(p, 'generous') || is(p, 'calm')) return 'free';
  return (['loyal', 'share', 'free'] as const)[(p.id + p.look) % 3];
}
/** What they let slip about it, before the player chooses. */
export const HINTS: Record<Stance, string> = {
  loyal: '"Me and my supplier go back a long way."', share: '"Everything has a price round here. Everything."', free: '"Cheap is cheap. I don\'t care whose van it came off."',
};

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim) => sim.state.x.wholesale;

/** Which wholesaler a place is, or -1. */
export const wholesaleAt = (sim: Sim, place: number) => (place < 0 ? -1 : of(sim)?.rooms.indexOf(place) ?? -1);
/** Who runs one. They join the city the first time anybody needs them, so a game where nobody calls plays as it did. */
export function keeperOf(sim: Sim, i: number): Person {
  const x = of(sim);
  if (x.who[i] < 0) { const p = newcomer(sim, new Rng(hashSeed(`wholesale ${sim.state.seed} ${i}`)), lotOf(x.rooms[i])); p.job = 'owner'; x.who[i] = p.id; }
  return sim.state.people[x.who[i]];
}
export const supplierOf = (k: Item) => HOUSES.findIndex(h => h.goods.includes(k));
export const supplierOut = (sim: Sim, k: Item, lot?: number) => {
  const i = supplierOf(k);
  const checkLot = lot ?? of(sim).rooms[i];
  return sim.state.day < (of(sim).out[i] ?? 0) || eventSupplyShortage(sim, k, undefined, checkLot);
};
export const voucherOf = (sim: Sim): Person | undefined => sim.state.people[of(sim).voucher];

/** Why they won't serve the player, or an empty string. */
export function shutTo(sim: Sim): string {
  const x = of(sim), v = voucherOf(sim);
  if (sim.state.day < x.barred) return `"Not you. Not for a while." Try again in ${x.barred - sim.state.day} ${x.barred - sim.state.day === 1 ? 'day' : 'days'}.`;
  if (sim.owned().some(b => sim.kind(b) !== 'home') || (v && v.rel >= 0)) return '';
  return '"Trade only." You need a shop of your own, or a good word from a shopkeeper we supply.';
}
/** Shopkeepers who buy from the wholesalers are the ones that make things. */
export const supplied = (sim: Sim, b: Biz) => sim.uses(b).length > 0;
export const canAsk = (sim: Sim, p: Person | undefined, b: Biz) => !!p && of(sim).voucher < 0 && sim.state.day >= of(sim).barred && b.owner === p.id && supplied(sim, b) && p.rel >= TRUST_TO_DEAL;
export function askWord(sim: Sim, p: Person, b: Biz): Result {
  if (!canAsk(sim, p, b)) return no(`${p.first} won't stick their neck out for you yet.`);
  const x = of(sim); x.voucher = p.id; x.deal = 'none'; sim.bump('wholesaleWord');
  return ok(`"I'll call them. Just don't make me look bad." ${HINTS[stanceOf(p)]}`);
}
export function comeClean(sim: Sim): Result {
  const x = of(sim), p = voucherOf(sim); if (!p || x.deal !== 'none') return no('There is nothing to settle.');
  const s = stanceOf(p); x.deal = s === 'loyal' ? 'refused' : s;
  if (s === 'share') return ok(`"Sell to me all you like. I take ${Math.round(WHOLESALE.share * 100)}% back for the trouble, and I don't ask questions."`);
  if (s === 'free') { sim.feel(p, 3, 'You were straight with them', false); return ok('"Cheaper than what I pay now? Bring it round."'); }
  return ok('"No. They have carried me through bad months. Don\'t you go selling round them."');
}
/** The voucher loses patience. A grudge goes further and gets the player shut out. */
function crossed(sim: Sim, p: Person, cost: number, shutOut: boolean) {
  const x = of(sim); sim.feel(p, -cost, 'You cut them out with their own supplier');
  if (!shutOut && !is(p, 'grudge')) { sim.say(`${p.first} heard you are selling round their supplier.`, 'bad'); return; }
  x.voucher = -1; x.deal = 'none'; x.barred = sim.state.day + WHOLESALE.grudge; sim.say(`${p.first} had a word with the wholesaler. They won't serve you for ${WHOLESALE.grudge} days.`, 'bad');
}
/** Called when the player has sold supplies to a shop. The voucher sees their own, and hears about some of their friends'. */
export function soldTo(sim: Sim, b: Biz, total: number) {
  const x = of(sim), p = voucherOf(sim); if (!p) return;
  const own = b.owner === p.id, friend = p.links.some(l => l.good && l.id === b.owner);
  if (!own && !(friend && new Rng(hashSeed(`talk ${sim.state.seed} ${sim.state.day} ${b.lot}`)).chance(WHOLESALE.talk))) return;
  const share = () => { const n = Math.min(Math.round(total * WHOLESALE.share), Math.floor(sim.state.dirty)); sim.state.dirty -= n; sim.say(`${p.first} takes ${money(n)} of that.`, 'info'); };
  if (x.deal === 'share') return share();
  if (x.deal === 'free' || x.told === sim.state.day) return;
  x.told = sim.state.day; const s = stanceOf(p);
  if (x.deal === 'refused') crossed(sim, p, 30, true);
  else if (s === 'loyal') crossed(sim, p, 25, false);
  else if (s === 'share') { crossed(sim, p, 12, false); if (of(sim).voucher >= 0) { x.deal = 'share'; share(); } }
  else { crossed(sim, p, 3, false); if (of(sim).voucher >= 0) x.deal = 'free'; }
}

export const wholesalePrice = (sim: Sim, i: number, k: Item) => Math.max(1, Math.round(ITEMS[k].price * WHOLESALE.cut * sim.bend('cost', keeperOf(sim, i))));
export const cratesLeft = (sim: Sim, k: Item) => WHOLESALE.crates - (of(sim).bought[k] ?? 0);
export function buyCrate(sim: Sim, i: number, k: Item, at: { x: number; y: number; z: number }): Result {
  const why = shutTo(sim); if (why) return no(why);
  if (!HOUSES[i].goods.includes(k)) return no('"We don\'t carry that."');
  if (supplierOut(sim, k)) return no('"We were cleaned out. Nothing until the next lorry."');
  if (cratesLeft(sim, k) < 1) return no('"That is your lot for today."');
  const n = ITEMS[k].crate, cost = n * wholesalePrice(sim, i, k); if (sim.state.dirty < cost) return no(`You need ${money(cost)}.`);
  sim.state.dirty -= cost; of(sim).bought[k] = (of(sim).bought[k] ?? 0) + 1; sim.bump('paidSupplies', cost); sim.bump('wholesaleCrates');
  sim.give({ item: k, furn: null, n }, at, true); return ok(`A crate of ${n} ${ITEMS[k].name.toLowerCase()} for ${money(cost)}.`);
}
export const armed = (sim: Sim) => hasWeapon(sim, 'bat') || hasWeapon(sim, 'pistol');
/** Take what is lying ready at gunpoint, or with a bat. Their deliveries stop, and they remember a face. */
export function holdUp(sim: Sim, i: number, at: { x: number; y: number; z: number }): Result {
  const x = of(sim), p = keeperOf(sim, i);
  if (!armed(sim)) return no('Not with empty hands.');
  if (sim.state.day < x.out[i]) return no('There is nothing left to take.');
  x.out[i] = sim.state.day + WHOLESALE.out; x.barred = sim.state.day + WHOLESALE.barred; sim.bump('wholesaleRobbed');
  const goods = sim.rng.shuffle([...HOUSES[i].goods]).slice(0, WHOLESALE.take);
  for (const k of goods) sim.give({ item: k, furn: null, n: ITEMS[k].crate }, at, true);
  sim.feel(p, -40, 'You held the place up'); sim.crime(sim.district(x.rooms[i]), WHOLESALE.heat, p);
  return ok(`You took ${goods.map(k => ITEMS[k].name.toLowerCase()).join(', ')}. The shops they supply will run short.`);
}

/** A quiet warehouse or office near where its goods would come in. Once for every city, saved games included. */
function arrive(sim: Sim) {
  const s = sim.state, x = of(sim);
  HOUSES.forEach((_, i) => {
    if (x.rooms[i] >= 0) return;
    // By the docks and by the freight yard, where goods come in, and out of the way of the rooms near home.
    const to = landingOf(sim.city, i === 0 ? 'sea' : 'rail').contact, door = (lot: number) => lotPoint(sim.city.lots[lotOf(lot)], 0), gap = (lot: number) => dist2(door(lot).x, door(lot).z, to.x, to.z);
    const near = sim.city.lots.filter(l => !l.grown && !sim.city.corners[l.corner].roads).reduce((a, b) => (gap(b.id) < gap(a.id) ? b : a)).id;
    const taken = new Set([...s.furn.map(f => f.lot), sim.state.x.landlord.building, sim.city.home]);
    for (const far of [WHOLESALE.far, 1e4]) {
      const all = unitsNear(sim, near, far, k => WHOLESALE.kinds.includes(k as UnitKind)).filter(u => u.level >= 0 && !taken.has(lotOf(u.place)) && wholesaleAt(sim, u.place) < 0 && !sim.city.corners[sim.city.lots[lotOf(u.place)].corner].roads);
      if (!all.length) continue;
      const size = (place: number) => { const r = mainRoom(sim.city, place); return (r.u1 - r.u0) * (r.v1 - r.v0); };
      const best = all.filter(u => size(u.place) >= 25).sort((a, b) => a.level - b.level || gap(a.place) - gap(b.place))[0] ?? all[0];
      x.rooms[i] = best.place; break;
    }
  });
}

export const wholesale: Feature<Wholesale> = {
  fresh: () => ({ rooms: [-1, -1], who: [-1, -1], voucher: -1, deal: 'none', out: [0, 0], barred: 0, bought: {}, told: -1 }),
  ready: arrive,
  day(sim) { of(sim).bought = {}; },
};
