import type { Game } from '../game/game';
import { venueOf } from '../game/sparkle';
import { money } from '../sim/sim';
import { SPARKLE, appetite, buying, deliver, dropSign, due, handPrice, handSale, promoted, residencyPrice, sign } from '../sim/sparkle';
import { lotOf, lotPoint } from '../world/city';
import type { Actor } from '../game/actors';
import type { Screen } from './features';
import type { Row } from './panel';

const mark = (g: Game, lot: number) => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label: g.sim.lotName(lot) }; return 'Marked on your map.'; };

/** Selling in a bar or a club: by hand to whoever this is, and the promoter's nights. */
function floor(g: Game, a: Actor): Row[] {
  const { sim } = g, v = venueOf(g, a); if (!v) return [];
  const x = sim.state.x.sparkle, r = x.residency[v.lot], held = sim.carrying('sparkle'), rows: Row[] = [];
  if (held) {
    const left = appetite(sim, v.lot, v.kind), had = bought.get(a) === x.night && buying(sim.state.hour), banned = (x.banned[v.lot] ?? 0) > sim.state.day;
    rows.push({ icon: 'sparkle', label: 'Offer them Sparkle', note: !buying(sim.state.hour) ? `From ${SPARKLE.opens - 12} pm` : banned ? 'You were thrown out' : had ? 'They are sorted for tonight' : !left ? 'The room has had enough' : `${money(handPrice(sim, v.building))} each · ${v.crowd >= SPARKLE.packed ? 'packed, easy to miss you' : 'quiet, you stand out'}`, off: !buying(sim.state.hour) || banned || had || !left,
      run: () => { const res = handSale(sim, v.lot, v.building, v.kind, v.crowd); if (res.ok) { bought.set(a, x.night); g.sfx('cash'); if (res.thrown) g.hooks.toast('The bouncer saw that', 'bad'); } return res; } });
  }
  if (promoted(sim, v.lot)) rows.push({ label: 'Talk to the promoter', note: `Be the house supplier: ${SPARKLE.first} inhalers Thu, Fri and Sat at ${money(residencyPrice(sim, v.building))} each`, run: () => sign(sim, v.lot) });
  if (r && due(sim, v.lot)) rows.push({ label: `Hand over tonight's order`, note: `${r.n - r.got} to go`, off: !held, run: () => { const res = deliver(sim, v.lot, v.building); if (res.ok) g.sfx('cash'); return res; } });
  return rows;
}
/** Who has bought from the player, and on which night. */
const bought = new WeakMap<Actor, number>();

export const sparkleScreen: Screen = {
  meet(g, a) {
    const { sim } = g;
    // A stranger on a night out has nothing else to say, so this is the whole screen.
    if (a.person || a.kind === 'cop' || a.kind === 'clerk' || a.kind === 'goon' || a.role === 'agent') return null;
    const rows = floor(g, a); return rows.length ? { title: 'On a night out', sub: `You are holding ${sim.carrying('sparkle')}`, tone: 'you', rows } : null;
  },
  talk: (g, _p, a) => floor(g, a),
  shop: (g, b) => {
    const { sim } = g, r = sim.state.x.sparkle.residency[b.lot]; if (sim.kind(b) !== 'bar' || b.faction === 0) return [];
    if (promoted(sim, b.lot)) return [{ label: 'Talk about your nights', note: `${SPARKLE.first} Sparkle inhalers Thu, Fri and Sat`, run: () => sign(sim, b.lot) }];
    return r && due(sim, b.lot) ? [{ label: `Hand over tonight's Sparkle`, note: `${r.n - r.got} to go`, off: !sim.carrying('sparkle'), run: () => deliver(sim, b.lot, b.lot) }] : [];
  },
  page: {
    Empire(g) {
      const { sim } = g, x = sim.state.x.sparkle, rows: Row[] = [];
      for (const key of Object.keys(x.residency)) { const lot = Number(key), r = x.residency[lot]; rows.push({ label: `Residency, ${sim.lotName(lot)}`, note: `${r.n} inhalers Thu, Fri and Sat, between ${SPARKLE.from - 12} pm and ${SPARKLE.by - 12} pm${r.got ? ` · ${r.got} in` : ''}`, run: () => mark(g, lot) }, { label: 'Call it off', tone: 'bad', run: () => dropSign(sim, lot) }); }
      return rows.length ? [{ h: 'Residencies', tone: 'you' }, ...rows] : [];
    },
  },
};
