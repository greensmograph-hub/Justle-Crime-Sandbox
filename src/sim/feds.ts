import { money } from '../core/money';
import { Rng, clamp } from '../core/rng';
import { onLot, type City } from '../world/city';
import { levelAt, placeLevel, planOf } from '../world/interior';
import { crowded } from './posts';
import { working } from './schedule';
import { arrest } from './crew';
import { hiddenGoods, quiet } from './upgrades';
import { FEDS, FURN, GANGS, ITEMS, ITEM_KEYS, type FurnKind, type Gang, type Item } from './data';
import type { Feature } from './features';
import { sentence, serve } from './prison';
import { loseBank, tablesIn } from './gambling';
import { keptAt, loseCash, onFloor } from './cash';
import { contraband } from './laws';
import type { Biz, Person, Result, Sim } from './sim';

/**
 * Federal agents. Local police react to what they see and forget. Agents keep a file. It fills with big crimes and with
 * the everyday signs of a large operation, it empties slowly, and as it fills they do more: watch your places, turn
 * people close to you, choke your bank, search and seize, and in the end come for you.
 */
export type Proof = 'parcel' | 'robbery' | 'marked' | 'officer' | 'agent' | 'photo' | 'bribe' | 'found' | 'power' | 'strong';
export interface Feds {
  /** 0 to 100. */ file: number; /** The most stages they ever reached, so the player hears of each once. */ told: number; /** They have looked into you before. */ known: boolean;
  /** What is in the file, newest first. */ proof: string[]; /** Hour of the last serious crime. */ last: number;
  /** The place they are watching. */ watch: number; /** The person talking to them, and whether the player has heard. */ rat: number; hint: boolean;
  /** A warrant, and the hours until it is used. */ search: { lot: number; eta: number } | null; /** How the last search went, and how many there were. */ searched: { lot: number; found: boolean; n: number };
  /** There is a warrant for the player. */ indicted: boolean; /** Set by a war, see war.ts. No warrant can be signed until it lets go, and after the war the daily review adds nothing. */ hold?: 'war' | 'window'; /** Days the lawyer and the file room can next be used. */ lawyer: number; stolen: number;
  /** Federal attention on rival gangs (0..100). Hidden behind fog of war until leaked. */ gangFiles?: Partial<Record<Gang, number>>;
}
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const STAGES = ['Not interested', 'Watching you', 'Building a case', 'Serving warrants', 'Coming for you'];
/** How far along they are, 0 to 4. */
export function stageOf(sim: Sim) { const f = sim.state.x.feds; return f.indicted ? 4 : FEDS.stages.slice(0, 3).filter(n => f.file >= n).length; }
/** Federal file on a rival gang (0..100). */
export const gangFedFile = (sim: Sim, g: Gang) => Math.round(sim.state.x.feds.gangFiles?.[g] ?? 0);
/** Bumps a rival gang's Federal file (0..100) from gang violence, raids, or severe property damage. */
export function bumpGangFed(sim: Sim, g: Gang, amount: number): void {
  if (amount <= 0) return;
  const f = sim.state.x.feds, gf = (f.gangFiles ??= {});
  gf[g] = clamp((gf[g] ?? 20) + amount, 0, 100);
}
/** Whether federal agents are actively pressuring a rival gang. */
export const fedPressured = (sim: Sim, g: Gang) => gangFedFile(sim, g) >= 50;

/** Their office in this city: a unit you can break into, never for sale. */
const offices = new WeakMap<object, number>();
/** Offices above the ground floor in the order they are numbered, counting those a business has since moved into, so the choice below stays put. */
function upstairsOffices(city: City, lot: number) {
  const { units, gone } = planOf(city, lot);
  return [...[...units.values()].filter(u => u.kind === 'office' && u.level > 0 && u.place < 80000).map(u => ({ place: u.place, there: true })), ...[...gone].filter(([, kind]) => kind === 'office').map(([place]) => ({ place, there: false }))].sort((a, b) => a.place - b.place);
}
export function fieldOffice(sim: Sim): number {
  const { city } = sim; let id = offices.get(city); if (id !== undefined) return id;
  const all = city.lots.flatMap(l => (!l.grown && city.districts[city.corners[l.corner].district].kind === 'downtown' ? upstairsOffices(city, l.id) : []));
  // Start somewhere in the list and take the first the player does not own, so buying other offices never moves it.
  id = -1; for (let i = 0; i < all.length && id < 0; i++) { const u = all[((city.seed >>> 3) + i) % all.length]; if (u.there && !sim.bizAt(u.place)) id = u.place; }
  offices.set(city, id); return id;
}

/** Something for the file. */
export function evidence(sim: Sim, what: Proof, text: string, times = 1) {
  const f = sim.state.x.feds; f.last = sim.now(); f.known = true; sim.bump(`proof:${what}`); add(sim, FEDS[what] * times);
  if (f.proof[0] !== text) { f.proof.unshift(text); f.proof.length = Math.min(f.proof.length, 6); }
}
/** Puts the file at least this high, whatever is in it, with a line saying why. For things no lawyer could miss. */
export function pressFile(sim: Sim, to: number, text?: string) {
  const f = sim.state.x.feds; f.known = true; f.last = sim.now(); if (to > f.file) add(sim, to - f.file);
  if (text && f.proof[0] !== text) { f.proof.unshift(text); f.proof.length = Math.min(f.proof.length, 6); }
}
/** Goods that agents chase harder than the rest. Call this for every sale, whoever makes it. Returns whether they took an interest. */
export function dealt(sim: Sim, item: Item, n: number) {
  if (n > 0) sim.bump(`sold:${item}`, n);
  const each = FEDS.dealt[item]; if (!each || n < 1) return false;
  const f = sim.state.x.feds, text = `${ITEMS[item].name} on the street, traced back to you`; f.last = sim.now(); f.known = true; add(sim, each * n);
  if (!f.proof.includes(text)) { f.proof.unshift(text); f.proof.length = Math.min(f.proof.length, 6); } return true;
}
/** Whether a machine makes goods like that. */
export const drawsAgents = (k: FurnKind) => (Object.keys(FURN[k].recipe?.out ?? {}) as Item[]).some(i => FEDS.dealt[i]);
const NEWS = ['', 'Federal agents have opened a file on you. Look at the Feds page on your phone', 'The federal case is growing. The bank now takes half as much cash, and somebody may be talking', 'Agents are going to judges for search warrants. Keep your places clean', ''];
function add(sim: Sim, n: number) {
  const f = sim.state.x.feds; f.file = clamp(f.file + n, 0, f.hold && !f.indicted ? 99 : 100);
  if (f.file >= FEDS.stages[3] && !f.indicted) { f.indicted = true; f.told = 4; sim.report('A federal judge signs a warrant for a local crime boss'); sim.say('There is a federal warrant for your arrest. A lawyer could still get it thrown out', 'bad'); }
  const n2 = stageOf(sim); if (n2 > f.told) { f.told = n2; f.known = true; if (NEWS[n2]) sim.say(NEWS[n2], 'bad'); } else if (n2 < f.told - 1 || (n2 === 0 && f.file < FEDS.stages[0] - 10)) f.told = n2;
}

/** Whether a machine would be seized: it makes something you could not explain. */
export const shady = (sim: Sim, k: FurnKind) => { const r = FURN[k].recipe; return !!r && (r.cash > 0 || (Object.keys(r.out) as Item[]).some(i => contraband(sim, i))); };
/** Tables count while the house is open. Closed, they are only furniture. */
const games = (sim: Sim, lot: number) => (sim.state.x.gambling.dens[lot]?.open ? tablesIn(sim, lot) : []);
const running = (sim: Sim, lot: number) => sim.state.furn.filter(f => f.lot === lot && shady(sim, f.kind) && (f.left > 0 || f.done > 0)).length + games(sim, lot).length;
const mine = (sim: Sim) => sim.state.biz.filter(b => b.faction === 0 && b.status === 'owned');
const cratesIn = (sim: Sim, lot: number) => { const l = sim.city.lots[lot % 1000], n = placeLevel(sim.city, lot); return sim.state.crates.filter(c => c.item && c.item !== 'cash' && contraband(sim, c.item) && onLot(l, c.x, c.z) && levelAt(c.y) === n); };
/** What a search of a place would turn up right now. */
export function evidenceAt(sim: Sim, b: Biz) {
  const safe = hiddenGoods(sim, b);
  const goods = ITEM_KEYS.reduce((n, k) => n + (contraband(sim, k) ? b.store[k] - (safe[k] ?? 0) : 0), 0) + cratesIn(sim, b.lot).reduce((n, c) => n + c.n, 0), here = sim.state.furn.filter(f => f.lot === b.lot);
  const inside = here.reduce((n, f) => n + (Object.keys(f.load) as Item[]).reduce((m, k) => m + (contraband(sim, k) ? f.load[k]! : 0), 0), 0);
  return { goods: goods + inside, cash: keptAt(sim, b.lot), machines: [...here.filter(f => shady(sim, f.kind)), ...games(sim, b.lot)] };
}
/** The warrant is used. An empty room makes them look foolish, and costs them months. */
export function conductSearch(sim: Sim) {
  const s = sim.state, f = s.x.feds, r = f.search; if (!r) return; f.search = null;
  const b = sim.bizAt(r.lot); if (!b || b.faction !== 0) return;
  const { goods, machines, cash } = evidenceAt(sim, b), found = goods + machines.length > 0 || cash >= 500, name = sim.lotName(b.lot); f.searched = { lot: r.lot, found, n: f.searched.n + 1 };
  if (!found) { add(sim, -FEDS.clean); sim.report(`Federal agents searched ${name} and left with nothing`); sim.say(`Agents searched ${name} and found nothing. Their case took a beating`, 'good'); return; }
  const seized = cash >= 500 ? loseCash(sim, b.lot, true) : 0; const gone = new Set(cratesIn(sim, b.lot)); s.crates = s.crates.filter(c => !gone.has(c)); const safe = hiddenGoods(sim, b); for (const k of ITEM_KEYS) if (contraband(sim, k)) b.store[k] = safe[k] ?? 0;
  for (const m of s.furn) if (m.lot === b.lot) { for (const k of Object.keys(m.load) as Item[]) if (contraband(sim, k)) m.load[k] = 0; if (shady(sim, m.kind)) { m.left = 0; m.done = 0; m.extra = 0; delete m.shake; delete m.was; } }
  const den = s.x.gambling.dens[b.lot]; if (den?.open) { loseBank(sim, b.lot); den.crowd = 0; den.shutUntil = Math.max(den.shutUntil, sim.now() + 48); for (const g of s.x.gambling.regulars) if (g.den === b.lot) g.here = false; }
  const taken = machines.slice(0, 3); s.furn = s.furn.filter(m => !taken.includes(m)); b.wash = 0; b.closedUntil = Math.max(b.closedUntil, sim.now() + 24);
  for (const p of sim.crew()) if (p.post === b.lot && working(sim, p) && (p.crew === 'operator' || p.crew === 'manager')) { arrest(sim, p); break; }
  evidence(sim, 'found', `What they carried out of ${name}`); sim.report(`Federal agents raided ${name}`);
  const haul = [seized ? `$${seized.toLocaleString('en-US')} in cash` : '', goods ? `${goods} illegal items` : '', taken.length ? `${taken.length} ${taken.length === 1 ? 'machine' : 'machines'}` : ''].filter(Boolean);
  sim.say(`Agents raided ${name}. They took ${haul.join(' and ')}`, 'bad');
}

/** Once a day the file gains what an operation this size cannot hide, and loses what time wears away. */
function review(sim: Sim) {
  const s = sim.state, f = s.x.feds, rng = new Rng((s.seed ^ Math.imul(s.day + 11, 0x9e3779b1)) >>> 0), places = mine(sim), heat = s.heat.reduce((a, b) => a + b, 0) / s.heat.length;
  const size = places.reduce((n, b) => n + running(sim, b.lot) * FEDS.machine * quiet(sim, b.lot) + sim.state.furn.filter(m => m.lot === b.lot && m.left > 0 && drawsAgents(m.kind)).length * FEDS.hot * quiet(sim, b.lot) + (sim.kind(b) === 'home' ? 0 : FEDS.shop), 0) + heat * FEDS.heat + Math.min(2, Math.max(0, s.dirty + places.reduce((n, b) => n + onFloor(sim, b.lot), 0) - 5000) * FEDS.cash);
  const full = crowded(sim), extra = full.reduce((n, c) => n + c.over, 0);
  if (extra) { f.known = true; const seen = `Too many people coming and going at ${sim.lotName(full[0].b.lot)}`; if (!f.proof.includes(seen)) { f.proof.unshift(seen); f.proof.length = Math.min(f.proof.length, 6); } }
  let sum = size + extra * FEDS.crowd - FEDS.cool - (sim.now() - f.last > 24 ? FEDS.quiet : 0);
  if (f.watch >= 0) { const b = sim.bizAt(f.watch); if (b?.faction === 0) sum += running(sim, f.watch) ? FEDS.watched : -FEDS.idle; }
  if (f.rat >= 0) sum += FEDS.talks;
  if (f.hold !== 'window') add(sim, sum);
  const stage = stageOf(sim);
  // Where they sit in their car: the busiest place, or now and then another one.
  if (stage) { const by = [...places].sort((a, b) => running(sim, b.lot) - running(sim, a.lot)); f.watch = by.length ? (rng.chance(0.7) ? by[0] : rng.pick(by)).lot : -1; } else f.watch = -1;
  if (stage >= 2 && f.rat < 0 && rng.chance(0.3)) {
    // Whoever has the least reason to stay quiet: low-trust, recently jailed/hurt, or unhappy crew flip first.
    const near = s.people.filter(p => p.crew || (p.met && p.job !== 'gang' && p.rel < 12 && p.memory.length > 0));
    const lean = (p: Person) => {
      const m = p.crew ? s.x.crew?.members?.[p.id] : undefined;
      const hurtOrJailed = m && (m.health < 70 || m.jail > sim.now()) ? 14 : 0;
      const unhappy = p.rel < 5 ? 10 : 0;
      return p.rel - (p.crew ? 14 : 0) - hurtOrJailed - unhappy - 12 * (sim.bend('rat', p) - 1);
    };
    near.sort((a, b) => lean(a) - lean(b));
    if (near.length) { f.rat = near[Math.min(near.length - 1, rng.int(0, 2))].id; f.hint = false; }
  } else if (f.rat >= 0 && !f.hint && rng.chance(0.5)) { f.hint = true; const p = s.people[f.rat]; sim.say(`Somebody close to you is talking to the agents. ${clue(sim, p)}`, 'bad'); }
  if (f.rat >= 0 && stage < 1) f.rat = -1;
  if (stage >= 3 && !f.search && places.length && rng.chance(0.4)) {
    const b = [...places].sort((x, y) => running(sim, y.lot) - running(sim, x.lot))[rng.chance(0.75) ? 0 : rng.int(0, places.length - 1)];
    f.search = { lot: b.lot, eta: FEDS.notice }; sim.say(`Word from the courthouse: agents have a warrant for ${sim.lotName(b.lot)}. You have about ${FEDS.notice} hours to clear it out`, 'bad');
  }
  // Federal agents also track rival gangs by their footprint, cash and district heat.
  const gf = (f.gangFiles ??= {});
  for (const g of GANGS) {
    const shops = s.biz.filter(b => b.faction === g && b.status !== 'shut');
    if (!shops.length) { gf[g] = 0; continue; }
    const gHeat = shops.reduce((a, b) => a + s.heat[sim.district(b.lot)], 0) / shops.length;
    const gain = shops.length * 0.45 + Math.min(3, (s.gangCash[g] ?? 0) / 4000) + gHeat * 0.015 - 0.8 + rng.range(-0.4, 0.8);
    gf[g] = clamp((gf[g] ?? rng.int(12, 32)) + gain, 0, 100);
    if (gf[g]! >= 88 && rng.chance(0.25)) {
      const hit = rng.pick(shops); hit.closedUntil = Math.max(hit.closedUntil, sim.now() + 48);
      s.gangCash[g] = Math.round((s.gangCash[g] ?? 0) * 0.85); gf[g] = 55;
      sim.report(`Federal agents raided ${sim.lotName(hit.lot)}, a ${sim.factionName(g)} storefront`);
    }
  }
}
/** Narrows it down without naming them. */
export const clue = (sim: Sim, p: Person) => `They ${p.crew ? 'work for you' : p.job === 'owner' ? 'run a shop' : 'are out on the street'}, and their name starts with ${p.first[0]}.`;

// ---------- fighting back ----------
export function accuse(sim: Sim, p: Person): Result {
  const f = sim.state.x.feds;
  if (f.rat !== p.id) { sim.feel(p, -14, 'You called them an informer'); return no(`${p.first} stares at you. "After everything I did for you?"`); }
  f.rat = -1; f.hint = false; p.crew = null; add(sim, -FEDS.caught); sim.feel(p, -10, 'You found out they were talking', false);
  return ok(`${p.first} breaks down and takes it all back. The agents lose their witness.`);
}
export function payLawyer(sim: Sim): Result {
  const s = sim.state, f = s.x.feds, L = FEDS.lawyer, cost = f.indicted ? L.trialCost : L.cost;
  if (s.day < f.lawyer) return no('The motions are filed. Wait for the judge.');
  if (s.bank < cost) return no(`The lawyer wants ${money(cost)} from the bank. Clean money only.`);
  s.bank -= cost; f.lawyer = s.day + L.days; const was = f.indicted; f.indicted = false; add(sim, -(was ? L.trialOff : L.off));
  return ok(was ? 'The warrant is thrown out on a technicality. The file is still open.' : 'Half of what they have is ruled out.');
}
/** The file itself is gone. They have to start again from memory. */
export function burnFile(sim: Sim): Result {
  const s = sim.state, f = s.x.feds; if (s.hand?.item !== 'file') return no('You need the file.');
  s.hand = null; f.stolen = s.day + FEDS.file.days; f.indicted = false; f.proof = f.proof.slice(0, 1); add(sim, -FEDS.file.off); return ok('Months of work, up in smoke.');
}
export const fileThere = (sim: Sim) => stageOf(sim) >= 1 && sim.state.day >= sim.state.x.feds.stolen;

export const feds = {
  fresh: (): Feds => ({ file: 0, told: 0, known: false, proof: [], last: -99, watch: -1, rat: -1, hint: false, search: null, searched: { lot: -1, found: false, n: 0 }, indicted: false, lawyer: 0, stolen: 0 }),
  day: review,
  flow(sim, hours) { const f = sim.state.x.feds; if (f.search && (f.search.eta -= hours) <= 0) conductSearch(sim); },
  crime(sim, _d, amount) { if (amount >= 15) { sim.state.x.feds.last = sim.now(); add(sim, amount * FEDS.perCrime); } },
  busted(sim) {
    const s = sim.state, f = s.x.feds; if (!f.indicted) return;
    // Something serious enough costs years, see prison.ts.
    const years = sentence(sim); if (years) return serve(sim, years);
    const cost = Math.round(s.bank * FEDS.bankShare); s.bank -= cost; f.indicted = false; f.file = FEDS.after; f.told = stageOf(sim); f.rat = -1; f.search = null; sim.advance(FEDS.hours);
    return `The federal charges cost you another day and ${money(cost)} from the bank.`;
  },
} satisfies Feature<Feds>;
