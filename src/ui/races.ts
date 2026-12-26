import type { Actor } from '../game/actors';
import { SPECS } from '../game/carPhysics';
import type { Game } from '../game/game';
import { paid } from '../game/juice';
import { atMeet, entryOf, keepPrize, mineHere, racerIn, startRace, stowWon, watchRace } from '../game/races';
import { driveFee, garages } from '../sim/carstore';
import { nearest, placeNote } from './carstore';
import { money } from '../core/money';
import type { Gang } from '../sim/data';
import { RACING, agree, askAbout, askAround, chanceOf, coverLoss, debtTo, driveFor, forCars, isBike, limitOf, markedBy, meetNow, meetText, nameWord, oddsOn, openBook, paceOf, payDebt, placeBet, racerName, racerOf, refusesRace, resale, room, skillWord, spotOf, takeDrive, winOf, wouldKnow, type Entry, type Meet, type Racer } from '../sim/racing';
import { low } from '../sim/rivals';
import { me } from '../sim/needs';
import type { Person, Result, Sim } from '../sim/sim';
import { grade, type Tune } from '../sim/tune';
import type { Screen } from './features';
import type { Panel, Row, View } from './panel';
import { sideTone } from './tone';

/** Everything the player reads and picks at a race: whoever they might race, the money, a gang that wants a driver, and the page on the phone. */
const cap = (s: string) => s[0].toUpperCase() + s.slice(1), secs = (n: number) => `${n.toFixed(1)} s`;
/** What is picked on the screen: the bet, whose side it is on, and whose car race waits for a last yes. */
const picks = new WeakMap<Game, { bet: number; on: number; slip: number }>();
const pick = (g: Game) => { let p = picks.get(g); if (!p) picks.set(g, (p = { bet: 50, on: -1, slip: -1 })); return p; };
const over = (): View => ({ title: 'The meet', rows: [{ p: 'Everybody is packing up.' }] });
/** Agrees, shuts the screen and goes to the line. */
const go = (g: Game, panel: Panel, r: Result) => { if (!r.ok) return r; pick(g).slip = -1; panel.close(); startRace(g); return undefined; };
const heard = (t?: Tune) => ['Sounds like it left the factory', 'Sounds worked on', 'Sounds angry', 'Sounds like it wants to kill somebody'][grade(t, 'engine')];
const cash = (g: Game) => `You have ${money(g.sim.state.dirty)} cash`;
let panelOf: Panel | null = null;

/** Shuts the screen with the answer on the street instead. */
const done = (g: Game, r: Result) => { panelOf?.close(); g.hooks.toast(r.text, r.ok ? 'good' : 'bad'); };

// ---------- one of the racers ----------
function prizeView(g: Game, r: Racer): View {
  const { sim } = g, own = me(sim).ride, name = SPECS[r.kind].name, old = own && SPECS[own.kind as Racer['kind']].name, trunk = sim.state.trunk.length;
  const to = nearest(g), fee = driveFee(sim), send: Row[] = to.map((q, i) => ({ label: `Send it to ${q.name}`, main: !i, off: sim.state.dirty < fee, note: placeNote(g, q), run: () => { done(g, stowWon(g, r, q.place)); } }));
  const none: Row[] = to.length ? [] : [{ p: garages(sim).length ? 'There is no floor left for it in your places.' : 'With a warehouse, a garage or a chop shop of your own, you could keep it as well.' }];
  return { title: `You won a ${name.toLowerCase()}`, tone: 'cash', sub: cash(g), rows: [{ p: `${cap(racerName(sim, r))} throws you the keys and walks off without a word.` }, ...send, ...none,
    { label: old ? `Keep it, and sell your ${old.toLowerCase()}` : 'Keep it', main: !to.length, note: old ? `${money(Math.min(resale({ kind: own!.kind as Racer['kind'], tune: own!.tune, damage: own!.damage }), room(sim.state.x.racing.meet!)))} for the old one${trunk ? '. What is in the trunk moves over' : ''}` : 'It is yours from now on', run: () => { done(g, keepPrize(g, r, true)); } },
    { label: 'Sell it here', note: `${money(Math.min(resale({ kind: r.kind, tune: r.tune }), room(sim.state.x.racing.meet!)))} from somebody in the crowd`, run: () => { done(g, keepPrize(g, r, false)); } }] };
}
function slipView(g: Game, m: Meet, e: Entry, r: Racer): View {
  const { sim } = g, mine = SPECS[e.kind].name.toLowerCase(), n = sim.state.trunk.length;
  return { title: 'Your car against theirs', tone: 'bad', sub: `${cap(racerName(sim, r))} · ${skillWord(r.skill)}`, rows: [{ h: 'You can lose your car', tone: 'bad' },
    { p: `${sim.state.x.carstore.cars.length ? '' : 'This is the only car you own. '}If you lose, your ${mine} is gone for good, with all the work done to it${n ? ` and the ${n === 1 ? 'crate' : `${n} crates`} in its trunk` : ''}. You will not get it back.` }, pace(g, e, r),
    { label: `Bet my ${mine}`, tone: 'bad', main: true, note: `Against a ${SPECS[r.kind].name.toLowerCase()}`, run: () => go(g, panelOf!, agree(sim, e, r, 'car', 0, true)) }, { label: 'Keep my car', note: 'Go back', run: () => { pick(g).slip = -1; } }] };
}
const pace = (g: Game, e: Entry, r: Racer): Row => { const a = paceOf(e), b = paceOf(r); return { meters: [{ label: 'Your car', n: 20 - a, of: 7, value: secs(a), tone: 'you' }, { label: 'Their car', n: 20 - b, of: 7, value: secs(b), tone: 'goal' }] }; };
function racerView(g: Game, r: Racer): View {
  const { sim } = g, m = atMeet(g), x = sim.state.x.racing; if (x.prize === r.id) return prizeView(g, r); if (!m) return over();
  const c = mineHere(g, isBike(r.kind)), e = entryOf(c), p = pick(g), why = refusesRace(sim, m, e, r); if (p.slip === r.id && e && !why) return slipView(g, m, e, r); p.slip = -1;
  const rows: Row[] = [{ chips: [{ text: cap(SPECS[r.kind].name), tone: 'goal' }, { text: cap(skillWord(r.skill)), tone: r.skill > 0.68 ? 'bad' : r.skill < 0.5 ? 'cash' : undefined }, ...(r.beaten || r.lost ? [{ text: `You won ${r.beaten}, lost ${r.lost}` }] : [])] }, { p: `${heard(r.tune)}.` }]; if (e) rows.push(pace(g, e, r), { tip: 'How long each car takes with ordinary hands on the wheel. A good start and clean shifts win back about a second and a half.' });
  if (why) return { title: cap(racerName(sim, r)), tone: r.gang ? sideTone(r.gang) : 'goal', sub: cash(g), rows: [...rows, { p: `${why}.` }] };
  rows.push({ h: 'What for?', tone: 'goal' }, { label: 'For respect', note: 'Costs nothing. People get to know you', run: () => go(g, panelOf!, agree(sim, e!, r, 'respect')) });
  for (const bet of RACING.bets.filter(n => n <= limitOf(sim))) rows.push({ label: `For ${money(bet)}`, main: bet === 50, off: sim.state.dirty < bet || room(m) < 25, note: room(m) < 25 ? 'Nobody bets against you any more tonight' : `Win ${money(winOf(sim, m, e!, r, bet))}`, run: () => go(g, panelOf!, agree(sim, e!, r, 'cash', bet)) });
  rows.push({ tip: 'The odds are better against a quicker car, and worse the better you are known to drive. There is only so much money here on one night.' });
  if (forCars(sim, r)) rows.push({ label: 'Car against car', tone: 'bad', off: !e!.bought, note: e!.bought ? 'The loser walks home' : 'It has to be a car you own', run: () => { p.slip = r.id; } });
  return { title: cap(racerName(sim, r)), tone: r.gang ? sideTone(r.gang) : 'goal', sub: cash(g), rows };
}

// ---------- the crowd and the money ----------
function hostView(g: Game): View {
  const { sim } = g, m = atMeet(g); if (!m) return over(); const p = pick(g), x = sim.state.x.racing, a = racerOf(sim, m.next.a), b = racerOf(sim, m.next.b), odds = chanceOf(sim, a, b), of = (r: Racer) => oddsOn(r === a ? odds : 1 - odds), max = limitOf(sim);
  if (p.on !== a.id && p.on !== b.id) p.on = -1; if (p.bet > max) p.bet = 50; const line = (r: Racer): Row => ({ label: cap(racerName(sim, r)), on: p.on === r.id, off: m.book, note: `${cap(SPECS[r.kind].name)}, ${skillWord(r.skill)} · ${money(100)} brings ${money(Math.round(100 * of(r)))}`, run: () => { p.on = p.on === r.id ? -1 : r.id; } });
  return { title: 'Whoever holds the money', tone: 'goal', sub: cash(g), rows: [{ h: 'Up next', tone: 'goal' }, line(a), line(b),
    ...(m.book ? [] : [{ seg: RACING.bets.filter(n => n <= max).map(n => ({ label: money(n), on: p.bet === n, run: () => { p.bet = n; } })) } as Row]),
    { label: p.on >= 0 && !m.book ? `Bet ${money(p.bet)} and watch` : 'Watch the race', main: true, off: p.on >= 0 && !m.book && sim.state.dirty < p.bet, run: () => { const r = p.on >= 0 && !m.book ? placeBet(sim, p.on, p.bet, of(racerOf(sim, p.on))) : null; if (r && 'ok' in r) return r; p.on = -1; panelOf?.close(); watchRace(g, r); } },
    ...nameRows(g), { label: 'Ask what is going around', note: money(RACING.ask), off: sim.state.dirty < RACING.ask, run: () => askAround(sim) },
    ...(x.name >= RACING.book ? [{ h: 'Run the book', tone: 'cash' as const, n: m.book ? `${money(m.took)} so far` : undefined }, { label: m.book ? 'Close the book' : 'Take the bets yourself', note: m.book ? 'You keep a share of what is bet on every race' : `Needs ${money(RACING.float)} on you. You keep a share, and sometimes pay out`, run: () => openBook(sim) }] : [])] };
}
const nameRows = (g: Game): Row[] => { const x = g.sim.state.x.racing; return [{ meters: [{ label: 'Your name here', n: x.name, of: 100, value: cap(nameWord(x.name)), tone: 'you' }] }]; };

// ---------- driving for somebody ----------
function jobView(g: Game): View {
  const { sim } = g, m = atMeet(g), d = m?.drive, x = sim.state.x.racing; if (!m) return over(); if (!d || m.drove) return { title: 'Somebody with a car', rows: [{ p: '"We\'re done for tonight."' }, ...debts(g)] };
  const r = racerOf(sim, d.against), who = cap(driveFor(sim, d)), near = d.gang ? x.drives.filter(q => q.gang === d.gang && sim.state.day - q.day < RACING.lately).length : 0, lose = Math.round(d.bet * (d.gang ? RACING.owed : 1));
  return { title: d.gang ? `Somebody from ${low(sim, d.gang)}` : `One of ${driveFor(sim, d)}`, tone: d.gang ? sideTone(d.gang) : 'you', sub: cash(g), rows: [{ p: `"We have a car and nobody to drive it. ${money(d.bet)} says we beat ${racerName(sim, r)}. You in?"` },
    { chips: [{ text: `Their ${SPECS[d.kind].name.toLowerCase()}`, tone: 'you' }, { text: `Against a ${SPECS[r.kind].name.toLowerCase()}`, tone: 'goal' }, { text: cap(skillWord(r.skill)) }] }, pace(g, { ...d, damage: 0, bought: false }, r),
    { label: `Drive for ${d.gang ? low(sim, d.gang) : driveFor(sim, d)}`, main: true, note: `Win ${money(Math.min(room(m), Math.round(d.bet * d.share)))}, and they think better of you`, run: () => go(g, panelOf!, takeDrive(sim)) },
    { p: `Lose, and ${d.gang ? `you owe them ${money(lose)} over ${RACING.days} days` : `they are out ${money(lose)} because of you`}. Ruin the engine and it is ${money(RACING.engine)} more.` },
    ...(near === RACING.marked - 1 ? [{ p: `${who} have had you drive ${near === 1 ? 'once' : `${near} times`} lately. Once more and people count you as theirs.` }] : markedBy(sim) === d.gang && d.gang ? [{ p: `People already count you as ${low(sim, d.gang)}' driver.` }] : []),
    ...(d.fix ? [{ h: 'Somebody else has an offer', tone: sideTone(d.fix.gang) }, { p: `A note under your door handle: "${money(d.fix.cash)} if you lose this one. From ${low(sim, d.fix.gang)}."` }, { label: d.fix.yes ? 'You will lose on purpose' : 'Agree to lose', on: d.fix.yes, note: 'It can come out, sooner if you lose badly', run: () => { d.fix!.yes = !d.fix!.yes; } } as Row] : []), ...debts(g)] };
}
/** What the player owes from races they lost for others. */
function debts(g: Game): Row[] {
  const { sim } = g, x = sim.state.x.racing, out: Row[] = [], pay = (n: number, f: () => Result) => () => { const r = f(); if (r.ok) paid(g, n); return r; };
  for (const gang of [1, 2, 3, 4] as Gang[]) { const n = debtTo(sim, gang); if (n && x.drives.some(d => d.gang === gang)) out.push({ label: `Pay ${low(sim, gang)} all ${money(n)}`, off: sim.state.dirty < n, note: 'What you owe them. Otherwise it goes day by day', run: pay(n, () => payDebt(sim, gang)) }); }
  if (x.cover) { const n = x.cover.cash; out.push({ label: `Cover the ${money(n)} the crew lost`, off: sim.state.dirty < n, note: `Within ${Math.max(1, Math.ceil(x.cover.until - sim.now()))} hours, or they remember it`, run: pay(n, () => coverLoss(sim)) }); }
  return out.length ? [{ h: 'What you owe', tone: 'bad' }, ...out] : [];
}

// ---------- hearing of it, and the phone ----------
function markMeet(g: Game) { const m = g.sim.state.x.racing.meet; if (!m) return; const q = spotOf(g.sim, m); g.waypoint = { x: q.x, z: q.z, label: 'The races' }; }
function askRow(g: Game, p: Person): Row[] {
  const { sim } = g, x = sim.state.x.racing; if (!wouldKnow(sim, p)) return []; const free = p.rel >= 5 || x.name >= RACING.told || x.heard;
  return [{ label: "Where's the racing tonight?", note: free ? 'They would know' : `${money(RACING.tip)}, if there is any`, run: () => { const r = askAbout(sim, p); if (r.ok) markMeet(g); return r; } }];
}
const stat = (sim: Sim, k: string) => sim.state.stats[k] ?? 0;
function phone(g: Game): Row[] {
  const { sim } = g, x = sim.state.x.racing; if (!x.known) return []; const m = x.meet, on = !!m && x.heard && sim.now() < m.until, mark = markedBy(sim), net = stat(sim, 'racing');
  return [{ h: 'Racing', tone: 'goal', n: stat(sim, 'races') ? `Won ${stat(sim, 'racesWon')} of ${stat(sim, 'races')}` : undefined }, ...nameRows(g),
    ...(on ? [{ label: meetText(sim, m!), main: !!meetNow(sim), note: 'Show me the way', run: () => { markMeet(g); return 'Marked on your map.'; } }] : [{ p: x.name >= RACING.told ? 'You will hear by 6 PM if anybody races tonight.' : 'Garages, chop shops, gas stations and street crews hear where the next one is.' }]),
    ...(net ? [{ p: `Made and lost on races so far: ${net < 0 ? '-' : ''}${money(Math.abs(net))}.` }] : []), ...(mark ? [{ p: `People count you as ${low(sim, mark)}' driver.` }] : []), ...debts(g)];
}
export const racesScreen: Screen = {
  meet(g, a: Actor) {
    if (!a.kept?.startsWith('race')) return null; const r = racerIn(g, a); if (r) return racerView(g, r); if (a.kept === 'racehost') return hostView(g); if (a.kept === 'racejob') return jobView(g);
    return { title: 'Somebody in the crowd', rows: atMeet(g) ? [{ p: ['"Best seat in town, and it\'s free."', '"I only come for the music."', '"Talk to whoever holds the money if you want to bet."'][a.look % 3] }, { label: 'Ask what is going around', note: money(RACING.ask), off: g.sim.state.dirty < RACING.ask, run: () => askAround(g.sim) }] : over().rows };
  },
  talk: (g, p) => askRow(g, p), shop: (g, b, p) => (b.faction === 0 ? [] : askRow(g, p)),
  page: { Empire: phone },
};
/** The screens shut themselves when a race starts, so they need to know the panel. */
export const racesPanel = (p: Panel) => { panelOf = p; };
