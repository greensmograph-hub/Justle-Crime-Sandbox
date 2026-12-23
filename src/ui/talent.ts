import type { Game } from '../game/game';
import { FURN, TALENT } from '../sim/data';
import { money } from '../sim/sim';
import { allWaiting, catchKnown, gradeKnown, inUse, piecesIn, prospectOf, sign, signPrice, spotAt, spotLots, standGame, turnAway, waitingAt, whyClosed, GRADES, TRADES, VENUE, type Prospect, type Venue } from '../sim/talent';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Panel, Row, View } from './panel';

const gradeText = (p: Prospect) => (gradeKnown(p) ? GRADES[p.grade] : 'Not sized up');
const catchText = (g: Game, p: Prospect) => (!catchKnown(g.sim, p) ? 'Too soon to say if anything is wrong with them' : p.catch === 'thief' ? 'Light fingers: they will rob you' : p.catch === 'talker' ? 'Asks too much: they are talking to somebody' : 'Nothing wrong that you can see');
const rowsFor = (g: Game, p: Prospect): Row[] => {
  const { sim } = g, who = sim.state.people[p.who], T = TRADES[p.trade];
  return [{ chips: [{ text: T.label }, { text: gradeText(p) }, ...(catchKnown(sim, p) && p.catch ? [{ text: 'Trouble', tone: 'bad' as const }] : [])] }, { p: `${T.note}. ${catchText(g, p)}. A night at your tables tells you more, and so does a game.` },
    { label: 'Stand them a game', note: money(TALENT.game), off: p.played === sim.state.day || sim.state.dirty < TALENT.game, run: () => standGame(sim, p) },
    { label: `Sign ${who.first} on`, main: true, note: `${money(signPrice(p))} to start`, run: () => sign(sim, p) },
    { label: 'Send them on their way', run: () => turnAway(sim, p) }];
};
function card(g: Game, panel: Panel, p: Prospect, v: Venue) {
  const who = g.sim.state.people[p.who];
  panel.open(() => ({ title: g.sim.name(who), tone: 'you', sub: 'Looking for work', rows: [...(g.sim.state.x.talent.waiting.includes(p) ? rowsFor(g, p) : [{ p: who.crew ? 'On your payroll.' : 'Gone.' }]), { h: '' }, { label: `Back to the ${VENUE[v]}`, run: () => openSpot(g, panel, p.lot, v) }] }));
}
export function openSpot(g: Game, panel: Panel, lot: number, v: Venue) {
  const { sim } = g;
  panel.open((): View => {
    const s = spotAt(sim, lot, v), why = whyClosed(sim, lot, v), all = piecesIn(sim, lot, v), on = inUse(sim, lot, v), waiting = waitingAt(sim, lot, v), guarded = sim.guards(sim.bizAt(lot)!).length > 0;
    return { title: `Your ${VENUE[v]}`, tone: 'you', sub: sim.lotName(lot), rows: [
      { h: 'Tonight', tone: 'goal' }, { p: why ? `${why}.` : `Open. ${Math.max(s.crowd, waiting.length)} playing.` }, { row: [{ label: 'Doors open', on: s.open, run: () => { s.open = !s.open; if (!s.open) s.crowd = 0; return s.open ? 'Open for business.' : 'Closed. Nobody comes in.'; } }] },
      { p: `Taken so far ${money(s.take)}, last night ${money(s.last)}. It is left here as cash at closing.` },
      { h: 'Looking for work', tone: 'you', n: waiting.length }, ...(waiting.length ? [{ tiles: waiting.map(p => ({ label: sim.name(sim.state.people[p.who]), note: TRADES[p.trade].label, chips: [{ text: gradeText(p) }, ...(catchKnown(sim, p) && p.catch ? [{ text: 'Trouble', tone: 'bad' as const }] : [])], detail: `${catchText(g, p)}.`, run: () => card(g, panel, p, v) })) }] : [{ p: 'Nobody yet. New faces turn up as it opens.' }]),
      { h: 'Equipment', tone: 'cash', n: `${on.length} / ${all.length} in use` }, ...all.map(f => ({ p: `${FURN[f.kind].name}${on.includes(f) ? '' : ': idle, needs a manager'}` })),
      { h: 'Trouble', tone: 'bad' }, { p: guarded ? 'A guard is on shift, so nobody starts anything.' : `${v === 'hall' ? 'Fights' : 'Coin box thieves'} can cost a night's takings. A guard posted here stops it, a camera makes it rare.` },
    ] };
  });
}
export const talentScreen: Screen = {
  meet(g, a) {
    const p = a.person && prospectOf(g.sim, a.person.id); if (!p) return null;
    return { title: g.sim.name(a.person!), tone: 'you', sub: 'Looking for work', rows: rowsFor(g, p) };
  },
  // Nothing shows until the player has a hall or a den of their own.
  page: { Empire: (g, panel) => {
    const { sim } = g, rows: Row[] = [];
    for (const v of ['hall', 'den'] as Venue[]) for (const lot of spotLots(sim, v)) rows.push({ label: `Your ${VENUE[v]}`, note: `${sim.lotName(lot)} · ${allWaiting(sim).filter(p => p.lot === lot && (p.trade === 'muscle') === (v === 'hall')).length} looking for work`, run: () => openSpot(g, panel, lot, v) });
    return rows.length ? [{ h: 'Pool hall and gaming den', tone: 'you' }, ...rows, { label: 'Mark them on your map', run: () => { const v = spotLots(sim, 'hall')[0] ?? spotLots(sim, 'den')[0], lot = lotOf(v); g.waypoint = { ...lotPoint(g.city.lots[lot], 0), label: sim.directions(lot) }; return 'Marked on your map.'; } }] : [];
  } },
};
