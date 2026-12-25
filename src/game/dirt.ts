import { CLEAN_TOOLS, cleanSpot, dirtAt, dirtSpots, isDirtPlace, placeAt, scrubbedSpots, toolOf, type CleanTool, type DirtSpot } from '../sim/dirt';
import { tire } from '../sim/needs';
import { levelAt } from '../world/interior';
import type { Play } from './features';
import type { Game } from './game';
import { cleaned, scrubbed } from './juice';

/** Active cleaning job: scrubbing one dirty spot for a couple of seconds, cancelled by walking away. */
export interface Scrub {
  place: number;
  spot: DirtSpot;
  tool: CleanTool;
  t: number;
  need: number;
  beat: number;
  x: number;
  z: number;
  health: number;
}
const active = new WeakMap<Game, Scrub | null>();
const spotCache = new WeakMap<Game, { key: string; spots: DirtSpot[] }>();
export const scrubbingOf = (g: Game): Scrub | null => active.get(g) ?? null;

function cachedSpots(g: Game, place: number, dirt: number): DirtSpot[] {
  const scrubbed = scrubbedSpots(g.sim, place);
  let mach = 0;
  for (const f of g.sim.state.furn) if (f.lot === place) mach = (mach * 31 + f.id * 4 + (f.left > 0 ? 2 : 0) + (f.done > 0 ? 1 : 0)) | 0;
  const key = `${place}:${Math.floor(dirt * 2)}:${scrubbed.length}:${scrubbed[scrubbed.length - 1] ?? ''}:${mach}`;
  const hit = spotCache.get(g);
  if (hit && hit.key === key) return hit.spots;
  const spots = dirtSpots(g.sim, place);
  spotCache.set(g, { key, spots });
  return spots;
}

function spotWord(spot: DirtSpot): string {
  if (spot.kind === 'door') return 'stain by the door';
  if (spot.kind === 'machine') return 'stain by the machine';
  return 'dirty spot';
}

export function startCleaning(g: Game, place: number, spot: DirtSpot) {
  const tool = toolOf(g.sim);
  if (!tool) {
    g.hooks.toast('You need a broom ($10) or mop ($18). Corner stores and garden supplies sell them.', 'bad');
    g.sfx('deny');
    return;
  }
  const spec = CLEAN_TOOLS[tool], p = g.player;
  active.set(g, { place, spot, tool, t: 0, need: spec.seconds, beat: 0.05, x: p.x, z: p.z, health: g.sim.state.health });
  g.hooks.reach(false);
}

function stepScrub(g: Game, dt: number) {
  const s = active.get(g);
  if (!s) return;
  const p = g.player;
  if (Math.hypot(p.x - s.x, p.z - s.z) > 0.65 || g.sim.state.health < s.health - 1 || g.cuffing > 0 || g.fallen || g.mini || !isDirtPlace(g.sim, s.place) || dirtAt(g.sim, s.place) <= 0) {
    active.set(g, null);
    g.hooks.search(null);
    return;
  }
  s.t += dt;
  const wet = s.tool === 'mop';
  const at = { x: s.spot.x, y: s.spot.y + 0.06, z: s.spot.z };
  if ((s.beat -= dt) <= 0 && s.t < s.need) {
    s.beat = wet ? 0.42 : 0.48;
    scrubbed(g, at, wet);
    g.hooks.reach(false);
    g.player.lag += 0.008;
  }
  if (s.t < s.need) {
    g.hooks.search({ label: wet ? 'Mopping...' : 'Sweeping...', k: s.t / s.need });
    return;
  }
  active.set(g, null);
  g.hooks.search(null);
  tire(g.sim, 1);
  const r = cleanSpot(g.sim, s.place, s.spot.id);
  if (r.ok) {
    const spotless = dirtAt(g.sim, s.place) <= 0;
    cleaned(g, at, spotless);
    g.hooks.toast(r.text, 'good');
    g.hooks.save();
  } else {
    g.say(r);
  }
}

export const dirtPlay: Play = {
  step(g, dt) {
    stepScrub(g, dt);
  },
  targets(g, near, out) {
    const p = g.player, r = g.roomAt(p.x, p.z, p.y);
    if (!r) return;
    const place = placeAt(g.sim, r.building, levelAt(p.y), r.lot);
    if (!isDirtPlace(g.sim, place)) return;
    const d = dirtAt(g.sim, place);
    if (d < 8) return;
    const cur = active.get(g), tool = toolOf(g.sim);
    const verb = tool === 'mop' ? 'Mop' : tool === 'broom' ? 'Sweep' : null;
    for (const s of cachedSpots(g, place, d)) {
      if (cur && cur.place === place && cur.spot.id === s.id) continue;
      if (!near(s.x, s.z, 2.4) || Math.abs(p.y - s.y) > 1.2) continue;
      const what = spotWord(s);
      out.push({
        x: s.x,
        y: s.y + 0.05,
        z: s.z,
        reach: 2.5,
        label: verb ? `${verb} ${what}` : `Dirty ${what} (need a broom or mop)`,
        act: () => startCleaning(g, place, s),
      });
    }
  },
  home(g) {
    active.set(g, null);
    spotCache.delete(g);
  },
};
