import { words } from '../dialogue';
import { galleryAt, myGalleries } from './art';
import { knowsFeds } from './brokers';
import { OUTFITS, type Outfit } from './county';
import { gangFedFile, stageOf } from './feds';
import { retainerActive as financeRetainer } from './finance';
import { flatAt, flatName, landOf, rentalOf } from './landlord';
import { LAWS, law, LAW_KEYS } from './laws';
import { legalRetainerActive } from './legal';
import { ownerTodayLot, ownerVisitingNow, ownersOf } from './owners';
import { PARTIES, partyOn, partyWhen } from './parties';
import { quirksOf, type Quirk } from './persona';
import { dayOf, ELECTION, nameOf, running } from './politics';
import { meetText, RACING, wouldKnow } from './racing';
import { daysLeft as rareDaysLeft } from './rare';
import { pestsAt } from './pests';
import { atPeace, crewAt, crewName } from './rivals';
import { clock, HOURS, hoursOf, outHours, shiftOf, until } from './schedule';
import { weekend } from './shine';
import { seasonOf } from './smuggling';
import { isTied } from './tied';
import { knownCrew, knownGang } from './unlocks';
import { weatherAt } from './weather';
import { hasCot } from './wellbeing';
import type { Gang } from './data';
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

/** Specific ped reactions to recent jobs the player did for (or against) them. */
const recentJobs: Signal = m => {
  const { sim, p } = m;
  if (!p || m.kind === 'cop' || m.kind === 'goon') return;
  const recent = p.memory.filter(mem => sim.state.day - mem.day <= 5);
  if (!recent.length) return;
  const out: Remark[] = [];
  for (const mem of recent.slice(0, 3)) {
    const t = mem.text.toLowerCase();
    if (mem.delta > 0) {
      if (t.includes('dispatched a crew') || t.includes('crew handled a repair')) {
        out.push(...of(3, ['Your crew showed up with tools and knocked that fix right out. That’s a real operation.', 'Sending your own crew to handle my repairs? You’re running a proper outfit now.'], 'Job done'));
      } else if (t.includes('fixed up') || t.includes('repaired their building')) {
        out.push(...of(3, ['Everything’s been running smooth since you fixed it—saved me a real headache.', 'My place hasn’t rattled once since you worked on it. Honest hands are rare around here.'], 'Job done'));
      } else if (t.includes('pest')) {
        out.push(...of(3, ['Haven’t seen a single bug behind the counter since you cleared the place out.', 'Customers stopped squinting at the floorboards after you sprayed. Appreciate it.'], 'Job done'));
      } else if (t.includes('detailed recon')) {
        out.push(...of(3, ['That recon you brought back paid off. Good eye for detail.', 'Appreciate you sizing that place up cleanly—exactly what I needed to know.'], 'Job done'));
      } else if (t.includes('settled') && t.includes('tab')) {
        out.push(...of(2, ['Appreciate you covering that tab without making a scene.'], 'Job done'));
      } else if (t.includes('did a job for them')) {
        out.push(...of(2, ['You come through when you say you will. Always got more work if you need cash.', 'Faster than half the runners in this city. Good doing business with you.'], 'Job done'));
      }
    } else {
      if (t.includes('checking their locks')) {
        out.push(...of(3, ['Still don’t like that I caught you poking around my back door.', 'Keep your eyes off my locks if you’re coming in here.'], 'Suspicious'));
      } else if (t.includes('delivered a warning')) {
        out.push(...of(3, ['I got the message loud and clear. Don’t bring that trouble back here.'], 'Tense'));
      } else if (t.includes('collected a debt') || t.includes('cleared out valuables')) {
        out.push(...of(3, ['You took what you came for. Leave me alone now.'], 'Sore'));
      }
    }
  }
  return out;
};

/** Weather and physical atmosphere. */
const weatherTalk: Signal = m => {
  if (m.kind === 'cop' || m.kind === 'goon') return;
  const w = weatherAt(m.sim.state.seed, m.sim.state.day, m.sim.state.hour);
  if (w.rain >= 0.7) return town(of(1, ['This downpour is drowning half the avenue—nobody’s walking in this.', 'Thunder’s been rattling the shutters all afternoon.']));
  if (w.rain >= 0.25) return town(of(1, ['Rain’s keeping half the foot traffic indoors today.', 'Wet pavement, slow sales—same every time it rains.']));
  if (w.fog >= 0.45) return town(of(1, ['Can barely see across the intersection in this fog.', 'Heavy mist off the water today—good weather for keeping a low profile.']));
};

/** Bank heists, local shop robberies, and hot Sparkle batches. */
const heistAndCrime: Signal = m => {
  const { sim } = m, x = sim.state.x, now = sim.now(), out: Remark[] = [];
  if (m.kind !== 'cop' && x.heist?.manhunt > now) {
    out.push(...town(of(3, ['Did you hear somebody cracked the bank strongroom downtown? Cops are checking every trunk.', 'Half the city’s talking about that bank job—patrols are twitchy everywhere.'], 'News')));
  }
  const robbedLocal = Object.entries(sim.state.robbed).some(([lot, untilT]) => untilT > now && sim.district(Number(lot)) === m.district);
  if (robbedLocal && civilian(m.kind)) {
    out.push(...town(of(2, ['Somebody cleaned out a register right in this neighborhood—everybody’s locking up early.', 'Keep your eyes open around here; a shop down the block just got hit.'], 'Heads up')));
  }
  if (x.sparkle?.hot > 0 && (m.venue === 'club' || (m.kind === 'owner' && ['bar', 'liquor'].includes(sim.kind(sim.bizAt(m.p!.lot)!))))) {
    out.push(...town(of(2, ['Watch those Sparkle inhalers tonight—somebody dropped a heavy batch and a guy collapsed.', 'Word in the clubs is there’s a strong batch of Sparkle going around.'], 'Warning')));
  }
  return out;
};

/** Wholesale shortages, overnight Crypto Coin jolts, and weekend bar surges. */
const economyTalk: Signal = m => {
  const { sim } = m, x = sim.state.x, out: Remark[] = [];
  if (m.kind === 'owner' && x.wholesale?.out?.some(d => d > sim.state.day)) {
    out.push(...town(of(2, ['Wholesale delivery truck never showed—shelves are half empty and everyone’s charging extra.', 'Somebody hit the wholesaler; getting stock in this week is a nightmare.'], 'News')));
  }
  const o = sim.state.online;
  if (o && o.coinWas > 0 && civilian(m.kind)) {
    const swing = (o.coinPrice - o.coinWas) / o.coinWas;
    if (swing <= -0.22) out.push(...town(of(1, ['Guy at the diner lost his shirt when Coin tanked overnight.', 'Everyone downtown who bought Coin is staring at their monitors in silence today.'], 'News')));
    else if (swing >= 0.25) out.push(...town(of(1, ['Coin spiked overnight—half the tech offices downtown are celebrating.', 'Everybody’s suddenly an expert on Coin now that it jumped.'], 'News')));
  }
  if (weekend(sim.state.day) && (m.venue || (m.kind === 'owner' && ['bar', 'liquor', 'diner'].includes(sim.kind(sim.bizAt(m.p!.lot)!))))) {
    out.push(...town(of(1, ['Weekend crowd’s already drinking the taps dry.', 'Friday and Saturday nights keep half these bars in business.'])));
  }
  return out;
};

/** Subtle, non-leaky hints about smuggling seasons and rare ships. */
const portAndSeasons: Signal = m => {
  if (!civilian(m.kind)) return;
  const { sim } = m, kind = sim.city.districts[m.district]?.kind, out: Remark[] = [];
  if (kind === 'industrial' || kind === 'oldtown') {
    const { season } = seasonOf(sim.state.day);
    if (season === 'guns') out.push(...town(of(1, ['Freight yard’s crawling with railway cops moving gear this week.'])));
    else if (season === 'imports') out.push(...town(of(1, ['Freight trains are rolling in heavy this week—customs can’t check half of it.'])));
    else out.push(...town(of(1, ['Empty boxcars heading out of the station all week—good time to ship goods out.'])));
  }
  if (rareDaysLeft(sim.state.day) === 3) {
    out.push(...town(of(1, ['Fresh container ship just tied up at the pier—hear some rare imports came off it.'], 'News')));
  }
  return out;
};

/** Player reputation, landlord rounds hints, art gallery buzz, and clean/dirty polish. */
const reputationTalk: Signal = m => {
  const { sim, p } = m, out: Remark[] = [];
  if (!civilian(m.kind)) return;
  // Tenant organically hints when their Property Owner is making rounds on their building today.
  if (m.kind === 'owner' && p && ownerVisitingNow(sim)) {
    const landlord = ownersOf(sim)?.list.find(o => ownerTodayLot(sim, o) === p.lot);
    if (landlord) {
      out.push(...of(2, ['My landlord’s making rounds outside the building today—better keep the counter tidy.', 'Property owner stopped by the block today checking up on the leases.'], 'Heads up'));
    }
  }
  if ((sim.state.stats.jobs ?? 0) >= 5 && m.kind === 'owner') {
    out.push(...town(of(1, ['Heard you’re the one actually fixing boilers and handling errands around here—rare to see reliable hands.'])));
  }
  const owned = sim.owned().filter(b => b.lot !== sim.city.home);
  if (owned.length >= 3) {
    out.push(...town(of(1, ['Word is half the storefronts on this side of town answer to you now.', 'You’ve been buying up real estate fast—people are starting to notice.'])));
  }
  const galleries = myGalleries(sim).filter(l => galleryAt(sim, l).pieces.length > 0);
  if (galleries.length && sim.city.districts[m.district]?.kind === 'downtown') {
    out.push(...town(of(1, ['People are actually lining up for that art gallery you’re running downtown.'], 'News')));
  }
  if (financeRetainer(sim, 'banker') || legalRetainerActive(sim, 'white_shoe')) {
    if (sim.city.districts[m.district]?.kind === 'downtown') {
      out.push(...town(of(1, ['Downtown partners speak well of you—clean paperwork goes a long way up here.'])));
    }
  }
  return out;
};

/** Ped reactions to recent sales, buying, exclusive deals, and product quality. */
const tradeReactions: Signal = m => {
  const { sim, p } = m;
  if (!p || m.kind === 'cop' || m.kind === 'goon') return;
  const out: Remark[] = [];
  if (m.kind === 'owner' && isTied(sim, p.lot)) {
    out.push(...of(2, ['I’m turning other suppliers away for you—keep my shelves stocked.', 'Exclusive deal’s holding steady. Customers are asking for your stuff.'], 'Exclusive'));
  }
  const recent = p.memory.filter(mem => sim.state.day - mem.day <= 4);
  for (const mem of recent.slice(0, 3)) {
    const t = mem.text.toLowerCase();
    if (t.includes('rough')) {
      out.push(...of(3, ['Half my regulars complained about that rough liquor—pour off the first jar next time!', 'That last batch tasted like paint thinner. Clean it up before bringing more.'], 'Complaint'));
    } else if (mem.delta > 0 && (t.includes('sold') || t.includes('bought') || t.includes('hotel order') || t.includes('barrel') || t.includes('exclusive'))) {
      out.push(...of(2, ['That last batch moved off the shelf before sunset—bring more when you can.', 'Regulars keep asking where I got that last run. Keep my counter supplied.'], 'Trade'));
    }
  }
  if (m.kind === 'street' && (sim.state.stats.sales ?? 0) >= 8 && p.rel >= 6) {
    out.push(...town(of(1, ['Word on the block is you’ve got the cleanest product moving right now.', 'Everybody’s talking about the stuff you’ve been supplying around here.'])));
  }
  return out;
};

/** Fog-of-war-safe gang & corner crew chatter (never names undiscovered gangs or crews). */
const gangAndCrewTalk: Signal = m => {
  const { sim } = m;
  if (m.kind === 'cop' || m.kind === 'goon') return;
  const out: Remark[] = [];
  if (m.corner !== undefined) {
    const ctrl = sim.control(m.corner);
    if (ctrl > 0) {
      const g = ctrl as Gang;
      if (knownGang(sim, g)) {
        const name = sim.factionName(g);
        if (atPeace(sim, g)) {
          out.push(...town(of(1, [`Heard you and the ${name} worked out an understanding—keeps the shooting down.`])));
        } else {
          out.push(...town(of(1, [`The ${name} have been leaning hard on the shops along this street.`, `Careful on this block—${name} lookouts watch every doorway.`])));
        }
        if (knowsFeds(sim) && gangFedFile(sim, g) >= 50) {
          out.push(...town(of(2, [`Word is federal agents are building a heavy case on the ${name}.`], 'Heads up')));
        }
      } else {
        // Fog-of-war safe: hints at gang presence without leaking the gang's name!
        out.push(...town(of(1, ['Somebody’s running muscle on this block—nobody’s saying their name out loud.', 'Seen tough guys collecting envelopes up the avenue, don’t know which outfit.'])));
      }
    } else {
      const crew = crewAt(sim, m.corner);
      if (crew && crew.state === 'here' && !crew.hustle) {
        if (knownCrew(sim, crew.corner)) {
          const cName = crewName(sim, crew);
          const backed = sim.state.x.rise?.crews?.[crew.corner]?.standing === 'with';
          out.push(...town(of(1, backed
            ? [`${cName} have been keeping this corner steady since you started backing them.`]
            : [`${cName} have been holding this corner all week—not tied to the big outfits.`])));
        } else {
          out.push(...town(of(1, ['Some independent street crew’s been holding this corner all week.', 'Small crew hanging on the corner lately—keeping to themselves so far.'])));
        }
      }
    }
  }
  return out;
};

/** Misc personality-tag banter so each ped's traits shine through in casual conversation. */
const QUIRK_MISC: Record<Quirk, string[]> = {
  greedy: ['Everybody’s got their hand out in this city—I just charge what things are worth.', 'Cash talks, favors walk. Simple math.'],
  generous: ['If a neighbor’s short a few bucks, I let it slide till Friday.', 'Goodwill comes back around twice as strong on this street.'],
  brave: ['Let the tough guys talk—nobody’s running me off my own block.', 'You back down once in this town and everybody notices.'],
  timid: ['I lock the deadbolt before dark and mind my own business.', 'I don’t look twice at anything that isn’t mine. Safer that way.'],
  hothead: ['One more guy blocks my doorway and I’m losing my mind today.', 'Half the people on this avenue have no patience and less sense.'],
  calm: ['People rush around this city like it’s on fire. Take a breath, it all sorts itself out.', 'Stay level-headed and you’ll outlast every loudmouth on the block.'],
  crooked: ['Rules are for people who don’t know who to grease.', 'Everything in this city has a back door if you know where to knock.'],
  upright: ['An honest day’s work lets you sleep at night—no sirens in your dreams.', 'Keep your books clean and you never have to look over your shoulder.'],
  discreet: ['I see plenty from this spot, and I repeat none of it.', 'Quiet ears last longest in this neighborhood.'],
  loudmouth: ['Wait till I tell you what I heard down at the corner—you didn’t hear it from me, though!', 'Nothing stays a secret for twenty minutes on this avenue.'],
  loyal: ['You look out for me once, I’ve got your back for good.', 'Loyalty’s worth more than cash when things get rough.'],
  grudge: ['I forgive slow and I forget never.', 'Cross me once and I’ll still remember it next winter.'],
  grafter: ['Up at six, home at ten—that’s how you build something real.', 'Idle hands don’t pay the lease around here.'],
  idler: ['Why break a sweat today when tomorrow’s got twenty-four fresh hours?', 'Take it easy—the city’ll still be here after lunch.'],
};

const personaQuirkTalk: Signal = m => {
  if (!m.p || m.kind === 'cop' || m.kind === 'goon') return;
  return quirksOf(m.p).flatMap(q => of(0, QUIRK_MISC[q]));
};

export const CITY: Signal[] = [tenant, recentJobs, tradeReactions, gangAndCrewTalk, weatherTalk, heistAndCrime, economyTalk, portAndSeasons, reputationTalk, personaQuirkTalk, election, party, racing, tables, changes, county, war, council, federal, wages, routine, where, neighbors, raided, gripes, drinking, docks];
