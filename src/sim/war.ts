import { clamp, dist2 } from '../core/rng';
import { money } from '../core/money';
import { CORNERS, pitchAt } from './corners';
import { fought } from './crew';
import { RIVALS, type Gang } from './data';
import type { Feature } from './features';
import { pressFile } from './feds';
import { TEMPERS, askTalk, crewAt, dealWith, low, outfitOf, posts, seal, shopsOf, startWar, the, type CornerCrew, type Outfit } from './rivals';
import { backed, bossOfCrew, called, like, shapeOf, turfOf, type Rise } from './rise';
import type { Biz, Result, Sim } from './sim';
import { TURNING, guardsFree, turn } from './turning';

/**
 * The war for the city, the street endgame. A crew the player raised into a strong small gang can take on every other gang.
 * The player starts it, or has the crew start it and only advises. Once it starts there is no going back. It is won, lost or
 * settled within a week, and then the player is at the top of the federal list with a few days to act.
 */
export type By = 'you' | 'crew';
export type Side = 'with' | 'against' | 'out';
export type Outcome = 'won' | 'lost' | 'settled';
export const WAR = {
  /** What a small gang needs before it can go to war: corners, muscle and loyalty. To start one themselves they need to think more of the player. */ corners: 3, muscle: 30, loyalty: 60, keen: 65,
  /** The most days it runs, and the score that wins or loses it outright. Past the last day, `edge` either way decides it. */ days: 7, win: 60, edge: 25,
  /** Score for a day's fighting, for a flashpoint, and for each of theirs the player puts down, shop taken or safehouse emptied. */ clash: 14, flash: 10, fallen: 4, takeover: 12, lair: 20,
  /** Shops close from this hour until the morning. */ shut: 19, open: 8, /** Officers more in the street, and heat added to every district each morning. */ cops: 3, heat: 8,
  /** A crate of guns for the crew, the most that helps, and what buying a gang off starts at. */ crate: 800, crates: 4, buyoff: 3000,
  /** What a crew asks for when it runs the war, and how often. */ chest: 600, every: 2,
  /** The federal file when the player runs it, when a crew does, what each day adds to that, and the day their name comes out. */ named: 55, quiet: 30, creeps: 4, exposed: 3,
  /** Where the file stands once it is over, the days before they ask for a warrant, and what the file must still be for a judge to sign it. */ top: 96, window: 4, warrant: 90,
  /** What winning pays, the share of the beaten gangs' savings, and how many of their shops become the player's. */
  reward: { you: { cash: 8000, share: 0.6, shops: 3 }, crew: { cash: 3000, share: 0.3, shops: 1 } },
  /** Share of the cash on the player that goes when it is lost. */ spoils: { you: 0.3, crew: 0.15 },
  /** Days a beaten gang's other shops stay boarded up. */ boarded: 3,
};
export interface Flash { corner: number; lot: number; gang: Gang; until: number; done: boolean }
export interface War {
  by: By; /** The crew's own corner. */ crew: number; since: number; /** How each gang stands, by number. */ sides: Partial<Record<Gang, Side>>; /** Above zero is good for the player's side. */ score: number;
  /** Who the next fight is against. */ target: Gang; crates: number; /** What the guards sent today add, and the day they went. */ help: number; helped: number;
  flash: Flash | null; /** Money the crew is asking for, and until when. */ ask: { until: number } | null; asked: number; /** The federal agents have the player's name. */ named: boolean;
  /** Corners fought over, which look it for a while after. */ fought: number[]; /** What the player had done before it began, to count only what they do now. */ seen: { fallen: number; takeovers: number; lairs: number };
  log: string[];
}
export interface Aftermath { outcome: Outcome; by: By; day: number; /** The hour the agents go for a warrant, unless a way out was taken first. */ due: number; closed: boolean; text: string }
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
/** Shops shut early while the war is on. */
export const curfew = (sim: Sim) => !!warNow(sim) && (sim.state.hour >= WAR.shut || sim.state.hour < WAR.open);
/** Officers more in the street while the war is on. */
export const extraCops = (sim: Sim) => (warNow(sim) ? WAR.cops : 0);

// ---------- who can start it ----------
export interface Force { c: CornerCrew; r: Rise; /** What is still missing. */ needs: string[] }
const crewOf = (sim: Sim, corner: number) => backed(sim).find(q => q.c.corner === corner);
/** The small gangs the player raised, the readiest first. */
export function forces(sim: Sim): Force[] {
  return backed(sim).filter(({ c, r }) => !c.hustle && r.stage === 2 && r.standing === 'with').map(({ c, r }) => ({ c, r, needs: [
    ...(turfOf(sim, c).length < WAR.corners ? [`${WAR.corners} corners`] : []), ...(r.shape.muscle < WAR.muscle ? ['guns and bats from you'] : []), ...(r.loyalty < WAR.loyalty ? ['more loyalty'] : []),
  ] })).sort((a, b) => a.needs.length - b.needs.length || b.r.shape.muscle - a.r.shape.muscle);
}
const living = (sim: Sim) => sim.state.x.rivals.outfits.filter(o => !o.gone);
/** Why this crew can't go to war now, or null. */
export function barred(sim: Sim, c: CornerCrew, by: By): string | null {
  const x = of(sim), f = forces(sim).find(q => q.c === c);
  if (x.now) return 'The war is already on.'; if (x.over) return 'This city has had its war.';
  if (!f) return 'Only a small gang you raised can take on the city.'; if (f.needs.length) return `They need ${f.needs.join(' and ')} first.`;
  if (by === 'crew' && f.r.loyalty < WAR.keen) return 'They would not start this on your word. They need to think more of you.';
  if (f.r.sign) return 'Not while things are wrong between you.';
  if (!living(sim).some(o => !dealWith(sim, o.gang, 'peace') && !dealWith(sim, o.gang, 'pact') && !dealWith(sim, o.gang, 'turf'))) return 'Every gang left has a deal with you. Somebody has to be against you.';
  return null;
}
/** Gangs with a deal stand by it. Of the rest, the angriest is always against, and the others make up their own minds. */
function sides(sim: Sim): Partial<Record<Gang, Side>> {
  const out: Partial<Record<Gang, Side>> = {}, free: Outfit[] = [];
  for (const o of living(sim)) { if (dealWith(sim, o.gang, 'pact')) out[o.gang] = 'with'; else if (dealWith(sim, o.gang, 'peace') || dealWith(sim, o.gang, 'turf')) out[o.gang] = 'out'; else free.push(o); }
  const h = sim.state.hostility; free.sort((a, b) => h[b.gang] - h[a.gang] || shopsOf(sim, b.gang).length - shopsOf(sim, a.gang).length);
  free.forEach((o, i) => { out[o.gang] = !i || h[o.gang] > 35 || sim.rng.chance(0.55) ? 'against' : 'out'; });
  return out;
}
const list = (sim: Sim, w: War, side: Side) => living(sim).filter(o => w.sides[o.gang] === side);
export const enemies = (sim: Sim) => { const w = warNow(sim); return w ? list(sim, w, 'against') : []; };
function note(sim: Sim, w: War, text: string, tone: 'good' | 'bad' | 'info' = 'info') { w.log.unshift(`Day ${sim.state.day - w.since + 1}: ${text}`); w.log.length = Math.min(w.log.length, 8); sim.say(text, tone); sim.report(text); }

export function begin(sim: Sim, c: CornerCrew, by: By): Result {
  const why = barred(sim, c, by); if (why) return no(why);
  const r = crewOf(sim, c.corner)!.r, s = sim.state, side = sides(sim), stats = s.stats;
  const w: War = { by, crew: c.corner, since: s.day, sides: side, score: 0, target: 1, crates: 0, help: 0, helped: -1, flash: null, ask: null, asked: s.day, named: by === 'you', fought: [], seen: { fallen: stats.fallen ?? 0, takeovers: stats.takeovers ?? 0, lairs: stats.lairs ?? 0 }, log: [] };
  of(sim).now = w; s.x.feds.hold = 'war'; r.war = true; r.trouble = null; r.offer = null; sim.bump('cityWars');
  w.target = strongest(sim, w)!.gang;
  if (by === 'you') { for (const o of list(sim, w, 'against')) startWar(sim, o.gang, `${the(sim, o.gang)} are coming for you and ${called(sim, c)}`); pressFile(sim, WAR.named, 'You started a war for the city, under your own name'); }
  else pressFile(sim, WAR.quiet, `Talk that somebody is behind ${called(sim, c)}`);
  const names = (k: Side) => list(sim, w, k).map(o => low(sim, o.gang)).join(' and ');
  note(sim, w, `War for the city: ${called(sim, c)} against ${names('against')}${names('with') ? `, with ${names('with')} beside them` : ''}`, 'bad');
  flashpoint(sim, w);
  return ok(by === 'you' ? '"Then we do it now." There is no going back.' : `"We've been waiting for you to say it." ${bossOfCrew(sim, c).first} runs it from here.`);
}

// ---------- strength and odds ----------
const theirs = (sim: Sim, o: Outfit) => o.members.length * 0.45 + shopsOf(sim, o.gang).length * 0.25 + 1;
const strongest = (sim: Sim, w: War) => list(sim, w, 'against').sort((a, b) => theirs(sim, b) - theirs(sim, a))[0];
/** Odds that the next day's fighting goes the player's way. */
export function odds(sim: Sim): number {
  const w = warNow(sim), q = w && crewOf(sim, w.crew); if (!w || !q) return 0;
  const ours = q.r.stage + turfOf(sim, q.c).length * 0.5 + q.r.shape.muscle / 25 + w.crates * 0.8 + w.help * 0.7 + list(sim, w, 'with').length * 1.5 + (w.by === 'you' ? 0.5 : 0);
  const them = list(sim, w, 'against').map(o => theirs(sim, o)).sort((a, b) => b - a).reduce((n, v, i) => n + (i ? v * 0.4 : v), 0);
  return clamp(ours / (ours + them), 0.15, 0.85);
}

// ---------- territory ----------
const shut = (sim: Sim, b: Biz, days: number) => { b.closedUntil = Math.max(b.closedUntil, sim.now() + days * 24); };
function scar(sim: Sim, w: War, corner: number) { if (!w.fought.includes(corner)) w.fought.push(corner); }
/** One of their shops is wrecked and goes free. The crew moves onto its corner if nobody else is on it. */
function takeFrom(sim: Sim, w: War, c: CornerCrew, r: Rise, o: Outfit): string | null {
  const at = sim.city.corners[c.corner], d = (b: Biz) => { const q = sim.city.corners[sim.lot(b).corner]; return dist2(q.x, q.z, at.x, at.z); };
  const b = shopsOf(sim, o.gang).sort((a, b) => d(a) - d(b))[0]; if (!b) return null;
  const q = sim.lot(b).corner; b.faction = -1; b.status = 'free'; b.protect = false; shut(sim, b, 1); sim.state.influence[q][o.gang] *= 0.2; posts(sim, o); scar(sim, w, q);
  if (!crewAt(sim, q) && !pitchAt(sim, q) && sim.city.corners[q].adj.length && r.more.length < 8) r.more.push(q);
  return sim.lotName(b.lot);
}
/** The crew gives up the last corner it took, and they move in. */
function loseTo(sim: Sim, w: War, r: Rise, g: Gang): string | null {
  const q = r.more.pop(); if (q === undefined) return null; sim.state.influence[q][g] += 8; scar(sim, w, q); return sim.city.corners[q].name;
}

// ---------- flashpoints ----------
/** Where the two sides meet today. The player can go there and fight. */
function flashpoint(sim: Sim, w: War) {
  const q = crewOf(sim, w.crew), o = list(sim, w, 'against').find(o => o.gang === w.target) ?? strongest(sim, w); w.flash = null; if (!q || !o) return;
  const corners = turfOf(sim, q.c), corner = corners[sim.state.day % corners.length];
  const lot = sim.state.biz.find(b => b.lot < 1000 && sim.lot(b).corner === corner && !sim.lot(b).slant)?.lot ?? q.c.lot;
  w.flash = { corner, lot, gang: o.gang, until: sim.now() + 20, done: false };
}
/** The player cleared the flashpoint. */
export function flashWon(sim: Sim) {
  const w = warNow(sim), f = w?.flash, q = w && crewOf(sim, w.crew); if (!w || !f || !q || f.done) return;
  f.done = true; sim.bump('cityFlash'); w.score += WAR.flash; like(q.r, 5); scar(sim, w, f.corner); note(sim, w, `You held ${sim.city.corners[f.corner].name} against ${low(sim, f.gang)}`, 'good'); check(sim);
}

// ---------- what the player can do ----------
const running = (sim: Sim) => { const w = warNow(sim), q = w && crewOf(sim, w.crew); return w && q ? { w, ...q } : null; };
export function pickTarget(sim: Sim, g: Gang): Result {
  const x = running(sim); if (!x) return no('There is no war.'); if (x.w.by !== 'you') return no('They pick their own fights.'); if (x.w.sides[g] !== 'against') return no('They are not against you.');
  x.w.target = g; return ok(`${cap(called(sim, x.c))} go for ${low(sim, g)} next.`);
}
export function buyGuns(sim: Sim): Result {
  const x = running(sim); if (!x) return no('There is no war.'); if (x.w.crates >= WAR.crates) return no('They have all the guns they have hands for.'); if (sim.state.dirty < WAR.crate) return no(`You need ${money(WAR.crate)}.`);
  sim.state.dirty -= WAR.crate; sim.bump('cityBacked'); x.w.crates++; x.r.shape.muscle = Math.min(100, x.r.shape.muscle + 6); x.r.care = Math.min(10, x.r.care + 2); like(x.r, 2); return ok('A crate goes round the back. Nobody counts what is in it.');
}
export function sendMen(sim: Sim): Result {
  const x = running(sim); if (!x) return no('There is no war.'); if (x.w.helped === sim.state.day) return no('They went today.'); const l = guardsFree(sim).slice(0, 2); if (!l.length) return no('You have no guard free and on their feet.');
  sim.bump('cityBacked'); x.w.helped = sim.state.day; x.w.help = l.reduce((n, p) => n + sim.bend('fight', p), 0); like(x.r, 3); fought(sim, l, sim.rng.chance(odds(sim)), called(sim, x.c)); return ok(`${l[0].first}${l[1] ? ` and ${l[1].first}` : ''} go to stand with them for the next fight.`);
}
export function payChest(sim: Sim): Result {
  const x = running(sim); if (!x?.w.ask) return no('Nobody is asking.'); if (sim.state.dirty < WAR.chest) return no(`You need ${money(WAR.chest)}.`);
  sim.state.dirty -= WAR.chest; x.w.ask = null; x.w.crates = Math.min(WAR.crates, x.w.crates + 1); x.r.care = Math.min(10, x.r.care + 2); like(x.r, 6); return ok('"Good. We can hold another night."');
}
export function buyoffPrice(sim: Sim, g: Gang) {
  const o = outfitOf(sim, g), score = warNow(sim)?.score ?? 0;
  return Math.round((WAR.buyoff * TEMPERS[o.temper].price * (1 + o.members.length / 8) * clamp(1 - score / 120, 0.5, 1.5)) / 50) * 50;
}
/** Cash for their word to stay out of it. It is an ordinary peace, so breaking it brings them back. */
export function buyOff(sim: Sim, g: Gang): Result {
  const x = running(sim); if (!x || x.w.sides[g] !== 'against') return no('They are not against you.'); const n = buyoffPrice(sim, g);
  if (sim.state.x.rivals.word < RIVALS.worthless) return no('"Your word is worth nothing, and so is your money."'); if (sim.state.dirty < n) return no(`They want ${money(n)}.`);
  sim.state.dirty -= n; sim.state.gangCash[g] += n; seal(sim, g, 'peace', 0); stepOut(sim, x.w, g, 'took your money and pulled out'); if (x.w.by === 'crew') like(x.r, -4); check(sim); return ok('"It was never our fight anyway."');
}
/** A sit-down with their boss, to talk peace at the table the usual way. In a war the boss takes the call. */
export function parley(sim: Sim, g: Gang): Result {
  const x = running(sim); if (!x || x.w.sides[g] !== 'against') return no('They are not against you.'); return askTalk(sim, g);
}
function stepOut(sim: Sim, w: War, g: Gang, how: string) {
  w.sides[g] = 'out'; note(sim, w, `${the(sim, g)} ${how}`, 'good'); const next = strongest(sim, w); if (next && w.target === g) w.target = next.gang; if (w.flash?.gang === g) w.flash = null;
}

// ---------- how it goes ----------
function fight(sim: Sim, w: War, c: CornerCrew, r: Rise) {
  const o = list(sim, w, 'against').find(o => o.gang === w.target) ?? strongest(sim, w); if (!o) return;
  if (w.by === 'crew') {
    // Their war, their choices. They go for whoever looks weakest, and do as they were advised if they happen to agree.
    const soft = list(sim, w, 'against').sort((a, b) => theirs(sim, a) - theirs(sim, b))[0]; w.target = soft.gang;
    if (!r.plan) r.plan = { is: sim.rng.chance(shapeOf(r) === 'muscle' ? 0.65 : 0.4) ? 'push' : 'low', until: sim.now() + 24 };
  }
  const foe = outfitOf(sim, w.target), swing = WAR.clash * (r.plan?.is === 'push' ? 1.35 : r.plan?.is === 'low' ? 0.7 : 1);
  if (sim.rng.chance(odds(sim))) {
    w.score += swing; like(r, 3); const got = takeFrom(sim, w, c, r, foe);
    note(sim, w, got ? `${cap(called(sim, c))} drove ${low(sim, foe.gang)} out of ${got}` : `${cap(called(sim, c))} came out ahead of ${low(sim, foe.gang)}`, 'good');
  } else {
    w.score -= swing; like(r, -6); w.crates = Math.max(0, w.crates - 1); const lost = loseTo(sim, w, r, foe.gang);
    note(sim, w, lost ? `${the(sim, foe.gang)} took ${lost} from ${called(sim, c)}` : `${the(sim, foe.gang)} hit ${called(sim, c)} hard`, 'bad');
  }
  w.help = 0;
}
function day(sim: Sim) {
  const x = of(sim), w = x.now; if (!w) return; const q = crewOf(sim, w.crew); if (!q) { finish(sim, 'lost', 'There is nobody left to fight it'); return; }
  const { c, r } = q, s = sim.state, n = s.day - w.since;
  if (w.ask && sim.now() >= w.ask.until) { w.ask = null; like(r, -8); note(sim, w, `You left ${called(sim, c)} short of money`, 'bad'); }
  fight(sim, w, c, r); like(r, w.by === 'crew' ? -2 : -1);
  for (let d = 0; d < s.heat.length; d++) s.heat[d] = Math.min(100, s.heat[d] + WAR.heat);
  // A war tries people. The same rules as ever decide whether they turn, only there is no time for signs.
  if (r.loyalty < TURNING.signs[2] || (w.by === 'crew' && r.loyalty < TURNING.signs[1] && w.score < 0 && sim.rng.chance(0.35))) { turn(sim, c, r); finish(sim, 'lost', `${cap(called(sim, c))} turned on you in the middle of it`); return; }
  if (w.by === 'crew') {
    if (!w.named && n >= WAR.exposed) { w.named = true; pressFile(sim, WAR.named, `Your name, as the money behind ${called(sim, c)}`); for (const o of list(sim, w, 'against')) startWar(sim, o.gang, `${the(sim, o.gang)} found out you are behind ${called(sim, c)}`); note(sim, w, 'Your name is out. The federal agents and the other side have it', 'bad'); }
    else if (!w.named) pressFile(sim, Math.min(WAR.named, s.x.feds.file + WAR.creeps));
    if (!w.ask && s.day - w.asked >= WAR.every) { w.ask = { until: sim.now() + 24 }; w.asked = s.day; sim.say(`${bossOfCrew(sim, c).first} wants ${money(WAR.chest)} for the war. See Rivals on your phone`, 'info'); }
  }
  // Their price for peace follows how the war goes.
  for (const o of list(sim, w, 'against')) o.score = clamp(w.score * 0.6, -30, 60);
  check(sim); if (x.now) flashpoint(sim, w);
}
/** What the player does in person counts, and a peace agreed at a table takes a gang out of it. */
function hour(sim: Sim) {
  if (windowOpen(sim) && sim.now() >= aftermath(sim)!.due) due(sim);
  const w = warNow(sim); if (!w) return; const stats = sim.state.stats;
  for (const [k, each] of [['fallen', WAR.fallen], ['takeovers', WAR.takeover], ['lairs', WAR.lair]] as const) { const now = stats[k] ?? 0; if (now > w.seen[k]) { w.score += (now - w.seen[k]) * each; w.seen[k] = now; } }
  for (const o of list(sim, w, 'against')) if (dealWith(sim, o.gang, 'peace') || dealWith(sim, o.gang, 'pact')) stepOut(sim, w, o.gang, 'made peace with you');
  if (w.flash && !w.flash.done && sim.now() >= w.flash.until) w.flash = null;
  check(sim);
}

// ---------- how it ends ----------
function check(sim: Sim) {
  const w = warNow(sim); if (!w) return; const q = crewOf(sim, w.crew);
  if (!q || q.r.standing !== 'with') return finish(sim, 'lost', 'The crew you were fighting it with is gone');
  const left = list(sim, w, 'against'), broken = Object.entries(w.sides).some(([g, side]) => side === 'against' && outfitOf(sim, +g as Gang).gone);
  if (!left.length) return finish(sim, broken || w.score >= WAR.edge ? 'won' : 'settled', 'Nobody is left who wants to fight');
  if (w.score >= WAR.win) return finish(sim, 'won', 'The other side has had enough');
  if (w.score <= -WAR.win) return finish(sim, 'lost', `${cap(called(sim, q.c))} are broken`);
  if (sim.state.day - w.since >= WAR.days) return finish(sim, w.score >= WAR.edge ? 'won' : w.score <= -WAR.edge ? 'lost' : 'settled', 'After a week nobody can keep it up');
}
/** The player has been taken away with the war still being fought, and that loses it. */
export function takenFromWar(sim: Sim) { finish(sim, 'lost', 'You were taken away in the middle of it', true); }
function finish(sim: Sim, outcome: Outcome, why: string, gone = false) {
  const x = of(sim), w = x.now; if (!w) return; x.now = null;
  const s = sim.state, c = s.x.rivals.crews.find(q => q.corner === w.crew)!, r = s.x.rise.crews[w.crew]; delete r.war;
  const foes = living(sim).filter(o => w.sides[o.gang] === 'against'), who = called(sim, c);
  let text: string;
  if (outcome === 'won') {
    const R = WAR.reward[w.by], at = sim.city.corners[c.corner]; let cash = R.cash, mine = 0;
    for (const g of Object.keys(w.sides) as unknown as Gang[]) if (w.sides[g] === 'against') { const n = Math.round(s.gangCash[g] * R.share); s.gangCash[g] -= n; cash += n; }
    // Their shops go to the player or are left boarded up. One beside a gang the player keeps away from is left alone.
    const near = (b: Biz) => { const q = sim.city.corners[sim.lot(b).corner]; return dist2(q.x, q.z, at.x, at.z); };
    for (const o of foes) {
      for (const b of shopsOf(sim, o.gang).sort((a, b) => near(a) - near(b))) {
        const q = sim.lot(b).corner; scar(sim, w, q); s.influence[q][o.gang] *= 0.1; b.protect = false;
        if (mine < R.shops && !living(sim).some(k => k.gang !== o.gang && dealWith(sim, k.gang, 'turf'))) { sim.signOver(b, 'front'); mine++; } else { b.faction = -1; b.status = 'free'; shut(sim, b, WAR.boarded); }
      }
      posts(sim, o);
    }
    s.dirty += cash; sim.bump('earned', cash); r.loyalty = Math.min(100, r.loyalty + 15);
    text = `The city is yours. ${cap(who)} won, and you took ${money(cash)}${mine ? ` and ${mine} of their ${mine === 1 ? 'shop' : 'shops'}` : ''}`;
  } else if (outcome === 'lost') {
    const top = foes.sort((a, b) => theirs(sim, b) - theirs(sim, a))[0], taken = Math.round(s.dirty * WAR.spoils[w.by]); s.dirty -= taken;
    if (top) {
      const g = top.gang, corners = turfOf(sim, c);
      for (const q of corners) { scar(sim, w, q); s.influence[q][g] += 10; }
      for (const b of s.biz.filter(b => b.faction === -1 && b.status === 'free' && b.owner >= 0 && corners.includes(sim.lot(b).corner)).slice(0, 4)) { b.faction = g; b.status = 'gang'; b.protect = false; }
      const front = w.by === 'you' ? s.biz.find(b => b.faction === 0 && b.status === 'front') : undefined; if (front) { front.faction = g; front.status = 'gang'; scar(sim, w, sim.lot(front).corner); }
      posts(sim, top);
    }
    // A crew that is still with the player is finished. One that turned lives on as it chose to.
    if (r.standing === 'with') { r.more = []; r.standing = 'over'; c.state = 'beaten'; }
    text = `The war is lost. ${why}${taken ? `, and ${money(taken)} of your cash went with it` : ''}`;
  } else text = `The war ended in a settlement. ${why}, and each side keeps what it holds`;
  for (const o of foes) { o.war = 0; o.score = 0; s.hostility[o.gang] = Math.min(s.hostility[o.gang], 30); if (outcome === 'settled' && !dealWith(sim, o.gang, 'peace')) seal(sim, o.gang, 'peace', 0); }
  // The corners that saw the fighting are left with boarded windows and bills, and heal like any other.
  for (const q of w.fought) s.x.corners.moods[q] = { relaxed: 0, trendy: 0, rough: outcome === 'lost' ? 100 : Math.max(CORNERS.shows + 20, 70) };
  x.over = { outcome, by: w.by, day: s.day, due: sim.now() + WAR.window * 24, closed: false, text };
  sim.bump(`cityWar:${outcome}`); sim.report(text); sim.say(text, outcome === 'lost' ? 'bad' : 'good');
  // Somebody already on the way to prison has no days left to get the file down.
  if (gone) return;
  const feds = s.x.feds; feds.hold = 'window'; pressFile(sim, WAR.top, 'The war for the city. You are at the top of their list'); if (!feds.indicted) feds.file = WAR.top;
  sim.say(`You are at the top of the federal list. You have ${WAR.window} days to get the file under ${WAR.warrant}, or there is a warrant`, 'bad');
}

export const war: Feature<Wars> = { fresh: (): Wars => ({ now: null, over: null }), day, hour };
