import { money } from '../core/money';
import { ARRIVAL_CONF, ARRIVAL_KINDS, arrivalContact, arrivalDaysLeft, arrivalHereToday } from './arrivals';
import { CARTELS, accountOf, type CartelId } from './cartel';
import { hasLobbyLookout, vipGuestBuff } from './concierge';
import { sleuths } from './detective';
import { FINANCE_CONF, contactOf as financeContact, type FinanceRole } from './finance';
import { LAWYER_CONF, LAWYER_ROLES, lawyerContact } from './legal';
import { ownersOf } from './owners';
import { partyName, partyWhen } from './parties';
import { ELECTION, dayOf, phase as electionPhase, wards } from './politics';
import { officers } from './precinct';
import { queue as landlordQueue } from './repairs';
import { SCHEMES } from './schemes';
import type { Person, Sim } from './sim';
import { unitName } from './storage';
import { daysLeft as tiedDaysLeft, tiedLots } from './tied';
import { fading } from './trust';

export type AlertTone = 'bad' | 'goal' | 'bank' | 'cash' | 'you';

export interface SimAlert {
  emoji: string;
  head: string;
  why: string;
  tone: AlertTone;
  /** Owned property lot this alert relates to, if any. */
  place?: number;
  /** Phone tab to jump to on click (e.g., 'Feds', 'Rivals', 'Smuggling', 'Scores', 'Jobs', 'People', 'Empire', 'City Hall', 'Police', 'Building'). */
  tab?: string;
  /** Optional map lot to mark when clicked. */
  markLot?: number;
}

export const ALERT_PRIORITY: Record<AlertTone, number> = {
  bad: 0,
  goal: 1,
  bank: 2,
  cash: 3,
  you: 4,
};

const hrs = (h: number) => `${Math.max(1, Math.ceil(h))}h`;

/**
 * Computes all live, actionable simulation alerts from current state.
 * Purely live-derived (never accumulates over time) and strictly respects fog of war
 * (only surfaces threats, deadlines, and contacts the player already owns, started, or met).
 */
export function collectSimAlerts(sim: Sim): SimAlert[] {
  const s = sim.state, x = s.x, now = sim.now(), day = s.day;
  const out: SimAlert[] = [];

  // 1. Incoming gang raid
  if (s.raid) {
    out.push({
      emoji: '🔥',
      head: `${sim.factionName(s.raid.gang)} are coming`,
      why: 'Raid on the way',
      tone: 'bad',
      place: s.raid.biz,
    });
  }

  // 2. Federal indictment & incoming search warrants
  if (x.feds?.indicted) {
    out.push({
      emoji: '⚖',
      head: 'Federal warrant for your arrest',
      why: 'Pay a lawyer or get the warrant thrown out',
      tone: 'bad',
      tab: 'Feds',
    });
  }
  if (x.feds?.search) {
    out.push({
      emoji: '🚨',
      head: `Federal search warrant: ${sim.lotName(x.feds.search.lot)}`,
      why: `Agents arriving in ${hrs(x.feds.search.eta - now)} — clear contraband`,
      tone: 'bad',
      place: x.feds.search.lot,
      tab: 'Feds',
    });
  }

  // 3. Active Detective pressure, visits & arrest warrants
  if (x.detective) {
    if (x.detective.collar > 0) {
      out.push({
        emoji: '🚔',
        head: 'Detective warrant out for you',
        why: 'Officers on the street are looking to collar you',
        tone: 'bad',
        tab: 'Police',
      });
    }
    for (const d of sleuths(sim)) {
      if (d.visit && d.visit.until > now) {
        out.push({
          emoji: '🕵',
          head: `Detective ${d.last} wants a word`,
          why: `Waiting outside ${sim.lotName(d.visit.lot)} (${hrs(d.visit.until - now)} left)`,
          tone: d.visit.why === 'warn' ? 'bad' : 'goal',
          markLot: d.visit.lot,
          tab: 'Police',
        });
      } else if (d.stage >= 1 && d.move) {
        out.push({
          emoji: '🕵',
          head: `Detective ${d.last} is pressing you`,
          why: d.move.kind === 'price' ? `Wants ${money(d.move.price)} (${hrs(d.move.until - now)} left)` : `Active investigation (${hrs(d.move.until - now)} left)`,
          tone: 'bad',
          tab: 'Police',
        });
      }
    }
  }

  // 4. Financial specialists: loans (defaulted / due soon), shell washes, retainers
  if (x.finance) {
    for (const loan of x.finance.loans) {
      const label = FINANCE_CONF[loan.role].label;
      if (loan.defaulted) {
        out.push({
          emoji: '💸',
          head: `${label} loan defaulted`,
          why: `${money(loan.owed)} overdue — standing & credit penalized`,
          tone: 'bad',
          tab: 'People',
          markLot: financeContact(sim, loan.role)?.lot,
        });
      } else if (loan.dueDay - day <= 2) {
        const left = Math.max(0, loan.dueDay - day);
        out.push({
          emoji: '🏦',
          head: `${label} loan due ${left === 0 ? 'today' : `in ${left}d`}`,
          why: `Repay ${money(loan.owed)} before day ${loan.dueDay}`,
          tone: left === 0 ? 'goal' : 'bank',
          tab: 'People',
          markLot: financeContact(sim, loan.role)?.lot,
        });
      }
    }
    for (const w of x.finance.washes) {
      if (w.dueDay <= day + 1) {
        out.push({
          emoji: '💵',
          head: `Shell invoice clearing ${w.dueDay <= day ? 'today' : 'tomorrow'}`,
          why: `${money(w.net)} landing in your clean bank`,
          tone: 'cash',
          tab: 'People',
        });
      }
    }
    for (const role of ['banker', 'accountant'] as FinanceRole[]) {
      const c = financeContact(sim, role);
      if (c?.known && c.retainerUntil !== undefined && c.retainerUntil >= day && c.retainerUntil <= day + 1) {
        out.push({
          emoji: '📋',
          head: `${FINANCE_CONF[role].label} retainer expiring`,
          why: c.retainerUntil === day ? 'Ends today' : 'Ends tomorrow',
          tone: 'bank',
          tab: 'People',
          markLot: c.lot,
        });
      }
    }
  }

  // 5. Legal retainers expiring
  if (x.legal) {
    for (const role of LAWYER_ROLES) {
      const c = lawyerContact(sim, role);
      if (c?.known && c.retainerUntil !== undefined && c.retainerUntil >= day && c.retainerUntil <= day + 1) {
        out.push({
          emoji: '⚖',
          head: `${LAWYER_CONF[role].label} retainer expiring`,
          why: c.retainerUntil === day ? 'Ends today' : 'Ends tomorrow',
          tone: 'bank',
          tab: 'People',
          markLot: c.lot,
        });
      }
    }
  }

  // 6. Cartel debts, favors & waiting pickups
  if (x.cartel) {
    for (const id of ['brick', 'sparkle'] as CartelId[]) {
      const acc = accountOf(sim, id), spec = CARTELS[id];
      if (acc.debt) {
        const left = acc.debt.by - now;
        out.push({
          emoji: '💰',
          head: `${spec.goods} debt owed`,
          why: left <= 0 ? `${money(acc.debt.amount)} overdue!` : `${money(acc.debt.amount)} due in ${hrs(left)}`,
          tone: left <= 24 ? 'bad' : 'goal',
          tab: 'Empire',
        });
      }
      if (acc.favor && !acc.favor.taken && acc.favor.until > now) {
        out.push({
          emoji: '🤝',
          head: `${spec.who} asked a favor`,
          why: `Answer within ${hrs(acc.favor.until - now)}`,
          tone: 'goal',
          tab: 'Empire',
        });
      }
      const ready = (acc.ship ?? []).filter(q => q.n > 0);
      if (ready.length) {
        const total = ready.reduce((n, q) => n + q.n, 0);
        out.push({
          emoji: '📦',
          head: `${total} ${spec.goods.toLowerCase()} waiting for pickup`,
          why: 'Collect before it’s cleared',
          tone: 'goal',
          tab: 'Empire',
        });
      }
    }
  }

  // 7. Hacking break-ins, Online power cut & Render gig deadlines
  if (x.hacking?.unseen) {
    for (const [pcId, text] of Object.entries(x.hacking.unseen)) {
      const pc = s.furn.find(f => f.id === Number(pcId));
      out.push({
        emoji: '💻',
        head: pc ? `Computer hacked at ${sim.lotName(pc.lot)}` : 'Computer hacked',
        why: text,
        tone: 'bad',
        place: pc?.lot,
      });
    }
  }
  if (s.online?.dark) {
    out.push({
      emoji: '⚡',
      head: 'Power cut off on rigs & nodes',
      why: 'Not enough funds to cover power bill',
      tone: 'bad',
      tab: 'Empire',
    });
  }
  for (const g of s.online?.gigs ?? []) {
    if (g.taken && g.left > 0 && g.due - now <= 12) {
      out.push({
        emoji: '🖥',
        head: `Render gig due: ${g.client}`,
        why: `${Math.ceil(g.left)} frames left · ${hrs(g.due - now)} remaining`,
        tone: g.due - now <= 4 ? 'bad' : 'goal',
        tab: 'Jobs',
      });
    }
  }

  // 8. Fronts in the red & Sparkle unpaid coolant
  if (x.fronts) {
    for (const [lotStr, f] of Object.entries(x.fronts.fronts)) {
      const lot = Number(lotStr);
      const till = x.fronts.tills[lot] ?? 0;
      if (f.red > 0 || till < 0) {
        out.push({
          emoji: '📉',
          head: `Front in the red: ${sim.lotName(lot)}`,
          why: till < 0 ? `Short ${money(-till)} — will close if neglected` : `Short ${f.red} day(s) in a row`,
          tone: 'bad',
          place: lot,
        });
      }
    }
  }
  for (const lot of x.sparkle?.unpaid ?? []) {
    out.push({
      emoji: '❄',
      head: `Sparkle coolant unpaid: ${sim.lotName(lot)}`,
      why: 'Crystal tanks running warm at half yield',
      tone: 'bad',
      place: lot,
    });
  }

  // 9. Owned apartment building landlord repairs
  if (x.landlord && x.landlord.building >= 0) {
    const todo = landlordQueue(sim).length;
    if (todo > 0) {
      out.push({
        emoji: '🔧',
        head: `Your building needs ${todo} ${todo === 1 ? 'repair' : 'repairs'}`,
        why: 'Tenants are waiting on maintenance',
        tone: 'bank',
        tab: 'Building',
      });
    }
  }

  // 10. Corner crew live score calls & Captain schemes waiting
  for (const run of x.scores?.runs ?? []) {
    if (run.stage === 'call') {
      out.push({
        emoji: '📞',
        head: `Crew ringing from ${sim.lotName(run.score.lot)}`,
        why: 'Waiting for your call on the score!',
        tone: 'goal',
        tab: 'Scores',
      });
    }
  }
  if (x.schemes?.run?.asks) {
    const run = x.schemes.run, cap = s.people[run.who];
    out.push({
      emoji: '🗂',
      head: `${cap?.first ?? 'Captain'} waiting on ${SCHEMES[run.id].name}`,
      why: `Step ${run.step + 1} needs your decision`,
      tone: 'goal',
      tab: 'Empire',
    });
  }

  // 11. Smuggling shipments landed
  for (const ship of x.smuggling?.ships ?? []) {
    if (ship.until && ship.until > now && ship.crates.length) {
      out.push({
        emoji: '🚢',
        head: `${ship.via === 'sea' ? 'Dock' : 'Rail'} shipment landed`,
        why: `${ship.n} crates waiting (${hrs(ship.until - now)} before cleared)`,
        tone: ship.until - now <= 4 ? 'bad' : 'goal',
        tab: 'Smuggling',
      });
    }
  }

  // 12. Storage auctions, won unit deadlines, late rent & inquiries
  if (x.storage) {
    for (const a of x.storage.asks) {
      if (a.told) {
        out.push({
          emoji: a.by === 'police' ? '🚔' : '📦',
          head: `${a.who} asking about ${unitName(sim, a.place)}`,
          why: `Asking about ${a.thing.name.toLowerCase()}`,
          tone: a.by === 'police' ? 'bad' : 'goal',
          tab: 'Empire',
        });
      }
    }
    for (const [placeStr, r] of Object.entries(x.storage.rented)) {
      if (r.late) {
        out.push({
          emoji: '🔒',
          head: `Storage rent late: ${unitName(sim, Number(placeStr))}`,
          why: 'Unit locked — pay before it goes to auction',
          tone: 'bad',
          tab: 'Empire',
        });
      }
    }
    for (const w of x.storage.won) {
      if (w.until - now <= 24) {
        out.push({
          emoji: '📦',
          head: `Clear ${unitName(sim, w.place)}`,
          why: `${hrs(w.until - now)} left to empty won unit`,
          tone: w.until - now <= 6 ? 'bad' : 'goal',
          tab: 'Empire',
        });
      }
    }
    const knowsStorage = (x.storage.keeper >= 0 && !!s.people[x.storage.keeper]?.met)
      || Object.keys(x.storage.rented).length > 0
      || x.storage.won.length > 0;
    if (knowsStorage && x.storage.sale && x.storage.sale.day <= day + 1) {
      out.push({
        emoji: '🔨',
        head: `Storage auction ${x.storage.sale.day <= day ? 'today' : 'tomorrow'}`,
        why: `${x.storage.sale.units.filter(u => u.state === 'open').length} unit(s) open for bidding`,
        tone: 'goal',
        tab: 'Empire',
      });
    }
  }

  // 13. Hotel standing orders due soon
  for (const h of x.missions?.hotels ?? []) {
    if (h.deal && h.deal.got < h.deal.n && h.deal.due - now <= 24) {
      out.push({
        emoji: '🏨',
        head: `Hotel order due: ${sim.lotName(h.lot)}`,
        why: `${h.deal.got}/${h.deal.n} delivered · ${hrs(h.deal.due - now)} left`,
        tone: h.deal.due - now <= 6 ? 'bad' : 'goal',
        markLot: h.lot,
        tab: 'People',
      });
    }
  }

  // 14. Accepted ped jobs / fixer-uppers due soon
  for (const j of s.jobs) {
    if (!j.done && j.due - now <= 8) {
      out.push({
        emoji: '⏱',
        head: `Job due soon: ${sim.lotName(j.target)}`,
        why: `${hrs(j.due - now)} left · ${money(j.pay)}`,
        tone: j.due - now <= 2 ? 'bad' : 'goal',
        tab: 'Jobs',
      });
    }
  }

  // 15. Rival gang feelers & scheduled sit-downs
  for (const f of x.outreach?.feelers ?? []) {
    if (f.until > now) {
      out.push({
        emoji: '🤝',
        head: `${sim.factionName(f.gang)} want to talk`,
        why: `Answer within ${hrs(f.until - now)}`,
        tone: 'goal',
        tab: 'Rivals',
      });
    }
  }
  if (x.rivals?.talk) {
    out.push({
      emoji: '🪑',
      head: `Sit-down with ${sim.factionName(x.rivals.talk.gang)}`,
      why: `Scheduled at ${sim.lotName(x.rivals.talk.place)}`,
      tone: 'goal',
      markLot: x.rivals.talk.place,
      tab: 'Rivals',
    });
  }

  // 16. Party / evening out tonight (only if player RSVP'd)
  const party = x.missions?.party;
  if (party?.going && party.at - now <= 12 && now < party.at + 4) {
    out.push({
      emoji: '🥂',
      head: partyName(sim, party),
      why: `${partyWhen(sim, party)} at ${sim.lotName(party.place)}`,
      tone: 'goal',
      markLot: party.place,
    });
  }

  // 17. Election vote / rally today (only if backing a candidate)
  if (x.politics?.wards?.length) {
    const pPhase = electionPhase(sim), dCycle = dayOf(day);
    const backedWards = wards(sim).filter(w => w.back >= 0);
    if (backedWards.length) {
      if (pPhase === 'vote' || dCycle === ELECTION.vote) {
        out.push({
          emoji: '🗳',
          head: 'Election Day — votes counted at 8 PM',
          why: `Backing ${backedWards.length} ward candidate(s)`,
          tone: 'goal',
          tab: 'City Hall',
        });
      } else if (backedWards.some(w => w.rally === day)) {
        out.push({
          emoji: '📣',
          head: 'Campaign rally tonight at 7 PM',
          why: 'Show up and shake hands to swing the ward',
          tone: 'goal',
          tab: 'City Hall',
        });
      }
    }
  }

  // 18. Precinct sergeant deals expiring (within 24h)
  for (let d = 0; d < sim.city.districts.length; d++) {
    const off = officers(sim)[d];
    if (off && off.until > now && off.until - now <= 24) {
      out.push({
        emoji: '👮',
        head: `${sim.city.districts[d].name} precinct deal expiring`,
        why: `${off.first} ${off.last} — runs out in ${hrs(off.until - now)}`,
        tone: 'bank',
        tab: 'Police',
      });
    }
  }

  // 19. Exclusive shop deals (`tied`) expiring
  for (const lot of tiedLots(sim)) {
    const left = tiedDaysLeft(sim, lot);
    if (left <= 2) {
      out.push({
        emoji: '🏷',
        head: `Exclusive deal expiring: ${sim.lotName(lot)}`,
        why: left <= 1 ? 'Expires within 1 day — renew soon' : `Expires in ${left} days`,
        tone: 'bank',
        markLot: lot,
        tab: 'Empire',
      });
    }
  }

  // 20. County outfit dues expiring (only if currently paid)
  if (x.county?.deals) {
    for (const [k, d] of Object.entries(x.county.deals)) {
      if (d.paid >= day && d.paid <= day + 1) {
        out.push({
          emoji: '🏍',
          head: `County ${k === 'bikers' ? 'Biker' : 'Family'} dues expiring`,
          why: d.paid === day ? 'Expires today' : 'Expires tomorrow',
          tone: 'bank',
          tab: 'World',
        });
      }
    }
  }

  // 21. Car new papers ready at your garage
  for (const r of x.carwork?.rework ?? []) {
    if (r.until <= now) {
      out.push({
        emoji: '🚗',
        head: `Car papers ready: ${sim.lotName(r.lot)}`,
        why: 'New identity & plates finished — ready for pickup',
        tone: 'cash',
        place: r.lot,
      });
    }
  }

  // 22. Known Airport Arrivals contacts (Stone Contact / Arms Contact) currently in town
  if (sim.city.country?.airport) {
    for (const kind of ARRIVAL_KINDS) {
      const c = arrivalContact(sim, kind);
      if (c.known && arrivalHereToday(sim, kind)) {
        const left = arrivalDaysLeft(day, kind);
        out.push({
          emoji: kind === 'stone' ? '💎' : '🔫',
          head: `${c.name} (${ARRIVAL_CONF[kind].label}) in town`,
          why: `At County Airfield Arrivals · ${left} ${left === 1 ? 'day' : 'days'} left (8 AM–10 PM)`,
          tone: 'goal',
          tab: 'People',
        });
      }
    }
  }

  // 22b. Concierge Lobby Lookout early warning & active VIP guest referral
  if (hasLobbyLookout(sim)) {
    const snooping = sleuths(sim).some(d => d.lean >= 35) || (x.feds?.known && x.feds.file >= 25);
    if (snooping) {
      out.push({
        emoji: '🛎',
        head: 'Lobby Lookout: investigators asking around',
        why: 'Your concierge contact heard plainclothes types asking about you',
        tone: 'bank',
        tab: x.feds?.known && x.feds.file >= 25 ? 'Feds' : 'Police',
      });
    }
  }
  const vip = vipGuestBuff(sim);
  if (vip) {
    out.push({
      emoji: '🥂',
      head: `Hotel VIP guests at ${sim.lotName(vip.lot)}`,
      why: `+15% club/den draw & income · ${vip.daysLeft} ${vip.daysLeft === 1 ? 'day' : 'days'} left`,
      tone: 'cash',
      place: vip.lot,
    });
  }

  // 23. Key met specialist trust cooling off (max 2 cards so it never spams)
  const keyPeople: Person[] = [];
  for (const o of ownersOf(sim)?.list ?? []) {
    const p = s.people[o.who];
    if (p?.met && p.rel >= 10) keyPeople.push(p);
  }
  for (const role of ['banker', 'accountant'] as FinanceRole[]) {
    const c = financeContact(sim, role);
    const p = c?.known ? s.people[c.who] : undefined;
    if (p?.met && p.rel >= 10) keyPeople.push(p);
  }
  for (const role of LAWYER_ROLES) {
    const c = lawyerContact(sim, role);
    const p = c?.known ? s.people[c.who] : undefined;
    if (p?.met && p.rel >= 10) keyPeople.push(p);
  }
  let coolingCount = 0;
  for (const p of keyPeople) {
    if (coolingCount >= 2) break;
    if (p.memory.some(m => m.delta > 0 && fading(sim, p, m))) {
      coolingCount++;
      out.push({
        emoji: '💬',
        head: `${sim.name(p)} hasn’t heard from you`,
        why: `Trust (${p.rel}) is starting to fade — stop by to catch up`,
        tone: 'you',
        tab: 'People',
      });
    }
  }

  return out;
}
