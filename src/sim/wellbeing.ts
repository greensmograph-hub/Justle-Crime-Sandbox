import { money } from '../core/money';
import { clamp } from '../core/rng';
import type { Feature } from './features';
import { laidUp } from './crew';
import { errandOf } from './fronts';
import { COFFEE, ENERGY, FILTHY, GRIME, HAIRCUT, HAIRCUT_DAYS, WASH, dish, fatigueOf, rankOf, steady, style, styleOf, type DishId, type Fatigue, type PieceId, type Self } from './needs';
import { orderFor } from './orders';
import { onRoad } from './routes';
import { HOURS, JOBS, clock, habit, onClock, outHours, shiftOf, until, within } from './schedule';
import type { Person, Result, Sim } from './sim';

/**
 * The player's needs, for everybody else: energy, meals and what they do, and style. The numbers are the player's own, from
 * needs.ts. Only crew have anything saved. For the rest of the city it is worked out from who they are, the day and the hour.
 */
export interface Body {
  /** 0 worn out, 100 rested. */ energy: number; /** Coffees and meals since they last slept, as for the player. */ cups: number; /** 0 filthy, 1 fresh. */ clean: number; /** A haircut looks sharp until this day. */ cut: number;
  fed: { dish: DishId; until: number } | null; /** Off work until then, or 0. */ off: number;
  /** The day they asked for more pay, or 0, and whether they are waiting for an answer. */ asked: number; waiting: boolean; /** Paid extra for never going home. */ raise: boolean;
}
export interface Wellbeing { /** By person. Nobody listed is rested and clean. */ crew: Record<number, Body>; /** Who the player treated, and the day. */ treats: Record<number, number> }

export const WELLBEING = {
  /** Energy back in an hour off work: a full night in eight. */ sleep: 12.5,
  /** A night off, in hours. */ off: 10,
  /** Goods won or lost in a batch for each step the hands are off normal. */ spoils: 0.5, /** Heat somebody tired draws, since they get careless. */ careless: 1.15,
  /** Extra pay, and the odds each morning that somebody tired asks for it. Days between asking, and to wait for an answer. */ raise: 0.15, asks: 0.15, again: 6, patience: 2,
  /** What runners lose when they look filthy, and gain when they look sharp, as a share of the price. */ scruffy: 0.03, sharp: 0.02,
  /** Trust from somebody short of sleep, and from somebody better dressed than the player. */ short: 0.85, /** And from somebody fresh, which evens it out over a day. */ fresh: 1.05, wide: 80, snob: 0.9, gap: 12, /** Trust for a coffee, and for one when it is needed. */ coffee: 2, needed: 4,
};
const FRESH: Readonly<Body> = Object.freeze({ energy: 100, cups: 0, clean: 1, cut: 0, fed: null, off: 0, asked: 0, waiting: false, raise: false });
const of = (sim: Sim): Wellbeing => sim.state.x.wellbeing;
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
/** How somebody on the payroll is. Read only: `keep` is the one to change. */
export const bodyOf = (sim: Sim, p: Person): Readonly<Body> => of(sim).crew[p.id] ?? FRESH;
const keep = (sim: Sim, p: Person): Body => (of(sim).crew[p.id] ??= { ...FRESH });

// ---------- everybody ----------
/** When somebody's day starts. */
function wakes(sim: Sim, p: Person): number { const b = p.job === 'owner' ? sim.bizAt(p.lot) : undefined, [from] = b ? HOURS[sim.kind(b)] : p.job === 'gang' ? JOBS.gang : outHours(p); return (from + 22.5 - habit(p.id, 5)) % 24; }
/** Whether they slept badly last night. It shows by the afternoon. */
const badNight = (sim: Sim, p: Person, up: number) => habit(p.id, 11 + sim.state.day - (sim.state.hour < up ? 1 : 0)) < 0.15;
/** 0 worn out, 100 rested, for anybody in the city. */
export function energyOf(sim: Sim, p: Person): number {
  if (p.crew) return bodyOf(sim, p).energy;
  const up = wakes(sim, p), awake = until(up, sim.state.hour), low = 100 - ENERGY.hour * 16;
  if (awake > 16) return low + ((awake - 16) / 8) * (100 - low);
  return clamp(100 - ENERGY.hour * awake - (badNight(sim, p, up) ? 40 : 0) + (awake > 6 ? ENERGY.meal / 2 : 0), ENERGY.breath, 100);
}
export const tiredness = (sim: Sim, p: Person): Fatigue => fatigueOf(energyOf(sim, p));
/** How fast somebody walks when they are this tired, against their usual pace. */
export const gait = (sim: Sim, p: Person) => 0.6 + 0.4 * steady(energyOf(sim, p));

const TOPS: PieceId[] = ['tee', 'hoodie', 'track', 'leather', 'puffer', 'suit'], SHOES: PieceId[] = ['worn', 'trainers', 'limited', 'loafers'];
/** What somebody has to wear, by what their part of town earns and what they care about. The same every time. */
function wardrobe(sim: Sim, p: Person): Self['worn'] {
  const d = p.lot >= 0 ? sim.district(p.lot) : 0, n = clamp(habit(p.id, 21) * 0.75 + (sim.city.districts[d].kind === 'downtown' ? 0.2 : 0) + (p.job === 'owner' ? 0.1 : 0), 0, 0.99);
  return { top: TOPS[Math.floor(n * TOPS.length)], shoes: SHOES[Math.floor(n * SHOES.length)], ...(n > 0.85 ? { watch: 'steel' as const } : n > 0.7 ? { chain: 'silver' as const } : {}) };
}
/** Clothes get dirty and are washed, and hair grows and is cut. Crew who never go home do neither unless the player sees to it. */
export function neatness(sim: Sim, p: Person): { clean: number; cut: number } {
  if (p.crew) { const { clean, cut } = bodyOf(sim, p); return { clean, cut }; }
  const { day } = sim.state, wash = 4 + Math.floor(habit(p.id, 22) * 6), since = (day + p.id) % 15;
  return { clean: Math.max(FILTHY, 1 - GRIME * ((day + p.id) % wash)), cut: since < HAIRCUT_DAYS ? day + HAIRCUT_DAYS - since : 0 };
}
/** 0 to 100, on the same scale as the player's style. */
export const styleFor = (sim: Sim, p: Person): number => styleOf({ worn: wardrobe(sim, p), ...neatness(sim, p) }, sim.state.day);
/** A few words on how somebody is and looks. */
export function howText(sim: Sim, p: Person): string {
  const t = tiredness(sim, p), look = rankOf(styleFor(sim, p)).name.toLowerCase(), { clean } = neatness(sim, p);
  return `${['Rested', 'Tired', 'Worn out'][t]}. Looks ${look}${clean < 0.6 ? ', in clothes that need a wash' : ''}.`;
}

// ---------- crew at work ----------
/** What a meal the player bought is doing for them. */
export const mealOf = (sim: Sim, p: Person) => { const f = bodyOf(sim, p).fed, left = f ? f.until - sim.now() : 0; return f && left > 0 ? { id: f.dish, left } : null; };
const ate = (sim: Sim, p: Person, id: DishId) => mealOf(sim, p)?.id === id;
/** How good somebody's hands are: 1 is normal, 0.6 when there is nothing left, more after a good soup. */
export const handsOf = (sim: Sim, p: Person) => steady(energyOf(sim, p)) * (ate(sim, p, 'noodles') ? 1.2 : 1);
/** Goods gained or, by somebody tired, spoiled in a batch. */
export const slips = (sim: Sim, p: Person, units: number) => units * (handsOf(sim, p) - 1) * WELLBEING.spoils;
/** What their looks add to a runner's share of the price. */
export const polish = (sim: Sim, p: Person) => { const { clean, cut } = bodyOf(sim, p); return clean < 0.6 ? -WELLBEING.scruffy : cut > sim.state.day ? WELLBEING.sharp : 0; };
export const toughFor = (sim: Sim, p: Person) => (ate(sim, p, 'steak') ? 0.7 : 1);
/** Given the night off, and not back yet. */
export const resting = (sim: Sim, p: Person) => bodyOf(sim, p).off > sim.now();

/** Whether there is a bed or sofa where they work for them to use. Each one is enough for one person, and the bed at home is the player's. */
export function hasCot(sim: Sim, p: Person): boolean {
  const n = sim.state.furn.filter(f => f.lot === p.post && (f.kind === 'sofa' || f.kind === 'railsofa' || f.kind === 'railchair' || f.kind === 'chsofa' || f.kind === 'chchair' || f.kind === 'denimsofa' || f.kind === 'recliner' || ((f.kind === 'bed' || f.kind === 'twinbed') && f.lot !== sim.city.home))).length;
  return n > 0 && sim.crew().filter(q => q.post === p.post && q.id < p.id && q.crew !== 'idle' && shiftOf(sim, q) === 'all').length < n;
}
/** Whether somewhere sells coffee and food to take away. */
export const kitchens = (sim: Sim) => within(sim.state.hour, HOURS.corner);
const shutText = () => `Nowhere sells food until ${clock(HOURS.corner[0])}.`;

export function buyCoffee(sim: Sim, p: Person): Result {
  const b = keep(sim, p); if (b.energy > 95) return no(`${p.first} is wide awake.`); if (!kitchens(sim)) return no(shutText());
  if (sim.state.dirty < COFFEE) return no(`You need ${money(COFFEE)}.`);
  sim.state.dirty -= COFFEE; b.energy = clamp(b.energy + ENERGY.coffee * ENERGY.wear ** b.cups, 0, 100); b.cups++;
  return ok(b.cups > 3 ? `It barely touches ${p.first} now. They need sleep.` : `${p.first} perks up.`);
}
/** A meal does the same for them as for the player. */
export function buyMeal(sim: Sim, p: Person, id: DishId): Result {
  const d = dish(id), b = keep(sim, p); if ((mealOf(sim, p)?.left ?? 0) > d.hours - 2) return no(`${p.first} has only just eaten.`); if (!kitchens(sim)) return no(shutText());
  if (sim.state.dirty < d.cost) return no(`You need ${money(d.cost)}.`);
  sim.state.dirty -= d.cost; b.energy = clamp(b.energy + d.energy * ENERGY.wear ** b.cups, 0, 100); b.cups += 0.6; b.fed = { dish: id, until: sim.now() + d.hours };
  return ok(`${d.boost} for ${p.first}, for ${d.hours} hours.`);
}
export function cleanUp(sim: Sim, p: Person): Result {
  const b = keep(sim, p), cost = WASH + HAIRCUT; if (b.cut > sim.state.day + 1 && b.clean > 0.9) return no(`${p.first} still looks sharp.`);
  if (sim.state.dirty < cost) return no(`You need ${money(cost)}.`);
  sim.state.dirty -= cost; b.clean = 1; b.cut = sim.state.day + HAIRCUT_DAYS; return ok(`${p.first} looks sharp.`);
}
/** Sends somebody home to sleep. Nobody does their work meanwhile. */
export function nightOff(sim: Sim, p: Person): Result {
  if (resting(sim, p)) return no(`${p.first} is off already.`); if (laidUp(sim, p)) return no(`${p.first} isn't working.`);
  if (onRoad(sim, p) || errandOf(sim, p)) return no(`${p.first} is out on a job. Ask again when they are back.`);
  const b = keep(sim, p); if (b.energy > 85) return no(`${p.first} isn't tired.`);
  if (b.waiting || b.energy <= ENERGY.tired) sim.feel(p, 3, 'You gave them time off', false);
  b.off = sim.now() + WELLBEING.off; b.waiting = false; return ok(`${p.first} is off to bed, and back in ${WELLBEING.off} hours.`);
}
export function answerRaise(sim: Sim, p: Person, yes: boolean): Result {
  const b = keep(sim, p); if (!b.waiting) return no('That is settled.'); b.waiting = false;
  if (!yes) { sim.feel(p, -4, 'You refused them more pay', false); return ok(`${p.first} goes back to work, and says nothing.`); }
  b.raise = true; sim.feel(p, 3, 'You gave them more pay', false); return ok(`${p.first} gets ${money(sim.wage(p))} a day while they work around the clock.`);
}

/** Buys somebody in the street, or behind a counter, a coffee. Once a day each. */
export function treat(sim: Sim, p: Person): Result {
  const { treats } = of(sim); if (treats[p.id] === sim.state.day) return no(`${p.first} has had one today.`); if (!kitchens(sim)) return no(shutText());
  if (sim.state.dirty < COFFEE) return no(`You need ${money(COFFEE)}.`);
  const need = tiredness(sim, p) > 0; sim.state.dirty -= COFFEE; treats[p.id] = sim.state.day; sim.feel(p, need ? WELLBEING.needed : WELLBEING.coffee, 'You bought them a coffee');
  return ok(need ? `${p.first} needed that.` : `${p.first} thanks you.`);
}

export const wellbeing = {
  fresh: (): Wellbeing => ({ crew: {}, treats: {} }),
  hour(sim) {
    for (const p of sim.crew()) {
      const all = shiftOf(sim, p) === 'all', b = keep(sim, p), at = (sim.state.hour + 23.5) % 24, off = p.crew === 'idle' || resting(sim, p) || laidUp(sim, p) || !onClock(sim, p, at);
      if (b.off && b.off <= sim.now()) b.off = 0;
      if (off) { b.energy = Math.min(100, b.energy + WELLBEING.sleep); if (b.energy >= 100) b.cups = 0; b.clean = 1; continue; }
      // Somebody who never goes home lives on two meals a day and what they eat between.
      const lost = ENERGY.hour - (all ? (2 * (ENERGY.meal + ENERGY.snack) + (hasCot(sim, p) ? ENERGY.sofa : 0)) / 24 : 0);
      // They get their breath back like the player does, so nobody ever grinds to a halt.
      b.energy = Math.max(Math.min(b.energy, ENERGY.breath), b.energy - lost);
    }
  },
  day(sim) {
    const s = sim.state, W = of(sim);
    for (const id in W.crew) if (!s.people[id]?.crew) delete W.crew[id];
    for (const id in W.treats) if (W.treats[id] < s.day) delete W.treats[id];
    for (const p of sim.crew()) {
      const b = keep(sim, p), all = shiftOf(sim, p) === 'all';
      if (!all) { b.raise = b.waiting = false; continue; }
      if (p.crew === 'idle' || laidUp(sim, p)) continue;
      b.clean = Math.max(FILTHY, b.clean - GRIME);
      // Coffee and meals wear on, even for somebody who only ever naps.
      b.cups *= 0.5;
      if (b.waiting && s.day - b.asked >= WELLBEING.patience) { b.waiting = false; sim.feel(p, -4, 'You never answered about their pay', false); }
      else if (!b.waiting && !b.raise && b.energy <= ENERGY.tired && s.day - b.asked >= WELLBEING.again && habit(p.id, 100 + s.day) < WELLBEING.asks) {
        b.asked = s.day; b.waiting = true;
        // A standing order answers this on the hour, so there is nothing to tell the player.
        if (orderFor(sim, p).pay === 'ask') sim.say(`${sim.name(p)} never gets to go home, and wants more pay or a night off`, 'bad');
      }
    }
  },
  shift: (sim, p) => resting(sim, p),
  bend(sim, what, p) {
    if (!p) return 1;
    if (p.crew) {
      if (what === 'work') return handsOf(sim, p) * (p.crew === 'runner' && ate(sim, p, 'pancakes') ? 1.12 : 1);
      if (what === 'fight') return steady(energyOf(sim, p)) * (ate(sim, p, 'burger') ? 1.35 : 1);
      if (what === 'heat') return energyOf(sim, p) <= ENERGY.tired ? WELLBEING.careless : 1;
      if (what === 'wage') return bodyOf(sim, p).raise && shiftOf(sim, p) === 'all' ? 1 + WELLBEING.raise : 1;
      return what === 'gain' && ate(sim, p, 'pie') ? 1.2 : 1;
    }
    if (what !== 'gain' || p.job === 'gone') return 1;
    const e = energyOf(sim, p); return (e <= ENERGY.tired ? WELLBEING.short : e >= WELLBEING.wide ? WELLBEING.fresh : 1) * (styleFor(sim, p) > style(sim) + WELLBEING.gap ? WELLBEING.snob : 1);
  },
} satisfies Feature<Wellbeing>;
