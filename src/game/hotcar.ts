/** What happens in the street to a car the player stole: officers know it, tow trucks come for it, and a shop's yard hides it. */
import { dist2 } from '../core/rng';
import { HOTCAR, hotStage, noteTheft, type HotCar, type Stage } from '../sim/hotcar';
import { isStraight } from '../sim/straight';
import { carStyle } from '../sim/needs';
import type { Biz } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import { SPECS } from './carPhysics';
import type { Play } from './features';
import type { Game } from './game';
import { taken } from './exporter';
import type { Car } from './traffic';

/** How near a shop or one of the player's places a car has to stand to count as theirs, how far an officer reads a plate, and how near the player counts as with the car. */
const NEAR = 20, SIGHT = 30, WITH = 25;

/** The player has just got a car going that isn't theirs. */
export function took(g: Game, c: Car) { if (c.bought || c.crew !== undefined || c.hot) return; c.hot = { since: g.sim.now() }; noteTheft(g.sim, g.corner().district); taken(g, c); }

/** The record to judge this car by. A stolen crew van has one only while the player is at its wheel. */
export function recordOf(g: Game, c: Car): HotCar | undefined {
  if (c.bought) return undefined;
  if (c.crew === undefined) return c.hot;
  const v = c === g.driving ? g.sim.state.x.routes.vans.find(q => q.id === c.crew) : undefined;
  return v?.stolen ? { since: (v.since ??= g.sim.now()) } : undefined;
}
export const stageOfCar = (g: Game, c: Car): Stage | null => { const h = recordOf(g, c); return h ? hotStage(g.sim, h, !!c.seen) : null; };

const beside = (g: Game, c: Car, b: Biz) => { const q = lotPoint(g.city.lots[lotOf(b.lot)], 0); return dist2(q.x, q.z, c.x, c.z) < NEAR * NEAR; };
/** A chop shop or garage that would take this car in: parked at their door it is off the street, and the clock stops. */
export function yardOf(g: Game, c: Car): Biz | undefined {
  if (c === g.driving || !c.hot) return undefined;
  return g.sim.state.biz.find(b => ['chop', 'garage'].includes(g.sim.kind(b)) && beside(g, c, b) && g.sim.takesCars(b) && (b.faction === 0 || !isStraight(g.sim, b)));
}
const atHome = (g: Game, c: Car) => g.sim.owned().find(b => beside(g, c, b));

/** The police have it, and everything in its trunk. */
function remove(g: Game, c: Car) {
  if (c === g.lastCar) { g.lastCar = null; g.sim.state.trunk = []; }
  g.traffic.cars = g.traffic.cars.filter(o => o !== c);
}
/** Arrested in or beside a stolen car: it goes with them. */
export function impound(g: Game): string {
  const c = g.driving ?? g.lastCar; if (!c || !c.hot || dist2(c.x, c.z, g.player.x, g.player.z) > WITH * WITH) return '';
  if (c === g.driving) g.driving = null;
  remove(g, c); return `The stolen ${SPECS[c.kind].name} stays with them.`;
}
/** A tow truck comes for it. Outside one of the player's places it shows the police which door is theirs. */
export function tow(g: Game, c: Car) {
  const b = atHome(g, c), name = SPECS[c.kind].name, mine = c === g.lastCar, load = mine && g.sim.state.trunk.length ? ' and what was in the trunk' : '';
  remove(g, c);
  if (b) g.sim.crime(g.sim.district(b.lot), HOTCAR.door);
  if (b) g.hooks.toast(`Police towed the stolen ${name}${load} from outside ${g.sim.lotName(b.lot)}. Now they know the door`, 'bad');
  else if (mine) g.hooks.toast(`Police found the stolen ${name} and towed it${load}`, 'bad');
}
/** Somebody who can tell is looking at it: officers on foot and patrol cars, with nothing in the way. */
export function watcher(g: Game, c: Car): number | null {
  const eyes = [...g.crowd.list.filter(a => a.kind === 'cop' && a.mode !== 'down' && Math.abs(a.y - c.y) < 2), ...g.traffic.cars.filter(o => o !== c && o.mode === 'traffic' && (o.kind === 'police' || o.kind === 'riot'))];
  let best: number | null = null;
  for (const a of eyes) { const d = Math.hypot(a.x - c.x, a.z - c.z); if (d < SIGHT && (best === null || d < best) && g.walls.clear(a.x, a.z, c.x, c.z, c.y)) best = d; }
  return best;
}
/** Once a second: whether anybody knows it. */
function look(g: Game, c: Car, stage: Stage) {
  const d = watcher(g, c); if (d === null) return;
  // Close up, showy, or outside the player's own door, it is noticed sooner.
  const odds = HOTCAR.spot[stage] * (d < 10 ? 1 : 1 - (d - 10) / (SIGHT - 8)) * (1 + carStyle(c.kind, c.damage, false) / 20) * (atHome(g, c) ? 1.5 : 1);
  if (Math.random() >= odds) return;
  if (c === g.driving || dist2(c.x, c.z, g.player.x, g.player.z) < WITH * WITH) {
    if (g.wanted) return;
    c.seen = true; if (c.hot) c.hot.since = Math.min(c.hot.since, g.sim.now() - HOTCAR.hot);
    g.hooks.toast(`An officer has run the plates on the ${SPECS[c.kind].name}`, 'bad'); g.setWanted(stage === 3 ? 2 : 1);
  } else if (stage >= 2 && c.hot && dist2(c.x, c.z, g.player.x, g.player.z) > 60 * 60) tow(g, c);
}

const WARN = ['', 'is reported stolen now. Officers may know it', 'is on every officer\'s list. Get rid of it', 'is burning hot. Every patrol wants it'];
let second = 0, hour: number | null = null, last: { car: Car; stage: Stage } | null = null, clock: object | null = null;
export const hotcarPlay: Play = {
  step(g, dt) {
    const now = g.sim.now();
    if (clock !== g) { clock = g; hour = null; last = null; }
    const gone = hour === null ? 0 : now - hour; hour = now;
    const cars = g.traffic.cars.filter(c => c.hot && !c.bought && c.crew === undefined);
    // Hidden in a shop's yard, the clock stands still.
    for (const c of cars) if (gone > 0 && yardOf(g, c)) c.hot!.since += gone;
    // Every hour that passes, asleep or not, a car left standing may be towed. While the player is by it, it waits.
    const hours = gone > 0 ? Math.floor(now) - Math.floor(now - gone) : 0, skipped = gone > 0.5;
    for (let h = 0; h < hours; h++) for (const c of [...cars]) {
      if (c === g.driving || !g.traffic.cars.includes(c) || yardOf(g, c)) continue;
      if (!skipped && dist2(c.x, c.z, g.player.x, g.player.z) < 60 * 60 && !g.roomAt(g.player.x, g.player.z, g.player.y)) continue;
      // The stage it was at in that hour, so a long sleep does not count the worst of it from the start.
      const stage = hotStage(g.sim, { since: c.hot!.since + (hours - 1 - h) }, !!c.seen);
      if (g.sim.rng.chance((atHome(g, c) ? HOTCAR.place : HOTCAR.street)[stage])) tow(g, c);
    }
    const c = g.driving ?? g.lastCar;
    if ((second -= dt) <= 0) {
      second = 1;
      for (const o of new Set([g.driving, ...cars])) { if (!o || (o !== g.driving && !g.traffic.cars.includes(o))) continue; const s = stageOfCar(g, o); if (s && !yardOf(g, o)) look(g, o, s); }
    }
    if (!c) { last = null; return; }
    const stage = stageOfCar(g, c); if (stage === null) return;
    if (c.hot?.old) { delete c.hot.old; g.hooks.toast(`The ${SPECS[c.kind].name} is still stolen. You have a few hours before police get on to it: dump it, sell it or have it resprayed`, 'bad'); }
    else if (last?.car === c && stage > last.stage) g.hooks.toast(`The ${SPECS[c.kind].name} ${WARN[stage]}`, 'bad');
    last = { car: c, stage };
  },
};
