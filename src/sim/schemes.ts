import { tenantOf } from '../world/tenants';
import { money } from '../core/money';
import { Rng, clamp, dist2 } from '../core/rng';
import { lotFrame, lotOf, lotPoint } from '../world/city';
import { planOf } from '../world/interior';
import { CREW, POSTS, arrest, captainFor, laidUp, learn, memberOf, plight, wound, type Post, type Skill } from './crew';
import { specOf, FURN, GANGS, HEIST, ITEMS, PRODUCTS, type Gang, type Item } from './data';
import type { Feature } from './features';
import { dealt, evidence, fieldOffice } from './feds';
import { theBank } from './heist';
import { quirksOf, type Quirk } from './persona';
import { ELECTION, nameOf, phase, standOf, until, wardOf, wards, worth } from './politics';
import { officerOf, officers, rankName, streetPosts } from './precinct';
import { remember } from './bosses';
import { WAYS, addCase } from './ways';
import { breakDeals, crewAt, isHideout, low, outfitOf, pinch, shopsOf, wouldBreak } from './rivals';
import { onRoad } from './routes';
import type { Biz, Result, Sim } from './sim';

/**
 * Schemes, after City of Gangsters: long jobs that captains run by themselves, one at a time across the outfit. A scheme is a
 * few steps. At each one the captain stops and asks how to go on, and every answer has a price, a time and odds. Until it is
 * over they do nothing else, and what their post does for everybody stops too.
 */
export type SchemeId = 'deeds' | 'suburbs' | 'payroll' | 'outpost' | 'dirt' | 'seat' | 'inside' | 'tip';
/** What can happen when a step goes wrong. After a `slip` they can try again. Everything else ends the scheme. */
export type Fate = 'slip' | 'lost' | 'hurt' | 'caught' | 'known' | 'scandal';
export const FATES: Record<Fate, string> = { slip: 'they have to try again', lost: 'it falls through', hurt: 'they get hurt', caught: 'they are arrested', known: 'the gang finds out who talked', scandal: 'it lands on your desk' };
export interface Choice {
  label: string; note: string; /** Cash up front. */ cost?: number; /** Worth of contraband from your racks. */ goods?: number; hours: number;
  /** Chance that it works, before the captain comes into it. Without it nothing can go wrong. */ odds?: number; /** Added to the odds of everything after. */ edge?: number;
  /** A skill and traits that help. The opposite traits get in the way. */ skill?: Skill; suits?: Quirk[]; bad?: Fate[]; heat?: number;
  /** Multiplies what comes out in the end. */ size?: number; /** How it is paid out, for the last step. */ pay?: 'cash' | 'goods' | 'keep'; /** What the captain says when it worked. */ then: string;
}
export interface Step { ask: string; choices: Choice[] }
export interface Scheme { name: string; post: Post; note: string; /** What it takes to begin, and the days before it can be done again. */ start: number; rest: number; target: string; steps: Step[] }
export interface Target { id: number; label: string; note: string }

export const SCHEMES_AT = {
  /** Points for each level above the first captain's, each step of a fitting skill, a fitting trait, and talking it through face to face. */ level: 3, skill: 5, trait: 8, face: 10,
  /** Nothing is ever certain, or hopeless. */ odds: [0.05, 0.97] as const,
  /** Share of the starting money back when it is called off, and days until they come up with it again. */ back: 0.5, off: 3, /** Hours between reminders. */ nag: 24,
  learn: 90, step: 15, /** Health lost when it goes badly. */ hurt: [40, 105] as const,
  suburbs: 1.9, commission: 1100, payroll: [32, 42] as const, papers: 1500, seat: 3, deal: 18, inside: 1500, tip: 1600, tipGoods: 2300, tipShut: 72, tipCash: 0.4, crates: 6,
};
const A = SCHEMES_AT;
export const SCHEMES: Record<SchemeId, Scheme> = {
  deeds: {
    name: 'A name on a deed', post: 'books', start: 400, rest: 20, target: 'Which place?', note: 'Get somebody else’s property signed over to you for a fraction of what it costs',
    steps: [
      { ask: 'Every building has a weak spot. How do we find this one’s?', choices: [
        { label: 'Read everything the city has on it', note: 'Slow, but you know what you are buying', hours: 14, odds: 0.88, edge: 0.08, skill: 'careful', suits: ['grafter', 'calm'], bad: ['slip'], then: 'Three years of unpaid taxes. They would rather nobody noticed.' },
        { label: 'Take the owner out to dinner', note: 'People talk after the second bottle', cost: 200, hours: 5, odds: 0.8, skill: 'talker', suits: ['generous', 'discreet'], bad: ['slip'], then: 'The owner is behind on the loan and tired of the place.' }] },
      { ask: 'Now they have to want to sell.', choices: [
        { label: 'Make a low offer in cash', note: 'Today only', cost: 700, hours: 6, odds: 0.92, skill: 'talker', suits: ['calm', 'generous'], bad: ['slip'], then: 'They counted it twice and shook my hand.' },
        { label: 'Lose their permits', note: 'A clerk at City Hall does the losing', cost: 150, hours: 12, odds: 0.68, skill: 'careful', suits: ['crooked', 'discreet'], bad: ['caught', 'lost'], then: 'As far as the city knows, that building was never allowed to stand there.' },
        { label: 'Break something expensive', note: 'Boilers are expensive', hours: 5, odds: 0.62, skill: 'tough', suits: ['brave', 'hothead'], bad: ['hurt', 'caught'], heat: 8, then: 'No heat, no water, no tenants. They asked me if I knew a buyer.' }] },
      { ask: 'They will sign. Whose name goes on it?', choices: [
        { label: 'A company that doesn’t exist', note: 'It has a very nice letterhead', hours: 8, odds: 0.85, skill: 'careful', suits: ['crooked', 'discreet'], bad: ['slip', 'lost'], then: 'Signed.' },
        { label: 'Pay a notary not to ask', note: 'Expensive ink', cost: 300, hours: 4, odds: 0.96, suits: ['generous'], bad: ['slip'], then: 'Signed.' }] }],
  },
  suburbs: {
    name: 'Friends in the suburbs', post: 'closer', start: 350, rest: 12, target: 'Where to?', note: 'Out past the last bus stop, people pay about twice what your streets do',
    steps: [
      { ask: 'I need somebody out there who vouches for us.', choices: [
        { label: 'Join a country club', note: 'Bring your own shoes', cost: 300, hours: 8, odds: 0.88, edge: 0.05, skill: 'talker', suits: ['calm', 'generous'], bad: ['slip'], then: 'I golfed. I was terrible. They love me.' },
        { label: 'Drink in the commuter bars', note: 'Cheap and slow', hours: 16, odds: 0.76, skill: 'talker', suits: ['loudmouth', 'calm'], bad: ['slip'], then: 'Met a man who runs the parents’ association. He wants to buy in bulk.' }] },
      { ask: 'They are ready to buy. How much do I take along?', choices: [
        { label: 'A few samples', note: 'From your racks', goods: 500, hours: 3, then: 'The trunk is packed.' },
        { label: 'A full trunk', note: 'From your racks', goods: 1200, hours: 4, then: 'The trunk barely closes.' },
        { label: 'A whole truckload', note: 'From your racks', goods: 2500, hours: 6, then: 'It took two trips up the ramp, but it’s in.' },
        { label: 'Nothing. Sell them the introduction', note: 'Another supplier pays us to step aside', hours: 6, pay: 'cash', then: 'They will deal with somebody else, and we get a thank-you.' }] },
      { ask: 'Which way do I go?', choices: [
        { label: 'Back roads, at night', note: 'Every one of them unlit', hours: 10, odds: 0.92, skill: 'careful', suits: ['calm', 'discreet'], bad: ['lost'], then: 'Everybody paid.' },
        { label: 'Straight down the highway', note: 'Four hours there and back', hours: 4, odds: 0.77, skill: 'quick', suits: ['brave'], bad: ['caught', 'lost'], then: 'Everybody paid.' }] }],
  },
  payroll: {
    name: 'The payroll truck', post: 'enforcer', start: 600, rest: 14, target: 'Which run?', note: 'City Savings moves cash every other week. Your captain wants to be there when it does',
    steps: [
      { ask: 'Two guards, one truck. What do we need to know?', choices: [
        { label: 'Buy one of the guards', note: 'He has a boat he can’t pay for', cost: 500, hours: 8, odds: 0.86, edge: 0.15, skill: 'talker', suits: ['discreet', 'crooked'], bad: ['slip'], then: 'He gave me the route, the time and his partner’s bad knee.' },
        { label: 'Follow the truck for two days', note: 'Bring a book', hours: 30, odds: 0.93, edge: 0.1, skill: 'careful', suits: ['calm', 'grafter'], bad: ['slip'], then: 'Same corner, same doughnuts, twice in a row.' },
        { label: 'Nothing. We go tomorrow', note: 'Nobody expects it, us included', hours: 6, then: 'Tomorrow it is.' }] },
      { ask: 'How do we stop it?', choices: [
        { label: 'A broken-down van across the road', note: 'And everybody very polite', cost: 350, hours: 8, odds: 0.66, skill: 'careful', suits: ['calm', 'discreet'], bad: ['lost', 'caught'], heat: 20, then: 'They got out to help us push.' },
        { label: 'Guns out, doors open', note: 'Loud, fast, and there is more in the back', hours: 4, odds: 0.54, size: 1.3, skill: 'tough', suits: ['brave', 'hothead'], bad: ['hurt', 'caught'], heat: 45, then: 'Ninety seconds. Nobody was a hero.' }] },
      { ask: 'We have it. Every patrol car in the city is awake. Where do I go?', choices: [
        { label: 'Change cars twice', note: 'Three drivers who don’t know each other', cost: 250, hours: 8, odds: 0.93, skill: 'careful', suits: ['discreet', 'calm'], bad: ['lost', 'caught'], then: 'Nobody followed the third car.' },
        { label: 'Straight home', note: 'It’s eleven minutes', hours: 2, odds: 0.74, skill: 'quick', suits: ['brave'], bad: ['caught', 'lost'], then: 'Nine minutes, actually.' }] }],
  },
  outpost: {
    name: 'A foot in the door', post: 'eyes', start: 200, rest: 12, target: 'Which shop?', note: 'Open a front far from your own streets, with an owner you have never met',
    steps: [
      { ask: 'Nobody knows us there. How do I get to know them?', choices: [
        { label: 'Sit in a window for a day', note: 'See who comes, who pays and who is afraid', hours: 16, odds: 0.94, edge: 0.12, skill: 'careful', suits: ['calm', 'grafter'], bad: ['slip'], then: 'I know when they open, when they close and what they owe.' },
        { label: 'Ask around', note: 'Buy a coffee, ask a question', hours: 5, odds: 0.8, skill: 'talker', suits: ['loudmouth', 'generous'], bad: ['slip'], then: 'Everybody has an opinion about that shop.' }] },
      { ask: 'The street should like us before the owner has to.', choices: [
        { label: 'Throw a block party', note: 'Ribs, a band and a bouncy castle', cost: 300, hours: 10, odds: 0.9, edge: 0.08, skill: 'talker', suits: ['generous', 'loudmouth'], bad: ['slip'], then: 'They asked when the next one is.' },
        { label: 'Get rid of whoever bothers them', note: 'Somebody always does', hours: 6, odds: 0.7, edge: 0.15, skill: 'tough', suits: ['brave', 'hothead'], bad: ['hurt', 'caught'], heat: 6, then: 'Two boys with a crowbar. They have moved away.' }] },
      { ask: 'Time to talk business with the owner.', choices: [
        { label: 'Put cash on the counter', note: 'It speaks for itself', cost: 400, hours: 4, odds: 0.94, skill: 'talker', suits: ['generous'], bad: ['slip'], then: 'We have a deal.' },
        { label: 'Offer a favor, some day', note: 'Everybody needs one', hours: 6, odds: 0.72, skill: 'talker', suits: ['loyal', 'calm'], bad: ['slip', 'lost'], then: 'We have a deal.' }] }],
  },
  dirt: {
    name: 'Something on the detective', post: 'mouthpiece', start: 150, rest: 14, target: 'Which precinct?', note: 'Find out what a detective is hiding, and never pay that precinct for a while',
    steps: [
      { ask: 'Everybody in uniform has a secret. How do we find this one?', choices: [
        { label: 'Follow them home', note: 'And everywhere they go instead of home', hours: 18, odds: 0.84, edge: 0.1, skill: 'careful', suits: ['discreet', 'calm'], bad: ['slip', 'caught'], then: 'Tuesday nights are not choir practice.' },
        { label: 'Pay a clerk in records', note: 'Copies are extra', cost: 300, hours: 6, odds: 0.9, skill: 'talker', suits: ['crooked', 'generous'], bad: ['slip'], then: 'Overtime for forty days in one month. Quite a month.' }] },
      { ask: 'It is good, but is it enough?', choices: [
        { label: 'Leave something in their locker', note: 'So there is more to find', cost: 200, hours: 8, odds: 0.78, edge: 0.18, skill: 'quick', suits: ['crooked', 'brave'], bad: ['caught', 'slip'], heat: 5, then: 'In and out in one shift change.' },
        { label: 'Work with what we have', note: 'The truth is cheap', hours: 2, then: 'I had it framed.' }] },
      { ask: 'The detective is waiting. What do I say?', choices: [
        { label: '"This never has to come out"', note: 'Calm voice, closed envelope', hours: 3, odds: 0.7, skill: 'talker', suits: ['calm', 'discreet'], bad: ['caught', 'lost'], pay: 'keep', then: 'We understand each other.' },
        { label: 'Sell it to a colleague who wants the job', note: 'Safe, and only money', hours: 4, odds: 0.93, skill: 'talker', suits: ['crooked', 'greedy'], bad: ['slip'], pay: 'cash', then: 'Ambition is a beautiful thing.' }] }],
  },
  seat: {
    name: 'The councillor’s secret', post: 'mouthpiece', start: 200, rest: 20, target: 'Whose secret?', note: 'A councillor who can’t say no is worth as much influence as an election. Only between elections',
    steps: [
      { ask: 'Who do we ask about the councillor?', choices: [
        { label: 'A private detective', note: 'By the hour, in cash', cost: 450, hours: 10, odds: 0.9, edge: 0.05, skill: 'careful', suits: ['discreet'], bad: ['slip'], then: 'Forty pages, with photographs.' },
        { label: 'The driver', note: 'Drivers hear everything', hours: 14, odds: 0.76, skill: 'talker', suits: ['generous', 'loyal'], bad: ['slip'], then: 'He hasn’t had a raise in nine years.' }] },
      { ask: 'There are two stories here. Which one do we dig into?', choices: [
        { label: 'The money', note: 'Dull, and solid', hours: 10, odds: 0.86, skill: 'careful', suits: ['grafter', 'calm'], bad: ['slip', 'lost'], then: 'A bridge that was paid for twice.' },
        { label: 'The love letters', note: 'Shaky, and priceless', hours: 8, odds: 0.62, size: 1.5, skill: 'quick', suits: ['brave', 'crooked'], bad: ['caught', 'lost'], then: 'They rhyme. It’s worse than you think.' }] },
      { ask: 'We have it. What is it worth to us?', choices: [
        { label: 'A quiet word with the councillor', note: 'Influence at City Hall, and a seat that owes you', hours: 4, odds: 0.78, skill: 'talker', suits: ['calm', 'discreet'], bad: ['scandal', 'lost'], pay: 'keep', then: 'They will take our calls from now on.' },
        { label: 'Sell it to the papers', note: 'Money, once', hours: 4, odds: 0.94, skill: 'talker', suits: ['loudmouth', 'greedy'], bad: ['slip'], pay: 'cash', then: 'Front page, above the fold.' }] }],
  },
  inside: {
    name: 'Somebody inside the warehouse', post: 'foreman', start: 300, rest: 8, target: 'What do we take?', note: 'Goods or supplies out of a distributor’s warehouse, a truckload at a time',
    steps: [
      { ask: 'We need somebody on the inside.', choices: [
        { label: 'Get one of ours hired', note: 'With references', hours: 16, odds: 0.86, edge: 0.1, skill: 'careful', suits: ['grafter', 'discreet'], bad: ['slip'], then: 'Employee of the week already.' },
        { label: 'Buy the night watchman', note: 'He watches the other way', cost: 350, hours: 5, odds: 0.9, skill: 'talker', suits: ['generous', 'crooked'], bad: ['slip'], then: 'He takes his break at two, and it’s a long one.' }] },
      { ask: 'How much do we take?', choices: [
        { label: 'A few boxes every night', note: 'Nobody counts a few boxes', hours: 18, odds: 0.92, skill: 'careful', suits: ['calm', 'grafter'], bad: ['slip', 'lost'], then: 'The books say it was mice.' },
        { label: 'Everything, in one night', note: 'Almost twice as much, and they will notice', hours: 6, odds: 0.64, size: 1.8, skill: 'quick', suits: ['brave', 'hothead'], bad: ['caught', 'hurt'], heat: 14, then: 'We left them the forklift.' }] },
      { ask: 'It’s loaded. How does it get to us?', choices: [
        { label: 'A truck with real papers', note: 'Real enough', cost: 150, hours: 4, odds: 0.96, skill: 'careful', suits: ['discreet'], bad: ['lost'], then: 'Delivered, with a receipt.' },
        { label: 'Our own cars, a bit at a time', note: 'Free, and slightly illegal parking', hours: 10, odds: 0.82, skill: 'quick', suits: ['grafter'], bad: ['caught', 'lost'], then: 'That was the last of it.' }] }],
  },
  tip: {
    name: 'A friend from inside', post: 'veteran', start: 250, rest: 16, target: 'Who do they go after?', note: 'Old cellmates know which detective hates which gang. Have the police do your fighting',
    steps: [
      { ask: 'I know people who know people. Who do I start with?', choices: [
        { label: 'Visit an old cellmate', note: 'Put something on his account first', cost: 200, hours: 6, odds: 0.88, edge: 0.05, skill: 'solid', suits: ['loyal', 'generous'], bad: ['slip'], then: 'He gave me a name, and a detective who has been waiting for it.' },
        { label: 'Ask in the bars by the courthouse', note: 'Everybody there is waiting for somebody', hours: 12, odds: 0.72, skill: 'talker', suits: ['loudmouth', 'brave'], bad: ['slip', 'known'], then: 'Found a detective who drinks alone and talks a lot.' }] },
      { ask: 'The detective wants something to work with.', choices: [
        { label: 'Give addresses', note: 'And opening hours', hours: 6, odds: 0.78, skill: 'careful', suits: ['discreet', 'grudge'], bad: ['known', 'lost'], then: 'Wrote it all down, twice.' },
        { label: 'Leave goods where they will be found', note: 'From your racks to theirs', goods: 350, hours: 10, odds: 0.9, size: 1.25, skill: 'quick', suits: ['crooked', 'calm'], bad: ['caught', 'known'], then: 'They have no idea what is in their back room.' }] },
      { ask: 'They go in tonight, and not everything will make it into evidence. What do we want?', choices: [
        { label: 'Our share in cash', note: 'Folded, no receipt', hours: 5, pay: 'cash', then: 'Six doors, all at once. You should have heard it.' },
        { label: 'A few crates of what they find', note: 'Imported whisky, worth more than the cash', hours: 5, pay: 'goods', then: 'Six doors, all at once. You should have heard it.' }] }],
  },
};
export const SCHEME_KEYS = Object.keys(SCHEMES) as SchemeId[];

export interface Run {
  id: SchemeId; who: number; target: number; step: number; /** Waiting for the player, or getting on with it until an hour. */ asks: boolean; until: number; choice: number; face: boolean;
  /** Won so far by good preparation, what comes out in the end as a multiple, goods handed over, and all the money that went in. */ edge: number; size: number; goods: number; spent: number;
  /** What the captain said last. */ says: string; nag: number;
}
export interface Past { id: SchemeId; who: number; day: number; won: boolean; text: string }
export interface Schemes { run: Run | null; /** The day each can be done again. */ rest: Partial<Record<SchemeId, number>>; /** Ideas the player has been told about. */ told: SchemeId[]; past: Past[] }
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Schemes => sim.state.x.schemes;
export const runOf = (sim: Sim) => of(sim).run;
export const captainOf = (sim: Sim, r: Run) => sim.state.people[r.who];
export const stepOf = (r: Run) => SCHEMES[r.id].steps[r.step];
const lower = (k: Item) => ITEMS[k].name.toLowerCase();

// ---------- what they could go after ----------
const far = (sim: Sim, a: number, b: number) => { const p = lotPoint(sim.city.lots[lotOf(a)], 0), q = lotPoint(sim.city.lots[lotOf(b)], 0); return Math.sqrt(dist2(p.x, p.z, q.x, q.z)); };
const freeUnit = (sim: Sim, place: number) => !sim.bizAt(place) && place !== fieldOffice(sim) && !isHideout(sim, place) && !tenantOf(sim.city, place);
const freeShop = (sim: Sim, b: Biz | undefined) => !!b && b.lot < 1000 && b.faction === -1 && b.status === 'free' && b.owner >= 0 && sim.kind(b) !== 'bank' && !crewAt(sim, sim.lot(b).corner) && !wouldBreak(sim, b).length;
/** Goods worth taking from a warehouse, and what a truckload comes to. */
const LOADS: Item[] = ['whisky', 'cigars', 'watches', 'hot', 'burners', 'gold', 'carparts', 'topshelf'];
const loadOf = (k: Item, size = 1) => Math.max(1, Math.round((A.inside * size) / ITEMS[k].price));
/** What the player's machines use most of, as money. */
function wanted(sim: Sim): Item | undefined {
  const use: Partial<Record<Item, number>> = {}; for (const f of sim.state.furn) { const n = FURN[f.kind].recipe?.needs ?? {}; for (const k in n) if (!ITEMS[k as Item].illegal && ITEMS[k as Item].price >= 5) use[k as Item] = (use[k as Item] ?? 0) + n[k as Item]! * ITEMS[k as Item].price; }
  return (Object.keys(use) as Item[]).sort((a, b) => use[b]! - use[a]!)[0];
}
/** Up to three things this scheme could be about. They change every few days, not every time somebody looks. */
export function targets(sim: Sim, id: SchemeId): Target[] {
  const s = sim.state, rng = new Rng((s.seed ^ Math.imul(Math.floor(s.day / 3) + 11, 0x2c1b3c6d) ^ (SCHEME_KEYS.indexOf(id) * 7919)) >>> 0), dist = (lot: number) => sim.city.districts[sim.district(lot)].name;
  switch (id) {
    case 'deeds': {
      const out: Target[] = s.biz.filter(b => b.status === 'shut' && b.faction < 0 && b.lot < 1000).slice(0, 1).map(b => ({ id: b.lot, label: sim.lotName(b.lot), note: `Shut down, in ${dist(b.lot)}. Worth ${money(sim.buyValue(b))}` })), kinds = new Set<string>();
      for (const l of rng.shuffle([...sim.city.lots])) {
        if (out.length >= 3) break; if (l.mark || l.id === sim.city.home) continue;
        for (const u of planOf(sim.city, l.id).units.values()) if (['warehouse', 'loft', 'club', 'office'].includes(u.kind) && !kinds.has(u.kind) && freeUnit(sim, u.place)) { kinds.add(u.kind); out.push({ id: u.place, label: sim.lotName(u.place), note: `${specOf(u).label} in ${dist(u.place)}. Worth ${money(sim.unitCost(u.place))}` }); break; }
      }
      return out;
    }
    case 'suburbs': return [{ id: 0, label: 'The suburbs', note: `They pay about ${A.suburbs} times the usual price` }];
    case 'payroll': { const l = theBank(sim.city); return l ? [{ id: l.id, label: 'The City Savings truck', note: `About ${money(A.payroll[0] * 100)} to ${money(A.payroll[1] * 100)}, in marked bundles` }] : []; }
    case 'outpost': {
      const mine = sim.owned().filter(b => b.lot < 1000), open = s.biz.filter(b => freeShop(sim, b)).map(b => ({ b, d: Math.min(...mine.map(m => far(sim, m.lot, b.lot))) })).filter(q => q.d > 90), out: Target[] = [], seen = new Set<number>();
      for (const { b, d } of rng.shuffle(open)) { const c = sim.lot(b).corner; if (seen.has(sim.district(b.lot)) && open.length > 6) continue; seen.add(sim.district(b.lot)); out.push({ id: b.lot, label: sim.lotName(b.lot), note: `${dist(b.lot)}, ${Math.round(d)} m from your nearest place${sim.control(c) > 0 ? `, on ${low(sim, sim.control(c) as Gang)}’s turf` : ''}` }); if (out.length >= 3) break; }
      return out;
    }
    case 'dirt': return officers(sim).map((o, d) => ({ o, d, n: sim.owned().filter(b => sim.district(b.lot) === d).length })).filter(q => q.o.until - sim.now() < 72).sort((a, b) => b.n - a.n).slice(0, 3).map(({ o, d, n }) => ({ id: d, label: rankName(o), note: `${sim.city.districts[d].name}, where you have ${n} ${n === 1 ? 'place' : 'places'}` }));
    case 'seat': return wards(sim).map((w, d) => ({ w, d })).filter(q => !q.w.loyal).sort((a, b) => worth(sim, b.d, b.w.seat) - worth(sim, a.d, a.w.seat)).slice(0, 3).map(({ w, d }) => ({ id: d, label: nameOf(w.seat), note: `Holds the seat for ${sim.city.districts[d].name}. Worth about ${worth(sim, d, w.seat) + A.seat} influence` }));
    case 'inside': { const need = wanted(sim), all = rng.shuffle([...LOADS]).slice(0, 2); if (need) all.unshift(need); return all.map(k => ({ id: WARES.includes(k) ? WARES.indexOf(k) : -2 - NEEDS.indexOf(k), label: ITEMS[k].name, note: `About ${loadOf(k)}, worth ${money(loadOf(k) * ITEMS[k].price)}${k === need ? '. Your machines use it' : ''}` })); }
    case 'tip': return GANGS.filter(g => !outfitOf(sim, g).gone && shopsOf(sim, g).length).map(g => ({ id: g, label: `The ${sim.factionName(g)}`, note: `${shopsOf(sim, g).length} shops, ${outfitOf(sim, g).members.length} people${outfitOf(sim, g).treaties.some(t => t.until > sim.now()) ? '. You have a deal with them' : ''}` })).sort((a, b) => s.hostility[b.id] - s.hostility[a.id]);
  }
}
/** Plain supplies, in an order that never changes, because saves store places in it. */
const NEEDS: Item[] = ['soil', 'seeds', 'water', 'snacks', 'sugar', 'paper', 'ink', 'cards', 'shells', 'discs', 'tees', 'stones', 'sims', /* where ember clay was */ 'sims', 'inhaler'];
/** Goods for sale in the same places. Brick stands in for raw slabs, which are gone. */
const WARES = PRODUCTS.flatMap<Item>(k => (k === 'brick' ? [k, k] : [k]));
const goodsOf = (n: number): Item => (n >= 0 ? WARES[n] : NEEDS[-2 - n]);
/** What a scheme that is under way is about, in a few words. */
export function aim(sim: Sim, r: Run): string {
  switch (r.id) {
    case 'deeds': case 'outpost': return sim.lotName(r.target); case 'suburbs': return 'The suburbs'; case 'payroll': return 'The City Savings truck';
    case 'dirt': return rankName(officerOf(sim, r.target)); case 'seat': return nameOf(wardOf(sim, r.target).seat); case 'inside': return ITEMS[goodsOf(r.target)].name; case 'tip': return `The ${sim.factionName(r.target as Gang)}`;
  }
}
/** Whether it can still be done. Somebody else may have got there first. */
function possible(sim: Sim, r: Run): boolean {
  switch (r.id) {
    case 'deeds': { const b = sim.bizAt(r.target); return b ? b.status === 'shut' && b.faction < 0 : freeUnit(sim, r.target); }
    case 'outpost': return freeShop(sim, sim.bizAt(r.target));
    case 'seat': return !wardOf(sim, r.target).loyal && ['council', 'quiet'].includes(phase(sim));
    case 'tip': return !outfitOf(sim, r.target as Gang).gone && shopsOf(sim, r.target as Gang).length > 0;
    default: return true;
  }
}
/** The shop or building outside which the captain waits for an answer. */
export function waitsAt(sim: Sim, r: Run): number {
  const { city } = sim, d = sim.district(city.home);
  switch (r.id) {
    case 'deeds': case 'outpost': case 'payroll': return lotOf(r.target);
    case 'dirt': return streetPosts(sim, r.target)[1 % streetPosts(sim, r.target).length].id; case 'seat': return standOf(sim, r.target, 1).id;
    case 'tip': return streetPosts(sim, (d + r.target) % city.districts.length)[3 % streetPosts(sim, (d + r.target) % city.districts.length).length].id;
    default: { const p = streetPosts(sim, d); return p[(r.id === 'inside' ? 2 : 3) % p.length].id; }
  }
}

// ---------- ideas ----------
/** Why a scheme can't start now, or null. */
export function blocked(sim: Sim, id: SchemeId): string | null {
  const S = SCHEMES[id], x = of(sim), p = captainFor(sim, S.post), any = sim.crew().find(q => memberOf(sim, q).captain === S.post);
  if (!any) return `Needs a ${POSTS[S.post].label.toLowerCase()}`; if (x.run) return 'One scheme at a time'; if (!p) return `${any.first} is ${plight(sim, any)}`;
  if (onRoad(sim, p)) return `${p.first} is out driving. Stop the round first`;
  const wait = (x.rest[id] ?? 0) - sim.state.day; if (wait > 0) return `Not for another ${wait} ${wait === 1 ? 'day' : 'days'}`;
  if (id === 'seat' && !['council', 'quiet'].includes(phase(sim))) return 'Not while an election is on';
  if (id === 'seat' && until(sim, ELECTION.nominate) < 2) return 'Too close to the election';
  return targets(sim, id).length ? null : 'Nothing worth it right now';
}
/** Schemes that somebody on the payroll could think of. */
export const ideas = (sim: Sim) => { const posts = new Set(sim.crew().map(p => memberOf(sim, p).captain)); return SCHEME_KEYS.filter(id => posts.has(SCHEMES[id].post)); };
export function start(sim: Sim, id: SchemeId, target: number): Result {
  const why = blocked(sim, id), S = SCHEMES[id], s = sim.state; if (why) return no(`${why}.`); if (!targets(sim, id).some(t => t.id === target)) return no('That chance has passed.');
  if (s.dirty < S.start) return no(`It takes ${money(S.start)} to begin.`);
  const p = captainFor(sim, S.post)!, x = of(sim); s.dirty -= S.start; x.told = x.told.filter(q => q !== id);
  x.run = { id, who: p.id, target, step: 0, asks: true, until: 0, choice: -1, face: false, edge: 0, size: 1, goods: 0, spent: S.start, says: '', nag: sim.now() + A.nag }; sim.bump('schemed');
  return ok(`${p.first} is on it. Now they want to know how to begin.`);
}

// ---------- odds ----------
const OPPOSITE: Partial<Record<Quirk, Quirk>> = { greedy: 'generous', generous: 'greedy', brave: 'timid', timid: 'brave', hothead: 'calm', calm: 'hothead', crooked: 'upright', upright: 'crooked', discreet: 'loudmouth', loudmouth: 'discreet', loyal: 'grudge', grudge: 'loyal', grafter: 'idler', idler: 'grafter' };
/** The chance that it works out, with this captain and everything done so far. 1 when nothing can go wrong. */
export function oddsOf(sim: Sim, r: Run, c: Choice, face: boolean): number {
  if (c.odds === undefined) return 1; const p = captainOf(sim, r), m = memberOf(sim, p); let n = c.odds + r.edge + ((m.level - CREW.captain) * A.level + (c.skill ? (m.skills[c.skill] ?? 0) * A.skill : 0) + (face ? A.face : 0)) / 100;
  for (const q of quirksOf(p)) { if (c.suits?.includes(q)) n += A.trait / 100; else if (c.suits?.some(w => OPPOSITE[w] === q)) n -= A.trait / 100; }
  return clamp(n, ...A.odds);
}
interface Stack { b: Biz; item: Item; n: number }
const stacks = (sim: Sim): Stack[] => sim.owned().filter(b => b.status === 'owned').flatMap(b => PRODUCTS.filter(k => b.store[k] >= 1).map(item => ({ b, item, n: Math.floor(b.store[item]) }))).sort((p, q) => q.n * ITEMS[q.item].price - p.n * ITEMS[p.item].price);
/** What the contraband on all your racks is worth at ordinary prices. */
export const stockWorth = (sim: Sim) => stacks(sim).reduce((n, q) => n + q.n * ITEMS[q.item].price, 0);
/** Takes goods worth at least this much off the racks, from the biggest piles first. Returns what they were really worth. */
function takeStock(sim: Sim, least: number): number {
  let got = 0; for (const { b, item, n } of stacks(sim)) { if (got >= least) break; const a = Math.min(n, Math.ceil((least - got) / ITEMS[item].price)); b.store[item] -= a; got += a * ITEMS[item].price; dealt(sim, item, a); } return got;
}
/** Why an answer can't be given, or null. */
export function cant(sim: Sim, c: Choice): string | null { return c.cost && sim.state.dirty < c.cost ? `You need ${money(c.cost)}` : c.goods && stockWorth(sim) < c.goods ? `Your racks hold ${money(stockWorth(sim))} of the ${money(c.goods)} it takes` : null; }

// ---------- running one ----------
/** Answers the captain. `face` is true when the player came to talk it through. */
export function choose(sim: Sim, i: number, face = false): Result {
  const r = runOf(sim), c = r && stepOf(r).choices[i]; if (!r || !r.asks || !c) return no('They aren’t waiting for an answer.'); const why = cant(sim, c); if (why) return no(`${why}.`);
  if (!possible(sim, r)) { fold(sim, r, 'Somebody got there first', true); return no('Too late. Somebody got there first.'); }
  if (c.cost) { sim.state.dirty -= c.cost; r.spent += c.cost; } if (c.goods) r.goods += takeStock(sim, c.goods);
  r.asks = false; r.choice = i; r.face = face; r.until = sim.now() + c.hours; return ok(`"${face ? 'Good talk.' : 'All right.'}" You'll hear from ${captainOf(sim, r).first} in about ${c.hours} hours.`);
}
export const refund = (r: Run) => Math.round((SCHEMES[r.id].start * A.back) / 10) * 10;
/** The player thinks better of it. Only while the captain is asking. */
export function callOff(sim: Sim): Result {
  const r = runOf(sim); if (!r) return no('Nothing to call off.'); if (!r.asks) return no('It’s too late to stop them now.');
  const back = refund(r), p = captainOf(sim, r); sim.state.dirty += back; close(sim, r, false, 'Called off', A.off); return ok(`${p.first} is back at work, with ${money(back)} of what they were given.`);
}
function close(sim: Sim, r: Run, won: boolean, text: string, rest = SCHEMES[r.id].rest) {
  const x = of(sim); x.run = null; x.rest[r.id] = sim.state.day + rest; x.past.unshift({ id: r.id, who: r.who, day: sim.state.day, won, text }); x.past.length = Math.min(x.past.length, 6); if (won) sim.bump('schemes');
}
/** It fell apart through nobody's fault, or because the captain is gone. */
function fold(sim: Sim, r: Run, why: string, back = false) { if (back) sim.state.dirty += refund(r); close(sim, r, false, why, A.off); sim.say(`${SCHEMES[r.id].name}: ${why.toLowerCase()}${back ? `. You get ${money(refund(r))} back` : ''}`, 'bad'); }
const spot = (sim: Sim, r: Run) => (r.id === 'dirt' || r.id === 'seat' ? r.target : sim.district(waitsAt(sim, r)));

/** What was decided has been done. */
function resolve(sim: Sim, r: Run) {
  const S = SCHEMES[r.id], c = stepOf(r).choices[r.choice], p = captainOf(sim, r), sure = c.odds === undefined;
  if (!possible(sim, r)) return fold(sim, r, 'Somebody got there first', true);
  if (c.heat) sim.crime(spot(sim, r), c.heat, p);
  if (!sure && !sim.rng.chance(oddsOf(sim, r, c, r.face))) return fail(sim, r, sim.rng.pick(c.bad ?? ['slip']));
  r.edge += c.edge ?? 0; r.size *= c.size ?? 1; r.says = c.then; learn(sim, p, A.step);
  // Selling the introduction leaves nothing to drive out there.
  if (r.step < S.steps.length - 1 && !(r.id === 'suburbs' && c.pay)) { r.step++; ask(sim, r); return; }
  const got = payOut(sim, r, c); close(sim, r, true, got); learn(sim, p, A.learn); sim.feel(p, 4, 'You trusted them with something big', false); sim.say(`${p.first} pulled it off. ${got}`, 'good');
}
function ask(sim: Sim, r: Run) { r.asks = true; r.choice = -1; r.nag = sim.now() + A.nag; sim.say(`${captainOf(sim, r).first} calls: "${r.says} ${stepOf(r).ask}"`, 'good'); }
function fail(sim: Sim, r: Run, how: Fate) {
  const S = SCHEMES[r.id], p = captainOf(sim, r), s = sim.state;
  if (how === 'slip') { r.asks = true; r.choice = -1; r.nag = sim.now() + A.nag; r.says = 'That didn’t work. We can try again.'; sim.say(`${p.first} calls: "${r.says}"`, 'bad'); return; }
  if (how === 'caught') { close(sim, r, false, `${p.first} was arrested`); sim.crime(spot(sim, r), 8, p); arrest(sim, p); return; }
  if (how === 'hurt') { close(sim, r, false, `${p.first} was hurt`); wound(sim, p, sim.rng.range(...A.hurt), `running ${S.name[0].toLowerCase()}${S.name.slice(1)}`); if (p.crew && !laidUp(sim, p)) sim.say(`${p.first} took a beating and came back with nothing`, 'bad'); return; }
  if (how === 'known') { const g = r.target as Gang; close(sim, r, false, `The ${sim.factionName(g)} found out`); s.hostility[g] = clamp(s.hostility[g] + 25, 0, 100); if (!breakDeals(sim, g, 'you sent the police after them')) sim.say(`The ${sim.factionName(g)} know who has been talking to the police`, 'bad'); return; }
  if (how === 'scandal') { close(sim, r, false, 'It came out'); evidence(sim, 'bribe', `A councillor told the papers about ${p.first}`, 0.5); sim.report('A councillor goes public about blackmail'); sim.say(`${nameOf(wardOf(sim, r.target).seat)} went to the papers. Federal agents read papers`, 'bad'); return; }
  close(sim, r, false, 'It fell through'); sim.say(`${p.first} calls: "It’s over. We lost it." ${money(r.spent)} gone`, 'bad');
}

// ---------- what comes out ----------
/** Goods for the player: onto the racks as far as they fit, and the rest in crates outside home. */
function deliver(sim: Sim, item: Item, n: number): string {
  let left = n; for (const b of sim.owned().filter(q => q.status === 'owned' && !sim.offline(q))) { const a = Math.min(left, sim.storeRoom(b)); if (a > 0) { b.store[item] += a; left -= a; } if (left < 1) break; }
  const racks = n - left, out = Math.min(left, ITEMS[item].crate * A.crates), home = sim.city.home; crates(sim, item, out);
  return `${racks + out} ${lower(item)} ${out ? racks ? `came in. ${out} did not fit on the racks and wait outside ${sim.lotName(home)}` : `wait outside ${sim.lotName(home)}` : 'are on your racks'}${left > out ? `. The rest had to be left behind` : ''}`;
}
/** Side by side on the pavement in front of home, two high. */
function crates(sim: Sim, item: Item, n: number) {
  const s = sim.state, f = lotFrame(sim.city.lots[sim.city.home]); for (let i = 0; n > 0; i++) { const a = Math.min(n, ITEMS[item].crate), [x, z] = f.at(clamp(1.2 + (i % 4) * 0.8, 0.6, f.w - 0.6), -1.7); s.crates.push({ id: s.nextId++, item, furn: null, n: a, x, y: 0.2 + Math.floor(i / 4) * 0.5, z }); n -= a; }
}
const earn = (sim: Sim, n: number) => { n = Math.round(n / 10) * 10; sim.state.dirty += n; sim.bump('earned', n); return money(n); };
function payOut(sim: Sim, r: Run, c: Choice): string {
  const s = sim.state;
  switch (r.id) {
    case 'deeds': { const b = sim.bizAt(r.target), name = sim.lotName(r.target); if (b) sim.signOver(b, 'owned'); else sim.buyFlat(r.target, true); return `${name[0].toUpperCase()}${name.slice(1)} is yours`; }
    case 'suburbs': return c.pay ? `The other supplier pays you ${earn(sim, A.commission)} to stay away` : `The suburbs paid ${earn(sim, r.goods * A.suburbs)}`;
    case 'payroll': {
      const n = Math.round(sim.rng.range(...A.payroll) * r.size); crates(sim, 'loot', n); s.x.heist.marked = Math.max(s.x.heist.marked, sim.now() + HEIST.marked);
      evidence(sim, 'robbery', `The payroll truck, day ${s.day}`, 0.4); sim.report('Armed robbers empty a City Savings truck'); return `${money(n * ITEMS.loot.price)} in bank bundles wait outside ${sim.lotName(sim.city.home)}. The numbers are hot for three days`;
    }
    case 'outpost': { const b = sim.bizAt(r.target)!; sim.signOver(b, 'front'); sim.feel(s.people[b.owner], 15, `${captainOf(sim, r).first} made them a fair offer`); return `${sim.lotName(b.lot)} is your front`; }
    case 'dirt': {
      const o = officerOf(sim, r.target), name = sim.city.districts[r.target].name; if (c.pay === 'cash') return `Somebody at the ${name} precinct paid ${earn(sim, A.papers)}`;
      o.met = true; o.told = false; o.until = Math.max(o.until, sim.now()) + A.deal * 24; o.favors = Math.min(3, o.favors + 1); s.bribedUntil[r.target] = Math.max(s.bribedUntil[r.target], o.until); s.heat[r.target] = Math.max(0, s.heat[r.target] - 25);
      return `${rankName(o)} looks after ${name} for ${A.deal} days, for nothing, and owes you a favor`;
    }
    case 'seat': {
      const w = wardOf(sim, r.target); if (c.pay === 'cash') { sim.report(`${nameOf(w.seat)} is all over the papers`); return `The papers paid ${earn(sim, A.papers * 1.1 * r.size)}`; }
      const n = Math.round((worth(sim, r.target, w.seat) + A.seat) * r.size); s.x.politics.influence += n; w.loyal = true; return `${n} influence, and ${nameOf(w.seat)} owes you`;
    }
    case 'inside': { const k = goodsOf(r.target); return deliver(sim, k, loadOf(k, r.size)); }
    case 'tip': {
      const g = r.target as Gang, shut = shopsOf(sim, g).filter(b => b.status === 'gang').sort((a, b) => far(sim, a.lot, sim.city.home) - far(sim, b.lot, sim.city.home)).slice(0, r.size > 1 ? 3 : 2), held = [pinch(sim, g), pinch(sim, g)].filter(Boolean), lost = Math.round(s.gangCash[g] * A.tipCash);
      for (const b of shut) b.closedUntil = Math.max(b.closedUntil, sim.now() + A.tipShut); s.gangCash[g] -= lost; sim.report(`Police raided ${shut.length} places that belong to the ${sim.factionName(g)}`); remember(sim, g, 'police'); addCase(sim, g, WAYS.tip);
      return `${shut.length} of their shops are shut for three days${held.length ? ` and ${held.join(' and ')} ${held.length > 1 ? 'are' : 'is'} in a cell` : ''}. ${c.pay === 'goods' ? deliver(sim, 'whisky', Math.round(A.tipGoods / ITEMS.whisky.price)) : `Your share is ${earn(sim, A.tip)}`}`;
    }
  }
}

/** Long jobs that captains run, with choices along the way. */
export const schemes = {
  fresh: (): Schemes => ({ run: null, rest: {}, told: [], past: [] }),
  hour(sim) {
    const r = runOf(sim); if (!r) return; const p = captainOf(sim, r);
    // Let go, killed, hurt by the player or picked up over something else.
    if (!p.crew || laidUp(sim, p)) return fold(sim, r, `${p.first} is ${p.crew ? plight(sim, p) : 'gone'}`);
    if (!r.asks) { if (sim.now() >= r.until) resolve(sim, r); return; }
    if (!possible(sim, r)) return fold(sim, r, r.id === 'seat' ? 'The election has started' : 'Somebody got there first', true);
    if (sim.now() >= r.nag) { r.nag = sim.now() + A.nag; sim.say(`${p.first} is still waiting to hear from you`); }
  },
  day(sim) {
    const x = of(sim); if (x.run) return; const open = ideas(sim).filter(id => !blocked(sim, id)); x.told = x.told.filter(id => open.includes(id));
    const id = open.find(q => !x.told.includes(q)); if (!id) return; x.told.push(id);
    sim.say(`${captainFor(sim, SCHEMES[id].post)!.first} has an idea: ${SCHEMES[id].name.toLowerCase()}. It’s on the Empire page`, 'good');
  },
} satisfies Feature<Schemes>;
