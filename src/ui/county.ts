import { money } from '../core/money';
import { outfitOf } from '../game/county';
import type { Game } from '../game/game';
import { COUNTY, OUTFITS, covered, local, offer, outfits, payDues, room, sellTo, sore, wanted, type Outfit } from '../sim/county';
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
