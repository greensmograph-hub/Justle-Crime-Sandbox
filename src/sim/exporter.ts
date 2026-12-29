/**
 * The Exporter: one hidden contact in each city who ships cars overseas and wants a few exact ones at a time. This is the
 * list, what a car is worth to them, and who stands on the lot. Heat is `hotStage` in hotcar.ts and nothing else.
 * The cars themselves are put in the street by src/game/exporter.ts, from what is written here.
 */
import { money } from '../core/money';
import { Rng, clamp, dist2 } from '../core/rng';
import { SIDEWALK, lotOf, lotPoint, nearestCornerId, shoreRect, type City } from '../world/city';
import { fobFrom } from '../world/fobs';
import type { Harm } from './damage';
import { CAR_TRUST, type Gang } from './data';
import type { Feature } from './features';
import { hasFob, hasScanner } from './fobs';
import type { Stage } from './hotcar';
import { newcomer } from './missions';
import { PAINTS } from './tune';
import type { Person, Result, Sim } from './sim';

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

/** What sets one car apart from the rest of the street. It is kept on the car, and saved with the one the player drives. */
export interface Mark {
  /** The entry on the Exporter's list this is. */ want?: number; /** Index into PAINTS. */ paint?: number;
  /** A tracker still calling home, one that has been dealt with, or none. Nobody has looked while it is missing. */ tracker?: 'live' | 'dead' | 'none';
  /** Police were after the player while they drove it. */ chased?: boolean; /** It has new papers, see carwork.ts. */ papers?: boolean;
  /** Left out by the police, and whether it has been sprung. */ bait?: boolean; sprung?: boolean; /** The van the police watch it from. */ watch?: boolean;
  /** Belongs to the boss of this gang. */ gang?: Gang; /** A customer's car, by order. */ order?: number;
}
export type Where = 'kerb' | 'drive' | 'tower' | 'road';
export interface Want {
  id: number; kind: string; paint: number; /** Damage they will overlook, 0 to 1. */ wear: number; pay: number; /** In `sim.now()` hours. */ due: number;
  where: Where; x: number; z: number; yaw: number; /** The tower whose garage it is in, or -1. */ lot: number; /** The hour its owner sets off, and the corners they drive round. */ from: number; beat: number[];
  tracker: boolean; /** The player has it, or had it and lost it. */ state: 'open' | 'taken' | 'gone' | 'done';
}
export interface Exporter {
  /** Who runs the lot, by person id. Nobody has a name until the player is introduced. */ who: number; /** The one who took over is less friendly. */ mean: boolean; vouched: boolean; /** The day the player was let in. */ since: number;
  list: Want[]; seq: number; /** When the next list comes, and until when nobody is dealing, in `sim.now()` hours. */ next: number; shut: number;
}
export const EXPORT = {
  /** Stolen cars sold or stripped before anybody puts in a word. */ proof: 4, /** Trust a chop shop owner needs, on top of taking stolen cars at all. */ trust: CAR_TRUST + 3,
  /** Hours between lists, and the least and most an entry is good for. */ every: 96, due: [54, 84] as const, /** Cars on a list, and once they trust the player. */ few: 2, most: 3, liked: 10,
  /** What a perfect one pays at the least, and what somebody less friendly knocks off the rest. */ least: 1500, mean: 0.88,
  /** Off the price: any scratch, each point of damage, a chase, and by heat stage. A car reported but not hunted still counts as clean. */ scratch: 0.08, damage: 2.4, chase: 0.3, heat: [0, 0, 0.3, 0.55], wreck: 0.45,
  /** What a car with new papers fetches when it isn't on the list. */ papers: 330, showy: 24,
  /** Odds each day, after so many days, that somebody else takes over, and hours the lot is shut after that or after a beating. */ dies: 0.015, after: 14, mourn: 60, hurt: 48,
  /** Hours the owner of a car is out driving, and then stops for a coffee. */ drive: 3, stop: 1,
};
/** Models they ask for, what one pays, and how often. The rarer, the more. */
export const MODELS: [string, number, number][] = [['steambike', 1500, 3], ['vintage', 1550, 4], ['sportbike', 1650, 3], ['offroad', 1700, 4], ['coupe', 1850, 4], ['limo', 2600, 2]];
const FOBBED = ['sportbike', 'offroad', 'coupe', 'limo'];
/** Share of each model that carries a tracker. Ordinary cars hardly ever do. */
export const TRACKED: Record<string, number> = { gt: 0.45, luxsuv: 0.4, wedge: 0.45, executive: 0.4, armored: 0.6, limo: 0.5, coupe: 0.4, offroad: 0.35, sportbike: 0.2, cruiser: 0.08 };
export const of = (sim: Sim): Exporter => sim.state.x.exporter;

// ---------- the lot ----------
/** The lot on the quay: its middle, one metre along the shore and one metre out to sea, and how wide and deep it is. */
export interface Yard { x: number; z: number; rx: number; rz: number; sx: number; sz: number; wide: number; deep: number; block: number }
const WIDE = 18, FROM = 18.8, TO = 33.4;
const yards = new WeakMap<City, Yard>();
/** Behind the warehouses, on a stretch of quay without a pier or a crane. */
export function yardOf(city: City): Yard {
  let y = yards.get(city); if (y) return y;
  const { side, piers } = city.dock, on = side < 2, docks = city.blocks.filter(b => b.kind === 'dock');
  const clear = docks.filter(b => !piers.some(p => p.block === b.id) && !city.landmarks.some(l => l.block === b.id)), b = clear[city.seed % Math.max(1, clear.length)] ?? docks.find(q => !piers.some(p => p.block === q.id)) ?? docks[0];
  // The gap between the two warehouses is the way in.
  const own = city.lots.filter(l => l.block === b.id && l.floors > 0).slice(0, 2), t = own.length === 2 ? (on ? (own[0].x1 + own[1].x0) / 2 : (own[0].z1 + own[1].z0) / 2) : on ? (b.x0 + b.x1) / 2 : (b.z0 + b.z1) / 2;
  const at = (u: number, q: number) => { const s = shoreRect(city, side, t + u, q, t + u, q); return [s.x0, s.z0]; }, m = at(0, (FROM + TO) / 2), r = at(1, (FROM + TO) / 2), s = at(0, (FROM + TO) / 2 + 1);
  y = { x: m[0], z: m[1], rx: r[0] - m[0], rz: r[1] - m[1], sx: s[0] - m[0], sz: s[1] - m[1], wide: WIDE, deep: TO - FROM, block: b.id }; yards.set(city, y); return y;
}
/** A place on the lot: metres along the shore and out to sea from its middle. */
export const onYard = (y: Yard, u: number, v: number) => ({ x: y.x + y.rx * u + y.sx * v, z: y.z + y.rz * u + y.sz * v });
export const inYard = (y: Yard, x: number, z: number, more = 0) => { const dx = x - y.x, dz = z - y.z; return Math.abs(dx * y.rx + dz * y.rz) < y.wide / 2 + more && Math.abs(dx * y.sx + dz * y.sz) < y.deep / 2 + more; };
/** Nothing is stacked on it, or in the way in. Runs before the city is drawn, and leaves the city as the seed makes it for everybody else. */
export function sweep(city: City) {
  const y = yardOf(city), way = { ...y, ...onYard(y, 0, -y.deep / 2 - 7), wide: 4.6, deep: 15 }, gone = city.props.filter(p => p.kind !== 'bollard' && (inYard(y, p.x, p.z, p.kind === 'container' ? 3.4 : 0.6) || inYard(way, p.x, p.z)));
  if (gone.length) { const set = new Set(gone); city.props.splice(0, city.props.length, ...city.props.filter(p => !set.has(p))); }
}

// ---------- the list ----------
const kindAt = (city: City, x: number, z: number) => city.districts[city.corners[nearestCornerId(city, x, z)].district].kind;
const RICH = ['downtown', 'suburb', 'rowhouse'];
/** How far a car stands from home and from anything else on the list, in meters. */
const AWAY = 90, APART = 40;
/** Four corners round one block, in order, with a road along every side. */
function round(city: City, c: number): number[] | null {
  const a = city.corners[c], at = (i: number, j: number) => city.corners.find(q => q.i === i && q.j === j), b = at(a.i + 1, a.j), d = at(a.i + 1, a.j + 1), e = at(a.i, a.j + 1);
  return b && d && e && a.adj.includes(b.id) && b.adj.includes(d.id) && d.adj.includes(e.id) && e.adj.includes(a.id) ? [a.id, b.id, d.id, e.id] : null;
}
/** Every spot of one sort where a wanted car could be. */
export function spotsFor(sim: Sim, where: Where): Pick<Want, 'x' | 'z' | 'yaw' | 'lot' | 'beat'>[] {
  const { city } = sim, h = lotPoint(city.lots[city.home], 0), far = (q: { x: number; z: number }) => dist2(q.x, q.z, h.x, h.z) > AWAY * AWAY, plain = { lot: -1, beat: [] as number[] };
  if (where === 'tower') return city.lots.filter(l => !l.slant && !l.mark && !l.civic && l.x1 - l.x0 > 8 && fobFrom(l) !== null && !hasFob(sim, l.id)).map(l => ({ ...lotPoint(l, 2), yaw: 0, lot: l.id, beat: [] })).filter(far);
  const inside = (q: { x: number; z: number }) => city.blocks.some(b => b.kind === 'built' && q.x > b.x0 + SIDEWALK && q.x < b.x1 - SIDEWALK && q.z > b.z0 + SIDEWALK && q.z < b.z1 - SIDEWALK);
  const parked = city.parked.filter(q => !q.kind && far(q) && RICH.includes(kindAt(city, q.x, q.z)));
  if (where === 'drive') return parked.filter(q => kindAt(city, q.x, q.z) === 'suburb' && inside(q)).map(q => ({ x: q.x, z: q.z, yaw: q.yaw, ...plain }));
  const street = parked.filter(q => !city.blocks.some(b => q.x > b.x0 && q.x < b.x1 && q.z > b.z0 && q.z < b.z1)).map(q => ({ x: q.x, z: q.z, yaw: q.yaw, ...plain }));
  if (where === 'kerb') return street;
  return street.flatMap(q => { const beat = round(city, nearestCornerId(city, q.x, q.z)); return beat ? [{ ...q, beat }] : []; });
}
/** Writes a new list. Whatever was on the old one and never came is forgotten. */
export function newList(sim: Sim) {
  const x = of(sim), now = sim.now(), rng = new Rng((sim.state.seed ^ Math.imul(++x.seq, 0x9e3779b1)) >>> 0), kept = x.list.filter(w => w.state === 'taken' && w.due > now);
  const n = x.who >= 0 && sim.state.people[x.who].rel >= EXPORT.liked && !x.mean ? EXPORT.most : EXPORT.few, ways = rng.shuffle<Where>(['kerb', 'drive', 'tower', 'road']), pool = MODELS.filter(m => !kept.some(w => w.kind === m[0]));
  x.list = kept; x.next = now + EXPORT.every;
  while (x.list.length < n && pool.length) {
    // Without a fob scanner, the first one is always a car that opens the old way.
    const easy = !x.list.length && !hasScanner(sim), from = easy ? pool.filter(m => !FOBBED.includes(m[0])) : pool, [kind, base] = rng.weighted((from.length ? from : pool).map(m => [m, m[2]] as const)); pool.splice(pool.findIndex(m => m[0] === kind), 1);
    const bike = kind.endsWith('bike'), fits = (w: Where) => !(w === 'tower' && (easy || bike)) && !(w === 'road' && bike);
    let spot: ReturnType<typeof spotsFor>[number] | undefined, where: Where = 'kerb';
    for (const w of [...ways.filter(fits), 'kerb' as const]) { const all = spotsFor(sim, w).filter(q => x.list.every(o => dist2(o.x, o.z, q.x, q.z) > APART * APART)); if (all.length) { spot = rng.pick(all); where = w; if (ways.includes(w)) ways.push(...ways.splice(ways.indexOf(w), 1)); break; } }
    if (!spot) break;
    const wear = rng.chance(0.3) ? 0.05 : 0, pay = Math.max(EXPORT.least, base * rng.range(1, 1.12) * (wear ? 0.94 : 1) * (x.mean ? EXPORT.mean : 1));
    x.list.push({ id: x.seq * 10 + x.list.length, kind, paint: rng.int(0, PAINTS.length - 1), wear, pay: Math.round(pay / 10) * 10, due: Math.round(now + rng.range(...EXPORT.due)), where, ...spot, from: rng.pick([9, 12, 17, 19]), tracker: rng.chance(TRACKED[kind] ?? 0.05), state: 'open' });
  }
}
/** Where the owner has a car at this hour: driving round, stopped at the kerb, or put away where nobody gets at it. */
export function out(w: Want, hour: number): 'road' | 'stop' | null { if (w.where !== 'road') return 'stop'; const h = (hour - w.from + 24) % 24; return h < EXPORT.drive ? 'road' : h < EXPORT.drive + EXPORT.stop ? 'stop' : null; }
export const wantOf = (sim: Sim, id: number | undefined) => of(sim).list.find(w => w.id === id);
/** The entry a car would fill. */
export const fills = (sim: Sim, kind: string, m: Mark | undefined) => of(sim).list.find(w => w.kind === kind && w.paint === m?.paint && (w.state === 'open' || w.state === 'taken') && w.due > sim.now());

// ---------- what they pay ----------
export interface Brought { kind: string; damage: number; harm?: Harm; heat: Stage; mark?: Mark }
export interface Offer { pay: number; /** The price before anything came off it. */ full: number; /** What came off, and why. */ cuts: [string, number][]; /** Nothing came off. */ clean: boolean }
/** What a listed car is worth as it stands. New papers settle the heat and the chase, but not the dents. */
export function offerFor(w: Pick<Want, 'pay' | 'wear'>, c: Pick<Brought, 'damage' | 'heat' | 'mark'>): Offer {
  let left = w.pay; const cuts: Offer['cuts'] = [], take = (why: string, share: number) => { const n = Math.round(left * share); if (n > 0) { cuts.push([why, n]); left -= n; } };
  const over = c.damage - w.wear; if (over > 0.004) take('Scratches and dents', clamp(EXPORT.scratch + over * EXPORT.damage, 0, 0.75));
  if (!c.mark?.papers) { if (c.mark?.chased) take('Police chased it', EXPORT.chase); take(c.heat === 3 ? 'Every patrol wants it' : 'Police are looking for it', EXPORT.heat[c.heat]); }
  return { pay: left, full: w.pay, cuts, clean: !cuts.length };
}
/** What any other car with new papers fetches. `show` is how showy that kind is. */
export const papersPay = (show: number, damage: number) => Math.round((EXPORT.papers + show * EXPORT.showy) * (1 - clamp(damage * 1.6, 0, 0.8)) / 10) * 10;
/** Why they won't take a car at all, or an empty string. */
export function turnedAway(sim: Sim, c: Brought): string {
  if (of(sim).shut > sim.now()) return 'The lot is shut.';
  if (c.mark?.gang) return '"I know whose car this is. So do they. Take it back before they ask me."';
  if (c.mark?.tracker === 'live') return '"There is a tracker calling from this car. Get it off my lot, and find it."';
  if (c.harm?.fire || c.harm?.burnt || c.damage > EXPORT.wreck) return '"I ship cars. That is scrap."';
  return !fills(sim, c.kind, c.mark) && !c.mark?.papers ? '"It is not on my list. Bring me what I asked for, or something with papers."' : '';
}
export function handOver(sim: Sim, c: Brought, show: number): Result & { pay: number; clean: boolean } {
  const s = sim.state, x = of(sim), p = keeper(sim), why = turnedAway(sim, c); if (why || !p) return { ...no(why || 'Nobody is here.'), pay: 0, clean: false };
  const w = fills(sim, c.kind, c.mark), o = w ? offerFor(w, c) : null, pay = o ? o.pay : papersPay(show, c.damage); s.dirty += pay; sim.bump('cars'); sim.bump('exported'); sim.bump('exportPay', pay);
  if (!w) return { ...ok(`"Papers in order." ${money(pay)}.`), pay, clean: false };
  w.state = 'done'; if (o!.clean) sim.bump('exportClean'); sim.feel(p, o!.clean ? 5 : pay > w.pay * 0.6 ? 2 : -1, o!.clean ? 'You brought a perfect car' : 'You brought a car off the list', false);
  if (x.list.every(q => q.state === 'done')) sim.say('That is the whole list. A new one comes in a few days', 'good');
  return { ...ok(o!.clean ? `"Exactly as asked." ${money(pay)}.` : `"${pay > w.pay * 0.6 ? 'Not perfect. It will do.' : 'I asked for a car, not a crime scene.'}" ${money(pay)}.`), pay, clean: o!.clean };
}

// ---------- who it is ----------
export const keeper = (sim: Sim): Person | null => { const id = of(sim).who; return id >= 0 ? sim.state.people[id] : null; };
/** Whether the player has shown they can bring cars in. */
export const proven = (sim: Sim) => (sim.state.stats.cars ?? 0) >= EXPORT.proof;
/** What somebody who could make the introduction says to it, or an empty string if they will. A gang boss only needs to be on good terms. */
export function whyNot(sim: Sim, p: Person, boss = false): string {
  if (!proven(sim)) return `Bring in ${EXPORT.proof - (sim.state.stats.cars ?? 0)} more stolen cars first`;
  return !boss && p.rel < EXPORT.trust ? `Needs ${EXPORT.trust} trust` : '';
}
function arrive(sim: Sim, mean: boolean) {
  const x = of(sim), y = yardOf(sim.city), near = sim.city.lots.find(l => l.block === y.block)?.id ?? sim.city.home, p = newcomer(sim, new Rng((sim.state.seed ^ 0x7e11a3 ^ (sim.state.people.length * 7919)) >>> 0), near);
  p.job = 'owner'; p.met = false; x.who = p.id; x.mean = mean; return p;
}
export function introduce(sim: Sim, by: Person, boss = false): Result {
  const x = of(sim), why = whyNot(sim, by, boss); if (x.vouched) return no('You know them already.'); if (why) return no(`${why}.`);
  x.vouched = true; x.since = sim.state.day; const p = arrive(sim, false); newList(sim); sim.bump('exporterMet');
  return ok(`"Go see ${sim.name(p)}, behind the warehouses on the quay. Be polite, and don't lean on anything."`);
}
/** Somebody else takes over the lot, and they are nobody's friend. */
export function successor(sim: Sim, how: string) {
  const x = of(sim), was = keeper(sim); if (!was) return; was.job = 'gone'; const p = arrive(sim, true); p.rel = -5;
  x.list = []; x.shut = sim.now() + EXPORT.mourn; x.next = x.shut; sim.say(`${sim.name(was)} ${how}. ${sim.name(p)} is taking over the lot on the quay, and pays less`, 'bad');
}
export function beaten(sim: Sim) { of(sim).shut = sim.now() + EXPORT.hurt; }

export const exporter = {
  fresh: (): Exporter => ({ who: -1, mean: false, vouched: false, since: 0, list: [], seq: 0, next: 0, shut: 0 }),
  hour(sim) {
    const x = of(sim), now = sim.now(); if (!x.vouched) return;
    for (const w of x.list) if (w.state === 'open' && w.due <= now) w.state = 'gone';
    if (now >= x.next && now >= x.shut) { newList(sim); if (x.list.length) sim.say('The Exporter has a new list. It is on your phone, under Empire', 'info'); }
  },
  day(sim) { const x = of(sim); if (x.vouched && !x.mean && sim.state.day - x.since > EXPORT.after && new Rng((sim.state.seed ^ (sim.state.day * 104729)) >>> 0).chance(EXPORT.dies)) successor(sim, 'was pulled out of the harbor this morning'); },
} satisfies Feature<Exporter>;

// ---------- in words ----------
export const paintName = (i: number | undefined) => (i === undefined ? '' : PAINTS[i].name.toLowerCase());
export const clock = (h: number) => `${((h + 11) % 12) + 1} ${h % 24 < 12 ? 'AM' : 'PM'}`;
export function whereIs(sim: Sim, w: Want): string {
  const at = sim.city.corners[nearestCornerId(sim.city, w.x, w.z)].name, to = w.from + EXPORT.drive;
  return w.where === 'tower' ? `In the garage of ${sim.directions(lotOf(w.lot))}. The door opens by key fob` : w.where === 'drive' ? `In a driveway by ${at}` : w.where === 'road' ? `Its owner drives round ${at} from ${clock(w.from)}, and stops there for coffee at ${clock(to)}` : `Parked on the street by ${at}`;
}
