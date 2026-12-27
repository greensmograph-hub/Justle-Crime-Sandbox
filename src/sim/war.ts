import { clamp, dist2 } from '../core/rng';
import { money } from '../core/money';
import { mindOf, remember, vassal, type Deed } from './bosses';
import { CORNERS, pitchAt } from './corners';
import { fought } from './crew';
import { GANGS, RIVALS, type Gang } from './data';
import type { Feature } from './features';
import { pressFile } from './feds';
import { TEMPERS, askTalk, crewAt, dealWith, low, outfitOf, posts, seal, shopsOf, startWar, the, type CornerCrew, type Outfit } from './rivals';
import { backed, called, like, turfOf, type Rise } from './rise';
import type { Biz, Result, Sim } from './sim';
import { guardsFree } from './turning';
import { beaten, finished } from './ways';
import { eventExtraCops } from './scenarioEvents';

/**
 * The war for the city. Nobody starts it from a menu: it begins once the player goes after a gang for real, and it has no clock.
 * It is won when no boss left will stand against the player: gone, working for them, or a loyal ally. It is lost if the player
 * is taken away in the middle of it. What each boss makes of it is in bosses.ts, and the ways to finish a gang in ways.ts.
 */
export type Outcome = 'won' | 'lost' | 'settled';
export const WAR = {
  /** Deaths in one gang that make it more than a scuffle. */ blood: 3,
  /** Days the streets stay jumpy after a gang falls: shops shut early, more police, and heat each morning. */ jumpy: 3, shut: 19, open: 8, cops: 3, heat: 8,
  /** What each fallen gang adds to the federal file. */ pressed: 12,
  /** A crate of guns for the crew, the most that helps, and what buying a gang off starts at. */ crate: 800, crates: 4, buyoff: 3000,
  /** Where the file stands once it is over, the days before they ask for a warrant, and what the file must still be for a judge to sign it. */ top: 96, window: 4, warrant: 90,
  /** What winning pays, the share of the savings of gangs that work for the player, and how many of the fallen's shops become theirs. */ reward: { cash: 8000, share: 0.5, shops: 3 },
  /** Share of the cash on the player that goes when it is lost. */ spoils: 0.3,
};
export interface Flash { corner: number; lot: number; gang: Gang; until: number; done: boolean }
export interface War {
  since: number; /** The corner of the crew the player has set on a gang, or -1, and which gang. */ crew: number; target: Gang | 0;
  crates: number; /** What the guards sent today add, and the day they went. */ help: number; helped: number;
  flash: Flash | null; /** Corners fought over, which look it for a while after. */ fought: number[];
  /** Shops the fallen gangs left behind. */ freed: number[]; /** Hour until which the streets are jumpy. */ jumpy: number;
  log: string[];
}
export interface Aftermath { outcome: Outcome; day: number; /** The hour the agents go for a warrant, unless a way out was taken first. */ due: number; closed: boolean; text: string }
export interface Wars { now: War | null; over: Aftermath | null }

/**
 * The hook for what comes after: leaving the country, serving the time, or handing the game to somebody in the crew.
 * Add one here and the phone offers it for as long as `windowOpen` is true. A way that ends the story calls `closeWindow`.
 */
export interface WayChoice { label: string; note: string; off?: boolean; /** What saying yes does. A choice with one is asked about twice. */ warn?: string; take(sim: Sim): Result }
/** A way with `choices` lists them under its label, to pick one from, and its own `take` is not used. */
export interface WayOut { label: string; note: string; off?(sim: Sim): string | null; take(sim: Sim): Result; choices?(sim: Sim): WayChoice[] }
export const WAYS_OUT: WayOut[] = [];

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Wars => sim.state.x.war, cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const warNow = (sim: Sim) => of(sim)?.now ?? null;
export const aftermath = (sim: Sim) => of(sim)?.over ?? null;
export const windowOpen = (sim: Sim) => !!aftermath(sim) && !aftermath(sim)!.closed;
export const closeWindow = (sim: Sim) => { const a = aftermath(sim); if (a) a.closed = true; delete sim.state.x.feds.hold; };
/** Whole days left, counting the one under way. */
export const daysLeft = (sim: Sim) => Math.max(0, Math.ceil(((aftermath(sim)?.due ?? 0) - sim.now()) / 24));
/** Whether a judge would sign the warrant with the file as it is now. */
export const warrantComing = (sim: Sim) => sim.state.x.feds.file >= WAR.warrant;
/** The days are up. A lawyer or a fire in their file room can have left them too little to go on. */
function due(sim: Sim) {
  const coming = warrantComing(sim); closeWindow(sim);
  if (coming) pressFile(sim, 100, 'The war for the city, start to finish');
  else if (!sim.state.x.feds.indicted) sim.say('The agents went for a warrant and the judge sent them away. The file stays open', 'good');
}
const jumpy = (sim: Sim) => { const w = warNow(sim); return !!w && sim.now() < w.jumpy; };
/** Shops shut early while the streets are jumpy. */
export const curfew = (sim: Sim) => jumpy(sim) && (sim.state.hour >= WAR.shut || sim.state.hour < WAR.open);
/** Officers more in the street while they are. */
export const extraCops = (sim: Sim, district?: number) => (jumpy(sim) ? WAR.cops : 0) + eventExtraCops(sim, district);
/** Too hot to walk away from: somebody is shooting at the player, or a gang has just fallen. */
export const atWar = (sim: Sim) => !!warNow(sim) && (jumpy(sim) || sim.state.x.rivals.outfits.some(o => !o.gone && o.war > 0));

// ---------- the start ----------
/** The gangs whose boss still stands against the player. In the full Grow house story the boss the agents want has to fall. */
export function standing(sim: Sim): Gang[] {
  const run = sim.state.x.scenario, must = (run.mustFall ?? (run.length === 'full' ? run.target : undefined)) as Gang | undefined;
  return GANGS.filter(g => !beaten(sim, g) || (g === must && !finished(sim, g) && !vassal(sim, g)));
}
function note(sim: Sim, w: War, text: string, tone: 'good' | 'bad' | 'info' = 'info') { w.log.unshift(`Day ${sim.state.day - w.since + 1}: ${text}`); w.log.length = Math.min(w.log.length, 8); sim.say(text, tone); sim.report(text); }
/** Begins it, once. A city only has one. */
export function begin(sim: Sim, why: string): War | null {
  const x = of(sim); if (x.now) return x.now; if (x.over) return null;
  const w: War = x.now = { since: sim.state.day, crew: -1, target: 0, crates: 0, help: 0, helped: -1, flash: null, fought: [], freed: [], jumpy: 0, log: [] };
  sim.bump('cityWars'); note(sim, w, `${why}. Every boss in town is deciding what you are`, 'bad');
  return w;
}
/** A blow against a gang. Enough of one and the war is on. */
export function onDeed(sim: Sim, g: Gang, is: Deed) {
  if (warNow(sim) || aftermath(sim)) return;
  if (is === 'killed' && (mindOf(sim, g).blows.killed ?? 0) < WAR.blood) return;
  begin(sim, `You went after ${low(sim, g)}`);
}
/** A gang has fallen, or has started working for the player. */
export function fallen(sim: Sim, g: Gang, shops: number[]) {
  const w = begin(sim, `You broke ${low(sim, g)}`); if (!w) return;
  w.freed.push(...shops); w.jumpy = sim.now() + WAR.jumpy * 24;
  if (w.target === g) callOff(sim);
  if (w.flash?.gang === g) w.flash = null;
  pressFile(sim, Math.min(100, sim.state.x.feds.file + WAR.pressed), `What happened to ${low(sim, g)}`);
  note(sim, w, `${the(sim, g)} ${vassal(sim, g) ? 'answer to you now' : 'are finished'}. The streets are jumpy, and the federal agents noticed`, 'good');
}

// ---------- a crew of the player's ----------
export interface Force { c: CornerCrew; r: Rise }
const crewOf = (sim: Sim, corner: number) => backed(sim).find(q => q.c.corner === corner);
/** The small gangs the player raised who would go out for them, the best armed first. */
export const forces = (sim: Sim): Force[] => backed(sim).filter(({ c, r }) => !c.hustle && r.stage === 2 && r.standing === 'with').sort((a, b) => b.r.shape.muscle - a.r.shape.muscle);
export const pushing = (sim: Sim): (Force & { w: War; g: Gang }) | null => { const w = warNow(sim), q = w && w.target ? crewOf(sim, w.crew) : undefined; return w && q && q.r.standing === 'with' ? { w, ...q, g: w.target as Gang } : null; };
/** Sets the player's small gang on a gang, to take its shops day by day. */
export function sendCrew(sim: Sim, g: Gang): Result {
  const f = forces(sim)[0], o = outfitOf(sim, g); if (!f) return no('Only a small gang you raised can take on a gang.'); if (o.gone || vassal(sim, g)) return no('There is nobody to go after.');
  if (dealWith(sim, g, 'peace') || dealWith(sim, g, 'pact') || dealWith(sim, g, 'turf')) return no('You have a deal with them.'); if (aftermath(sim)) return no('This city has had its war.');
  const w = begin(sim, `${cap(called(sim, f.c))} are going after ${low(sim, g)}`)!; callOff(sim);
  w.crew = f.c.corner; w.target = g; f.r.war = true; f.r.trouble = null; f.r.offer = null; startWar(sim, g, `${the(sim, g)} are coming for you and ${called(sim, f.c)}`); remember(sim, g, 'sent');
  flashpoint(sim, w); return ok(`${cap(called(sim, f.c))} go after ${low(sim, g)}.`);
}
export function callOff(sim: Sim): Result {
  const w = warNow(sim); if (!w?.target) return no('Nobody is out.'); const r = sim.state.x.rise.crews[w.crew]; if (r) delete r.war;
  w.crew = -1; w.target = 0; w.flash = null; w.help = 0; return ok('They come home.');
}
export function buyGuns(sim: Sim): Result {
  const x = pushing(sim); if (!x) return no('Your people are not out.'); if (x.w.crates >= WAR.crates) return no('They have all the guns they have hands for.'); if (sim.state.dirty < WAR.crate) return no(`You need ${money(WAR.crate)}.`);
  sim.state.dirty -= WAR.crate; sim.bump('cityBacked'); x.w.crates++; x.r.shape.muscle = Math.min(100, x.r.shape.muscle + 6); x.r.care = Math.min(10, x.r.care + 2); like(x.r, 2); return ok('A crate goes round the back. Nobody counts what is in it.');
}
export function sendMen(sim: Sim): Result {
  const x = pushing(sim); if (!x) return no('Your people are not out.'); if (x.w.helped === sim.state.day) return no('They went today.'); const l = guardsFree(sim).slice(0, 2); if (!l.length) return no('You have no guard free and on their feet.');
  sim.bump('cityBacked'); x.w.helped = sim.state.day; x.w.help = l.reduce((n, p) => n + sim.bend('fight', p), 0); like(x.r, 3); fought(sim, l, sim.rng.chance(odds(sim)), called(sim, x.c)); return ok(`${l[0].first}${l[1] ? ` and ${l[1].first}` : ''} go to stand with them for the next fight.`);
}
const theirs = (sim: Sim, o: Outfit) => o.members.length * 0.45 + shopsOf(sim, o.gang).length * 0.25 + 1;
/** Odds that the crew comes out ahead in the next day's fighting. */
export function odds(sim: Sim): number {
  const x = pushing(sim); if (!x) return 0;
  const ours = x.r.stage + turfOf(sim, x.c).length * 0.5 + x.r.shape.muscle / 25 + x.w.crates * 0.8 + x.w.help * 0.7 + GANGS.filter(g => g !== x.g && dealWith(sim, g, 'pact')?.against === x.g).length * 1.5;
  return clamp(ours / (ours + theirs(sim, outfitOf(sim, x.g))), 0.15, 0.85);
}

// ---------- making peace with one that is shooting ----------
export function buyoffPrice(sim: Sim, g: Gang) {
  const o = outfitOf(sim, g);
  return Math.round((WAR.buyoff * TEMPERS[o.temper].price * (1 + o.members.length / 8) * clamp(1 - o.score / 120, 0.5, 1.5)) / 50) * 50;
}
/** Cash for their word to stay out of it. It is an ordinary peace, so breaking it brings them back. */
export function buyOff(sim: Sim, g: Gang): Result {
  if (!outfitOf(sim, g).war) return no('They are not at war with you.'); const n = buyoffPrice(sim, g);
  if (sim.state.x.rivals.word < RIVALS.worthless) return no('"Your word is worth nothing, and so is your money."'); if (sim.state.dirty < n) return no(`They want ${money(n)}.`);
  sim.state.dirty -= n; sim.state.gangCash[g] += n; seal(sim, g, 'peace', 0); if (warNow(sim)?.target === g) callOff(sim); return ok('"It was never worth this anyway."');
}
/** A sit-down with their boss, to talk peace at the table. In a war the boss takes the call. */
export function parley(sim: Sim, g: Gang): Result { return outfitOf(sim, g).war ? askTalk(sim, g) : no('They are not at war with you.'); }

// ---------- the fighting ----------
const shut = (sim: Sim, b: Biz, days: number) => { b.closedUntil = Math.max(b.closedUntil, sim.now() + days * 24); };
function scar(w: War, corner: number) { if (!w.fought.includes(corner)) w.fought.push(corner); }
/** One of their shops is wrecked and goes free. The crew moves onto its corner if nobody else is on it. */
function takeFrom(sim: Sim, w: War, c: CornerCrew, r: Rise, o: Outfit): string | null {
  const at = sim.city.corners[c.corner], d = (b: Biz) => { const q = sim.city.corners[sim.lot(b).corner]; return dist2(q.x, q.z, at.x, at.z); };
  const b = shopsOf(sim, o.gang).sort((a, b) => d(a) - d(b))[0]; if (!b) return null;
  const q = sim.lot(b).corner; b.faction = -1; b.status = 'free'; b.protect = false; shut(sim, b, 1); sim.state.influence[q][o.gang] *= 0.2; posts(sim, o); scar(w, q);
  if (!crewAt(sim, q) && !pitchAt(sim, q) && sim.city.corners[q].adj.length && r.more.length < 8) r.more.push(q);
  return sim.lotName(b.lot);
}
/** The crew gives up the last corner it took, and they move in. */
function loseTo(sim: Sim, w: War, r: Rise, g: Gang): string | null {
  const q = r.more.pop(); if (q === undefined) return null; sim.state.influence[q][g] += 8; scar(w, q); return sim.city.corners[q].name;
}
/** Where the two sides meet today. The player can go there and fight. */
function flashpoint(sim: Sim, w: War) {
  const x = pushing(sim); w.flash = null; if (!x) return;
  const corners = turfOf(sim, x.c), corner = corners[sim.state.day % corners.length];
  const lot = sim.state.biz.find(b => b.lot < 1000 && sim.lot(b).corner === corner && !sim.lot(b).slant)?.lot ?? x.c.lot;
  w.flash = { corner, lot, gang: x.g, until: sim.now() + 20, done: false };
}
/** The player cleared the flashpoint: a shop of theirs goes. */
export function flashWon(sim: Sim) {
  const x = pushing(sim), f = x?.w.flash; if (!x || !f || f.done) return;
  f.done = true; sim.bump('cityFlash'); like(x.r, 5); scar(x.w, f.corner); const got = takeFrom(sim, x.w, x.c, x.r, outfitOf(sim, f.gang));
  note(sim, x.w, `You held ${sim.city.corners[f.corner].name} against ${low(sim, f.gang)}${got ? `, and they lost ${got}` : ''}`, 'good');
}
function fight(sim: Sim) {
  const x = pushing(sim); if (!x) return; const { w, c, r, g } = x, foe = outfitOf(sim, g);
  if (sim.rng.chance(odds(sim))) {
    like(r, 3); const got = takeFrom(sim, w, c, r, foe);
    // With no shops left, their people start going.
    const m = !got && foe.members.find(q => !q.boss); if (m) { foe.members = foe.members.filter(q => q !== m); sim.state.people[m.who].job = 'gone'; }
    note(sim, w, got ? `${cap(called(sim, c))} drove ${low(sim, g)} out of ${got}` : `${cap(called(sim, c))} ran another of ${low(sim, g)} out of town`, 'good');
  } else {
    like(r, -6); w.crates = Math.max(0, w.crates - 1); const lost = loseTo(sim, w, r, g);
    note(sim, w, lost ? `${the(sim, g)} took ${lost} from ${called(sim, c)}` : `${the(sim, g)} hit ${called(sim, c)} hard`, 'bad');
  }
  w.help = 0;
}
function day(sim: Sim) {
  const w = warNow(sim); if (!w) return; const s = sim.state;
  if (w.target && !pushing(sim)) { note(sim, w, 'Your people are not going out any more', 'bad'); callOff(sim); }
  fight(sim);
  if (jumpy(sim)) for (let d = 0; d < s.heat.length; d++) s.heat[d] = Math.min(100, s.heat[d] + WAR.heat);
  check(sim); if (of(sim).now) flashpoint(sim, w);
}
function hour(sim: Sim) {
  if (windowOpen(sim) && sim.now() >= aftermath(sim)!.due) due(sim);
  const w = warNow(sim); if (!w) return;
  if (w.flash && !w.flash.done && sim.now() >= w.flash.until) w.flash = null;
  if (w.target && (outfitOf(sim, w.target).gone || dealWith(sim, w.target, 'peace') || dealWith(sim, w.target, 'pact'))) callOff(sim);
  check(sim);
}

// ---------- how it ends ----------
function check(sim: Sim) {
  if (!warNow(sim) || standing(sim).length) return;
  const blood = GANGS.some(g => finished(sim, g) || vassal(sim, g));
  finish(sim, blood ? 'won' : 'settled', blood ? 'No boss left will stand against you' : 'Every boss stands with you');
}
/** The player has been taken away with the war still being fought, and that loses it. */
export function takenFromWar(sim: Sim) { finish(sim, 'lost', 'You were taken away in the middle of it', true); }
function finish(sim: Sim, outcome: Outcome, why: string, gone = false) {
  const x = of(sim), w = x.now; if (!w) return;
  const s = sim.state, crew = pushing(sim); callOff(sim); x.now = null;
  let text: string;
  if (outcome === 'won') {
    const R = WAR.reward; let cash = R.cash, mine = 0;
    for (const g of GANGS) if (vassal(sim, g)) { const n = Math.round(s.gangCash[g] * R.share); s.gangCash[g] -= n; cash += n; }
    for (const lot of w.freed) { const b = sim.bizAt(lot); if (mine < R.shops && b && b.faction === -1 && b.status === 'free' && b.owner >= 0) { sim.signOver(b, 'front'); mine++; } }
    s.dirty += cash; sim.bump('earned', cash);
    text = `The city is yours. ${why}, and you took ${money(cash)}${mine ? ` and ${mine} ${mine === 1 ? 'shop' : 'shops'}` : ''}`;
  } else if (outcome === 'lost') {
    const foes = sim.state.x.rivals.outfits.filter(o => !o.gone && !vassal(sim, o.gang)), top = foes.sort((a, b) => theirs(sim, b) - theirs(sim, a))[0], taken = Math.round(s.dirty * WAR.spoils); s.dirty -= taken;
    if (top) {
      const g = top.gang; if (crew) { for (const q of turfOf(sim, crew.c)) { scar(w, q); s.influence[q][g] += 10; } crew.r.more = []; }
      const front = s.biz.find(b => b.faction === 0 && b.status === 'front'); if (front) { front.faction = g; front.status = 'gang'; scar(w, sim.lot(front).corner); }
      posts(sim, top);
    }
    text = `The war is lost. ${why}${taken ? `, and ${money(taken)} of your cash went with it` : ''}`;
  } else text = `The war ended without a fight left in it. ${why}`;
  for (const o of s.x.rivals.outfits) if (!o.gone) { o.war = 0; o.score = 0; s.hostility[o.gang] = Math.min(s.hostility[o.gang], 30); }
  // The corners that saw the fighting are left with boarded windows and bills, and heal like any other.
  for (const q of w.fought) s.x.corners.moods[q] = { relaxed: 0, trendy: 0, rough: outcome === 'lost' ? 100 : Math.max(CORNERS.shows + 20, 70) };
  x.over = { outcome, day: s.day, due: sim.now() + WAR.window * 24, closed: false, text };
  sim.bump(`cityWar:${outcome}`); sim.report(text); sim.say(text, outcome === 'lost' ? 'bad' : 'good');
  // Somebody already on the way to prison has no days left to get the file down.
  if (gone) return;
  const feds = s.x.feds; feds.hold = 'window'; pressFile(sim, WAR.top, 'The war for the city. You are at the top of their list'); if (!feds.indicted) feds.file = WAR.top;
  sim.say(`You are at the top of the federal list. You have ${WAR.window} days to get the file under ${WAR.warrant}, or there is a warrant`, 'bad');
}
/** Up to 0.78 the player started the war from the phone, against gangs that picked sides, for a week at most. */
function ready(sim: Sim) {
  const w = of(sim).now as (War & { sides?: Partial<Record<Gang, string>>; by?: string; score?: number; ask?: unknown; asked?: number; named?: boolean; seen?: unknown }) | null;
  if (!w?.sides) return;
  w.freed = []; w.jumpy = 0; delete w.sides; delete w.by; delete w.score; delete w.ask; delete w.asked; delete w.named; delete w.seen;
  if (sim.state.x.feds.hold === 'war') delete sim.state.x.feds.hold;
  if (w.target && outfitOf(sim, w.target).gone) callOff(sim);
}

export const war: Feature<Wars> = { fresh: (): Wars => ({ now: null, over: null }), ready, day, hour };
