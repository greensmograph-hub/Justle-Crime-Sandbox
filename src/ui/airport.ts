import { money } from '../core/money';
import { SPECS } from '../game/carPhysics';
import { hotStage } from '../sim/hotcar';
import { arrivalOf, staffOf, type Staff } from '../game/airport';
import { gone } from '../game/exporter';
import type { Game } from '../game/game';
import { AIRPORT, abroadPay, airPrice, handlerPaid, payHandler, sendByAir, sendRoom, sendable, shipCar, shipRefusal } from '../sim/airport';
import { WEAPONS, hasWeapon, slotOf } from '../sim/arms';
import {
  ARRIVAL_CONF,
  ARRIVAL_KINDS,
  armsWeaponPrice,
  arrivalChat,
  arrivalContact,
  arrivalDaysLeft,
  arrivalGift,
  arrivalHereToday,
  arrivalIntel,
  buyArrivalAmmo,
  buyArrivalGunCrate,
  buyArrivalWeapon,
  buyStoneCrate,
  sellToStoneContact,
  stoneCratePrice,
  stoneSellPrice,
  stoneVouchOldMoney,
  unlockArrival,
  type ArrivalKind,
} from '../sim/arrivals';
import { handlerChat, handlerFee, handlerGift, handlerIntel, handlerTrustOf, webOf } from '../sim/socialweb';
import { lotOf, lotPoint } from '../world/city';
import { ITEMS } from '../sim/data';
import { inStrip } from '../world/airport';
import { board } from '../game/leaving';
import { planOf } from '../sim/leaving';
import type { Screen } from './features';
import type { Panel, Row, View } from './panel';

function freight(g: Game): Row[] {
  const { sim } = g, a = g.city.country!.airport!, c = g.lastCar, here = !!c && !c.bought && !g.driving && inStrip(a.freight, c.x, c.z);
  if (!here) return [{ p: 'Leave a car inside the yellow lines and come and see me.' }];
  const car = { damage: c.damage, harm: c.harm, seen: !!c.seen, wanted: g.wanted, heat: c.hot ? hotStage(sim, c.hot, !!c.seen) : 0, tracker: c.mark?.tracker, bike: SPECS[c.kind].bike }, why = shipRefusal(sim, car), [lo, hi] = abroadPay(car);
  return [{ label: 'Send this car abroad', main: !why, off: !!why, note: why ?? `${money(lo)} to ${money(hi)} · papers ${money(AIRPORT.papers)}`, run: () => { const r = shipCar(sim, car); if (r.ok) gone(g, c); return r; } }];
}
function handler(g: Game): Row[] {
  const { sim } = g, paid = handlerPaid(sim), goods = sendable(sim), fee = handlerFee(sim), trust = handlerTrustOf(sim), W = webOf(sim);
  return [{ label: fee === 0 ? 'Clear today’s ramp (free)' : 'Pay for today', note: paid ? 'Paid. Security will not look in your bag' : `${fee === 0 ? 'Free at 25+ trust' : money(fee)} · your bag goes through unsearched, and he sends goods out`, off: paid || sim.state.dirty < fee, main: !paid, run: () => payHandler(sim) },
    { h: 'Send by air', tone: 'cash', n: `${sendRoom(sim)} more today` }, ...(goods.length ? goods.map((k): Row => { const n = Math.min(sim.carrying(k), sendRoom(sim)); return { label: `${ITEMS[k].name} × ${n}`, note: money(airPrice(k, n, sim)), icon: k, off: !paid || !n, run: () => sendByAir(sim, k) }; }) : [{ p: 'Bring something that would not get past customs.' }]),
    { h: 'Talk & trust', tone: 'you', n: `${trust}` },
    { label: 'Catch up', note: 'Trust +3 (15+ cuts daily fee in half; 25+ waives it)', off: W.chatDay.handler === sim.state.day, run: () => handlerChat(sim) },
    { label: 'Slip a tip · $100', note: 'Trust +7', off: W.giftDay.handler === sim.state.day || sim.state.dirty < 100, run: () => { const r = handlerGift(sim); if (r.ok) g.sfx('cash'); return r; } },
    ...(trust >= 10 ? [{ label: 'Ask about federal & customs chatter', note: W.intelDay.handler === sim.state.day ? 'Asked today' : 'Checks Federal posture & watched lots', off: W.intelDay.handler === sim.state.day, run: () => handlerIntel(sim) }] : []),
    ...(trust >= 14 && !arrivalContact(sim, 'stone').known ? [{ label: 'Ask who flies in for stones & gold', note: 'Introduces you to the Stone Contact at Arrivals', run: () => unlockArrival(sim, 'stone', 6, 'The baggage handler') }] : []),
    ...(trust >= 14 && !arrivalContact(sim, 'arms').known ? [{ label: 'Ask who brings the heavy pelican cases', note: 'Introduces you to the Arms Contact at Arrivals', run: () => unlockArrival(sim, 'arms', 6, 'The baggage handler') }] : []),
  ];
}
const ROWS: Record<Staff, { title: string; say: string; rows?: (g: Game) => Row[] }> = {
  security: { title: 'Airport security', say: 'No guns past this gate, and bags get searched. The fence has cameras, and the people behind them are federal.' },
  clerk: { title: 'Ticket counter', say: 'Commuter flights, and a connection to anywhere for whoever has a passport in a good enough name. Come back when you have to.' },
  pilot: { title: 'Private hangar', say: 'I fly people who would rather not queue. It costs more than a ticket and I ask less. Come back when you need to be gone.' },
  ground: { title: 'Ramp chief', say: 'Jets, fuel and bags all go through me. Keep off the runway and we will get on fine.' },
  handler: { title: 'Baggage handler', say: 'Everything goes through my hands before it goes anywhere.', rows: handler },
  freight: { title: 'Air freight', say: 'Cars go out crated, one a day. Clean papers, no questions abroad.', rows: freight },
};
/** The one who is taking the player out of the country, once they have set out. */
function boarding(g: Game, who: Staff): Row[] | null {
  const x = planOf(g.sim); if (!x?.out || who !== (x.route === 'ticket' ? 'clerk' : x.route === 'jet' ? 'pilot' : null)) return null;
  return [{ p: who === 'clerk' ? '"Name on the ticket, and no looking back. Gate is past security."' : '"Engines are warm. Walk to the steps like you own them."' }, { label: 'Board', main: true, off: !!g.wanted, note: g.wanted ? 'Not with police after you' : 'Past the people watching. There is no coming back', run: () => board(g) }];
}
const meet = (g: Game, who: Staff, panel?: Panel): View => { const q = ROWS[who], out = boarding(g, who); if (out) out.forEach(r => { if ('run' in r) { const run = r.run; r.run = () => { panel?.close(); run(); }; } }); return { title: q.title, tone: 'goal', rows: out ?? [{ p: q.say }, ...(q.rows?.(g) ?? [])] }; };

function arrivalView(g: Game, kind: ArrivalKind): View {
  const { sim } = g, c = arrivalContact(sim, kind), conf = ARRIVAL_CONF[kind];
  const left = arrivalDaysLeft(sim.state.day, kind);
  const rows: Row[] = [
    { p: `${conf.tagline} In town for ${left} more ${left === 1 ? 'day' : 'days'} (8 AM–10 PM).` },
    { h: 'Talk & trust', tone: 'you', n: `${c.rel}` },
    { label: 'Catch up', note: 'Trust +2', off: c.chatDay === sim.state.day, run: () => arrivalChat(sim, kind) },
    { label: `${conf.giftLabel} · ${money(conf.giftCost)}`, note: `Trust +${conf.giftTrust}`, off: c.giftDay === sim.state.day || sim.state.dirty < conf.giftCost, run: () => { const r = arrivalGift(sim, kind); if (r.ok) g.sfx('cash'); return r; } },
    ...(c.rel >= 10 ? [{ label: kind === 'stone' ? 'Ask about the city gem & gold trade' : 'Ask about city arms chatter', note: c.intelDay === sim.state.day ? 'Asked today' : 'Market & trade intel', off: c.intelDay === sim.state.day, run: () => arrivalIntel(sim, kind) }] : []),
  ];

  if (kind === 'stone') {
    const crateCost = stoneCratePrice(sim);
    rows.push(
      { h: 'Uncut stones', tone: 'goal' },
      {
        icon: 'stones',
        label: `Crate of ${ITEMS.stones.crate} uncut stones · ${money(crateCost)}`,
        note: c.boughtDay === sim.state.day ? 'One crate per day' : '30% below city shop price (for jeweler’s bench)',
        off: c.boughtDay === sim.state.day || sim.state.dirty < crateCost,
        run: () => { const at = g.ahead(0.7), r = buyStoneCrate(sim, at); if (r.ok) { g.settle(at.x, at.z); g.sfx('cash'); } return r; },
      },
      { h: 'Sell bullion & jewelry (+25–35%)', tone: 'cash' },
    );
    for (const k of ARRIVAL_CONF.stone.buys) {
      const n = sim.carrying(k), each = stoneSellPrice(sim, k);
      if (n > 0) {
        rows.push({
          row: [
            { icon: k, label: `Sell ${n} ${ITEMS[k].name.toLowerCase()} · ${money(n * each)} (cash)`, run: () => { const r = sellToStoneContact(sim, k, false); if (r.ok) g.sfx('cash'); return r; } },
            { label: 'Wire to clean bank', run: () => { const r = sellToStoneContact(sim, k, true); if (r.ok) g.sfx('cash'); return r; } },
          ],
        });
      } else {
        rows.push({ icon: k, label: ITEMS[k].name, note: `Pays ${money(each)} each (bring it on you)`, off: true, run: () => {} });
      }
    }
    if (c.rel >= 16) {
      rows.push(
        { h: 'Connections', tone: 'bank' },
        {
          label: 'Ask for an Old Money introduction',
          note: (c.bridgeDay ?? -99) > sim.state.day - 4 ? 'Recently used' : 'Unlocks Old-money billionaire velvet rope (+6 trust)',
          off: (c.bridgeDay ?? -99) > sim.state.day - 4,
          run: () => { const r = stoneVouchOldMoney(sim); if (r.ok && r.markLot !== undefined) g.waypoint = { ...lotPoint(g.city.lots[lotOf(r.markLot)], 0), label: r.markLabel ?? 'Old money' }; return r; },
        },
      );
    }
  } else {
    const disc = c.rel >= 16 ? 0.85 : 1;
    const crateCost = Math.round(ARRIVAL_CONF.arms.gunCratePrice * disc);
    const ammoCost = Math.round(ARRIVAL_CONF.arms.ammoPrice * disc);
    rows.push(
      { h: 'Restricted hardware', tone: 'bad', n: c.rel >= 16 ? '-15% trusted rate' : 'Cash only' },
      ...ARRIVAL_CONF.arms.weapons.map(w => {
        const price = armsWeaponPrice(sim, w.id), owned = hasWeapon(sim, w.id);
        return {
          icon: w.id,
          label: owned ? `${WEAPONS[w.id].name}: owned` : `${WEAPONS[w.id].name} · ${money(price)}`,
          note: `${WEAPONS[w.id].note} (+24 rounds)`,
          off: owned || sim.state.dirty < price,
          run: () => { const r = buyArrivalWeapon(sim, w.id); if (r.ok) { g.weapon = slotOf(w.id); g.sfx('cash'); } return r; },
        };
      }),
      {
        icon: 'guns',
        label: `Crate of ${ARRIVAL_CONF.arms.gunCrateCount} handguns · ${money(crateCost)}`,
        note: c.boughtDay === sim.state.day ? 'One crate per day' : 'Arm your crew or sell to gangs',
        off: c.boughtDay === sim.state.day || sim.state.dirty < crateCost,
        run: () => { const at = g.ahead(0.7), r = buyArrivalGunCrate(sim, at); if (r.ok) { g.settle(at.x, at.z); g.sfx('cash'); } return r; },
      },
      {
        label: `Bulk ammo pack (${ARRIVAL_CONF.arms.ammoPack} rounds) · ${money(ammoCost)}`,
        note: `You have ${sim.state.weapons.ammo} rounds`,
        off: sim.state.dirty < ammoCost,
        run: () => { const r = buyArrivalAmmo(sim); if (r.ok) g.sfx('cash'); return r; },
      },
    );
  }

  return { title: c.name, sub: `${conf.label} · County Airfield Arrivals`, tone: kind === 'stone' ? 'bank' : 'bad', rows };
}

export const airportScreen: Screen = {
  meet: (g, a, panel) => {
    const arr = arrivalOf(a);
    if (arr) return arrivalView(g, arr);
    const who = staffOf(a);
    return who ? meet(g, who, panel) : null;
  },
  page: {
    People(g) {
      const { sim } = g, af = g.city.country?.airport;
      if (!af) return [];
      const known = ARRIVAL_KINDS.map(k => arrivalContact(sim, k)).filter(c => c.known);
      if (!known.length) return [];
      return [
        { h: 'Airfield arrivals', tone: 'goal' },
        ...known.map(c => {
          const here = arrivalHereToday(sim, c.kind);
          const left = arrivalDaysLeft(sim.state.day, c.kind);
          return {
            label: `${c.name} (${ARRIVAL_CONF[c.kind].label})`,
            note: here ? `In town today (${left}d left, 8 AM–10 PM) · County Airfield` : 'Out of town — flies back in within 2 days',
            run: () => { g.waypoint = { x: af.spots.arrivals.x, z: af.spots.arrivals.z, label: `${c.name} (Arrivals)` }; return 'Marked County Airfield Arrivals on your map.'; },
          };
        }),
      ];
    },
  },
};
