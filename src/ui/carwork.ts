/** What a garage can do with a stolen car besides buying it: take it apart, give it a new identity, look for a tracker. And paid work for customers. Rules are in src/sim/carwork.ts. */
import { money } from '../core/money';
import { CARWORK, breakdown, handOrder, handsLeft, mechanic, noStrip, of, orderText, ours, partName, reworkAt, scrapFor, sellPart, setStripping, fitSalvage } from '../sim/carwork';
import { isStraight } from '../sim/straight';
import { me } from '../sim/needs';
import { PARTS, works } from '../sim/tune';
import { SPECS, type CarKind } from '../game/carPhysics';
import { fetch, hide, stripIt, workOn } from '../game/carwork';
import { gone, nameOf } from '../game/exporter';
import { outside } from '../game/gear';
import { TRACKER, settle } from '../game/tracker';
import type { Screen } from './features';
import type { Row } from './panel';

const hours = (n: number) => `${Math.max(1, Math.ceil(n))} hour${Math.ceil(n) > 1 ? 's' : ''}`;
export const carworkScreen: Screen = {
  shop(g, b, p, panel) {
    const { sim } = g, k = sim.kind(b); if (k !== 'chop' && k !== 'garage') return []; const mine = ours(sim, b), x = of(sim), rows: Row[] = [], o = outside(g, b), c = o?.hot && !o.bought ? o : null, now = sim.now();
    const back = () => { const a = g.crowd.list.find(q => q.person === p); if (a && !g.fallen && !g.cuffing) g.hooks.talk(a); }, hand = mechanic(sim, b);
    if ((mine || (k === 'chop' && sim.takesCars(b) && !isStraight(sim, b))) && c) {
      const why = g.wanted ? 'Not while the police are after you' : c.harm.fire ? 'It is on fire' : noStrip(sim, b), n = breakdown(c.kind), name = nameOf(c);
      rows.push({ h: `The ${name} outside`, tone: 'net' }, { icon: 'carparts', label: 'Take it apart yourself', off: !!why, note: why || `Up to ${n.n} car parts${mine ? '' : ', a third stays with the yard'}${n.good ? `, and ${partName(n.good).toLowerCase()} if you are careful` : ''} · ${handsLeft(sim)} more today`, run: () => { panel.close(); stripIt(g, b, c, back); return ''; } });
      if (mine && hand) rows.push({ icon: 'carparts', label: `Leave it to ${hand.first}`, off: !!g.wanted, note: `${CARWORK.crewHours} hours, and a few parts fewer`, run: () => { const r = setStripping(sim, b, { kind: c.kind, damage: c.damage }); if (r.ok) gone(g, c); return r; } });
      if (mine && !reworkAt(sim, b.lot)) rows.push({ icon: 'car', label: `Give it a new identity · ${money(CARWORK.papers)}`, off: !!g.wanted || sim.state.dirty < CARWORK.papers || !!c.mark?.papers || sim.state.trunk.length > 0, note: c.mark?.papers ? 'It has had one already' : sim.state.trunk.length ? 'Empty the trunk first' : `Plates, paint and papers. ${CARWORK.identity / 24} days behind a shut door`, run: () => hide(g, b, c) });
      if (!mine && c.mark?.tracker !== 'dead' && c.mark?.tracker !== 'none') rows.push({ icon: 'pager', label: `Have them look for a tracker · ${money(TRACKER.price)}`, off: sim.state.dirty < TRACKER.price, note: 'They know where those get hidden', run: () => { sim.state.dirty -= TRACKER.price; return settle(g, c) ? 'They pull one out of the back seat and drop it in a bucket of water.' : 'Nothing in it. They checked twice.'; } });
    }
    const r = reworkAt(sim, b.lot);
    if (r) { const name = SPECS[r.car.kind as CarKind].name, ready = r.until <= now; rows.push({ h: 'Behind the shut door', tone: 'net' }, { icon: 'car', label: ready ? `Take the ${name} out` : `The ${name} is getting a new name`, note: ready ? `New papers hold for ${CARWORK.holds} hours before they wear thin` : `${hours(r.until - now)} to go`, off: !ready, run: () => fetch(g, b) }); }
    if (mine) {
      const list = x.orders.filter(q => q.lot === b.lot); rows.push({ h: 'Customers', tone: 'bank', n: list.length ? `${list.length} waiting` : 'None today' });
      for (const q of list) { const by = q.by; rows.push({ icon: 'car', label: `${orderText(q)} · ${money(q.pay)}`, note: by ? `${sim.state.people[by.who].first} is on it` : `${q.who}'s ${SPECS[q.kind as CarKind].name}. Paid into the bank. Waits ${hours(q.until - now)} more`, off: !!by, run: () => { panel.close(); workOn(g, q, back); return ''; } }); if (!by && hand) rows.push({ label: `Give it to ${hand.first}`, note: `Takes ${CARWORK.crewWork} hours, for ${Math.round((1 - CARWORK.share) * 100)}% of the money`, run: () => handOrder(sim, b, q) }); }
      rows.push({ tip: `Work comes in most mornings and more often the better your name is, which is ${Math.round(x.name)} of 100 now. An operator at level ${CARWORK.skilled} posted here can do it, and take cars apart.` });
    }
    if (x.shelf.length && (mine || works(sim, b))) {
      const bike = !!me(sim).ride && SPECS[me(sim).ride!.kind as CarKind].bike; rows.push({ h: 'Good parts you saved', tone: 'net', n: x.shelf.length });
      x.shelf.forEach((q, i) => rows.push({ row: [{ label: `Fit the ${partName(q).toLowerCase()}${mine ? '' : ` · ${money(CARWORK.fit)}`}`, note: PARTS[q.part].steps[q.step - 1].does, off: !me(sim).ride, run: () => { const e = fitSalvage(sim, b, bike, i), own = g.traffic.bought(); if (e.ok && own) own.tune = me(sim).ride!.tune; return e; } }, { label: `Sell it · ${money(scrapFor(q))}`, run: () => sellPart(sim, i) }] }));
    }
    return rows;
  },
};
