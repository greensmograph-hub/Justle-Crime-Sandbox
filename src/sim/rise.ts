import { clamp, dist2 } from '../core/rng';
import { money } from '../core/money';
import { WEAPONS, dropWeapon, giveWeapon, type WeaponId } from './arms';
import { CORNERS, GOODS, HABITS, SELL, kindOf, pitchAt, type Good } from './corners';
import { ITEMS, type Gang, type Item } from './data';
import type { Feature } from './features';
import { dealt } from './feds';
import { RIVALS as MOOD } from './options';
import { gangOn } from './pressure';
import { atPeace, borders, crewAt, crewName, low, outfitOf, the, type CornerCrew } from './rivals';
import { ROUGH, laidUp, spareGear, type Work } from './rough';
import type { Person, Result, Sim } from './sim';
import type { Meet } from './sitdown';
import { noteSold } from './tally';
import { dayOfTurning, hourOfTurning, type Cause } from './turning';

/**
 * Crews the player backs, and how they grow. A street crew goes from one corner to a few with a name, and then to a small gang.
 * A hustle crew grows in clients instead. The player helps and takes a cut, but never gives orders: what they are given shapes
 * them, and they pick their own corners. What makes them turn on the player, and what can be done about it, is in turning.ts.
 * Only crews the player backs are in here, so nothing changes for the others.
 */
export type Stage = 0 | 1 | 2;
export type Shape = 'muscle' | 'cash' | 'sense';
export type Trade = 'hack' | 'forge' | 'hype';
export type Plan = 'low' | 'save' | 'push';
/** `with` the player, or how it ended: they stopped paying, are at war, talk to police, joined a gang, or are no more. */
export type Standing = 'with' | 'quit' | 'war' | 'talks' | 'joined' | 'over';
export const STAGES: Record<'street' | 'hustle', readonly [string, string, string]> = { street: ['Corner crew', 'Known crew', 'Small gang'], hustle: ['Hustle crew', 'Known outfit', 'Syndicate'] };
export const SHAPES: Record<Shape, { label: string; word: string; note: string }> = {
  muscle: { label: 'Muscle', word: 'Feared', note: 'Guns and bats. They hold their ground, and are dangerous if they turn' },
  cash: { label: 'Money', word: 'Rich', note: 'Goods from you. They take more in, so your cut is worth more' },
  sense: { label: 'Sense', word: 'Steady', note: 'Advice. They keep what they have, and grudges fade slower to anger' },
};
/** What a hustle crew becomes, by what it is given. */
export const TRADES: Record<Trade, { label: string; note: string; item: Item; n: number; furn: readonly string[]; works: readonly Work[] }> = {
  hack: { label: 'Hackers', note: 'Computers and phone parts', item: 'parts', n: 6, furn: ['computer', 'netrack', 'drives'], works: ['scrub', 'dig'] },
  forge: { label: 'Forgers', note: 'Printers, laminators and blank cards', item: 'cards', n: 16, furn: ['printer', 'laminator', 'cutter', 'press', 'burner'], works: ['press'] },
  hype: { label: 'Hype sellers', note: 'Phones and SIM cards', item: 'sims', n: 12, furn: ['phonewall'], works: ['scam'] },
};
export const TRADE_KEYS = Object.keys(TRADES) as Trade[];
export const PLANS: Record<Plan, { label: string; note: string }> = {
  low: { label: 'Keep your heads down', note: 'Less trouble with gangs for a few days' }, save: { label: 'Put money aside', note: 'They grow a little faster' }, push: { label: 'Take the next one', note: 'New corners and clients come sooner, and so does trouble' },
};
export const RISE = {
  /** Trust it takes before they let the player back them. */ trust: 6, /** The cut they start at, the ones to pick from, and the most they think is fair. */ cut: 0.1, cuts: [0, 0.1, 0.2, 0.3, 0.4], fair: 0.2,
  /** Points a day toward the next stage out of 100: with a little help, for each point of care, and by stage. */ base: 3, pace: [1.45, 0.85] as const, /** Fewest days at each stage. */ least: [5, 8] as const,
  /** How much help they remember, what fades in a day, and what each kind adds. */ care: 10, fade: 0.12, less: 0.3, tip: 1, gear: 4, job: 3, supply: 0.6, advice: 1.5, kit: 3,
  /** Below this loyalty nothing grows. */ sulk: 35,
  /** What one corner brings a crew in a day, and one client a hustle crew. */ corner: 130, client: 16, /** Clients to begin with, and the most at each stage. */ clients: [3, 9, 26] as const,
  /** Corners a crew holds when it reaches each stage, and the most then. */ corners: [1, 2, 3] as const, most: [1, 3, 5] as const,
  /** Units each corner takes off the player in a day, and what they pay of the usual price. */ buys: 3, pays: 0.6,
  /** Money for a tip. */ tipCost: 50, /** Days advice lasts, and between two pieces of it. */ plan: 4, advise: 2,
  /** Trouble: odds a day for a crew with one corner next to a gang, hours to do something about it, points of growth it costs, and what help costs. */ trouble: 0.04, wait: 30, beaten: 25, send: 200,
  /** Loyalty and stage from which they turn up when the player is losing, and what each stage adds to a raid failing. */ friend: 70, stands: 0.15,
  /** What a small gang at the player's side takes off what another gang wants at a sit-down. */ seat: 0.06,
  /** How many colors there are for them. */ colors: 5,
};
export interface Deal { /** The player's place they collect from. */ lot: number; item: Item; /** Days in a row there was too little. */ missed: number }
export interface Rise {
  stage: Stage; /** Out of 100, toward the next stage. */ grown: number; /** What they think of the player, 0 to 100. */ loyalty: number; standing: Standing;
  /** The player's share of what they make. */ cut: number; shape: Record<Shape, number>; /** Help they have had lately, 0 to RISE.care. */ care: number;
  /** Corners besides their first one. */ more: number[]; /** What a hustle crew has instead, and what it was given. */ clients: number; kit: Record<Trade, number>;
  /** Set once people know them. */ name: string; color: number; /** The days the player began to back them, and they reached this stage. */ since: number; up: number;
  /** How far gone they are: 1 pays late, 2 stops answering, 3 is seen with another gang. And the day it got there. */ sign: 0 | 1 | 2 | 3; signed: number; /** The gang they spend time with or joined, and the one that is after them. */ gang: Gang | 0; foe: Gang | 0;
  /** Why they are unhappy, and the day it last happened. */ grudges: Partial<Record<Cause, number>>; offer: { gang: Gang; until: number } | null; trouble: { gang: Gang; until: number } | null;
  /** Promises made at a table, and until when. */ vows: { help?: number; cut?: number; supply?: number };
  /** They are fighting the war for the city, see war.ts, and do not grow until it is over. */ war?: boolean; deal: Deal | null; lent: WeaponId[]; plan: { is: Plan; until: number } | null; /** Days of the last tip, advice and goods by hand. */ tipped: number; advised: number; handed: number;
  /** Paid this morning, held back for now, and paid in all. */ paid: number; owed: number; total: number; /** The days they last did something to the player, and the player's guards went after them. */ struck: number; went: number;
}
export interface Table extends Meet { corner: number; at: number; until: number; told: boolean; met: boolean; patience: number }
export interface Rises { /** By the crew's own corner, which never changes. Kept after a crew is gone, for how the story ends. */ crews: Record<number, Rise>; talk: Table | null }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Rises => sim.state.x.rise, cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const bossOfCrew = (sim: Sim, c: CornerCrew): Person => sim.state.people[c.boss];

// ---------- lookups ----------
/** What is kept about a crew the player has backed, whatever became of it. */
export const riseOf = (sim: Sim, c: CornerCrew): Rise | undefined => of(sim)?.crews[c.corner];
/** Every crew the player backs or has fallen out with, that is still around. */
export interface Backed { c: CornerCrew; r: Rise }
export const backed = (sim: Sim): Backed[] => sim.state.x.rivals.crews.filter(c => c.state === 'here' && riseOf(sim, c)).map(c => ({ c, r: riseOf(sim, c)! }));
/** The ones who are on the player's side. */
export const friendsOf = (sim: Sim): Backed[] => backed(sim).filter(({ r }) => r.standing === 'with');
/** Every corner a street crew holds, its first one first. */
export const turfOf = (sim: Sim, c: CornerCrew): number[] => (c.hustle ? [] : [c.corner, ...(riseOf(sim, c)?.more ?? [])]);
export const stageName = (c: CornerCrew, r: Rise) => STAGES[c.hustle ? 'hustle' : 'street'][r.stage];
/** What people call them: a name of their own once they have one. */
export const called = (sim: Sim, c: CornerCrew) => { const n = riseOf(sim, c)?.name; return n ? `the ${n}` : crewName(sim, c); };
/** What stands out about them, once something does. */
export const shapeOf = (r: Rise): Shape | null => { const k = (Object.keys(SHAPES) as Shape[]).reduce((a, b) => (r.shape[b] > r.shape[a] ? b : a)); return r.shape[k] >= 25 ? k : null; };
export const tradeOf = (r: Rise): Trade | null => { const k = TRADE_KEYS.reduce((a, b) => (r.kit[b] > r.kit[a] ? b : a)); return r.kit[k] > 0 ? k : null; };
/** For whoever writes the endings: how far each crew got, how loyal it is, and how it stands with the player. */
export const crewRecords = (sim: Sim) => sim.state.x.rivals.crews.filter(c => riseOf(sim, c)).map(c => { const r = riseOf(sim, c)!; return { corner: c.corner, hustle: !!c.hustle, name: r.name, stage: r.stage, stageName: stageName(c, r), loyalty: r.loyalty, standing: r.standing, shape: shapeOf(r), trade: tradeOf(r), corners: turfOf(sim, c).length, clients: r.clients }; });
/** What they sell in the street: the player's goods, or else something of their own. */
export const wareOfCrew = (sim: Sim, c: CornerCrew): Good => { const k = riseOf(sim, c)?.deal?.item; return (GOODS as Item[]).includes(k!) ? (k as Good) : HABITS[bossOfCrew(sim, c).look % HABITS.length]; };

// ---------- what changed ----------
/** Notes where a crew stands now. Call what comes back afterwards for the words that say what moved, to end a message with. */
export function tally(sim: Sim, c: CornerCrew): () => string {
  const read = (): [string, number][] => {
    const r = riseOf(sim, c), trust: [string, number] = ['Trust', bossOfCrew(sim, c).rel];
    return r ? [['Loyalty', r.loyalty], trust, ['Growth', r.grown], ['Muscle', r.shape.muscle], ['Money', r.shape.cash], ['Sense', r.shape.sense], c.hustle ? ['Clients', r.clients] : ['Corners', turfOf(sim, c).length]] : [trust];
  };
  const boss = c.boss, was = new Map(read());
  return () => {
    // A new boss is somebody else, so there is no trust to compare.
    const moved = read().flatMap(([k, n]) => { const from = was.get(k), by = from === undefined || (k === 'Trust' && c.boss !== boss) ? 0 : Math.round(n) - Math.round(from); return by ? [`${k} ${by > 0 ? '+' : ''}${by}, now ${Math.round(n)}`] : []; });
    return moved.length ? ` (${moved.join(' · ')})` : '';
  };
}

// ---------- what they make ----------
/** What a crew takes in a day, before the player's cut. */
export function takeOf(sim: Sim, c: CornerCrew, r: Rise) {
  if (laidUp(sim, c)) return 0; const rich = 0.8 + (0.5 * r.shape.cash) / 100;
  if (c.hustle) return Math.round(r.clients * RISE.client * rich);
  const k = wareOfCrew(sim, c); return Math.round(turfOf(sim, c).reduce((n, q) => n + RISE.corner * Math.min(1.2, SELL[k].fits[kindOf(sim, q)]) * (1 - sim.state.heat[sim.city.corners[q].district] / 250), 0) * rich);
}
/** What the player's share comes to on an ordinary day. */
export const cutPay = (sim: Sim, c: CornerCrew, r: Rise) => Math.round(takeOf(sim, c, r) * r.cut);
/** What they would buy from the player: a street crew sells it on, a hustle crew works with it. */
export const buysOf = (c: CornerCrew): Item[] => (c.hustle ? TRADE_KEYS.map(k => TRADES[k].item) : GOODS);
export const dailyNeed = (sim: Sim, c: CornerCrew, r: Rise) => (c.hustle ? 2 + r.stage * 2 : RISE.buys * turfOf(sim, c).length);
const priceTo = (sim: Sim, c: CornerCrew, k: Item) => ITEMS[k].price * (sim.state.market[sim.city.corners[c.corner].district][k] ?? 1) * RISE.pays;
/** Money for goods, wherever they came from. */
function sellTo(sim: Sim, c: CornerCrew, r: Rise, k: Item, n: number, lot: number) {
  const took = Math.round(n * priceTo(sim, c, k)), trade = TRADE_KEYS.find(t => TRADES[t].item === k); sim.state.dirty += took; noteSold(sim, lot, k, n, took); sim.glut(sim.city.corners[c.corner].district, k, n * CORNERS.push); if (ITEMS[k].illegal) dealt(sim, k, n);
  sim.bump('sales'); sim.bump('earned', took); sim.bump('crewSupply', took); r.shape.cash = Math.min(100, r.shape.cash + 1.5); if (c.hustle && trade) r.kit[trade] += n / TRADES[trade].n; return took;
}

// ---------- backing them ----------
const fresh = (sim: Sim, c: CornerCrew): Rise => ({
  stage: 0, grown: 0, loyalty: clamp(50 + bossOfCrew(sim, c).rel / 4, 40, 70), standing: 'with', cut: RISE.cut, shape: { muscle: c.taste === 'fists' ? 12 : 4, cash: c.taste === 'money' ? 12 : 4, sense: 0 }, care: 2, more: [], clients: c.hustle ? RISE.clients[0] : 0, kit: { hack: 0, forge: 0, hype: 0 },
  name: '', color: Object.keys(of(sim).crews).length % RISE.colors, since: sim.state.day, up: sim.state.day, sign: 0, signed: sim.state.day, gang: 0, foe: 0, grudges: {}, offer: null, trouble: null, vows: {}, deal: null, lent: [], plan: null, tipped: -1, advised: -9, handed: -1, paid: 0, owed: 0, total: 0, struck: -1, went: -1,
});
export function back(sim: Sim, c: CornerCrew): Result {
  const p = bossOfCrew(sim, c); if (riseOf(sim, c)) return no('You are behind them already.'); if (p.rel < RISE.trust) return no(`"${p.first} doesn't take money from strangers." Get to know them first.`);
  of(sim).crews[c.corner] = fresh(sim, c); c.paid = true; sim.bump('backed'); sim.feel(p, 3, 'You got behind them');
  return ok(`"You help us get somewhere, you get ${Math.round(RISE.cut * 100)}% of what we make. We still run it our way."`);
}
export const like = (r: Rise, n: number) => { r.loyalty = clamp(r.loyalty + (n < 0 ? n * (1 - r.shape.sense / 250) : n), 0, 100); };
const tended = (r: Rise, n: number) => { r.care = Math.min(RISE.care, r.care + n); };
const shaped = (r: Rise, k: Shape, n: number) => { r.shape[k] = clamp(r.shape[k] + n, 0, 100); };
/** Whether the boss will talk to the player, in the street or on the phone. */
export const answers = (r: Rise) => r.standing === 'with' && r.sign < 2;
const sour = 'They have nothing to say to you. Sit down with them first.';

export function tip(sim: Sim, c: CornerCrew): Result {
  const r = riseOf(sim, c); if (!r) return no('You are not behind them.'); if (!answers(r)) return no(sour); if (r.tipped === sim.state.day) return no('They had something from you today.'); if (sim.state.dirty < RISE.tipCost) return no(`You need ${money(RISE.tipCost)}.`);
  sim.state.dirty -= RISE.tipCost; r.tipped = sim.state.day; tended(r, RISE.tip); like(r, 1); sim.feel(bossOfCrew(sim, c), 1, 'You looked after their crew'); return ok('"Good. The others get paid on time for once."');
}
/** The cheapest gun or bat the player can spare. They keep it for as long as they are with the player. */
export function lend(sim: Sim, c: CornerCrew, slot: 'gun' | 'swing'): Result {
  const r = riseOf(sim, c), k = spareGear(sim)[slot]; if (!r) return no('You are not behind them.'); if (!answers(r)) return no(sour); if (!k) return no(slot === 'gun' ? `You need a gun and ${ROUGH.rounds} rounds.` : 'You have nothing to swing.');
  dropWeapon(sim, k); if (slot === 'gun') sim.state.weapons.ammo -= ROUGH.rounds; r.lent.push(k); sim.bump('crewGear'); shaped(r, 'muscle', slot === 'gun' ? 22 : 9); tended(r, RISE.gear * (slot === 'gun' ? 1 : 0.5)); like(r, slot === 'gun' ? 3 : 1); return ok(`They have your ${WEAPONS[k].name.toLowerCase()} now. People will step aside for them.`);
}
/** Asks for one of the player's weapons back. */
export function takeBack(sim: Sim, c: CornerCrew): Result {
  const r = riseOf(sim, c), k = r?.lent[r.lent.length - 1]; if (!r || !k) return no('They have nothing of yours.'); if (!answers(r)) return no(sour);
  r.lent.pop(); giveWeapon(sim, k); const gun = WEAPONS[k].slot === 'gun'; shaped(r, 'muscle', gun ? -18 : -7); like(r, -5); return ok(`They hand back your ${WEAPONS[k].name.toLowerCase()}, slowly.`);
}
/** Advice is free, and they do what they like with it. Those who trust the player listen more often. */
export function advise(sim: Sim, c: CornerCrew, is: Plan): Result {
  const r = riseOf(sim, c); if (!r) return no('You are not behind them.'); if (!answers(r)) return no(sour); if (sim.state.day - r.advised < RISE.advise) return no('They heard you the last time. Give it a day or two.');
  r.advised = sim.state.day; sim.bump('crewAdvice'); shaped(r, 'sense', 7); tended(r, RISE.advice); like(r, 0.5);
  if (!sim.rng.chance(0.25 + r.loyalty / 130)) return ok('They nod. You can tell they will do it their own way.');
  r.plan = { is, until: sim.now() + RISE.plan * 24 }; return ok(is === 'low' ? '"Quiet it is. For a few days."' : is === 'save' ? '"Yeah. We should be putting some away."' : '"About time. We know just the place."');
}
export function setCut(sim: Sim, c: CornerCrew, n: number): Result {
  const r = riseOf(sim, c); if (!r || r.standing !== 'with') return no('They don\'t pay you anything.'); if (n === r.cut) return ok('That is what they pay now.'); const less = n < r.cut, vow = r.vows.cut !== undefined && sim.now() < r.vows.cut && n > RISE.cut; r.cut = n;
  if (vow) { delete r.vows.cut; broke(sim, c, r, 'You told them the cut would stay low'); return ok('"You sat at that table and said it would stay where it was."'); }
  if (less) { like(r, 4); if (n <= RISE.fair) delete r.grudges.cut; return ok(`"${Math.round(n * 100)}%. We can live with that."`); }
  return ok(n > RISE.fair ? `"${Math.round(n * 100)}%? For what?" They will pay it. For now.` : `"${Math.round(n * 100)}%. Fine."`);
}
/** Goods out of the player's pockets, up to two days' worth at a time. */
export function handGoods(sim: Sim, c: CornerCrew, k: Item): Result {
  const r = riseOf(sim, c); if (!r) return no('You are not behind them.'); if (!answers(r)) return no(sour); if (r.handed === sim.state.day) return no('They have all they can use for today.');
  const n = Math.min(sim.carrying(k), dailyNeed(sim, c, r) * 2); if (!buysOf(c).includes(k) || n < 1) return no('You have none on you.');
  sim.spend(k, n); r.handed = sim.state.day; const took = sellTo(sim, c, r, k, n, -1); tended(r, RISE.supply * 2); like(r, 1); return ok(`They take ${n} ${ITEMS[k].name.toLowerCase()} for ${money(took)}.`);
}
/** They come by a place of the player's every morning and buy what they need. */
export function supplyFrom(sim: Sim, c: CornerCrew, lot: number, item: Item): Result {
  const r = riseOf(sim, c); if (!r) return no('You are not behind them.'); if (!answers(r)) return no(sour); if (!buysOf(c).includes(item)) return no('They have no use for that.');
  r.deal = { lot, item, missed: 0 }; delete r.vows.supply; return ok(`They come by ${sim.lotName(lot)} every morning for ${dailyNeed(sim, c, r)} ${ITEMS[item].name.toLowerCase()}, at ${money(Math.round(priceTo(sim, c, item)))} each. They count on it being there.`);
}
/** The player's own places with a rack that such goods could be collected from. */
export const depots = (sim: Sim) => sim.owned().filter(b => b.lot >= 0);
/** A machine still in its box, or a set of the smaller things, for a hustle crew. */
export function giveKit(sim: Sim, c: CornerCrew, t: Trade): Result {
  const r = riseOf(sim, c), T = TRADES[t], h = sim.state.hand; if (!r || !c.hustle) return no('They have no use for that.'); if (!answers(r)) return no(sour);
  const boxed = !!h?.furn && T.furn.includes(h.furn); if (!boxed && sim.carrying(T.item) < T.n) return no(`Bring them ${T.n} ${ITEMS[T.item].name.toLowerCase()}, or a machine in its box.`);
  if (boxed) sim.state.hand = null; else sim.spend(T.item, T.n); const was = tradeOf(r); r.kit[t] += boxed ? 4 : 1; shaped(r, 'cash', boxed ? 8 : 3); tended(r, RISE.kit * (boxed ? 1.3 : 0.7)); like(r, 2);
  return ok(tradeOf(r) !== was ? `"Now this we can work with." They are turning into ${T.label.toLowerCase()}.` : '"That goes straight on the bench."');
}
/** A job they did for the player, from rough.ts. Good work brings them on, a beating on the player's account doesn't. */
export function jobDone(sim: Sim, c: CornerCrew, well: boolean) { const r = riseOf(sim, c); if (!r || r.standing !== 'with') return; if (well) { tended(r, RISE.job); r.grown = Math.min(100, r.grown + 3); like(r, 2); } else like(r, -3); }
/** Added to the odds of a job: bigger crews are better, and a hustle crew is best at its own trade. */
export function edge(sim: Sim, c: CornerCrew, w: Work) { const r = riseOf(sim, c); if (!r) return 0; const t = tradeOf(r); return r.stage * 0.06 + (c.hustle ? (t && TRADES[t].works.includes(w) ? 0.05 + r.stage * 0.04 : 0) : r.shape.muscle / 1000); }
/** A promise to them was broken. */
export function broke(sim: Sim, c: CornerCrew, r: Rise, why: string) { const moved = tally(sim, c); r.grudges.promise = sim.state.day; like(r, -20); sim.bump('crewPromises'); sim.say(`${cap(called(sim, c))} won't forget it. ${why}${moved()}`, 'bad'); }

// ---------- growing ----------
/** Points toward the next stage a day as things stand, or why there are none. */
export function growthOf(sim: Sim, c: CornerCrew, r: Rise): { rate: number; why?: string } {
  if (r.standing !== 'with') return { rate: 0, why: 'They are not with you' }; if (r.stage > 1) return { rate: 0, why: 'As big as they get' };
  if (laidUp(sim, c)) return { rate: 0, why: 'Off the street for now' }; if (r.trouble) return { rate: 0, why: 'Busy with trouble' }; if (r.care < 0.5) return { rate: 0, why: 'Nobody looks after them' }; if (r.loyalty < RISE.sulk) return { rate: 0, why: 'Too unhappy with you' };
  if (r.grown >= 100 && r.stage === 1 && !c.hustle && turfOf(sim, c).length < RISE.corners[2]) return { rate: 0, why: `They need ${RISE.corners[2]} corners first` };
  return { rate: (RISE.base + r.care) * (0.5 + r.loyalty / 200) * RISE.pace[r.stage as 0 | 1] * (r.plan?.is === 'save' ? 1.15 : 1) };
}
/** The best free corner next to theirs, or failing that the nearest one. Their pick, not the player's. */
export function nextCorner(sim: Sim, c: CornerCrew): number {
  const mine = turfOf(sim, c), k = wareOfCrew(sim, c), all = sim.city.corners, free = (q: number) => all[q].adj.length > 0 && sim.control(q) < 0 && !crewAt(sim, q), at = all[c.corner], near = [...new Set(mine.flatMap(q => all[q].adj))].filter(free);
  if (near.length) return near.sort((a, b) => SELL[k].fits[kindOf(sim, b)] - SELL[k].fits[kindOf(sim, a)] || a - b)[0];
  const far = all.filter(q => free(q.id)).sort((a, b) => dist2(a.x, a.z, at.x, at.z) - dist2(b.x, b.z, at.x, at.z))[0]; return far?.id ?? -1;
}
const SURNAMES = ['Nine', 'Kings', 'Saints', 'Ravens', 'Regulars'], FIRMS = ['Systems', 'Works', 'Exchange', 'Supply', 'Partners'];
function nameFor(sim: Sim, c: CornerCrew, r: Rise) { return c.hustle ? `${cap(c.hustle)} ${FIRMS[r.color]}` : `${sim.city.corners[c.corner].name.split(/ (?:&|and|\/) /)[0].replace(/ (St|Ave|Rd|Blvd|Pl|Ln|Dr|Way)\.?$/, '')} ${SURNAMES[r.color]}`; }
function takeCorner(sim: Sim, c: CornerCrew, r: Rise) { const q = nextCorner(sim, c); if (q < 0) return false; r.more.push(q); sim.say(`${cap(called(sim, c))} took ${sim.city.corners[q].name}`, 'info'); return true; }
/** Up a stage, with the corners and the name that go with it. */
export function stageUp(sim: Sim, c: CornerCrew, r: Rise) {
  const was = called(sim, c), moved = tally(sim, c); r.stage++; r.grown = 0; r.up = sim.state.day; r.name ||= nameFor(sim, c, r); like(r, 5); sim.bump('crewStages');
  if (c.hustle) r.clients = Math.max(r.clients, RISE.clients[r.stage - 1] + 1); else while (turfOf(sim, c).length < RISE.corners[r.stage] && takeCorner(sim, c, r));
  const p = bossOfCrew(sim, c), t = tradeOf(r), text = r.stage === 1 ? (c.hustle ? `${c.hustle} go by the ${r.name} now${t ? `, and people know them as ${TRADES[t].label.toLowerCase()}` : ''}` : `${cap(was)} have a name now: the ${r.name}. ${sim.name(p)} runs them`) : c.hustle ? `The ${r.name} have clients all over the city` : `The ${r.name} are a gang of their own now, and ${sim.name(p)} gets a seat when gangs sit down`;
  sim.say(`${text}${moved()}`, 'good'); sim.report(text);
}
function grow(sim: Sim, c: CornerCrew, r: Rise) {
  const age = sim.state.day - r.up, push = r.plan?.is === 'push'; if (r.war || laidUp(sim, c) || r.trouble || r.care < 0.5 || r.loyalty < RISE.sulk) return;
  if (r.stage < 2) r.grown = clamp(r.grown + growthOf(sim, c, r).rate, 0, 100);
  if (r.stage < 2 && r.grown >= 100 && age >= RISE.least[r.stage as 0 | 1] && (c.hustle || r.stage === 0 || turfOf(sim, c).length >= RISE.corners[2])) { stageUp(sim, c, r); return; }
  if (c.hustle) { if (r.clients < RISE.clients[r.stage] && sim.rng.chance(push ? 0.9 : 0.6)) r.clients += r.stage + 1; return; }
  const want = r.stage === 1 ? (r.grown > 50 ? 3 : 2) : r.stage === 2 ? Math.min(RISE.most[2], 3 + Math.floor(age / 5)) : 1; if (turfOf(sim, c).length < want && sim.rng.chance(push ? 0.9 : 0.5)) takeCorner(sim, c, r);
}
/** They lost a fight: growth, the last corner they took, and a few days on their feet. */
export function beaten(sim: Sim, c: CornerCrew, r: Rise, days = ROUGH.hurt) {
  r.grown = Math.max(0, r.grown - RISE.beaten * (1 - r.shape.sense / 200)); sim.state.x.rough.out[c.corner] = sim.now() + days * 24; if (c.hustle) r.clients = Math.max(1, Math.round(r.clients * 0.75)); else r.more.pop();
  if (r.stage === 2 && !c.hustle && turfOf(sim, c).length < RISE.corners[1]) { r.stage = 1; r.grown = 50; r.up = sim.state.day; }
}

// ---------- trouble with a gang ----------
/** A gang goes after them. The player hears about it in time to do something. */
export function attacked(sim: Sim, c: CornerCrew, g: Gang) {
  const r = riseOf(sim, c); if (!r || r.trouble || r.standing !== 'with') return; r.trouble = { gang: g, until: sim.now() + RISE.wait }; r.foe = g; sim.bump('crewTrouble');
  sim.say(`${the(sim, g)} are leaning on ${called(sim, c)}. ${bossOfCrew(sim, c).first} is asking for help. See Rivals on your phone`, 'bad');
}
/** How it went. `helped` is whether the player did anything. */
export function settleTrouble(sim: Sim, c: CornerCrew, r: Rise, won: boolean, helped: boolean) {
  const t = r.trouble; if (!t) return; const moved = tally(sim, c); r.trouble = null; const who = called(sim, c), vow = r.vows.help !== undefined && sim.now() < r.vows.help;
  if (helped) { sim.bump('crewHelped'); like(r, won ? 9 : 4); tended(r, 2); delete r.grudges.help; } else { r.grudges.help = sim.state.day; if (vow) { delete r.vows.help; broke(sim, c, r, 'You promised to be there'); } else like(r, won ? -6 : -13); }
  if (won) sim.say(`${cap(who)} saw ${low(sim, t.gang)} off${helped ? ', with your help' : ' on their own. They noticed you weren\'t there'}${moved()}`, helped ? 'good' : 'info'); else { beaten(sim, c, r); sim.say(`${the(sim, t.gang)} beat up ${who}${helped ? '. At least you tried' : '. Nobody came to help them'}${moved()}`, 'bad'); }
}
/** Odds that they hold, with guards or money from the player, or with neither. */
export const holdOdds = (r: Rise, how: 'guards' | 'cash' | 'none', n = 0) => clamp(r.shape.muscle / 170 + r.stage * 0.05 + (how === 'guards' ? 0.35 + 0.2 * n : how === 'cash' ? 0.35 : 0.05), 0, 0.95);
export const helpCost = (r: Rise) => RISE.send * (r.stage + 1);
export function sendCash(sim: Sim, c: CornerCrew): Result {
  const r = riseOf(sim, c), n = r ? helpCost(r) : 0; if (!r?.trouble) return no('Nobody is after them.'); if (sim.state.dirty < n) return no(`You need ${money(n)}.`); sim.state.dirty -= n;
  const g = r.trouble.gang, won = sim.rng.chance(holdOdds(r, 'cash')); settleTrouble(sim, c, r, won, true); return ok(won ? `It bought enough friends to send ${low(sim, g)} home.` : 'It wasn\'t enough. They know you tried.');
}

// ---------- when the player needs somebody ----------
const loyal = (sim: Sim): Backed[] => friendsOf(sim).filter(({ c, r }) => r.stage > 0 && r.loyalty >= RISE.friend && !c.hustle && !laidUp(sim, c) && !r.trouble);
/** The best crew that would come running, or null. */
export const helper = (sim: Sim): Backed | null => loyal(sim).sort((a, b) => b.r.stage - a.r.stage || b.r.shape.muscle - a.r.shape.muscle)[0] ?? null;
/** Added to the odds that a raid on the player fails while they are away. */
export const standsBy = (sim: Sim) => { const h = helper(sim); return h ? h.r.stage * RISE.stands + h.r.shape.muscle / 1000 : 0; };
/** What a gang asks for at the table, against the usual, with small gangs on the player's side. */
export const seatOf = (sim: Sim) => { const n = friendsOf(sim).filter(({ c, r }) => r.stage === 2 && !c.hustle && r.loyalty >= 50).length; return 1 - Math.min(2, n) * RISE.seat; };

// ---------- time ----------
function supply(sim: Sim, c: CornerCrew, r: Rise) {
  const d = r.deal; if (!d) return; const b = sim.bizAt(d.lot), need = dailyNeed(sim, c, r); if (!b || b.faction !== 0) { r.deal = null; broke(sim, c, r, 'The place they collected from is gone'); return; }
  const n = Math.min(need, Math.max(0, Math.floor(b.store[d.item] - (sim.keptBack(b.lot)[d.item] ?? 0)))); if (n > 0) { b.store[d.item] -= n; sellTo(sim, c, r, d.item, n, b.lot); }
  if (n >= need / 2) { d.missed = 0; tended(r, RISE.supply); return; }
  if (++d.missed < 2) { sim.say(`${cap(called(sim, c))} came by ${sim.lotName(b.lot)} and there was hardly any ${ITEMS[d.item].name.toLowerCase()}`, 'bad'); return; }
  r.deal = null; broke(sim, c, r, 'Two mornings in a row they came for goods that weren\'t there');
}
function pay(sim: Sim, c: CornerCrew, r: Rise) {
  let n = cutPay(sim, c, r); r.paid = 0;
  if (r.sign === 3) return; if (r.sign === 2) n = Math.round(n / 2);
  if (r.sign && sim.state.day % 2) { if (n) { r.owed += n; sim.say(`${cap(called(sim, c))} say your money is coming tomorrow`, 'info'); } return; }
  n += r.owed; r.owed = 0; if (n <= 0) return; r.paid = n; r.total += n; sim.state.dirty += n; sim.bump('crewPay', n); sim.bump('earned', n);
}
/** Gangs near a crew that could go after it. A peace with the player covers their friends too. */
const near = (sim: Sim, c: CornerCrew): Gang[] => sim.state.x.rivals.outfits.filter(o => !o.gone && !atPeace(sim, o.gang) && (c.hustle ? true : turfOf(sim, c).some(q => borders(sim, q, o.gang)))).map(o => o.gang);
function risk(sim: Sim, c: CornerCrew, r: Rise) {
  if (r.trouble || laidUp(sim, c)) return; const g = near(sim, c); if (!g.length) return;
  if (sim.rng.chance(RISE.trouble * (c.hustle ? 0.4 : 1 + r.stage * 0.3) * (r.plan?.is === 'low' ? 0.4 : r.plan?.is === 'push' ? 1.6 : 1) * MOOD[sim.options.rivals].push)) attacked(sim, c, g.includes(r.foe as Gang) ? (r.foe as Gang) : sim.rng.pick(g));
}
function day(sim: Sim) {
  for (const c of sim.state.x.rivals.crews) {
    const r = riseOf(sim, c); if (!r) continue; if (c.state !== 'here') { if (r.standing !== 'joined') r.standing = 'over'; r.trouble = null; r.offer = null; r.deal = null; continue; }
    // A corner a gang set up shop on is gone, and so is one the player sells on.
    r.more = r.more.filter(q => { if (pitchAt(sim, q)) { like(r, -6); sim.say(`${cap(called(sim, c))} gave up ${sim.city.corners[q].name}, since you sell there`, 'bad'); return false; } return !gangOn(sim, q); });
    if (r.plan && r.plan.until <= sim.now()) r.plan = null;
    if (r.standing === 'with') { supply(sim, c, r); pay(sim, c, r); grow(sim, c, r); risk(sim, c, r); } else r.paid = 0;
    dayOfTurning(sim, c, r); r.care = Math.max(0, r.care * (1 - RISE.fade) - RISE.less);
  }
}
export const rise: Feature<Rises> = {
  fresh: (): Rises => ({ crews: {}, talk: null }), day, hour: hourOfTurning,
  /** The corners of a crew that went over to a gang are the gang's. */
  turf(sim, target) { for (const c of sim.state.x?.rise ? sim.state.x.rivals.crews : []) { const r = riseOf(sim, c); if (r?.standing === 'joined' && r.gang && !outfitOf(sim, r.gang).gone && sim.state.day - r.signed < 20) for (const q of [c.corner, ...r.more]) target[q][r.gang] += 5; } },
  /** Friends get the player off the street, and pay part of the bill. */
  downed(sim) { const h = helper(sim); if (!h) return; const n = 60 * h.r.stage; sim.state.dirty += n; sim.state.health = Math.min(100, sim.state.health + 20); return `${cap(called(sim, h.c))} carried you out of there, and left ${money(n)} in your coat.`; },
};
