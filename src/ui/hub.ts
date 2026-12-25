/**
 * The new phone design, from the mockup Brogreen settled on: a rail of sections down the left, a list beside it and the
 * page to the right. Alerts, Places, Crew and Jobs are laid out afresh. Order, World and Me reuse the rows of the old
 * pages, so nothing a player could do is gone. The classic phone is still in screens.ts, one switch away.
 */
import type { Game } from '../game/game';
import { money } from '../sim/sim';
import type { Furn, Person } from '../sim/sim';
import { FURN } from '../sim/data';
import { HANDFUL } from '../sim/posts';
import { flats, landOf } from '../sim/landlord';
import { queue } from '../sim/repairs';
import { addressOf } from '../world/address';
import { lotOf, lotPoint } from '../world/city';
import { powerCap, powerUsed } from '../sim/power';
import { bustText, hoursFor as bustHours } from '../sim/bust';
import { of as exporterOf, paintName } from '../sim/exporter';
import { PESTS, pestsOf, takeCall } from '../sim/pests';
import { SPECS, type CarKind } from '../game/carPhysics';
import { listRows } from './exporter';
import { gigRows } from './computer';
import { openBuilding } from './landlord';
import { troubleTone } from './crew';
import { autoAssign, badges, drop, lift, mood, move, takes } from './assign';
import { crewBar, crewCard, crewRows, draggable, initials, target } from './crewpane';
import { el, press } from './hubdom';
import { accountOf } from '../sim/lease';
import { fatigueOf } from '../sim/needs';
import { bodyOf } from '../sim/wellbeing';
import { isHere, markPlace, marked, dayAt, stations, type Station } from './stations';
import type { Tone } from './tone';
import type { Action, Panel, RailItem, Row, View } from './panel';

export interface HubState { section: string; /** The page picked inside World and Me. */ sub: Record<string, string>; place: number; station: string; /** The right of the floor shows the crew there, not the station. */ pane: 'station' | 'crew'; /** Whose card is open, or -1 for the list. */ crew: number; trouble: boolean; job: string }
export const freshHub = (): HubState => ({ section: 'Empire', sub: {}, place: -1, station: '', pane: 'station', crew: -1, trouble: false, job: '' });
/** Where each page of the classic phone lives now. */
export function aim(st: HubState, tab: string) {
  if (tab === 'Map' || tab === 'Order') st.section = tab;
  else if (tab === 'Empire') { st.section = 'Empire'; st.place = OVERVIEW; }
  else if (tab === 'Heist') { st.section = 'Jobs'; st.job = 'heist'; }
  else { st.section = ME.includes(tab) ? 'Me' : 'World'; st.sub[st.section] = tab; }
}
export interface HubHooks {
  pages(): { names: string[]; tones: Record<string, Tone>; closed: string[]; rows(n: string): Row[] };
  crewCard(p: Person): View; computer(f: Furn): void; mark(lot: number): void; mapEl(): HTMLElement; help(topic: string): void;
  leave: View['leave']; swap: { label: string; run: () => void };
}
const OVERVIEW = -2, BUILDING = -3, EVERYONE = -4, ME = ['Bag', 'You', 'Help'], HANDLED = ['Map', 'Empire', 'Order', 'Heist', ...ME];
const TONE: Record<string, Tone> = { Alerts: 'bad', Map: 'goal', Empire: 'cash', Home: 'cash', Jobs: 'goal', Order: 'bank', World: 'bad', Me: 'plain' };

const actButton = (panel: Panel, a: Action) => { const b = press(panel, a.main && !a.off ? 'act main' : 'act', a.run, el('span', '', el('b', '', a.label), ...(a.note ? [el('small', '', a.note)] : []))); b.disabled = !!a.off; return b; };
/** A line in the list column. */
function pickRow(panel: Panel, on: boolean, tone: Tone | undefined, label: string, note: string, run: () => void) {
  const b = press(panel, `pick${tone ? ` toned ${tone}` : ''}`, () => { run(); }, el('b', '', label), ...(note ? [el('small', '', note)] : [])); b.setAttribute('aria-pressed', String(on)); return b;
}

// ---------- alerts ----------
interface Alert { emoji: string; head: string; why: string; tone: Tone; /** The place it is about, if it is about one. */ place?: number; go: () => void }
export function alerts(g: Game, panel: Panel, st: HubState): Alert[] {
  const { sim } = g, out: Alert[] = [], at = (lot: number) => { st.section = 'Empire'; st.place = lot; };
  if (sim.state.raid) out.push({ emoji: '🔥', head: `${sim.factionName(sim.state.raid.gang)} are coming`, why: 'Raid on the way', tone: 'bad', go: () => { at(sim.state.raid?.biz ?? -1); } });
  for (const p of sim.crew()) {
    if (!troubleTone(sim, p).tone) continue;
    const m = mood(sim, p), jail = m.word === 'In jail', word = m.word === 'Wants a word';
    out.push({ emoji: m.emoji, head: `${sim.name(p)} ${jail ? 'is in jail' : word ? 'wants a word' : 'is hurt'}`, why: jail ? 'Needs bail' : word ? (fatigueOf(bodyOf(sim, p).energy) ? 'Worn out' : 'Waiting on you') : m.word === 'Too hurt' ? 'Too hurt to work' : 'Hurt', tone: m.level,
      go: () => { at(sim.owned().some(b => b.lot === p.post) ? p.post : EVERYONE); st.pane = 'crew'; st.crew = p.id; st.trouble = false; } });
  }
  for (const b of sim.owned()) for (const s of stations(g, panel, b, { crewCard: () => {}, computer: () => {} })) {
    // Crew have their own cards above, and a place with nothing in it has nothing to lose.
    if ((s.tone !== 'bad' && s.tone !== 'bank') || s.id === 'crew') continue;
    out.push({ place: b.lot, emoji: s.emoji, head: `${sim.lotName(b.lot)}: ${s.name.replace(/( ×)? \d+$| ×\d+$/, '').toLowerCase()}`, why: s.status, tone: s.tone, go: () => { at(b.lot); st.station = s.id; st.pane = 'station'; } });
  }
  return out.sort((a, b) => Number(a.tone !== 'bad') - Number(b.tone !== 'bad'));
}
function alertList(panel: Panel, list: Alert[]) {
  return el('div', 'alerts', ...(list.length ? list.map(a => press(panel, `alert ${a.tone}`, () => { a.go(); }, el('i', '', a.emoji), el('span', '', el('b', '', a.head), el('small', '', a.why)))) : [el('p', 'calm', 'Nothing needs you.')]));
}

// ---------- empire ----------
function placeList(g: Game, panel: Panel, st: HubState, lots: number[], building: number) {
  const { sim } = g, crew = sim.crew(), row = (on: boolean, name: string, pickIt: () => void, lot?: number) => {
    const d = el('div', `placerow${on ? ' on' : ''}`, press(panel, 'name', () => { pickIt(); }, name));
    if (lot !== undefined) {
      d.append(press(panel, marked(g, lot) ? 'mark on' : 'mark', () => markPlace(g, lot), marked(g, lot) ? '📍 Marked' : '📍 Map'));
      target(g, panel, d, p => move(sim, p, lot));
    }
    return d;
  };
  const all = crew.length ? [press(panel, `everyone${st.place === EVERYONE ? ' on' : ''}`, () => { st.place = EVERYONE; st.crew = -1; }, el('b', '', '👥 All Crew'), el('em', '', String(crew.length)))] : [];
  return el('aside', 'hublist', ...all, ...lots.map(l => row(st.place === l, sim.lotName(l), () => { st.place = l; st.station = ''; st.crew = -1; }, l)),
    ...(building >= 0 ? [row(st.place === BUILDING, 'Your building', () => { st.place = BUILDING; })] : []), row(st.place === OVERVIEW, 'Overview', () => { st.place = OVERVIEW; }));
}
function meterBar(n: number, of: number, value: string, tone: Tone) { const i = el('i'); i.style.width = `${of > 0 ? Math.max(0, Math.min(100, (n / of) * 100)) : 0}%`; return el('span', `hbar ${tone}`, i, el('b', '', value)); }
function placeHead(g: Game, panel: Panel, st: HubState, lot: number, here: number) {
  const { sim } = g, b = sim.bizAt(lot)!, m = dayAt(g, b), used = powerUsed(sim, lot), cap = powerCap(sim, lot), rent = accountOf(sim, lot)?.rent;
  const fig = (label: string, value: string, tone: Tone) => el('div', `fig ${tone}`, el('small', '', label), el('span', '', value));
  const figs = el('div', 'figs', fig('Income / day', `+${money(m.income)}`, 'cash'), fig('Expenses / day', `−${money(m.spent)}`, 'bad'), fig('Net / day', `${m.net < 0 ? '−' : '+'}${money(Math.abs(m.net))}`, 'you'));
  if (sim.crew().length) { const c = press(panel, 'fig you crewhere', () => { st.pane = st.pane === 'crew' ? 'station' : 'crew'; st.crew = -1; }, el('small', '', 'Crew here'), el('span', '', `👥 ${here}`)); c.setAttribute('aria-pressed', String(st.pane === 'crew')); figs.append(c); }
  if (b.status !== 'front') { const power = el('div', 'power'), fill = el('i'); fill.style.clipPath = `inset(0 ${cap ? Math.max(0, 100 - (used / cap) * 100) : 100}% 0 0)`; power.append(fill, el('b', '', `⚡ ${used} / ${cap} kW`)); figs.append(power); }
  return el('header', 'placehead', el('div', 'title', el('b', '', sim.lotName(lot)), el('small', '', `${addressOf(sim.city, lotOf(lot)).text} · ${b.status === 'front' ? 'Front' : rent ? `Rented · ${money(rent)}/d` : 'Yours'}`)), figs);
}
/** The badges of whoever is on a station. A click takes them off it. */
function worn(g: Game, panel: Panel, station: string, lot: number) {
  return el('span', 'badges', ...badges(g.sim, station, lot).map(p => { const b = press(panel, 'badge', () => lift(g.sim, p, station), `👤 ${initials(p)}`); b.title = `${g.sim.name(p)}. Click to take them off.`; draggable(b, p); return b; }));
}
function floor(g: Game, panel: Panel, st: HubState, lot: number, list: Station[], guarded: string, bad: boolean) {
  const { sim } = g, hands = sim.crew().length > 0;
  const put = (node: HTMLElement, station: string) => { if (takes(station)) target(g, panel, node, p => drop(sim, p, station, lot)); return node; };
  const grid = el('div', `floor c${list.length <= 2 ? 1 : list.length <= 6 ? 2 : list.length <= 12 ? 3 : 4}`, ...list.map(s => {
    const b = press(panel, `station ${s.tone}`, () => { st.station = s.id; st.pane = 'station'; }, el('span', 'what', el('i', '', s.emoji), el('b', '', s.name)), el('small', '', s.status));
    b.setAttribute('aria-pressed', String(st.pane === 'station' && s.id === st.station));
    return put(el('div', 'slotbox', b, worn(g, panel, s.id, lot)), s.id);
  }));
  const auto = hands && sim.state.furn.some(f => f.lot === lot && FURN[f.kind].recipe);
  const room = el('div', `room${bad ? ' bad' : ''}`, el('span', 'wall', hands ? 'INTERIOR FLOOR · DRAG CREW ONTO STATIONS' : 'INTERIOR FLOOR'));
  if (auto) room.append(put(el('div', 'autotend', el('b', '', `⚙ Auto-tend (any ${HANDFUL})`), worn(g, panel, 'auto', lot), el('small', '', 'Drop operator here')), 'auto'));
  room.append(list.length ? grid : el('p', 'calm', 'An empty room. Order something from the Order page.'), put(el('div', `door${guarded.startsWith('NO') ? ' bad' : ''}`, el('b', '', `🛡 DOOR · ${guarded}`), worn(g, panel, 'door', lot), ...(hands ? [el('small', '', 'Drop guard')] : [])), 'door'));
  return room;
}
function inspector(panel: Panel, s: Station | undefined) {
  if (!s) return el('div', 'inspect');
  return el('div', `inspect ${s.tone}`, el('header', '', el('i', '', s.emoji), el('b', '', s.name), el('em', '', s.status)),
    el('div', 'facts', ...s.facts.map(f => el('div', `fact ${f.tone}`, el('small', '', f.label), f.of === undefined ? el('b', '', f.value) : meterBar(f.n ?? 0, f.of, f.value, f.tone)))),
    el('div', 'inacts', ...s.acts.map(a => actButton(panel, a))));
}
/** The crew at one place, or one of their cards, in place of the station. */
function crewPane(g: Game, panel: Panel, st: HubState, lot: number, hooks: HubHooks) {
  const { sim } = g, list = sim.crew().filter(p => p.post === lot), who = list.find(p => p.id === st.crew);
  if (who) return el('div', 'inspect you crewpane', el('header', '', press(panel, 'pill', () => { st.crew = -1; }, '← Crew list'), el('b', '', sim.name(who))), crewCard(g, panel, who, { full: () => panel.open(() => hooks.crewCard(who)) }));
  return el('div', 'inspect you crewpane', el('header', '', el('b', '', `👥 Crew at ${sim.lotName(lot)}`), el('em', '', String(list.length)), press(panel, 'pill cash', () => autoAssign(sim, lot), '⚡ Auto-assign')),
    el('div', 'crewlist', ...(list.length ? crewRows(g, panel, list, st.crew, p => { st.crew = p.id; }) : [el('p', 'calm', 'Nobody is posted here. Drag somebody onto this place from All Crew.')])));
}
/** Everybody at once, in place of the old Crew page. */
function everyone(g: Game, panel: Panel, st: HubState, hooks: HubHooks) {
  const { sim } = g, crew = sim.crew(), hurt = crew.filter(q => troubleTone(sim, q).tone), shown = st.trouble && hurt.length ? hurt : crew;
  if (!shown.some(q => q.id === st.crew)) st.crew = [...shown].sort((a, b) => Number(!troubleTone(sim, a).tone) - Number(!troubleTone(sim, b).tone))[0].id;
  const who = crew.find(q => q.id === st.crew)!;
  const seg = el('div', 'hubseg', ...(hurt.length ? [['All', false, crew.length], ['Trouble', true, hurt.length]] as const : []).map(([n, v, c]) => { const b = press(panel, '', () => { st.trouble = v; }, `${n} (${c})`); b.setAttribute('aria-pressed', String(st.trouble === v)); return b; }));
  const posted = sim.owned().some(b => b.lot === who.post);
  return el('div', 'placepane', crewBar(g, panel), el('div', 'hsplit',
    el('div', 'inspect', seg, el('div', 'crewlist', ...crewRows(g, panel, shown, st.crew, p => { st.crew = p.id; }, true))),
    el('div', 'inspect you crewpane', el('header', '', el('b', '', sim.name(who)), el('em', mood(sim, who).level, mood(sim, who).word)), crewCard(g, panel, who, { full: () => panel.open(() => hooks.crewCard(who)), ...(posted ? { jump: () => { st.place = who.post; st.pane = 'crew'; } } : {}) }))));
}

// ---------- jobs ----------
interface Job { id: string; label: string; note: string; tone: Tone; facts: [string, string][]; at?: { x: number; z: number; label: string }; extra?: Action }
export function jobs(g: Game): Job[] {
  const { sim } = g, s = sim.state, out: Job[] = [], left = (due: number) => `${Math.max(0, Math.round(due - sim.now()))}h left`;
  const at = (lot: number) => ({ ...lotPoint(g.city.lots[lotOf(lot)], 0), label: sim.directions(lot) });
  for (const j of s.jobs) out.push({ id: `j${j.id}`, label: sim.jobText(j), note: `Errand · ${money(j.pay)} · ${left(j.due)}`, tone: j.due - sim.now() < 6 ? 'bank' : 'goal', facts: [['Pays', money(j.pay)], ['Time left', left(j.due)], ['Where', sim.directions(j.target)], ['From', sim.name(s.people[j.giver])]], at: at(j.target) });
  s.x.bust.jobs.forEach((j, i) => { const lot = j.done ? s.people[j.giver].lot : j.lot; out.push({ id: `b${i}`, label: bustText(sim, j), note: j.done ? `Get paid · ${money(j.pay)}` : `Bust up · ${money(j.pay)} · ${bustHours(sim, j)}h left`, tone: j.done ? 'cash' : 'bad', facts: [['Pays', money(j.pay)], ['Time left', j.done ? 'Done' : `${bustHours(sim, j)}h`], ['Where', sim.directions(lot)]], at: at(lot) }); });
  const x = exporterOf(sim);
  if (x.vouched) x.list.forEach((w, i) => { if (w.state !== 'open') return; const name = `${paintName(w.paint)} ${SPECS[w.kind as CarKind].name}`; out.push({ id: `x${i}`, label: `Ship a ${name}`, note: `Exporter · ${money(w.pay)} · ${left(w.due)}`, tone: 'goal', facts: [['Pays', money(w.pay)], ['Time left', left(w.due)], ['Condition', w.wear ? 'A few marks are fine' : 'Not a scratch']], at: { x: w.x, z: w.z, label: name } }); });
  const P = pestsOf(sim);
  for (const c of P.calls) out.push({ id: `p${c.place}`, label: `Pests at ${sim.lotName(c.place)}`, note: `${c.who} · ${money(c.pay)} · ${c.taken ? 'you said yes' : 'not taken'}`, tone: 'goal', facts: [['Pays', money(c.pay)], ['Days left', String(Math.max(1, c.due - s.day + 1))], ['Where', sim.directions(c.place)], ['Work', `Spray the place, ${PESTS.hours}h for crew`]], at: at(c.place), ...(c.taken ? {} : { extra: { label: 'Take the job', run: () => takeCall(sim, c.place) } }) });
  for (const q of s.online.gigs.filter(q => q.taken)) out.push({ id: `g${q.id}`, label: `Render ${q.frames} frames`, note: `${q.client} · ${money(q.pay)} to bank · ${left(q.due)}`, tone: 'net', facts: [['Pays', `${money(q.pay)} to the bank`], ['Done', `${Math.floor(q.frames - q.left)} of ${q.frames} frames`], ['Time left', left(q.due)]] });
  return out;
}

// ---------- the whole phone ----------
export function hubView(g: Game, panel: Panel, st: HubState, hooks: HubHooks): View {
  const { sim } = g, s = sim.state, p = hooks.pages(), places = sim.owned().map(b => b.lot), crew = sim.crew(), warn = alerts(g, panel, st);
  const building = landOf(sim).building, home = places.length === 1 && building < 0 && !crew.length ? 'Home' : 'Empire';
  const world = p.names.filter(n => !HANDLED.includes(n)), mine = p.names.filter(n => ME.includes(n));
  const sections = [...(warn.length ? ['Alerts'] : []), 'Map', 'Empire', 'Jobs', 'Order', ...(world.length ? ['World'] : []), 'Me'];
  if (!sections.includes(st.section)) st.section = 'Empire';
  const sec = st.section;
  const rail: RailItem[] = sections.map(n => ({
    name: n === 'Empire' ? home : n, tone: TONE[n], on: n === sec, go: () => { st.section = n; },
    // The places that want something, and the crew who do.
    badge: n === 'Alerts' ? warn.length : n === 'Empire' ? new Set(warn.flatMap(a => (a.place === undefined ? [] : [a.place]))).size + crew.filter(q => troubleTone(sim, q).tone).length : 0,
  }));
  const stats = [{ label: `Day ${s.day}`, value: clock(s.hour), tone: 'plain' as Tone }, { label: 'Cash', value: money(s.dirty), tone: 'cash' as Tone }, { label: 'Bank', value: money(s.bank), tone: 'bank' as Tone }];
  const view = (extra: { rows?: Row[]; list?: HTMLElement; body?: HTMLElement; single?: boolean; title?: string }): View => ({ title: `Phone · ${extra.title ?? (sec === 'Empire' ? home : sec)}`, tone: TONE[sec], rows: extra.rows ?? [], single: extra.single, leave: hooks.leave, hub: { rail, stats, list: extra.list, body: extra.body, swap: hooks.swap } });
  const listed = (...kids: (Node | string)[]) => el('aside', 'hublist', ...kids);

  if (sec === 'Alerts') return view({ body: alertList(panel, warn) });
  if (sec === 'Map') return view({ body: hooks.mapEl() });
  if (sec === 'Order') return view({ rows: p.rows('Order'), single: true });

  if (sec === 'Empire') {
    if (st.place !== OVERVIEW && !(st.place === BUILDING && building >= 0) && !(st.place === EVERYONE && crew.length) && !places.includes(st.place)) st.place = places.find(l => isHere(g, l)) ?? places[0] ?? OVERVIEW;
    // With one place and nobody working for you there is nothing to pick between, so the floor has the room.
    const solo = places.length === 1 && building < 0 && !crew.length, list = solo ? undefined : placeList(g, panel, st, places, building);
    if (st.place === OVERVIEW) return view({ list: list ?? listed(pickRow(panel, false, undefined, sim.lotName(places[0]), 'The floor', () => { st.place = places[0]; })), rows: p.rows('Empire') });
    if (st.place === EVERYONE) return view({ list, body: everyone(g, panel, st, hooks) });
    if (st.place === BUILDING) {
      const todo = queue(sim).length;
      return view({ list, rows: [{ h: 'Your building', tone: 'bank', n: `${flats(sim).length} flats` }, { chips: [{ text: todo ? `${todo} things to fix` : 'Nothing to fix', tone: todo ? 'bad' : 'cash' }] }, { label: 'Building page', main: true, run: () => openBuilding(g, panel) }] });
    }
    // The crew are on the floor and in their own pane, so they are not a station as well.
    const b = sim.bizAt(st.place)!, parts = stations(g, panel, b, { crewCard: q => panel.open(() => hooks.crewCard(q)), computer: f => hooks.computer(f) }).filter(x => x.id !== 'crew');
    if (!parts.some(x => x.id === st.station)) st.station = parts[0]?.id ?? '';
    if (!crew.length) st.pane = 'station';
    const cams = s.furn.some(f => f.lot === b.lot && f.kind === 'camera'), guards = sim.guards(b).length > 0;
    const top = placeHead(g, panel, st, b.lot, crew.filter(q => q.post === b.lot).length); if (solo) top.querySelector('.title')!.append(press(panel, 'mark', () => { st.place = OVERVIEW; }, 'Overview →'));
    return view({ list, body: el('div', 'placepane', top, el('div', 'hsplit', floor(g, panel, st, b.lot, parts, guards ? 'GUARDED' : cams ? 'CAMERA' : 'NO CAMERA', parts.some(x => x.id === 'dirt' && x.tone === 'bad')), st.pane === 'crew' ? crewPane(g, panel, st, b.lot, hooks) : inspector(panel, parts.find(x => x.id === st.station)))) });
  }

  if (sec === 'Jobs') {
    const open = jobs(g), heist = p.names.includes('Heist');
    if (st.job !== 'more' && !(st.job === 'heist' && heist) && !open.some(j => j.id === st.job)) st.job = open[0]?.id ?? 'more';
    const list = listed(...open.map(j => pickRow(panel, j.id === st.job, j.tone, j.label, j.note, () => { st.job = j.id; })), pickRow(panel, st.job === 'more', undefined, 'More work', 'Contracts and lists', () => { st.job = 'more'; }), ...(heist ? [pickRow(panel, st.job === 'heist', 'bad', 'Heist', 'The banks', () => { st.job = 'heist'; })] : []));
    if (st.job === 'heist') return view({ list, rows: p.rows('Heist') });
    if (st.job === 'more') {
      const more: Row[] = [...listRows(g), ...(s.online.gigs.some(q => !q.taken) && s.furn.some(f => f.kind === 'node') ? gigRows(sim, true) : [])];
      return view({ list, rows: more.length ? more : [{ h: 'Work' }, { p: 'Shopkeepers hand out errands when you catch up with them.' }] });
    }
    const j = open.find(q => q.id === st.job)!, rows: Row[] = [{ h: j.label, tone: j.tone }, { pairs: j.facts }];
    if (j.extra) rows.push(j.extra);
    if (j.at) { const to = j.at; rows.push({ row: [{ label: 'Set marker', main: true, run: () => { g.waypoint = { ...to }; return 'Marked on your map.'; } }, { label: 'Set & open map', run: () => { g.waypoint = { ...to }; st.section = 'Map'; } }] }); }
    return view({ list, rows });
  }

  const pages = sec === 'Me' ? mine : world, pickName = pages.includes(st.sub[sec]) ? st.sub[sec] : pages[0];
  st.sub[sec] = pickName;
  const list = listed(...pages.map(n => pickRow(panel, n === pickName, p.tones[n], n, '', () => { st.sub[sec] = n; })),
    ...(sec === 'Me' && p.closed.length ? [pickRow(panel, false, undefined, `+${p.closed.length} locked`, 'How to open them', () => { st.sub.Me = 'Help'; hooks.help('Unlocks'); })] : []));
  return view({ list, rows: p.rows(pickName), single: pickName === 'Help', title: pickName });
}
const clock = (hour: number) => { const h = Math.floor(hour); return `${h % 12 || 12}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
