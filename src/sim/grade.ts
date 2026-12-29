import { WEAPONS, dropWeapon, hasWeapon, isLongGun, type WeaponId } from './arms';
import { CREW, memberOf, type Skill } from './crew';
import type { Feature } from './features';
import type { Person, Result, Role, Sim } from './sim';

/**
 * How good a worker is at their job, from 0 to 1: what they have learned and what they carry. It sets what they do and what they
 * are paid, so cheap help does part of the work and somebody seasoned and well equipped does nearly all of it. Only guards are
 * graded so far. Another kind of worker needs a line in `GRADED`.
 */
export interface Grading {
  /** Somebody new with nothing in their hands, what each level adds, and each step of the skill that counts. */ base: number; level: number; skill: Skill; step: number;
  /** What they can be given, and what each sort adds. */ gear: Partial<Record<'melee' | 'gun', number>>;
  /** Harder hitting for each level, and with a weapon in their hands. */ hit: number; fight: Partial<Record<'melee' | 'gun', number>>;
  /** Share of the usual wage for the newest, and what each whole point of grade adds to it. */ pay: number; rise: number;
}
export const GRADED: Partial<Record<Role, Grading>> = {
  guard: { base: 0.35, level: 0.05, skill: 'careful', step: 0.03, gear: { melee: 0.1, gun: 0.4 }, hit: 0.08, fight: { melee: 1.25, gun: 1.6 }, pay: 0.25, rise: 0.25 },
};
export const TOP = 0.95;
export interface Kit { /** What each person has been given, by id. */ held: Record<number, WeaponId> }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Kit => sim.state.x.grade;
export const kitOf = (sim: Sim, p: Person): WeaponId | undefined => of(sim)?.held[p.id];

/** `job` and `gear` can be given to see what somebody would be before they are hired or armed. */
export function gradeOf(sim: Sim, p: Person, job: Role = p.crew ?? 'idle', gear = kitOf(sim, p)): number {
  const G = GRADED[job]; if (!G) return 0; const m = memberOf(sim, p);
  return Math.min(TOP, G.base + G.level * (Math.min(m.level, CREW.top) - 1) + G.step * (m.skills[G.skill] ?? 0) + (gear ? G.gear[WEAPONS[gear].slot] ?? 0 : 0));
}
/** What they would be paid a day as `job` carrying `gear`. */
export const wageAs = (sim: Sim, p: Person, job: Role, gear = kitOf(sim, p)) => Math.round((sim.wage(p) / (p.crew ? payShare(p.crew, gradeOf(sim, p)) : 1)) * payShare(job, gradeOf(sim, p, job, gear)));
export const gradeWord = (n: number) => (n < 0.55 ? 'Green' : n < 0.8 ? 'Solid' : 'Seasoned');
/** The share of the usual wage that goes with a grade. */
export const payShare = (job: Role, n: number) => { const G = GRADED[job]; return G ? G.pay + (n - G.base) * G.rise : 1; };

/** What the player has that can be handed over. */
export const spare = (sim: Sim, p: Person) => (Object.keys(WEAPONS) as WeaponId[]).filter(k => k !== 'cutters' && k !== 'shovel' && hasWeapon(sim, k) && kitOf(sim, p) !== k);
/** How many loose handguns (`guns` item) are available in player's hands/pockets, the guard's post, or home racks. */
export function gunsInStock(sim: Sim, p: Person): number {
  const post = p.post >= 0 ? sim.bizAt(p.post) : undefined;
  const home = sim.bizAt(sim.city.home);
  return sim.carrying('guns') + (post?.store.guns ?? 0) + (home && home !== post ? home.store.guns ?? 0 : 0);
}
/** Takes back what somebody carries (stores extra handguns in `guns` stock instead of discarding duplicates). */
export function takeBack(sim: Sim, p: Person): Result {
  const had = kitOf(sim, p); if (!had) return no(`${p.first} has nothing of yours.`); delete of(sim).held[p.id]; back(sim, had, p.post);
  return ok(`${p.first} hands back the ${WEAPONS[had].name.toLowerCase()}.`);
}
function back(sim: Sim, id: WeaponId, postLot = -1) {
  const w = sim.state.weapons;
  if (hasWeapon(sim, id)) {
    if (WEAPONS[id].slot === 'gun' && !isLongGun(id)) {
      const b = (postLot >= 0 ? sim.bizAt(postLot) : undefined) ?? sim.bizAt(sim.city.home);
      if (b && b.faction === 0) b.store.guns = (b.store.guns ?? 0) + 1;
    }
    return;
  }
  if (id === 'bat') w.bat = true; else if (id === 'pistol') w.pistol = true; else sim.state.x.arms.own.push(id);
}
/** Equips a guard directly from your physical `guns` stock (hands, post rack, or home rack) without needing a personal pistol. */
export function equipFromStock(sim: Sim, p: Person): Result {
  if (!p.crew || !GRADED[p.crew]) return no(`${p.first} has no use for it.`);
  const post = p.post >= 0 ? sim.bizAt(p.post) : undefined;
  const home = sim.bizAt(sim.city.home);
  if (sim.carrying('guns') >= 1) sim.spend('guns', 1);
  else if (post && (post.store.guns ?? 0) >= 1) post.store.guns -= 1;
  else if (home && (home.store.guns ?? 0) >= 1) home.store.guns -= 1;
  else return no('No handguns in stock. Get a crate of guns from the rail armory, docks, or county bikers first.');
  if (kitOf(sim, p)) takeBack(sim, p);
  of(sim).held[p.id] = 'pistol';
  return ok(`${p.first} takes a pistol from your stock.`);
}
/** Hands somebody one of the player's own weapons. */
export function equip(sim: Sim, p: Person, id: WeaponId): Result {
  if (!p.crew || !GRADED[p.crew]) return no(`${p.first} has no use for it.`);
  const { name } = WEAPONS[id];
  if (!hasWeapon(sim, id)) return no(`You don't have a ${name.toLowerCase()}.`);
  if (kitOf(sim, p)) takeBack(sim, p);
  dropWeapon(sim, id);
  of(sim).held[p.id] = id; return ok(`${p.first} carries the ${name.toLowerCase()} now.`);
}

export const grade = {
  fresh: (): Kit => ({ held: {} }),
  /** Somebody who leaves hands it back. The dead take it with them. */
  hour(sim) { for (const k of Object.keys(of(sim).held)) { const p = sim.state.people[+k]; if (p.crew) continue; const had = of(sim).held[p.id]; delete of(sim).held[p.id]; if (p.job !== 'gone') back(sim, had, p.post); } },
  bend(sim, what, p) {
    const G = p?.crew && GRADED[p.crew]; if (!p || !G || (what !== 'wage' && what !== 'fight')) return 1;
    if (what === 'wage') return payShare(p.crew!, gradeOf(sim, p));
    const k = kitOf(sim, p);
    const wMult = !k ? 1 : (isLongGun(k) || k === 'magnum') ? 1.85 : WEAPONS[k].slot === 'gun' ? (G.fight.gun ?? 1.6) : (k === 'machete' || k === 'crowbar') ? 1.35 : (G.fight.melee ?? 1.25);
    return (1 + G.hit * (Math.min(memberOf(sim, p).level, CREW.top) - 1)) * wMult;
  },
} satisfies Feature<Kit>;
