import type { Game } from '../game/game';
import { BAR, FURN, GAMBLING, GAMES, HOUSE, HOUSE_LEVELS, KNACKS, TRAITS, type GameKind } from '../sim/data';
import { ask, asksFor, debtorOf, denAt, denLots, forgive, hasBar, houseLevel, inRoom, isNight, knackOf, lean, levelLack, levelOf, lowerHouse, managerOf, raiseHouse, nameWord, putBank, raidRisk, running, skillOf, tablesIn, takeBank, throwOut, wages, whyShut, worstWin, type Gambler } from '../sim/gambling';
import { placeOf } from '../sim/seize';
import { whereLives } from '../sim/visits';
import { money, type Person } from '../sim/sim';
import { bookIt, callCab, camerasIn, cutOff, ejectCrook, guardsAt, roughUp, sleepItOff, trouble } from '../sim/crooks';
import { onFloor, onRacks, safeCash, safesIn } from '../sim/cash';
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
  const t = trouble(r); if (t) return [t === 'drunk' ? 'DRUNK' : t === 'thief' ? 'THIEF' : 'CHEAT', r.debt >= 1 ? `owes ${money(r.debt)}` : ''].filter(Boolean).join(' · ');
  return [r.debt >= 1 ? `owes ${money(r.debt)}` : 'owes nothing', r.stuck >= 0 ? 'out of credit' : r.here ? 'playing now' : '', known(g, r) ? TRAITS[r.trait].label.toLowerCase() : ''].filter(Boolean).join(' · ');
}

/** Everything you can do about somebody who plays at your house. */
function debtRows(g: Game, r: Gambler): Row[] {
  const { sim } = g, p = sim.state.people[r.who], rows: Row[] = [{ h: 'Your gambling house', tone: 'bank', n: r.debt >= 1 ? `owes ${money(r.debt)}` : undefined }], t = trouble(r);
  // Somebody caught out gets different choices from somebody who simply owes.
  if (t === 'thief' || t === 'cheat') return [{ h: t === 'thief' ? 'Caught stealing' : 'Caught cheating', tone: 'bad', n: r.stolen ? `${money(r.stolen)} of yours` : undefined },
    { p: `${p.first} has been ${t === 'thief' ? 'helping themselves from your racks and crates' : 'working your tables'} at ${sim.lotName(r.den)}.` },
    { label: 'Turn out their pockets and bar them', note: `Most of it back · barred ${HOUSE.barred} days`, run: () => ejectCrook(sim, r) },
    { label: 'Rough them up', tone: 'bad', note: 'All of it back and then some · police if seen', run: () => { const q = roughUp(sim, r); if (q.ok) g.commit(12); return q; } },
    { label: 'Put it on their slate', note: 'They owe you double, and stop', run: () => bookIt(sim, r) },
    { p: 'Leave them be and they carry on. A guard would have walked them out without a fuss.' }];
  if (t === 'drunk') rows.push({ h: 'Had too much', tone: 'goal' }, { p: 'Loud, betting wild, and one spilled drink from a fight.' },
    { label: 'Cut them off', note: 'Trust -2, they may walk out', run: () => cutOff(sim, r) },
    { label: 'Call them a cab', note: `${money(HOUSE.cab)} · trust +4`, run: () => callCab(sim, r) },
    { label: 'Let them sleep it off', note: sim.has(r.den, 'sofa') ? 'On your sofa · trust +3' : 'Needs a sofa here', off: !sim.has(r.den, 'sofa'), run: () => sleepItOff(sim, r) }, { h: 'What they owe', tone: 'bank' });
  rows.push({ p: `Plays at ${sim.lotName(r.den)}, ${net(r.up)} on you over ${r.nights} ${r.nights === 1 ? 'night' : 'nights'}. ${known(g, r) ? `${TRAITS[r.trait].label}: ${TRAITS[r.trait].note.toLowerCase()}.` : 'You are still working them out.'}` });
  if (r.promise) { rows.push({ p: `Promised to settle ${money(r.promise.debt)} within ${days(g, r.promise.due)}. ${percent(r.promise.chance)} likely to come through.` }); return rows; }
  const place = r.debt >= 1 ? placeOf(sim, p) : null;
  if (place !== null) rows.push({ p: `Can't get the money out of them? Anything of value you take from ${p.job === 'owner' ? sim.lotName(place) : 'their home'} comes off what they owe.` },
    { label: p.job === 'owner' ? 'Mark their business' : 'Mark their home', note: p.job === 'owner' ? sim.lotName(place) : whereLives(sim, p)!, run: () => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(place)], 0), label: p.job === 'owner' ? sim.lotName(place) : `${p.first}'s home` }; return 'Marked on your map.'; } });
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
    const d = denAt(sim, lot), why = whyShut(sim, lot), on = running(sim, lot), m = managerOf(sim, lot), regulars = s.x.gambling.regulars.filter(r => r.den === lot).sort((a, b) => Number(!!trouble(b)) - Number(!!trouble(a)) || b.debt - a.debt), night = isNight(s.hour), raid = s.x.gambling.raid, risk = raidRisk(sim, lot), b = sim.bizAt(lot)!, rows: Row[] = [];
    if (raid?.lot === lot) rows.push({ p: `Police will be here in ${Math.max(1, Math.ceil(raid.eta * 20))} seconds. Close the doors and they find nothing.` });
    rows.push({ h: 'Tonight', tone: 'goal' }, { p: why ? `${why}.` : `Open. ${d.crowd} playing, ${inRoom(sim, lot).length} of them regulars.` }, { p: `${nameWord(d.name)}. Heat here is ${Math.round(s.heat[sim.district(lot)])}, ${risk ? `a ${percent(risk)} chance of a police raid each night` : 'too low for the police to care'}.` },
      { row: [{ label: 'Doors open', on: d.open, run: () => { d.open = !d.open; if (!d.open) { d.crowd = 0; for (const r of inRoom(sim, lot)) r.here = false; } return d.open ? 'Open for business.' : 'Closed. Nobody comes in.'; } }, { label: 'Lend to regulars', on: d.credit, run: () => { d.credit = !d.credit; return d.credit ? 'Regulars can play on your money.' : 'Cash only.'; } }, { label: 'Pour freely', on: !!d.free, run: () => { d.free = !d.free; return d.free ? 'Twice the drink, bigger bets, and more people who have had too much.' : 'Drinks as usual.'; } }] });
    const worst = worstWin(sim, lot);
    rows.push({ h: 'Bank', tone: 'bank', n: money(d.bank) }, { p: `Winners are paid from here.${worst > 1500 ? ` One lucky spin could cost ${money(worst)}.` : ''} If it runs dry, the house shuts for the night and its name suffers.` },
      { row: [200, 1000, ALL].map(n => ({ label: n === ALL ? 'Put it all in' : `Put in ${money(n)}`, off: s.dirty < 1 && s.hand?.item !== 'cash', run: () => putBank(sim, lot, n) })) }, { row: [200, 1000, ALL].map(n => ({ label: n === ALL ? 'Take it all' : `Take ${money(n)}`, off: d.bank < 1, run: () => takeBank(sim, lot, n) })) });
    const loose = onFloor(sim, lot), racked = onRacks(sim, lot), locked = safeCash(sim, lot);
    rows.push({ h: 'Takings', tone: 'cash', n: money(loose + racked + locked) }, { p: `At closing, anything over ${money(d.float)} in the bank is bagged up as cash in this house${safesIn(sim, lot) ? ', into the safe first' : sim.has(lot, 'shelf') ? ', onto the racks' : ', on the floor'}.${loose + racked + locked >= 1 ? ` Now ${money(loose)} on the floor, ${money(racked)} on the racks, ${money(locked)} in the safe.` : ''}` },
      { row: [500, 1000, 2500, 5000].map(n => ({ label: `Keep ${money(n)}`, on: d.float === n, run: () => { d.float = n; return `${money(n)} stays in the bank.`; } })) });
    const cams = camerasIn(sim, lot), watch = guardsAt(sim, lot);
    rows.push({ h: 'Security', tone: 'bad' }, { p: `${cams} ${cams === 1 ? 'camera' : 'cameras'}, ${watch} ${watch === 1 ? 'guard' : 'guards'}, ${safesIn(sim, lot)} ${safesIn(sim, lot) === 1 ? 'safe' : 'safes'}. Cameras and guards catch thieves and cheats (two of each count). A guard walks them and drunks out quietly. A safe keeps the cash from them.` });
    for (const p of sim.crew()) if (p.crew !== 'manager') { const on = p.crew === 'guard' && p.post === lot; rows.push({ label: on ? `${sim.name(p)} is on the door` : `Post ${sim.name(p)} here as a guard`, on, note: on ? 'Click to stand down' : `now ${p.crew === 'idle' ? 'free' : `${p.crew} at ${sim.lotName(p.post)}`}`, run: () => { sim.assign(p, on ? 'idle' : 'guard', lot); return on ? `${p.first} stands down.` : `${p.first} will watch the room.`; } }); }
    if (!sim.crew().some(p => p.crew !== 'manager') && !watch) rows.push({ p: 'Hire somebody from the street to guard the room.' });
    rows.push({ h: 'Tables', tone: 'cash', n: `${on.length} / ${tablesIn(sim, lot).length} running` }, ...tablesIn(sim, lot).map(f => {
      const x = (night ? d.tonight : d.last)[f.id], q = GAMES[f.kind as GameKind]; return { p: `${FURN[f.kind].name}: ${!on.includes(f) ? 'idle, needs a manager' : x === undefined ? (f.kind === 'bookdesk' && d.book ? `${money(d.book)} riding on tonight's game` : 'nothing yet') : `${x < 0 ? 'lost' : 'made'} ${money(Math.abs(x))} ${night ? 'so far tonight' : 'last night'}`}. ${money(q.upkeep)} a night to run.` };
    }));
    if (!night && Object.keys(d.last).length) rows.push({ p: `Last night came to ${money(total(d.last))} before running costs.` });
    const drink = b.store.topshelf >= 1 ? 'fake top shelf' : b.store.hooch >= 1 ? 'moonshine' : ''; rows.push({ p: drink ? `Serving ${drink} from the racks. People bet more.` : 'Moonshine or fake top shelf on a rack here makes people bet more. Sofas, lamps and a TV bring more of them in.' });
    const bought = d.level ?? 0, at = levelOf(sim, lot), next = HOUSE_LEVELS[bought + 1];
    // Sizes of house only come up once there is more than a table in the corner.
    if (bought || tablesIn(sim, lot).length > 1) {
      rows.push({ h: 'The house', tone: 'goal', n: HOUSE_LEVELS[at].name }, { p: `${wages(sim, lot) ? `${money(wages(sim, lot))} a night in wages. ` : ''}${hasBar(sim, lot) ? 'The bartender keeps them playing and betting, and more of them drink too much.' : `A house bar brings more players and bigger bets, for ${money(BAR.wage)} a night.`} Up to ${houseLevel(sim, lot).regulars} regulars.` });
      if (at < bought) rows.push({ p: `Built as a ${HOUSE_LEVELS[bought].name.toLowerCase()}, but it needs ${levelLack(sim, lot, bought)} to run as one.` });
      if (next) rows.push({ label: `Build it up to a ${next.name.toLowerCase()}`, note: [money(next.cost), `${money(next.wage)} a night in wages`, `needs ${next.tables} tables, a manager${next.skill > 1 ? ` of house skill ${next.skill}` : ''}${next.bar ? ' and a house bar' : ''}`].join(' · '), off: !!levelLack(sim, lot, bought + 1), run: () => raiseHouse(sim, lot) });
      if (next) rows.push({ p: 'A bigger house draws more players who bet more, and the police hear of it sooner.' });
      if (bought) rows.push({ label: `Scale back to a ${HOUSE_LEVELS[bought - 1].name.toLowerCase()}`, note: 'Stops the wages · the building money is not returned', run: () => lowerHouse(sim, lot) });
    }
    rows.push({ h: 'Manager', tone: 'you' });
    if (m) rows.push({ p: `${sim.name(m)}, house skill ${skillOf(sim, m)} of 3. ${KNACKS[knackOf(m)].label}: ${KNACKS[knackOf(m)].note.toLowerCase()}. At closing they top the bank up from the cash here, or from your pockets.` });
    else {
      rows.push({ p: `Without one only ${GAMBLING.alone} tables run and you move the money yourself.` });
      const crew = sim.crew(); if (!crew.length) rows.push({ p: 'Hire somebody from the street first.' });
      for (const p of crew) rows.push({ label: `Put ${sim.name(p)} in charge`, note: `${KNACKS[knackOf(p)].label.toLowerCase()} · now ${p.crew === 'idle' ? 'free' : p.crew}`, run: () => { sim.assign(p, 'manager', lot); return `${p.first} runs the house now.`; } });
    }
    rows.push({ h: 'Regulars', tone: 'you', n: `${regulars.length} / ${houseLevel(sim, lot).regulars}` });
    if (!regulars.length) rows.push({ p: 'People who like the place start coming every night. Once they owe you, you can ask for more than money.' });
    for (const r of regulars) rows.push({ label: sim.name(s.people[r.who]), tone: trouble(r) ? 'bad' : r.stuck >= 0 && !r.promise ? 'goal' : undefined, note: standing(g, r), run: () => regular(g, panel, r) });
    return { title: 'Gambling house', tone: 'bank', sub: `${sim.lotName(lot)} · You have ${money(s.dirty)} cash`, rows };
  });
}
const about = (g: Game, p: Person): Row[] => { const r = debtorOf(g.sim, p); return r ? debtRows(g, r) : []; };
const mark = (g: Game, lot: number) => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label: g.sim.directions(lot) }; return 'Marked on your map.'; };

/** Gambling houses on the phone, and debts in conversation. */
export const gamblingScreen: Screen = {
  tab: {
    name: 'Tables', tone: 'bank',
    rows(g) {
      const { sim } = g, G = sim.state.x.gambling, rows: Row[] = [{ h: 'Gambling houses', tone: 'bank', n: denLots(sim).length }], owing = G.regulars.filter(r => r.debt >= 1 || r.promise).sort((a, b) => b.debt - a.debt);
      for (const lot of denLots(sim)) { const d = denAt(sim, lot); rows.push({ label: sim.lotName(lot), note: `${levelOf(sim, lot) ? `${houseLevel(sim, lot).name} · ` : ''}${whyShut(sim, lot) ?? `open, ${d.crowd} playing`} · ${money(d.bank)} in the bank · last night ${net(total(d.last))}`, run: () => mark(g, lot) }); }
      if (owing.length || sim.state.x.unlocks.all) rows.push({ h: 'Who owes you', tone: 'goal', n: money(owing.reduce((n, r) => n + r.debt, 0)) }); if (!owing.length && sim.state.x.unlocks.all) rows.push({ p: 'Nobody yet.' }); else if (owing.length) rows.push({ p: 'Talk to them in person, or go through the book at a table in the house.' });
      for (const r of owing) { const p = sim.state.people[r.who]; rows.push({ label: sim.name(p), note: standing(g, r), run: () => mark(g, p.job === 'owner' ? p.lot : r.den) }); }
      for (const c of G.cars) rows.push({ label: 'A car is waiting for you', note: sim.lotName(c.lot), run: () => mark(g, c.lot) });
      return rows;
    },
  },
  talk: (g, p) => about(g, p),
  shop: (g, b, p, panel) => [...about(g, p), ...(b.faction === 0 && tablesIn(g.sim, b.lot).length ? [{ label: 'Run the gambling house', main: true, run: () => openHouse(g, panel, b.lot) }] : [])],
  hud(g) { const r = g.sim.state.x.gambling.raid; return r && (g.sim.guards(g.sim.bizAt(r.lot)!).length || g.sim.has(r.lot, 'camera') || managerOf(g.sim, r.lot)) ? [{ text: `Police raid on ${g.sim.lotName(r.lot)} in ${Math.max(1, Math.ceil(r.eta * 20))}s. Close it or empty the bank`, tone: 'bad' }] : []; },
};
