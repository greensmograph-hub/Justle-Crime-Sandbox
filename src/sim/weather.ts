import { Rng, hashSeed, clamp } from '../core/rng';

/**
 * The weather. It is worked out from the game's seed, the day and the hour, so nothing is saved, it takes no turns of the
 * game's own luck, and an older save has weather too. The effects on play are all here as well, so they tune in one place.
 */
export interface Weather { /** 0 open sky to 1 solid overcast. */ cloud: number; /** 0 dry to 1 downpour. */ rain: number; /** 0 to 1, thickest. */ fog: number }
export const CLEAR: Weather = { cloud: 0.2, rain: 0, fog: 0 };
interface Spell { from: number; to: number; peak: number }
interface DayPlan { cloud: number; rain?: Spell; fog?: Spell }

/** What a day brings. The first day of a game is always fine. */
export function dayPlan(seed: number, day: number): DayPlan {
  const key = `${seed} ${day}`; let p = plans.get(key); if (!p) { if (plans.size > 64) plans.clear(); plans.set(key, (p = roll(seed, day))); } return p;
}
/** Kept, because every corner asks while the game is being run. */
const plans = new Map<string, DayPlan>();
function roll(seed: number, day: number): DayPlan {
  if (day <= 1) return { cloud: 0.2 };
  const r = new Rng(hashSeed(`weather ${seed} ${day}`)), kind = r.next();
  const spell = (from: number, long: number, peak: number): Spell => ({ from, to: Math.min(24, from + long), peak });
  const misty = () => (r.chance(0.16) ? { fog: spell(r.range(3.5, 5.5), r.range(4, 6), r.range(0.6, 1)) } : {});
  if (kind < 0.54) return { cloud: r.range(0.05, 0.4), ...misty() };
  if (kind < 0.76) return { cloud: r.range(0.75, 0.95), ...misty() };
  if (kind < 0.93) return { cloud: 0.85, rain: spell(r.range(1, 19), r.range(3, 9), r.range(0.35, 0.65)) };
  return { cloud: 0.9, rain: spell(r.range(5, 18), r.range(3, 6), r.range(0.85, 1)) };
}
/** 0 outside the spell, 1 well inside it, with three quarters of an hour to come and go. */
const within = (h: number, s?: Spell) => (s ? clamp(Math.min(h - s.from, s.to - h) / 0.75, 0, 1) : 0);
export function weatherAt(seed: number, day: number, hour: number): Weather {
  const d = dayPlan(seed, day), rain = within(hour, d.rain), fog = within(hour, d.fog) * (d.fog?.peak ?? 0);
  // Yesterday's sky gives way over the first two hours.
  const base = hour < 2 ? dayPlan(seed, day - 1).cloud * (1 - hour / 2) + d.cloud * (hour / 2) : d.cloud;
  return { cloud: base + (1 - base) * rain, rain: rain * (d.rain?.peak ?? 0), fog };
}
export const weatherNow = (sim: { state: { seed: number; day: number; hour: number } }) => weatherAt(sim.state.seed, sim.state.day, sim.state.hour);
export const skyName = (w: Weather) => (w.rain > 0.7 ? 'Downpour' : w.rain > 0.05 ? 'Rain' : w.fog > 0.25 ? 'Fog' : w.cloud > 0.6 ? 'Overcast' : 'Clear');
const clockName = (h: number) => `${Math.floor(h) % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
/** One line about a day, such as "Rain from 2 PM to 7 PM". */
export function forecast(seed: number, day: number): string {
  const d = dayPlan(seed, day), s = d.rain ?? d.fog;
  if (s) return `${d.rain ? (s.peak > 0.7 ? 'Downpour' : 'Rain') : 'Fog'} from ${clockName(s.from)} to ${clockName(s.to)}`;
  return d.cloud > 0.6 ? 'Overcast' : 'Clear';
}

/** How many of the usual people are out walking. */
export const turnout = (w: Weather) => 1 - 0.5 * w.rain - 0.15 * w.fog;
/** How many of the usual buyers come to a corner. */
export const trade = (w: Weather) => 1 - 0.25 * w.rain;
/** How far police and passers-by can make somebody out, against a clear day. */
export const visibility = (w: Weather) => 1 - Math.max(0.45 * w.fog, 0.3 * w.rain);
/** What is left of the tires' hold, and of the brakes. */
export const roadGrip = (w: Weather) => 1 - 0.22 * Math.min(1, w.rain * 2);
