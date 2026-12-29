/**
 * The World section of the new phone: folders down the left, and what is known in each as cards with short facts and
 * eight-tick clocks. A card picked puts what can be done about it in a bar along the bottom. Everything else on the
 * classic page is one button further, on the full page.
 */
import type { Game } from '../game/game';
import { money, type Person } from '../sim/sim';
import { NOTICES, markRead, toneOf, unread, when } from '../sim/notices';
import { DEPOSIT_CAP, FEDS, GANGS, SMUGGLING, type Gang } from '../sim/data';
import { PRINCIPLES, RACKETS, onBoard } from '../sim/nemesis';
import { activePrinciple, frictionLabel, gangFriction, gangOpsOf, heistLabel, knowsGangOps, opsStatusText } from '../sim/gangops';
import { openBoard } from './board';
import { knownCop, knownGang, knowsHeat } from '../sim/unlocks';
import { gangPaidPrecinct, officers, paidOff, rankName } from '../sim/precinct';
import { calling } from '../sim/chain';
import { owedTo } from '../sim/barter';
import { TEMPERS as GANG_TEMPERS, bossOf, outfitOf, person, shopsOf } from '../sim/rivals';
import { STAGES, gangFedFile, payLawyer, stageOf } from '../sim/feds';
import { knowsFeds } from '../sim/brokers';
import { cityHall, lawList, nameOf, running, wards } from '../sim/politics';
import { LAWS, changed, lawOf } from '../sim/laws';
import { SEASON_NAMES, VIA, coming, contact, holder, risk, seasonOf, steps, doorstep, workplace } from '../sim/smuggling';
import { aboutText } from '../sim/schedule';
import { denLots } from '../sim/gambling';
import { computers, hackRisk, installed } from '../sim/hacking';
import { VIAS } from '../world/landings';
import { lotOf, lotPoint } from '../world/city';
import { endingsOpen } from '../sim/endings';
import { WAYS_OUT, daysLeft, standing, warNow, warrantComing, windowOpen } from '../sim/war';
import { bossRows, warRows } from './war';
import { wayRows, wayShut } from './endings';
import { stance } from './rivals';
import { find } from './smuggling';
import { troubleTone } from './crew';
import { el, press } from './hubdom';
import { sideTone, type Tone } from './tone';
import type { Action, Panel, Row, View } from './panel';

export interface WorldPick { pick: string; filter: string; /** The older notifications have been asked for. */ older?: boolean }
export const freshWorld = (): WorldPick => ({ pick: '', filter: 'all' });
export interface WorldHooks { rows(n: string): Row[]; crewCard(p: Person): View; goPlace(lot: number): void }

/** The four colours a status is told in: bad, concerning, normal and good. */
export type Level = 'bad' | 'bank' | 'you' | 'cash';
export interface Fact { k: string; v: string; level?: Level }
const ORDER = ['People', 'Rivals', 'Feds', 'City', 'Smuggling', 'Online', 'Tables', 'News'];
const ICONS: Record<string, string> = { People: '👥', Rivals: '🔥', Feds: '🚨', City: '⚖️', Smuggling: '🚢', Online: '💻', Tables: '🃏', News: '📺' };
export const folderName = (n: string) => (n === 'City' ? 'City & Laws' : n);
/** Pages that keep their classic rows: the handoff draws no cards for them. */
const PLAIN = ['Online', 'Tables'];

/** How many of eight ticks are lit. */
export const ticks = (n: number, of: number) => Math.max(0, Math.min(8, Math.ceil((n / of) * 8 - 0.001)));

/** What a headline is about, and what it changed, where the story itself says so. */
export function storyOf(text: string): { cat: 'raid' | 'gang' | 'market' | 'city' | 'town'; fact: Fact } {
  const t = text.replace(/^Day \d+: /, ''), is = (r: RegExp) => r.test(t);
  if (is(/^the .+ (moved in on|ran .+ off their corner)|^the .+ took .+ from the /i)) return { cat: 'gang', fact: { k: 'Turf', v: 'Changed hands', level: 'bad' } };
  if (is(/police|federal|agents|warrant|raid/i)) return { cat: 'raid', fact: { k: 'Raids', v: is(/nothing/i) ? 'Found nothing' : 'Police moved', level: is(/nothing/i) ? 'cash' : 'bad' } };
  if (is(/council|votes|candidates|councillor|polls|ward/i)) return { cat: 'city', fact: { k: 'City', v: is(/passes|repealed/i) ? 'Law changed' : 'City Hall', level: 'you' } };
  if (is(/went out of business|closed for good/i)) return { cat: 'market', fact: { k: 'Market', v: 'One shop fewer', level: 'bank' } };
  if (is(/reopened|replaced/i)) return { cat: 'market', fact: { k: 'Market', v: 'Trading again', level: 'cash' } };
  if (is(/was killed|have nobody left|boxing gym|fell out/i)) return { cat: 'gang', fact: { k: 'Streets', v: 'Somebody gone', level: 'you' } };
  return { cat: 'town', fact: { k: 'Town', v: 'Word going round', level: 'you' } };
}

const met = (g: Game) => g.sim.state.people.filter(p => p.met && !p.crew && p.job !== 'gang').sort((a, b) => b.rel - a.rel).slice(0, 40);
const knownGangs = (g: Game) => GANGS.filter(f => knownGang(g.sim, f));

/** The word under a folder's name, and its colour. */
export function folderSub(g: Game, page: string): { text: string; level: Level } {
  const { sim } = g, s = sim.state;
  if (page === 'People') { const p = met(g), owe = p.filter(q => q.favors > 0).length; return owe ? { text: `${owe} owe you`, level: 'cash' } : { text: `${p.length} known`, level: 'you' }; }
  if (page === 'Rivals') {
    if (endingsOpen(sim)) return { text: 'Ways out open', level: 'cash' };
    const known = knownGangs(g).filter(f => !outfitOf(sim, f).gone);
    if (known.some(f => outfitOf(sim, f).war)) return { text: 'At war', level: 'bad' };
    if (known.some(f => s.hostility[f] > 60)) return { text: 'Out for you', level: 'bad' };
    if (known.some(f => s.hostility[f] > 35)) return { text: 'On edge', level: 'bank' };
    return known.length ? { text: 'Quiet', level: 'cash' } : { text: 'No gangs met', level: 'you' };
  }
  if (page === 'Feds') { const n = stageOf(sim); return { text: STAGES[n], level: n >= 3 || s.x.feds.search ? 'bad' : n ? 'bank' : 'you' }; }
  if (page === 'City') { if (running(sim)) return { text: 'Election on', level: 'bank' }; const n = lawList(sim).filter(id => changed(sim, id)).length; return n ? { text: `${n} ${n === 1 ? 'law' : 'laws'} changed`, level: 'cash' } : { text: `${s.x.politics.influence} influence`, level: 'you' }; }
  if (page === 'Smuggling') {
    const ships = s.x.smuggling.ships; if (ships.some(h => h.until)) return { text: 'Goods waiting', level: 'cash' };
    if (ships.length) return { text: `In ${Math.max(1, Math.ceil(Math.min(...ships.map(h => h.due)) - sim.now()))}h`, level: 'you' };
    return VIAS.some(v => s.x.smuggling.open[v]) ? { text: 'Nothing coming', level: 'you' } : { text: 'Not open yet', level: 'you' };
  }
  if (page === 'Online') { const risky = installed(sim, 'virus') && computers(sim).some(c => hackRisk(sim, c) >= 0.08); return risky ? { text: 'Hack risk high', level: 'bank' } : { text: `${s.online.coins > 0 || s.online.clicks > 0 ? 'Earning' : 'Steady'}`, level: 'you' }; }
  if (page === 'Tables') { const n = denLots(sim).length; return { text: `${n} ${n === 1 ? 'house' : 'houses'}`, level: 'you' }; }
  const fresh = unread(s); if (fresh) return { text: `${fresh} new`, level: 'bank' };
  const n = s.news.length; return { text: `${n} ${n === 1 ? 'headline' : 'headlines'}`, level: 'you' };
}

interface Card { id: string; name: string; side?: string; tone: Tone; facts: Fact[]; note?: string; clock?: { n: number; level: Level; label: string }; /** What the bar along the bottom says and does when this card is picked. */ bar?: { sub: string; acts: Action[] }; /** A line of text across the page, not a card with a name. */ line?: boolean }
interface Folder { cards: Card[]; /** Filter buttons, when there is something to sort through. */ filters?: { id: string; label: string; level?: Level }[]; /** The bar for a folder with nothing to pick. */ bar?: { name: string; sub: string; acts: Action[] }; empty?: string; /** What the button to the classic page says. */ more?: string }

const marked = (g: Game, x: number, z: number, label: string) => { g.waypoint = { x, z, label }; return 'Marked on your map.'; };
const markLot = (g: Game, lot: number, label: string) => { const q = lotPoint(g.city.lots[lotOf(lot)], 0); return marked(g, q.x, q.z, label); };

function people(g: Game, panel: Panel, filter: string, hooks: WorldHooks): Folder {
  const { sim } = g, list = met(g), trusted = (p: Person) => p.rel >= sim.trustFor('deal', p), bad = (p: Person) => p.rel <= -8;
  const has: Record<string, (p: Person) => boolean> = { favor: p => p.favors > 0, trust: trusted, blood: bad };
  const card = (p: Person): Card => {
    const owner = p.job === 'owner', at = owner ? workplace(sim, p) : 'Street';
    return { id: `p${p.id}`, name: sim.name(p), side: at, tone: bad(p) ? 'bad' : p.favors > 0 ? 'cash' : 'you',
      facts: [{ k: 'Trust', v: sim.trustWord(p.rel), level: bad(p) ? 'bad' : trusted(p) ? 'cash' : 'you' }, ...(p.favors ? [{ k: 'Favors', v: `Owes ${p.favors}`, level: 'cash' as const }] : []), ...(owner ? [] : [{ k: 'About', v: aboutText(p) }])],
      bar: { sub: at, acts: owner ? [{ label: `📍 Mark ${at}`, main: true, run: () => { const q = doorstep(sim, p); return marked(g, q.x, q.z, workplace(sim, p)); } }] : [] } };
  };
  // Your own people in trouble come first.
  const down: Card[] = filter !== 'all' ? [] : sim.crew().filter(p => troubleTone(sim, p).tone).map(p => ({ id: `c${p.id}`, name: sim.name(p), side: 'Your crew', tone: 'bad', facts: [{ k: 'Crew', v: 'Needs you', level: 'bad' }], bar: { sub: 'Your crew', acts: [{ label: 'Open their card →', main: true, run: () => { panel.open(() => hooks.crewCard(p)); } }] } }));
  const count = (k: string) => list.filter(has[k]).length;
  const filters = [{ id: 'all', label: `All (${list.length})` }, ...([['favor', '⭐ Owes Favor', 'cash'], ['trust', '🤝 Trusted', 'you'], ['blood', '💢 Bad Blood', 'bad']] as const).filter(([k]) => count(k)).map(([id, label, level]) => ({ id, label: `${label} (${count(id)})`, level }))];
  return { cards: [...down, ...list.filter(p => !has[filter] || has[filter](p)).map(card)], filters: list.length > 2 ? filters : undefined, empty: 'Nobody yet', more: 'Full list' };
}

/** Each way out as a card of its own, ahead of the gangs, once something has opened them. */
function waysOut(g: Game, panel: Panel): Card[] {
  const { sim } = g; if (!endingsOpen(sim)) return [];
  const clock: Fact[] = !windowOpen(sim) || sim.state.x.feds.indicted ? [] : warrantComing(sim) ? [{ k: 'Warrant', v: `in ${daysLeft(sim)}d`, level: 'bad' }] : [{ k: 'Time', v: `${daysLeft(sim)}d left`, level: 'bank' }];
  return WAYS_OUT.map((way): Card => {
    const shut = wayShut(g, way);
    return { id: `w${way.label}`, name: way.label, side: 'Way out', tone: 'goal', note: way.note, facts: [...(shut ? [{ k: 'Not yet', v: shut, level: 'bank' as const }] : [{ k: 'Status', v: 'Open', level: 'cash' as const }]), ...clock],
      bar: { sub: shut ?? 'Nothing happens until you say so', acts: [{ label: `${way.label} →`, main: true, off: !!shut, run: () => { panel.open(() => ({ title: way.label, tone: 'goal', rows: wayRows(g, way.label) })); } }] } };
  });
}

function rivals(g: Game, panel: Panel): Folder {
  const { sim } = g, r = sim.state.x.rivals;
  const cards = knownGangs(g).map((f: Gang): Card => {
    const o = outfitOf(sim, f), boss = bossOf(o), p = boss ? person(sim, boss) : null, anger = Math.round(sim.state.hostility[f]), shops = shopsOf(sim, f), level: Level = o.war || anger > 60 ? 'bad' : anger > 35 ? 'bank' : 'cash';
    if (o.gone) return { id: `g${f}`, name: sim.factionName(f), side: stance(sim, o), tone: 'plain', facts: [{ k: 'Shops', v: `${shops.length} left` }], bar: { sub: 'Nobody left', acts: o.found && !o.looted ? [{ label: '📍 Mark safehouse', main: true, run: () => markLot(g, o.lair, sim.directions(o.lair)) }] : [] } };
    const temper = p?.met || o.war || o.treaties.length ? GANG_TEMPERS[o.temper].label : null, known = sim.state.x.nemesis.files.filter(q => q.gang === f && !q.dead && onBoard(sim, q)).length;
    const opsKnown = knowsGangOps(sim, f), ops = gangOpsOf(sim, f), fric = gangFriction(sim, f), bp = PRINCIPLES[activePrinciple(sim, f)];
    const acting = ops.actingBoss != null ? sim.state.people[ops.actingBoss] : null;
    const ex = ops.exiled, exPerson = ex ? sim.state.people[ex.who] : null;
    const facts: Fact[] = [
      ...(acting ? [{ k: 'Acting boss', v: sim.name(acting), level: 'bank' as const }] : p ? [{ k: 'Boss', v: sim.name(p) }] : []),
      ...(temper ? [{ k: 'Temper', v: temper }] : []),
      ...(opsKnown ? [
        { k: 'Code', v: `${bp.label} ("${bp.motto}")` },
        { k: 'Rackets', v: ops.rackets.map(q => RACKETS[q].label).join(', ') },
        ...(ops.status !== 'running' ? [{ k: 'Ops', v: opsStatusText(ops), level: 'cash' as const }] : []),
        ...(ops.posture === 'low' ? [{ k: 'Posture', v: 'Laying low (cooling Feds)', level: 'cash' as const }] : ops.posture === 'rebuild' ? [{ k: 'Posture', v: 'Rebuilding & rearming', level: 'bank' as const }] : []),
        ...(ops.heist?.known ? [{ k: 'Heist', v: heistLabel(sim, ops.heist), level: 'bad' as const }] : []),
        ...(fric >= 40 ? [{ k: 'Friction', v: frictionLabel(fric), level: (fric >= 70 ? 'bad' : 'bank') as Level }] : []),
      ] : []),
      ...(ex && exPerson ? [{ k: `Exiled ${ex.role}`, v: `${sim.name(exPerson)} wants chair back`, level: 'bank' as const }] : []),
      { k: 'Shops', v: `${shops.length}` }, { k: 'Corners', v: `${sim.corners(f)}` }, { k: 'Known', v: `${known}` },
      ...(o.war ? [{ k: 'War', v: o.score >= 45 ? 'They want out' : o.score > 10 ? 'Going your way' : 'Going nowhere', level: (o.score > 10 ? 'cash' : 'bad') as Level }] : []),
      ...(calling(sim, f) ? [{ k: 'Boss', v: 'Waiting on you', level: 'bank' as const }] : []), ...(r.talk?.gang === f ? [{ k: 'Sit-down', v: 'Arranged', level: 'you' as const }] : []), ...(owedTo(sim, f) ? [{ k: 'Goods', v: 'You owe them', level: 'bad' as const }] : []), ...(r.drops.some(q => q.gang === f) ? [{ k: 'Goods', v: 'Ready to collect', level: 'cash' as const }] : []),
      { k: 'Safehouse', v: o.found ? 'Known' : 'Unknown', level: o.found ? 'cash' : undefined }];
    return { id: `g${f}`, name: sim.factionName(f), side: stance(sim, o), tone: sideTone(f), facts, clock: { n: ticks(anger, 100), level, label: `Anger ${anger}` },
      bar: { sub: acting ? `Acting boss: ${sim.name(acting)}` : p ? `Boss: ${sim.name(p)}` : stance(sim, o), acts: [{ label: 'Murder board →', run: () => { openBoard(g, panel); } }, { label: 'What they think →', run: () => { panel.open(() => ({ title: sim.factionName(f), tone: sideTone(f), rows: bossRows(g, f) })); } }, ...(shops[0] ? [{ label: '📍 Mark turf', main: true, run: () => markLot(g, shops[0].lot, `${sim.factionName(f)} turf`) }] : []), ...(o.found ? [{ label: '📍 Mark safehouse', run: () => markLot(g, o.lair, sim.directions(o.lair)) }] : [])] } };
  });
  // The war, once it is on or over, ahead of the gangs.
  const city: Card[] = warNow(sim) ? [{ id: 'city', name: 'The city', side: `${GANGS.length - standing(sim).length} of ${GANGS.length} bosses dealt with`, tone: 'bad', facts: [{ k: 'Day', v: `${sim.state.day - warNow(sim)!.since + 1}` }],
    bar: { sub: 'No boss left against you wins it', acts: [{ label: 'Open →', main: true, run: () => { panel.open(() => ({ title: 'The city', tone: 'bad', rows: warRows(g) })); } }] } }] : [];
  return { cards: [...waysOut(g, panel), ...city, ...cards], empty: 'No gangs run into yet', more: 'Deals, rankings & crews' };
}

function feds(g: Game, hooks: WorldHooks): Folder {
  const { sim } = g, s = sim.state, f = s.x.feds, stage = stageOf(sim), L = FEDS.lawyer, clear = knowsFeds(sim), at = clear && f.watch >= 0 && sim.bizAt(f.watch) ? f.watch : -1;
  const hotGangs = clear ? standing(sim).filter(q => gangFedFile(sim, q) >= 35).sort((a, b) => gangFedFile(sim, b) - gangFedFile(sim, a)) : [];
  const facts: Fact[] = [
    ...(f.search ? [{ k: 'Search', v: `${sim.lotName(f.search.lot)} in ${Math.max(1, Math.ceil(f.search.eta))}h`, level: 'bad' as const }] : at >= 0 ? [{ k: 'Watching', v: sim.lotName(at), level: 'bad' as const }] : []),
    ...(clear && f.rat >= 0 && f.hint ? [{ k: 'Informant', v: 'Somebody is talking', level: 'bank' as const }] : []),
    ...(stage >= 2 ? [{ k: 'Bank', v: `Takes ${money(sim.depositCap())} of ${money(DEPOSIT_CAP)} a day`, level: 'bank' as const }] : []),
    ...(s.day < f.lawyer ? [{ k: 'Lawyer', v: `Until day ${f.lawyer}`, level: 'cash' as const }] : []),
    ...(!clear ? [{ k: 'File details', v: 'Unknown — need a federal leak or the file room' }] : f.proof.map(v => ({ k: 'They have', v }))),
    ...hotGangs.map(q => ({ k: 'Targeting gang', v: `${sim.factionName(q)} (${gangFedFile(sim, q)} / 100)`, level: (gangFedFile(sim, q) >= 65 ? 'bad' : 'bank') as Level })),
  ];
  return { cards: [{ id: 'feds', name: 'Federal case file', side: STAGES[stage], tone: stage ? 'bad' : 'you', facts, clock: clear ? { n: ticks(f.file, 100), level: stage >= 3 ? 'bad' : stage ? 'bank' : 'you', label: `File ${Math.round(f.file)} / 100` } : undefined }],
    bar: { name: STAGES[stage], sub: `${money(f.indicted ? L.trialCost : L.cost)} from the bank for a lawyer`, acts: [
      ...(at >= 0 ? [{ label: 'Open the place →', main: true, run: () => { hooks.goPlace(at); } }, { label: '📍 Mark it', run: () => markLot(g, at, sim.lotName(at)) }] : []),
      { label: f.indicted ? 'Get the warrant thrown out' : 'Pay a lawyer', note: `Takes ${f.indicted ? L.trialOff : L.off} off the file`, off: s.day < f.lawyer || !stage, run: () => payLawyer(sim) }] },
    more: 'Informant, field office & how it works' };
}

function city(g: Game): Folder {
  const { sim } = g, p = sim.state.x.politics, hall = cityHall(sim), force = lawList(sim).filter(id => changed(sim, id));
  const laws: Card = { id: 'laws', name: 'City laws', side: `${p.influence} influence`, tone: force.length ? 'cash' : 'you',
    facts: force.length ? force.map(id => ({ k: `${LAWS[id].name}${lawOf(id).standing ? ' repealed' : ''}`, v: lawOf(id).note, level: 'cash' as const })) : [{ k: 'Changed for you', v: 'Nothing yet' }] };
  const wardCards = g.city.districts.map((d): Card => {
    const w = wards(sim)[d.id], cop = knownCop(sim, d.id), heat = sim.state.heat[d.id], show = knowsHeat(sim, d.id, g.corner().district), gPaid = gangPaidPrecinct(sim, d.id);
    const level: Level = heat >= 60 ? 'bad' : heat >= 30 ? 'bank' : 'cash';
    return { id: `d${d.id}`, name: d.name, side: cop ? rankName(officers(sim)[d.id]) : undefined, tone: show ? level : 'you',
      clock: show ? { n: ticks(heat, 100), level, label: `Heat ${Math.round(heat)}` } : undefined,
      facts: [{ k: 'Seat', v: running(sim) ? (w.back >= 0 ? `You back ${nameOf(w.field[w.back])}` : 'Up for grabs') : nameOf(w.seat), level: running(sim) && w.back < 0 ? 'bank' : undefined }, ...(!running(sim) && w.loyal ? [{ k: 'Favor', v: 'Owes you', level: 'cash' as const }] : []), ...(!running(sim) && w.gangSeat && knownGang(sim, w.gangSeat) ? [{ k: 'Gang seat', v: sim.factionName(w.gangSeat), level: 'bad' as const }] : []), ...(cop && paidOff(sim, d.id) ? [{ k: 'Officer', v: 'Paid off', level: 'cash' as const }] : cop && gPaid && knownGang(sim, gPaid) ? [{ k: 'Officer', v: `Paid by ${sim.factionName(gPaid)}`, level: 'bad' as const }] : [])] };
  });
  return { cards: [laws, ...wardCards], bar: { name: 'City Hall', sub: running(sim) ? 'Election on' : 'Council sitting', acts: hall ? [{ label: '📍 Mark City Hall', main: true, run: () => markLot(g, hall.id, 'City Hall') }] : [] }, more: 'Wards, precincts & laws' };
}

function smuggling(g: Game): Folder {
  const { sim } = g, x = sim.state.x.smuggling, now = seasonOf(sim.state.day);
  const cards = VIAS.map((via): Card => {
    const open = x.open[via], h = coming(sim, via), who = holder(sim, via), chance = open ? Math.round(risk(sim, via) * 100) : 0, done = steps(sim, via), left = h ? h.due - sim.now() : 0;
    const facts: Fact[] = [{ k: VIA[via].title, v: sim.name(contact(sim, via)) },
      who === 0 ? { k: 'Corner', v: 'Your turf', level: 'cash' } : who > 0 ? { k: 'Corner', v: sim.factionName(who as Gang), level: 'bad' } : { k: 'Corner', v: "Nobody's turf" },
      ...(open ? [{ k: 'Police risk', v: `${chance}%`, level: (chance >= 30 ? 'bank' : 'cash') as Level }] : [{ k: 'Way in', v: `${done.filter(q => q.done).length} of ${done.length} steps` }]),
      ...(h ? [{ k: 'Load', v: h.until ? `${h.n} waiting` : `${h.n} on the way`, level: (h.until ? 'cash' : 'you') as Level }] : [])];
    return { id: via, name: via === 'rail' ? 'The station' : 'The docks', side: open ? 'Open' : 'Closed', tone: h?.until ? 'cash' : open ? 'you' : 'plain', facts,
      clock: h ? (h.until ? { n: 8, level: 'cash', label: `Cleared away in ${Math.max(1, Math.ceil(h.until - sim.now()))}h` } : { n: ticks(SMUGGLING.hours[via] - left, SMUGGLING.hours[via]), level: 'you', label: `Arrives in ${Math.max(1, Math.ceil(left))}h` }) : undefined,
      bar: { sub: open ? 'Open' : 'Closed', acts: [{ ...find(g, via), main: true }] } };
  });
  return { cards: [...cards, { id: 'season', name: SEASON_NAMES[now.season].name, side: 'On the rails', tone: 'you', facts: [{ k: 'Days left', v: `${now.left}` }, { k: 'Next', v: SEASON_NAMES[now.next].name }] }], more: 'Full page' };
}

const CATS = [['raid', '🚨 Raids'], ['gang', '🔥 Gangs'], ['market', '💰 Market'], ['city', '⚖️ City']] as const;
function news(g: Game, at: WorldPick): Folder {
  const s = g.sim.state, all = s.news.map((t, i) => ({ id: `n${i}`, day: /^Day (\d+)/.exec(t)?.[1], text: t.replace(/^Day \d+: /, ''), ...storyOf(t) }));
  const cats = CATS.filter(([id]) => all.some(n => n.cat === id)), notices = s.notices ?? [], fresh = unread(s);
  // The headlines and your own notifications each keep their own room. Notifications sit behind their filter.
  const filters = notices.length || (all.length > 1 && cats.length) ? [{ id: 'all', label: `Headlines (${all.length})` }, ...cats.map(([id, label]) => ({ id, label })), ...(notices.length ? [{ id: 'notices', label: `🔔 Notifications${fresh ? ` (${fresh} new)` : ''}` }] : [])] : undefined;
  if (at.filter === 'notices' && notices.length) {
    const shown = at.older ? notices : notices.slice(0, NOTICES.show);
    const cards = shown.map((q, i): Card => ({ id: `m${i}`, name: q.text, side: `${q.read ? '' : 'New · '}${when(q)}${q.n > 1 ? ` · ×${q.n}` : ''}`, tone: toneOf(q), facts: [], line: true }));
    markRead(s);
    return { cards, filters, bar: notices.length > NOTICES.show ? { name: 'Notifications', sub: `Showing ${shown.length} of ${notices.length}`, acts: [{ label: at.older ? 'Show recent only' : 'Show older', run: () => { at.older = !at.older; } }] } : undefined };
  }
  return { cards: all.filter(n => at.filter === 'all' || n.cat === at.filter).map(n => ({ id: n.id, name: n.text, side: n.day ? `Day ${n.day}` : undefined, tone: n.fact.level ?? 'you', facts: [n.fact] })), filters, empty: 'A quiet day' };
}

// ---------- drawing ----------
const clockEl = (c: NonNullable<Card['clock']>) => el('div', `segclock ${c.level}`, el('span', 'sticks', ...Array.from({ length: 8 }, (_, i) => el('i', i < c.n ? 'on' : ''))), el('small', '', c.label));
const factEl = (f: Fact) => el('span', `schip ${f.level ?? 'plain'}`, el('i', '', f.k), el('b', '', f.v));
function cardEl(panel: Panel, c: Card, picked: boolean, pick: () => void) {
  const head = el('span', 'dhead', el('b', '', c.name), ...(c.side ? [el('small', '', c.side)] : [])), kids = [head, ...(c.note ? [el('span', 'dnote', c.note)] : []), ...(c.clock ? [clockEl(c.clock)] : []), ...(c.facts.length ? [el('span', 'schips', ...c.facts.map(factEl))] : [])];
  if (!c.bar) return el('div', `dossier ${c.tone}${c.line ? ' line' : ''}`, ...kids);
  const b = press(panel, `dossier ${c.tone}`, pick, ...kids); b.setAttribute('aria-pressed', String(picked)); return b;
}
const act = (panel: Panel, a: Action) => { const b = press(panel, a.main && !a.off ? 'act main' : 'act', a.run, el('span', '', el('b', '', a.label), ...(a.note ? [el('small', '', a.note)] : []))); b.disabled = !!a.off; return b; };

/** The folders, and either the cards of the one picked or, for a page with none, its classic rows. */
export function worldView(g: Game, panel: Panel, pages: string[], page: string, at: WorldPick, open: (n: string) => void, hooks: WorldHooks): { list: HTMLElement; title: string; body?: HTMLElement; rows?: Row[] } {
  const order = [...ORDER.filter(n => pages.includes(n)), ...pages.filter(n => !ORDER.includes(n))];
  const listing = () => el('aside', 'hublist joblist worldlist', ...order.map(n => {
    const s = folderSub(g, n), b = press(panel, `jobrow ${s.level}`, () => { open(n); at.pick = ''; at.filter = 'all'; at.older = false; }, el('i', '', ICONS[n] ?? '📄'), el('span', '', el('b', '', folderName(n)), el('small', s.level, s.text)));
    b.setAttribute('aria-pressed', String(n === page)); return b;
  }));
  const title = folderName(page);
  if (PLAIN.includes(page)) return { list: listing(), title, rows: hooks.rows(page) };
  const f: Folder = page === 'People' ? people(g, panel, at.filter, hooks) : page === 'Rivals' ? rivals(g, panel) : page === 'Feds' ? feds(g, hooks) : page === 'City' ? city(g) : page === 'Smuggling' ? smuggling(g) : page === 'News' ? news(g, at) : { cards: [], more: 'Full page' };
  if (f.filters && !f.filters.some(q => q.id === at.filter)) at.filter = 'all';
  const list = listing();
  const can = f.cards.filter(c => c.bar), picked = can.find(c => c.id === at.pick) ?? can[0];
  const more = f.more ? [act(panel, { label: `${f.more} →`, run: () => { panel.open(() => ({ title, tone: 'you', rows: hooks.rows(page) })); } })] : [];
  const bar = picked?.bar ? { name: picked.name, ...picked.bar } : f.bar;
  return { list, title, body: el('div', 'placepane world',
    ...(f.filters ? [el('div', 'dfilters', ...f.filters.map(q => { const b = press(panel, q.level ?? '', () => { at.filter = q.id; at.pick = ''; }, q.label); b.setAttribute('aria-pressed', String(at.filter === q.id)); return b; }))] : []),
    el('div', 'dossiers', ...(f.cards.length ? f.cards.map(c => cardEl(panel, c, c.id === picked?.id, () => { at.pick = c.id; })) : [el('p', 'dempty', f.empty ?? 'Nothing yet')])),
    ...(bar || more.length ? [el('div', 'dbar', el('div', 'who', ...(bar ? [el('b', '', bar.name), el('small', '', bar.sub)] : [])), el('div', 'dacts', ...(bar?.acts ?? []).map(a => act(panel, a)), ...more))] : [])) };
}
