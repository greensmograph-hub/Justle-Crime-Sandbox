import { FURN, UNITS, type ClubKind } from '../sim/data';
import { capacity, clubLots, hallAt, titleOf, whyQuiet } from '../sim/clubs';
import { tablesIn } from '../sim/gambling';
import { money } from '../sim/sim';
import { CLUB_PLACES } from '../render/club';
import { lotFrame, lotOf } from '../world/city';
import { cellarClub, placeY, planOf, unitOf } from '../world/interior';
import type { Play } from './features';
import type { Game } from './game';
import { floorOf, seat, seated, type Seat, type Seated } from './seating';

const rooms = new WeakMap<Game, Seated & { clock: number }>();
const roomsOf = (g: Game) => { let h = rooms.get(g); if (!h) rooms.set(g, (h = { ...seated(), clock: 0 })); return h; };

/** Fills the club with the people the simulation says are in it: the bar first, then the music, then everywhere else in turn. */
function fill(g: Game, h: Seated, passed: number) {
  const { sim } = g, wanted = new Map<string, Seat>(), loaded = new Set<number>();
  for (const lot of clubLots(sim)) {
    const on = floorOf(g, h, lot); if (!on) continue;
    loaded.add(lot); if (whyQuiet(sim, lot)) continue;
    // Tables in the same room need people of their own, and a floor only holds so many.
    const { nest, fresh } = on, list = sim.furnIn(lot).filter(f => FURN[f.kind].club); let room = Math.min(on.room, 16 - Math.min(6, sim.state.x.gambling.dens[lot]?.crowd ?? 0)), left = hallAt(sim, lot).crowd;
    for (const f of list) CLUB_PLACES[f.kind as ClubKind].staff.forEach((s, i) => { if (room > 0) { room--; wanted.set(`${f.id}:s${i}`, { f, s, who: -1, role: 'staff', nest, fresh }); } });
    for (let i = 0; i < 6; i++) for (const f of list) { const p = CLUB_PLACES[f.kind as ClubKind], s = p.guests[i]; if (!s || left < 1 || room < 1) continue; left--; room--; wanted.set(`${f.id}:${i}`, { f, s, who: -1, role: p.dancing ? 'dancer' : 'guest', nest, fresh }); }
  }
  seat(g, h, wanted, loaded, passed);
}

/** Clubs at street level: the crowd, working the bar, buying a cellar, and police at the door. */
export const clubsPlay: Play = {
  step(g, dt) {
    const C = g.sim.state.x.clubs, h = roomsOf(g); if ((h.clock += dt) < 0.4) return; const passed = h.clock; h.clock = 0;
    if (h.people.size || Object.keys(C.halls).length || clubLots(g.sim).length) fill(g, h, passed);
    if (C.raided >= 0) {
      const p = g.player, r = g.roomAt(p.x, p.z, p.y); if (r?.building === lotOf(C.raided) && Math.abs(p.y - placeY(g.city, C.raided)) < 2) g.setWanted(Math.max(2, g.wanted));
      C.raided = -1;
    }
  },
  furn(g, f) {
    if (!FURN[f.kind].club) return null; const { sim } = g; if (sim.bizAt(f.lot)?.status !== 'owned') return null;
    if (f.kind !== 'clubbar') return tablesIn(sim, f.lot).length || clubLots(sim).includes(f.lot) ? { label: `Run the club · ${FURN[f.kind].name}`, act: () => g.hooks.rack(f) } : null;
    const held = sim.state.hand?.item; if (held && held !== 'parcel') return { label: 'Stock the bar', act: () => { if (g.say(sim.load(f))) g.sfx('drop', 0.5); } };
    const h = hallAt(sim, f.lot), why = whyQuiet(sim, f.lot);
    return { label: `Run the club · ${titleOf(h)}, ${why ? why.toLowerCase() : `${h.crowd} of ${capacity(sim, f.lot)} inside`}${h.till >= 1 ? `, ${money(h.till)} in the till` : ''}`, act: () => g.hooks.rack(f) };
  },
  targets(g, near, out) {
    // A cellar club that is somebody else's can be bought where you stand, by its door.
    const p = g.player, here = g.interiors.at(p.x, p.z); if (!here) return;
    const lot = cellarClub(here.plan.lot.id), u = unitOf(g.city, lot); if (!u || g.sim.bizAt(lot)) return;
    const level = planOf(g.city, here.plan.lot.id).levels.find(l => l.n === u.level)!; if (Math.abs(p.y - level.y) > 1.5) return; const r = level.rooms.find(q => q.place === lot)!, door = level.openings.find(o => o.type && o.along === 'u' && Math.abs(o.v - r.v1) < 0.3 && o.u > r.u0 && o.u < r.u1); if (!door) return;
    const [x, z] = lotFrame(here.plan.lot).at(door.u - 0.95, r.v1 - 0.1); if (!near(x, z, 2.4)) return;
    const { cost, upkeep } = UNITS.club;
    out.push({ x, y: p.y + 1.35, z, label: `Buy this club · ${money(cost)} in the bank, ${money(upkeep)} a day`, act: () => { if (g.say(g.sim.buyFlat(lot))) g.interiors.update(g.player); } });
  },
};
