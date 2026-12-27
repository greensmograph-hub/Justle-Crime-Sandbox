import { money } from '../core/money';
import type { Game } from '../game/game';
import type { Gang } from '../sim/data';
import { POACH, allowed, buyPass, hush, lean, passPrice, payDue, share, toggleCut, turfOf, unwilling, waiting, whoTalked } from '../sim/poach';
import { low } from '../sim/rivals';
import { askWho, groundOf, knows, tellPrice, wonOver } from '../sim/squeeze';
import { knownGang } from '../sim/unlocks';
import type { Screen } from './features';
import type { Row } from './panel';

/** Arrangements for selling on a gang's corners. Shown under the gang, and when talking to their people. */
export function turfRows(g: Game, G: Gang): Row[] {
  const { sim } = g, x = turfOf(sim, G), why = unwilling(sim, G), price = passPrice(sim, G), left = x.pass - sim.state.day, pct = Math.round(share(sim, G) * 100), rows: Row[] = [];
  if (!allowed(sim, G) && x.level) rows.push({ p: x.level >= 2 ? 'They want paying for what you do on their corners.' : 'You have been warned off their corners.' });
  if (x.due) rows.push({ label: `Pay them their end, ${money(x.due)}`, say: 'Here’s your end.', choice: true, note: 'For what you took there', tone: 'bad', off: sim.state.dirty < x.due, run: () => payDue(sim, G) });
  if (left > 0) rows.push({ p: `You may sell and collect on their corners for ${left} more ${left === 1 ? 'day' : 'days'}.` });
  else if (!x.cut) rows.push({ label: price ? `Pay to work their corners, ${money(price)}` : 'Ask to work their corners', say: price ? 'What I pay buys me your corners, right?' : 'Mind if I work your corners?', note: why ?? `${POACH.days} days`, off: !!why || sim.state.dirty < price, run: () => buyPass(sim, G) });
  rows.push({ label: `Give them ${pct}% of what you make there`, say: x.cut ? 'Our split is over.' : `You get ${pct}% of whatever I make there.`, on: x.cut, note: x.cut ? 'Tap to stop' : why ?? 'No money up front', off: !x.cut && !!why, run: () => toggleCut(sim, G) });
  if (x.talker >= 0) rows.push(x.told ? { p: `${sim.name(sim.state.people[x.talker])} is who told them.` } : { label: 'Find out who talked', say: 'Who told you about me?', note: money(POACH.ask), off: sim.state.dirty < POACH.ask, run: () => whoTalked(sim, G) });
  return rows;
}
export const poachScreen: Screen = {
  shop(g, b, p) {
    const { sim } = g, ground = groundOf(sim, b); if (!ground) return [];
    const them = knownGang(sim, ground.gang) ? low(sim, ground.gang) : 'a gang', head: Row = { h: 'Whose street this is', tone: 'bad', n: them };
    if (!knows(sim, b.lot)) return [head, { label: 'Ask who looks after the place', say: 'Who looks after this place?', note: tellPrice(p) ? `${money(tellPrice(p))}, since they don't trust you` : 'They will tell you', off: sim.state.dirty < tellPrice(p), run: () => askWho(sim, b) }];
    return [head, { p: ground.client ? `${p.first} pays ${them}. Pressing them for money, any way, is taking it from ${them}.` : b.protect && wonOver(sim, b.lot) ? `${p.first} pays you instead, for as long as ${them} let it be.` : `${p.first} pays nobody, but it is ${them === 'a gang' ? "a gang's" : 'their'} corner.` }];
  },
  talk(g, p) {
    const q = waiting(g.sim, p); if (!q) return [];
    return [{ p: `${p.first} looks ready to tell ${low(g.sim, q.gang)} about you.` }, { label: 'Pay them to keep quiet', say: 'This is so you didn’t see anything.', choice: true, note: money(POACH.hush), off: g.sim.state.dirty < POACH.hush, run: () => hush(g.sim, p) }, { label: 'Lean on them', say: 'You didn’t see me. Understand?', tone: 'bad', note: 'Trust suffers', run: () => lean(g.sim, p) }];
  },
};
