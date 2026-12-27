import type { Game } from '../game/game';
import { WEAPONS } from '../sim/arms';
import { lotPoint } from '../world/city';
import { crewName } from '../sim/rivals';
import { GEAR, WORK, spareGear, type Gear } from '../sim/rough';
import { SCORES, answerCall, chance, choices, crewsFor, guarded, knowsScore, payWatch, said, sendOn, there, tip, title, wont, type Run, type Score } from '../sim/scores';
import { money } from '../sim/sim';
import type { Screen } from './features';
import type { Panel, Row } from './panel';
import { sideTone } from './tone';

/** What the player would lend the next crew, and the score whose crews are listed. The rules are in src/sim/scores.ts. */
const picked = new WeakMap<Game, { open: number; has: Gear[] }>();
const near5 = (n: number) => `${Math.round(n * 20) * 5}%`;
const LEND: Gear[] = ['gun', 'swing', 'car', 'phones'];
const call = (g: Game, r: Run): Row[] => [{ p: said(g.sim, r) }, ...choices(r).map(c => ({ label: c.label, note: c.note, main: c.key !== 'walk', run: () => answerCall(g.sim, r, c.key) }))];
/** The phone ringing from a job. */
export function openCall(g: Game, panel: Panel, id: number) {
  panel.open(() => {
    const r = g.sim.state.x.scores.runs.find(q => q.score.id === id), c = r && g.sim.state.x.rivals.crews.find(q => q.corner === r.corner);
    return { title: c ? `${g.sim.state.people[c.boss].first} is calling` : 'Call over', sub: r ? title(g.sim, r.score) : undefined, tone: 'bad', single: true, rows: r?.stage === 'call' ? call(g, r) : [{ p: 'They have hung up.' }] };
  });
}
function card(g: Game, q: Score): Row[] {
  const { sim } = g, s = sim.state, now = picked.get(g) ?? { open: -1, has: [] }; picked.set(g, now);
  const spare = spareGear(sim); now.has = now.has.filter(k => spare[k]);
  const rows: Row[] = [{ h: title(sim, q), tone: q.gang ? sideTone(q.gang) : 'cash' }, { chips: [
    { text: q.watched ? `${money(there(sim, q))} there` : `About ${money(q.said)}, they say`, tone: 'cash' }, { text: !q.watched ? 'Who minds it: not known' : guarded(sim, q) ? (q.kind === 'stash' ? 'Minded' : 'Alarmed') : 'Nobody minding it', tone: q.watched && guarded(sim, q) ? 'bad' : 'plain' },
    { text: `Good for ${Math.max(1, Math.ceil((q.until - sim.now()) / 24))}d` }, { text: `From ${sim.name(s.people[q.from])}` }] }];
  rows.push({ label: 'Go yourself', note: q.mine ? 'Marked. The money is in the back room' : 'Marks the place. Watch it from the street, or walk in', on: q.mine, run: () => { q.mine = true; g.waypoint = { ...lotPoint(g.city.lots[q.lot], 1.6), label: sim.lotName(q.lot) }; return 'Marked on your map.'; } });
  if (!q.watched) rows.push({ label: q.watch ? 'Somebody is watching it' : `Have it watched · ${money(SCORES.watch)}`, note: 'Tells you what is there and who minds it', off: !!q.watch || s.dirty < SCORES.watch, run: () => payWatch(sim, q) });
  const crews = crewsFor(sim);
  if (!crews.length) return rows;
  if (now.open !== q.id) return [...rows, { label: 'Send a corner crew', note: 'They ring you from there', run: () => { now.open = q.id; } }];
  const what: Partial<Record<Gear, string | null>> = { gun: spare.gun && `Your ${WEAPONS[spare.gun].name.toLowerCase()}`, swing: spare.swing && `Your ${WEAPONS[spare.swing].name.toLowerCase()}`, car: spare.car && `Your ${spare.car.kind}`, phones: spare.phones ? 'They keep those' : null };
  rows.push(...LEND.filter(k => what[k]).map(k => ({ label: `Lend them ${GEAR[k].toLowerCase()}`, on: now.has.includes(k), note: what[k]!, run: () => { now.has = now.has.includes(k) ? now.has.filter(o => o !== k) : [...now.has, k]; } })),
    ...crews.map(c => { const why = wont(sim, c); return { label: `Send ${crewName(sim, c)} · ${money(WORK.rob.cost)}`, note: why ?? `About ${near5(chance(sim, c, q, now.has))} it works`, off: !!why, run: () => { const r = sendOn(sim, c, q, now.has); if (r.ok) { now.has = []; now.open = -1; } return r; } }; }),
    { tip: `A crew keeps ${Math.round((1 - SCORES.share) * 100)}% of what they bring back. They ring you when they get there, and you say what they do. If it goes wrong, what you lent is gone.` });
  return rows;
}
export const scoresScreen: Screen = {
  tab: {
    name: 'Scores', tone: 'bad', show: g => { const x = g.sim.state.x.scores; return x.list.length > 0 || x.runs.length > 0; },
    rows(g) {
      const x = g.sim.state.x.scores;
      return [...x.runs.flatMap((r): Row[] => [{ h: title(g.sim, r.score), tone: 'bad' }, ...(r.stage === 'call' ? call(g, r) : [{ p: r.stage === 'out' ? 'Your crew is on the way. They will ring.' : 'Your crew is inside.' }])]), ...x.list.flatMap(q => card(g, q))];
    },
  },
  talk: (g, p) => (knowsScore(g.sim, p) ? [{ h: 'Word on the street', tone: 'you' }, { label: 'Heard of anything worth taking?', note: 'Money somebody is sitting on', run: () => tip(g.sim, p) }] : []),
  hud: g => (g.sim.state.x.scores.runs.some(r => r.stage === 'call') ? [{ text: 'Your crew is on the line. Answer under Jobs on your phone', tone: 'bad' }] : []),
};
