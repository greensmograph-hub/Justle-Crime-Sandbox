import { money } from '../core/money';
import { Rng, clamp } from '../core/rng';
import { makeNamer } from '../world/names';
import { loseCash } from './cash';
import { memberOf } from './crew';
import { BIZ, GANGS, SMUGGLING, type Gang } from './data';
import { shady, stageOf } from './feds';
import type { Feature } from './features';
import { accounts, vacate } from './lease';
import { posts, shopsOf } from './rivals';
import { takenFromWar, warNow } from './war';
import type { Biz, Person, Sim } from './sim';
import { cannot, standIns, standing } from './standin';
import { addWay, closeEndings } from './endings';

/**
 * Federal prison. A federal arrest for something serious costs years, not a night. The years are not played through hour by
 * hour: the calendar jumps and the city is changed in one go, by how long the player was away and who looked after things.
 * Smaller federal arrests are as they always were, see `busted` in feds.ts.
 */
export const PRISON = {
  /** A year in this town, in days: the three seasons. */ year: SMUGGLING.season * 3, most: 10,
  /** Years for each thing on the file, and the most each can add. */
  heist: [2, 4], agent: [2, 4], officer: [0.5, 2], war: [4, 4], /** A year for this many Brick or Sparkle sold. */ weight: [40, 4], /** A year for a floor of this many illegal machines. */ works: 6,
  /** A plea takes this much of the time off the top, and of the bank. */ plea: 0.6, share: 0.3, more: 0.03, mostShare: 0.6,
  /** What you walk out with, whatever happened. */ release: 100, /** The file they keep on you afterwards. */ file: 20,
  /** Every year: odds a shop changes, a face you know is gone, a front of yours is lost with nobody watching, somebody on the payroll walks. */
  shops: 0.04, faces: 0.04, fronts: 0.09, walks: 0.09,
};
export interface Charge { label: string; years: number }
export interface Report {
  years: number; plea: boolean; keeper: string | null; charges: Charge[];
  /** What happened while the player was inside, in the order it is told. */ lines: { text: string; tone: 'good' | 'bad' | 'info' }[];
}
export interface Prison {
  /** Who the player has picked to look after things, or -1 for whoever is best. */ keeper: number;
  /** Counts at the last release, so nobody does time twice for the same thing. */ seen: Record<string, number>;
  served: number; terms: number; last: Report | null; /** The player has not been shown the last one yet. */ unread: boolean;
}
const of = (sim: Sim): Prison => sim.state.x.prison;
const COUNTED = ['heists', 'proof:agent', 'proof:officer', 'cityWars', 'sold:brick', 'sold:sparkle'];
const since = (sim: Sim, k: string) => Math.max(0, (sim.state.stats[k] ?? 0) - (of(sim).seen[k] ?? 0));

/** What a prosecutor could make stick, heaviest first. */
export function charges(sim: Sim): Charge[] {
  const P = PRISON, out: Charge[] = [], add = (label: string, n: number, [each, most]: number[]) => { if (n >= 1) out.push({ label, years: Math.min(most, n * each) }); };
  add('Running a war for the city', since(sim, 'cityWars'), P.war);
  add('Bank robbery', since(sim, 'heists'), P.heist);
  add('Hurting a federal agent', since(sim, 'proof:agent'), P.agent);
  add('Hurting an officer', since(sim, 'proof:officer'), P.officer);
  add('Trafficking by weight', Math.floor((since(sim, 'sold:brick') + since(sim, 'sold:sparkle')) / P.weight[0]), [1, P.weight[1]]);
  if (sim.state.furn.filter(f => shady(sim, f.kind)).length >= P.works) out.push({ label: 'Running a factory floor', years: 1 });
  return out.sort((a, b) => b.years - a.years);
}
/** Years a federal arrest would cost today. 0 is nothing serious enough, and the arrest goes as it always did. */
export function sentence(sim: Sim, plea = false): number {
  const n = Math.min(PRISON.most, Math.round(charges(sim).reduce((a, c) => a + c.years, 0)));
  return n && plea ? Math.max(1, Math.floor(n * PRISON.plea)) : n;
}
/** Who would look after things: the one picked, if they still can, and otherwise the best there is. */
export function keeperOf(sim: Sim): Person | null {
  const p = sim.state.people[of(sim).keeper];
  return p && !cannot(sim, p) ? p : standIns(sim)[0]?.p ?? null;
}
export function pickKeeper(sim: Sim, p: Person) {
  const why = cannot(sim, p); if (why) return { ok: false, text: why };
  of(sim).keeper = p.id; return { ok: true, text: `If they ever put you away, ${p.first} looks after things.` };
}

/** What the court takes out of the bank for a sentence of this many years. Shared with the plea warning, so the two agree. */
export function courtTakes(sim: Sim, years: number, plea = false): number {
  const P = PRISON, share = Math.min(P.mostShare, P.share + P.more * years) * (plea ? P.plea : 1);
  return Math.round(sim.state.bank * share);
}

/** What a plea would cost, said plainly. Only what serve() really does; what depends on chance is "may". */
export function pleaWarning(sim: Sim): string {
  const years = sentence(sim, true), taken = courtTakes(sim, years, true);
  const out = [`You would serve ${span(years)} in federal prison.`];
  if (taken) out.push(`The court takes ${money(taken)} from the bank.`);
  if (warNow(sim)) out.push('The war for the city is lost.');
  out.push('Stock in your businesses is lost, jobs under way stop and orders are cancelled.');
  out.push(`At most half of your dirty cash is kept, plus ${money(PRISON.release)} to walk out with.`);
  out.push('Rented places may be lost, and so may fronts and crew.');
  out.push('Shops may close and people you know may be gone when you are out.');
  return out.join(' ');
}

/** The sentence is served. Returns what the player is told on the way out. */
export function serve(sim: Sim, years: number, plea = false): string {
  const s = sim.state, x = of(sim), P = PRISON, rng = new Rng((s.seed ^ Math.imul(s.day + 71, 0x9e3779b1) ^ x.terms) >>> 0);
  const found = charges(sim), keeper = keeperOf(sim), care = keeper ? standing(sim, keeper).score / 100 : 0, lines: Report['lines'] = [];
  const say = (text: string, tone: Report['lines'][number]['tone'] = 'info') => lines.push({ text, tone });
  const per = (odds: number) => 1 - (1 - clamp(odds, 0, 1)) ** years, mine = () => s.biz.filter(b => b.faction === 0 && b.lot !== sim.city.home);
  const before = mine().length;
  if (keeper) say(`${sim.name(keeper)} looked after things. ${care >= 0.65 ? 'They kept it tight.' : care >= 0.35 ? 'They did what they could.' : 'It was more than they could handle.'}`, care >= 0.35 ? 'good' : 'bad');
  else say('Nobody was looking after things.', 'bad');

  // A war still being fought is lost the moment they take you.
  if (warNow(sim)) { takenFromWar(sim); say('The war for the city was lost when they took you.', 'bad'); }

  // Whatever was under way stops where it was.
  s.jobs = []; s.raid = null; s.bag.parcel = 0;
  for (const o of s.orders) s.dirty += sim.orderPrice(o.furn); s.orders = [];
  s.x.missions.jobs = []; s.x.bust.jobs = []; s.x.schemes.run = null; s.x.rivals.talk = null; s.x.rise.talk = null; s.x.barter.table = null; s.x.barter.owed = []; s.x.barter.dues = []; s.x.rough.jobs = []; s.x.rough.holds = []; s.x.smuggling.ships = [];
  s.x.corners.pitches = {}; s.x.corners.looks = {}; s.x.corners.press = {};
  s.day += years * P.year; s.hour = 10;

  // Money. The court takes its share of the clean, and the rest of the other is whatever somebody kept for you.
  const taken = courtTakes(sim, years, plea); s.bank -= taken;
  if (taken) say(`The court took ${money(taken)} from the bank.`, 'bad');
  s.dirty = Math.round(s.dirty * care * 0.5) + P.release;
  if (keeper) {
    const made = Math.round(mine().reduce((n, b) => n + (b.status === 'owned' ? BIZ[sim.kind(b)].income : 0), 0) * years * P.year * 0.15 * care);
    if (made) { s.bank += made; say(`${keeper.first} banked ${money(made)} from your businesses.`, 'good'); }
  }

  // Places. Rented ones are kept only while somebody can pay for them.
  let gone = 0;
  for (const { place, account: a } of accounts(sim)) {
    const bill = (a.rent ?? 0) * years * P.year + a.owed;
    if (keeper && a.out === undefined && s.bank >= bill) { s.bank -= bill; a.owed = 0; a.off = false; if (a.rent === undefined) delete s.x.lease.places[place]; }
    else if (a.rent !== undefined) { say(`The lease on ${sim.lotName(place)} ran out.`, 'bad'); vacate(sim, place); gone++; }
  }
  const strongest = () => [...GANGS].filter(g => !s.x.rivals.outfits.find(o => o.gang === g)?.gone && shopsOf(sim, g).length).sort((a, b) => shopsOf(sim, b).length - shopsOf(sim, a).length)[0] as Gang | undefined;
  for (const b of mine()) {
    for (const k of Object.keys(b.store) as (keyof Biz['store'])[]) b.store[k] = 0;
    b.wash = 0; b.closedUntil = 0;
    for (const f of sim.furnIn(b.lot)) { f.load = {}; f.left = 0; f.done = 0; }
    if (!keeper) loseCash(sim, b.lot, true);
    if (b.status === 'front' && rng.chance(per(P.fronts * (1.4 - care * 1.2)))) {
      const g = strongest(), name = sim.lotName(b.lot);
      b.faction = g ?? -1; b.status = g ? 'gang' : 'free'; b.protect = false; s.influence[sim.lot(b).corner][0] = 0; gone++;
      say(g ? `The ${sim.factionName(g)} run ${name} now.` : `${name} stopped paying you.`, 'bad');
      for (const p of s.people) if (p.post === b.lot) p.post = sim.city.home;
    }
  }
  if (before && !gone) say('You still have every place you had.', 'good');

  // The crew.
  const left: string[] = [];
  for (const p of sim.crew()) {
    const m = s.x.crew.members[p.id]; if (m) { m.jail = 0; m.health = 100; m.doctor = false; }
    if (p !== keeper && rng.chance(per(P.walks * (1.3 - care) - p.rel / 2000))) { left.push(sim.name(p)); p.crew = null; if (m) m.captain = null; }
  }
  if (left.length) say(`${list(left)} moved on.`, 'bad');
  if (keeper) sim.feel(keeper, 10, 'You trusted them with everything', false);
  for (const id in s.x.rise.crews) { const r = s.x.rise.crews[id]; r.loyalty = Math.max(0, r.loyalty - years * (5 - 3 * care)); r.offer = null; r.trouble = null; }

  // The town. Shops change, faces go, and the gangs move on each other.
  let shut = 0, moved = 0;
  for (const b of s.biz) {
    const kind = sim.kind(b); if (b.faction === 0 || b.status === 'shut' || kind === 'home' || kind === 'bank') continue;
    if (!rng.chance(per(P.shops))) continue;
    const g = strongest();
    if (b.faction === -1 && g && rng.chance(0.35)) { b.faction = g; b.status = 'gang'; moved++; }
    else if (b.faction > 0 && rng.chance(0.5)) { b.faction = -1; b.status = 'free'; moved++; }
    else { b.faction = -1; b.status = 'shut'; b.closedUntil = sim.now(); b.protect = false; shut++; }
  }
  if (shut) say(`${shut} ${shut === 1 ? 'business has' : 'businesses have'} closed their doors.`);
  if (moved) say(`${moved} ${moved === 1 ? 'place has' : 'places have'} changed sides.`);
  // Their people go and stand where their places are now.
  for (const o of s.x.rivals.outfits) if (!o.gone) posts(sim, o);
  // Somebody gone leaves their address to a stranger, so nothing that points at them is left dangling.
  const names = makeNamer(rng), faces: string[] = [];
  for (const p of s.people) {
    if (p === keeper || p.crew || (p.job !== 'street' && p.job !== 'owner') || !rng.chance(per(P.faces))) { if (p.met && p !== keeper && p.rel > 0) p.rel = Math.max(0, Math.round(p.rel - years * 1.5)); continue; }
    if (p.met) faces.push(sim.name(p));
    Object.assign(p, { first: names.first(), rel: 0, favors: 0, progress: 0, memory: [], met: false, look: rng.int(0, 1e6), chatDay: -1, leanDay: -9 });
  }
  if (faces.length) say(`${list(faces.slice(0, 4))}${faces.length > 4 ? ` and ${faces.length - 4} others you knew` : ''} ${faces.length === 1 ? 'is' : 'are'} gone.`, 'bad');
  for (const g of GANGS) s.hostility[g] = Math.round((s.hostility[g] + 25) / 2);
  for (const m of s.market) for (const k of Object.keys(m) as (keyof typeof m)[]) m[k] = clamp(m[k]! + rng.range(-0.2, 0.25), 0.5, 1.6);
  for (let d = 0; d < s.wealth.length; d++) s.wealth[d] = clamp(s.wealth[d] + rng.range(-0.25, 0.25), 0.45, 1.6);
  s.heat = s.heat.map(() => 0); s.bribedUntil = s.bribedUntil.map(() => 0);
  if (s.car) s.car.hot = null;

  closeEndings(sim);
  const f = s.x.feds; Object.assign(f, { file: P.file, indicted: false, proof: [], rat: -1, hint: false, search: null, watch: -1 }); f.told = stageOf(sim);
  for (const k of COUNTED) x.seen[k] = s.stats[k] ?? 0;
  x.served += years; x.terms++; x.unread = true;
  x.last = { years, plea, keeper: keeper ? sim.name(keeper) : null, charges: found, lines };
  sim.bump('prisonYears', years);
  sim.report(`A local crime boss is out after ${span(years)} in federal prison`);
  return `${span(years)} in federal prison. You are out.`;
}
export const span = (years: number) => `${years} ${years === 1 ? 'year' : 'years'}`;
const list = (a: string[]) => (a.length < 2 ? a[0] ?? '' : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
/** For somebody on a list to pick from. */
export const keeperNote = (sim: Sim, p: Person) => `Level ${memberOf(sim, p).level}, ${standing(sim, p).score} of 100 to run things`;

const takePlea = (sim: Sim) => { const text = serve(sim, sentence(sim, true), true); sim.bump('ending:prison'); return { ok: true, text }; };
/** Giving yourself up is one of the ways out: less time, and the court takes less. One choice, so a tap only opens the warning, and a second yes serves the time (see pick in ui/endings.ts). */
const PLEA = {
  label: 'Take a plea', note: 'Turn yourself in. Less time than if they come for you',
  off: (sim: Sim) => (sentence(sim) ? null : 'Nothing heavy enough to bargain over'),
  take: takePlea,
  choices: (sim: Sim) => [{ label: 'Take a plea', note: `${span(sentence(sim, true))} instead of ${span(sentence(sim))}`, warn: pleaWarning(sim), take: takePlea }],
};

export const prison = {
  fresh: (): Prison => ({ keeper: -1, seen: {}, served: 0, terms: 0, last: null, unread: false }),
  ready: () => addWay(PLEA),
} satisfies Feature<Prison>;
