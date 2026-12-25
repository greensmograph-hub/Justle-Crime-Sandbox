import { inSlot } from '../sim/arms';
import { ENERGY, buyRide, fatigue, fleet, me, rest, tire, valet } from '../sim/needs';
import type { Result } from '../sim/sim';
import { carShow } from '../sim/tune';
import type { Play } from './features';
import { SPECS } from './carPhysics';
import type { Game } from './game';

/** How near the player's car has to be for people to know whose it is. */
const SEEN = 35;
const WHY = { slide: "You're too tired to slide", sprint: "You're worn out. Catch your breath, eat or sleep", climb: "You're too worn out to climb" };
let told = -99, look = 0, was = 0;
/** Says why the body did not do as it was told, now and then. */
export function tooTired(g: Game, what: keyof typeof WHY) { const t = performance.now() / 1000; if (Math.abs(t - told) < 6) return; told = t; g.hooks.toast(WHY[what], 'bad'); }

/** Writes down where the player's own car stands, for the save. */
export function keepRide(g: Game) { const c = g.traffic.bought(), r = me(g.sim).ride; if (c && r) Object.assign(r, { x: c.x, z: c.z, y: c.y > 1 ? c.y : undefined, yaw: c.yaw, damage: c.damage, harm: c.harm }); }
/** Pays for a car, or for bringing it round, and parks it near the player. Nothing is paid when there is no room for it. */
function deliver(g: Game, kind: string, pay: () => Result): Result {
  keepRide(g); const spot = g.traffic.kerb(kind); if (!spot) return { ok: false, text: 'There is nowhere to park it around here.' };
  const r = pay(), ride = me(g.sim).ride; if (!r.ok || !ride) return r;
  const old = g.traffic.bought(), last = !g.lastCar || g.lastCar === old, c = g.traffic.bring(ride, spot); if (last) g.lastCar = c;
  keepRide(g); g.waypoint = { x: c.x, z: c.z, label: 'Your car' }; return { ok: true, text: `${r.text} It's parked nearby, marked on your map.` };
}
export const carFromGarage = (g: Game, kind: string) => deliver(g, kind, () => buyRide(g.sim, kind));
export const callCar = (g: Game): Result => (g.driving?.bought ? { ok: false, text: "You're sitting in it." } : deliver(g, me(g.sim).ride?.kind ?? 'sedan', () => valet(g.sim)));

/** Fatigue, style, and how hard arrests hit. */
export const needsPlay: Play = {
  step(g, dt) {
    const s = me(g.sim), b = g.body, foot = !g.driving && !g.drone.on;
    if (foot && b.grounded && b.rush > 0.4 && !b.slide && fleet(g.sim) === 1) tire(g.sim, ENERGY.sprint * dt);
    const legs = !!g.driving && SPECS[g.driving.kind].pedal && Math.abs(g.driving.speed) > 0.5; if ((!foot || b.speed < 0.2) && !legs && s.energy < ENERGY.breath) rest(g.sim, Math.min(ENERGY.breathe * dt, ENERGY.breath - s.energy));
    const now = fatigue(g.sim); if (now > was) g.hooks.toast(now > 1 ? "You're worn out. No sprinting or climbing until you rest" : "You're getting tired. Your hands are less steady", 'bad'); was = now;
    if ((look -= dt) > 0) return; look = 0.5;
    const mine = [g.driving, g.lastCar, g.traffic.bought()].filter(c => c && Math.hypot(c.x - g.player.x, c.z - g.player.z) < SEEN);
    s.car = Math.max(0, ...mine.map(c => carShow(c!.kind, c!.damage, !!c!.bought, c!.tune)));
  },
  home(g) { if (!inSlot(g.sim, g.weapon)) g.weapon = 0; },
};
