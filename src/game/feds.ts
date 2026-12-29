import { inTheOpen } from '../sim/dolly';
import { dist2 } from '../core/rng';
import { ITEMS } from '../sim/data';
import { contraband } from '../sim/laws';
import { officerDown } from '../sim/precinct';
import { evidence, fieldOffice, fileThere, stageOf } from '../sim/feds';
import { SIDEWALK, lotFrame, lotOf, lotPoint, nearestCornerId, outwardYaw } from '../world/city';
import { mainRoom, placeY } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import type { Car } from './traffic';

interface Street { /** The place the parked car belongs to. */ lot: number; car: Car | null; think: number; /** Seconds they have had a clear view, and until they need another picture. */ view: number; film: number; /** Searches seen so far. */ searches: number; /** Seconds until they come for the player again. */ hunt: number }
const state = new WeakMap<Game, Street>();
const of = (g: Game) => { let s = state.get(g); if (!s) state.set(g, s = { lot: -1, car: null, think: 0, view: 0, film: 0, searches: g.sim.state.x.feds.searched.n, hunt: 40 }); return s; };
export const isAgent = (a: Actor) => a.kind === 'cop' && a.role === 'agent';
const agent = (g: Game, x: number, z: number, lot: number) => { const q = { x, z }; g.walls.resolve(q, 0.35, 0.15); const a = g.crowd.make('cop', q.x, q.z, null, lot); a.role = 'agent'; a.hp = 110; a.mode = 'stand'; return a; };
/** Drops the sedan they came in, unless the player has taken it. */
function pullOut(g: Game, s: Street) { const c = s.car; if (c && c !== g.driving && c !== g.lastCar) g.traffic.cars = g.traffic.cars.filter(o => o !== c); s.car = null; s.lot = -1; }

/** Two of them in a dark sedan, across the pavement from the place they are watching. */
function watch(g: Game, s: Street) {
  const { sim, player: p } = g, w = sim.state.x.feds.watch, here = (lot: number) => { const q = lotPoint(g.city.lots[lotOf(lot)], 0); return dist2(q.x, q.z, p.x, p.z); };
  if (s.lot >= 0 && (s.lot !== w || here(s.lot) > 95 * 95) && here(s.lot) > 40 * 40) { g.crowd.list = g.crowd.list.filter(a => !(isAgent(a) && a.lot === s.lot && a.mode === 'stand')); pullOut(g, s); }
  if (w < 0 || s.lot >= 0 || g.wanted || here(w) > 60 * 60) return;
  const l = g.city.lots[lotOf(w)], f = lotFrame(l), yaw = outwardYaw(l); s.lot = w;
  // Beside the building rather than in its doorway.
  const side = f.w / 2 + 4.6, [cx, cz] = f.at(f.w / 2 + side, -SIDEWALK - 1.3); s.car = g.traffic.park(cx, cz, yaw + Math.PI / 2, 'sedan', 1);
  for (const o of [0, 1.3]) { const [x, z] = f.at(f.w / 2 + side - 0.6 + o, -SIDEWALK + 0.5), a = agent(g, x, z, w); a.yaw = yaw + Math.PI + 0.5; }
}
/** A picture of the player with something they should not have goes straight into the file. */
function photograph(g: Game, s: Street, dt: number) {
  const p = g.player, k = inTheOpen(g.sim).find(c => c.item && !c.covered && contraband(g.sim, c.item))?.item; s.film = Math.max(0, s.film - dt);
  if (s.film || !k || !contraband(g.sim, k) || g.driving || !g.crowd.list.some(a => isAgent(a) && a.mode !== 'down' && Math.abs(a.y - p.y) < 2 && dist2(a.x, a.z, p.x, p.z) < 26 * 26 && g.walls.clear(a.x, a.z, p.x, p.z, p.y))) { s.view = 0; return; }
  if ((s.view += dt) < 1.4) return;
  s.view = 0; s.film = 25; evidence(g.sim, 'photo', `A photograph of you carrying ${ITEMS[k].name.toLowerCase()}`); g.sfx('tick'); g.hooks.toast('An agent took your picture with that in your arms', 'bad');
}
/** The search itself happens in the simulation. If the player is near, they see who did it. */
function search(g: Game, s: Street) {
  const r = g.sim.state.x.feds.searched; if (r.n === s.searches) return; s.searches = r.n; if (r.lot < 0) return;
  const l = g.city.lots[lotOf(r.lot)], q = lotPoint(l, 0), p = g.player, f = lotFrame(l); if (dist2(q.x, q.z, p.x, p.z) > 60 * 60) return;
  for (let i = 0; i < 4; i++) { const [x, z] = f.at(f.w / 2 + (i - 1.5) * 1.3, -1.6); agent(g, x, z, -1).yaw = outwardYaw(l); }
  if (r.found && g.roomAt(p.x, p.z, p.y)?.building === l.id) g.setWanted(2);
}
/** Once there is a warrant for the player they come again and again, wherever that is. */
function hunt(g: Game, s: Street, dt: number) {
  if (!g.sim.state.x.feds.indicted) { s.hunt = 40; return; } if (g.wanted || g.mini || (s.hunt -= dt) > 0) return;
  s.hunt = 170; const p = g.player, q = g.crowd.streetPoint(p.x, p.z, 30); for (let i = 0; i < 3; i++) agent(g, q.x + (i - 1) * 0.8, q.z, -1).mode = 'fight';
  g.hooks.toast('Federal agents have found you', 'bad'); g.setWanted(2);
}
/** Inside their office: the file on you is there for the taking, and the door has an alarm of its own. */
export function officeOpened(g: Game) {
  const { sim } = g, s = sim.state, id = fieldOffice(sim), r = mainRoom(g.city, id), out = s.crates.some(c => c.item === 'file') || s.trunk.some(c => c.item === 'file') || s.hand?.item === 'file';
  setTimeout(() => { if (g.interiors.at(g.player.x, g.player.z)?.plan.lot.id === lotOf(id)) { g.hooks.toast('The office had a silent alarm', 'bad'); g.setWanted(2); } }, 14000);
  if (out || !fileThere(sim)) { g.hooks.toast('There is no file with your name on it here'); return; }
  const [x, z] = lotFrame(g.city.lots[lotOf(id)]).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2), q = { x, z }; g.walls.resolve(q, 0.4, placeY(g.city, id) + 0.05);
  s.crates.push({ id: s.nextId++, item: 'file', furn: null, n: 1, x: q.x, y: placeY(g.city, id) + 0.05, z: q.z }); g.hooks.toast('Your case file is on the floor by the desks. Take it home and burn it', 'good');
}

/** Federal agents: a slow case built against the whole operation. */
export const fedsPlay: Play = {
  step(g, dt) {
    const s = of(g); if ((s.think -= dt) <= 0) { s.think = 0.5; if (stageOf(g.sim) || s.lot >= 0) watch(g, s); search(g, s); }
    photograph(g, s, dt); hunt(g, s, dt);
  },
  home(g) { const s = of(g); pullOut(g, s); s.hunt = 170; },
};
/** The player killed somebody with a badge. */
export const fallen = (g: Game, a: Actor) => { evidence(g.sim, isAgent(a) ? 'agent' : 'officer', isAgent(a) ? 'A federal agent was hurt' : 'An officer was hurt'); if (!isAgent(a)) officerDown(g.sim, g.city.corners[nearestCornerId(g.city, a.x, a.z)].district); };
