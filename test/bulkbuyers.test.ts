import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import {
  BULK_SPECS,
  availableCrates,
  bulkAccount,
  bulkChat,
  bulkGift,
  deliverBulkCrates,
  revealBulkBuyer,
  sellAdhocCrate,
} from '../src/sim/bulkbuyers';
import { ITEMS } from '../src/sim/data';
import { entries } from '../src/ui/jobs';
import type { Game } from '../src/game/game';

describe('0.93.0 Bulk Crate Buying Peds', () => {
  it('starts hidden under fog of war, reveals with an active order, and appears in Jobs menu', () => {
    const sim = new Sim(930);
    expect(bulkAccount(sim, 'green').known).toBe(false);
    expect(bulkAccount(sim, 'green').order).toBeNull();

    const r = revealBulkBuyer(sim, 'green', 'Test Shopkeeper');
    expect(r.ok).toBe(true);
    expect(r.markLot).toBeDefined();

    const acc = bulkAccount(sim, 'green');
    expect(acc.known).toBe(true);
    expect(acc.order).not.toBeNull();
    expect(BULK_SPECS.green.goods).toContain(acc.order!.item);

    const g = { sim, city: sim.city, waypoint: null } as unknown as Game;
    const chip = entries(g).find(e => e.id === 'bk_green');
    expect(chip).toBeTruthy();
    expect(chip!.work.kind).toBe('bulk');
  });

  it('accepts full crates from hands and car trunk, pays completion bonus, and builds trust', () => {
    const sim = new Sim(931);
    revealBulkBuyer(sim, 'rag', 'Slumlord');
    const acc = bulkAccount(sim, 'rag');
    const o = acc.order!;
    const per = ITEMS[o.item].crate;

    // Load crates into trunk + hand
    sim.state.hand = { item: o.item, furn: null, n: per };
    for (let i = 1; i < o.crates; i++) {
      sim.state.trunk.push({ item: o.item, furn: null, n: per });
    }
    expect(availableCrates(sim, o.item, true)).toBe(o.crates);

    const cashBefore = sim.state.dirty;
    const trustBefore = acc.trust;
    const res = deliverBulkCrates(sim, 'rag', o.crates, true);
    expect(res.ok).toBe(true);
    expect(sim.state.dirty).toBeGreaterThan(cashBefore);
    expect(acc.order).toBeNull();
    expect(acc.deals).toBe(o.crates);
    expect(acc.trust).toBeGreaterThan(trustBefore);
    expect(sim.state.hand).toBeNull();
    expect(sim.state.trunk.length).toBe(0);

    // Ad-hoc crate sale + daily chat & gift
    sim.state.trunk.push({ item: 'knockoffs', furn: null, n: ITEMS.knockoffs.crate });
    const adhoc = sellAdhocCrate(sim, 'rag', 'knockoffs', true);
    expect(adhoc.ok).toBe(true);
    expect(bulkChat(sim, 'rag').ok).toBe(true);
    expect(bulkChat(sim, 'rag').ok).toBe(false);
    expect(bulkGift(sim, 'rag').ok).toBe(true);
  });
});
