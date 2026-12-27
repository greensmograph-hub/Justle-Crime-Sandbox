import { isRented } from './lease';
import { money } from '../core/money';
import { Rng, dist2 } from '../core/rng';
import { lotOf, lotPoint, type BizKind, type DistrictKind } from '../world/city';
import { unitOf } from '../world/interior';
import type { CityType } from '../world/types';
import { memberOf } from './crew';
import { startsOnDays } from './schedule';
import { FURN, PRODUCTS, type FurnKind, type TrophyKind } from './data';
import type { Ask, Bend, Feature } from './features';
import type { Person, Sim } from './sim';
import type { SkillId } from './skills';

/**
 * The player's own story: who they were, where they come from and what sort of city it is, all picked in the new game wizard,
 * then the goals a name is made of and the trophies picked up on the way. Goals are never handed out in order and none is
 * needed: the game goes on whatever happens. On day 100 the paper looks back, and goals still count after that.
 */
export type Past = 'nobody' | 'driver' | 'boxer' | 'gardener' | 'bartender' | 'bookkeeper' | 'excop' | 'excon' | 'hustler' | 'phreak';
export interface Start { city: CityType; /** The kind of neighborhood the player grew up in and lives in. */ from: DistrictKind | null; past: Past }
export interface Story extends Start { /** What the start brings has been handed out. */ begun: boolean; /** The day each goal was met. */ done: Record<string, number>; /** The day each trophy was earned. */ trophies: Partial<Record<TrophyKind, number>>; /** Trophies the street has still to bring home. */ due: TrophyKind[]; /** The paper has looked back. */ judged: boolean }
export const PLAIN: Start = { city: 'metro', from: null, past: 'nobody' };
export const VERDICT = 100;

type Bends = Partial<Record<Bend, number>>;
interface Choice { name: string; note: string; bend?: Bends }
/** What each type of city is like to do business in. How it is built is in world/types.ts. */
export const CITIES: Record<CityType, Choice> = {
  metro: { name: 'Big city', note: 'A bit of everything, and nothing made easy.' },
  border: { name: 'Border town', note: 'Half industry. Shipping by train and boat costs 20% less and pays 25% more.', bend: { port: 0.8 } },
  resort: { name: 'Resort town', note: 'Bars everywhere. Clubs and gambling draw 30% more people, but property costs 15% more.', bend: { nightlife: 1.3, property: 1.15 } },
  mill: { name: 'Mill town', note: 'Low and cheap. Property costs 20% less, supplies 8% less and crew get more done. Businesses earn 15% less.', bend: { property: 0.8, cost: 0.92, work: 1.08, income: 0.85 } },
  capital: { name: 'Capital', note: 'Towers and money. Businesses earn 20% more and cost 25% more, and the gangs start out rich.', bend: { income: 1.2, property: 1.25 } },
  oldport: { name: 'Old port', note: 'Tight streets and old loyalties. An experienced friend works for you from day one.' },
};
export const HOMES: Record<DistrictKind, Choice> = {
  downtown: { name: 'Downtown', note: 'The bank takes 20% more from you a day.', bend: { deposit: 1.2 } },
  oldtown: { name: 'Old town', note: 'Shops charge you 4% less.', bend: { cost: 0.96 } },
  projects: { name: 'The projects', note: 'Room for one more on your crew.' },
  industrial: { name: 'Industrial', note: 'Your crew get 6% more done.', bend: { work: 1.06 } },
  rowhouse: { name: 'Row houses', note: 'Protection pays 15% more.', bend: { protection: 1.15 } },
  suburb: { name: 'The suburbs', note: 'A quiet name out here: crimes draw 6% less heat.', bend: { heat: 0.94 } },
};
export const ANYWHERE = { name: 'Anywhere', note: 'You live near the middle, and nobody knows you.' }, KIN = 1.2;
export const PASTS: Record<Past, Choice & { wants?: Partial<Record<Ask, number>> }> = {
  nobody: { name: 'Nobody special', note: 'No head start and no baggage.' },
  driver: { name: 'Getaway driver', note: 'You own an old hatchback and jobs pay 20% more. Police know your face: crimes draw 10% more heat.', bend: { job: 1.2, heat: 1.1 } },
  boxer: { name: 'Boxer', note: 'Start with a bat. Threats bring 35% more and your crew fight 15% harder. People warm to you 10% slower.', bend: { scare: 1.35, fight: 1.15, gain: 0.9 } },
  gardener: { name: 'Gardener', note: 'Start with a second planter, more soil, seeds and water, and strong roots. Nobody is scared of you: threats bring half.', bend: { scare: 0.5 } },
  bartender: { name: 'Bartender', note: 'Three bar and diner owners already like you, and people warm to you 10% faster. You start with $60.', bend: { gain: 1.1 } },
  bookkeeper: { name: 'Bookkeeper', note: 'Start with $1,000 in the bank and two sets of books. Threats bring 30% less and crew fight 15% worse.', bend: { scare: 0.7, fight: 0.85 } },
  excop: { name: 'Ex-cop', note: 'Bribes cost 30% less and crimes draw 10% less heat. People want 2 more trust before they deal or work with you.', bend: { bribe: 0.7, heat: 0.9 }, wants: { deal: 2, hire: 2 } },
  excon: { name: 'Fresh out of prison', note: 'A cellmate works for you, with room for one more. Crimes draw 15% more heat.', bend: { heat: 1.15 } },
  hustler: { name: 'Hustler', note: 'Buyers pay 5% more. Trust you lose costs 30% more, and word travels.', bend: { price: 1.05, loss: 1.3, gossip: 1.2 } },
  phreak: { name: 'Phone phreak', note: 'Start with a camera drone and steady solder. Favors from the police cost 20% more.', bend: { bribe: 1.2 } },
};
export const CITY_KEYS = Object.keys(CITIES) as CityType[], HOME_KEYS = Object.keys(HOMES) as DistrictKind[], PAST_KEYS = Object.keys(PASTS) as Past[];
export const tale = (sim: Sim): Story => sim.state.x.story;

// ---------- the start ----------
/** Hands out what the start brings, once. A plain start changes nothing, and neither does an old save. */
function begin(sim: Sim) {
  const s = sim.state, t = tale(sim); if (t.begun) return; t.begun = true;
  if (s.day > 1 || (t.past === 'nobody' && t.city !== 'oldport' && t.city !== 'capital')) return;
  const home = lotPoint(sim.city.lots[sim.city.home], 0), rng = new Rng(s.seed ^ 0x51c3a97), gap = (lot: number) => { const p = lotPoint(sim.city.lots[lotOf(lot)], 0); return dist2(p.x, p.z, home.x, home.z); };
  const know = (p: Person, rel: number, text: string) => { p.met = true; p.rel += rel; p.memory.push({ day: 0, text, delta: rel }); };
  const friend = (text: string) => {
    const p = s.people.filter(q => q.job === 'street' && !q.crew && !q.met).sort((a, b) => gap(a.lot) - gap(b.lot))[rng.int(0, 3)];
    know(p, 20, text); p.crew = 'idle'; p.post = sim.city.home; startsOnDays(sim, p); return p;
  };
  // Somebody has to have taught it, and family did.
  const learn = (id: SkillId) => { s.x.missions.skills[id] = { day: 0, who: cousin(sim)?.id ?? 0 }; };
  const at = s.crates[0] ?? { x: home.x, y: 0.15, z: home.z }, crate = (c: { item: 'soil' | 'seeds' | 'water' | null; furn: FurnKind | null; n: number }, k: number) => s.crates.push({ id: s.nextId++, ...c, x: at.x, y: at.y + k * 0.6, z: at.z });
  if (t.city === 'oldport') { const p = friend('You came up together on the docks'); s.x.crew.members[p.id] = { ...memberOf(sim, p), skills: {}, deeds: {}, level: 4, points: 3 }; }
  if (t.city === 'capital') for (let g = 1; g < s.gangCash.length; g++) s.gangCash[g] += 1000;
  if (t.past === 'driver') { const c = sim.city.parked.filter(q => !q.kind).sort((a, b) => dist2(a.x, a.z, home.x, home.z) - dist2(b.x, b.z, home.x, home.z))[0]; if (c) s.x.needs.ride = { kind: 'hatch', color: rng.int(0, 99), damage: 0, x: c.x, z: c.z, yaw: c.yaw }; }
  if (t.past === 'boxer') s.weapons.bat = true;
  if (t.past === 'gardener') { learn('roots'); for (const item of ['soil', 'seeds', 'water'] as const) crate({ item, furn: null, n: 4 }, 1); crate({ item: null, furn: 'planter', n: 1 }, 2); }
  if (t.past === 'bartender') { s.dirty = 60; for (const b of s.biz.filter(q => (['bar', 'diner'] as BizKind[]).includes(sim.kind(q)) && q.faction === -1 && !s.people[q.owner].met).sort((a, b2) => gap(a.lot) - gap(b2.lot)).slice(0, 3)) know(s.people[b.owner], 10, 'You used to pour drinks for them'); }
  if (t.past === 'bookkeeper') { s.bank += 1000; learn('books'); }
  if (t.past === 'excon') friend('You shared a cell for two years');
  if (t.past === 'phreak') { s.drone = true; learn('solder'); }
}
/** Whoever runs the bar where the first deal goes. */
export const cousin = (sim: Sim) => sim.state.people.find(p => p.memory.some(m => m.day === 0 && m.delta === 20 && m.text.startsWith('Family')));

// ---------- goals ----------
export interface Legacy { id: string; text: string; hint: string; /** How far along it is, out of `want`. */ have: (s: Sim) => number; want: number; cash?: boolean; only?: Partial<Start>; /** Only counted on the day the paper looks back. */ last?: boolean }
const stat = (k: string) => (s: Sim) => s.state.stats[k] ?? 0, kindOf = (s: Sim, lot: number) => s.city.districts[s.district(lot)].kind;
/** Everything the player could sell up for: cash, savings, and the deeds. */
export const worth = (s: Sim) => Math.round(s.state.dirty + s.state.bank + s.state.biz.reduce((n, b) => n + (b.faction === 0 && b.status === 'owned' && b.lot !== s.city.home && !isRented(s, b.lot) ? (b.lot > 999 ? s.unitCost(b.lot) : s.buyValue(b)) : 0), 0));
/** Goods sold in earnest so far. */
const RANGE = 20, kinds = (s: Sim) => PRODUCTS.filter(k => stat(`sold:${k}`)(s) >= RANGE).length;
const crews = (s: Sim) => s.state.x.rivals.crews.filter(c => !c.hustle);
export const LEGACY: Legacy[] = [
  { id: 'rich', text: 'Be worth $150,000', hint: 'Cash, savings and everything you own.', have: worth, want: 150000, cash: true },
  { id: 'turf', text: 'Hold 20 corners', hint: 'Fronts, businesses and clubs all spread respect.', have: s => s.corners(0), want: 20 },
  { id: 'captains', text: 'Name 5 captains', hint: 'Crew can be made captains from level 6.', have: stat('captains'), want: 5 },
  { id: 'favors', text: 'Have 15 people owe you a favor at once', hint: 'Do right by people, and leave their favors uncalled.', have: s => s.state.people.filter(p => p.favors > 0 && p.job !== 'gone').length, want: 15 },
  { id: 'rail', text: 'Ship by train 10 times', hint: 'Get into business at the station.', have: stat('ships:rail'), want: 10 },
  { id: 'sea', text: 'Trade by boat 10 times', hint: 'Get into business at the docks.', have: stat('ships:sea'), want: 10 },
  { id: 'mayor', text: 'Put your own mayor in office', hint: 'Win wards, then use your influence at City Hall.', have: s => (s.state.x.laws.passed.mayor ? 1 : 0), want: 1 },
  { id: 'works', text: 'Run 12 machines at once', hint: 'Every machine you own counts while it is working.', have: s => s.state.furn.filter(f => f.left > 0 || FURN[f.kind].runs).length, want: 12 },
  { id: 'range', text: `Sell ${RANGE} each of 10 kinds of goods`, hint: 'Anything you make, move or bring in counts.', have: kinds, want: 10 },
  { id: 'hotels', text: 'Fill 8 hotel orders', hint: 'Big hotels buy in bulk every three days.', have: stat('hotels'), want: 8 },
  { id: 'hall', text: "Sell to the longshoremen's hall on your own turf", hint: 'Get introduced, hold the corner it is on, and bring a barrel.', have: stat('hallHeld'), want: 1 },
  { id: 'tied', text: 'Be the only supplier of a hotel', hint: 'Fill two orders, earn their trust, and ask for an exclusive deal.', have: stat('tiedHotel'), want: 1 },
  { id: 'gangs', text: 'Bring down 2 gangs', hint: 'A gang is finished when it has nobody left.', have: stat('gangs'), want: 2 },
  { id: 'crews', text: 'Clear out half the corner crews', hint: 'Beat them, or make them leave.', have: s => crews(s).filter(c => c.state !== 'here').length / Math.max(1, Math.ceil(crews(s).length / 2)), want: 1 },
  { id: 'peace', text: `Reach day ${VERDICT} without a gang war`, hint: 'Keep your word, and keep them calm.', have: s => (stat('wars')(s) ? 0 : Math.min(1, s.state.day / VERDICT)), want: 1, last: true },
  // What each type of city is known for.
  { id: 'metro', text: 'Spend 3 nights out with people who matter', hint: 'Get invited to parties, lunches and card games.', have: stat('parties'), want: 3, only: { city: 'metro' } },
  { id: 'border', text: 'Move 25 loads across the border', hint: 'By train or by boat.', have: s => stat('ships:rail')(s) + stat('ships:sea')(s), want: 25, only: { city: 'border' } },
  { id: 'resort', text: 'Win $20,000 at your tables', hint: 'What your gambling houses earn after costs.', have: stat('gambling'), want: 20000, cash: true, only: { city: 'resort' } },
  { id: 'mill', text: 'Sell 400 bottles from your stills', hint: 'Moonshine and fake top shelf.', have: s => ['hooch', 'topshelf', 'aged', 'rotgut'].reduce((n, k) => n + stat(`sold:${k}`)(s), 0), want: 400, only: { city: 'mill' } },
  { id: 'capital', text: 'Win 5 ward elections', hint: 'The wards vote every two weeks.', have: s => s.state.x.politics.wins, want: 5, only: { city: 'capital' } },
  { id: 'oldport', text: 'Rob the bank twice', hint: 'Case it, crack the vault and get away with it.', have: stat('heists'), want: 2, only: { city: 'oldport' } },
  // And what would make the old neighborhood proud.
  { id: 'downtown', text: 'Buy a penthouse', hint: 'At the top of the tallest buildings.', have: s => s.owned().filter(b => unitOf(s.city, b.lot)?.kind === 'penthouse' && !isRented(s, b.lot)).length, want: 1, only: { from: 'downtown' } },
  { id: 'oldtown', text: 'Be like family to 10 people in old town', hint: '30 trust each.', have: s => s.state.people.filter(p => p.job !== 'gone' && p.rel >= 30 && kindOf(s, p.lot) === 'oldtown').length, want: 10, only: { from: 'oldtown' } },
  { id: 'projects', text: 'Run a crew of 10', hint: 'Give people from the projects something to do.', have: s => s.crew().length, want: 10, only: { from: 'projects' } },
  { id: 'industrial', text: 'Own 5 businesses in industrial districts', hint: 'With the deed, not as a front.', have: s => s.owned().filter(b => b.status === 'owned' && b.lot < 1000 && b.lot !== s.city.home && kindOf(s, b.lot) === 'industrial').length, want: 5, only: { from: 'industrial' } },
  { id: 'rowhouse', text: 'Protect 12 shops at once', hint: 'Every shop that pays you counts.', have: s => s.state.biz.filter(b => b.protect).length, want: 12, only: { from: 'rowhouse' } },
  { id: 'suburb', text: 'Keep $25,000 in the bank', hint: 'What the neighbors back home would call doing well.', have: s => s.state.bank, want: 25000, cash: true, only: { from: 'suburb' } },
];
/** The goals of this game: the same fifteen for everybody, one for the city, and one for the old neighborhood. */
export const goalsOf = (sim: Sim) => { const t = tale(sim); return LEGACY.filter(g => (!g.only?.city || g.only.city === t.city) && (!g.only?.from || g.only.from === t.from)); };
export const RANKS = [{ at: 0, name: 'Small time' }, { at: 1, name: 'Getting noticed' }, { at: 3, name: 'Well known' }, { at: 6, name: 'Legend' }, { at: 10, name: 'Untouchable' }];
export const met = (sim: Sim) => goalsOf(sim).filter(g => tale(sim).done[g.id]).length;
export const fame = (n: number) => RANKS.reduce((a, r) => (n >= r.at ? r : a));
export const isMet = (sim: Sim, g: Legacy) => !!tale(sim).done[g.id];
/** How far along a goal is, in a few characters. */
export function progress(sim: Sim, g: Legacy) {
  if (isMet(sim, g)) return 'Done'; const n = g.have(sim); if (g.want === 1) return g.last && !n ? 'Missed' : `${Math.min(99, Math.floor(n * 100))}%`;
  return g.cash ? `${Math.max(0, Math.min(99, Math.floor((n / g.want) * 100)))}%` : `${Math.floor(n)}/${g.want}`;
}

// ---------- trophies ----------
/** What each one is for. They are furniture with no use at all, to put wherever people will see them. */
export const TROPHIES: Record<TrophyKind, { why: string; won: (s: Sim) => boolean }> = {
  armchair: { why: 'Earn $10,000', won: s => stat('earned')(s) >= 10000 },
  hatstand: { why: 'Have 3 people on your crew', won: s => s.crew().length >= 3 },
  chess: { why: 'Hold 10 places at once', won: s => s.owned().length >= 10 },
  goldphone: { why: 'Make 100 sales', won: s => stat('sales')(s) >= 100 },
  photos: { why: 'Get to know 40 people', won: s => s.state.people.filter(p => p.met).length >= 40 },
  framedbat: { why: 'Take a front from a gang', won: s => stat('takeovers')(s) >= 1 },
  guncase: { why: "Raid a gang's safehouse", won: s => stat('lairs')(s) >= 1 },
  rug: { why: 'Get into business at the station', won: s => s.state.x.smuggling.open.rail },
  modelship: { why: 'Get into business at the docks', won: s => s.state.x.smuggling.open.sea },
  engine: { why: 'Strip 20 cars', won: s => stat('cars')(s) >= 20 },
  strongdoor: { why: 'Rob the bank', won: s => stat('heists')(s) >= 1 },
  neonsign: { why: 'Run a club for 10 nights', won: s => stat('clubNights')(s) >= 10 },
  bigwheel: { why: 'Win $10,000 at your tables', won: s => stat('gambling')(s) >= 10000 },
  beertap: { why: 'Have 9 shops buy only from you at once', won: s => stat('tiedMost')(s) >= 9 },
  citykey: { why: 'Win a ward election', won: s => s.state.x.politics.wins >= 1 },
  bust: { why: 'Name 3 captains', won: s => stat('captains')(s) >= 3 },
  fishtank: { why: 'Be worth $50,000', won: s => worth(s) >= 50000 },
  grandclock: { why: 'Last 50 days', won: s => s.state.day >= 50 },
  statue: { why: 'Become a legend, with 6 goals met', won: s => met(s) >= 6 },
};
export const TROPHY_KEYS = Object.keys(TROPHIES) as TrophyKind[];
/** Whether one is out there somewhere: placed, boxed, in hand or in the trunk. */
export function around(sim: Sim, k: TrophyKind) { const s = sim.state; return s.furn.some(f => f.kind === k) || s.crates.some(c => c.furn === k) || s.hand?.furn === k || s.trunk.some(c => c.furn === k) || tale(sim).due.includes(k); }
/** Sends for a copy of one that got lost. */
export function sendAgain(sim: Sim, k: TrophyKind) { const t = tale(sim); if (!t.trophies[k] || around(sim, k)) return { ok: false, text: 'You still have it.' }; t.due.push(k); return { ok: true, text: `${FURN[k].name} is on its way to your place.` }; }

function hourly(sim: Sim) {
  const s = sim.state, t = tale(sim), was = fame(met(sim));
  for (const g of goalsOf(sim)) if (!t.done[g.id] && g.have(sim) >= g.want && !(g.last && t.judged)) { t.done[g.id] = s.day; sim.bump('legacy'); sim.say(`Legacy goal met: ${g.text}`, 'good'); }
  const now = fame(met(sim)); if (now !== was) { sim.say(`You are ${now.at >= 6 ? 'a name for the history books' : 'making a name for yourself'}: ${now.name.toLowerCase()}`, 'good'); if (now.at >= 3) sim.report(now.at >= 6 ? 'People tell stories about one name in this city' : 'One name keeps coming up in this city'); }
  for (const k of TROPHY_KEYS) if (!t.trophies[k] && TROPHIES[k].won(sim)) { t.trophies[k] = s.day; t.due.push(k); sim.say(`New trophy: ${FURN[k].name.toLowerCase()}. It will be waiting at your place`, 'good'); }
  if (!t.judged && s.day >= VERDICT) { t.judged = true; sim.report(lookBack(sim)); sim.say(`${lookBack(sim)}. The city goes on, and so do you`, 'good'); }
}
/** What the paper makes of the first hundred days. */
export function lookBack(sim: Sim) {
  const n = met(sim), all = goalsOf(sim).length;
  return n >= 6 ? `${VERDICT} days that made a legend: ${n} of ${all} great feats, and a fortune put at ${money(worth(sim))}` : n >= 3 ? `${VERDICT} days of a name everybody knows: ${n} of ${all} great feats, and a fortune put at ${money(worth(sim))}` : `${VERDICT} days on, police still wonder who runs these streets`;
}

export const story = {
  fresh: (): Story => ({ ...PLAIN, begun: false, done: {}, trophies: {}, due: [], judged: false }),
  ready: begin, hour: hourly,
  bend(sim, what, p) {
    const t = tale(sim), n = (CITIES[t.city].bend?.[what] ?? 1) * (PASTS[t.past].bend?.[what] ?? 1) * (t.from ? HOMES[t.from].bend?.[what] ?? 1 : 1);
    // People from the same sort of streets come round sooner.
    return what === 'gain' && p && t.from && kindOf(sim, p.lot) === t.from ? n * KIN : n;
  },
  wants: (sim, ask) => PASTS[tale(sim).past].wants?.[ask] ?? 0,
  crewRoom: sim => { const t = tale(sim); return (t.city === 'oldport' ? 1 : 0) + (t.from === 'projects' ? 1 : 0) + (t.past === 'excon' ? 2 : 0); },
} satisfies Feature<Story>;
