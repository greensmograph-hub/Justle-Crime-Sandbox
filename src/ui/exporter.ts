/** Talking to the Exporter, their list as a sheet of paper, and who puts in a word. Rules are in src/sim/exporter.ts. */
import { money } from '../core/money';
import { EXPORT, clock, fills, handOver, introduce, keeper, of, offerFor, paintName, papersPay, turnedAway, whereIs, whyNot, yardOf, type Want } from '../sim/exporter';
import { exporterChat, exporterGift, exporterIntel, exporterReferDeveloper, webOf } from '../sim/socialweb';
import { lotOf, lotPoint } from '../world/city';
import { isStraight } from '../sim/straight';
import type { Person } from '../sim/sim';
import { PAINTS, carShow } from '../sim/tune';
import { SPECS, type CarKind } from '../game/carPhysics';
import { brought, gone, isExporter, nameOf, onLot } from '../game/exporter';
import type { Game } from '../game/game';
import { paid } from '../game/juice';
import type { Screen } from './features';
import type { Row, View } from './panel';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const when = (now: number, due: number) => { const h = Math.max(0, due - now), day = Math.floor(due / 24) - Math.floor(now / 24); return `${day < 1 ? 'today' : day < 2 ? 'tomorrow' : `in ${day} days`} by ${clock(Math.floor(due % 24))}${h < 12 ? `, ${Math.round(h)} hours left` : ''}`; };
const make = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
/** The list itself, typed on one sheet and stamped as the cars come in. */
function sheet(g: Game): Row {
  const { sim } = g, box = make('div', 'wantlist'), now = sim.now(); box.append(make('b', '', 'Wanted'));
  for (const w of of(sim).list) {
    const row = make('div', `want ${w.state}`), chip = make('i', ''); chip.style.background = `#${PAINTS[w.paint].hex.toString(16).padStart(6, '0')}`;
    const text = make('div', ''); text.append(make('strong', '', `${cap(paintName(w.paint))} ${SPECS[w.kind as CarKind].name}`), make('span', '', `${w.state === 'taken' ? 'You have it' : w.wear ? 'A few marks are fine' : 'Not a scratch'}. ${cap(when(now, w.due))}`));
    row.append(chip, text, make('em', '', money(w.pay))); const mark = w.state === 'done' ? 'Shipped' : w.state === 'gone' ? 'Too late' : ''; if (mark) row.append(make('u', '', mark)); box.append(row);
  }
  return { el: box };
}
const hint = (g: Game, w: Want): Row => ({ icon: 'car', label: `Mark the ${paintName(w.paint)} ${SPECS[w.kind as CarKind].name} on my map`, note: whereIs(g.sim, w), run: () => { g.waypoint = { x: w.x, z: w.z, label: cap(`${paintName(w.paint)} ${SPECS[w.kind as CarKind].name}`) }; return 'It is on your map.'; } });
export function listRows(g: Game): Row[] {
  const { sim } = g, x = of(sim), now = sim.now(); if (!x.vouched) return [];
  const y = yardOf(sim.city), open = x.list.filter(w => w.state === 'open'), shut = x.shut > now;
  return [{ h: 'The Exporter', tone: 'goal', n: shut ? 'Lot shut' : `New list ${when(now, x.next).split(' by')[0]}` }, ...(x.list.length ? [sheet(g)] : [{ p: 'No list at the moment.' }]), ...open.map(w => hint(g, w)),
    { icon: 'car', label: 'Mark the lot on my map', note: 'On the quay, between the warehouses', run: () => { g.waypoint = { x: y.x, z: y.z, label: 'The Exporter' }; return 'It is on your map.'; } },
    { tip: `Full price is for a car nobody chased, with no new dents, before police are looking for it. A chase takes ${EXPORT.chase * 100}% off, any scratch at least ${EXPORT.scratch * 100}%. New papers settle the heat and the chase, and not the dents.` }];
}
function meetView(g: Game): View {
  const { sim } = g, p = keeper(sim)!, x = of(sim), c = onLot(g), rows: Row[] = []; p.met = true;
  const says = g.wanted ? 'You brought company. Leave. Come back alone.' : x.mean ? 'You have a car, or you have a reason to be on my lot. Which?' : sim.state.stats.exportClean ? 'Good to see you. Clean work, last time.' : 'I ship cars. I tell you which. You bring them exactly as asked, and we never have a long conversation.';
  rows.push({ p: `"${says}"` });
  if (c) {
    const car = brought(g, c), why = turnedAway(sim, car), w = fills(sim, c.kind, c.mark), show = carShow(c.kind, 0, true, c.tune), o = w ? offerFor(w, car) : null, pay = o ? o.pay : papersPay(show, c.damage), load = sim.state.trunk.length;
    rows.push({ h: cap(nameOf(c)), tone: 'you', n: `${Math.round((1 - c.damage) * 100)}% condition` });
    if (why) rows.push({ p: why });
    else {
      if (o) rows.push({ pairs: [['Full price', money(o.full)], ...o.cuts.map(([k, n]): [string, string] => [k, `-${money(n)}`]), ...(o.clean ? [['Condition', 'Exactly as asked'] as [string, string]] : [])] });
      rows.push({ label: `Hand it over · ${money(pay)}`, main: true, icon: 'car', off: !!g.wanted || load > 0, note: load ? 'Empty the trunk first' : g.wanted ? 'Not with police after you' : 'Cash, now', run: () => { const r = handOver(sim, brought(g, c), show); if (r.ok) { gone(g, c); paid(g, r.pay); if (r.clean) g.sfx('done'); } return r; } });
    }
  } else rows.push({ p: 'Leave a car on the lot, step out, and talk to them.' });
  rows.push({ h: 'The list', tone: 'goal' }, ...listRows(g).filter(r => !('label' in r && r.label === 'Mark the lot on my map')).slice(1), { h: 'What else they take', tone: 'net' }, { p: 'Any car with new papers. A garage of your own can give one a new identity in two days.' });
  const W = webOf(sim);
  rows.push(
    { h: 'Talk & trust', tone: 'you' },
    { label: 'Catch up', note: `Trust +2 (10+ unlocks 3-car lists · currently ${p.rel})`, off: W.chatDay.exporter === sim.state.day, run: () => exporterChat(sim) },
    { label: 'Drop off parts & grease · $150', note: 'Trust +6', off: W.giftDay.exporter === sim.state.day || sim.state.dirty < 150, run: () => { const r = exporterGift(sim); if (r.ok) g.sfx('cash'); return r; } },
    ...(p.rel >= 8 ? [{ label: 'Ask for the Hot Sheet', note: W.intelDay.exporter === sim.state.day ? 'Asked today' : 'Flags live GPS trackers & top payout car', off: W.intelDay.exporter === sim.state.day, run: () => { const r = exporterIntel(sim); if (r.ok && r.markLot !== undefined) g.waypoint = { ...lotPoint(g.city.lots[lotOf(r.markLot)], 0), label: 'Top wanted car' }; return r; } }] : []),
    ...(p.rel >= 12 && !W.referred.includes('exporter:dev') ? [{ label: 'Ask who owns the port warehouses', note: 'Introduces you to a Shark developer (+6 trust)', run: () => { const r = exporterReferDeveloper(sim); if (r.ok && r.markLot !== undefined) g.waypoint = { ...lotPoint(g.city.lots[lotOf(r.markLot)], 0), label: r.markLabel ?? 'Shark developer' }; return r; } }] : []),
  );
  return { title: sim.name(p), sub: x.mean ? 'Runs the lot now' : 'The Exporter', tone: 'goal', rows };
}
/** Somebody who could put in a word. A gang boss does it at the table. */
export function introRows(g: Game, p: Person, boss = false): Row[] {
  const { sim } = g; if (of(sim).vouched || !(sim.state.stats.cars ?? 0)) return [];
  const why = whyNot(sim, p, boss); return [{ h: 'Better work', tone: 'goal' }, { label: 'Who buys the good cars?', note: why || 'They know somebody on the quay', off: !!why, run: () => { const r = introduce(sim, p, boss); if (r.ok) { const y = yardOf(sim.city); g.waypoint = { x: y.x, z: y.z, label: 'The Exporter' }; g.sfx('done'); } return r; } }];
}
export const exporterScreen: Screen = {
  meet: (g, a) => (isExporter(g, a) ? meetView(g) : null),
  page: { Empire: listRows },
  shop: (g, b, p) => (g.sim.kind(b) === 'chop' && b.faction === -1 && !isStraight(g.sim, b) && g.sim.canDeal(b) ? introRows(g, p) : []),
};
