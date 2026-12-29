/**
 * Flash: how showy the player is, from what they wear and the car beside them. It opens things up and it draws trouble,
 * and how much trouble depends on where they are. It grows out of the style score in needs.ts, but a clean shirt and a
 * fresh cut are not showing off, so they don't count here. The street half is src/game/flash.ts.
 */
import { clamp } from '../core/rng';
import { money } from '../core/money';
import type { DistrictKind } from '../world/city';
import { away } from './crew';
import { ITEM_KEYS } from './data';
import { friskPicks } from './picks';
import type { Feature } from './features';
import { gradeOf } from './grade';
import { contraband } from './laws';
import { SLOTS, me, owns, piece, wear, type PieceId, type Slot } from './needs';
import { SCHEDULE, within } from './schedule';
import type { Person, Result, Sim } from './sim';

export const FLASH = {
  /** What a top, shoes, bag, mask, armor or gloves must be worth before anybody looks twice. */ plain: { top: 10, shoes: 8, bag: 5, mask: 99, armor: 99, gloves: 99 } as Record<'top' | 'shoes' | 'bag' | 'mask' | 'armor' | 'gloves', number>,
  /** Jewelry catches the eye more than cloth does. */ shine: 1.5,
  /** What passes without a second look, by day. */ fits: { downtown: 45, suburb: 35, oldtown: 30, rowhouse: 30, projects: 20, industrial: 20 } as Record<DistrictKind, number>,
  /** After dark downtown expects a show, and everywhere else gets meaner. */ night: { downtown: 10, else: -5 },
  /** How far past what fits before police stop to ask, the hours before they ask again, and the odds each second one is near. */ stop: 20, rest: 24, odds: 0.2,
  /** Cash in the pockets an officer asks about, and the share that goes missing. */ cash: 500, cut: 0.15, /** Police heat for being caught holding, or for walking off. */ found: 6, walked: 8,
};
export interface Level { from: number; name: string; /** Trust knocked off what it takes to deal and to hire. */ deal: number; hire: number; /** What buyers pay. */ price: number; /** More people with time for the player at an evening out. */ talks: number; /** Respect on the player's own corners. */ respect: number; does: string }
export const LEVELS: Level[] = [
  { from: 0, name: 'Low key', deal: 0, hire: 0, price: 1, talks: 0, respect: 0, does: 'Nobody looks twice' },
  { from: 25, name: 'Noticed', deal: 0, hire: 2, price: 1, talks: 0, respect: 0, does: 'People are a little keener to work for you' },
  { from: 45, name: 'Flashy', deal: 3, hire: 4, price: 1.03, talks: 1, respect: 2, does: 'Easier deals and hires, better prices, one more conversation at evenings out, respect on your corners' },
  { from: 70, name: 'Loud', deal: 6, hire: 8, price: 1.06, talks: 2, respect: 4, does: 'Much easier deals and hires, the best prices, two more conversations at evenings out, real respect on your corners' },
];
export interface Outfit { top?: PieceId; shoes?: PieceId; bag?: PieceId; mask?: PieceId; armor?: PieceId; gloves?: PieceId; chain?: PieceId; watch?: PieceId }
export interface Flash {
  /** The page shows once the player has turned a head. */ seen: boolean; /** The level last announced. */ level: number;
  /** The guard walking with the player, or -1. */ escort: number; /** What was on before dressing down. */ saved: Outfit | null; /** The hour police last stopped the player. */ stopped: number;
}
export const of = (sim: Sim): Flash => sim.state.x.flash;
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

/** What one thing worn adds. */
export function shows(id: PieceId, clean = 1): number {
  const k = piece(id);
  return k.slot === 'chain' || k.slot === 'watch' ? k.style * FLASH.shine : Math.max(0, k.style - FLASH.plain[k.slot]) * clean;
}
/** 0 to 100. The car is `carShow` for one of the player's standing near, which needs.ts already keeps. */
export function flash(sim: Sim): number {
  const s = me(sim); let n = s.car;
  for (const slot of SLOTS) { const id = s.worn[slot]; if (id) n += shows(id, s.clean); }
  return Math.round(clamp(n, 0, 100));
}
export const levelOf = (n: number) => LEVELS.reduce((a, l, i) => (n >= l.from ? i : a), 0);
export const level = (sim: Sim): Level => LEVELS[levelOf(flash(sim))];
export function fits(sim: Sim, district: number): number {
  const kind = sim.city.districts[district].kind, late = within(sim.state.hour, SCHEDULE.night);
  return FLASH.fits[kind] + (late ? (kind === 'downtown' ? FLASH.night.downtown : FLASH.night.else) : 0);
}
/** How far past what passes in this part of town. */
export const standsOut = (sim: Sim, district: number) => Math.max(0, flash(sim) - fits(sim, district));

// ---------- muscle ----------
export function escort(sim: Sim): Person | null { const p = sim.state.people[of(sim)?.escort ?? -1]; return p && p.crew === 'guard' && !away(sim, p) ? p : null; }
export const withYou = (sim: Sim, p: Person): boolean => of(sim)?.escort === p.id;
/** What is left of a robber's nerve with a guard along. A seasoned, armed one all but ends it. */
export const nerve = (sim: Sim) => { const p = escort(sim); return p ? 1 - gradeOf(sim, p) : 1; };
export function takeAlong(sim: Sim, p: Person): Result {
  if (p.crew !== 'guard') return no(`${p.first} isn't one of your guards.`);
  if (away(sim, p)) return no(`${p.first} is in no shape to.`);
  of(sim).escort = p.id; sim.bump('tookAlong'); return ok(`${p.first} walks with you. Their post is unguarded until you send them back.`);
}
export function sendBack(sim: Sim): Result {
  const p = sim.state.people[of(sim).escort]; of(sim).escort = -1; return p ? ok(`${p.first} heads back to their post.`) : no('Nobody is with you.');
}

// ---------- dressing down ----------
/** Takes the shine off: jewelry into the pockets, and the plainest clothes the player has. */
export function dressDown(sim: Sim): Result {
  const s = me(sim), was: Outfit = { ...s.worn };
  for (const slot of ['chain', 'watch'] as Slot[]) if (s.worn[slot]) wear(sim, s.worn[slot]!);
  for (const slot of ['top', 'shoes'] as const) {
    const plain = [...s.closet].filter(id => piece(id).slot === slot).sort((a, b) => shows(a) - shows(b))[0];
    if (plain && s.worn[slot] && shows(plain) < shows(s.worn[slot]!)) wear(sim, plain);
  }
  if (SLOTS.every(k => s.worn[k] === was[k])) return no("You couldn't look much plainer.");
  of(sim).saved = was; sim.bump('dressedDown'); return ok('Dressed down. Lock the jewelry in a safe or on a rack and nobody can take it off you.');
}
export function dressUp(sim: Sim): Result {
  const x = of(sim), was = x.saved; if (!was) return no('Nothing to change back into.');
  const missing: string[] = [];
  for (const slot of SLOTS) { const id = was[slot]; if (!id || me(sim).worn[slot] === id) continue; if (owns(sim, id)) wear(sim, id); else missing.push(piece(id).name.toLowerCase()); }
  x.saved = null; return ok(missing.length ? `Changed back, without your ${missing.join(' and ')}. It isn't on you.` : 'Changed back.');
}

// ---------- police ----------
/** An officer goes through the player's pockets. Returns what to tell them. */
export function frisk(sim: Sim, district: number): string {
  sim.bump('frisked'); const s = sim.state, held = ITEM_KEYS.filter(k => s.bag[k] > 0 && contraband(sim, k));
  if (held.length) { for (const k of held) s.bag[k] = 0; s.bag.picks = 0; sim.crime(district, FLASH.found); return 'They turn out your pockets and keep what they find.'; }
  if (friskPicks(sim)) return 'They find your lock picks and keep them.';
  if (s.dirty > FLASH.cash) { const n = Math.round(s.dirty * FLASH.cut); s.dirty -= n; return `"That's a lot of paper for a walk." ${money(n)} of it goes in their pocket.`; }
  return '"Move along." You had nothing on you.';
}

export const flashPart: Feature<Flash> = {
  fresh: (): Flash => ({ seen: false, level: 0, escort: -1, saved: null, stopped: -999 }),
  hour(sim) { const x = of(sim); if (x.escort >= 0 && sim.state.people[x.escort]?.crew !== 'guard') x.escort = -1; },
  bend: (sim, what) => (what === 'price' && sim.state.x.needs ? level(sim).price : 1),
  wants: (sim, ask) => (ask === 'deal' ? -level(sim).deal : ask === 'hire' ? -level(sim).hire : 0),
  turf(sim, target) {
    if (!sim.state.x?.needs) return; const n = level(sim).respect; if (!n) return;
    for (const c of sim.city.corners) if (sim.control(c.id) === 0) target[c.id][0] += n;
  },
  shift: (sim, p) => withYou(sim, p),
};
