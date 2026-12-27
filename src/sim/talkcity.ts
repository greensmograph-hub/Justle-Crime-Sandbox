import { words } from '../dialogue';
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
  if (t.notice !== undefined) return of(3, words('tenant.notice'), 'Your tenant');
  if (flat.damaged) return of(3, words('tenant.damaged', { flat: name }), 'Your tenant');
  if (pestsAt(m.sim, place)) return of(3, words('tenant.pests', { flat: name }), 'Your tenant');
  if (t.owed > 0) return of(3, words('tenant.owes'), 'Owes you');
  return of(2, words('tenant.content', { flat: name }));
};

const electionTalk: Signal = m => {
  if (m.kind === 'cop' || m.kind === 'goon') return;
  const { sim } = m, pol = sim.state.x.politics, w = pol.wards[m.district], out: Remark[] = [];
  if (running(sim)) {
    out.push(...of(1, dayOf(sim.state.day) === ELECTION.vote ? words('election.day') : words('election.running'), 'News', 'election'));
    if (w && w.field.length > 1) {
      const top = w.field[w.polls.indexOf(Math.max(...w.polls))];
      out.push(...of(1, words('election.polls', { candidate: nameOf(top) }), 'News', 'polls'));
      if (w.back >= 0 && w.posters.length) out.push(...of(2, words('election.backing', { candidate: nameOf(w.field[w.back]) })));
    }
  } else if (w?.loyal) out.push(...of(1, words('election.won', { candidate: nameOf(w.seat) })));
  return out;
};

const party: Signal = m => {
  const p = m.sim.state.x.missions.party; if (!p || !m.p) return;
  const host = m.p.id === p.host, guest = p.guests.includes(m.p.id); if (!host && !guest) return;
  const h = m.sim.state.people[p.host].first, on = partyOn(m.sim), what = PARTIES[p.kind].name.toLowerCase();
  if (on && p.inside) return of(3, host ? words('party.inside.host') : words('party.inside.guest', { host: h, party: what }), 'Party');
  if (host) return of(3, on ? words('party.missing') : p.going ? words('party.coming', { when: partyWhen(m.sim, p) }) : words('party.invite', { party: what, when: partyWhen(m.sim, p) }), 'Invitation');
  return !on && of(2, p.going ? words('party.guest.going', { host: h }) : words('party.guest', { host: h, party: what }), 'Party');
};

const racingTalk: Signal = m => {
  if (!m.p || m.kind === 'cop') return;
  const { sim } = m, x = sim.state.x.racing, meet = x.meet, out: Remark[] = [];
  if (meet && sim.now() < meet.until && meet.from - sim.now() < 12 && wouldKnow(sim, m.p)) out.push(...of(1, x.heard ? words('race.heard', { race: meetText(sim, meet) }) : words('race.rumor'), 'News', 'race'));
  if (x.name >= RACING.told && wouldKnow(sim, m.p)) out.push(...of(2, words('race.known')));
  return out;
};

/** The gambling houses of yours that they play at, or were thrown out of. */
const tables: Signal = m => {
  if (!m.p) return; const G = m.sim.state.x.gambling;
  if ((G.barred[m.p.id] ?? 0) > m.sim.state.day) return of(2, words('tables.barred'));
  const r = G.regulars.find(q => q.who === m.p!.id); if (!r) return;
  return r.up <= -200 ? of(2, words('tables.losing')) : r.up >= 200 ? of(2, words('tables.winning')) : of(1, words('tables.regular'));
};

/** Buildings going up, and places that have gone under. */
const changesTalk: Signal = m => {
  const { sim } = m, out: Remark[] = [];
  const up = sim.state.x.growth.built.some(b => sim.state.day - b.day <= 4 && sim.city.lots.some(l => l.grown && l.block === b.block && sim.district(l.id) === m.district));
  if (up && m.kind !== 'cop') out.push(...of(1, words('built'), 'News', 'built'));
  const gone = sim.state.biz.find(b => b.status === 'shut' && b.lot < 1000 && sim.district(b.lot) === m.district);
  if (gone && civilian(m.kind)) out.push(...of(1, words('shut', { place: sim.lotName(gone.lot) }), undefined, `shut ${gone.lot}`));
  return out;
};

/** Out past the city, where two outfits run things. */
const county: Signal = m => {
  const x = m.sim.state.x.county; if (!x.out || m.kind === 'cop') return;
  const out = of(1, words('county.out'));
  for (const o of Object.keys(OUTFITS) as Outfit[]) {
    const d = x.deals[o];
    if (d.grudge > m.sim.state.day) out.push(...of(3, words('county.sore', { outfit: o }), 'Warning'));
    else if (d.paid >= m.sim.state.day) out.push(...of(2, words('county.paid', { outfit: o })));
  }
  return out;
};

const warTalk: Signal = m => {
  const { sim, kind } = m, x = sim.state.x.war;
  if (x.now) return of(3, kind === 'cop' ? words('war.cop') : kind === 'goon' ? words('war.goon')
    : kind === 'crew' ? words('war.crew') : kind === 'owner' ? words('war.owner') : words('war.street'), 'War');
  if (x.over && sim.state.day - x.over.day <= 4 && kind !== 'cop') return of(x.over.outcome === 'won' ? 2 : 1, x.over.outcome === 'won' ? words('war.won') : words('war.over'), undefined, 'war over');
};

/** A law passed or scrapped in the last few days. */
const councilTalk: Signal = m => {
  const x = m.sim.state.x.laws, out: Remark[] = []; if (m.kind === 'goon') return;
  for (const id of LAW_KEYS) {
    const passed = x.passed[id], day = passed ?? x.repealed[id]; if (day === undefined || m.sim.state.day - day > 4 || (id === 'weed' && law(m.sim).legal.includes('weed'))) continue;
    const name = LAWS[id].name;
    out.push(...of(1, m.kind === 'cop' ? words('council.cop', { change: passed !== undefined ? 'passed' : 'scrapped', law: name }) : words('council', { change: passed !== undefined ? 'passed' : 'scrapped', law: name, now: passed !== undefined ? 'law now' : 'gone' }), 'News', `law ${id}`));
  }
  return out;
};

const federal: Signal = m => {
  const stage = stageOf(m.sim); if (m.kind === 'cop' || m.kind === 'goon') return;
  if (stage >= 4) return of(3, m.kind === 'crew' ? words('federal.warrant.crew') : words('federal.warrant'), 'Heads up');
  if (stage >= 3 && (m.kind === 'crew' || m.p?.job === 'owner' && m.sim.bizAt(m.p.lot)?.faction === 0)) return of(2, words('federal.books'), 'Heads up');
};

/** Whoever is on the payroll can count. */
const wages: Signal = m => m.kind === 'crew' && m.sim.state.dirty < m.sim.payroll() && of(2, words('wages'), 'Heads up', 'wages');

/** An hour as it is said out loud. */
const at = (h: number) => (h % 24 === 0 ? 'midnight' : h % 24 === 12 ? 'noon' : clock(h));

/** How their own day goes: when they shut, when they head home, when the shift ends. */
const routine: Signal = m => {
  const { sim, p } = m; if (!p) return; const h = sim.state.hour;
  if (m.kind === 'owner') {
    const b = sim.bizAt(p.lot); if (!b || b.faction === 0) return; const [open, shut] = HOURS[sim.kind(b)]; if (shut - open >= 24) return of(0, words('routine.always-open'));
    return until(h, shut) <= 2 ? of(1, words('routine.closing', { shut: at(shut) })) : of(0, words('routine.hours', { open: at(open), shut: at(shut) }));
  }
  if (m.kind === 'crew') { if (shiftOf(sim, p) === 'all') return; const [, end] = hoursOf(sim, p); return of(0, words('routine.shift', { shut: at(end) })); }
  if (m.kind !== 'street') return; const [from, to] = outHours(p);
  return until(h, to) <= 2 ? of(1, words('routine.heading-home')) : of(0, words('routine.out', { open: at(from), shut: at(to) }));
};

/** At their own place, or somewhere they can be hurt. */
const where: Signal = m => {
  const out: Remark[] = [];
  if (m.hurt) out.push(...of(3, m.kind === 'goon' ? words('where.hurt.goon') : words('where.hurt'), 'Hurt'));
  if (m.home) out.push(...of(2, (m.p?.rel ?? 0) >= 8 ? words('where.home.friendly') : words('where.home')));
  return out;
};

/** What the neighbors make of the shops round about. */
const neighborsTalk: Signal = m => {
  const { sim } = m; if (m.kind !== 'street' && m.kind !== 'owner') return; const out: Remark[] = [];
  const near = sim.state.biz.filter(b => b.lot < 1000 && b.faction !== 0 && b.status !== 'shut' && b.lot !== m.p?.lot && sim.district(b.lot) === m.district);
  const hit = near.find(b => b.closedUntil > sim.now()), poor = near.find(b => b.till < 150);
  if (hit) out.push(...of(2, words('neighbors.hit', { place: sim.lotName(hit.lot) }), undefined, `hit ${hit.lot}`));
  if (poor) out.push(...of(1, words('neighbors.slow', { place: sim.lotName(poor.lot) }), undefined, `poor ${poor.lot}`));
  return out;
};

/** After the police have been through one of your places. */
const raided: Signal = m => {
  if (m.kind !== 'street' && m.kind !== 'crew') return; const { sim } = m, x = sim.state.x;
  const lot = [...Object.entries(x.gambling.dens), ...Object.entries(x.clubs.halls)].find(([, h]) => h.shutUntil > sim.now())?.[0];
  return lot !== undefined && of(2, m.kind === 'crew' ? words('raided.crew', { place: sim.lotName(Number(lot)) }) : words('raided', { place: sim.lotName(Number(lot)) }), 'Heads up', `dark ${lot}`);
};

/** What your own people would change. */
const gripes: Signal = m => {
  const { sim, p } = m; if (m.kind !== 'crew' || !p) return; const out: Remark[] = [], L = landOf(sim);
  if (shiftOf(sim, p) === 'all' && p.crew !== 'idle') { out.push(...of(2, words('gripes.shift'))); if (!hasCot(sim, p)) out.push(...of(2, words('gripes.cot'))); }
  if (p.rel < 0) out.push(...of(2, words('gripes.treatment')));
  if (L.building >= 0 && L.wrecked && L.faults?.some(f => !f.fixed)) out.push(...of(1, words('gripes.building')));
  return out;
};

/** Late in a club or at the tables, and a few drinks in. */
const drinking: Signal = m => !!m.venue && (m.sim.state.hour >= 23 || m.sim.state.hour < 5) && of(3, words('drinking'));

/** The union buyer at the longshoremen’s hall. */
const docks: Signal = m => {
  const H = m.sim.state.x.hall; if (!m.p || m.p.id !== H.who) return;
  return of(3, !H.vouched ? words('docks.stranger') : H.room > 0 ? words('docks.buying') : words('docks.full'), 'Union');
};

const election: Signal = m => town([electionTalk(m) || []].flat());

const racing: Signal = m => town([racingTalk(m) || []].flat());

const changes: Signal = m => town([changesTalk(m) || []].flat());

const war: Signal = m => town([warTalk(m) || []].flat());

const council: Signal = m => town([councilTalk(m) || []].flat());

const neighbors: Signal = m => town([neighborsTalk(m) || []].flat());

export const CITY: Signal[] = [tenant, election, party, racing, tables, changes, county, war, council, federal, wages, routine, where, neighbors, raided, gripes, drinking, docks];
