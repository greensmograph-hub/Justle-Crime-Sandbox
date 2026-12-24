import { money } from '../core/money';
import { COUNTY, inCounty } from './county';
import { Rng } from '../core/rng';
import { mainRoom } from '../world/interior';
import { working } from './schedule';
import { BIZ, BUILD, FURN, ITEMS, ITEM_KEYS, SIDE, UPGRADES, UPGRADE_KEYS, type FurnKind, type Item, type SideLine, type UpgradeId } from './data';
import type { Feature } from './features';
import { contraband } from './laws';
import { SKILL_KEYS, knows, skill, type SkillId } from './skills';
import type { Biz, Furn, Result, Sim } from './sim';

/**
 * Building materials, upgrades, and goods that shops make on the side, after City of Gangsters. A workbench plans one job at a
 * time for the place it stands in: an upgrade for the whole place, or a better version of one machine there. Cash is paid at the
 * start, materials are carried in or come off the racks, and then it takes hours. Numbers are in data.ts: UPGRADES, BUILD and SIDE.
 */
export type Goods = Partial<Record<Item, number>>;
export interface Work { what: UpgradeId | 'machine'; /** The machine being rebuilt, or -1. */ furn: number; /** Materials it takes, and those still missing. */ needs: Goods; need: Goods; hours: number; left: number; /** Times the player has lent a hand, and the hour they can again. */ turns: number; again: number }
export interface Site { has: UpgradeId[]; work: Work | null; /** Parts of units the filters have saved up. */ saved: Goods; /** Goods to pick up, how many rounds of side goods are among them, and the day of the next round. */ waiting: Goods; rounds: number; due: number }
interface Upgrades { /** By place. */ sites: Record<number, Site> }
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const kinds = (g: Goods) => (Object.keys(g) as Item[]).filter(k => g[k]! > 0), low = (k: Item) => ITEMS[k].name.toLowerCase();
export const count = (g: Goods) => Object.values(g).reduce((a, n) => a + n, 0);
export const listGoods = (g: Goods) => kinds(g).map(k => `${g[k]} ${low(k)}`).join(', ').replace(/, ([^,]*)$/, ' and $1');

/** What has been done to a place, if anything. Call `site` to change it. */
export const siteAt = (sim: Sim, lot: number): Site | undefined => sim.state.x.upgrades.sites[lot];
export const site = (sim: Sim, lot: number): Site => (sim.state.x.upgrades.sites[lot] ??= { has: [], work: null, saved: {}, waiting: {}, rounds: 0, due: 0 });
export const hasUpgrade = (sim: Sim, lot: number, id: UpgradeId) => !!siteAt(sim, lot)?.has.includes(id);

// ---------- what upgrades do, for the rest of the simulation ----------
export const isDepot = (sim: Sim, lot: number) => hasUpgrade(sim, lot, 'depot');
/** How much more racks hold. */
export const rackRoom = (sim: Sim, lot: number) => (isDepot(sim, lot) ? BUILD.depot : hasUpgrade(sim, lot, 'racks') ? BUILD.racks : 1);
/** How fast machines run. */
export const workPace = (sim: Sim, lot: number) => (hasUpgrade(sim, lot, 'wiring') ? BUILD.pace : 1);
/** How much a machine turns out, 1 being ordinary. */
export const betterBy = (sim: Sim, f: Furn) => 1 + (f.better ? BUILD.better : 0) + (hasUpgrade(sim, f.lot, 'line') ? BUILD.more : 0);
/** How much notice police and agents take of a place. */
export const quiet = (sim: Sim, lot: number) => (hasUpgrade(sim, lot, 'walls') ? BUILD.quiet : 1) * (inCounty(sim, lot) ? COUNTY.hidden : 1);
/** How fast the books there clear cash. */
export const bookPace = (sim: Sim, lot: number) => (hasUpgrade(sim, lot, 'office') ? BUILD.office : 1);
/** Added to the chance that a raid fails while the player is away. */
export const shutters = (sim: Sim, lot: number) => (hasUpgrade(sim, lot, 'doors') ? BUILD.doors : 0);
/** What nobody finds on the racks: contraband first, then whatever is worth most. */
export function hiddenGoods(sim: Sim, b: Biz): Goods {
  const out: Goods = {}; if (!hasUpgrade(sim, b.lot, 'hidden')) return out;
  let room = BUILD.hides; const bad = (k: Item) => (contraband(sim, k) ? 1e6 : 0) + ITEMS[k].price;
  for (const k of ITEM_KEYS.filter(q => b.store[q] > 0).sort((a, c) => bad(c) - bad(a))) { const n = Math.min(room, b.store[k]); if (n > 0) out[k] = n; room -= n; }
  return out;
}
/** A batch has just finished. Extra goods come in whole units, and what is left over waits for the next batch. */
export function batchDone(sim: Sim, f: Furn) {
  const more = betterBy(sim, f) - 1, r = FURN[f.kind].recipe; if (!more || !r) return;
  const all = (count(r.out) || r.cash) * more + (f.part ?? 0), n = Math.floor(all + 1e-9); f.part = all - n; f.extra = (f.extra ?? 0) + n;
}
/** A batch has just started. Filters save a little of everything, and hand it back a whole unit at a time. */
export function batchStarted(sim: Sim, f: Furn) {
  if (!hasUpgrade(sim, f.lot, 'filters')) return;
  const { saved } = site(sim, f.lot), { needs } = FURN[f.kind].recipe!;
  for (const k of Object.keys(needs) as Item[]) { if (k === 'ride') continue; const all = (saved[k] ?? 0) + needs[k]! * BUILD.saves, n = Math.floor(all + 1e-9); saved[k] = all - n; if (n) f.load[k] = (f.load[k] ?? 0) + n; }
}

// ---------- planning ----------
const sizes = new WeakMap<object, Map<number, number>>();
/** How many upgrades a place has room for. */
export function slots(sim: Sim, lot: number) {
  let m = sizes.get(sim.city); if (!m) sizes.set(sim.city, (m = new Map())); let n = m.get(lot);
  if (n === undefined) { const r = mainRoom(sim.city, lot), area = (r.u1 - r.u0) * (r.v1 - r.v0); n = BUILD.slots.reduce((q, [from, k]) => (area >= from ? k : q), 0); m.set(lot, n); }
  return n;
}
const isShop = (sim: Sim, b: Biz) => BIZ[sim.kind(b)].income > 0;
const isMachine = (k: FurnKind) => !!(FURN[k].recipe || FURN[k].runs || FURN[k].game || FURN[k].club || FURN[k].hang);
/** Upgrades that make sense in a place, whether or not there is room for them. */
export const plansFor = (sim: Sim, b: Biz) => UPGRADE_KEYS.filter(k => (!UPGRADES[k].shop || isShop(sim, b)) && (k !== 'stock' || !!sideOf(sim, b)) && !hasUpgrade(sim, b.lot, k));
/** Why an upgrade can't be started, or null. */
export function blocked(sim: Sim, b: Biz, id: UpgradeId): string | null {
  const s = siteAt(sim, b.lot), spec = UPGRADES[id];
  if (b.faction !== 0 || b.status !== 'owned') return 'You need to own the place.';
  if (s?.work) return 'One job at a time.';
  if (s?.has.includes(id)) return 'Already done.';
  if (!plansFor(sim, b).includes(id)) return 'Not in a place like this.';
  if (isDepot(sim, b.lot)) return 'A depot has no room for anything else.';
  if (id === 'depot' && s?.has.length) return 'Take the other upgrades out first.';
  if (id === 'depot' && (sim.furnIn(b.lot).some(f => isMachine(f.kind)))) return 'Clear out the machines, tables and bars first.';
  if ((s?.has.length ?? 0) >= slots(sim, b.lot)) return 'No room for more. Take one out first.';
  return sim.state.dirty < spec.cost ? `You need ${money(spec.cost)} in cash.` : null;
}
function begin(sim: Sim, lot: number, what: Work['what'], furn: number, cost: number, hours: number, needs: Goods) {
  sim.state.dirty -= cost; site(sim, lot).work = { what, furn, needs: { ...needs }, need: { ...needs }, hours, left: hours, turns: 0, again: 0 }; fromRacks(sim, lot);
}
export function startUpgrade(sim: Sim, b: Biz, id: UpgradeId): Result {
  const why = blocked(sim, b, id); if (why) return no(why);
  const u = UPGRADES[id]; begin(sim, b.lot, id, -1, u.cost, u.hours, u.needs);
  const { need } = site(sim, b.lot).work!; return ok(count(need) ? `Plans drawn up. Bring ${listGoods(need)}.` : 'Everything is here. Work has started.');
}

// ---------- better machines ----------
/** Machines no skill speaks of are close enough to ones that have one: a kiln is an oven, and light and glass belong together. */
const KIN: Partial<Record<FurnKind, SkillId>> = { cutting: 'kitchen', kneader: 'kitchen', kiln: 'kitchen', trap: 'stones', dome: 'stones' };
/** The skill it takes to improve a machine, or null if it can't be improved. */
export const skillFor = (k: FurnKind): SkillId | null => (FURN[k].recipe || FURN[k].runs ? SKILL_KEYS.find(id => skill(id).machines?.includes(k)) ?? KIN[k] ?? null : null);
export const improvement = (k: FurnKind) => { const c = (FURN[k].cost * BUILD.share) / 100; return { cost: Math.round(c) * 100 || 100, hours: BUILD.hours, needs: { sheet: Math.ceil(c * BUILD.sheet), pipes: Math.ceil(c * BUILD.pipes) } as Goods }; };
export function cantImprove(sim: Sim, f: Furn): string | null {
  const id = skillFor(f.kind), b = sim.bizAt(f.lot);
  if (!id || !b || b.faction !== 0) return 'Nothing to improve.'; if (f.better) return 'Already improved.';
  if (!knows(sim, id)) return `You need to know "${skill(id).name}".`; if (siteAt(sim, f.lot)?.work) return 'One job at a time.';
  const { cost } = improvement(f.kind); return sim.state.dirty < cost ? `You need ${money(cost)} in cash.` : null;
}
export function improve(sim: Sim, f: Furn): Result {
  const why = cantImprove(sim, f); if (why) return no(why);
  const p = improvement(f.kind); begin(sim, f.lot, 'machine', f.id, p.cost, p.hours, p.needs);
  const { need } = site(sim, f.lot).work!; return ok(count(need) ? `It keeps running for now. Bring ${listGoods(need)}.` : 'Everything is here. Work has started.');
}
/** Whether a machine is being rebuilt, so that it has to stay where it is. */
export const inWork = (sim: Sim, f: Furn) => siteAt(sim, f.lot)?.work?.furn === f.id;

// ---------- the work ----------
export const workName = (sim: Sim, w: Work) => { if (w.what !== 'machine') return UPGRADES[w.what].name; const f = sim.state.furn.find(q => q.id === w.furn); return `Improved ${f ? FURN[f.kind].name.toLowerCase() : 'machine'}`; };
const hand = (w: Work, k: Item, have: number) => { const n = Math.min(have, w.need[k] ?? 0); if (n > 0) { w.need[k]! -= n; if (!w.need[k]) delete w.need[k]; } return Math.max(0, n); };
function fromRacks(sim: Sim, lot: number) {
  const w = siteAt(sim, lot)?.work, b = sim.bizAt(lot); if (!w || !b) return 0; let n = 0;
  for (const k of kinds(w.need)) { const a = hand(w, k, b.store[k]); b.store[k] -= a; n += a; }
  return n;
}
/** Hands over what the player holds, and whatever lies on the racks. */
export function deliver(sim: Sim, lot: number): Result {
  const w = siteAt(sim, lot)?.work; if (!w) return no('Nothing is being built here.'); if (!count(w.need)) return no('It has everything it needs.');
  let n = fromRacks(sim, lot); for (const k of kinds(w.need)) { const a = hand(w, k, sim.carrying(k)); if (a) sim.spend(k, a); n += a; }
  if (!n) return no(`It still needs ${listGoods(w.need)}.`);
  return ok(count(w.need) ? `Added ${n}. Still needs ${listGoods(w.need)}.` : `That is everything. About ${Math.ceil(w.left / helpers(sim, lot))} hours to go.`);
}
/** Crew posted at a place put their backs into it. */
const helpers = (sim: Sim, lot: number) => (sim.state.people.some(p => p.crew && p.crew !== 'idle' && p.post === lot && working(sim, p)) ? BUILD.helped : 1);
/** Hours until it is done, as things stand. */
export const hoursLeft = (sim: Sim, lot: number) => { const w = siteAt(sim, lot)?.work; return w ? Math.ceil(w.left / helpers(sim, lot) - 1e-6) : 0; };
/** How the bench looks: 0 with nothing under way, 1 to 3 as materials come in, 4 to 8 as the work takes shape. */
export function builtSoFar(sim: Sim, lot: number) { const w = siteAt(sim, lot)?.work; if (!w) return 0; const all = count(w.needs), miss = count(w.need); return miss ? 1 + Math.floor((1 - miss / all) * 3) : 4 + Math.min(4, Math.floor((1 - w.left / w.hours) * 5)); }
/** Whether the player can lend a hand right now, or why not. */
export function cantHelp(sim: Sim, lot: number): string | null {
  const w = siteAt(sim, lot)?.work; if (!w) return 'Nothing is being built here.'; if (count(w.need)) return `It still needs ${listGoods(w.need)}.`;
  if (w.turns >= BUILD.turns) return 'You have done all you can.'; return w.again > sim.now() ? `Let that set for ${Math.max(1, Math.ceil(w.again - sim.now()))}h` : null;
}
/** The player worked on it. `score` is how well that went, 0 to 1. */
export function lendHand(sim: Sim, lot: number, score: number): Result {
  const why = cantHelp(sim, lot); if (why) return no(why);
  const w = site(sim, lot).work!, cut = w.hours * BUILD.turn * score; w.turns++; w.again = sim.now() + BUILD.rest; w.left = Math.max(0, w.left - cut); if (w.left <= 0) finish(sim, lot);
  return ok(cut >= 0.5 ? `Good work. That saved about ${Math.max(1, Math.round(cut))} ${Math.round(cut) > 1 ? 'hours' : 'hour'}.` : 'That did not help much.');
}
function finish(sim: Sim, lot: number) {
  const s = site(sim, lot), w = s.work!, name = workName(sim, w); s.work = null;
  if (w.what !== 'machine') s.has.push(w.what); else { const f = sim.state.furn.find(q => q.id === w.furn && q.lot === lot); if (!f) { hold(s, w.needs); return; } f.better = true; }
  sim.bump('built'); sim.say(`${name} finished at ${sim.lotName(lot)}`, 'good');
}
const hold = (s: Site, g: Goods) => { for (const k of kinds(g)) s.waiting[k] = (s.waiting[k] ?? 0) + g[k]!; };
/** Calls a job off. The cash is gone, but the materials are not. */
export function callOff(sim: Sim, lot: number): Result {
  const s = siteAt(sim, lot), w = s?.work; if (!s || !w) return no('Nothing is being built here.');
  s.work = null; const back: Goods = {}; for (const k of kinds(w.needs)) back[k] = w.needs[k]! - (w.need[k] ?? 0); hold(s, back);
  return ok(count(back) ? 'Called off. The materials are by the bench.' : 'Called off.');
}
/** Takes an upgrade out again, to make room. Nothing comes back. */
export function tearOut(sim: Sim, b: Biz, id: UpgradeId): Result {
  const s = siteAt(sim, b.lot); if (!s?.has.includes(id)) return no('Not here.');
  s.has = s.has.filter(k => k !== id); if ((id === 'racks' || id === 'depot') && sim.storeRoom(b) < 0) { s.has.push(id); return no('Clear some stock off the racks first.'); }
  return ok(`${UPGRADES[id].name} torn out.`);
}

// ---------- goods on the side ----------
/** What a shop makes by itself once it is the player's. Each one sticks to a line of its own. */
export function sideOf(sim: Sim, b: Biz): SideLine | null {
  const all = SIDE[sim.kind(b)]; if (!all) return null;
  return all[new Rng((sim.state.seed ^ Math.imul(b.lot + 17, 0x9e3779b1)) >>> 0).int(0, all.length - 1)];
}
/** One round of it, with a bigger stockroom counted in. */
export function sideRound(sim: Sim, b: Biz): Goods { const l = sideOf(sim, b), more = hasUpgrade(sim, b.lot, 'stock') ? BUILD.stock : 1; return l ? Object.fromEntries(kinds(l.goods).map(k => [k, Math.round(l.goods[k]! * more)])) : {}; }
function makeSides(sim: Sim) {
  const { day } = sim.state;
  for (const b of sim.state.biz) {
    if (b.faction !== 0 || b.status !== 'owned') continue; const l = sideOf(sim, b); if (!l) continue;
    const s = site(sim, b.lot); if (!s.due) { s.due = day + l.days; continue; }
    if (day < s.due || sim.offline(b)) continue; s.due = day + l.days; const g = sideRound(sim, b);
    // Racks take a couple of rounds and no more, so that machines there never run out of room.
    if (sim.storeRoom(b) >= count(g) && kinds(g).every(k => b.store[k] < g[k]! * BUILD.waits)) { for (const k of kinds(g)) b.store[k] += g[k]!; continue; }
    if (s.rounds >= BUILD.waits) continue; s.rounds++; hold(s, g);
    if (s.rounds === 1) sim.say(`${listGoods(g)} ready to pick up at ${sim.lotName(b.lot)}`);
  }
}
/** Takes a crate of what is waiting at a place. */
export function takeWaiting(sim: Sim, lot: number, k: Item, at: { x: number; y: number; z: number }): Result {
  const s = siteAt(sim, lot), n = Math.min(s?.waiting[k] ?? 0, ITEMS[k].crate); if (!s || n < 1) return no('None left.'); if (sim.state.hand) return no('Your hands are full.');
  s.waiting[k]! -= n; if (!s.waiting[k]) delete s.waiting[k]; if (!count(s.waiting)) s.rounds = 0; sim.give({ item: k, furn: null, n }, at); return ok(`Took ${n} ${low(k)}.`);
}
/** Moves as much of it as fits onto the racks. */
export function rackWaiting(sim: Sim, b: Biz): Result {
  const s = siteAt(sim, b.lot); let n = 0; if (s) for (const k of kinds(s.waiting)) { const a = Math.min(s.waiting[k]!, Math.max(0, sim.storeRoom(b))); s.waiting[k]! -= a; if (!s.waiting[k]) delete s.waiting[k]; b.store[k] += a; n += a; }
  if (s && !count(s.waiting)) s.rounds = 0; return n ? ok(`Put ${n} on the racks.`) : no('No room on the racks.');
}

export const upgrades = {
  fresh: (): Upgrades => ({ sites: {} }),
  flow(sim, hours) {
    const { sites } = sim.state.x.upgrades;
    for (const l in sites) {
      const lot = Number(l), w = sites[l].work; if (!w || count(w.need)) continue; const b = sim.bizAt(lot); if (!b || b.faction !== 0 || sim.offline(b)) continue;
      if (w.furn >= 0 && !sim.state.furn.some(f => f.id === w.furn && f.lot === lot)) { callOff(sim, lot); sim.say(`The machine being rebuilt at ${sim.lotName(lot)} is gone`, 'bad'); continue; }
      if ((w.left -= hours * helpers(sim, lot)) <= 1e-6) finish(sim, lot);
    }
  },
  hour(sim) {
    const { sites } = sim.state.x.upgrades;
    for (const l in sites) if (sites[l].work && count(sites[l].work!.need) && fromRacks(sim, Number(l)) && !count(sites[l].work!.need)) sim.say(`Work has started at ${sim.lotName(Number(l))}: ${workName(sim, sites[l].work!).toLowerCase()}`);
  },
  day: makeSides,
  bend(sim, what, _p, lot) {
    if (lot === undefined) return 1;
    return what === 'income' && hasUpgrade(sim, lot, 'refit') ? BUILD.refit : what === 'launder' ? bookPace(sim, lot) : 1;
  },
} satisfies Feature<Upgrades>;
