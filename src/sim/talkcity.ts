import { OUTFITS, type Outfit } from './county';
import { stageOf } from './feds';
import { flatAt, flatName, landOf, rentalOf } from './landlord';
import { LAWS, law, LAW_KEYS } from './laws';
import { PARTIES, partyOn, partyWhen } from './parties';
import { dayOf, ELECTION, nameOf, running } from './politics';
import { meetText, RACING, wouldKnow } from './racing';
import { pestsAt } from './pests';
import { clock, HOURS, hoursOf, outHours, shiftOf, until } from './schedule';
import { hasCot } from './wellbeing';
import type { Remark, Signal } from './banter';

/** What is going on around town and in their lives beyond the shop: tenants, votes, parties, races, building, the county, the war. */
const of = (rank: Remark['rank'], texts: string[], tag?: string, key = rank ? texts[0] : undefined): Remark[] => texts.map(text => ({ text, rank, tag, key }));
const town = (list: Remark[]) => list.map(r => ({ ...r, town: true }));
const civilian = (kind: string) => kind === 'street' || kind === 'owner';

/** Somebody who rents from you. */
const tenant: Signal = m => {
  const place = m.p && rentalOf(m.sim, m.p.id); if (place === null || place === undefined) return;
  const flat = flatAt(m.sim, place)!, t = flat.tenant!, name = flatName(m.sim, place);
  if (t.notice !== undefined) return of(3, ['You really want me out? I’ve got nowhere lined up.', 'I’m packing. Don’t stand there counting the hours.'], 'Your tenant');
  if (flat.damaged) return of(3, [`Something’s broken up in ${name}. Are you coming to look?`, `When is somebody fixing ${name}, landlord?`], 'Your tenant');
  if (pestsAt(m.sim, place)) return of(3, ['There’s something living in my walls, landlord.', `${name} has bugs. You going to spray, or am I?`], 'Your tenant');
  if (t.owed > 0) return of(3, ['I know I’m behind on the rent. Give me a few days.', 'The rent’s coming. I swear it’s coming.'], 'Owes you');
  return of(2, ['The place is good. No complaints, landlord.', `${name} suits me fine.`]);
};

const electionTalk: Signal = m => {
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

const racingTalk: Signal = m => {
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
const changesTalk: Signal = m => {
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

const warTalk: Signal = m => {
  const { sim, kind } = m, x = sim.state.x.war;
  if (x.now) return of(3, kind === 'cop' ? ['Double shifts all week, thanks to this war.'] : kind === 'goon' ? ['Bad week to walk up on us.', 'You looking to get shot at?']
    : kind === 'crew' ? ['We’re in it now, boss. Say where.', 'I’m sleeping with one eye open till this is over.'] : kind === 'owner' ? ['I lock up at seven now, with all this shooting.', 'Customers won’t come out. Not with a war on.'] : ['It’s a war out here. I’m home before dark.', 'I heard shots again last night.'], 'War');
  if (x.over && sim.state.day - x.over.day <= 4 && kind !== 'cop') return of(x.over.outcome === 'won' ? 2 : 1, x.over.outcome === 'won' ? ['Heard you came out on top.', 'So it’s your city now?'] : ['They say it’s over. I’ll believe it in a week.', 'Quiet again. For now.'], undefined, 'war over');
};

/** A law passed or scrapped in the last few days. */
const councilTalk: Signal = m => {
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

/** An hour as it is said out loud. */
const at = (h: number) => (h % 24 === 0 ? 'midnight' : h % 24 === 12 ? 'noon' : clock(h));

/** How their own day goes: when they shut, when they head home, when the shift ends. */
const routine: Signal = m => {
  const { sim, p } = m; if (!p) return; const h = sim.state.hour;
  if (m.kind === 'owner') {
    const b = sim.bizAt(p.lot); if (!b || b.faction === 0) return; const [open, shut] = HOURS[sim.kind(b)]; if (shut - open >= 24) return of(0, ['We never close. I never sleep.']);
    return until(h, shut) <= 2 ? of(1, [`I shut at ${at(shut)}. Buy something or walk me out.`]) : of(0, [`I’m here ${at(open)} to ${at(shut)}. Every day.`]);
  }
  if (m.kind === 'crew') { if (shiftOf(sim, p) === 'all') return; const [, end] = hoursOf(sim, p); return of(0, [`I’m off at ${at(end)}, boss.`]); }
  if (m.kind !== 'street') return; const [from, to] = outHours(p);
  return until(h, to) <= 2 ? of(1, ['I’m about ready to head home.', `Another hour and I’m on my couch.`]) : of(0, [`You’ll find me out here from ${at(from)} or so.`, `I’m usually home by ${at(to)}.`]);
};

/** At their own place, or somewhere they can be hurt. */
const where: Signal = m => {
  const out: Remark[] = [];
  if (m.hurt) out.push(...of(3, m.kind === 'goon' ? ['You’ll pay for this one.'] : ['Look what they did to me. Everything hurts.', 'I think something’s cracked. Don’t touch.'], 'Hurt'));
  if (m.home) out.push(...of(2, (m.p?.rel ?? 0) >= 8 ? ['Come in, shoes off. Mind the cat.', 'You found my place. Sit down a minute.'] : ['You came to my door? Who gave you the address?', 'This is my home. Make it quick.']));
  return out;
};

/** What the neighbors make of the shops round about. */
const neighborsTalk: Signal = m => {
  const { sim } = m; if (m.kind !== 'street' && m.kind !== 'owner') return; const out: Remark[] = [];
  const near = sim.state.biz.filter(b => b.lot < 1000 && b.faction !== 0 && b.status !== 'shut' && b.lot !== m.p?.lot && sim.district(b.lot) === m.district);
  const hit = near.find(b => b.closedUntil > sim.now()), poor = near.find(b => b.till < 150);
  if (hit) out.push(...of(2, [`You see ${sim.lotName(hit.lot)}? Glass all over the sidewalk.`, `Somebody did a number on ${sim.lotName(hit.lot)}.`], undefined, `hit ${hit.lot}`));
  if (poor) out.push(...of(1, [`${sim.lotName(poor.lot)} looks slow lately. I hope they make it.`, `Not a soul in ${sim.lotName(poor.lot)} when I walked by.`], undefined, `poor ${poor.lot}`));
  return out;
};

/** After the police have been through one of your places. */
const raided: Signal = m => {
  if (m.kind !== 'street' && m.kind !== 'crew') return; const { sim } = m, x = sim.state.x;
  const lot = [...Object.entries(x.gambling.dens), ...Object.entries(x.clubs.halls)].find(([, h]) => h.shutUntil > sim.now())?.[0];
  return lot !== undefined && of(2, m.kind === 'crew' ? [`${sim.lotName(Number(lot))} is still dark, boss. That hurts.`] : [`Heard ${sim.lotName(Number(lot))} got shut down. That yours?`], 'Heads up', `dark ${lot}`);
};

/** What your own people would change. */
const gripes: Signal = m => {
  const { sim, p } = m; if (m.kind !== 'crew' || !p) return; const out: Remark[] = [], L = landOf(sim);
  if (shiftOf(sim, p) === 'all' && p.crew !== 'idle') { out.push(...of(2, ['Around the clock, boss. When do I sleep?'])); if (!hasCot(sim, p)) out.push(...of(2, ['A cot in the back would go a long way.'])); }
  if (p.rel < 0) out.push(...of(2, ['You and me need to talk about how I get treated.']));
  if (L.building >= 0 && L.wrecked && L.faults?.some(f => !f.fixed)) out.push(...of(1, ['That building of yours is still falling apart, boss.']));
  return out;
};

/** Late in a club or at the tables, and a few drinks in. */
const drinking: Signal = m => !!m.venue && (m.sim.state.hour >= 23 || m.sim.state.hour < 5) && of(3, ['I’ve had four of these and I love everybody.', 'Buy me one more. I’ll pay you back in compliments.']);

/** The union buyer at the longshoremen’s hall. */
const docks: Signal = m => {
  const H = m.sim.state.x.hall; if (!m.p || m.p.id !== H.who) return;
  return of(3, !H.vouched ? ['The union don’t deal with strangers.'] : H.room > 0 ? ['Bring me the good stuff, by the barrel.', 'I’ve got room for more barrels today.'] : ['We’re full up on barrels today. Come tomorrow.'], 'Union');
};

const election: Signal = m => town([electionTalk(m) || []].flat());

const racing: Signal = m => town([racingTalk(m) || []].flat());

const changes: Signal = m => town([changesTalk(m) || []].flat());

const war: Signal = m => town([warTalk(m) || []].flat());

const council: Signal = m => town([councilTalk(m) || []].flat());

const neighbors: Signal = m => town([neighborsTalk(m) || []].flat());

export const CITY: Signal[] = [tenant, election, party, racing, tables, changes, county, war, council, federal, wages, routine, where, neighbors, raided, gripes, drinking, docks];
