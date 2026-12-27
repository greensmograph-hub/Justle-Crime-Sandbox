import { DRY, buyerOf, dryBuyer, sellDry } from '../sim/drybuyer';
import { money } from '../sim/sim';
import type { Screen } from './features';

/** Talking to the pillow stuffer. */
export const dryBuyerScreen: Screen = {
  meet(g, a) {
    const { sim } = g, q = dryBuyer(sim).offer; if (!q || !a.person || a.person !== buyerOf(sim)) return null;
    const held = sim.carrying('shake'), n = Math.min(held, q.left);
    return { title: sim.name(a.person), sub: `Stuffs sleep pillows · You are carrying ${held} dry weed`, tone: 'goal', rows: [
      { p: '"Too dry to smoke? Perfect. Nothing gets me to sleep like a pillow full of it. I can\'t pay much."' },
      { icon: 'shake', label: n ? `Hand over ${n} dry weed` : 'You have no dry weed on you', note: `${money(DRY.each)} each${n ? `, ${money(n * DRY.each)}` : ''} · they will take ${q.left} more`, off: !n, say: `Here. ${n} of the dry stuff.`, run: () => { const r = sellDry(sim); if (r.ok) g.sfx('cash'); return r; } },
    ] };
  },
};
