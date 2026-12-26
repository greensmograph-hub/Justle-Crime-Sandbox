import { paid } from '../game/juice';
import type { Game } from '../game/game';
import { WEAPONS } from '../sim/arms';
import { ITEMS, type Item } from '../sim/data';
import { clock, low, type CornerCrew } from '../sim/rivals';
import { laidUp, spareGear } from '../sim/rough';
import { PLANS, RISE, SHAPES, TRADES, TRADE_KEYS, advise, answers, back, backed, bossOfCrew, buysOf, called, cutPay, dailyNeed, depots, giveKit, growthOf, handGoods, helpCost, holdOdds, lend, riseOf, sendCash, setCut, shapeOf, stageName, supplyFrom, takeBack, tally, tip, tradeOf, turfOf, type Plan, type Rise, type Shape } from '../sim/rise';
import { money, type Result, type Sim } from '../sim/sim';
import { venueName, wayIn } from '../sim/sitdown';
import { CAUSES, SIGNS, askSit, backing, bossCost, bossOdds, canSit, cutOff, goToWar, matchCost, matchOffer, needed, newBoss, putTo, puts, reasons, sendGuards, strike, strikeOdds, theirBoss, type Put } from '../sim/turning';
import { lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Action, Chip, Row, View } from './panel';
import type { Tone } from './tone';

/** Everything the player sees of the crews they back: the phone, the talk in the street, and the table when it goes wrong. The rules are in src/sim/rise.ts and src/sim/turning.ts. */
const picked = new WeakMap<Game, { corner: number; item: Item | null; on: Put[] }>();
const pick = (g: Game) => { let p = picked.get(g); if (!p) picked.set(g, (p = { corner: -1, item: null, on: [] })); return p; };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1), near5 = (n: number) => `${Math.round(n * 20) * 5}%`, pct = (n: number) => `${Math.round(n * 100)}%`;
/** Their own color, next to the ones the gangs have. */
export const crewTone = (r: Rise): Tone => `crew${(r.color % RISE.colors) + 1}` as Tone;
/** Loyalty in a word. */
export const loyalWord = (n: number) => (n >= 85 ? 'Would take a bullet for you' : n >= RISE.friend ? 'Loyal' : n >= 50 ? 'Fine with you' : n >= 35 ? 'Restless' : n >= 20 ? 'Unhappy' : 'Nearly gone');
const ENDS: Partial<Record<Rise['standing'], string>> = { quit: 'Stopped paying', war: 'At war with you', talks: 'Talking to police' };
/** A payment heard in the street or on the phone. */
const rings = (g: Game, n: number, r: Result) => { if (r.ok) paid(g, n); return r; };
/** Does something with a crew and says what it changed. Help in a gang's trouble says so in its own message. */
const told = (sim: Sim, c: CornerCrew, act: () => Result): Result => { const moved = tally(sim, c), r = act(); return { ...r, text: r.text + moved() }; };
/** What stands out about a crew, for its tile and its card. */
export function crewChips(sim: Sim, c: CornerCrew, r: Rise): Chip[] {
  const s = shapeOf(r), t = tradeOf(r);
  return [{ text: stageName(c, r), tone: crewTone(r) }, ...(s ? [{ text: SHAPES[s].word }] : []), ...(c.hustle && t ? [{ text: TRADES[t].label }] : []),
    ...(ENDS[r.standing] ? [{ text: ENDS[r.standing]!, tone: 'bad' as const }] : r.trouble ? [{ text: 'In trouble', tone: 'bad' as const }] : r.offer ? [{ text: 'Has an offer', tone: 'bad' as const }] : r.sign ? [{ text: SIGNS[r.sign], tone: 'bad' as const }] : laidUp(sim, c) ? [{ text: 'Off the street', tone: 'bad' as const }] : [])];
}
const meters = (sim: Sim, c: CornerCrew, r: Rise): Row => ({ meters: [{ label: 'Loyalty', n: r.loyalty, of: 100, value: `${loyalWord(r.loyalty)} · ${Math.round(r.loyalty)}`, tone: r.loyalty < 35 ? 'bad' : r.loyalty < 50 ? 'goal' : 'cash' },
  ...(r.stage < 2 && r.standing === 'with' ? [{ label: `Toward ${stageName(c, { ...r, stage: (r.stage + 1) as Rise['stage'] }).toLowerCase()}`, n: r.grown, of: 100, value: growthOf(sim, c, r).why ?? pct(r.grown / 100), tone: crewTone(r) }] : []),
  ...(Object.keys(SHAPES) as Shape[]).map(k => ({ label: SHAPES[k].label, n: r.shape[k], of: 100, value: `${Math.round(r.shape[k])}`, tone: 'plain' as const }))] });

/** Buying from the player's racks, one good at a time. */
function supplyRows(g: Game, c: CornerCrew, r: Rise): Row[] {
  const { sim } = g, p = pick(g), goods = buysOf(c), k = p.item && goods.includes(p.item) ? p.item : r.deal?.item ?? goods[0], need = dailyNeed(sim, c, r), from = depots(sim).filter(b => b.store[k] > 0 || r.deal?.lot === b.lot).sort((a, b) => b.store[k] - a.store[k]).slice(0, 4);
  return [{ h: 'What you sell them', tone: 'cash', n: `${need} a day` }, ...(r.deal ? [{ p: `They collect ${ITEMS[r.deal.item].name.toLowerCase()} from ${sim.lotName(r.deal.lot)} every morning.${r.deal.missed ? ' There wasn\'t enough this morning. One more like that and you broke your word.' : ''}` }] : []),
    { seg: goods.map(q => ({ label: ITEMS[q].name, on: q === k, run: () => { p.item = q; } })) },
    ...(from.length ? from.map(b => ({ icon: k, label: sim.lotName(b.lot), on: r.deal?.lot === b.lot && r.deal.item === k, note: `${Math.floor(b.store[k])} there now`, run: () => told(sim, c, () => supplyFrom(sim, c, b.lot, k)) })) : [{ p: `None of your places has any ${ITEMS[k].name.toLowerCase()} on its racks.` }]),
    { tip: `They come every morning, and pay ${pct(RISE.pays)} of the usual price. Miss two mornings in a row and it counts as a broken promise.` }];
}
/** Ways to put right what is wrong, for the phone. */
function wrong(g: Game, c: CornerCrew, r: Rise): Row[] {
  const { sim } = g, out: Row[] = [], now = sim.now(), left = (n: number) => `${Math.max(1, Math.ceil(n - now))}h left`, t = sim.state.x.rise.talk, first = bossOfCrew(sim, c).first;
  if (r.trouble) out.push({ h: 'They need you', tone: 'bad', n: left(r.trouble.until) }, { p: `${cap(low(sim, r.trouble.gang))} are leaning on them. On their own they hold about ${near5(holdOdds(r, 'none'))} of the time.` },
    { label: 'Send guards', main: true, note: `Up to two who are free · about ${near5(holdOdds(r, 'guards', backing(sim) || 2))} with ${backing(sim) ? 'them' : 'two'}`, run: () => sendGuards(sim, c) },
    { label: `Send ${money(helpCost(r))}`, note: `About ${near5(holdOdds(r, 'cash'))}`, off: sim.state.dirty < helpCost(r), run: () => rings(g, helpCost(r), sendCash(sim, c)) },
    ...(c.hustle ? [] : [{ label: 'Go there yourself', note: 'Put the ones leaning on them on the ground', run: () => { g.waypoint = { ...lotPoint(g.city.lots[c.lot], 0), label: `Help ${called(sim, c)}` }; return 'Marked on your map.'; } }]));
  if (r.offer) out.push({ h: 'A better offer', tone: 'bad', n: left(r.offer.until) }, { p: `${theirBoss(sim, r.offer.gang)} wants them on side.` }, { label: `Match it with ${money(matchCost(r))}`, main: true, off: sim.state.dirty < matchCost(r), run: () => rings(g, matchCost(r), told(sim, c, () => matchOffer(sim, c))) });
  if (!canSit(r)) return out;
  const why = reasons(sim, r); out.push({ h: r.standing === 'with' ? 'Something is wrong' : ENDS[r.standing]!, tone: 'bad' }, ...(r.sign && r.standing === 'with' ? [{ p: `${SIGNS[r.sign]}${r.sign === 3 && r.gang ? `: ${low(sim, r.gang)}` : ''}.` }] : []), ...why.map(k => ({ p: `${CAUSES[k]}.` })));
  if (t?.corner === c.corner) out.push({ label: 'Your sit-down', main: true, note: `${cap(venueName(sim, t))}, ${now >= t.at ? 'now' : `from ${clock(t.at)}`} until ${clock(t.until)}`, run: () => { markCrewTalk(g); return `Marked on your map. ${wayIn(t)}`; } });
  else out.push({ label: 'Ask for a sit-down', main: true, note: `${first} is there in a few hours`, off: !!t || !!sim.state.x.rivals.talk, run: () => { const a = askSit(sim, c); if (a.ok) markCrewTalk(g); return a; } });
  if (r.stage) out.push({ label: 'Back somebody else to run them', note: `${money(bossCost(r))} · about ${near5(bossOdds(sim, r))}. If it fails, it's war`, off: sim.state.dirty < bossCost(r), run: () => rings(g, bossCost(r), told(sim, c, () => newBoss(sim, c))) });
  if (r.deal || r.shape.cash >= 25) out.push({ label: 'Cut off what you give them', note: 'Works on a crew that lives off your goods', run: () => told(sim, c, () => cutOff(sim, c)) });
  if (r.standing === 'war') out.push({ label: 'Send guards after them', note: r.went === sim.state.day ? 'They went today' : `Up to three · about ${near5(strikeOdds(sim, r))}`, off: r.went === sim.state.day, run: () => told(sim, c, () => strike(sim, c)) });
  else out.push({ label: 'Go to war with them', tone: 'bad', note: 'No way back but a table', run: () => told(sim, c, () => goToWar(sim, c)) });
  return out;
}
/** Marks where the table is, or the building it is in. */
function markCrewTalk(g: Game) { const t = g.sim.state.x.rise.talk; if (t) g.waypoint = { x: t.x, z: t.z, label: `Sit-down ${venueName(g.sim, t)}` }; }
/** One crew on the phone. */
function card(g: Game, c: CornerCrew, r: Rise): Row[] {
  const { sim } = g, pay = cutPay(sim, c, r), spots = turfOf(sim, c);
  return [{ h: cap(called(sim, c)), tone: crewTone(r), n: `${sim.state.day - r.since} days with you` }, { chips: [{ text: sim.name(bossOfCrew(sim, c)) }, ...crewChips(sim, c, r), { text: c.hustle ? `${r.clients} clients` : `${spots.length} ${spots.length === 1 ? 'corner' : 'corners'}` }] }, meters(sim, c, r),
    ...wrong(g, c, r),
    ...(r.standing === 'with' ? [{ h: 'Your cut', tone: 'cash' as const, n: `about ${money(pay)} a day` }, { seg: RISE.cuts.map(n => ({ label: pct(n), on: n === r.cut, run: () => told(sim, c, () => setCut(sim, c, n)) })) },
      { p: `${r.paid ? `They paid ${money(r.paid)} this morning, and ${money(r.total)} so far.` : r.owed ? `They still owe you ${money(r.owed)}.` : 'Nothing this morning.'}${r.cut > RISE.fair ? ` Anything over ${pct(RISE.fair)} wears them down.` : ''}` },
      ...(answers(r) ? supplyRows(g, c, r) : [])] : []),
    ...(c.hustle ? [] : [{ label: spots.length > 1 ? 'Where they stand' : 'Their corner', note: spots.map(q => sim.city.corners[q].name).join(', '), run: () => { g.waypoint = { ...lotPoint(g.city.lots[c.lot], 0), label: sim.directions(c.lot) }; return 'Marked on your map.'; } }]),
    { tip: 'They pick their own corners and run their own business. Tips, gear, jobs, goods and advice help them grow, and stop helping when you stop. Guns make them feared, goods make them rich, advice makes them last.' }];
}
/** The crews the player backs, for the Rivals tab. */
export function backedRows(g: Game): Row[] {
  const { sim } = g, list = backed(sim), p = pick(g); if (!list.length) return []; const now = list.find(q => q.c.corner === p.corner) ?? list.find(q => q.r.trouble || q.r.offer || q.r.sign || q.r.standing !== 'with') ?? list[0];
  return [{ h: 'Crews you back', tone: 'you', n: list.length }, ...(list.length > 1 ? [{ tiles: list.map(({ c, r }) => ({ label: cap(called(sim, c)), tone: crewTone(r), note: c === now.c ? 'Shown below' : sim.name(bossOfCrew(sim, c)), chips: crewChips(sim, c, r), detail: 'Show this crew below.', run: () => { p.corner = c.corner; } })) }] : []), ...card(g, now.c, now.r)];
}
/** What the player can do for a crew when talking to its boss. */
export function helpRows(g: Game, c: CornerCrew): Row[] {
  const { sim } = g, r = riseOf(sim, c), p = bossOfCrew(sim, c), day = sim.state.day;
  if (!r) return [{ h: 'Get behind them', tone: 'you' }, { label: 'I want to help you grow', main: true, off: p.rel < RISE.trust, note: p.rel < RISE.trust ? `They need to know you better first · ${RISE.trust} trust` : `You get ${pct(RISE.cut)} of what they make. They still run it`, run: () => told(sim, c, () => back(sim, c)) }, { tip: 'Help a crew along and it takes more corners, gets a name, and may end up a small gang. It can also turn on you.' }];
  const gear = spareGear(sim), held = buysOf(c).filter(k => sim.carrying(k) > 0), lent = r.lent[r.lent.length - 1], soon = day - r.advised < RISE.advise;
  return [{ h: 'Help them along', tone: crewTone(r), n: stageName(c, r) }, meters(sim, c, r),
    { label: `Tip the crew ${money(RISE.tipCost)}`, note: r.tipped === day ? 'They had something today' : 'For all of them, not only the boss', off: r.tipped === day || sim.state.dirty < RISE.tipCost, run: () => rings(g, RISE.tipCost, told(sim, c, () => tip(sim, c))) },
    ...(c.hustle ? [] : [{ label: gear.gun ? `Give them your ${WEAPONS[gear.gun].name.toLowerCase()}` : 'Give them a gun', note: gear.gun ? 'Makes them feared. They keep it while they are with you' : 'You have none to spare', off: !gear.gun, run: () => told(sim, c, () => lend(sim, c, 'gun')) }, ...(gear.swing ? [{ label: `Give them your ${WEAPONS[gear.swing].name.toLowerCase()}`, note: 'A little of the same', run: () => told(sim, c, () => lend(sim, c, 'swing')) }] : []), ...(lent ? [{ label: `Ask for your ${WEAPONS[lent].name.toLowerCase()} back`, note: 'They won\'t like it', run: () => told(sim, c, () => takeBack(sim, c)) }] : [])]),
    ...held.map((k): Action => ({ icon: k, label: `Sell them ${Math.min(sim.carrying(k), dailyNeed(sim, c, r) * 2)} ${ITEMS[k].name.toLowerCase()}`, note: r.handed === day ? 'They have enough for today' : `${pct(RISE.pays)} of the usual price`, off: r.handed === day, run: () => { const was = sim.state.dirty, a = told(sim, c, () => handGoods(sim, c, k)); if (a.ok) paid(g, sim.state.dirty - was); return a; } })),
    ...(c.hustle ? [{ h: 'What they become', tone: 'net' as const, n: tradeOf(r) ? TRADES[tradeOf(r)!].label : 'Not decided' }, ...TRADE_KEYS.map(k => { const T = TRADES[k], box = !!sim.state.hand?.furn && T.furn.includes(sim.state.hand.furn); return { icon: T.item, label: `${T.label}: ${box ? 'give them the machine you carry' : `give ${T.n} ${ITEMS[T.item].name.toLowerCase()}`}`, note: `${T.note} · you have ${sim.carrying(T.item)}`, off: !box && sim.carrying(T.item) < T.n, run: () => told(sim, c, () => giveKit(sim, c, k)) }; })] : []),
    { h: 'Advice', tone: 'you', n: r.plan ? PLANS[r.plan.is].label : undefined }, ...(Object.keys(PLANS) as Plan[]).map(k => ({ label: PLANS[k].label, note: soon ? 'They heard you out already' : PLANS[k].note, off: soon, run: () => told(sim, c, () => advise(sim, c, k)) })), { tip: 'They listen more often the more they think of you. Good advice makes a crew that lasts.' }];
}
/** The boss of a crew that has had enough, met in the street. */
export function coldView(g: Game, c: CornerCrew, r: Rise): View {
  const { sim } = g, p = bossOfCrew(sim, c);
  return { title: sim.name(p), tone: crewTone(r), sub: `${cap(called(sim, c))} · ${ENDS[r.standing] ?? SIGNS[r.sign]}`, rows: [{ p: r.standing === 'war' ? '"You must be out of your mind, coming here."' : '"I\'m busy." They look past you, down the street.' }, ...(r.trouble || r.offer || canSit(r) ? wrong(g, c, r) : [])] };
}
/** The table, when a crew and the player try to sort it out. */
export function crewTable(g: Game): View {
  const { sim } = g, t = sim.state.x.rise.talk, c = t && sim.state.x.rivals.crews.find(q => q.corner === t.corner), r = c && riseOf(sim, c);
  if (!t || !c || !r) return { title: 'The boss', rows: [{ p: sim.state.x.barter.closed?.deal ? '"We\'re good. Go on, I\'ll finish my drink."' : '"There is nothing left to say."' }] };
  t.met = true; const s = pick(g), all = puts(sim, c, r); s.on = s.on.filter(k => all.some(q => q.is === k && !q.off)); const need = needed(sim, r), sum = all.filter(q => s.on.includes(q.is)).reduce((n, q) => n + q.worth, 0), p = bossOfCrew(sim, c), why = reasons(sim, r);
  return { title: sim.name(p), tone: crewTone(r), sub: `${cap(called(sim, c))} · ${ENDS[r.standing] ?? SIGNS[r.sign]} · You have ${money(sim.state.dirty)} cash`, rows: [{ p: why.length ? `"You know why we're here."` : '"So talk."' }, ...why.map(k => ({ p: `${CAUSES[k]}.` })),
    { h: 'On the table', tone: sum >= need ? 'cash' : 'goal' }, { meters: [{ label: 'What it takes', n: sum, of: Math.max(need, 1), value: sum >= need ? 'Enough' : sum ? 'Not enough' : 'Nothing yet', tone: sum >= need ? 'cash' : 'goal' }] },
    { label: 'Put it to them', main: true, off: !s.on.length, note: sum >= need ? 'They will take it' : t.patience > 1 ? 'They will say no, and wait for something better' : 'They will say no and walk out', run: () => { const cash = s.on.includes('cash'), n = sim.state.dirty, a = told(sim, c, () => putTo(sim, c, s.on)); if (a.ok) { s.on = []; if (cash) paid(g, n - sim.state.dirty); } return a; } },
    { h: 'You offer', tone: 'you' }, ...all.map(q => ({ label: q.label, note: q.off ?? q.note, off: !!q.off, on: s.on.includes(q.is), run: () => { s.on = s.on.includes(q.is) ? s.on.filter(k => k !== q.is) : [...s.on, q.is]; } })), { tip: 'A promise only counts if you keep it. Breaking one costs you more than never making it.' }] };
}
export const riseScreen: Screen = {
  hud(g) {
    const { sim } = g, now = sim.now(), t = sim.state.x.rise.talk, out: ReturnType<NonNullable<Screen['hud']>> = [];
    for (const { c, r } of backed(sim)) {
      if (t?.corner === c.corner && !t.met) out.push({ text: `Sit-down with ${called(sim, c)}, ${now >= t.at ? `ends in ${Math.ceil(t.until - now)}h` : `in ${Math.ceil(t.at - now)}h`}`, tone: crewTone(r) });
      if (r.trouble) out.push({ text: `${cap(called(sim, c))} need help, ${Math.max(1, Math.ceil(r.trouble.until - now))}h left`, tone: 'bad' }); if (r.standing === 'war') out.push({ text: `At war with ${called(sim, c)}`, tone: 'bad' });
    }
    return out;
  },
};
