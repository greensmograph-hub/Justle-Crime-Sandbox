import { money } from '../core/money';
import type { Game } from '../game/game';
import { pickLock } from '../game/locks';
import { lockGrade } from '../game/heist';
import { noPicks } from '../game/pick';
import { picksLeft, picksOf } from '../sim/picks';
import { REGULARS } from '../game/auction';
import type { Door } from '../render/doors';
import { MONTH, SALE, STORIES, answer, answers, endRent, keeperOf, listingAt, lotStore, monthly, payLate, rentStorage, saleOn, saleWhen, secondHand, sellSecondHand, unitName, unitsOf, wonAt, cratesIn } from '../sim/storage';
import { STORAGE_NAME } from '../world/storage';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import { ownerReferralRows } from './owners';
import { storageChat, storageGift, storageIntel, webOf } from '../sim/socialweb';
import type { Row, View } from './panel';

/** How well the manager has to think of the player before letting slip what was in a unit. */
const TRUSTS = 15;
const HABITS = { furniture: 'Word is they buy anything with legs on it.', bluffer: 'Word is they jump the bid and hope you blink.', early: 'Word is they stop early and go to lunch.' };
const mark = (g: Game, place: number, label: string) => () => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(place)], 0), label }; return 'Marked on your map.'; };
const hours = (h: number) => `${Math.max(0, Math.round(h))} ${Math.round(h) === 1 ? 'hour' : 'hours'}`;

/** Units the player has, and the dates that go with them. */
function mine(g: Game): Row[] {
  const { sim } = g, x = sim.state.x.storage, rows: Row[] = [];
  for (const w of x.won) rows.push({ label: `📍 ${unitName(sim, w.place)}: yours to clear`, note: `${w.things.length + cratesIn(sim, w.place).length} things left · ${hours(w.until - sim.now())} left`, tone: 'goal', run: mark(g, w.place, unitName(sim, w.place)) });
  for (const [k, q] of Object.entries(x.rented)) {
    const place = Number(k);
    rows.push({ label: `📍 ${unitName(sim, place)}: rented`, note: q.late ? `Locked for late rent. Pay within ${q.until + MONTH.grace - sim.state.day} days` : `${money(monthly(sim, place))} from the bank in ${q.until - sim.state.day} days`, alert: !!q.late, tone: q.late ? 'bad' : undefined, run: mark(g, place, unitName(sim, place)) });
    if (q.late) rows.push({ label: 'Pay the late rent', note: `${money(monthly(sim, place))} in cash`, off: sim.state.dirty < monthly(sim, place), run: () => payLate(sim, place) });
    rows.push({ label: `Give up ${unitName(sim, place)}`, note: cratesIn(sim, place).length ? 'Move your things out first' : 'Stops the rent', off: !!cratesIn(sim, place).length, run: () => endRent(sim, place) });
  }
  return rows;
}
function asked(g: Game): Row[] {
  const { sim } = g;
  return sim.state.x.storage.asks.filter(a => a.told).flatMap((a): Row[] => [{ h: `${a.who} is asking`, tone: 'bad' },
    { p: a.by === 'police' ? `"Someone says ${a.thing.name.toLowerCase()} came out of ${unitName(sim, a.place)}. Anything you want to tell me?"` : `"That was my stuff in ${unitName(sim, a.place)}. The ${a.thing.name.toLowerCase()}. I want it back."` },
    ...answers(sim, a).map(q => ({ label: q.label, note: q.note, off: q.off, run: () => answer(sim, a.id, q.key) }))]);
}

export const storageScreen: Screen = {
  meet(g, a) {
    const { sim } = g, x = sim.state.x.storage; if (!a.person || !lotStore(sim)) return null;
    const i = x.regulars.indexOf(a.person.id);
    if (i >= 0 && a.role === 'bidder') { const r = REGULARS[i]; return { title: r.name, sub: 'A regular at the auctions', rows: [{ p: `"${r.lines.in}"` }, { p: HABITS[r.habit] }, { p: 'Look in at the unit door to bid.' }] }; }
    if (a.person.id !== x.keeper) return null;
    const p = keeperOf(sim), free = unitsOf(sim).filter(u => !x.rented[u.place] && !wonAt(sim, u.place) && listingAt(sim, u.place)?.state !== 'open');
    const next = x.sale, rows: Row[] = [...asked(g)];
    rows.push({ h: 'Auctions', tone: 'goal' });
    if (!next) rows.push({ p: `Nothing on the board yet. I put one up every ${SALE.every} days or so.` });
    else {
      rows.push({ p: `${saleWhen(sim)}. Cash only. You get a look from the doorway, and a bid is a bid. Winner has ${SALE.clear} hours to clear it.` });
      for (const q of next.units) rows.push({ label: `📍 ${unitName(sim, q.place)}`, note: q.state !== 'open' ? (q.state === 'sold' ? 'Sold' : 'No sale') : p.rel >= TRUSTS ? `Between you and me: ${STORIES[q.story].hint}` : 'No telling what is in it', off: q.state !== 'open', run: mark(g, q.place, unitName(sim, q.place)) });
    }
    const own = mine(g); if (own.length) rows.push({ h: 'Your units' }, ...own);
    // One of each price is plenty to choose from.
    const offer = [...new Map(free.map(u => [monthly(sim, u.place), u])).entries()].sort((q, r) => q[0] - r[0]);
    rows.push({ h: 'Rent by the month', tone: 'cash' }, ...offer.map(([price, u]): Row => ({ label: `${unitName(sim, u.place)} · ${sim.space(u.place)} m²`, note: `${money(price)} now in cash, then from the bank every ${MONTH.days} days`, off: sim.state.dirty < price, run: () => { const r = rentStorage(sim, u.place); if (r.ok) { g.sfx('latch'); g.hooks.save(); } return r; } })));
    const W = webOf(sim);
    rows.push(
      { h: 'Talk & trust', tone: 'you' },
      { label: 'Catch up', note: `Trust +2 (15+ unlocks auction hints · currently ${p.rel})`, off: W.chatDay.storage === sim.state.day, run: () => storageChat(sim) },
      { label: 'Bring lunch to the desk · $75', note: 'Trust +6', off: W.giftDay.storage === sim.state.day || sim.state.dirty < 75, run: () => { const r = storageGift(sim); if (r.ok) g.sfx('cash'); return r; } },
      ...(p.rel >= 8 ? [{ label: 'Ask about the auction manifest', note: W.intelDay.storage === sim.state.day ? 'Asked today' : 'Tips on unit stories & hot police units', off: W.intelDay.storage === sim.state.day, run: () => storageIntel(sim) }] : []),
    );
    rows.push(...ownerReferralRows(g, p));
    return { title: sim.name(p), sub: `Manager, ${STORAGE_NAME}`, rows };
  },
  page: {
    Empire(g) {
      const { sim } = g, x = sim.state.x.storage, l = lotStore(sim); if (!l) return [];
      const rows = mine(g);
      if (x.sale) rows.push({ label: '📍 Storage auction', note: `${saleWhen(sim)} at ${STORAGE_NAME}`, run: () => { g.waypoint = { ...lotPoint(l, 0), label: STORAGE_NAME }; return 'Marked on your map.'; } });
      return [...asked(g), ...(rows.length ? [{ h: 'Self storage', tone: 'goal' } as Row, ...rows] : [])];
    },
  },
};

/** A shut roll-up door. */
export function storageDoor(g: Game, d: Door, close: () => void): View {
  const { sim } = g, place = d.o.place, q = listingAt(sim, place);
  const pick: Row = { label: 'Pick the lock', tone: 'bad', off: !picksOf(sim), note: picksOf(sim) ? `${lockGrade(g, d).name} · ${picksLeft(sim)}. There are cameras, and a guard walks the floors` : noPicks(), run: () => { close(); pickLock(g, d); } };
  if (q?.state === 'open') return { title: unitName(sim, place), sub: 'Up for auction', rows: [{ p: saleOn(sim) ? 'The regulars are waiting. Look in and bid.' : `${saleWhen(sim)}. It stays shut until then.` }, pick] };
  return { title: unitName(sim, place), sub: 'Padlocked. Somebody else rents it', rows: [pick, { p: 'What is inside belongs to them. Rent a unit of your own at the desk on the ground floor.' }] };
}
/** The pawn broker takes what came out of a unit. */
export function secondHandRows(g: Game): Row[] {
  const q = secondHand(g.sim), n = q.goods.length; if (!n || !lotStore(g.sim)) return [];
  return [{ h: 'Second hand', tone: 'cash' }, { label: `Sell ${n} ${n === 1 ? 'lot' : 'lots'} of used goods`, note: `${money(q.pay)} for what is in your hands, on the truck and in the trunk`, run: () => { const r = sellSecondHand(g.sim); if (r.ok) g.sfx('cash'); return r; } }];
}
