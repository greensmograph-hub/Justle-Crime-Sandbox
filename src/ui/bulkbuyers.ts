import type { Game } from '../game/game';
import {
  BULK,
  BULK_IDS,
  BULK_SPECS,
  adhocCap,
  adhocUnitPrice,
  availableCrates,
  bulkAccount,
  bulkChat,
  bulkForShop,
  bulkGift,
  bulkIdByPerson,
  bulkPerson,
  bulkTrustWord,
  deliverBulkCrates,
  requestNewOrder,
  revealBulkBuyer,
  sellAdhocCrate,
  type BulkId,
} from '../sim/bulkbuyers';
import { ITEMS } from '../sim/data';
import { isStraight } from '../sim/straight';
import { money } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Row, View } from './panel';

const mark = (g: Game, lot: number, label: string) => {
  const p = lotPoint(g.city.lots[lotOf(lot)], 0);
  g.waypoint = { x: p.x, z: p.z, label };
};

/** Whether the player's car (and its trunk) is parked close enough to offload crates straight from the trunk. */
function trunkNear(g: Game, lot: number): boolean {
  const c = g.traffic.bought() ?? g.lastCar;
  if (!c) return false;
  const p = lotPoint(g.city.lots[lotOf(lot)], 0);
  return Math.hypot(c.x - p.x, c.z - p.z) < 28;
}

/** Reusable social-web referral rows for Concierges, Property Owners, Wholesalers, and Information Brokers. */
export function bulkReferralRows(
  g: Game,
  ids: readonly BulkId[],
  opts: { needTrust?: number; trust?: number; cost?: number; source: string; heading?: string; freeNote?: string },
): Row[] {
  const { sim } = g;
  const unknown = ids.filter(id => !bulkAccount(sim, id).known);
  if (!unknown.length) return [];
  if (opts.needTrust !== undefined && (opts.trust ?? 0) < opts.needTrust) return [];
  const rows: Row[] = opts.heading ? [{ h: opts.heading, tone: 'cash' }] : [];
  for (const id of unknown) {
    const spec = BULK_SPECS[id], cost = opts.cost ?? 0;
    const cantPay = cost > 0 && sim.state.dirty < cost;
    rows.push({
      label: cost > 0 ? `Buy lead: ${spec.role} · ${money(cost)}` : `Ask for intro: ${spec.role}`,
      note: cantPay ? `Need ${money(cost)} in cash` : opts.freeNote ?? spec.tagline,
      off: cantPay,
      run: () => {
        if (cost > 0) {
          if (sim.state.dirty < cost) return { ok: false, text: `You need ${money(cost)} in cash.` };
          sim.state.dirty -= cost;
          g.sfx('cash');
        }
        const r = revealBulkBuyer(sim, id, opts.source);
        if (r.ok && r.markLot !== undefined) mark(g, r.markLot, r.markLabel ?? spec.role);
        return r;
      },
    });
  }
  return rows;
}

function meetBulkView(g: Game, id: BulkId): View {
  const { sim } = g, acc = bulkAccount(sim, id), spec = BULK_SPECS[id], p = bulkPerson(sim, id)!;
  const o = acc.order, nearTrunk = o ? trunkNear(g, o.lot) : true;
  const rows: Row[] = [
    { p: spec.tagline },
    {
      pairs: [
        ['Standing', `${bulkTrustWord(acc.trust)} (${acc.trust}/50)`],
        ['Crates moved', String(acc.deals)],
        ...(acc.revealedBy ? [['Introduced by', acc.revealedBy] as [string, string]] : []),
      ],
    },
  ];

  if (o) {
    const rem = o.crates - o.got, per = ITEMS[o.item].crate;
    const have = availableCrates(sim, o.item, nearTrunk);
    const hrs = Math.max(0, Math.round(o.until - sim.now()));
    rows.push(
      { h: 'Active bulk order', tone: 'cash', n: `${o.got} / ${o.crates} crates` },
      {
        pairs: [
          ['Goods', `${ITEMS[o.item].name} (${per}/crate)`],
          ['Rate', `${money(o.each)} each (${money(o.each * per)}/crate)`],
          ['Completion bonus', `+${Math.round(BULK.finishBonus * 100)}% on final crate`],
          ['Time left', `${hrs}h`],
          ['Ready to hand over', `${have} full ${have === 1 ? 'crate' : 'crates'}${nearTrunk ? ' (hands + trunk)' : ' (park closer for trunk)'}`],
        ],
      },
      {
        label: `Hand over 1 crate · ${money(o.each * per)}`,
        note: have >= 1 ? `${per} ${ITEMS[o.item].name.toLowerCase()}` : `Need ${per} ${ITEMS[o.item].name.toLowerCase()}`,
        main: have >= 1,
        off: have < 1,
        run: () => {
          const r = deliverBulkCrates(sim, id, 1, nearTrunk);
          if (r.ok) g.sfx('cash');
          return r;
        },
      },
    );
    if (have >= 2 && rem >= 2) {
      const n = Math.min(have, rem);
      rows.push({
        label: `Offload ${n} crates at once · ${money(o.each * per * n)}`,
        note: 'Clears hands, pockets, and nearby trunk in one shot',
        main: true,
        run: () => {
          const r = deliverBulkCrates(sim, id, n, nearTrunk);
          if (r.ok) g.sfx('cash');
          return r;
        },
      });
    }
  } else {
    rows.push(
      { h: 'Bulk orders', tone: 'goal' },
      {
        label: 'Ask for a new bulk crate order',
        note: sim.state.day < acc.next ? 'Moving the last load — check back tomorrow' : 'Sets up a fresh multi-crate drop',
        off: sim.state.day < acc.next,
        run: () => {
          const r = requestNewOrder(sim, id);
          if (r.ok && r.markLot !== undefined) mark(g, r.markLot, r.markLabel ?? spec.role);
          return r;
        },
      },
    );
  }

  // Ad-hoc full-crate sales for any item in this buyer's specialty lane.
  const used = acc.adhocDay === sim.state.day ? acc.adhocDone : 0, cap = adhocCap(acc.trust);
  const adhocRows: Row[] = [];
  for (const k of spec.goods) {
    const crates = availableCrates(sim, k, nearTrunk);
    if (crates < 1) continue;
    const per = ITEMS[k].crate, each = adhocUnitPrice(sim, id, k);
    adhocRows.push({
      label: `Sell 1 crate of ${ITEMS[k].name} · ${money(each * per)}`,
      note: `${per} units at ${money(each)} each (${crates} ${crates === 1 ? 'crate' : 'crates'} ready)`,
      off: used >= cap,
      run: () => {
        const r = sellAdhocCrate(sim, id, k, nearTrunk);
        if (r.ok) g.sfx('cash');
        return r;
      },
    });
  }
  if (adhocRows.length) {
    rows.push({ h: 'Offload extra crates', tone: 'bank', n: `${used} / ${cap} today` }, ...adhocRows);
  }

  rows.push(
    { h: 'Build standing', tone: 'you' },
    {
      label: 'Talk shop',
      note: acc.chatDay === sim.state.day ? 'Already caught up today' : `+${BULK.chatGain} trust`,
      off: acc.chatDay === sim.state.day,
      run: () => bulkChat(sim, id),
    },
    {
      label: `Slip ${money(BULK.giftCost)} cash`,
      note: acc.giftDay === sim.state.day ? 'Already gifted today' : `+${BULK.giftGain} trust · unlocks larger orders & better margins`,
      off: acc.giftDay === sim.state.day || sim.state.dirty < BULK.giftCost,
      run: () => {
        const r = bulkGift(sim, id);
        if (r.ok) g.sfx('cash');
        return r;
      },
    },
  );

  return {
    title: sim.name(p),
    sub: `${spec.role} · ${bulkTrustWord(acc.trust)} (${acc.trust})`,
    tone: 'cash',
    rows,
  };
}

export const bulkBuyersScreen: Screen = {
  meet(g, a) {
    if (!a.person) return null;
    const id = bulkIdByPerson(g.sim, a.person.id);
    if (!id) return null;
    return meetBulkView(g, id);
  },

  shop(g, b, p) {
    const { sim } = g;
    if (b.owner !== p.id || b.faction > 0 || isStraight(sim, b)) return [];
    const id = bulkForShop(sim, sim.kind(b));
    if (!id || bulkAccount(sim, id).known) return [];
    if (p.rel < BULK.shopTrust) return [];
    const free = p.rel >= BULK.shopFreeTrust;
    const spec = BULK_SPECS[id];
    return [
      { h: 'Bulk distribution', tone: 'cash' },
      {
        label: 'Know anyone who moves full crates?',
        note: free
          ? `Introduces ${spec.role} (free at ${BULK.shopFreeTrust}+ trust)`
          : p.favors > 0
            ? `Costs 1 favor · introduces ${spec.role}`
            : `Needs 1 favor (or ${BULK.shopFreeTrust}+ trust)`,
        off: !free && p.favors < 1,
        run: () => {
          if (!free) {
            if (p.favors < 1) return { ok: false, text: `${p.first} doesn't owe you a favor yet.` };
            p.favors--;
          }
          const r = revealBulkBuyer(sim, id, `${sim.name(p)} (${sim.lotName(b.lot)})`);
          if (r.ok && r.markLot !== undefined) mark(g, r.markLot, r.markLabel ?? spec.role);
          if (r.ok) g.sfx('done');
          return r;
        },
      },
    ];
  },

  talk(g, p) {
    const { sim } = g;
    if (p.job !== 'street' || p.crew || p.rel < BULK.streetTrust) return [];
    const unknown = BULK_IDS.filter(id => !bulkAccount(sim, id).known);
    if (!unknown.length) return [];
    const id = unknown[p.id % unknown.length], spec = BULK_SPECS[id];
    return [
      { h: 'Bulk distribution', tone: 'cash' },
      {
        label: 'Know anyone who buys full crates?',
        note: p.favors > 0 ? `Costs 1 favor · introduces ${spec.role}` : 'Needs 1 favor',
        off: p.favors < 1,
        run: () => {
          if (p.favors < 1) return { ok: false, text: `${p.first} doesn't owe you a favor yet.` };
          p.favors--;
          const r = revealBulkBuyer(sim, id, sim.name(p));
          if (r.ok && r.markLot !== undefined) mark(g, r.markLot, r.markLabel ?? spec.role);
          if (r.ok) g.sfx('done');
          return r;
        },
      },
    ];
  },
};
