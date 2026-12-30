import { heatOf } from '../sim/packaging';
import type { Item } from '../sim/data';
import type { Actor } from './actors';
import { clamp, dist2, wrapAngle } from '../core/rng';
import { dexterity } from '../sim/needs';
import { looksAway } from '../sim/precinct';
import { crossed } from '../sim/rivals';
import { MUGGED, CAUGHT, keep, mugged, nerveOf, rollPockets, rollWorn, standOff, touchOf, waryOf, type Mark, type Thing } from '../sim/street';
import { lookFor } from '../render/peopleLooks';
import { policeResponse, type ResponseMod } from '../sim/dispatch';
import { say } from './chatter';
import { PocketView } from '../ui/pockets';
import type { Play } from './features';
import type { Game, Target } from './game';
import { PocketRules } from './pockets';
import { wrong } from './rescue';

/** Pickpocketing and mugging, as they happen in the street. The rules and the odds are in src/sim/street.ts, the pocket game in pockets.ts. */
interface Live {
  /** Whose pocket the player's hand is in. */ pick: Actor | null; look: number;
  /** The mugging going on: seconds to the next thing, what is still to come, how close they are to breaking, and how long nobody has kept an eye on them. */
  mug: { a: Actor; next: number; left: Thing[]; got: number; panic: number; lapse: number } | null;
  /** People on their way to tell the police: when, who, and where it happened. */ calls: { t: number; total: number; mods: ResponseMod[]; a: Actor; x: number; y: number; z: number }[];
  /** Somebody who watched a street sale is on the phone: seconds until an officer comes to look, and where. */ tip: { t: number; total: number; mods: ResponseMod[]; what: string; a?: Actor; x: number; z: number; y: number; sale?: boolean } | null;
}
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { pick: null, look: 0, mug: null, calls: [], tip: null }); return s; };

/** How far a hold-up carries, and how close somebody has to be to reach into a pocket. */
const HOLD = 4.6, TOUCH = 1.9, CALL = [7, 12];

const mark = (g: Game, a: Actor): Mark => { const k = lookFor({ seed: a.look, kind: a.kind, role: a.role, gang: a.gang, first: a.person?.first }); return { person: a.person, kind: a.kind, bag: a.kind !== 'cop' && a.kind !== 'goon' && ((Math.imul(a.look | 0, 40503) >>> 4) % 100) / 100 < (k.female ? 0.65 : 0.15), district: g.corner().district }; };
/** Everybody's pockets are filled once, the first time a hand goes in, so trying again never changes what is there. */
const purse = (g: Game, a: Actor) => (a.purse ??= rollPockets(g.sim, mark(g, a)));
/** Whether the player stands where somebody can't see them coming. */
function unseen(g: Game, a: Actor) { const p = g.player, dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz) || 1; return (dx * -Math.sin(a.yaw) + dz * -Math.cos(a.yaw)) / d < 0.25; }
const away = (g: Game, a: Actor) => Math.sqrt(dist2(a.x, a.z, g.player.x, g.player.z));
const they = (g: Game, a: Actor) => (a.person && a.person.met ? a.person.first : a.kind === 'cop' ? 'The officer' : a.kind === 'goon' ? 'The lookout' : 'They');

// ---------- pickpocketing ----------
function pickPocket(g: Game, a: Actor) {
  const s = live(g), m = mark(g, a), things = purse(g, a);
  if (!things.length) { g.hooks.toast(`${they(g, a) === 'They' ? 'They have' : `${they(g, a)} has`} nothing left worth taking`); return; }
  const rules = new PocketRules(things, { wary: waryOf(g.sim, m, g.body.crouched), steady: dexterity(g.sim), touch: touchOf(g.sim) });
  let got = 0; const take = () => { for (const t of rules.out.splice(0)) { things.splice(things.indexOf(t), 1); got++; g.hooks.toast(keep(g.sim, t, a.person).text, 'good'); if (t.cash) g.sfx('cash', 0.5); } };
  a.halt = 0; g.startMini(new PocketView(rules, m.bag, a.person?.met ? a.person.first : '', (n, v) => g.sfx(n, v), () => { take(); if (rules.mood !== 'busy' && a.mode === 'walk') a.halt = 0.2; }), o => {
    take(); s.pick = null; a.halt = 0;
    // They only miss it later, so a clean lift warms the district up a little and nobody comes running.
    if (got) g.sim.crime(m.district, 1 + got * 0.5);
    if (o === 'lost') caught(g, a, m);
  });
  s.pick = a; s.look = 0;
}
function caught(g: Game, a: Actor, m: Mark) {
  if (a.person) g.sim.feel(a.person, -10, CAUGHT);
  if (a.kind === 'cop') { g.hooks.toast('That was a police officer', 'bad'); g.setWanted(1); return; }
  const fights = standOff(1, 0, a.kind === 'goon' || nerveOf(g.sim, m, a.look, 0, true) > 0.7) === 'fight';
  g.hooks.toast(fights ? `${they(g, a)} caught you, and want${they(g, a) === 'They' ? '' : 's'} a fight` : '"Thief! Get your hand out of there!"', 'bad');
  if (fights) turnOn(g, a); else { bolt(a); call(g, a); }
  if (a.kind !== 'goon') g.commit(5, a);
}
/** Somebody goes for the player. Gang members bring their friends; anybody else thinks better of it after a while. */
function turnOn(g: Game, a: Actor) {
  wrong(g, a);
  if (a.kind === 'goon') { if (a.gang) crossed(g.sim, a.gang, 8); for (const b of g.crowd.list) if (b.kind === 'goon' && b.gang === a.gang && b.mode !== 'down' && dist2(a.x, a.z, b.x, b.z) < 400) b.mode = 'fight'; }
  else { a.temper = 9; a.hold = 0.5; } a.mode = 'fight';
}
function bolt(a: Actor) { a.wronged = true; a.mode = 'flee'; a.hold = 9; }
function call(g: Game, a: Actor) {
  const p = g.player, base = CALL[0] + Math.random() * (CALL[1] - CALL[0]);
  const r = policeResponse(g.sim, g.corner().district, base);
  live(g).calls.push({ t: r.seconds, total: r.seconds, mods: r.mods, a, x: p.x, y: p.y, z: p.z });
}

/** While a hand is in their pocket the player drifts along behind them, and officers with a clear view step in. */
function shadow(g: Game, a: Actor, dt: number) {
  const s = live(g), p = g.player;
  if (!g.mini) { s.pick = null; return; }
  if (a.mode === 'down' || a.mode === 'flee' || a.mode === 'fight' || Math.abs(a.y - p.y) > 1 || away(g, a) > TOUCH + 0.7 || !g.crowd.list.includes(a)) { g.hooks.toast('You lost them'); g.endMini('quit'); return; }
  const d = away(g, a), v = clamp((d - 0.85) * 4, 0, 3) * dt; if (v > 0) { p.x += ((a.x - p.x) / d) * v; p.z += ((a.z - p.z) / d) * v; g.walls.resolve(p, 0.35, p.y); }
  p.yaw += wrapAngle(Math.atan2(-(a.x - p.x), -(a.z - p.z)) - p.yaw) * Math.min(1, dt * 5); p.pitch += (-0.45 - p.pitch) * Math.min(1, dt * 4);
  if ((s.look += dt) < 0.4) return; s.look = 0;
  if (g.crowd.list.some(b => b !== a && watches(g, b, 14))) { g.hooks.toast('An officer saw your hand', 'bad'); g.endMini('quit'); g.setWanted(1); }
}
function watches(g: Game, b: Actor, far: number) {
  const p = g.player, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz); if (b.kind !== 'cop' || b.mode === 'down' || d > far || Math.abs(b.y - p.y) > 1.5) return false;
  return dx * -Math.sin(b.yaw) + dz * -Math.cos(b.yaw) > 0.3 * d && g.walls.clear(b.x, b.z, p.x, p.z, p.y);
}

// ---------- mugging ----------
function mugging(g: Game, a: Actor) {
  const s = live(g), m = mark(g, a), weapon = g.weapon, alone = !g.crowd.list.some(b => b !== a && b.mode !== 'down' && Math.abs(b.y - a.y) < 2 && dist2(a.x, a.z, b.x, b.z) < 144 && g.walls.clear(a.x, a.z, b.x, b.z, a.y)), does = standOff(nerveOf(g.sim, m, a.look, weapon, alone), weapon, a.kind === 'goon');
  a.visit = null; a.greet = 0; g.hooks.strike(); if (a.kind !== 'goon') g.commit(3, a);
  // Everybody else on the pavement gets out of the way.
  for (const b of g.crowd.list) if (b !== a && b.kind === 'civ' && (b.mode === 'walk' || (b.kept === 'life' && b.mode === 'stand')) && dist2(a.x, a.z, b.x, b.z) < (weapon === 2 ? 200 : 60) && g.walls.clear(a.x, a.z, b.x, b.z, a.y)) { b.mode = 'flee'; b.hold = 6; }
  if (does === 'yield') {
    // Pockets that were already gone through stay as they were left.
    const things = purse(g, a), left = things.length ? [...things, ...rollWorn(g.sim, m)] : [];
    a.mode = 'held'; s.mug = { a, next: 1.1, left, got: 0, panic: 0.15, lapse: 0 }; mugged(g.sim, a.person, m.district);
    g.hooks.toast(weapon === 2 ? '"Okay, okay! Don\'t shoot!"' : '"Okay, take it! Just don\'t hurt me."'); return;
  }
  if (a.person) g.sim.feel(a.person, -14, MUGGED);
  if (does === 'fight') { turnOn(g, a); g.hooks.toast(`"${weapon ? 'You picked the wrong one!' : 'You and what army?'}"`, 'bad'); }
  else { bolt(a); call(g, a); g.hooks.toast(`${they(g, a)} ${they(g, a) === 'They' ? 'make' : 'makes'} a run for it`, 'bad'); }
}
/** It is over: they leave in a hurry, and tell the police once they are clear. */
function letGo(g: Game, text = '') {
  const s = live(g), m = s.mug; if (!m) return; s.mug = null; if (m.a.mode !== 'held') return;
  // What they still have on them stays theirs.
  m.a.purse = m.left; bolt(m.a); call(g, m.a); if (text) g.hooks.toast(text, 'bad');
}
function hurry(g: Game) { const m = live(g).mug; if (!m) return; m.next = Math.min(m.next, 0.25); m.panic += [0.22, 0.17, 0.12][g.weapon]; g.hooks.strike(); g.sfx('deny', 0.4); }
function mugStep(g: Game, dt: number) {
  const s = live(g), m = s.mug!, { a } = m, p = g.player, d = away(g, a);
  if (a.mode !== 'held' || g.driving || g.drone.on || !g.crowd.list.includes(a)) { s.mug = null; if (a.mode === 'held') { bolt(a); call(g, a); } else if (a.mode === 'flee') call(g, a); return; }
  // Look away for too long and they are gone.
  const facing = ((a.x - p.x) * -Math.sin(p.yaw) + (a.z - p.z) * -Math.cos(p.yaw)) / (d || 1), covered = d < HOLD && facing > 0.6 && g.walls.clear(p.x, p.z, a.x, a.z, p.y);
  m.lapse = covered ? 0 : m.lapse + dt; if (m.lapse > 1.1) { letGo(g, 'You took your eyes off them'); return; }
  m.panic += dt * [0.05, 0.035, 0.02][g.weapon]; if (m.panic >= 1) { if (g.weapon < 2 && Math.random() < 0.5) { a.purse = m.left; s.mug = null; turnOn(g, a); g.hooks.toast('They have had enough', 'bad'); } else letGo(g, 'They panicked and ran'); return; }
  if (!covered || (m.next -= dt) > 0) return;
  m.next = 0.95; const t = m.left.shift();
  if (!t) { g.hooks.toast(m.got ? '"That\'s everything, I swear."' : '"I already got robbed! I have nothing!"'); letGo(g); return; }
  m.got++; g.hooks.toast(keep(g.sim, t, a.person).text, 'good'); g.sfx(t.cash ? 'cash' : 'pickup', 0.7);
}

// ---------- selling to somebody in the street ----------
/**
 * How a small sale is noticed. An officer who sees it wants the player at once. Anybody else standing by may ring it in,
 * and then there are a few seconds to get clear before somebody comes to look.
 */
export const HANDSALE = { /** How far an officer sees it: ahead, and all round. */ cop: 14, near: 5, /** How close somebody else has to be to tell what it is. */ by: 10, /** Chance of a call for each of them, and the most. */ each: 0.07, most: 0.35, chips: 1.5, hot: 40, /** Seconds to get away, and how far is away. */ wait: 30, clear: 35, heat: 1 };
export interface SaleRisk { level: 'none' | 'low' | 'high' | 'seen'; chance: number; why: string; who: Actor[] }
/** What a sale to `buyer` would risk right now. The person's menu shows this, and the sale is decided by it. */
export function saleRisk(g: Game, buyer: Actor, item: string): SaleRisk {
  const p = g.player, d = g.corner().district, near = (a: Actor, far: number) => a !== buyer && a.mode !== 'down' && Math.abs(a.y - p.y) < 2 && dist2(a.x, a.z, p.x, p.z) < far * far && g.walls.clear(a.x, a.z, p.x, p.z, p.y);
  if (looksAway(g.sim, d)) return { level: 'none', chance: 0, why: 'the police here are paid to look away', who: [] };
  const cops = g.crowd.list.filter(a => a.kind === 'cop' && (near(a, HANDSALE.near) || (near(a, HANDSALE.cop) && watches(g, a, HANDSALE.cop))));
  if (cops.length) return { level: 'seen', chance: 1, why: 'an officer can see you', who: cops };
  const who = g.crowd.list.filter(a => a.kind !== 'cop' && a.kind !== 'goon' && a.kind !== 'guard' && !a.person?.crew && near(a, HANDSALE.by));
  if (!who.length) return { level: 'none', chance: 0, why: 'nobody else is watching', who };
  const chance = Math.min(HANDSALE.most, who.length * HANDSALE.each * (item === 'chip' ? HANDSALE.chips : heatOf(item as Item)) * (g.localHeat() > HANDSALE.hot ? 1.5 : 1));
  return { level: chance < 0.2 ? 'low' : 'high', chance, why: who.length === 1 ? '1 person watching' : `${who.length} people watching`, who };
}
/** A small thing: the officers about come looking, and no more are sent after the player. */
function wantedForSale(g: Game) { const fresh = !g.wanted; g.setWanted(1); if (fresh && g.wanted) g.petty = true; }
/** Goods have changed hands. `risk` is what saleRisk said as the player chose to sell. */
export function sold(g: Game, risk: SaleRisk) {
  const s = live(g), p = g.player; g.sim.crime(g.corner().district, HANDSALE.heat);
  if (risk.level === 'seen') { wantedForSale(g); return; }
  if (s.tip || g.wanted || Math.random() >= risk.chance) return;
  const a = risk.who[Math.floor(Math.random() * risk.who.length)]; callIn(g, p, 'Somebody is calling the police', a); s.tip!.sale = true; say(g, a, "Yes, officer? Somebody's dealing out here.", 'alarm');
}
/** Somebody rings the police about the player, who has a few seconds to get clear of the spot. Without `a` the caller is out of reach. */
export function callIn(g: Game, at: { x: number; y: number; z: number }, what: string, a?: Actor) {
  const s = live(g); if (s.tip || g.wanted) return;
  const r = policeResponse(g.sim, g.corner().district, HANDSALE.wait);
  s.tip = { t: r.seconds, total: r.seconds, mods: r.mods, what, a, x: at.x, y: at.y, z: at.z };
  g.sfx('alert');
  g.hooks.toast(`${what}. Get away from here in the next ${Math.round(r.seconds)} seconds`, 'bad');
}
/** Active street witness police response countdown for the HUD. */
export function streetDispatch(g: Game) {
  const s = live(g);
  if (s.tip && s.tip.t > 0) {
    const far = Math.max(0, Math.ceil(HANDSALE.clear - Math.hypot(g.player.x - s.tip.x, g.player.z - s.tip.z)));
    return { label: 'POLICE DISPATCH · WITNESS CALL', sub: `${s.tip.what} · move ${far} m away to clear`, left: s.tip.t, total: s.tip.total, mods: s.tip.mods };
  }
  const soon = s.calls.filter(c => c.t > 0 && c.a.mode !== 'down').sort((a, b) => a.t - b.t)[0];
  if (soon) return { label: 'POLICE DISPATCH · VICTIM CALLING', sub: 'Get clear of the area', left: soon.t, total: soon.total, mods: soon.mods };
  return null;
}
function tipStep(g: Game, dt: number) {
  const s = live(g), c = s.tip!;
  if (g.wanted) { s.tip = null; return; }
  if (dist2(c.x, c.z, g.player.x, g.player.z) > HANDSALE.clear ** 2) { s.tip = null; g.hooks.toast('You got clear before the police came', 'good'); return; }
  if (c.a?.mode === 'down') { s.tip = null; return; }
  if ((c.t -= dt) > 0) return;
  s.tip = null; if (c.sale) wantedForSale(g); else g.setWanted(1); g.crowd.tip(c);
}

// ---------- hooks ----------
export const streetPlay: Play = {
  person(g, a) {
    if (a.role === 'mugger' || a.person?.crew || a.kind === 'clerk' || a.kind === 'guard' || g.sim.state.hand || live(g).mug || a.mode === 'flee') return null;
    const sly = unseen(g, a);
    if (g.weapon === 0 && sly) { const { bag } = mark(g, a); return { label: bag ? 'Reach into their bag' : 'Pick their pocket', act: () => pickPocket(g, a) }; }
    return a.kind === 'cop' ? null : { label: g.weapon ? 'Stick them up' : 'Shake them down', act: () => mugging(g, a) };
  },
  targets(g, _near, out) {
    const m = live(g).mug; if (!m) return; const { a } = m;
    out.push({ x: a.x, y: a.y + 1.4, z: a.z, reach: HOLD, label: 'Let them go', act: () => letGo(g), alt: { label: `Hurry them up${m.panic > 0.75 ? ' (they are about to break)' : m.panic > 0.45 ? ' (they are shaking)' : ''}`, act: () => hurry(g) } } satisfies Target);
  },
  step(g, dt) {
    const s = live(g); if (s.pick) shadow(g, s.pick, dt); if (s.mug) mugStep(g, dt); if (s.tip) tipStep(g, dt);
    if (!s.calls.length) return;
    for (const c of s.calls) c.t -= dt;
    for (const c of s.calls.filter(q => q.t <= 0)) {
      if (c.a.mode === 'down' || g.wanted) continue;
      if (dist2(c.x, c.z, g.player.x, g.player.z) > 110 ** 2) { g.sim.crime(g.corner().district, 3); continue; } // long gone
      g.setWanted(1); g.crowd.tip(c);
    }
    s.calls = s.calls.filter(q => q.t > 0);
  },
  home(g) { games.delete(g); },
};
