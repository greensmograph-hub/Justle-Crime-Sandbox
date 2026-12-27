import { OUTFITS, type Outfit } from './county';
import { stageOf } from './feds';
import { flatAt, flatName, rentalOf } from './landlord';
import { LAWS, law, LAW_KEYS } from './laws';
import { PARTIES, partyOn, partyWhen } from './parties';
import { dayOf, ELECTION, nameOf, running } from './politics';
import { meetText, RACING, wouldKnow } from './racing';
import type { Remark, Signal } from './banter';

/** What is going on around town and in their lives beyond the shop: tenants, votes, parties, races, building, the county, the war. */
const of = (rank: Remark['rank'], texts: string[], tag?: string, key?: string): Remark[] => texts.map(text => ({ text, rank, tag, key }));
const civilian = (kind: string) => kind === 'street' || kind === 'owner';

/** Somebody who rents from you. */
const tenant: Signal = m => {
  const place = m.p && rentalOf(m.sim, m.p.id); if (place === null || place === undefined) return;
  const flat = flatAt(m.sim, place)!, t = flat.tenant!, name = flatName(m.sim, place);
  if (t.notice !== undefined) return of(3, ['You really want me out? I’ve got nowhere lined up.', 'I’m packing. Don’t stand there counting the hours.'], 'Your tenant');
  if (flat.damaged) return of(3, [`Something’s broken up in ${name}. Are you coming to look?`, `When is somebody fixing ${name}, landlord?`], 'Your tenant');
  if (t.owed > 0) return of(3, ['I know I’m behind on the rent. Give me a few days.', 'The rent’s coming. I swear it’s coming.'], 'Owes you');
  return of(2, ['The place is good. No complaints, landlord.', `${name} suits me fine.`]);
};

const election: Signal = m => {
  if (m.kind === 'cop' || m.kind === 'goon') return;
  const { sim } = m, pol = sim.state.x.politics, w = pol.wards[m.district], out: Remark[] = [];
  if (running(sim)) {
    out.push(...of(1, dayOf(sim.state.day) === ELECTION.vote ? ['You voting today?', 'Polls are open. The line’s around the block.'] : ['Election’s coming. Signs on every pole.', 'Candidates keep knocking on my door at supper.'], 'News', 'election'));
    if (w && w.field.length > 1) {
      const top = w.field[w.polls.indexOf(Math.max(...w.polls))];
      out.push(...of(1, [`I’m hearing ${nameOf(top)} is out in front.`, `I might go with ${nameOf(top)}. Might.`], 'News', 'polls'));
      if (w.back >= 0 && w.posters.length) out.push(...of(2, [`I keep seeing your posters for ${nameOf(w.field[w.back])}.`, `Why are you so keen on ${nameOf(w.field[w.back])}?`]));
    }
  } else if (w?.loyal) out.push(...of(1, [`${nameOf(w.seat)} got the seat. Friend of yours, right?`, `People say ${nameOf(w.seat)} owes you one.`]));
  return out;
};

const party: Signal = m => {
  const p = m.sim.state.x.missions.party; if (!p || !m.p) return;
  const host = m.p.id === p.host, guest = p.guests.includes(m.p.id); if (!host && !guest) return;
  const h = m.sim.state.people[p.host].first, on = partyOn(m.sim), what = PARTIES[p.kind].name.toLowerCase();
  if (on && p.inside) return of(3, host ? ['Glad you made it. Get yourself a plate.', 'Don’t just stand there, meet some people.'] : [`So how do you know ${h}?`, `${h} always puts on a good ${what}.`], 'Party');
  if (host) return of(3, on ? ['You’re missing my party. Get over there.'] : p.going ? [`Still coming ${partyWhen(m.sim, p)}? Don’t stand me up.`, `I’m counting on you ${partyWhen(m.sim, p)}.`] : [`You got my invite? ${what}, ${partyWhen(m.sim, p)}.`], 'Invitation');
  return !on && of(2, p.going ? [`I hear you’re going to ${h}’s. See you there.`] : [`You going to ${h}’s ${what}?`], 'Party');
};

const racing: Signal = m => {
  if (!m.p || m.kind === 'cop') return;
  const { sim } = m, x = sim.state.x.racing, meet = x.meet, out: Remark[] = [];
  if (meet && sim.now() < meet.until && meet.from - sim.now() < 12 && wouldKnow(sim, m.p)) out.push(...of(1, x.heard ? [`${meetText(sim, meet)}. You going?`] : ['There’s racing tonight, if you know who to ask.', 'You’ll hear engines tonight. That’s all I’m saying.'], 'News', 'race'));
  if (x.name >= RACING.told && wouldKnow(sim, m.p)) out.push(...of(2, ['I’ve seen you drive. Where’d you learn that?', 'You’re the one with the fast car.']));
  return out;
};

/** The gambling houses of yours that they play at, or were thrown out of. */
const tables: Signal = m => {
  if (!m.p) return; const G = m.sim.state.x.gambling;
  if ((G.barred[m.p.id] ?? 0) > m.sim.state.day) return of(2, ['You threw me out. I haven’t forgotten.', 'So am I allowed back yet, or what?']);
  const r = G.regulars.find(q => q.who === m.p!.id); if (!r) return;
  return r.up <= -200 ? of(2, ['Your house has had a lot of my money lately.', 'Tell your dealer to go easy on me.']) : r.up >= 200 ? of(2, ['Your tables have been good to me.', 'I’m taking your money fair and square.']) : of(1, ['See you at the tables tonight?', 'I’m feeling lucky for later.']);
};

/** Buildings going up, and places that have gone under. */
const changes: Signal = m => {
  const { sim } = m, out: Remark[] = [];
  const up = sim.state.x.growth.built.some(b => sim.state.day - b.day <= 4 && sim.city.lots.some(l => l.grown && l.block === b.block && sim.district(l.id) === m.district));
  if (up && m.kind !== 'cop') out.push(...of(1, ['New building down the way. There goes the rent.', 'You seen what they put up? Took them long enough.'], 'News', 'built'));
  const gone = sim.state.biz.find(b => b.status === 'shut' && b.lot < 1000 && sim.district(b.lot) === m.district);
  if (gone && civilian(m.kind)) out.push(...of(1, [`${sim.lotName(gone.lot)} went under. Shame.`, `${sim.lotName(gone.lot)} has been boarded up. Who’s next?`], undefined, `shut ${gone.lot}`));
  return out;
};

/** Out past the city, where two outfits run things. */
const county: Signal = m => {
  const x = m.sim.state.x.county; if (!x.out || m.kind === 'cop') return;
  const out = of(1, ['Long way from the city out here.', 'City folks don’t usually stop.']);
  for (const o of Object.keys(OUTFITS) as Outfit[]) {
    const d = x.deals[o];
    if (d.grudge > m.sim.state.day) out.push(...of(3, [`The ${o} are sore at somebody from town. Is it you?`], 'Warning'));
    else if (d.paid >= m.sim.state.day) out.push(...of(2, [`Heard you paid the ${o}. Smart.`]));
  }
  return out;
};

const war: Signal = m => {
  const { sim, kind } = m, x = sim.state.x.war;
  if (x.now) return of(3, kind === 'cop' ? ['Double shifts all week, thanks to this war.'] : kind === 'goon' ? ['Bad week to walk up on us.', 'You looking to get shot at?']
    : kind === 'crew' ? ['We’re in it now, boss. Say where.', 'I’m sleeping with one eye open till this is over.'] : kind === 'owner' ? ['I lock up at seven now, with all this shooting.', 'Customers won’t come out. Not with a war on.'] : ['It’s a war out here. I’m home before dark.', 'I heard shots again last night.'], 'War');
  if (x.over && sim.state.day - x.over.day <= 4 && kind !== 'cop') return of(x.over.outcome === 'won' ? 2 : 1, x.over.outcome === 'won' ? ['Heard you came out on top.', 'So it’s your city now?'] : ['They say it’s over. I’ll believe it in a week.', 'Quiet again. For now.'], undefined, 'war over');
};

/** A law passed or scrapped in the last few days. */
const council: Signal = m => {
  const x = m.sim.state.x.laws, out: Remark[] = []; if (m.kind === 'goon') return;
  for (const id of LAW_KEYS) {
    const passed = x.passed[id], day = passed ?? x.repealed[id]; if (day === undefined || m.sim.state.day - day > 4 || (id === 'weed' && law(m.sim).legal.includes('weed'))) continue;
    const name = LAWS[id].name;
    out.push(...of(1, m.kind === 'cop' ? [`Council ${passed !== undefined ? 'passed' : 'scrapped'} the ${name}. Nobody asked us.`] : [`They ${passed !== undefined ? 'passed' : 'scrapped'} the ${name}. You follow that?`, `So the ${name} is ${passed !== undefined ? 'law now' : 'gone'}. Huh.`], 'News', `law ${id}`));
  }
  return out;
};

const federal: Signal = m => {
  const stage = stageOf(m.sim); if (m.kind === 'cop' || m.kind === 'goon') return;
  if (stage >= 4) return of(3, m.kind === 'crew' ? ['There’s a warrant out, boss. You shouldn’t be walking around.'] : ['You’re on the news. They say there’s a warrant.', 'I never saw you. You understand?'], 'Heads up');
  if (stage >= 3 && (m.kind === 'crew' || m.p?.job === 'owner' && m.sim.bizAt(m.p.lot)?.faction === 0)) return of(2, ['Somebody with a badge was asking about the books.', 'There’s a man with a camera across the street, boss.'], 'Heads up');
};

/** Whoever is on the payroll can count. */
const wages: Signal = m => m.kind === 'crew' && m.sim.state.dirty < m.sim.payroll() && of(2, ['Payday’s coming, boss. Are we good for it?', 'Tell me I’m getting paid this week.'], 'Heads up', 'wages');

export const CITY: Signal[] = [tenant, election, party, racing, tables, changes, county, war, council, federal, wages];
