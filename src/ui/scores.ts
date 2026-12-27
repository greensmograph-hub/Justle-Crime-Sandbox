import type { Game } from '../game/game';
import { WEAPONS } from '../sim/arms';
import { lotPoint } from '../world/city';
import { crewName } from '../sim/rivals';
import { GEAR, WORK, spareGear, type Gear } from '../sim/rough';
import { SCORES, planSpoil, targetsFor, answerCall, caller, chance, choices, crewsFor, guarded, handsFor, knowsScore, ownChance, payTipster, payWatch, said, sendOn, sendOwn, there, tip, title, when, wont, type How, type Run, type Score } from '../sim/scores';
import { money, type Person } from '../sim/sim';
import { SELL } from '../sim/corners';
import { SABOTAGE, safeFrom, testCorner, trustIn, isBad } from '../sim/sabotage';
import { rivalName } from '../sim/pricewar';
import { worked } from '../sim/corners';
import { marks } from '../sim/sabotage';
import type { Screen } from './features';
import { bankRows, banksOpen } from './heist';
import type { Panel, Row } from './panel';
import { sideTone } from './tone';

/** The score being planned, what goes with them, who, and how. The rules are in src/sim/scores.ts. */
interface Planned extends How { open: number; has: Gear[]; who: number[] }
const picked = new WeakMap<Game, Planned>();
const near5 = (n: number) => `${Math.round(n * 20) * 5}%`;
const LEND: Gear[] = ['gun', 'swing', 'car', 'phones'];
const call = (g: Game, r: Run): Row[] => [{ p: said(g.sim, r) }, ...choices(r).map(c => ({ label: c.label, note: c.note, main: c.key !== 'walk', run: () => answerCall(g.sim, r, c.key) }))];
/** The phone ringing from a job. */
export function openCall(g: Game, panel: Panel, id: number) {
  panel.open(() => {
    const r = g.sim.state.x.scores.runs.find(q => q.score.id === id), who = r && caller(g.sim, r);
    return { title: who ? `${who.first} is calling` : 'Call over', sub: r ? title(g.sim, r.score) : undefined, tone: 'bad', single: true, rows: r?.stage === 'call' ? call(g, r) : [{ p: 'They have hung up.' }] };
  });
}
/** Planning who goes, how, and with what. */
function plan(g: Game, q: Score, now: Planned): Row[] {
  const { sim } = g, spare = spareGear(sim), hands = handsFor(sim), crews = crewsFor(sim);
  now.has = now.has.filter(k => spare[k]); now.who = now.who.filter(id => hands.some(p => p.id === id));
  const what: Partial<Record<Gear, string | null>> = { gun: spare.gun && `Your ${WEAPONS[spare.gun].name.toLowerCase()}`, swing: spare.swing && `Your ${WEAPONS[spare.swing].name.toLowerCase()}`, car: spare.car && `Your ${spare.car.kind}`, phones: spare.phones ? 'They keep those' : null };
  const how: How = { loud: now.loud, night: now.night && q.opens === undefined }, sent = <T extends { ok: boolean }>(r: T) => { if (r.ok) { now.has = []; now.who = []; now.open = -1; } return r; };
  const rows: Row[] = [{ seg: [{ label: 'Quiet', on: !now.loud, run: () => { now.loud = false; } }, { label: 'Loud', on: !!now.loud, run: () => { now.loud = true; } }] },
    { p: now.loud ? 'Weapons out. They carry off more, and people find out who it was.' : 'In and out. It goes better after dark, and is harder to trace.' }];
  if (q.opens === undefined) rows.push({ seg: [{ label: 'Go now', on: !now.night, run: () => { now.night = false; } }, { label: 'After dark', on: !!now.night, run: () => { now.night = true; } }] });
  rows.push(...LEND.filter(k => what[k]).map(k => ({ label: `Lend them ${GEAR[k].toLowerCase()}`, on: now.has.includes(k), note: what[k]!, run: () => { now.has = now.has.includes(k) ? now.has.filter(o => o !== k) : [...now.has, k]; } })));
  if (hands.length) {
    rows.push({ h: 'Your own people', tone: 'you' }, ...hands.map(p => ({ label: sim.name(p), on: now.who.includes(p.id), note: 'Off their work until it is done', run: () => { now.who = now.who.includes(p.id) ? now.who.filter(id => id !== p.id) : [...now.who, p.id].slice(-SCORES.most); } })));
    if (now.who.length) { const who = now.who.map(id => sim.state.people[id]); rows.push({ label: `Send ${who.map(p => p.first).join(' and ')}`, main: true, note: `About ${near5(ownChance(sim, who, q, now.has, 0, how))} it works${q.kind === 'spoil' ? '' : ' · you keep it all'}`, run: () => sent(sendOwn(sim, now.who, q, now.has, how)) }); }
  }
  if (crews.length) rows.push({ h: 'A corner crew', tone: 'you' }, ...crews.map(c => { const why = wont(sim, c); return { label: `Send ${crewName(sim, c)} · ${money(WORK.rob.cost)}`, note: why ?? `About ${near5(chance(sim, c, q, now.has, 0, how))} it works${q.kind === 'spoil' ? '' : ` · they keep ${Math.round((1 - SCORES.share) * 100)}%`}`, off: !!why, run: () => sent(sendOn(sim, c, q, now.has, how)) }; }));
  rows.push({ tip: `Whoever goes rings you from the spot, and you say what they do. If it goes wrong, what you lent is gone, and your own people can be hurt or arrested. A corner crew is harder to trace back to you. ${q.kind === 'spoil' ? `A cut batch sells for ${SABOTAGE.bad} days. Charge more on your corners and buyers go to them, try it, and stop coming back.` : `Whoever tipped you wants ${Math.round(SCORES.tipster * 100)}%.`}` });
  return rows;
}
function card(g: Game, q: Score): Row[] {
  const { sim } = g, s = sim.state, now = picked.get(g) ?? { open: -1, has: [], who: [] }; picked.set(g, now);
  const rows: Row[] = [{ h: title(sim, q), tone: q.gang ? sideTone(q.gang) : 'cash' }, { chips: q.kind === 'spoil' ? [{ text: `Stock at ${sim.lotName(q.lot)}` }, { text: q.watched ? 'Watched' : 'Not watched yet' }] : [
    { text: q.watched ? `${money(there(sim, q))} there` : `About ${money(q.said)}, they say`, tone: 'cash' }, { text: !q.watched ? 'Who minds it: not known' : guarded(sim, q) ? (q.kind === 'takings' ? 'Alarmed' : 'Minded') : 'Nobody minding it', tone: q.watched && guarded(sim, q) ? 'bad' : 'plain' },
    { text: q.opens !== undefined ? when(sim, q) : `Good for ${Math.max(1, Math.ceil((q.until - sim.now()) / 24))}d`, tone: q.opens !== undefined ? 'goal' : 'plain' }, { text: `From ${sim.name(s.people[q.from])}` }] }];
  rows.push({ label: 'Go yourself', note: q.mine ? 'Marked on your map' : q.kind === 'spoil' ? 'Marks the place. Get at their stock yourself' : q.x === undefined ? 'Marks the place. The money is in the back room' : 'Marks the spot. Be there in time', on: q.mine, run: () => { q.mine = true; g.waypoint = { ...(q.x === undefined ? lotPoint(g.city.lots[q.lot], 1.6) : { x: q.x, z: q.z! }), label: sim.lotName(q.lot) }; return 'Marked on your map.'; } });
  if (!q.watched) rows.push({ label: q.watch ? 'Somebody is watching it' : `Have it watched · ${money(SCORES.watch)}`, note: q.kind === 'spoil' ? 'Better odds for whoever goes' : 'Tells you what is there and who minds it', off: !!q.watch || s.dirty < SCORES.watch, run: () => payWatch(sim, q) });
  if (!crewsFor(sim).length && !handsFor(sim).length) return rows;
  return now.open !== q.id ? [...rows, { label: 'Send somebody', note: 'They ring you from there', run: () => { now.open = q.id; } }] : [...rows, ...plan(g, q, now)];
}
/** Rivals selling near the player's corners: who can be got at, how they stand, and testing the player's own goods. */
function supply(g: Game): Row[] {
  const { sim } = g, all = marks(sim), open = targetsFor(sim), rows: Row[] = [];
  if (all.length) rows.push({ h: 'Rival supply', tone: 'bad' }, ...all.flatMap((m): Row[] => [{ p: `${rivalName(sim, m.rival).replace(/^./, c => c.toUpperCase())} sell ${SELL[m.good].name.toLowerCase()} near ${sim.city.corners[m.corner].name}. Buyers' trust in them: ${Math.round(trustIn(sim, m.key))}%${isBad(sim, m.key) ? ', and falling' : ''}.` },
    ...(open.some(o => o.key === m.key) ? [{ label: `Sabotage ${rivalName(sim, m.rival)}`, note: 'Cut their batch. Buyers who stop trusting them come to you', run: () => planSpoil(sim, m) }] : [])]));
  const mine = worked(sim).filter(c => all.some(m => m.corner === c) || (sim.state.x.sabotage.mine[c] ?? 100) < 100);
  rows.push(...mine.map(c => ({ label: `Test your product on ${sim.city.corners[c].name} · ${money(SABOTAGE.test)}`, note: safeFrom(sim, c) ? 'Nobody can slip anything past here' : 'Stops a rival getting bad product into your stock', off: safeFrom(sim, c) || sim.state.dirty < SABOTAGE.test, run: () => testCorner(sim, c) })));
  return rows;
}
/** The cut a tipster is waiting for. */
function cut(g: Game, p: Person): Row[] {
  const o = g.sim.state.x.scores.owed[p.id]; if (!o) return [];
  return [{ label: `Here's your cut · ${money(o.n)}`, note: `${g.sim.name(p)} tipped you. ${Math.max(1, Math.ceil((o.by - g.sim.now()) / 24))} days to pay`, off: g.sim.state.dirty < o.n, run: () => payTipster(g.sim, p) }];
}
export const scoresScreen: Screen = {
  tab: {
    name: 'Scores', tone: 'bad', show: g => { const x = g.sim.state.x.scores; return x.list.length > 0 || x.runs.length > 0 || Object.keys(x.owed).length > 0 || marks(g.sim).length > 0 || banksOpen(g); },
    rows(g) {
      const x = g.sim.state.x.scores, owed = Object.keys(x.owed).flatMap(id => cut(g, g.sim.state.people[+id]));
      return [...(owed.length ? [{ h: 'Owed for tips', tone: 'cash' } as Row, ...owed] : []), ...x.runs.flatMap((r): Row[] => [{ h: title(g.sim, r.score), tone: 'bad' }, ...(r.stage === 'call' ? call(g, r) : [{ p: r.stage === 'out' ? `${caller(g.sim, r)?.first ?? 'Your crew'} is on the way, and will ring.` : `${caller(g.sim, r)?.first ?? 'Your crew'} is inside.` }])]), ...x.list.flatMap(q => card(g, q)), ...bankRows(g), ...supply(g)];
    },
  },
  talk: (g, p) => { const owes = cut(g, p), knows = knowsScore(g.sim, p); return owes.length || knows ? [{ h: 'Word on the street', tone: 'you' }, ...owes, ...(knows ? [{ label: 'Heard of anything worth taking?', note: 'Money somebody is sitting on', run: () => tip(g.sim, p) }] : [])] : []; },
  hud: g => (g.sim.state.x.scores.runs.some(r => r.stage === 'call') ? [{ text: 'Your people are on the line. Answer under Jobs on your phone', tone: 'bad' }] : []),
};
