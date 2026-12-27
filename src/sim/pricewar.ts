import { clamp } from '../core/rng';
import { opinion, remember, vassal } from './bosses';
import { crowdAt, goodsOf, pitchAt, supply, worked, SELL, type Good, type Pitch } from './corners';
import { wound } from './crew';
import { ITEMS, type Gang } from './data';
import type { Feature } from './features';
import { quiet } from './leverage';
import { POACH } from './poach';
import { gangOn, muscle, pressAt, pushIn, pushOdds, wareOf } from './pressure';
import { riseOf, wareOfCrew } from './rise';
import { TEMPERS, atPeace, crewAt, crewName, low, outfitOf, the, type CornerCrew } from './rivals';
import type { Sim } from './sim';

/**
 * What the player's prices do to whoever sells the same thing a corner or two away. A discount pulls their buyers over, and the
 * longer it goes on the worse they take it: a word, then they move, then they come for the player. A high price sends buyers their
 * way, which calms them. Gangs and small street crews both. The buyers that move are worked out in `pulls`, so that what a rival
 * sells, and what people think of it, can weigh in later.
 */
export const PRICEWAR = {
  /** How much of the pull counts from a corner away, and from two. */ near: [1, 0.5] as const,
  /** A pull this strong counts as a full day of undercutting. */ full: 0.35,
  /** Days of it before they say something, make a move, and have had enough. */ steps: [1, 3, 6] as const,
  /** How fast it is forgotten in a day of charging the usual, and of charging more. */ cools: 1, calms: 2,
  /** Hostility a gang gains for a day of it, and loses for a day of being sent buyers. */ sore: 4, ease: 2,
  /** What a full day's buyers are worth to a gang. */ trade: 40,
  /** What a crew takes off the racks, and how badly the seller gets hurt. */ grab: 8, hurt: [12, 28] as const,
};
export interface Sore { n: number; /** How far they have gone, 0 to 3. */ step: number; /** Set while buyers are being sent their way. */ sent?: boolean }
export interface PriceWar { /** By rival, see `keyOf`. */ sore: Record<string, Sore> }
export type Rival = { gang: Gang; crew?: undefined } | { crew: CornerCrew; gang?: undefined };
export interface Pull { rival: Rival; key: string; /** The player's corner. */ corner: number; good: Good; /** Corners between: 0 for right there or next door, 1 for two away. */ far: 0 | 1; /** The share of a usual crowd that leaves them for the player. Below zero, it goes their way. */ moved: number }

const of = (sim: Sim): PriceWar => sim.state.x.pricewar;
export const keyOf = (r: Rival) => (r.crew ? `c${r.crew.corner}` : `g${r.gang}`);
export const soreOf = (sim: Sim, r: Rival): Sore => of(sim)?.sore[keyOf(r)] ?? { n: 0, step: 0 };
export const rivalName = (sim: Sim, r: Rival) => (r.crew ? crewName(sim, r.crew) : low(sim, r.gang));
/** Street crews that sell for themselves. The ones the player backs are on the same side until they turn. */
const against = (sim: Sim, c: CornerCrew) => !c.hustle && c.state === 'here' && (!riseOf(sim, c) || riseOf(sim, c)!.standing === 'war');
/** Who sells a product on a corner or two from here, and how far off the closest of theirs is. */
export function neighbors(sim: Sim, corner: number, good: Good): { rival: Rival; far: 0 | 1 }[] {
  const all = sim.city.corners, out = new Map<string, { rival: Rival; far: 0 | 1 }>();
  const look = (c: number, far: 0 | 1) => {
    const found: Rival[] = [], g = pressAt(sim, c)?.gang ?? gangOn(sim, c), crew = crewAt(sim, c);
    if (g && !vassal(sim, g) && !outfitOf(sim, g).gone && wareOf(sim, g) === good) found.push({ gang: g });
    if (crew && against(sim, crew) && wareOfCrew(sim, crew) === good) found.push({ crew });
    for (const rival of found) if (!out.has(keyOf(rival))) out.set(keyOf(rival), { rival, far });
  };
  const next = [corner, ...all[corner].adj]; next.forEach(c => look(c, 0));
  for (const c of new Set(all[corner].adj.flatMap(q => all[q].adj))) if (!next.includes(c)) look(c, 1);
  return [...out.values()];
}
/** Where buyers are moving between a corner of the player's and the rivals round it, at what is charged there now. */
export function pulls(sim: Sim, corner: number, q: Pitch): Pull[] {
  const moved = crowdAt(sim, corner) - 1;
  return goodsOf(q).flatMap(good => neighbors(sim, corner, good).map(({ rival, far }) => ({ rival, key: keyOf(rival), corner, good, far, moved: moved * PRICEWAR.near[far] })));
}
/** Everything the player is pulling, over the corners that sold something. */
const allPulls = (sim: Sim) => worked(sim).flatMap(c => { const q = pitchAt(sim, c)!; return q.last.n + q.today.n > 0 ? pulls(sim, c, q) : []; });
/** How a rival's own crowd stands, against the usual: fewer while the player undercuts them, more while the player charges more. */
export const rivalCrowd = (sim: Sim, r: Rival) => { if (!Object.keys(sim.state.x.corners.asks ?? {}).length) return 1; const k = keyOf(r); return clamp(1 - allPulls(sim).filter(p => p.key === k).reduce((n, p) => n + p.moved, 0), 0.5, 1.5); };
/** How much readier a gang is to push in on the player's corners over prices. */
export const priceMood = (sim: Sim, g: Gang) => { const s = soreOf(sim, { gang: g }); return s.sent ? 0.4 : 1 + Math.min(2, s.n * 0.4); };

const say = (sim: Sim, text: string, tone: 'good' | 'bad' | 'info' = 'info') => { sim.report(text); sim.say(text, tone); };
/** A gang's move, one step further. */
function gangStep(sim: Sim, g: Gang, step: number, at: Pull) {
  const s = sim.state, name = sim.city.corners[at.corner].name, what = SELL[at.good].name.toLowerCase();
  if (step === 1) say(sim, `Word from ${low(sim, g)}: your ${what} on ${name} is going too cheap, and it is their buyers you are getting`, 'bad');
  else if (step === 2) { say(sim, `${the(sim, g)} are not letting you take their buyers. Watch ${name}`, 'bad'); if (!pressAt(sim, at.corner) && pushOdds(sim, at.corner, g) > 0) pushIn(sim, at.corner, g); }
  else { s.hostility[g] = clamp(Math.max(s.hostility[g] + 20, 70), 0, 100); say(sim, `${the(sim, g)} have lost enough money to your prices. They are coming for you`, 'bad'); }
}
/** A street crew's move: words first, then they go for the seller and what is on the racks. A guard on the corner stops that. */
function crewStep(sim: Sim, c: CornerCrew, step: number, at: Pull) {
  const s = sim.state, name = sim.city.corners[at.corner].name, who = crewName(sim, c), Who = `${who[0].toUpperCase()}${who.slice(1)}`, q = pitchAt(sim, at.corner)!, p = s.people[q.who], guard = muscle(sim, at.corner)[0];
  sim.feel(s.people[c.boss], -5 * step, 'You undercut them');
  if (step === 1) { say(sim, `${Who} say you are stealing their buyers with cheap ${SELL[at.good].name.toLowerCase()} on ${name}`, 'bad'); return; }
  c.paid = false;
  if (guard) { say(sim, `${Who} came round ${name} about your prices. ${guard.first} sent them home`, 'good'); return; }
  const b = sim.bizAt(p.post), { item } = supply(sim, p, at.good), n = b ? Math.min(PRICEWAR.grab, Math.floor(b.store[item])) : 0; if (b && n > 0) b.store[item] -= n;
  say(sim, `${Who} jumped ${p.first} on ${name} over your prices${n > 0 ? `, and took ${n} ${ITEMS[item].name.toLowerCase()}` : ''}`, 'bad'); wound(sim, p, sim.rng.range(...PRICEWAR.hurt), `by ${who}`);
}
function day(sim: Sim) {
  const x = of(sim), s = sim.state, found = allPulls(sim), by = new Map<string, Pull[]>();
  for (const p of found) by.set(p.key, [...(by.get(p.key) ?? []), p]);
  for (const key of new Set([...Object.keys(x.sore), ...by.keys()])) {
    const all = by.get(key) ?? [], moved = all.reduce((n, p) => n + p.moved, 0), t = x.sore[key] ??= { n: 0, step: 0 }, rival = all[0]?.rival;
    delete t.sent;
    if (rival && moved > 0.01) {
      const at = all.reduce((a, b) => (b.moved > a.moved ? b : a)), much = Math.min(2, moved / PRICEWAR.full);
      t.n = Math.min(PRICEWAR.steps[2] + 2, t.n + much);
      const g = rival.gang;
      if (g) {
        const o = outfitOf(sim, g); remember(sim, g, 'undercut'); s.gangCash[g] = Math.max(0, s.gangCash[g] - Math.round(PRICEWAR.trade * much));
        // A truce, a secret held over them, or a new game: they grumble, and that is all.
        const held = atPeace(sim, g) || quiet(sim, g) || s.day < POACH.grace;
        if (!held) s.hostility[g] = clamp(s.hostility[g] + PRICEWAR.sore * much * TEMPERS[o.temper].war, 0, 100);
        const step = PRICEWAR.steps[t.step]; if (step !== undefined && t.n >= step && (t.step === 0 || !held)) gangStep(sim, g, ++t.step, at);
      } else {
        const step = PRICEWAR.steps[t.step]; if (step !== undefined && t.n >= step && (t.step === 0 || s.day >= POACH.grace)) crewStep(sim, rival.crew, ++t.step, at);
        else if (t.step === 3 && sim.rng.chance(0.25)) crewStep(sim, rival.crew, 3, at);
      }
    } else {
      const sending = !!rival && moved < -0.01;
      t.n = Math.max(0, t.n - (sending ? PRICEWAR.calms : PRICEWAR.cools)); if (t.n === 0) t.step = 0;
      if (sending) {
        const much = Math.min(2, -moved / PRICEWAR.full), g = rival.gang; t.sent = true;
        if (g) { if (opinion(sim, g).total < 20) remember(sim, g, 'eased'); s.hostility[g] = Math.max(0, s.hostility[g] - PRICEWAR.ease * much); s.gangCash[g] += Math.round(PRICEWAR.trade * much); }
        else { const boss = s.people[rival.crew.boss]; if (boss.rel < 10) sim.feel(boss, 1, 'Your prices send them buyers', false); }
      }
      if (!t.n && !t.sent) delete x.sore[key];
    }
  }
}
export const pricewar = { fresh: (): PriceWar => ({ sore: {} }), day } satisfies Feature<PriceWar>;
