import type { Game } from '../game/game';
import { BIZ } from '../sim/data';
import { CORNERS, GOODS, MOODS, SELL, closeCorner, cornerOf, held, kindOf, lookOf, moodOf, onCorner, openCorner, pitchAt, refuses, forecast, mostOf, supply, swing, trendWord, wants, worked, type Good, type Mood } from '../sim/corners';
import { clock, shiftText } from '../sim/schedule';
import { money, type Person, type Sim } from '../sim/sim';
import type { Screen } from './features';
import type { Panel, Row, View } from './panel';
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
const picked = new WeakMap<Game, { corner: number; who: number; good: Good }>();
function card(g: Game, panel: Panel, corner: number, back: () => void): View {
  const { sim } = g, q = pitchAt(sim, corner), look = lookOf(sim, corner), all = runners(sim), rows: Row[] = [];
  let now = picked.get(g); if (now?.corner !== corner) picked.set(g, (now = { corner, who: q?.who ?? (all.find(p => cornerOf(sim, p) < 0) ?? all[0])?.id ?? -1, good: q?.good ?? 'weed' }));
  const pick = now, who = all.find(p => p.id === pick.who), S = SELL[pick.good], same = q?.who === pick.who && q?.good === pick.good, why = who && refuses(sim, who);
  if (q) {
    const p = sim.state.people[q.who], left = supply(sim, p, q.good).n;
    rows.push({ h: 'Selling now', tone: 'cash', n: SELL[q.good].name }, { pairs: [['Seller', `${sim.name(p)}, ${onCorner(sim, p) ? 'out there now' : shiftText(sim, p)}`], ['Today', `${q.today.n} sold for ${money(q.today.took)}`], ['Yesterday', `${q.last.n} sold for ${money(q.last.took)}`], ['Corner wants', wants(sim, corner, q.good) ? `${wants(sim, corner, q.good)} more today, of about ${Math.round(mostOf(sim, corner, q.good))}` : 'No more today'], ['Left to sell', left ? `${left} at ${sim.lotName(p.post)}` : `Nothing at ${sim.lotName(p.post)}`]] });
  }
  rows.push({ h: 'What to sell', tone: 'goal' }, { seg: GOODS.map(k => ({ label: SELL[k].name, on: pick.good === k, run: () => { pick.good = k; } })) }, { p: `${S.crowd}.` },
    { chips: [{ text: cap(fit(sim, corner, pick.good)), tone: S.fits[kindOf(sim, corner)] >= 0.9 ? 'cash' : 'bad' }, { text: `Busiest ${clock(S.peak[0])} to ${clock(S.peak[1])}` }, { text: `Turns the corner ${S.mood}`, tone: TONE[S.mood] }, ...(pick.good === 'vapes' ? [{ text: trendWord(sim), tone: 'net' as const }] : [])] },
    ...(pick.good === 'chip' ? [{ tip: 'Brick is sold here as chips. A cutting table turns Brick into them.' }] : []));
  rows.push({ h: 'Who stands there', tone: 'you' });
  if (!all.length) rows.push({ p: 'You need a runner. Make somebody on your crew one, and post them at a place of yours with a rack.' });
  for (const p of all) { const at = cornerOf(sim, p), no = refuses(sim, p), n = supply(sim, p, pick.good).n; rows.push({ label: sim.name(p), on: pick.who === p.id, note: no ?? `${cap(shiftText(sim, p))} · ${at >= 0 && at !== corner ? `sells on ${name(sim, at)} now` : `${n} ${S.name.toLowerCase()} on the racks at ${sim.lotName(p.post)}`}`, off: !!no, run: () => { pick.who = p.id; } }); }
  if (who && !why) {
    const f = forecast(sim, corner, pick.good, who), sold = Math.round(f.sold), lost = Math.round(f.lost);
    rows.push({ p: `With enough to sell, about ${about(f.took)} a day for ${sold} ${S.name.toLowerCase()}, after ${who.first}'s share.` }, { tip: `An average over the next week. It counts the price falling as you sell${lost ? `, about ${lost} a day taken by police and the time ${who.first} loses to them` : ' and police stops'}. It leaves out ${who.first}'s wage of ${money(sim.wage(who))} a day and what the goods cost you.` });
    rows.push( { label: same ? 'Already selling' : q ? 'Change it' : `Put ${who.first} on the corner`, main: true, off: same, note: same ? `${who.first} is on it` : 'They stop selling to shops while they do this', run: () => openCorner(sim, corner, who, pick.good) });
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
const line = (g: Game, panel: Panel, corner: number): Row => { const { sim } = g, q = pitchAt(sim, corner), look = lookOf(sim, corner); return { label: name(sim, corner), tone: look ? TONE[look] : undefined, note: `${q ? `${sim.state.people[q.who].first} sells ${SELL[q.good].name.toLowerCase()} · ${money(q.today.took)} today` : place(sim, corner)}${look ? ` · ${look}` : ''}`, run: () => openCard(g, panel, corner) }; };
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
