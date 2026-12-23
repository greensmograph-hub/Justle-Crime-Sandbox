import { collection, galleryAt, isGallery, myGalleries } from '../sim/art';
import { tablesIn } from '../sim/gambling';
import { money } from '../sim/sim';
import { BARTENDER } from '../render/gaming';
import type { Play } from './features';
import type { Game } from './game';
import { floorOf, seat, seated, type Seat, type Seated } from './seating';

const rooms = new WeakMap<Game, Seated & { clock: number }>();

/** Galleries at street level: the house bar has somebody behind it, and works the gallery when you use it. */
export const artPlay: Play = {
  step(g, dt) {
    let h = rooms.get(g); if (!h) rooms.set(g, (h = { ...seated(), clock: 0 }));
    if ((h.clock += dt) < 0.4) return; const passed = h.clock, { sim } = g, wanted = new Map<string, Seat>(), loaded = new Set<number>(); h.clock = 0;
    for (const lot of myGalleries(sim)) {
      const bar = sim.state.furn.find(f => f.lot === lot && f.kind === 'housebar'); if (!bar || tablesIn(sim, lot).length) continue;
      const on = floorOf(g, h, lot); if (!on) continue; loaded.add(lot);
      if (galleryAt(sim, lot).open) wanted.set(`${bar.id}:d`, { f: bar, s: BARTENDER, who: -1, role: 'dealer', nest: on.nest, fresh: on.fresh });
    }
    if (wanted.size || h.people.size) seat(g, h, wanted, loaded, passed);
  },
  furn(g, f) {
    const { sim } = g; if (f.kind !== 'housebar' || !isGallery(sim, f.lot) || tablesIn(sim, f.lot).length || sim.bizAt(f.lot)?.status !== 'owned') return null;
    const n = collection(sim, f.lot); return { label: `Run the gallery${n ? ` · ${money(n)} on the walls` : ''}`, act: () => g.hooks.rack(f) };
  },
};
