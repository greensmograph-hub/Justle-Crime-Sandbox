import { money } from '../core/money';
import { outfitOf } from '../game/county';
import type { Game } from '../game/game';
import { WEAPONS, hasWeapon, slotOf } from '../sim/arms';
import { BIKER_ARMS, BIKER_CRATE, COUNTY, OUTFITS, buyBikerAmmo, buyBikerArm, buyBikerGunsCrate, covered, local, offer, outfits, payDues, room, sellTo, sore, wanted, type Outfit } from '../sim/county';
import { arrivalContact, unlockArrival } from '../sim/arrivals';
import { countyChat, countyGift, countyIntel, countyReferOwner, countyRepOf, webOf } from '../sim/socialweb';
import { lotOf, lotPoint } from '../world/city';
import { ITEMS } from '../sim/data';
import { officerOf, rankName } from '../sim/precinct';
import { outOfTown } from '../world/country';
import type { Screen } from './features';
import type { Row, View } from './panel';

function meet(g: Game, o: Outfit): View {
  const { sim } = g, who = outfits(sim)[o], spec = OUTFITS[o], paid = covered(sim, o), angry = sore(sim, o);
  const rows: Row[] = [{ p: spec.note }, { h: 'Arrangement', tone: 'goal', n: angry ? 'Sore at you' : paid ? `Paid to day ${sim.state.x.county.deals[o].paid}` : 'None' },
    { label: `Pay a week's dues`, note: `${money(spec.dues)} · your places out here are left alone`, off: angry || paid || sim.state.dirty < spec.dues, main: !paid && !angry, run: () => payDues(sim, o) }];
  const goods = wanted(sim, o);
  rows.push({ h: 'Sell', tone: 'cash', n: `${room(sim, o)} more today` }, ...(goods.length ? goods.map((k): Row => { const n = Math.min(sim.carrying(k), room(sim, o)); return { label: `${ITEMS[k].name} × ${n}`, note: money(offer(o, k, n)), icon: k, off: !paid || angry || !n, run: () => sellTo(sim, o, k) }; })
    : [{ p: spec.wants ? 'Bring them moonshine or fake top shelf.' : 'Bring them anything that needs selling quietly.' }]));
  if (o === 'bikers') {
    rows.push(
      { h: 'County hardware', tone: 'bad', n: paid ? 'Club prices' : 'Dues required' },
      ...BIKER_ARMS.map((a): Row => ({ icon: a.id, label: hasWeapon(sim, a.id) ? `${WEAPONS[a.id].name}: owned` : WEAPONS[a.id].name, note: `${money(a.price)} · ${WEAPONS[a.id].note}`, off: !paid || angry || hasWeapon(sim, a.id) || sim.state.dirty < a.price, run: () => { const r = buyBikerArm(sim, a.id); if (r.ok) g.weapon = slotOf(a.id); return r; } })),
      { icon: 'guns', label: `Crate of ${BIKER_CRATE.guns} handguns`, note: `${money(BIKER_CRATE.price)} · arm your crew or sell to gangs`, off: !paid || angry || sim.state.dirty < BIKER_CRATE.price, run: () => buyBikerGunsCrate(sim, g.ahead(0.7)) },
      { label: `Box of ${BIKER_CRATE.ammo} rounds`, note: `${money(BIKER_CRATE.ammoPrice)} · you have ${sim.state.weapons.ammo}`, off: !paid || angry || sim.state.dirty < BIKER_CRATE.ammoPrice, run: () => buyBikerAmmo(sim) },
    );
  }
  if (paid && !angry) {
    const W = webOf(sim), key = `county:${o}`, rep = countyRepOf(sim, o), refNeed = o === 'bikers' ? 12 : 16;
    rows.push(
      { h: 'Standing & word', tone: 'you', n: `${rep}` },
      { label: 'Share a drink', note: 'Standing +3', off: W.chatDay[key] === sim.state.day, run: () => countyChat(sim, o) },
      { label: 'Buy a round for the outfit · $100', note: 'Standing +7', off: W.giftDay[key] === sim.state.day || sim.state.dirty < 100, run: () => { const r = countyGift(sim, o); if (r.ok) g.sfx('cash'); return r; } },
      ...(rep >= 10 ? [{ label: o === 'bikers' ? 'Ask for highway & street word' : 'Ask about weekend liquor demand', note: W.intelDay[key] === sim.state.day ? 'Asked today' : 'County intel', off: W.intelDay[key] === sim.state.day, run: () => countyIntel(sim, o) }] : []),
      ...(rep >= refNeed && !W.referred.includes(`county:${o}:owner`) ? [{ label: o === 'bikers' ? 'Ask who rents cheap city lockups' : 'Ask about their old city estate buyers', note: o === 'bikers' ? 'Introduces you to a Cut-rate slumlord (+6 trust)' : 'Velvet-rope intro to an Old-money billionaire (+6 trust)', run: () => { const r = countyReferOwner(sim, o); if (r.ok && r.markLot !== undefined) g.waypoint = { ...lotPoint(g.city.lots[lotOf(r.markLot)], 0), label: r.markLabel ?? 'Property owner' }; return r; } }] : []),
      ...(o === 'bikers' && rep >= 14 && !arrivalContact(sim, 'arms').known ? [{ label: 'Ask who flies in the heavy hardware', note: 'Introduces you to the Arms Contact at County Airfield Arrivals', run: () => unlockArrival(sim, 'arms', 6, who.boss) }] : []),
    );
  }
  return { title: who.boss, sub: who.gang, tone: 'goal', rows };
}

export const countyScreen: Screen = {
  meet: (g, a) => { const o = outfitOf(a); return o ? meet(g, o) : null; },
  shop(g, b, _p, panel) {
    const { sim } = g; if (b.faction === 0 || sim.kind(b) !== 'bar' || !outOfTown(g.city, sim.lot(b).x0)) return [];
    return [{ h: 'Lie low', tone: 'you' }, { label: 'Take the room upstairs', note: `${money(COUNTY.room)} · eight hours, and the city forgets faster`, off: sim.state.dirty < COUNTY.room || !!g.wanted, run: () => { sim.state.dirty -= COUNTY.room; panel.close(); g.sleep('bed', 8); } }];
  },
  hud(g) {
    const { sim } = g, c = g.city.country; if (!c || !outOfTown(g.city, g.player.x) || local(sim)) return [];
    return [{ text: `Stranger in ${c.name} · ${rankName(officerOf(sim, c.district))} is watching` }];
  },
};
