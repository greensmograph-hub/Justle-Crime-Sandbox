import type { Game } from '../game/game';
import { FURN, GAMBLING, GAMES, KNACKS, TRAITS, type GameKind } from '../sim/data';
import { ask, asksFor, debtorOf, denAt, denLots, forgive, inRoom, isNight, knackOf, lean, managerOf, nameWord, putBank, raidRisk, running, skillOf, tablesIn, takeBank, throwOut, whyShut, worstWin, type Gambler } from '../sim/gambling';
import { money, type Person } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Panel, Row, View } from './panel';

const ALL = 1e9, percent = (n: number) => `${Math.round(n * 100)}%`, net = (n: number) => `${n < 0 ? 'down' : 'up'} ${money(Math.abs(n))}`;
const total = (o: Record<number, number>) => Object.values(o).reduce((a, b) => a + b, 0);
/** What the player has worked out about somebody. Managers are quicker to spot it. */
const known = (g: Game, r: Gambler) => r.nights > 2 || !!managerOf(g.sim, r.den);
const days = (g: Game, due: number) => { const h = Math.max(0, Math.ceil(due - g.sim.now())); return h > 24 ? `${Math.ceil(h / 24)} days` : `${h}h`; };
function standing(g: Game, r: Gambler) {
  if (r.promise) return `settling up, ${days(g, r.promise.due)} left`;
  return [r.debt >= 1 ? `owes ${money(r.debt)}` : 'owes nothing', r.stuck >= 0 ? 'out of credit' : r.here ? 'playing now' : '', known(g, r) ? TRAITS[r.trait].label.toLowerCase() : ''].filter(Boolean).join(' · ');
}

/** Everything you can do about somebody who plays at your house. */
function debtRows(g: Game, r: Gambler): Row[] {
  const { sim } = g, p = sim.state.people[r.who], rows: Row[] = [{ h: 'Your gambling house', tone: 'bank', n: r.debt >= 1 ? `owes ${money(r.debt)}` : undefined }];
  rows.push({ p: `Plays at ${sim.lotName(r.den)}, ${net(r.up)} on you over ${r.nights} ${r.nights === 1 ? 'night' : 'nights'}. ${known(g, r) ? `${TRAITS[r.trait].label}: ${TRAITS[r.trait].note.toLowerCase()}.` : 'You are still working them out.'}` });
  if (r.promise) { rows.push({ p: `Promised to settle ${money(r.promise.debt)} within ${days(g, r.promise.due)}. ${percent(r.promise.chance)} likely to come through.` }); return rows; }
  const asks = asksFor(sim, r);
  if (asks.length) rows.push({ p: 'Settle what they owe. If they let you down, they run and the debt is gone.' }, ...asks.map(a => ({ label: a.label, note: [a.note, `${percent(a.chance)} likely`, `${a.days} ${a.days === 1 ? 'day' : 'days'}`].filter(Boolean).join(' · '), run: () => ask(sim, r, a.kind) })));
  if (r.debt >= 1) rows.push(
    { label: 'Forgive it and lend more', note: `Trust up${r.tier < 2 ? `, and next time they can owe ${money(GAMBLING.credit[r.tier + 1])}` : ''}`, run: () => forgive(sim, r) },
    { label: 'Lean on them', tone: 'bad', note: r.leaned ? 'Done' : 'Trust -12, more likely to come through', off: r.leaned, run: () => { const q = lean(sim, r); if (q.ok) g.commit(3); return q; } });
  rows.push({ label: `Throw ${p.first} out`, tone: 'bad', note: r.debt >= 1 ? 'You lose what they owe' : `Barred for ${GAMBLING.barred} days`, run: () => throwOut(sim, r) });
  return rows;
}
function regular(g: Game, panel: Panel, r: Gambler) {
  const { sim } = g, p = sim.state.people[r.who];
  panel.open(() => ({ title: sim.name(p), tone: 'bank', sub: `${p.job === 'owner' ? sim.lotName(p.lot) : 'street'} · ${sim.trustWord(p.rel)} (${p.rel > 0 ? '+' : ''}${p.rel})`, rows: [...(sim.state.x.gambling.regulars.includes(r) ? debtRows(g, r) : [{ p: 'They no longer play here.' }]), { h: '' }, { label: 'Back to the house', run: () => openHouse(g, panel, r.den) }] }));
}

export function openHouse(g: Game, panel: Panel, lot: number) {
  const { sim } = g, s = sim.state;
  panel.open((): View => {
    const d = denAt(sim, lot), why = whyShut(sim, lot), on = running(sim, lot), m = managerOf(sim, lot), regulars = s.x.gambling.regulars.filter(r => r.den === lot).sort((a, b) => b.debt - a.debt), night = isNight(s.hour), raid = s.x.gambling.raid, risk = raidRisk(sim, lot), b = sim.bizAt(lot)!, rows: Row[] = [];
    if (raid?.lot === lot) rows.push({ p: `Police will be here in ${Math.max(1, Math.ceil(raid.eta * 20))} seconds. Close the doors and they find nothing.` });
    rows.push({ h: 'Tonight', tone: 'goal' }, { p: why ? `${why}.` : `Open. ${d.crowd} playing, ${inRoom(sim, lot).length} of them regulars.` }, { p: `${nameWord(d.name)}. Heat here is ${Math.round(s.heat[sim.district(lot)])}, ${risk ? `a ${percent(risk)} chance of a police raid each night` : 'too low for the police to care'}.` },
      { row: [{ label: 'Doors open', on: d.open, run: () => { d.open = !d.open; if (!d.open) { d.crowd = 0; for (const r of inRoom(sim, lot)) r.here = false; } return d.open ? 'Open for business.' : 'Closed. Nobody comes in.'; } }, { label: 'Lend to regulars', on: d.credit, run: () => { d.credit = !d.credit; return d.credit ? 'Regulars can play on your money.' : 'Cash only.'; } }] });
    const worst = worstWin(sim, lot);
    rows.push({ h: 'Bank', tone: 'bank', n: money(d.bank) }, { p: `Winners are paid from here.${worst > 1500 ? ` One lucky spin could cost ${money(worst)}.` : ''} If it runs dry, the house shuts for the night and its name suffers.` },
      { row: [200, 1000, ALL].map(n => ({ label: n === ALL ? 'Put it all in' : `Put in ${money(n)}`, off: s.dirty < 1, run: () => putBank(sim, lot, n) })) }, { row: [200, 1000, ALL].map(n => ({ label: n === ALL ? 'Take it all' : `Take ${money(n)}`, off: d.bank < 1, run: () => takeBank(sim, lot, n) })) });
    rows.push({ h: 'Tables', tone: 'cash', n: `${on.length} / ${tablesIn(sim, lot).length} running` }, ...tablesIn(sim, lot).map(f => {
      const x = (night ? d.tonight : d.last)[f.id], q = GAMES[f.kind as GameKind]; return { p: `${FURN[f.kind].name}: ${!on.includes(f) ? 'idle, needs a manager' : x === undefined ? (f.kind === 'bookdesk' && d.book ? `${money(d.book)} riding on tonight's game` : 'nothing yet') : `${x < 0 ? 'lost' : 'made'} ${money(Math.abs(x))} ${night ? 'so far tonight' : 'last night'}`}. ${money(q.upkeep)} a night to run.` };
    }));
    if (!night && Object.keys(d.last).length) rows.push({ p: `Last night came to ${money(total(d.last))} before running costs.` });
    const drink = b.store.topshelf >= 1 ? 'fake top shelf' : b.store.hooch >= 1 ? 'moonshine' : ''; rows.push({ p: drink ? `Serving ${drink} from the racks. People bet more.` : 'Moonshine or fake top shelf on a rack here makes people bet more. Sofas, lamps and a TV bring more of them in.' });
    rows.push({ h: 'Manager', tone: 'you' });
    if (m) rows.push({ p: `${sim.name(m)}, house skill ${skillOf(sim, m)} of 3. ${KNACKS[knackOf(m)].label}: ${KNACKS[knackOf(m)].note.toLowerCase()}. Each morning they top the bank up from your cash or send you what is over.` }, { row: [500, 1000, 2500, 5000].map(n => ({ label: `Keep ${money(n)}`, on: d.float === n, run: () => { d.float = n; return `${m.first} keeps ${money(n)} in the bank.`; } })) });
    else {
      rows.push({ p: `Without one only ${GAMBLING.alone} tables run and you move the money yourself.` });
      const crew = sim.crew(); if (!crew.length) rows.push({ p: 'Hire somebody from the street first.' });
      for (const p of crew) rows.push({ label: `Put ${sim.name(p)} in charge`, note: `${KNACKS[knackOf(p)].label.toLowerCase()} · now ${p.crew === 'idle' ? 'free' : p.crew}`, run: () => { sim.assign(p, 'manager', lot); return `${p.first} runs the house now.`; } });
    }
    rows.push({ h: 'Regulars', tone: 'you', n: `${regulars.length} / ${GAMBLING.regulars}` });
    if (!regulars.length) rows.push({ p: 'People who like the place start coming every night. Once they owe you, you can ask for more than money.' });
    for (const r of regulars) rows.push({ label: sim.name(s.people[r.who]), tone: r.stuck >= 0 && !r.promise ? 'goal' : undefined, note: standing(g, r), run: () => regular(g, panel, r) });
    return { title: 'Gambling house', tone: 'bank', sub: `${sim.lotName(lot)} · You have ${money(s.dirty)} cash`, rows };
  });
}
const about = (g: Game, p: Person): Row[] => { const r = debtorOf(g.sim, p); return r ? debtRows(g, r) : []; };
const mark = (g: Game, lot: number) => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label: g.sim.lotName(lot) }; return 'Marked on your map.'; };

/** Gambling houses on the phone, and debts in conversation. */
export const gamblingScreen: Screen = {
  tab: {
    name: 'Tables', tone: 'bank', show: g => denLots(g.sim).length > 0 || g.sim.state.x.gambling.regulars.length > 0 || g.sim.state.x.gambling.cars.length > 0,
    rows(g) {
      const { sim } = g, G = sim.state.x.gambling, rows: Row[] = [{ h: 'Gambling houses', tone: 'bank', n: denLots(sim).length }], owing = G.regulars.filter(r => r.debt >= 1 || r.promise).sort((a, b) => b.debt - a.debt);
      for (const lot of denLots(sim)) { const d = denAt(sim, lot); rows.push({ label: sim.lotName(lot), note: `${whyShut(sim, lot) ?? `open, ${d.crowd} playing`} · ${money(d.bank)} in the bank · last night ${net(total(d.last))}`, run: () => mark(g, lot) }); }
      rows.push({ h: 'Who owes you', tone: 'goal', n: money(owing.reduce((n, r) => n + r.debt, 0)) }); if (!owing.length) rows.push({ p: 'Nobody yet.' }); else rows.push({ p: 'Talk to them in person, or go through the book at a table in the house.' });
      for (const r of owing) { const p = sim.state.people[r.who]; rows.push({ label: sim.name(p), note: standing(g, r), run: () => mark(g, p.job === 'owner' ? p.lot : r.den) }); }
      for (const c of G.cars) rows.push({ label: 'A car is waiting for you', note: sim.lotName(c.lot), run: () => mark(g, c.lot) });
      return rows;
    },
  },
  talk: (g, p) => about(g, p),
  shop: (g, b, p, panel) => [...about(g, p), ...(b.faction === 0 && tablesIn(g.sim, b.lot).length ? [{ label: 'Run the gambling house', main: true, run: () => openHouse(g, panel, b.lot) }] : [])],
  hud(g) { const r = g.sim.state.x.gambling.raid; return r && (g.sim.guards(g.sim.bizAt(r.lot)!).length || g.sim.has(r.lot, 'camera') || managerOf(g.sim, r.lot)) ? [{ text: `Police raid on ${g.sim.lotName(r.lot)} in ${Math.max(1, Math.ceil(r.eta * 20))}s. Close it or empty the bank`, tone: 'bad' }] : []; },
};
