import type { Sim } from '../sim/sim';
import { detectiveRows } from './detective';
import { brokerRows } from './brokers';
import { knowsPolls } from '../sim/brokers';
import { regRows } from './registration';
import type { Actor } from '../game/actors';
import type { Game } from '../game/game';
import { postOf } from '../game/politics';
import { LAWS, changed, lawOf, type LawId } from '../sim/laws';
import { ACTS, ACT_KEYS, ELECTION, STYLES, askSeat, blocked, campaign, canAct, changeLaw, cityHall, claimVacant, dayOf, donate, frontsIn, hallName, homeOf, lawBlock, lawList, nameOf, phase, postersLeft, rallyAt, running, seats, speakUp, standOf, until, useFront, vacant, wards, worth, type ActKind, type Ward } from '../sim/politics';
import { bail, bailCost, heldIn, memberOf } from '../sim/crew';
import { PRECINCT, TEMPERS, callOff, captainsHeld, chatWith, dealCost, dealDays, gangPaidPrecinct, giftTo, introduceTo, loseCase, loseCost, officerOf, officers, paidOff, raidRival, rankName, refusal, spareWeapon, strikeDeal, sergeantPost, targetsIn, POSTED } from '../sim/precinct';
import { knownGang } from '../sim/unlocks';
import { money, type Person } from '../sim/sim';
import { officeOf } from '../sim/council';
import { lotOf, lotPoint } from '../world/city';
import { unitOf } from '../world/interior';
import { askHeat, askedHeatToday, askMarket, askedMarketToday, canAskHeat, canAskMarket, knownCop, seeCop } from '../sim/unlocks';
import type { Screen } from './features';
import type { Action, Row, View } from './panel';

const days = (n: number) => (n < 1 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
const signed = (n: number) => (n > 0 ? '+' : '') + Math.round(n);
const go = (g: Game, lot: number, label: string) => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], -1), label }; return `${label} is marked on your map.`; };
const poll = (w: Ward) => w.field.map((q, i) => ({ q, i, n: Math.round(w.polls[i]) })).sort((a, b) => b.n - a.n);
/** Marks the office of whoever holds a ward's seat, and says how to find it. */
function toOffice(g: Game, d: number) { const place = officeOf(g.sim, d), who = nameOf(wards(g.sim)[d].seat); go(g, place, `${who}'s office`); return `${who}'s office is ${g.sim.directions(place)}. Marked on your map.`; }
const officeRow = (g: Game, d: number): Row[] => (officeOf(g.sim, d) < 0 ? [] : [{ label: 'Mark their office', note: `${g.sim.directions(officeOf(g.sim, d))} · in from 9 AM to 9 PM`, run: () => toOffice(g, d) }]);
/** Which ward the phone shows, for each game. */
const shown = new WeakMap<Game, number>();

/** What is going on, in one line. */
function season(g: Game): string {
  const { sim } = g, E = ELECTION;
  switch (phase(sim)) {
    case 'council': return `The council sits until day ${sim.state.day + E.quiet - 1 - dayOf(sim.state.day)}. Laws can be changed at ${hallName(sim)}. Candidates are named ${days(until(sim, E.nominate))}.`;
    case 'quiet': return `Nothing to vote on. Candidates are named ${days(until(sim, E.nominate))}, and the council meets ${days(until(sim, 1))}.`;
    case 'nominate': return `Candidates are out. Donate to pick your side. Campaigning starts ${days(until(sim, E.campaign))}.`;
    case 'campaign': return `Hold one event a day in each ward you back. The city votes ${days(until(sim, E.vote))} at 8 PM.`;
    default: return sim.state.hour < E.count ? 'Election day. The votes are counted at 8 PM.' : 'The votes are being counted.';
  }
}
function donations(g: Game, d: number, i: number): Row {
  const { sim } = g, w = wards(sim)[d]; return { row: ELECTION.gifts.map((n): Action => ({ label: money(n), tone: n >= ELECTION.loud ? 'bad' : undefined, off: sim.state.dirty < n || (w.back >= 0 && w.back !== i), run: () => donate(sim, d, i, n) })) };
}
function events(g: Game, d: number): Row[] {
  const { sim } = g, w = wards(sim)[d], rows: Row[] = [], done = w.acted === sim.state.day, open = canAct(sim);
  const show = (k: ActKind) => { const why = blocked(sim, d, k); return !why || !['Not their style', 'Only whoever holds the seat', 'Only in the ward you live in'].includes(why); };
  rows.push({ h: 'Campaign', tone: 'goal', n: money(w.budget) }, { p: !open ? `Events start ${days(until(sim, ELECTION.campaign))}.` : w.rally >= sim.state.day ? `A rally ${w.rally === sim.state.day ? 'tonight' : 'tomorrow'} at 7 PM. ${w.hands} hands shaken.` : done ? 'Today\'s event is done.' : 'Pick today\'s event.' });
  for (const k of ACT_KEYS.filter(show)) { const a = ACTS[k], why = blocked(sim, d, k); rows.push({ label: a.label, note: why ?? `${a.cost ? `${money(a.cost)} · ` : ''}${a.foe ? `-${a.win[0]} to -${a.win[1]} for the strongest opponent` : `+${a.win[0]} to +${a.win[1]} points`}${a.note ? ` · ${a.note}` : ''}`, off: !open || done || !!why || w.rally >= sim.state.day, run: () => campaign(sim, d, k) }); }
  if (w.rally >= sim.state.day) rows.push({ label: 'Mark the rally', run: () => go(g, rallyAt(sim, d).id, 'The rally') });
  const fronts = frontsIn(sim, d).length; if (fronts) rows.push({ label: 'Put a sign in my window', note: `${fronts} of your places can still speak up`, off: !open || !w.acts, run: () => useFront(sim, d) });
  if (open) rows.push({ p: `${postersLeft(sim, d)} posters left to put up today, beside street doors in this ward. Shopkeepers who owe you a favor can speak up too.` });
  return rows;
}
function wardRows(g: Game, d: number): Row[] {
  const { sim } = g, w = wards(sim)[d], name = g.city.districts[d].name, rows: Row[] = [];
  if (!running(sim)) {
    rows.push({ h: `${name} ward`, tone: 'you' }, { p: `${nameOf(w.seat)} holds the seat. ${STYLES[w.seat.style].label}: ${STYLES[w.seat.style].note.toLowerCase()}. ${w.loyal ? 'They owe you their seat.' : 'They owe you nothing.'}` }, ...officeRow(g, d));
    if (w.loyal) rows.push({ label: 'Ask them to calm things down', note: `Heat -${ELECTION.calm} here, once an election`, run: () => askSeat(sim, d) });
    return rows;
  }
  rows.push({ h: `${name} ward`, tone: 'you' }, ...officeRow(g, d));
  const see = knowsPolls(sim, d);
  for (const { q, i, n } of poll(w)) rows.push({ label: see ? `${nameOf(q)}: ${n}%` : nameOf(q), on: w.back === i ? true : undefined, note: `${STYLES[q.style].label}${i ? '' : ', holds the seat'} · worth ${worth(sim, d, q)} influence${see ? '' : ' · polls unknown'}`, run: () => (!i && officeOf(sim, d) >= 0 ? toOffice(g, d) : go(g, standOf(sim, d, i).id, nameOf(q))) });
  if (w.back < 0) rows.push({ p: 'Find a candidate and donate to back them. The seat holder is in their office and the others are out in the street. You can only back one in each ward.' });
  else { rows.push(...events(g, d)); w.field.forEach((q, i) => { if (i === w.back || w.dirt === i) return; const at = homeOf(sim, d, q); if (at >= 0) rows.push({ label: `Find where ${nameOf(q)} lives`, tone: 'bad', note: 'Their papers could sink them, if you get inside', run: () => go(g, at, `${q.first}'s home, ${unitOf(g.city, at)!.name}`) }); }); }
  if (w.log.length) rows.push({ h: 'On the trail' }, ...w.log.map(t => ({ p: t })));
  return rows;
}
const effect = (id: LawId) => lawOf(id).note;
function lawRows(g: Game, here: boolean): Row[] {
  const { sim } = g, all = lawList(sim), row = (id: LawId): Row => { const l = lawOf(id), why = lawBlock(sim, id); return { label: `${l.standing ? 'Repeal the ' : ''}${LAWS[id].name}`, note: `${effect(id)} · ${why && why !== 'Done' ? why : `${l.cost} influence`}`, off: !!why, run: () => changeLaw(sim, id) }; };
  const force = all.filter(id => changed(sim, id)), rows: Row[] = [];
  if (here || force.length || sim.state.x.politics.influence > 0 || sim.state.x.unlocks.all) rows.push({ h: 'Changed for you', tone: 'cash', n: force.length }, ...(force.length ? force.map(id => ({ p: `${LAWS[id].name}${lawOf(id).standing ? ' repealed' : ''}: ${effect(id).toLowerCase()}.${lawOf(id).temp ? ' Until the next candidates are named.' : ''}` })) : [{ chips: [{ text: 'Nothing yet' }] }, { tip: 'Win wards to earn influence, then spend it here.' }]));
  if (!here) return rows;
  const left = all.filter(id => !changed(sim, id));
  rows.push({ h: 'Laws you could repeal', tone: 'bank' }, ...left.filter(id => lawOf(id).standing).map(row), { h: 'Laws you could pass', tone: 'goal' }, ...left.filter(id => !lawOf(id).standing && !lawOf(id).temp).map(row), { h: 'Until the next election', tone: 'net' }, ...left.filter(id => lawOf(id).temp).map(row)); return rows;
}
/** Which part of the station house to look in, to lead a line. */
const postedAt = (sim: Sim, d: number) => { const room = sergeantPost(sim, d).room; return room ? `${POSTED[room][0].toUpperCase()}${POSTED[room].slice(1)} · ` : ''; };
function precinctRows(g: Game): Row[] {
  const { sim } = g, now = sim.now();
  const found = officers(sim).map((o, d) => ({ o, d })).filter(q => knownCop(sim, q.d));
  if (!found.length) return [];
  return [{ h: 'Precincts', tone: 'bad', n: `${found.length} / ${g.city.districts.length}` }, { tiles: found.map(({ o, d }) => ({ label: `${rankName(o)}, ${g.city.districts[d].name}`, note: `${postedAt(sim, d)}${o.met ? `${TEMPERS[o.temper].label} · trust ${signed(o.rel)}` : 'You have not met'}${paidOff(sim, d) ? ` · paid for ${Math.max(0, Math.ceil((o.until - now) / 24))} days` : ''}`, run: () => go(g, sergeantPost(sim, d).lot.id, rankName(o)) })) }, { tip: 'Sergeants are at their station house, where one looks after every precinct near it. A deal lasts for weeks, keeps heat down and makes officers overlook small crimes.' }];
}

/** On the card of a captain in jail: the two ways out, side by side. The sergeant is only named once the player has come across them. */
export function caseRows(g: Game, p: Person): Row[] {
  const { sim } = g, d = heldIn(sim, p), o = officerOf(sim, d), where = g.city.districts[d].name; if (!memberOf(sim, p).captain) return [];
  const known = knownCop(sim, d), price = bailCost(sim, p), no = known && refusal(sim, o) ? 'Needs more trust' : known && o.favors < 1 ? 'No favor owed yet' : '';
  return [{ h: 'Pick one', tone: 'goal', n: `${where} precinct` }, { tiles: [
    { label: 'Pay the bail', chips: [{ text: money(price), tone: 'cash' }, { text: 'Stays on record', tone: 'bad' }], off: sim.state.dirty < price, run: () => bail(sim, p) },
    known ? { label: `Find ${rankName(o)}`, chips: [{ text: `${money(loseCost(sim, o, p))} + 1 favor`, tone: 'cash' }, { text: 'Record wiped', tone: 'goal' }, ...(no ? [{ text: no }] : [])], detail: `At the station house, ${sergeantPost(sim, d).room ? POSTED[sergeantPost(sim, d).room!] : 'outside'}`, run: () => go(g, sergeantPost(sim, d).lot.id, rankName(o)) }
      : { label: 'Ask the sergeant', chips: [{ text: 'Not met yet' }, { text: 'Record wiped', tone: 'goal' }], off: true, run: () => {} },
  ] }];
}
function sergeant(g: Game, d: number): View {
  const { sim } = g, o = officerOf(sim, d), s = sim.state, T = TEMPERS[o.temper], paid = paidOff(sim, d), left = o.until - sim.now(), why = refusal(sim, o), rows: Row[] = [], R = PRECINCT.raid, prey = targetsIn(sim, d).length; o.met = true; seeCop(sim, d, false);
  rows.push({ p: `${T.label}. ${T.note}. Heat in ${g.city.districts[d].name} is ${Math.round(s.heat[d])}.` },
    { label: 'Pass the time', note: `Trust +${PRECINCT.chat}`, off: o.chatDay === s.day, run: () => chatWith(sim, o) }, { label: 'Give to the benevolent fund', note: `${money(PRECINCT.gift)} cash`, off: o.giftDay === s.day || s.dirty < PRECINCT.gift, run: () => giftTo(sim, o) });
  const held = captainsHeld(sim, d);
  if (held.length) rows.push({ h: 'In their cells', tone: 'bad', n: held.length }, { p: why ? `They won't help your captain yet. ${why}` : o.favors < 1 ? 'They would lose the case for you, but they owe you nothing right now.' : 'Do this instead of bail, not as well. It wipes their record.' },
    ...held.map((p): Row => ({ label: `Lose the case on ${sim.name(p)}`, main: true, note: `${money(loseCost(sim, o, p))} cash · 1 favor · bail would be ${money(bailCost(sim, p))}`, off: !!why || o.favors < 1 || s.dirty < loseCost(sim, o, p), run: () => loseCase(sim, d, p) })));
  const gPaid = gangPaidPrecinct(sim, d);
  if (gPaid && knownGang(sim, gPaid)) rows.push({ p: `Word is the ${sim.factionName(gPaid)} have this precinct on payroll. Outbidding them costs 35% more.` });
  rows.push({ h: 'The deal', tone: 'bank', n: paid ? `${Math.max(0, Math.ceil(left / 24))} days left` : undefined }, { p: paid ? 'Their officers overlook small crimes, crimes raise less heat here, and gambling houses are left alone. None of it holds once heat passes 70 or somebody gets badly hurt.' : why ?? 'They are ready to talk about money.' },
    { label: paid ? 'Pay for longer' : gPaid ? 'Outbid gang & make a deal' : 'Make a deal', main: true, note: `${money(dealCost(sim, o))} cash · ${dealDays(sim, o)} days`, off: !!why || left > 72, run: () => strikeDeal(sim, d) });
  rows.push({ h: 'Favors', tone: 'you', n: `They owe you ${o.favors}` }, { label: 'Make a report disappear', note: `Heat -${PRECINCT.call} · 1 favor, with a deal`, off: !paid || o.favors < 1 || o.callDay === s.day, run: () => callOff(sim, d) },
    { label: 'Something from the evidence room', note: `A pistol and ${PRECINCT.rounds} rounds · 1 favor`, off: o.favors < 1, run: () => spareWeapon(sim, o) }, { label: 'Raid a rival', tone: 'bad', note: prey ? `Shuts one of ${prey} for two days, or for good · ${R.favors} favors, with a deal` : 'No rival has a shop open here', off: !paid || !prey || o.favors < R.favors, run: () => raidRival(sim, d) });
  return { title: rankName(o), tone: 'bad', sub: `${o.first} ${o.last} · ${g.city.districts[d].name} precinct · trust ${signed(o.rel)}`, rows };
}
function candidate(g: Game, d: number, i: number): View {
  const { sim } = g, w = wards(sim)[d], q = w.field[i]; if (!q) return { title: 'Gone home', rows: [] }; const S = STYLES[q.style], up = running(sim), rows: Row[] = [];
  rows.push({ p: `${S.label}. ${S.note}.` });
  if (up && w.gangBack?.index === i && knownGang(sim, w.gangBack.gang)) rows.push({ p: `Street money from the ${sim.factionName(w.gangBack.gang)} is behind this campaign.` });
  if (!up) { rows.push(...wardRows(g, d).filter(r => !('h' in r) && !('p' in r) && !('label' in r && r.label === 'Mark their office')), { p: `${season(g)}` }); return { title: nameOf(q), tone: 'you', sub: `Holds the ${g.city.districts[d].name} seat${w.loyal ? ', thanks to you' : w.gangSeat && knownGang(sim, w.gangSeat) ? ` · backed by ${sim.factionName(w.gangSeat)}` : ''}`, rows }; }
  rows.push({ p: `Polls say ${Math.round(w.polls[i])}%. Winning is worth ${worth(sim, d, q)} influence.` });
  if (w.back >= 0 && w.back !== i) rows.push({ p: `"You are with ${nameOf(w.field[w.back])}. We have nothing to talk about."` });
  else rows.push({ h: 'Donate cash', tone: 'cash', n: w.back === i ? `Given ${money(w.given)}` : undefined }, { p: `${w.back < 0 ? 'Your first donation picks your side in this ward. ' : ''}${money(ELECTION.loud)} or more at once can end up in the papers, and federal agents read those.${S.cost > 1.2 ? ' They burn through money.' : ''}` }, donations(g, d, i));
  if (w.back === i) rows.push(...events(g, d)); return { title: nameOf(q), tone: 'you', sub: `${i ? 'Running for' : 'Holds'} the ${g.city.districts[d].name} seat`, rows };
}
function clerk(g: Game): View {
  const { sim } = g, x = sim.state.x, rows: Row[] = [{ p: season(g) }];
  if (x.laws.claims) rows.push({ h: 'Vacant property', tone: 'cash', n: `Claim ${x.laws.claims}` }, ...vacant(sim).map(v => ({ label: sim.lotName(v.place), note: v.note, run: () => claimVacant(sim, v.place) })));
  rows.push(...regRows(g), ...lawRows(g, true)); return { title: 'City Hall', tone: 'you', sub: `${x.politics.influence} influence · ${seats(sim)} of ${g.city.districts.length} seats owe you`, rows };
}

/** City Hall, the precincts and elections: a page on the phone, and everybody in politics you can talk to. */
export const politicsScreen: Screen = {
  tab: {
    name: 'City', tone: 'you',
    rows(g) {
      const { sim } = g, p = sim.state.x.politics, hall = cityHall(sim), d = shown.get(g) ?? g.corner().district, rows: Row[] = [{ h: 'City Hall', tone: 'you', n: `${p.influence} influence` }, { p: season(g).split('. ').slice(-1)[0] }, { tip: season(g) }];
      if (hall) rows.push({ label: 'Mark City Hall', note: `The clerk is ${hall.mark === 'cityhall' ? 'in the entrance hall' : `on the ground floor of ${hallName(sim)}`}, 6 AM to 10 PM`, run: () => go(g, hall.id, 'City Hall') });
      rows.push({ h: 'Wards', tone: 'goal' }, ...g.city.districts.map((q): Row => { const w = wards(sim)[q.id], top = poll(w)[0], see = knowsPolls(sim, q.id), gSeat = w.gangSeat && knownGang(sim, w.gangSeat) ? `, ${sim.factionName(w.gangSeat)}` : ''; return { label: q.name, on: q.id === d, note: running(sim) ? (see ? `${nameOf(top.q)} leads with ${top.n}%${w.back >= 0 ? ` · you back ${nameOf(w.field[w.back])}, ${Math.round(w.polls[w.back])}%` : ''}` : 'Election on · polls unknown') : `${nameOf(w.seat)}${w.loyal ? ', owes you' : gSeat}`, run: () => { shown.set(g, q.id); } }; }));
      rows.push(...wardRows(g, d)); if (p.results.length && !running(sim)) rows.push({ h: 'Last election' }, ...p.results.map(t => ({ p: t }))); rows.push(...detectiveRows(g), ...precinctRows(g), ...brokerRows(g), ...lawRows(g, false)); return rows;
    },
  },
  meet(g, a: Actor) { const p = postOf(a); return !p ? null : p.kind === 'sergeant' ? sergeant(g, p.district) : p.kind === 'candidate' ? candidate(g, p.district, p.i) : p.kind === 'clerk' ? clerk(g) : null; },
  talk(g, p) {
    const { sim } = g, here = g.corner().district, out: Row[] = [];
    if (canAskHeat(sim, p, here)) { const asked = askedHeatToday(sim, p); out.push({ label: 'Heard how the police are looking at me?', note: asked ? 'Asked today' : 'Chance of word on heat in another district', off: asked, run: () => askHeat(sim, p, here) }); }
    if (canAskMarket(sim, p)) { const asked = askedMarketToday(sim, p); out.push({ label: "What's selling well around here?", note: asked ? 'Asked today' : 'Word on local black-market demand', off: asked, run: () => askMarket(sim, p) }); }
    return out;
  },
  shop(g, b, p) {
    const { sim } = g, d = sim.district(b.lot), o = officerOf(sim, d), w = wards(sim)[d], rows: Row[] = [], here = g.corner().district;
    if (b.faction <= 0 && o.knows.includes(p.id) && o.rel < TEMPERS[o.temper].trust) rows.push({ label: `Introduce me to ${rankName(o)}`, note: `They know each other. Trust +${PRECINCT.vouch} · 1 favor`, off: p.favors < 1, run: () => introduceTo(sim, p, d) });
    if (b.faction <= 0 && canAskHeat(sim, p, here)) { const asked = askedHeatToday(sim, p); rows.push({ label: 'Heard how the police are looking at me?', note: asked ? 'Asked today' : 'Chance of word on heat in another district', off: asked, run: () => askHeat(sim, p, here) }); }
    if (b.faction <= 0 && canAskMarket(sim, p)) { const asked = askedMarketToday(sim, p); rows.push({ label: "What's selling well around here?", note: asked ? 'Asked today' : 'Word on local black-market demand', off: asked, run: () => askMarket(sim, p) }); }
    if (canAct(sim) && w.back >= 0 && !w.spoke.includes(p.lot)) rows.push({ label: `Speak up for ${nameOf(w.field[w.back])}`, note: 'Up to 2 points in the polls · 1 favor', off: p.favors < 1, run: () => speakUp(sim, p, d) });
    return rows.length ? [{ h: 'City Hall', tone: 'you' }, ...rows] : [];
  },
  hud(g) {
    const { sim } = g, d = g.corner().district, w = sim.state.x.politics.wards[d]; if (!w || w.back < 0 || !canAct(sim)) return [];
    return w.rally === sim.state.day && sim.state.hour >= ELECTION.rally - 3 ? [{ text: `Rally at 7 PM · ${w.hands} of ${ELECTION.hands} hands shaken`, tone: 'you' }] : [];
  },
};
/** What officers say when asked about their sergeant. */
export const askForSergeant = (g: Game, d: number): Action => { const o = officerOf(g.sim, d); return { label: `Where is ${rankName(o)}?`, note: `${postedAt(g.sim, d)}Runs this precinct, and makes longer deals`, run: () => { seeCop(g.sim, d); return go(g, sergeantPost(g.sim, d).lot.id, rankName(o)); } }; };
