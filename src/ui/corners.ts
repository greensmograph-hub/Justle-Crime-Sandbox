import { showOf } from '../sim/packaging';
import type { Game } from '../game/game';
import { paid } from '../game/juice';
import { BIZ, ITEMS, TIERS, type Tier } from '../sim/data';
import { CORNERS, GOODS, MOODS, SELL, askOf, crowdAt, means, setAsk, closeCorner, cornerOf, goodsOf, held, hiding, kindOf, lookOf, moodOf, onCorner, openCorner, pitchAt, refuses, forecast, mostOf, supply, swing, trendWord, wants, waresOf, worked, type Good, type Mood } from '../sim/corners';
import { PRICEWAR, neighbors, rivalName, soreOf } from '../sim/pricewar';
import { RISK, callOff, checkCount, lookoutAt, postLookout, pressAt, sweepOdds, warnSeller, sharp, watchFor, watching } from '../sim/pressure';
import { gradeOf, gradeWord } from '../sim/grade';
import { calling } from '../sim/chain';
import { clock, shiftText } from '../sim/schedule';
import { money, type Person, type Sim } from '../sim/sim';
import type { Screen } from './features';
import type { Panel, Row, View } from './panel';
import { answer } from './rivals';
import { sideTone } from './tone';
import type { Tone } from './tone';

/** Corners the player sells on: the list on the Empire page, and a card for each. The rules are in src/sim/corners.ts. */
const TONE: Record<Mood, Tone> = { relaxed: 'cash', trendy: 'net', rough: 'bad' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const name = (sim: Sim, corner: number) => sim.city.corners[corner].name;
const place = (sim: Sim, corner: number) => sim.city.districts[sim.city.corners[corner].district].name;
const fit = (sim: Sim, corner: number, good: Good) => { const n = SELL[good].fits[kindOf(sim, corner)]; return n >= 1.2 ? 'their kind of area' : n >= 0.9 ? 'some of them live here' : n >= 0.7 ? 'few of them come here' : 'hardly anybody here wants it'; };
const runners = (sim: Sim) => sim.crew().filter(p => p.crew === 'runner');
const about = (n: number) => money(Math.round(n / 10) * 10);
/** What was on the screen before, to go back to. */
const backTo = (panel: Panel) => { const was = panel.view; return () => { if (was) panel.open(was); }; };

/** Who and what the player is about to put there, before they say so. */
const picked = new WeakMap<Game, { corner: number; who: number; good: Good; second?: Good }>();
/** Who else sells the same thing a corner or two off, what the price there does to them, and how they are taking it. */
function neighborRows(sim: Sim, corner: number, goods: Good[]): Row[] {
  const moved = crowdAt(sim, corner) - 1, rows: Row[] = [];
  for (const good of goods) for (const { rival, far } of neighbors(sim, corner, good)) {
    const t = soreOf(sim, rival), who = cap(rivalName(sim, rival)), where = far ? 'two corners off' : 'close by';
    const does = moved > 0 ? 'Your discount takes their buyers, and they will not put up with it for long.' : moved < 0 ? 'Your high price sends buyers their way, which keeps them calm.' : 'At the going rate neither of you takes from the other.';
    const mood = t.step >= 3 ? ' They have had enough.' : t.step === 2 ? ' They are moving against you.' : t.step === 1 ? ' They have told you to stop.' : t.n >= PRICEWAR.steps[0] / 2 ? ' They have noticed.' : '';
    rows.push({ p: `${who} sell ${SELL[good].name.toLowerCase()} ${where}. ${does}${mood}` });
  }
  return rows.length ? [{ h: 'The neighbors', tone: moved > 0 ? 'bad' : 'plain' }, ...rows] : [];
}
/** What threatens a corner that is being worked, and what the player can do about it. */
function riskRows(g: Game, corner: number): Row[] {
  const { sim } = g, q = pitchAt(sim, corner)!, p = sim.state.people[q.who], rows: Row[] = [], press = pressAt(sim, corner), w = lookoutAt(sim, corner), near = watchFor(sim, corner), guards = sim.crew().filter(o => o.crew === 'guard' && o !== w), k = q.skim, day = Math.round((1 - (1 - sweepOdds(sim.state.heat[sim.city.corners[corner].district])) ** 12) * 100);
  if (press) {
    const G = press.gang; rows.push({ h: `${sim.factionName(G)} pushed in`, tone: sideTone(G) }, { p: `They sell a few steps from ${p.first} and take ${Math.round((1 - RISK.left) * 100)}% of the trade. Post a guard here or at a place of yours on this corner, chase them off yourself, or make a deal with them.` });
    if (calling(sim, G)) rows.push(answer(g, G)); else rows.push({ tip: 'A deal to keep your distance, or not to attack each other, ends it. Deals are made at a sit-down, see Rivals.' });
  }
  rows.push({ h: 'Lookout', tone: 'you', n: w ? sim.name(w) : near ? 'Covered from next door' : 'Nobody' }, { p: w || near ? `${(w ?? near)!.first} is ${gradeWord(sharp(sim, corner)).toLowerCase()} and spots about ${Math.round(sharp(sim, corner) * 100)}% of police sweeps. When they do, your seller is gone for ${RISK.hide} hours and nothing is lost. Police also stop them less.` : `${day ? `About a ${day}% chance of a police sweep on a day like this. Without` : 'Police pay little attention here now. Later on, without'} a lookout they take up to ${RISK.grab} goods, the day's money and sometimes the seller. A better guard sees more of them coming.` });
  if (w) rows.push({ label: `Send ${w.first} back`, note: `To guard ${sim.lotName(w.post)}`, run: () => callOff(sim, corner) });
  for (const o of guards.slice(0, 5)) { const at = watching(sim, o); rows.push({ label: `Post ${sim.name(o)} here`, note: `${gradeWord(gradeOf(sim, o))}, ${money(sim.wage(o))} a day · ${at >= 0 ? `watches ${name(sim, at)} now` : `guards ${sim.lotName(o.post)} now`}`, run: () => postLookout(sim, corner, o) }); }
  if (!w && !guards.length) rows.push({ tip: 'Make somebody on your crew a guard to post them here. One lookout also covers the corners next to theirs.' });
  rows.push({ h: 'The money', tone: k?.told ? 'bad' : 'cash', n: k?.told ? 'Looks light' : undefined });
  if (k?.caught) rows.push({ p: `${p.first} kept about ${money(k.kept)}.` }, { label: 'Give them a warning', main: true, note: 'Half of it back. They behave for a while', run: () => { const r = warnSeller(sim, corner); if (r.ok) paid(g, k.kept * RISK.back); return r; } }, { label: `Let ${p.first} go`, note: 'Off the corner and off the payroll', run: () => { closeCorner(sim, corner); sim.dismiss(p); return `${p.first} doesn't work for you any more.`; } });
  else rows.push({ label: 'Check the count', note: q.counted === sim.state.day ? 'You did that today' : 'Somebody honest won\'t like being asked', off: q.counted === sim.state.day, run: () => { const r = checkCount(sim, corner); if (r.ok) paid(g, Math.max(200, q.today.took)); return r; } }, { tip: 'Sellers who trust you don\'t skim. Pay them fairly, and look after them.' });
  return rows;
}
/** The three prices, set for the corner whoever stands on it. */
const ASKS: Tier[] = ['high', 'standard', 'discount'];
const pct = (n: number) => Math.round(Math.abs(n - 1) * 100);
/** What the price picked does on this corner, with the people who live round it. */
function askNote(sim: Sim, corner: number, t: Tier) {
  const m = means(sim, corner), who = m < 0.35 ? 'Money is tight round here.' : m > 0.65 ? 'People round here have money.' : 'People round here get by.';
  if (t === 'standard') return `${who} The going rate, and the usual crowd.`;
  const n = pct(crowdAt(sim, corner, t));
  return t === 'high' ? `${who} Each sale brings ${pct(TIERS.high.mult)}% more, and about ${n}% fewer buy. Stock lasts longer.` : `${who} Each sale brings ${pct(TIERS.discount.mult)}% less, and about ${n}% more buy. Stock goes faster, and the corner gets known sooner.`;
}
/** What there is to pick from. Moonshine stays off the list until you have a still going or liquor to sell. */
const offered = (sim: Sim, picked?: Good) => GOODS.filter(k => k !== 'hooch' || picked === 'hooch' || sim.state.furn.some(f => (f.kind === 'still' || f.kind === 'mashbarrel') && sim.bizAt(f.lot)?.faction === 0) || sim.state.biz.some(b => b.faction === 0 && b.store.hooch + b.store.rotgut > 0) || sim.carrying('hooch') + sim.carrying('rotgut') > 0);
function card(g: Game, panel: Panel, corner: number, back: () => void): View {
  const { sim } = g, q = pitchAt(sim, corner), look = lookOf(sim, corner), all = runners(sim), rows: Row[] = [];
  let now = picked.get(g); if (now?.corner !== corner) picked.set(g, (now = { corner, who: q?.who ?? (all.find(p => cornerOf(sim, p) < 0) ?? all[0])?.id ?? -1, good: q?.good ?? 'weed', second: q?.second }));
  const pick = now, who = all.find(p => p.id === pick.who), S = SELL[pick.good], also = pick.second === pick.good ? undefined : pick.second, same = q?.who === pick.who && q?.good === pick.good && q?.second === also, why = who && refuses(sim, who);
  if (q) {
    const p = sim.state.people[q.who], left = goodsOf(q).map(k => ({ k, n: supply(sim, p, k).n })), any = left.filter(o => o.n);
    rows.push({ h: 'Selling now', tone: 'cash', n: cap(waresOf(q)) }, { pairs: [['Seller', `${sim.name(p)}, ${onCorner(sim, p) ? 'out there now' : hiding(sim, q) ? 'keeping out of sight' : shiftText(sim, p)}`], ['Today', `${q.today.n} sold for ${money(q.today.took)}`], ['Yesterday', `${q.last.n} sold for ${money(q.last.took)}`], ['Corner wants', wants(sim, corner, q.good) ? `${wants(sim, corner, q.good)} more today, of about ${Math.round(mostOf(sim, corner, q.good))}` : 'No more today'], ['Left to sell', any.length ? `${any.map(o => { const { item } = supply(sim, p, o.k); return o.k === 'weed' ? `${o.n} ${ITEMS[item].name.toLowerCase()} (${showOf(item)})` : `${o.n} ${SELL[o.k].name.toLowerCase()}`; }).join(', ')} at ${sim.lotName(p.post)}` : `Nothing at ${sim.lotName(p.post)}`]] }, ...riskRows(g, corner));
  }
  rows.push({ h: 'What to sell', tone: 'goal' }, { seg: offered(sim, pick.good).map(k => ({ label: SELL[k].name, on: pick.good === k, run: () => { pick.good = k; } })) }, { p: `${S.crowd}.` },
    { chips: [{ text: cap(fit(sim, corner, pick.good)), tone: S.fits[kindOf(sim, corner)] >= 0.9 ? 'cash' : 'bad' }, { text: `Busiest ${clock(S.peak[0])} to ${clock(S.peak[1])}` }, { text: `Turns the corner ${S.mood}`, tone: TONE[S.mood] }, ...(pick.good === 'vapes' ? [{ text: trendWord(sim), tone: 'net' as const }] : [])] },
    { h: 'And beside it', tone: 'goal' }, { seg: [{ label: 'Nothing', on: !also, run: () => { pick.second = undefined; } }, ...offered(sim, also).filter(k => k !== pick.good).map(k => ({ label: SELL[k].name, on: also === k, run: () => { pick.second = k; } }))] }, ...(also ? [{ tip: `Each draws part of its own crowd, and the corner turns a little both ways. It buys no more in all, but the price of each falls more slowly.${[pick.good, also].includes('chip') ? ' Next to the Brick crowd it buys less, since others stay away.' : ''}` }] : []),
    ...(pick.good === 'weed' || also === 'weed' ? [{ tip: `Bags go out first (${showOf('baggies')}), then jars (${showOf('jars')}) and edibles (${showOf('edibles')}: more buyers, more police). Few take it loose (${showOf('weed')}).` }] : []),
    ...(pick.good === 'chip' || also === 'chip' ? [{ tip: 'Brick is sold here as chips. A cutting table turns Brick into them.' }] : []));
  const ask = askOf(sim, corner);
  rows.push({ h: 'What to charge', tone: 'goal' }, { seg: ASKS.map(t => ({ label: TIERS[t].label, on: ask === t, run: () => { setAsk(sim, corner, t); } })) }, { p: askNote(sim, corner, ask) }, ...neighborRows(sim, corner, [pick.good, ...(also ? [also] : [])]));
  rows.push({ h: 'Who stands there', tone: 'you' });
  if (!all.length) rows.push({ p: 'You need a runner. Make somebody on your crew one, and post them at a place of yours with a rack.' });
  for (const p of all) { const at = cornerOf(sim, p), no = refuses(sim, p), n = supply(sim, p, pick.good).n; rows.push({ label: sim.name(p), on: pick.who === p.id, note: no ?? `${cap(shiftText(sim, p))} · ${at >= 0 && at !== corner ? `sells on ${name(sim, at)} now` : `${n} ${S.name.toLowerCase()} on the racks at ${sim.lotName(p.post)}`}`, off: !!no, run: () => { pick.who = p.id; } }); }
  if (who && !why) {
    const f = forecast(sim, corner, pick.good, who, also), what = [pick.good, ...(also ? [also] : [])].map(k => SELL[k].name.toLowerCase()).join(' and '), sold = Math.round(f.sold), lost = Math.round(f.lost);
    rows.push({ p: `With enough to sell, about ${about(f.took)} a day for ${sold} ${what}, after ${who.first}'s share.` }, { tip: `An average over the next week. It counts the price falling as you sell${lost ? `, about ${lost} a day taken by police and the time ${who.first} loses to them` : ' and police stops'}. It leaves out ${who.first}'s wage of ${money(sim.wage(who))} a day and what the goods cost you.` });
    rows.push( { label: same ? 'Already selling' : q ? 'Change it' : `Put ${who.first} on the corner`, main: true, off: same, note: same ? `${who.first} is on it` : 'They stop selling to shops while they do this', run: () => openCorner(sim, corner, who, pick.good, also) });
  }
  if (q) rows.push({ label: 'Take them off the corner', note: 'Back to selling to shops', run: () => closeCorner(sim, corner) });
  const shops = sim.state.biz.filter(b => b.lot < 1000 && b.owner >= 0 && b.status !== 'shut' && sim.lot(b).corner === corner);
  rows.push({ h: 'The corner', tone: look ? TONE[look] : 'plain', n: look ? cap(look) : 'Ordinary' }, { meters: MOODS.map(m => ({ label: cap(m), n: moodOf(sim, corner, m), of: 100, value: String(Math.round(moodOf(sim, corner, m))), tone: TONE[m] })) },
    { tip: `Selling turns a corner over some days. Relaxed corners are good for corner stores, diners, gas stations and liquor stores. Trendy ones are good for electronics, records, clothes, video stores and arcades. Rough ones hurt every shop, but make property there cheaper. It wears off slowly once you stop. Rough corners take the longest, and heal faster with weed or vapes. It shows from ${CORNERS.shows}.` },
    ...(shops.length ? [{ pairs: shops.slice(0, 6).map(b => { const n = Math.round(swing(sim, corner, sim.kind(b)) * 100); return [n > 0 ? `+${n}%` : `${n}%`, `${sim.lotName(b.lot)} (${BIZ[sim.kind(b)].label.toLowerCase()})`] as [string, string]; }) }] : []),
    { label: 'Mark it on my map', run: () => { const c = sim.city.corners[corner]; g.waypoint = { x: c.x, z: c.z, label: c.name }; return 'Marked on your map.'; } });
  return { title: name(sim, corner), sub: `Your corner in ${place(sim, corner)}`, tone: look ? TONE[look] : 'goal', leave: { label: 'Back', run: back }, rows };
}
const openCard = (g: Game, panel: Panel, corner: number) => { const back = backTo(panel); picked.delete(g); panel.open(() => card(g, panel, corner, back)); };
/** What is wrong on a worked corner and wants the player, the worst first. */
export function troubles(sim: Sim, corner: number): string[] {
  const q = pitchAt(sim, corner); if (!q) return [];
  const p = sim.state.people[q.who], raid = sim.state.x.corners.raid;
  return [...(pressAt(sim, corner) ? ['rivals pushed in'] : []), ...(raid && raid.corner === corner && !raid.warned && sim.now() - raid.at < 24 ? ['police swept it'] : []), ...(q.skim?.told ? ['money looks light'] : []), ...(goodsOf(q).some(k => supply(sim, p, k).n) ? [] : ['nothing left to sell'])];
}
const line = (g: Game, panel: Panel, corner: number): Row => { const { sim } = g, q = pitchAt(sim, corner), look = lookOf(sim, corner), wrong = troubles(sim, corner); return { label: name(sim, corner), tone: wrong.length ? 'bad' : look ? TONE[look] : undefined, alert: wrong.length > 0, note: `${wrong.length ? `${wrong.join(' · ').replace(/^./, c => c.toUpperCase())} · ` : ''}${q ? `${sim.state.people[q.who].first} sells ${waresOf(q)} · ${money(q.today.took)} today${askOf(sim, corner) === 'standard' ? '' : ` · ${TIERS[askOf(sim, corner)].label.toLowerCase()}`}` : place(sim, corner)}${look ? ` · ${look}` : ''}`, run: () => openCard(g, panel, corner) }; };
/** Every corner the player holds: the ones being worked, then the ones that suit something best. */
function list(g: Game, panel: Panel, back: () => void): View {
  const { sim } = g, on = new Set(worked(sim)), best = (c: number) => Math.max(...GOODS.map(k => SELL[k].fits[kindOf(sim, c)])), all = held(sim).filter(c => !on.has(c)).sort((a, b) => best(b) - best(a) || a - b);
  return { title: 'Your corners', sub: 'Pick one to sell on', tone: 'cash', leave: { label: 'Back', run: back }, rows: [...(on.size ? [{ h: 'Selling' }, ...[...on].map(c => line(g, panel, c))] : []), { h: 'Free' }, ...(all.length ? all.map(c => line(g, panel, c)) : [{ p: 'None. Hold more corners.' }])] };
}
const openList = (g: Game, panel: Panel) => { const back = backTo(panel); panel.open(() => list(g, panel, back)); };

/** On a runner's card. */
function runnerRows(g: Game, p: Person, panel: Panel): Row[] {
  const { sim } = g; if (p.crew !== 'runner' || !held(sim).length) return []; const c = cornerOf(sim, p);
  return [{ h: 'Corner', tone: 'cash' }, c >= 0 ? line(g, panel, c) : { label: 'Put them on a corner', note: refuses(sim, p) ?? 'Sells in the street instead of to shops', off: !!refuses(sim, p), run: () => openList(g, panel) }];
}
export const cornersScreen: Screen = {
  crew: runnerRows,
  page: { Empire(g, panel) {
    const { sim } = g, on = worked(sim), free = held(sim).length - on.length; if (!on.length && !free) return [];
    return [{ h: 'Corners', tone: 'cash', n: on.length ? `${money(on.reduce((n, c) => n + pitchAt(sim, c)!.today.took, 0))} today` : undefined }, ...on.map(c => line(g, panel, c)), { label: on.length ? 'All your corners' : 'Sell on a corner', note: `${free} ${free === 1 ? 'corner' : 'corners'} of yours with nobody selling`, run: () => openList(g, panel) }];
  } },
};
