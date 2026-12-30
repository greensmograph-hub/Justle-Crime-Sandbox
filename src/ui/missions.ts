import type { Game } from '../game/game';
import { BUST, bustFrom, bustText, bustWhy, claimBust, hoursFor as bustHours, offerBust, takeBust } from '../sim/bust';
import { carOutside, takeCar } from '../game/missions';
import { REPAIR_NAMES } from '../game/handyRules';
import { fixSpotHint } from '../game/owners';
import { severityLabel } from '../sim/owners';
import { ITEMS } from '../sim/data';
import { GEAR, askEvents, askGear, askShop, askTables, askTrade, askUnit, askWorker, askable, gearFrom, goodWord, mutual, type Found } from '../sim/favors';
import { livesAt, meetingLot, meetingVenue } from '../sim/visits';
import { HOTEL, deskOf, hotelPrice, orderSize, quitHotel, signHotel, tastesOf } from '../sim/hotels';
import { BIG, bigFrom, bigPlace, bigSpot, bigText, bigWhy, claimBig, dropFor, dropOff, giveBig, handCar, hoursLeft, offerFrom, rewardText, rewardsOf, takeBig, tipped, type Big } from '../sim/missions';
import { PARTIES, PARTY, accept, hostGift, isGuest, join, mingle, partyAt, partyName, partyOn, partyWhen, thankHost } from '../sim/parties';
import { SKILL_KEYS, knows, skill } from '../sim/skills';
import { JOB, money, type Job, type Person } from '../sim/sim';
import { owedOf } from '../sim/seize';
import { payer, troubleOdds } from '../sim/collect';
import { demand } from '../game/collect';
import { doorstep, workplace } from '../sim/smuggling';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Action, Panel, Row, View } from './panel';

const mark = (g: Game, lot: number) => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label: g.sim.lotName(lot) }; };
const shown = (g: Game, lot: number) => { mark(g, lot); return 'Marked on your map.'; };
const markJob = (g: Game, j: Big) => { g.waypoint = { x: bigSpot(g.sim, j).x, z: bigSpot(g.sim, j).z, label: g.sim.lotName(bigPlace(g.sim, j)) }; };
const low = (k: keyof typeof ITEMS) => ITEMS[k].name.toLowerCase(), up = (t: string) => t[0].toUpperCase() + t.slice(1);
/** A page behind the one that is open, with a way back to it. */
function page(panel: Panel, view: (back: () => void) => View) {
  const was = panel.view; if (!was) return; const back = () => panel.open(was);
  panel.open(() => { const v = view(back); return { ...v, rows: [...v.rows, { h: '' }, { label: 'Back', run: back }] }; });
}

// ---------- favors ----------
export function favorRows(g: Game, panel: Panel, p: Person, district: number): Row[] {
  const { sim } = g; if (p.favors < 1) return []; const who = sim.introductions(p), heat = sim.state.heat[district];
  const intro = (q: Person): Action => ({ label: `Introduce me to ${sim.name(q)}`, note: q.job === 'owner' ? workplace(sim, q) : 'street', run: () => { const r = sim.introduce(p, q); if (r.ok && q.job === 'street' && livesAt(sim, q) !== null) { const v = meetingVenue(sim, q); g.waypoint = { ...lotPoint(g.city.lots[meetingLot(sim, q)], 0), label: v !== null ? `Meet ${q.first} at ${sim.lotName(v)}` : `${q.first}'s home` }; } if (r.ok && q.job === 'owner') { const d = doorstep(sim, q); g.waypoint = { x: d.x, z: d.z, label: workplace(sim, q) }; } return r; } });
  const ask = (): Row => ({ label: 'Ask for something else', note: 'Buyers, sellers, workers, places, events', run: () => page(panel, back => {
    /** Uses the favor, marks what came of it, and goes back to the conversation. */
    const call = (f: () => Found) => () => { const r = f(); if (r.lot !== undefined) mark(g, r.lot); if (r.ok) back(); return r; };
    const goods = (side: 'buy' | 'sell') => askable(sim, p, side).map(k => ({ icon: k, label: `${ITEMS[k].name}. Click to ask who ${side === 'buy' ? 'wants it' : 'has it'}.`, tone: ITEMS[k].illegal ? 'bad' as const : undefined, n: side === 'buy' && sim.carrying(k) ? sim.carrying(k) : undefined, run: call(() => askTrade(sim, p, k, side)) }));
    const rows: Row[] = [{ h: "Who's buying?", tone: 'cash' }, { p: 'Point me to the best buyer you know. They will hear about you too. Numbers are what you have on you.' }, { slots: goods('buy') }, { h: 'Who sells?', tone: 'goal' }, { slots: goods('sell') }, { h: 'People', tone: 'you' }];
    rows.push({ label: "Who's looking for work?", note: 'Somebody ready to join, and what they are like', run: call(() => askWorker(sim, p)) }, { label: "What's going on around here?", note: 'An invitation to the next evening out', run: call(() => askEvents(sim, p)) }, ...who.slice(3, 8).map(q => { const a = intro(q); return { ...a, run: call(a.run as () => Found) }; }), ...mutual(sim, p).slice(0, 5).map(q => ({ label: `Put in a word with ${sim.name(q)}`, note: `${sim.trustWord(q.rel)} (${q.rel}) · trust +10`, run: call(() => goodWord(sim, p, q)) })));
    rows.push({ h: 'Places', tone: 'bank' }, { label: 'Who would sell me their business?', note: `${Math.round((1 - BIG.tip) * 100)}% off and ${BIG.tipTrust} less trust, for four days`, run: call(() => askShop(sim, p)) }, { label: 'Know an empty place?', note: `${Math.round((1 - BIG.tip) * 100)}% off for four days`, run: call(() => askUnit(sim, p)) });
    if (sim.bizAt(p.lot)?.faction === 0 && p.job === 'owner') rows.push({ label: 'Where would gambling do well?', note: 'Two favors. The busiest empty place nearby, at a better price', off: p.favors < 2, run: call(() => askTables(sim, p)) });
    if (p.rel >= BIG.trust) rows.push({ h: 'Under the counter', tone: 'bad' }, ...gearFrom(sim).map(k => ({ label: GEAR[k].label, note: GEAR[k].favors > 1 ? `${GEAR[k].favors} favors` : 'One favor', off: p.favors < GEAR[k].favors, run: call(() => askGear(sim, p, k)) })));
    return { title: `${p.first} owes you`, tone: 'you', sub: `${p.favors} ${p.favors === 1 ? 'favor' : 'favors'} to call in`, rows };
  }) });
  return [{ h: 'Call in a favor', tone: 'you', n: `${p.first} owes ${p.favors}` }, ...who.slice(0, 3).map(intro), { label: 'Get the precinct off my back', note: `Heat here is ${Math.round(heat)}`, off: heat < 5, run: () => sim.coolHeat(p, district) }, ask()];
}

// ---------- jobs ----------
export function jobRows(g: Game, panel: Panel, p: Person, lot: number): Row[] {
  const { sim } = g, rows: Row[] = [], mine = sim.jobFrom(p), drop = dropFor(sim, lot);
  for (const j of sim.state.jobs) {
    if (j.kind === 'fetch' || j.target !== lot) continue;
    if (j.kind === 'collect' && sim.bizAt(lot)?.status === 'shut') continue;
    const giver = sim.state.people[j.giver].first;
    if (j.kind === 'collect') rows.push(...collectRows(g, panel, j));
    else if (j.kind === 'deliver') rows.push({ label: 'Hand over the parcel', note: money(j.pay), run: () => sim.finishJob(j) });
    else if (j.kind === 'errand' && !j.got) rows.push({ label: `Pick up ${giver}'s parcel`, note: `Bring back to ${giver} for ${money(j.pay)}`, tone: 'goal', run: () => { const r = sim.stepJob(j); if (r.ok) mark(g, sim.state.people[j.giver].lot); return r; } });
    else if (j.kind === 'scout' && !j.got) rows.push(
      { h: `Size up for ${giver}`, tone: 'goal' },
      { label: 'Chat casually & inspect the counter', note: `Safe cover · +1 trust with owner · ${money(j.pay)}`, run: () => { const r = sim.stepJob(j, 'chat'); if (r.ok) mark(g, sim.state.people[j.giver].lot); return r; } },
      { label: 'Check the back door, cameras & locks', note: `Thorough recon · +$35 bonus & +3 giver trust (small suspicion risk if hot)`, tone: 'goal', run: () => { const r = sim.stepJob(j, 'locks'); if (r.ok) mark(g, sim.state.people[j.giver].lot); return r; } },
      { label: 'Time foot traffic, turf & police patrols', note: `Discreet intel · +$15 bonus (+$25 with pocket camera)`, run: () => { const r = sim.stepJob(j, 'traffic'); if (r.ok) mark(g, sim.state.people[j.giver].lot); return r; } },
    );
    else if (j.kind === 'tab') rows.push({ label: `Cover ${giver}'s ${money(j.n)} tab`, note: `Pays ${money(j.pay)} (${money(j.pay - j.n)} profit)`, off: sim.state.dirty < j.n, run: () => { const r = sim.finishJob(j); if (r.ok) g.sfx('cash'); return r; } });
    else if (j.kind === 'warn') rows.push({ label: `Deliver ${giver}'s warning`, note: `${money(j.pay)} · they won't like it`, tone: 'bad', run: () => { const r = sim.finishJob(j); if (r.ok) g.sfx('cash'); return r; } });
    else if (j.kind === 'fix') rows.push({ label: `Fix ${REPAIR_NAMES[j.fault ?? 'fuses'].toLowerCase()}`, note: `Head to the ${fixSpotHint(j.fault ?? 'fuses')} inside & press E · ${severityLabel(j.sev ?? 1)} · ${money(j.pay)}`, off: true, run: () => {} });
  }
  if (drop) rows.push({ label: `Hand over ${sim.state.people[drop.giver].first}'s parcel`, note: `${drop.stops.length} to go · ${hoursLeft(sim, drop)}h left`, tone: 'goal', run: () => { const r = dropOff(sim, drop, lot); if (r.ok) markJob(g, drop); return r; } });
  if (mine) {
    if (mine.kind === 'fix') {
      if (mine.target !== lot) rows.push({ label: sim.jobText(mine), note: `${money(mine.pay)} · head to ${sim.lotName(mine.target)} or dispatch crew`, run: () => { mark(g, mine.target); return 'Marked on your map.'; } });
    } else if (mine.kind === 'pest') {
      rows.push({ label: sim.jobText(mine), note: `${money(mine.pay)} · press B with bug spray or send crew`, off: true, run: () => {} });
    } else {
      const turnIn = mine.kind === 'fetch' || ((mine.kind === 'errand' || mine.kind === 'scout') && !!mine.got);
      rows.push({ label: sim.jobText(mine), note: turnIn ? `Turn in · ${money(mine.pay)}` : `${money(mine.pay)} · by ${Math.max(0, Math.round(mine.due - sim.now()))}h${mine.kind === 'collect' && mine.got ? ` · ${money(mine.got)} of ${money(owedOf(mine))} taken` : ''}`, off: !turnIn, run: () => { const r = sim.finishJob(mine); if (r.ok) g.sfx('cash'); return r; } });
    }
  } else rows.push({ label: 'Ask for work', run: () => { const offer = sim.workFrom(p); if (typeof offer === 'string') return { ok: false, text: offer }; page(panel, back => workView(g, p, offer, back)); } });
  rows.push(...bustRows(g, panel, p));
  const big = bigFrom(sim, p); if (big) return [...rows, ...bigRows(g, p, big)];
  const offer = offerFrom(sim, p); if (typeof offer === 'string') { if (p.rel >= 0) rows.push({ label: 'Ask about something bigger', note: offer, off: true, run: () => {} }); return rows; }
  rows.push({ label: 'Ask about something bigger', tone: 'goal', note: `${bigText(sim, offer)}`, run: () => page(panel, back => ({
    title: `${p.first} needs a hand`, tone: 'goal', sub: up(sim.lotName(p.lot)), rows: [{ h: 'The job', tone: 'goal' }, { p: `${bigText(sim, offer)}. ${bigWhy[offer.kind]}` }, { p: `${term(offer)} If you let them down: trust -${BIG.missed}, and nothing new from them for ${BIG.rest} days. Saying no costs nothing.` }, { h: 'Your pick of the thanks', tone: 'cash' }, ...offer.rewards.map(r => { const [a, b] = rewardText(sim, r, offer); return { p: `${a}. ${b}.` }; }),
      { label: "I'll do it", main: true, run: () => { const r = takeBig(sim, p), j = bigFrom(sim, p); if (r.ok) { back(); if (j) markJob(g, j); } return r; } },
      { label: 'No thanks', run: () => { back(); return 'No harm done.'; } }],
  })) }); return rows;
}
/** Asking for a debt at the counter, and what there is to do when they won't have it, see src/sim/collect.ts. */
function collectRows(g: Game, panel: Panel, j: Job): Row[] {
  const { sim } = g, p = payer(sim, j), who = p?.first ?? 'Whoever runs it', giver = sim.state.people[j.giver].first, m = j.push;
  const go = (how: 'ask' | 'lean') => () => { const r = demand(g, j, how); if (r.loud) panel.close(); return r; };
  const ask: Row = { label: `Collect for ${giver}`, note: troubleOdds(sim, j) ? `${money(j.pay)} · may not go easily` : money(j.pay), run: go('ask') };
  if (!m || (m.mood === 'stall' && sim.now() >= m.until)) return [ask];
  if (m.mood === 'done') return [{ p: `${who} is not paying. Take it out in valuables from inside.` }];
  const lean: Row = { label: `Lean on ${who}`, note: `${money(j.pay)} · loud, and they will remember`, tone: 'bad', run: go('lean') };
  return [{ p: m.mood === 'stall' ? `${who} asked for ${Math.ceil(m.until - sim.now())} more hours.` : `${who} won't pay. You can also take it out in valuables.` }, lean];
}
/** Paying to have a business smashed up, see src/sim/bust.ts. */
function bustRows(g: Game, panel: Panel, p: Person): Row[] {
  const { sim } = g, mine = bustFrom(sim, p);
  if (mine) return [{ label: bustText(sim, mine), note: mine.done ? `Get paid · ${money(mine.pay)}` : `${money(mine.pay)} · ${bustHours(sim, mine)}h left`, tone: 'goal', off: !mine.done, run: () => { const r = claimBust(sim, mine); if (r.ok) g.sfx('cash'); return r; } }];
  // People nobody trusts yet are not asked, so the row stays out of the way until it matters.
  const offer = offerBust(sim, p); if (typeof offer === 'string') return [];
  return [{ label: 'Want anybody\'s place busted up?', tone: 'bad', note: bustText(sim, offer), run: () => page(panel, back => ({
    title: `${p.first} wants a place busted up`, tone: 'bad', sub: up(sim.lotName(p.lot)), rows: [{ h: 'The job', tone: 'bad' }, { p: `"${bustWhy(offer)}" ${bustText(sim, offer)}.` },
      { h: 'Terms', tone: 'cash' }, { p: `Pays ${money(offer.pay)}. You have ${BUST.hours} hours. Do it yourself, or send a corner crew.` },
      { p: `The risk: police if anybody sees, and the owner will not forgive you. Hurt somebody in there and you get half. If you miss it: ${p.first} trusts you less (-${BUST.missed}). Saying no costs nothing.` },
      { label: "Yes, I'll do it", main: true, run: () => { const r = takeBust(sim, p), j = bustFrom(sim, p); if (r.ok) { back(); if (j) mark(g, j.lot); } return r; } },
      { label: 'No thanks', note: 'Costs you nothing', run: () => { back(); return 'No harm done.'; } }],
  })) }];
}
/** A small job put to the player, to take or leave. */
function workView(g: Game, p: Person, j: Job, back: () => void): View {
  const { sim } = g, item = ITEMS[j.item].name.toLowerCase();
  const detail = j.kind === 'fetch' ? `You have ${sim.carrying(j.item)} ${item} on you.`
    : j.kind === 'deliver' ? 'They hand you the parcel now.'
    : j.kind === 'errand' ? 'Go pick up their parcel and bring it back here.'
    : j.kind === 'tab' ? `Front ${money(j.n)} cash at the counter to clear their tab — you get ${money(j.pay)} back (${money(j.pay - j.n)} profit) and earn goodwill there too.`
    : j.kind === 'warn' ? 'Tell the owner to back off. They will hold it against you and it draws a little heat.'
    : j.kind === 'scout' ? 'Stop by the shop, size up the counter and layout, then report back here.'
    : j.kind === 'pest' ? 'Bring a can of pest spray (press B) and fog the pests here, or dispatch a crew member.'
    : j.kind === 'fix' ? `Honest repair work (${severityLabel(j.sev ?? 1).toLowerCase()} damage). Fix it yourself for full pay & trust, or dispatch a crew member from their card.`
    : `Get the ${money(owedOf(j))} from whoever runs the place. If you can't, take that much in valuables from inside and the job is done. Either way they think less of you.`;
  return { title: `${p.first} has a job`, tone: 'goal', sub: up(sim.lotName(p.lot)), rows: [{ h: 'The job', tone: 'goal' }, { p: `${sim.jobText(j)}. ${detail}` },
    { h: 'Terms', tone: 'cash' }, { p: `Pays ${money(j.pay)}. You have ${JOB.hours} hours.` }, { p: `If you miss it: ${p.first} trusts you less (-${JOB.missed}). No money lost.` },
    { label: "Yes, I'll do it", main: true, run: () => { const r = sim.askForWork(p), mine = sim.jobFrom(p); if (r.ok) { back(); if (mine && mine.kind !== 'fetch') mark(g, mine.target); } return r; } },
    { label: 'No thanks', note: 'Costs you nothing', run: () => { back(); return 'No harm done.'; } }] };
}
const term = (j: Big) => (j.kind === 'run' ? `You have ${BIG.run} hours.` : j.kind === 'fetch' ? `You have ${BIG.fetch} hours.` : j.kind === 'guard' ? 'They come at 8 pm, and stay four hours at most.' : `You have ${BIG.days[j.kind]} days.`);
function bigRows(g: Game, p: Person, j: Big): Row[] {
  const { sim } = g; if (j.ready) return [{ h: `${p.first} wants to thank you`, tone: 'cash' }, { p: 'Pick one.' }, ...rewardsOf(sim, j).map(r => { const [label, note] = rewardText(sim, r, j); return { label, note, run: () => { const q = claimBig(sim, j, r); if (q.ok) g.sfx('cash'); return q; } }; })];
  const left = `${hoursLeft(sim, j)}h left`, head: Row = { h: 'Bigger job', tone: 'goal', n: j.kind === 'guard' ? undefined : left };
  if (j.kind === 'stock') return [head, { icon: j.item, label: bigText(sim, j), note: `You have ${sim.carrying(j.item)}`, off: !sim.carrying(j.item), run: () => giveBig(sim, j) }];
  if (j.kind === 'money') return [head, { label: bigText(sim, j), note: `You have ${money(sim.state.dirty)}`, off: sim.state.dirty < j.n, run: () => giveBig(sim, j) }];
  if (j.kind === 'car') { const c = carOutside(g, p.lot); return [head, { label: `Hand over the ${j.car}`, note: c ? c.harm.burnt || c.harm.fire ? 'Not in that state' : c.kind === j.car ? 'Outside, as asked' : `That is a ${c.kind}` : 'Park it out front', off: c?.kind !== j.car || c.harm.burnt || !!c.harm.fire, run: () => { const r = handCar(sim, j, c!.kind); if (r.ok) takeCar(g); return r; } }]; }
  return [head, { p: `${bigText(sim, j)}. ${bigWhy[j.kind]}` }];
}

// ---------- evenings out and hotels, in person ----------
function partyRows(g: Game, p: Person, place: number): Row[] {
  const { sim } = g, q = sim.state.x.missions.party; if (!q) return [];
  if (q.host === p.id && partyAt(sim, q.place) && (place === q.place || q.place > 999 || !sim.bizAt(q.place))) {
    if (!q.inside) return [{ h: partyName(sim, q), tone: 'you' }, { label: 'Join in', main: true, note: `${money(q.cost)} · dress well, and more people will talk to you`, run: () => join(sim) }];
    const id = hostGift(sim); return [{ h: partyName(sim, q), tone: 'you', n: `${q.talks} more will talk` }, { p: q.talks ? `Go round the room. ${q.met.length ? '' : `${p.first} will introduce you to anybody you walk up to.`}`.trim() : 'You have made the most of the room.' },
      { label: id ? `Ask how it's done: ${skill(id).name.toLowerCase()}` : 'Thank them for having you', note: q.taught ? 'Done' : !q.met.length ? 'Meet somebody first' : id ? skill(id).note : 'They will owe you a favor', off: q.taught || !q.met.length, run: () => thankHost(sim) }];
  }
  if (!isGuest(sim, p) || place !== q.place) return []; const met = q.met.includes(p.id);
  return [{ h: partyName(sim, q), tone: 'you', n: `${q.talks} more will talk` }, { label: `Get introduced to ${p.first}`, main: !met, note: met ? 'You had a good talk' : q.talks ? `Trust +${PARTY.meet}` : 'Too busy talking to somebody else', off: met || q.talks < 1, run: () => mingle(sim, p) }];
}
function hotelRows(g: Game, p: Person): Row[] {
  const { sim } = g, h = deskOf(sim, p); if (!h) return []; const d = h.deal, head: Row = { h: sim.lotName(h.lot), tone: 'bank' };
  if (!d) return [head, { p: `${p.first} runs this place, and the guests want something better than the minibar. One product, every three days, at ${Math.round((HOTEL.pays - 1) * 100)}% over street price.` }, ...tastesOf(sim, h).map(k => ({ icon: k, label: `Supply ${orderSize(h, k)} ${low(k)}`, note: p.rel < HOTEL.trust ? `Needs ${HOTEL.trust} trust` : `${money(hotelPrice(sim, h, k))} each · every three days`, off: p.rel < HOTEL.trust, run: () => signHotel(sim, h, k) }))];
  return [head, { p: `${d.got} of ${d.n} ${low(d.item)} delivered. ${d.got < d.n ? 'Bring the rest to' : 'The next order opens at'} the service door at the back${d.got < d.n ? ` within ${Math.max(0, Math.round(d.due - sim.now()))} hours` : ` in ${Math.max(0, Math.round(d.due - sim.now()))} hours`}.` }, runners(g, d), { label: 'Call off the deal', tone: 'bad', note: 'Trust -5', run: () => quitHotel(sim, h) }];
}
const runners = (g: Game, d: { runners: boolean; item: keyof typeof ITEMS }): Action => ({ label: 'Let runners deliver it', on: d.runners, note: `From the racks at their post, for ${Math.round(HOTEL.runnersCut * 100)}% less`, run: () => { d.runners = !d.runners; return d.runners ? g.sim.crew().some(p => p.crew === 'runner') ? 'Your runners know the way.' : 'You have no runners yet.' : 'You deliver it yourself.'; } });

/** Bigger jobs, favors, invitations and hotel orders. */
export const missionsScreen: Screen = {
  talk: (g, p, a) => [...partyRows(g, p, a.place), ...hotelRows(g, p)],
  shop: (g, b, p) => partyRows(g, p, b.lot),
  page: {
    Empire(g) {
      const { sim } = g, m = sim.state.x.missions, rows: Row[] = [], known = SKILL_KEYS.filter(k => knows(sim, k)), tips = Object.keys(m.tips).map(Number).filter(l => tipped(sim, l) && (sim.bizAt(l)?.faction ?? -1) !== 0);
      const all = sim.state.x.unlocks.all;
      if (all || m.jobs.length) rows.push({ h: 'Bigger jobs', tone: 'goal', n: `${m.jobs.length} / ${BIG.most}` }); if (all && !m.jobs.length) rows.push({ tip: `Shopkeepers with ${BIG.trust} trust in you have more to ask, and let you choose the thanks: cash, favors, a skill, or something better.` });
      for (const j of m.jobs) rows.push({ label: bigText(sim, j), note: j.ready ? up(sim.lotName(bigPlace(sim, j))) : j.kind === 'guard' ? `in ${hoursLeft(sim, j)}h` : `${hoursLeft(sim, j)}h left`, run: () => { markJob(g, j); return 'Marked on your map.'; } });
      const hotels = m.hotels.filter(h => all || h.deal || sim.state.people[h.who].met);
      if (hotels.length) rows.push({ h: 'Hotels', tone: 'bank' }, ...hotels.flatMap((h): Row[] => { const d = h.deal; return [{ label: sim.lotName(h.lot), note: d ? d.got < d.n ? `${d.n - d.got} ${low(d.item)} to go · ${Math.max(0, Math.round(d.due - sim.now()))}h left` : `order filled · next in ${Math.max(0, Math.round(d.due - sim.now()))}h` : `${sim.name(sim.state.people[h.who])} runs it. A big, steady buyer once you have ${HOTEL.trust} trust`, run: () => shown(g, h.lot) }, ...(d ? [runners(g, d)] : [])]; }));
      if (tips.length) rows.push({ h: 'Tips', tone: 'bank' }, ...tips.map(l => ({ label: up(sim.lotName(l)), note: `${money(sim.bizAt(l) ? sim.buyValue(sim.bizAt(l)!) : sim.unitCost(l))} · ${Math.round(m.tips[l] - sim.now())}h left`, run: () => shown(g, l) })));
      if (all || known.length) rows.push({ h: 'What you have learned', tone: 'you', n: `${known.length} / ${SKILL_KEYS.length}` }); if (all && !known.length) rows.push({ tip: 'Shopkeepers teach their trade as thanks for a bigger job, and hosts have a trick or two. Everything works without, only slower.' });
      return [...rows, ...known.map(k => { const w = m.skills[k]!; return { p: `${skill(k).name}: ${skill(k).note.toLowerCase()}. From ${sim.name(sim.state.people[w.who])}.` }; })];
    },
    People(g) {
      const { sim } = g, q = sim.state.x.missions.party; if (!q && !sim.state.x.unlocks.all) return []; if (!q) return [{ h: 'Evenings out', tone: 'you' }, { p: "Nobody has invited you anywhere. Somebody who owes you a favor will know what's going on." }];
      const on = partyOn(sim); return [{ h: 'Evenings out', tone: 'you' }, { p: `${partyName(sim, q)}, ${on ? 'on right now' : partyWhen(sim, q)} at ${sim.lotName(q.place)}. ${PARTIES[q.kind].note}. ${money(q.cost)} at the door.` },
        { row: [{ label: "I'll be there", on: q.going, off: q.inside, run: () => { const r = accept(sim); if (r.ok) mark(g, q.place); return r; } }, { label: 'Not this time', on: !q.going, off: q.inside, run: () => accept(sim, false) }] }, { label: 'Mark it on the map', run: () => shown(g, q.place) }];
    },
  },
  hud(g) {
    const { sim } = g, m = sim.state.x.missions, q = m.party, out: { text: string; tone?: 'goal' | 'bad' | 'you' }[] = [];
    for (const j of m.jobs) { if (j.ready) continue; if (j.kind === 'run' || j.kind === 'fetch') out.push({ text: `${j.pick && !j.pick.taken ? 'Collect the goods' : `${j.stops.length} ${j.stops.length === 1 ? 'parcel' : 'parcels'} to go`}, ${Math.max(0, Math.round((j.due - sim.now()) * 20))}s`, tone: 'goal' }); if (j.kind === 'guard' && sim.now() > j.due - 4) out.push({ text: sim.now() < j.due ? `A crew comes for ${sim.lotName(bigPlace(sim, j))} in ${Math.round((j.due - sim.now()) * 20)}s` : `Protect ${sim.lotName(bigPlace(sim, j))}`, tone: 'bad' }); }
    if (q?.going && sim.now() > q.at - 2) out.push({ text: partyOn(sim) ? q.inside ? `${partyName(sim, q)}: ${q.talks} more will talk` : `${partyName(sim, q)} is on at ${sim.lotName(q.place)}` : `${partyName(sim, q)} in ${Math.round((q.at - sim.now()) * 20)}s`, tone: 'you' });
    return out;
  },
};
