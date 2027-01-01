import { money } from '../core/money';
import type { Game } from '../game/game';
import {
  CONCIERGE,
  bridgeCooldownLeft,
  bridgesFor,
  conciergeByPerson,
  conciergeChat,
  conciergeTip,
  finishErrand,
  isDoormanBlind,
  offerErrand,
  stashWithConcierge,
  takeErrand,
  useConciergeBridge,
  withdrawFromConcierge,
  type ConciergeEntry,
} from '../sim/concierge';
import { ITEMS } from '../sim/data';
import { deskOf } from '../sim/hotels';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import { bulkReferralRows } from './bulkbuyers';
import type { Row, View } from './panel';

const mark = (g: Game, lot: number, label?: string) => {
  const target = g.city.lots[lotOf(lot)];
  if (!target) return;
  g.waypoint = { ...lotPoint(target, 0), label: label ?? g.sim.lotName(lot) };
};

/** Shared concierge/doorman social web rows (used by Building Doormen, Hotel Managers, and the Sparkle Concierge). */
export function conciergeRows(g: Game, c: ConciergeEntry): Row[] {
  const { sim } = g, s = sim.state, p = s.people[c.who];
  if (!p) return [];
  const rows: Row[] = [];
  const tipCost = CONCIERGE.tipCost[c.kind];
  const chatted = c.chatDay === s.day, tipped = c.tipDay === s.day;

  rows.push(
    { h: c.kind === 'hotel' ? 'Concierge desk' : 'At the door', tone: 'you' },
    {
      label: 'Catch up & hear lobby word',
      note: chatted ? 'Talked today' : `Trust +${CONCIERGE.chatTrust}`,
      off: chatted,
      run: () => conciergeChat(sim, c),
    },
    {
      label: `Grease the palm · ${money(tipCost)}`,
      note: tipped ? 'Tipped today' : `Trust +${CONCIERGE.tipTrust}${c.kind === 'hotel' ? ' (+1 if style 12+)' : ''}`,
      off: tipped || s.dirty < tipCost,
      run: () => {
        const r = conciergeTip(sim, c);
        if (r.ok) g.sfx('cash');
        return r;
      },
    },
  );

  // Early-game discreet bellman / lobby errand
  const active = c.job ?? null;
  const offer = active ?? offerErrand(sim, c);
  if (offer) {
    const have = sim.carrying(offer.item);
    rows.push({ h: 'Lobby errand', tone: 'goal' });
    if (active) {
      rows.push({
        label: `Deliver ${active.n} ${ITEMS[active.item].name.toLowerCase()} · ${money(active.pay)}`,
        main: have >= active.n,
        note: have >= active.n ? `Zero heat · Trust +${CONCIERGE.errandTrust}` : `You have ${have} of ${active.n} (${active.label})`,
        off: have < active.n,
        run: () => {
          const r = finishErrand(sim, c);
          if (r.ok) g.sfx('cash');
          return r;
        },
      });
    } else {
      rows.push({
        label: `Run a lobby errand (${offer.n} ${ITEMS[offer.item].name.toLowerCase()})`,
        note: `${money(offer.pay)} · ${offer.label} · zero heat, +${CONCIERGE.errandTrust} trust`,
        run: () => takeErrand(sim, c),
      });
    }
  }

  // Lobby desk cash safekeeping (10+ trust)
  const stashed = c.stashed ?? 0;
  if (p.rel >= CONCIERGE.stashTrust || stashed > 0) {
    rows.push({ h: 'Lobby desk safe', tone: 'cash', n: stashed ? money(stashed) : 'Empty' });
    const addAmt = Math.min(500, s.dirty, CONCIERGE.maxStash - stashed);
    rows.push({
      label: `Leave ${money(Math.max(100, addAmt))} behind the desk`,
      note: `Safe from street mugging/arrest · max ${money(CONCIERGE.maxStash)}`,
      off: p.rel < CONCIERGE.stashTrust || addAmt < 10,
      run: () => {
        const r = stashWithConcierge(sim, c, 500);
        if (r.ok) g.sfx('cash');
        return r;
      },
    });
    if (stashed > 0) {
      rows.push({
        label: `Pick up your ${money(stashed)}`,
        main: true,
        run: () => {
          const r = withdrawFromConcierge(sim, c);
          if (r.ok) g.sfx('cash');
          return r;
        },
      });
    }
  }

  // Outbound social web bridges
  rows.push({ h: 'Word & introductions', tone: 'bank' });
  if (c.kind === 'tower' && isDoormanBlind(sim, c.lot)) {
    rows.push({ p: `${p.first} is currently looking the other way at ${sim.lotName(c.lot)}.` });
  }
  for (const b of bridgesFor(c)) {
    const locked = p.rel < b.need;
    const wait = bridgeCooldownLeft(sim, c, b.kind);
    const cantPay = b.kind === 'look_away' && s.dirty < CONCIERGE.lookAwayCost;
    rows.push({
      label: b.label,
      note: locked ? `Needs ${b.need} trust` : wait > 0 ? `Available in ${wait}d` : b.note,
      off: locked || wait > 0 || cantPay,
      run: () => {
        const res = useConciergeBridge(sim, c, b.kind);
        if (res.ok && res.markLot !== undefined) mark(g, res.markLot, res.markLabel);
        if (res.ok && b.kind === 'look_away') g.sfx('cash');
        return res;
      },
    });
  }

  rows.push(...bulkReferralRows(g, c.kind === 'hotel' ? ['bottle', 'night'] : ['green', 'night'], { needTrust: 12, trust: p.rel, source: `${sim.name(p)} (${c.kind === 'hotel' ? 'Hotel Concierge' : 'Building Doorman'})` }));

  if (p.rel >= CONCIERGE.lookoutTrust) {
    rows.push({ tip: `Lobby Lookout active: ${p.first} will alert you if detectives, feds, or rival scouts start snooping around.` });
  }
  return rows;
}

function doormanView(g: Game, c: ConciergeEntry): View {
  const { sim } = g, p = sim.state.people[c.who];
  p.met = true;
  const dName = g.city.districts[c.district]?.name ?? 'the block';
  return {
    title: sim.name(p),
    sub: `Building Doorman · ${sim.lotName(c.lot)} (${dName}) · ${sim.trustWord(p.rel)} (${p.rel})`,
    tone: 'you',
    rows: [
      { p: `"Good ${sim.state.hour < 12 ? 'morning' : sim.state.hour < 18 ? 'afternoon' : 'evening'}. Everything on ${dName} passes by this door sooner or later."` },
      ...conciergeRows(g, c),
    ],
  };
}

export const conciergeScreen: Screen = {
  meet(g, a) {
    if (a.role !== 'concierge' || !a.person) return null;
    const c = conciergeByPerson(g.sim, a.person.id);
    if (!c) return null;
    return doormanView(g, c);
  },
  talk(g, p) {
    if (!deskOf(g.sim, p)) return [];
    const c = conciergeByPerson(g.sim, p.id);
    if (!c) return [];
    return conciergeRows(g, c);
  },
};
