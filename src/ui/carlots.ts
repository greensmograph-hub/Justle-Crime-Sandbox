import { money } from '../core/money';
import { carFor, offerOf, purchase, purchaseForCrew, staffLot, testDrive } from '../game/carlots';
import { SPECS } from '../game/carPhysics';
import type { Game } from '../game/game';
import { LOTS, asking, chatLot, due, finishLotJob, haggle, lotFrozenDays, lotTrustWord, noBuy, offerLotJob, placeName, sore, takeLotJob, tierAt, tipLot, of } from '../sim/carlots';
import { ITEMS } from '../sim/data';
import { condition, faultsOf } from '../sim/carworth';
import { carStyle, me, style, tradeValue } from '../sim/needs';
import { noSpace } from '../sim/routes';
import { TIERS, carLotsOf, type Tier } from '../world/carlots';
import { owns, site } from '../sim/dealing';
import { runView, sellRows, stepRow, unitView } from './dealing';
import type { Screen } from './features';
import type { Row, View } from './panel';

/** Looking over a car that is for sale, and a word with whoever is selling it. */
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function carView(g: Game, key: string): View {
  if (key === 'run') return runView(g);
  if (key.startsWith('own:')) return unitView(g, Number(key.slice(4)));
  const c = carFor(g, key), o = c && offerOf(g, c), { sim } = g;
  if (!c || !o) return { title: 'Off the lot', rows: [{ p: 'It is not for sale here any more.' }] };
  const spec = SPECS[c.kind], tier = tierAt(sim, o.place), ride = me(sim).ride, faults = faultsOf(o.damage, o.harm), price = asking(sim, o);
  const pays = tier === 2 ? 'Bank money only' : tier === 1 ? 'Cash or bank' : 'Cash';
  const rows: Row[] = [
    { total: money(price), tone: tier === 2 ? 'bank' : 'cash' },
    { chips: [{ text: pays }, { text: condition(o.damage), tone: o.damage < 0.15 ? 'you' : 'bad' }, { text: `Style +${Math.round(carStyle(o.kind, o.damage, true))}` }, { text: `Up to ${Math.round(spec.top * 2.237)} mph` }] },
    { h: 'Faults', tone: faults.length ? 'bad' : 'you', n: faults.length ? `${Math.round((1 - o.damage) * 100)}% condition` : 'None' },
    ...(faults.length ? faults.map(f => ({ p: f.what })) : [{ p: 'Nothing wrong that anybody can find.' }]),
    ...(o.damage > 0.05 ? [{ tip: 'Damage costs you speed until it is put right: by hand at a garage, or by having it brought round by phone, which charges for the repairs.' } as Row] : []),
    { h: 'Buy it', tone: 'goal' },
  ];
  const trade = ride ? tradeValue(sim) : 0;
  if (ride) {
    const why = noBuy(sim, o, true);
    rows.push({ label: `Buy, handing in your ${SPECS[ride.kind as keyof typeof SPECS].name} \u00b7 ${money(due(sim, o, true))}`, note: why || `They give you ${money(trade)} for it`, alert: !!why, off: !!why, main: !why, run: () => purchase(g, key, true) });
  }
  const keep = noBuy(sim, o, false);
  rows.push({ label: ride ? `Buy and keep your ${SPECS[ride.kind as keyof typeof SPECS].name} \u00b7 ${money(price)}` : `Buy it \u00b7 ${money(price)}`, note: keep || (ride ? 'Your old one is driven to a place of yours' : 'The papers go in your name'), alert: !!keep, off: !!keep, main: !ride && !keep, run: () => purchase(g, key, false) });
  if (o.crew !== undefined) {
    const theirs = Math.round((o.crew * (1 - (of(sim).off[o.key] ?? 0))) / 10) * 10, full = noSpace(sim, o.kind);
    rows.push({ icon: 'car', label: `Buy it for your crew \u00b7 ${money(theirs)}`, note: full ?? (tier === 1 ? 'Cash or bank' : 'Cash'), off: !!full || (tier === 1 ? Math.max(sim.state.dirty, sim.state.bank) : sim.state.dirty) < theirs, run: () => purchaseForCrew(g, key) });
  }
  rows.push({ label: 'Take it for a test drive', note: tier < 0 ? 'Not from a body shop' : 'A minute, with the salesman beside you', off: tier < 0 || !!g.driving, run: () => { const r = testDrive(g, key); if (!r.ok) return r; return undefined; } });
  const got = of(sim).off[o.key] ?? 0, trust = tier >= 0 ? of(sim).trust[tier] : 0;
  rows.push({ h: 'Haggle', tone: 'you', n: got ? `${Math.round(got * 100)}% off` : tier >= 0 ? `Trust ${trust.toFixed(1).replace(/\.0$/, '')}/${LOTS.trust} · Style ${style(sim)}` : `Style ${style(sim)}` },
    { row: LOTS.asks.map(a => ({ label: `Ask ${Math.round(a * 100)}% off`, off: sore(sim, o) || a <= got || (tier >= 0 && lotFrozenDays(sim, tier as Tier) > 0), run: () => haggle(sim, o, a) })) },
    { tip: 'Build trust with the salesman (chat, tip, or clean test drives) to unlock bigger discounts. Ask for more than they will give and haggling is over for the day.' });
  return { title: cap(spec.name), sub: placeName(sim, o.place), tone: 'goal', rows };
}

const HELLO = ['"Cash only. You look it over, you drive it off, we never met."', '"Welcome, welcome! Walk up to anything you like. I\u2019ll make you a deal you\u2019ll tell your mother about."', '"Good day. Please, take a look at anything that catches your eye."'];
export const carlotsScreen: Screen = {
  meet: (g, a) => {
    const i = staffLot(a); if (i < 0) return null; const l = carLotsOf(g.city)[i], t = TIERS[l.tier], trust = of(g.sim).trust[l.tier];
    if (owns(g.sim, i)) return runView(g);
    // A lot buys cars too, and pays the way it charges. The junk lot is the one that can be bought.
    const sell = sellRows(g, 'lot', l.tier !== 0), mine = i === site(g.sim) ? stepRow(g) : [], frozen = lotFrozenDays(g.sim, l.tier), x = of(g.sim);
    const chatted = (x.chatDay?.[l.tier] ?? -1) === g.sim.state.day, tipped = (x.tipDay?.[l.tier] ?? -1) === g.sim.state.day, tipCost = LOTS.tipCost[l.tier];
    const activeJob = x.jobs?.[l.tier] ?? null, offered = activeJob ?? offerLotJob(g.sim, l.tier), have = offered ? (g.sim.state.bag[offered.item] ?? 0) : 0;
    const jobRow: Row[] = offered
      ? activeJob
        ? [{ label: `Deliver ${activeJob.n} ${ITEMS[activeJob.item].name.toLowerCase()} · ${money(activeJob.pay)}`, main: have >= activeJob.n, note: have >= activeJob.n ? 'Trust +1.5' : `You have ${have} of ${activeJob.n} in your pockets`, off: have < activeJob.n, run: () => finishLotJob(g.sim, l.tier) }]
        : [{ label: `Do a supply run (${offered.n} ${ITEMS[offered.item].name.toLowerCase()})`, note: `${money(offered.pay)} · Trust +1.5`, off: frozen > 0, run: () => takeLotJob(g.sim, l.tier) }]
      : [];
    return { title: cap(a.title ?? 'a salesman'), sub: `${l.name} · ${lotTrustWord(trust)} (${trust.toFixed(1).replace(/\.0$/, '')}/${LOTS.trust})`, tone: 'goal', rows: [
      { p: frozen ? `"You're still barred from this lot for ${frozen} more days after wrecking a car."` : HELLO[l.tier] },
      { p: `${t.sells}. Open ${t.hours[0]}:00 to ${t.hours[1]}:00.` },
      { p: l.tier === 2 && style(g.sim) < LOTS.style && trust < 4 ? `They are looking at your shoes. Reach style ${LOTS.style} or build trust (4+) to buy here.` : 'Walk up to a car to see its price and faults, take it out, or make an offer.' },
      { h: 'Build trust & work', tone: 'you' },
      { label: 'Pass the time', note: chatted ? 'Talked today' : 'Trust +1 · unlocks better haggling', off: chatted || frozen > 0, run: () => chatLot(g.sim, l.tier) },
      { label: `Slip them ${money(tipCost)} for lunch`, note: tipped ? 'Looked after today' : 'Trust +1.5 · cash', off: tipped || frozen > 0 || g.sim.state.dirty < tipCost, run: () => tipLot(g.sim, l.tier) },
      ...jobRow,
      ...(sell.length ? [{ h: 'Sell them a car', tone: 'cash' } as Row, ...sell] : []),
      ...(mine.length ? [{ h: 'Own it', tone: 'goal' } as Row, ...mine] : []),
    ] };
  },
};
