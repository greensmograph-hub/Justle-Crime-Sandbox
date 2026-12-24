import type { Game } from '../game/game';
import { WEAPONS, inSlot } from '../sim/arms';
import type { Gang } from '../sim/data';
import { FLEET } from '../sim/routes';
import { GEAR, ROUGH, WORK, askCrew, corners, errands, jobOf, knowsOf, laidUp, odds, oddsWord, refuses, send, spareGear, targets, worksOf, type Gear, type Work } from '../sim/rough';
import { low, type CornerCrew } from '../sim/rivals';
import { money, type Person, type Result, type Sim } from '../sim/sim';
import type { Screen } from './features';
import type { Row } from './panel';
import { sideTone } from './tone';

/** What the player is about to ask a crew for, and what they would lend them. The rules are in src/sim/rough.ts. */
const picked = new WeakMap<Game, { work: Work; has: Gear[] }>();
const near5 = (n: number) => `${Math.round(n * 20) * 5}%`;
/** What a crew can be sent to do, for its card. */
export function workRows(g: Game, c: CornerCrew): Row[] {
  const { sim } = g, job = jobOf(sim, c), p = sim.state.people[c.boss], hold = sim.state.x.rough.holds.find(h => h.corner === c.corner), standing: Row[] = hold ? [{ p: `They stand on ${sim.city.corners[hold.where].name} for you, ${Math.max(1, Math.ceil((hold.until - sim.now()) / 24))} more days.` }] : [];
  if (job) return [{ h: 'Work', tone: 'bad' }, ...standing, { p: `${job.work === 'bust' ? 'They are off to bust a place up' : job.work === 'collect' ? 'They are out collecting' : job.work === 'hit' ? `They are looking for somebody in ${low(sim, job.gang as Gang)}` : job.work === 'rob' ? `They are off to rob ${low(sim, job.gang as Gang)}` : job.work === 'hold' ? `They are taking ${sim.city.corners[job.where].name} for you` : job.work === 'dig' ? `They are digging into ${low(sim, job.gang as Gang)}` : job.work === 'find' ? 'They are out looking' : 'They are on it'}. You'll hear tomorrow morning.` }];
  if (laidUp(sim, c)) return [{ h: 'Work', tone: 'bad' }, ...standing, { p: 'They are in no state to work.' }];
  const all = worksOf(c), first = c.hustle ? 'scam' : 'find', now = picked.get(g) ?? { work: first as Work, has: [] }; picked.set(g, now); if (!all.includes(now.work)) now.work = first;
  const w = now.work, W = WORK[w], spare = spareGear(sim), useful = (Object.keys(GEAR) as Gear[]).filter(k => W.gear[k]); now.has = now.has.filter(k => spare[k] && useful.includes(k)); const n = odds(sim, c, w, now.has), why = refuses(sim, c, w);
  const what: Record<Gear, string | null> = { gun: spare.gun && `Your ${WEAPONS[spare.gun].name.toLowerCase()} and ${ROUGH.rounds} rounds`, swing: spare.swing && `Your ${WEAPONS[spare.swing].name.toLowerCase()}`, car: spare.car && `Your ${spare.car.kind}, worth ${money(FLEET[spare.car.kind].cost)} new`, phones: spare.phones ? 'They keep those' : null, parts: spare.parts ? 'They keep those' : null, discs: spare.discs ? 'They keep those' : null };
  const go = (gang: Gang | 0, where = -1, errand?: string) => (): Result => { const r = send(sim, c, w, gang, now.has, where, errand); if (r.ok) { now.has = []; if (!inSlot(sim, g.weapon)) g.weapon = 0; } return r; };
  return [{ h: 'Work', tone: 'bad', n: money(W.cost) }, ...standing, { seg: all.map(q => ({ label: { hit: 'Hit', rob: 'Rob', hold: 'Hold', find: 'Find', scam: 'Hustle', scrub: 'Scrub', dig: 'Dig', press: 'Press', bust: 'Bust', collect: 'Collect' }[q], on: q === w, run: () => { now.work = q; } })) }, { p: `${W.label}. ${W.note}.` }, { p: W.ask },
    ...useful.map(k => ({ label: `Lend them ${GEAR[k].toLowerCase()}`, on: now.has.includes(k), off: !what[k], note: what[k] ? `${what[k]} · ${now.has.includes('gun') && k === 'swing' ? 'no use next to a gun' : 'better odds'}` : k === 'gun' ? `You need a gun and ${ROUGH.rounds} rounds` : k === 'car' ? 'You need a car for the crew that is empty and not in use' : k === 'phones' ? 'You need two burner phones on you' : k === 'parts' ? 'You need six phone parts on you' : k === 'discs' ? 'You need twenty blank discs on you' : 'You have none', run: () => { now.has = now.has.includes(k) ? now.has.filter(q => q !== k) : [...now.has, k]; } })),
    { meters: [{ label: 'Chance it works', n: n * 100, of: 100, value: `about ${near5(n)}`, tone: n < 0.5 ? 'bad' : n < 0.7 ? 'goal' : 'cash' }] }, { p: `${oddsWord(n)}.${now.has.length ? ' If it goes wrong, what you lent is gone.' : ''}` },
    { tip: `${p.first}'s crew is small and sloppy. Every crew is better at some things than others, and gets better with practice and trust. A bad day can still spoil a good plan: they get beaten up, picked up by police, or lose their nerve. A gang may find out who paid.` },
    ...(why ? [{ p: `${why}.` }] : w === 'find' || w === 'press' || w === 'scam' || w === 'scrub' ? [{ label: 'Send them out', main: true, note: 'You hear tomorrow morning', run: go(0) }]
      : w === 'bust' || w === 'collect' ? errands(sim, w).map(q => ({ label: q.label, note: q.note, run: go(0, -1, q.key) }))
      : w === 'hold' ? corners(sim, c).slice(0, 5).map(q => ({ label: sim.city.corners[q].name, main: false, note: `Counts as yours for ${ROUGH.days} days`, run: go(0, q) }))
      : targets(sim, w).length ? targets(sim, w).map(q => ({ label: `The ${sim.factionName(q)}`, tone: sideTone(q), note: 'They may find out who paid', run: go(q) })) : [{ p: 'You don\'t know any gangs yet.' }])];
}
/** Somebody who trusts the player knows a crew the player hasn't met. */
function ask(sim: Sim, p: Person): Row[] {
  if (p.crew || p.rel < ROUGH.talk || !knowsOf(sim, p)) return [];
  return [{ h: 'Word on the street', tone: 'you' }, { label: 'Who does odd jobs around here?', note: 'The kind you don\'t put in the paper', run: () => askCrew(sim, p) }];
}
export const roughScreen: Screen = { talk: (g, p) => ask(g.sim, p), shop: (g, b, p) => (b.faction > 0 ? [] : ask(g.sim, p)) };
