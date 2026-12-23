import { answer, bluffChance, type Answer } from '../game/guard';
import type { Game } from '../game/game';
import { HEIST } from '../sim/data';
import { openSafeOf, putInSafe, takeFromSafe } from '../sim/heist';
import { money } from '../sim/sim';
import type { Panel, Row, Slot } from './panel';

const BUNDLE = 500;
/** A cracked safe, laid out like a rack: a square for each bundle, and room to put money back. */
export function openCasherSafe(g: Game, panel: Panel, lot: number) {
  panel.open(() => {
    const { sim } = g, s = sim.state, l = g.city.lots[lot], q = openSafeOf(sim, l);
    if (!q) return { title: 'Safe', sub: sim.lotName(lot), tone: 'cash', rows: [{ p: 'The safe is shut and locked again.' }] };
    const slots: Slot[] = [];
    for (let left = q.cash; left > 0 && slots.length < 11; left -= BUNDLE) { const n = Math.min(left, BUNDLE); slots.push({ icon: 'cash', n, label: `${money(n)}. Click to take it.`, run: () => takeFromSafe(sim, l, n) }); }
    const held = s.hand?.item === 'cash' ? s.hand.n : 0, shown = slots.reduce((a, b) => a + b.n!, 0);
    if (shown < q.cash) slots.push({ icon: 'cash', n: q.cash - shown, label: `${money(q.cash - shown)} in the rest. Click to take it.`, run: () => takeFromSafe(sim, l, q.cash - shown) });
    const rows: Row[] = [{ h: 'Cash in the safe', tone: 'cash' }, { total: money(q.cash), tone: 'cash' }, { slots, room: 6 }, { label: 'Take all of it', main: true, off: q.cash < 1, run: () => takeFromSafe(sim, l, q.cash) },
      { h: 'Put money in', tone: 'bank', n: held ? `${money(held)} in your arms` : `${money(s.dirty)} on you` },
      held ? { label: `Put the ${money(held)} you are holding in`, run: () => putInSafe(sim, l, held) } : { label: `Put ${money(BUNDLE)} in`, off: s.dirty < 1, run: () => putInSafe(sim, l, BUNDLE) },
      { p: `It locks itself in about ${Math.max(1, Math.ceil(q.until - sim.now()))} hours. Whatever is in it then is theirs.` }];
    return { title: 'Safe', sub: sim.lotName(lot), tone: 'cash', rows };
  });
}

/** The guard who has walked over, and what can be said to them. */
export function openGuard(g: Game, panel: Panel, lot: number) {
  const l = g.city.lots[lot];
  const say = (what: Answer) => () => { const r = answer(g, l, what); panel.close(); g.say(r); };
  panel.open(() => ({ title: 'Bank guard', sub: '"You can\'t be back here. I need you to step out."', tone: 'bad', close: 'Say nothing', rows: [
    { label: '"All right, I\'m going."', note: 'Get out from behind the counter', run: say('leave') },
    { label: '"I was looking for the restroom."', note: `Buys a little time if they believe you (${Math.round(bluffChance(g) * 100)}%)`, run: say('bluff') },
    { label: `Slip them ${money(HEIST.bribe)}`, note: 'They may look the other way for a minute', off: g.sim.state.dirty < HEIST.bribe, run: say('bribe') },
    { label: '"Make me."', note: 'See how far they will go', tone: 'bad', run: say('refuse') },
  ] }));
}
