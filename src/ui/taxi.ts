import type { Side } from './features';
import { crossingOf, outOfTown } from '../world/country';
import type { Game } from '../game/game';
import { cabFor, cancelTaxi, clockText, doorOf, holdUp, payUp, quote, runOff, setOff } from '../game/taxi';
import { lengthOf } from '../game/lanes';
import { route } from '../game/route';
import { bigPlace, bigSpot } from '../sim/missions';
import { money } from '../sim/sim';
import { TAXI, callTaxi, cancelCall, driverName, driverOf, dues, isLate, meter, taxis } from '../sim/taxi';
import { addressOf } from '../world/address';
import { lotOf, type Lot } from '../world/city';
import { BigMap } from './bigmap';
import type { Screen } from './features';
import { CityMap } from './map';
import type { Panel, Row, View } from './panel';

interface Place { x: number; z: number; label: string; kind: 'mark' | 'job' | 'own' | 'pin' | 'map' }
/** Closer than this there is nothing to drive. */
const SHORT = 35;
const maps = new WeakMap<Game, BigMap>();

/** Places worth offering without looking for them on the map: the marker, jobs, the player's own places and their pins. */
export function places(g: Game): Place[] {
  const { sim } = g, out: Place[] = [], at = (lot: number) => doorOf(g.city.lots[lotOf(lot)]), add = (p: Place) => { if (!out.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 4)) out.push(p); };
  if (g.waypoint) add({ x: g.waypoint.x, z: g.waypoint.z, label: g.waypoint.label, kind: 'mark' });
  if (sim.state.raid) add({ ...at(sim.state.raid.biz), label: sim.lotName(sim.state.raid.biz), kind: 'job' });
  for (const j of sim.state.jobs) if (!j.done) add({ ...at(j.target), label: sim.lotName(j.target), kind: 'job' });
  for (const j of sim.state.x.missions.jobs) { const q = bigSpot(sim, j); add({ x: q.x, z: q.z, label: sim.lotName(bigPlace(sim, j)), kind: 'job' }); }
  for (const b of sim.owned()) add({ ...at(b.lot), label: sim.kind(b) === 'home' ? 'Home' : sim.lotName(b.lot), kind: 'own' });
  for (const q of sim.state.pins ?? []) add({ ...q, kind: 'pin' }); return out;
}
/** In the back of a taxi: where to, with the fare before agreeing, or what to pay at the end. */
export function openTaxi(g: Game, panel: Panel) { if (taxis(g.sim).trip) openPay(g, panel); else openWhere(g, panel); }

function openWhere(g: Game, panel: Panel) {
  const { sim } = g, car = g.riding; if (!car?.cab) return; const list = places(g), driver = car.cab.driver; let pick: Place | null = null;
  const m = maps.get(g) ?? new BigMap(g, new CityMap(g.city), true, 'Click a building to go there · Drag to move · Scroll to zoom'); maps.set(g, m);
  const near = (p: { x: number; z: number }) => quote(g, p).metres < SHORT, go = () => { if (pick && setOff(g, pick)) { panel.close(); return; } return pick ? undefined : 'Pick a place first.'; };
  const choose = (l: Lot): Place => ({ ...doorOf(l), label: l.biz === 'home' ? 'Home' : l.biz || l.civic || l.mark ? sim.lotName(l.id) : addressOf(g.city, l.id).text, kind: 'map' });
  panel.open((): View => {
    const q = pick && quote(g, pick), rows: Row[] = [];
    m.round = {
      stops: () => (pick ? [{ x: pick.x, z: pick.z, name: pick.label, off: false, picked: true }] : []), line: () => (pick ? route(g.city, car, pick).map(p => [p.x, p.z] as [number, number]) : []), spots: () => [], can: () => true, hint: 'Click to go here', open: () => {},
      add: l => panel.act(() => { if (!l) return 'Click a building.'; const p = choose(l); if (near(p)) return 'That is right here.'; pick = p; return; }),
    };
    m.refresh(); rows.push({ banner: m.el }, { h: 'Where to?', tone: 'goal' });
    if (pick && q) rows.push({ total: money(q.fare) }, { pairs: [['To', pick.label], ['By street', `${Math.round(q.metres / 10) * 10} m`], ['There by', clockText(sim.state.hour + q.hours)]] }, { label: 'Go', main: true, note: sim.state.dirty < q.fare ? `You have ${money(sim.state.dirty)}` : 'You pay when you get there', off: sim.state.dirty < q.fare, run: go });
    else rows.push({ p: 'Click a building on the map, or pick one of these. You see the fare first.' });
    const title = { mark: 'Your marker', job: 'Jobs', own: 'Your places', pin: 'Your pins', map: '' };
    for (const k of ['mark', 'job', 'own', 'pin'] as const) {
      const some = list.filter(p => p.kind === k); if (!some.length) continue; rows.push({ h: title[k], tone: k === 'own' ? 'you' : k === 'job' ? 'bank' : 'goal' });
      for (const p of some) { const here = near(p); rows.push({ label: p.label, on: p === pick, off: here, note: here ? 'You are here' : money(quote(g, p).fare), run: () => { pick = p; } }); }
    }
    rows.push({ tip: `${money(TAXI.start)} to sit down and ${money(1)} for every ${TAXI.per} m by street. ${crossingOf(g.city) === 'bridge' ? `Over the bridge there is a ${money(TAXI.tunnel)} toll on top.` : `Through the tunnel is ${money(TAXI.tunnel)} more.`} Late at night it is half as much again.` });
    return { title: 'Taxi', tone: 'goal', skin: 'plan', sub: `${driverName(sim, driver)}${isLate(sim) ? ' · Night fare' : ''}`, close: 'Not now', rows };
  });
}

function openPay(g: Game, panel: Panel) {
  const { sim } = g, t = taxis(sim).trip; if (!t?.there) return;
  panel.open((): View => {
    const p = driverOf(sim, t.driver), rows: Row[] = [{ total: money(dues(t, 'exact')) }], cash = Math.floor(sim.state.dirty), pay = (how: 'exact' | 'small' | 'good') => () => { panel.close(); payUp(g, how); };
    if (t.saw) rows.push({ p: `${p?.first ?? 'The driver'} saw what you have on you. A good tip would help them forget.` });
    const poor = cash < dues(t, 'exact');
    rows.push({ label: poor ? `Pay the ${money(cash)} you have` : `Pay ${money(dues(t, 'exact'))}`, main: !t.saw, run: pay('exact') });
    for (const how of ['small', 'good'] as const) rows.push({ label: `Pay ${money(dues(t, how))}`, main: how === 'good' && !!t.saw, note: how === 'good' ? `With a good tip${t.saw ? '. They keep it to themselves' : ''}` : 'With a small tip', off: cash < dues(t, how), run: pay(how) });
    rows.push({ h: 'Or', tone: 'bad' }, { label: 'Run off without paying', tone: 'bad', note: 'A small crime, and they won\'t forget your face', run: () => { panel.close(); runOff(g); } }, { label: 'Take the driver\'s money', tone: 'bad', note: 'Robbery. They won\'t drive for a while', run: () => { panel.close(); holdUp(g); } });
    return { title: p ? sim.name(p) : 'Driver', tone: 'goal', sub: `${t.label}${p ? ` · ${sim.trustWord(p.rel)}` : ''}`, close: 'Stay in', rows };
  });
}

/** The taxi's part of the map's side column. */
export function taxiSide(g: Game): Side | null {
  const { sim } = g, t = taxis(sim), cab = cabFor(g), head = 'Taxi';
  if (g.riding) return null;
  if (cab) {
    const dist = Math.round(Math.hypot(cab.car.x - g.player.x, cab.car.z - g.player.z));
    return {
      head,
      notes: [cab.here ? `Your taxi is waiting, ${dist} m away.` : `Your taxi is on its way (${dist} m away).`],
      acts: [{ label: 'Cancel taxi', run: () => cancelTaxi(g) }],
    };
  }
  if (t.call) return { head, notes: ['Your taxi is on its way.'], acts: [{ label: 'Cancel taxi', run: () => cancelCall(sim) }] };
  return { head, notes: [`${money(TAXI.start)} and up${isLate(sim) ? ', night fare' : ''}. ${outOfTown(g.city, g.player.x) ? 'It has to come out from town, so give it a while.' : 'Or wave one down when its roof sign is lit.'}`], acts: [{ label: '🚕 Call a taxi', off: !!g.driving, run: () => callTaxi(sim, { x: g.player.x, z: g.player.z }, g.wanted > 0) }] };
}

export const taxiScreen: Screen = {
  hud: g => {
    const t = taxis(g.sim).trip, c = g.riding, cab = cabFor(g);
    if (c && t) return [{ text: `Meter ${money(meter(t))}${t.there || t.cut ? '' : ` · ${t.label}, ${Math.round(lengthOf(c, c.path ?? []) / 10) * 10} m to go`}`, tone: 'cash' }];
    return cab || taxis(g.sim).call ? [{ text: cab?.here ? 'Your taxi is waiting' : 'Taxi on its way', tone: 'goal' }] : [];
  },
};
