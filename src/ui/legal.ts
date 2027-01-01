import { money } from '../core/money';
import type { Game } from '../game/game';
import {
  LAWYER_CONF,
  LAWYER_ROLES,
  bailOutCrew,
  canAfford,
  dropLegalRetainer,
  fileFedMotion,
  jailedCrew,
  lawyerBridge,
  lawyerChat,
  lawyerContact,
  lawyerGate,
  lawyerGift,
  lawyerRoleOf,
  legalReferralFor,
  legalRetainerActive,
  referToLawyer,
  signLegalRetainer,
  suppressDetectives,
  type LawyerRole,
} from '../sim/legal';
import { meet } from '../sim/needs';
import type { Person } from '../sim/sim';
import { memoryText } from '../sim/trust';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import { specialistSideJobRows } from './sidejobs';
import type { Row, View } from './panel';

const signed = (n: number) => (n > 0 ? '+' : '') + n;
const mark = (g: Game, lot: number, label?: string) => {
  const q = lotPoint(g.city.lots[lotOf(lot)], 0);
  g.waypoint = { x: q.x, z: q.z, label: label ?? g.sim.lotName(lot) };
};
const payWord = (m: 'bank' | 'cash' | 'any') => (m === 'bank' ? 'clean bank' : m === 'cash' ? 'cash' : 'cash or bank');

/** Reusable inbound referral rows for specialist peds (hidden until player has earned enough trust — no fog-of-war leak). */
export function legalReferralRows(g: Game, p: Person): Row[] {
  const { sim } = g;
  const spec = legalReferralFor(sim, p);
  if (!spec || p.rel < spec.needTrust) return [];
  return [
    { h: 'Legal contacts', tone: 'bank' },
    {
      label: spec.label,
      note: spec.note,
      run: () => {
        const res = referToLawyer(sim, p);
        if (res.ok && res.markLot !== undefined) mark(g, res.markLot, res.markLabel);
        return res;
      },
    },
  ];
}

function lawyerView(g: Game, p: Person, role: LawyerRole): View {
  const { sim } = g, s = sim.state;
  const c = lawyerContact(sim, role)!, conf = LAWYER_CONF[role];
  const gate = lawyerGate(sim, role);
  const rows: Row[] = [{ p: conf.tagline }];

  if (gate) {
    rows.push({ h: 'Access restricted', tone: 'bad' }, { p: gate });
    return {
      title: sim.name(p),
      tone: role === 'white_shoe' ? 'bank' : role === 'mob' ? 'bad' : 'goal',
      sub: `${conf.label} · ${sim.trustWord(p.rel)} (${signed(p.rel)})`,
      rows,
    };
  }

  // Talk & Trust
  rows.push(
    { h: 'Talk & trust' },
    {
      label: 'Catch up',
      note: role === 'white_shoe' ? 'Trust +2 (+1 if $20k+ clean bank)' : role === 'mob' ? 'Trust +2 (+1 if carrying $4k+ cash)' : 'Trust +2',
      off: c.chatDay === s.day,
      run: () => lawyerChat(sim, role),
    },
    {
      label: `${conf.giftLabel} · ${money(conf.giftCost)}`,
      note: `Trust +${conf.giftTrust} (${payWord(conf.payMode)})`,
      off: c.giftDay === s.day || !canAfford(sim, conf.payMode, conf.giftCost),
      run: () => { const r = lawyerGift(sim, role); if (r.ok) g.sfx('cash'); return r; },
    },
  );

  // Legal Retainer
  const activeRet = legalRetainerActive(sim, role);
  rows.push({ h: role === 'white_shoe' ? 'Legal Shield retainer' : role === 'mob' ? 'Consigliere retainer' : 'Basic legal retainer', tone: 'bank' });
  if (activeRet) {
    rows.push(
      {
        p: `Active through day ${c.retainerUntil}. ${
          role === 'white_shoe' ? '-30% arrest fines & -20% heat at owned properties.'
            : role === 'mob' ? '-25% arrest fines, -20% bribe costs & -35% crew rat odds.'
              : '-12% arrest fines.'
        }`,
      },
      { label: 'Cancel retainer', note: role === 'mob' ? 'Lets you work cleanly with White-Shoe, Private Banker & Block Stewards again' : 'Ends weekly legal perks', run: () => dropLegalRetainer(sim, role) },
    );
  } else {
    rows.push({
      label: `Sign 7-day retainer · ${money(conf.retainerCost)}`,
      note: `${payWord(conf.payMode)} · ${
        role === 'white_shoe' ? '-30% fines, -20% front heat'
          : role === 'mob' ? '-25% fines, -20% bribes, -35% rat odds (clashes with clean circle)'
            : '-12% arrest fines'
      }`,
      off: !canAfford(sim, conf.payMode, conf.retainerCost),
      run: () => { const r = signLegalRetainer(sim, role); if (r.ok) g.sfx('cash'); return r; },
    });
  }

  // Federal Defense & Warrant Motions
  rows.push(...specialistSideJobRows(g, role === 'mob' ? ['tail'] : ['papers'], {
    giver: p,
    giverName: sim.name(p),
    giverLot: c.lot,
    heading: 'Legal errands',
  }));
  const f = s.x.feds;
  const isWarrant = f.indicted;
  const mCost = isWarrant ? (p.rel >= 18 ? conf.warrantTrustedCost : conf.warrantCost) : conf.motionCost;
  const mCut = isWarrant ? conf.warrantCut : conf.motionCut;
  const mCool = (c.motionDay ?? -99) > s.day - conf.motionCool;
  rows.push(
    { h: 'Federal defense', tone: isWarrant ? 'bad' : 'goal', n: `File ${Math.round(f.file)} / 100` },
    {
      label: isWarrant ? `Get federal warrant thrown out · ${money(mCost)}` : `File federal suppression motion · ${money(mCost)}`,
      main: isWarrant,
      note: mCool ? 'Motions pending — wait a few days' : `${payWord(conf.payMode)} · cuts Federal file by -${mCut}`,
      off: mCool || (!isWarrant && f.file < 1) || !canAfford(sim, conf.payMode, mCost),
      run: () => { const r = fileFedMotion(sim, role); if (r.ok) g.sfx('cash'); return r; },
    },
  );

  // Detective Suppression (Strip-Mall light / Mob heavy; White-Shoe refuses)
  if (role !== 'white_shoe') {
    const sCool = (c.suppressDay ?? -99) > s.day - 4;
    rows.push({
      label: role === 'mob' ? `Suppress evidence & lean on witnesses · ${money(conf.suppressCost)}` : `File procedural detective motion · ${money(conf.suppressCost)}`,
      note: sCool ? 'Wait a few days' : role === 'mob' ? `cash · -${conf.suppressLean} detective pressure, wipes open theft trails & -15 heat` : `${payWord(conf.payMode)} · -${conf.suppressLean} detective pressure`,
      off: sCool || !canAfford(sim, conf.payMode, conf.suppressCost),
      run: () => { const r = suppressDetectives(sim, role); if (r.ok) g.sfx('cash'); return r; },
    });
  }

  // Crew Bailout / Acquittal
  const jailed = jailedCrew(sim);
  if (jailed.length) {
    rows.push({ h: 'Jailed crew', tone: 'bad' });
    for (const m of jailed) {
      rows.push({
        label: `Bail out / acquit ${sim.name(m)} · ${money(conf.bailCost)}`,
        note: `${payWord(conf.payMode)} · releases immediately & +6 crew trust`,
        off: !canAfford(sim, conf.payMode, conf.bailCost),
        run: () => { const r = bailOutCrew(sim, role, m.id); if (r.ok) g.sfx('cash'); return r; },
      });
    }
  }

  // Outbound Web Bridges
  const bCool = (c.bridgeDay ?? -99) > s.day - 4;
  rows.push({ h: 'Connections & introductions', tone: 'bank' });
  if (role === 'strip_mall') {
    const need = 14;
    rows.push(
      {
        label: 'Ask who handles clean downtown defense',
        note: p.rel < need ? `Needs ${need} trust` : bCool ? 'Recently referred' : 'Introduces you to the White-Shoe Defense Attorney (+6 trust)',
        off: p.rel < need || bCool,
        run: () => { const r = lawyerBridge(sim, role, 'clean'); if (r.ok && r.markLot !== undefined) mark(g, r.markLot, r.markLabel); return r; },
      },
      {
        label: 'Ask who handles heavy underworld defense',
        note: p.rel < need ? `Needs ${need} trust` : bCool ? 'Recently referred' : 'Introduces you to the Mob Defense Attorney (+6 trust)',
        off: p.rel < need || bCool,
        run: () => { const r = lawyerBridge(sim, role, 'dirty'); if (r.ok && r.markLot !== undefined) mark(g, r.markLot, r.markLabel); return r; },
      },
    );
  } else {
    const need = 16;
    rows.push({
      label: role === 'white_shoe' ? 'Ask for Old Money, Private Banker & City Hall pull' : 'Ask for Crooked Accountant, Sergeant & Broker pull',
      note: p.rel < need ? `Needs ${need} trust` : bCool ? 'Recently used' : role === 'white_shoe' ? 'Unlocks Old Money velvet rope, Private Banker +8 & +3 Council Influence' : 'Connects Crooked Accountant (+8), District Sergeant (+10) & Tier 2/3 Broker',
      off: p.rel < need || bCool,
      run: () => { const r = lawyerBridge(sim, role); if (r.ok && r.markLot !== undefined) mark(g, r.markLot, r.markLabel); return r; },
    });
  }

  if (p.memory.length) {
    rows.push({ h: 'What they remember', tone: 'you' }, ...p.memory.slice(0, 4).map(m => ({ mem: [signed(m.delta), memoryText(sim, p, m)] as [string, string] })));
  }

  return {
    title: sim.name(p),
    tone: role === 'white_shoe' ? 'bank' : role === 'mob' ? 'bad' : 'goal',
    sub: `${conf.label} · ${sim.trustWord(p.rel)} (${signed(p.rel)})`,
    rows,
  };
}

export const legalScreen: Screen = {
  meet(g, a) {
    if (!a.person || a.role !== 'legal') return null;
    const role = lawyerRoleOf(g.sim, a.person.id);
    if (!role) return null;
    const c = lawyerContact(g.sim, role);
    if (role === 'strip_mall' && c && !c.known) c.known = true;
    meet(g.sim, a.person);
    return lawyerView(g, a.person, role);
  },
  talk(g, p) {
    return legalReferralRows(g, p);
  },
  page: {
    People(g) {
      const { sim } = g;
      const list = LAWYER_ROLES.map(r => lawyerContact(sim, r)).filter((c): c is NonNullable<typeof c> => !!c && c.known);
      if (!list.length) return [];
      return [
        { h: 'Legal counsel', tone: 'bank' },
        ...list.map(c => {
          const p = sim.state.people[c.who], conf = LAWYER_CONF[c.role];
          const [h0, h1] = conf.hours;
          return {
            label: sim.name(p),
            note: `${conf.label} · ${sim.trustWord(p.rel)} (${signed(p.rel)}) · ${sim.lotName(c.lot)} (${h0} AM–${h1 - 12} PM)`,
            run: () => { mark(g, c.lot, sim.name(p)); return 'Marked on your map.'; },
          };
        }),
      ];
    },
  },
};
