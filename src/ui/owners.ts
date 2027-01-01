import { money } from '../core/money';
import type { Game } from '../game/game';
import { REPAIR_NAMES } from '../game/handyRules';
import { fixSpotHint } from '../game/owners';
import { meet } from '../sim/needs';
import {
  HANDY_TOOLS,
  OWNER_PERSONAS,
  TOOL_KEYS,
  bridgeNeed,
  buyTool,
  hasTool,
  ownerByPerson,
  ownerChat,
  ownerGate,
  ownerGift,
  ownerReferralFor,
  ownerTodayLot,
  ownersOf,
  personaOf,
  referToOwner,
  repairCrewBusy,
  sendRepairCrew,
  severityLabel,
  takeOwnerWork,
  useOwnerBridge,
  workFromOwner,
  type BridgeKind,
  type PropertyOwner,
} from '../sim/owners';
import type { Job, Person } from '../sim/sim';
import { memoryText } from '../sim/trust';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import { financeReferralRows } from './finance';
import { legalReferralRows } from './legal';
import { bulkReferralRows } from './bulkbuyers';
import { specialistSideJobRows } from './sidejobs';
import type { Action, Panel, Row, View } from './panel';

const signed = (n: number) => (n > 0 ? '+' : '') + n;
const mark = (g: Game, lot: number, label?: string) => {
  const q = lotPoint(g.city.lots[lotOf(lot)], 0);
  g.waypoint = { x: q.x, z: q.z, label: label ?? g.sim.lotName(lot) };
};

const BRIDGE_LABELS: Record<BridgeKind, { label: (o: PropertyOwner) => string; note: (o: PropertyOwner) => string }> = {
  counterfeit: {
    label: () => 'Ask about counterfeiting supplies & plates',
    note: () => 'Vouches into Wholesale (ink/paper/cards/tees) & local Print Shop (+8 trust)',
  },
  docks: {
    label: () => 'Ask for a Longshoremen’s Hall & dock intro',
    note: () => 'Vouches you into Longshoremen’s Hall & warms up the dockmaster (+6 trust)',
  },
  hustle: {
    label: o => (personaOf(o) === 'developer' ? 'Ask about tech hackers & the Gaming Den' : 'Ask about forgers at the Gaming Den'),
    note: o => (personaOf(o) === 'developer' ? 'Unlocks Black-Hat Hacker Broker & connects to nullpigeon / dialtone (+8 trust)' : 'Connects you to paperjam Forgers at the Gaming Den (+8 trust)'),
  },
  jeweler: {
    label: () => 'Ask for a downtown jeweler introduction',
    note: () => '+12 trust with a Jewelry store (full-price gold bars & Stone setting)',
  },
  county: {
    label: o => (personaOf(o) === 'old_money' ? 'Ask about county estates & the Sheriff' : 'Ask about County Bikers'),
    note: o => (personaOf(o) === 'old_money' ? 'County Sheriff +8 trust (toward local) & 5 days goodwill with Bootlegging Family' : 'Clears County Biker grudge & covers 5 days of dues'),
  },
  old_money_intro: {
    label: () => 'Ask for a formal introduction to Old Money',
    note: o => (personaOf(o) === 'developer' ? 'Unlocks Old-money billionaire velvet rope (+6 trust · needs $5k clean bank)' : 'Writes a formal introduction unlocking Old-money billionaire (+6 trust)'),
  },
  property: {
    label: o => (personaOf(o) === 'old_money' ? 'Ask about private estate foreclosures' : personaOf(o) === 'neighborhood' ? 'Ask to vouch for you on the block' : 'Ask about off-market property or tenant deals'),
    note: o => (personaOf(o) === 'old_money' ? '30% off-market buyout discount on a prime property (4 days)' : personaOf(o) === 'neighborhood' ? '+5 trust with every shopkeeper in their buildings' : '18% off-market unit tip or +10 trust tenant vouch'),
  },
  hotel: {
    label: () => 'Ask for an uptown hotel manager introduction',
    note: o => `+${personaOf(o) === 'old_money' ? 12 : 10} trust with a hotel manager for standing orders`,
  },
  politics: {
    label: o => (personaOf(o) === 'old_money' ? 'Ask to pull strings at City Hall' : personaOf(o) === 'neighborhood' ? 'Ask for grassroots ward backing' : 'Ask about local ward politics'),
    note: o => (personaOf(o) === 'old_money' ? '+4 Council Influence, citywide polls & +9% candidate push' : personaOf(o) === 'neighborhood' ? 'Backs people-first candidates (+8%, refuses crooked/connected)' : 'Unlocks private ward polling & +8% support for your candidate'),
  },
  broker: {
    label: o => (personaOf(o) === 'old_money' ? 'Ask for a Tier 3 High-Roller Broker intro' : 'Ask for a discreet broker introduction'),
    note: o => (personaOf(o) === 'old_money' ? 'Direct intro to the Tier 3 Supper Club Broker' : personaOf(o) === 'slumlord' ? 'Intro to Tier 1 Street Broker (or Tier 2 at 24+ trust)' : 'Direct intro to the Tier 2 City Broker (upstairs office)'),
  },
  backchannel: {
    label: o => (personaOf(o) === 'neighborhood' ? 'Ask for a clean character reference' : 'Ask to pull a quiet string'),
    note: o => (personaOf(o) === 'slumlord' ? 'Quiet intro to the district precinct sergeant (+10 trust)' : personaOf(o) === 'neighborhood' ? 'Cools heat (-14), eases detective interest (-12) & County Sheriff +6' : 'Cools district heat (-12) via business association'),
  },
};

/** Reusable inbound referral rows for specialist peds (hidden until player has earned enough trust — no fog-of-war leak). */
export function ownerReferralRows(g: Game, p: Person): Row[] {
  const { sim } = g;
  const spec = ownerReferralFor(sim, p);
  if (!spec || p.rel < spec.needTrust) return [];
  return [
    { h: 'Landlord network', tone: 'bank' },
    {
      label: spec.label,
      note: spec.note,
      run: () => {
        const res = referToOwner(sim, p);
        if (res.ok && res.markLot !== undefined) mark(g, res.markLot, res.markLabel);
        return res;
      },
    },
  ];
}

function dispatchRows(g: Game, j: Job): Row[] {
  const { sim } = g;
  const busyId = repairCrewBusy(sim, j.id);
  if (busyId !== undefined) {
    const who = sim.state.people[+busyId];
    return [{ p: `${who?.first ?? 'Crew'} is already out handling this repair.` }];
  }
  const avail = sim.crew().filter(p => (p.crew === 'operator' || p.crew === 'runner' || p.crew === 'idle') && !ownersOf(sim).errands[p.id]);
  if (!avail.length) return [];
  return avail.slice(0, 3).map(p => ({
    label: `Send ${p.first} to fix it`,
    note: `${p.crew} · keeps ${money(Math.max(25, j.pay - 15))} & +4 trust`,
    run: () => sendRepairCrew(sim, p, j.id),
  }));
}

function ownerView(g: Game, panel: Panel | undefined, p: Person, o: PropertyOwner): View {
  const { sim } = g, s = sim.state;
  const dName = g.city.districts[o.district]?.name ?? 'the district';
  const persona = personaOf(o), spec = OWNER_PERSONAS[persona];
  const gate = ownerGate(sim, o);
  const rows: Row[] = [{ p: spec.tagline }];

  if (gate) {
    rows.push({ h: persona === 'old_money' ? 'Velvet rope' : 'Won’t deal right now', tone: 'bad' }, { p: gate });
    return {
      title: sim.name(p),
      tone: 'bank',
      sub: `${spec.label} (${dName}) · ${sim.trustWord(p.rel)} (${signed(p.rel)})`,
      rows,
    };
  }

  const mine = sim.jobFrom(p);
  rows.push(
    { h: 'Talk & trust' },
    {
      label: 'Catch up',
      note: persona === 'old_money' ? 'Trust +2 (+1 if clean clothes)'
        : persona === 'developer' ? 'Trust +2 (+1 if $5k+ banked)'
          : persona === 'neighborhood' ? 'Trust +2 (+1 with a local tenant)'
            : 'Trust +2 (+1 if carrying $1k+ cash)',
      off: Math.abs(p.chatDay) === s.day,
      run: () => ownerChat(sim, o),
    },
    {
      label: `${spec.giftLabel} · ${money(spec.giftCost)}`,
      note: `Trust +${spec.giftTrust}${persona === 'old_money' ? ' · requires clean clothes' : ''}`,
      off: o.giftDay === s.day || s.dirty < spec.giftCost,
      run: () => { const r = ownerGift(sim, o); if (r.ok) g.sfx('cash'); return r; },
    },
    { h: 'Honest work', tone: 'goal' },
  );

  if (mine) {
    if (mine.kind === 'fix') {
      const fault = mine.fault ?? 'fuses';
      const sev = severityLabel(mine.sev ?? 1);
      const hint = fixSpotHint(fault);
      rows.push(
        { p: `${sim.jobText(mine)} (${sev} damage · ${money(mine.pay)}). Go inside to the ${hint} and press E to repair it yourself, or dispatch a crew member.` },
        {
          label: `Mark ${sim.lotName(mine.target)}`,
          main: true,
          note: `${sev} · find the ${hint} inside · +${mine.sev === 3 ? 12 : mine.sev === 2 ? 10 : 8} trust`,
          run: () => { mark(g, mine.target); return `Marked ${sim.lotName(mine.target)}. Head inside to the ${hint} and press E.`; },
        },
        ...dispatchRows(g, mine),
      );
    } else {
      rows.push({ label: sim.jobText(mine), note: `${money(mine.pay)} · ${Math.max(0, Math.round(mine.due - sim.now()))}h left`, run: () => { mark(g, mine.target); return 'Marked on your map.'; } });
    }
  } else {
    const offer = workFromOwner(sim, o);
    if (typeof offer === 'string') {
      rows.push({ p: offer });
    } else {
      const note = offer.kind === 'fix'
        ? `${severityLabel(offer.sev ?? 1)} damage · ${money(offer.pay)} · zero heat, high trust${persona === 'developer' ? ' (+3 bonus if crew dispatched)' : ''}`
        : `${money(offer.pay)} · bring pest spray`;
      rows.push({
        label: offer.kind === 'fix' ? `Take fixer-upper: ${REPAIR_NAMES[offer.fault ?? 'fuses']}` : `Take pest job at ${sim.lotName(offer.target)}`,
        main: true,
        note,
        run: () => {
          const r = takeOwnerWork(sim, o);
          if (r.ok) mark(g, offer.target);
          return r;
        },
      });
    }
  }

  // Archetype-specific network bridges
  rows.push({ h: 'Connections & introductions', tone: 'bank' });
  for (const kind of spec.bridges) {
    const need = bridgeNeed(o, kind);
    const meta = BRIDGE_LABELS[kind];
    const cooled = (o.used?.[kind] ?? -99) > s.day - 4;
    const locked = p.rel < need;
    rows.push({
      label: meta.label(o),
      note: locked ? `Needs ${need} trust` : cooled ? 'Recently used — give it a few days' : meta.note(o),
      off: locked || cooled || o.bridgeDay === s.day,
      run: () => {
        const res = useOwnerBridge(sim, o, kind);
        if (res.ok && res.markLot !== undefined) mark(g, res.markLot, res.markLabel);
        return res;
      },
    });
  }
  const bulkIds = personaOf(o) === 'slumlord' ? (['rag'] as const) : personaOf(o) === 'developer' ? (['wire'] as const) : personaOf(o) === 'old_money' ? (['bottle'] as const) : ([] as const);
  rows.push(
    ...specialistSideJobRows(g, ['papers', 'clean'], { giver: p, giverName: sim.name(p), giverLot: o.lots[0] ?? sim.city.home, heading: 'Property errands' }),
    ...financeReferralRows(g, p), ...legalReferralRows(g, p), ...bulkReferralRows(g, bulkIds, { needTrust: 10, trust: p.rel, source: `${sim.name(p)} (${OWNER_PERSONAS[personaOf(o)].label})` }),
  );

  // Properties & tenants
  const holdings = o.lots.map(lot => {
    const b = sim.bizAt(lot);
    const tenant = b && b.owner >= 0 ? sim.name(s.people[b.owner]) : 'Office / Vacant';
    return `${sim.lotName(lot)} (${tenant})`;
  });
  rows.push({ h: `${dName} holdings`, tone: 'you' }, ...holdings.map(t => ({ p: t })));
  if (p.memory.length) {
    rows.push({ h: 'What they remember', tone: 'you' }, ...p.memory.slice(0, 4).map(m => ({ mem: [signed(m.delta), memoryText(sim, p, m)] as [string, string] })));
  }

  return {
    title: sim.name(p),
    tone: 'bank',
    sub: `${spec.label} (${dName}) · ${sim.trustWord(p.rel)} (${signed(p.rel)})`,
    rows,
  };
}

export const ownersScreen: Screen = {
  meet(g, a, panel) {
    if (!a.person || a.role !== 'owner') return null;
    const o = ownerByPerson(g.sim, a.person.id);
    if (!o) return null;
    meet(g.sim, a.person);
    return ownerView(g, panel, a.person, o);
  },
  talk(g, p) {
    return ownerReferralRows(g, p);
  },
  shop(g, b, p) {
    const { sim } = g, k = sim.kind(b);
    const rows: Row[] = [];
    const soldHere = TOOL_KEYS.filter(id => HANDY_TOOLS[id].at.includes(k));
    if (soldHere.length && b.faction <= 0) {
      rows.push(
        { h: 'Repair gear', tone: 'goal' },
        ...soldHere.map((id): Action => {
          const t = HANDY_TOOLS[id], owned = hasTool(sim, id);
          return {
            label: owned ? `${t.name}: owned` : `${t.name} · ${money(t.price)}`,
            note: t.note,
            off: owned || sim.state.dirty < t.price,
            run: () => { const r = buyTool(sim, id); if (r.ok) g.sfx('cash'); return r; },
          };
        }),
      );
    }
    if (b.faction <= 0 && b.owner === p.id) {
      rows.push(...ownerReferralRows(g, p));
    }
    return rows;
  },
  crew(g, p) {
    const { sim } = g;
    const openFix = sim.state.jobs.filter(j => j.kind === 'fix' && !j.done);
    const errand = ownersOf(sim).errands[p.id];
    if (!openFix.length && !errand) return [];
    const rows: Row[] = [{ h: 'Repair calls', tone: 'goal' }];
    if (errand) {
      const j = sim.state.jobs.find(q => q.id === errand.jobId);
      rows.push({ p: j ? `Out fixing ${REPAIR_NAMES[j.fault ?? 'fuses'].toLowerCase()} at ${sim.lotName(j.target)} (${errand.left}h left).` : 'Finishing up a repair call.' });
      return rows;
    }
    for (const j of openFix.slice(0, 4)) {
      const busy = repairCrewBusy(sim, j.id) !== undefined;
      rows.push({
        label: `Send to fix ${REPAIR_NAMES[j.fault ?? 'fuses'].toLowerCase()}`,
        note: busy ? 'Already assigned' : `${sim.lotName(j.target)} · ${severityLabel(j.sev ?? 1)} · ${money(Math.max(25, j.pay - 15))}`,
        off: busy,
        run: () => sendRepairCrew(sim, p, j.id),
      });
    }
    return rows;
  },
  page: {
    People(g) {
      const { sim } = g;
      const met = ownersOf(sim).list.filter(o => sim.state.people[o.who]?.met);
      if (!met.length) return [];
      return [
        { h: 'Property owners', tone: 'bank' },
        ...met.map(o => {
          const p = sim.state.people[o.who], lot = ownerTodayLot(sim, o), dName = g.city.districts[o.district]?.name ?? '';
          return {
            label: sim.name(p),
            note: `${OWNER_PERSONAS[personaOf(o)].label} (${dName}) · ${sim.trustWord(p.rel)} (${signed(p.rel)}) · visiting ${sim.lotName(lot)} (9 AM–6 PM)`,
            run: () => { mark(g, lot, sim.name(p)); return 'Marked on your map.'; },
          };
        }),
      ];
    },
  },
};
