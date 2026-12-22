import { dist2, wrapAngle } from '../core/rng';
import { SMUGGLING } from '../sim/data';
import { contact, loot, paidOff, rackName, racks, runs, type Rack, type Shipment, type Source } from '../sim/smuggling';
import { onPlatform, landingOf, stationOf, VIAS, type Place, type Via } from '../world/landings';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';

interface Visit { /** Real seconds until the patrol is back. */ left: number; lockers: Rack[]; empty: number[]; /** One gun or case a visit. */ took: boolean }
interface Watch { ship: number; men: Actor[]; crates: number; /** Seconds until they look the other way. */ turn: number; /** The precinct had been paid already when they came. */ paid: boolean }
interface Dock { visit: Visit | null; watches: Watch[]; think: number; /** Seconds until a contact who ran or was knocked down is back at work. */ away: Record<Via, number> }
const state = new WeakMap<Game, Dock>();
const of = (g: Game) => { let s = state.get(g); if (!s) state.set(g, s = { visit: null, watches: [], think: 0, away: { rail: 0, sea: 0 } }); return s; };
/** How far officers by the crates see, and how close you can creep up behind them. */
const LOOK = 15, CLOSE = 3.2, CREEP = 1.3;

/** The clock on the lockers, for the HUD. */
export const armoryClock = (g: Game) => of(g).visit?.left ?? null;
/** The patrol is off for a smoke. */
export function startVisit(g: Game) { of(g).visit = { left: SMUGGLING.armory.time, lockers: racks(g.sim), empty: [], took: false }; }
/** Goods in the player's hands and pockets, and in their car if they left it close by. */
export function atHand(g: Game): Source { const c = g.lastCar, p = g.player; return { car: !!c && !g.driving && dist2(c.x, c.z, p.x, p.z) < 25 * 25 }; }

const upThere = (g: Game) => onPlatform(g.city, g.player);
const officer = (g: Game, x: number, y: number, z: number, up: boolean, yaw: number) => { const a = g.crowd.make('cop', x, z, null); a.mode = 'stand'; a.yaw = yaw; if (up) a.y = a.floor = y; return a; };
function leave(men: Actor[]) { for (const a of men) if (a.mode === 'stand') { a.mode = 'walk'; a.back = true; } }

/** The two contacts are at work whenever the player is near. */
function staff(g: Game, s: Dock) {
  const p = g.player;
  for (const via of VIAS) {
    const who = contact(g.sim, via), q = landingOf(g.city, via).contact, near = dist2(q.x, q.z, p.x, p.z), a = g.crowd.list.find(o => o.person === who);
    if (a) {
      if (a.mode === 'down' || a.mode === 'flee') s.away[via] = 90;
      // Somebody who ran off is back at their post once nobody is looking.
      else if (a.mode === 'stand' && dist2(a.x, a.z, q.x, q.z) > 9 && dist2(a.x, a.z, p.x, p.z) > 30 * 30) g.crowd.list = g.crowd.list.filter(o => o !== a);
    } else if (near < 55 * 55 && s.away[via] <= 0) { const n = g.crowd.make('resident', q.x, q.z, who, who.lot); n.role = via === 'rail' ? 'station master' : 'dockmaster'; n.yaw = q.yaw; }
  }
}

/** Two officers wait beside crates that somebody took an interest in. They look away now and then. */
function guard(g: Game, s: Dock, dt: number) {
  const { sim, player: p } = g, x = sim.state.x.smuggling, left = (h: Shipment) => sim.state.crates.filter(c => h.crates.includes(c.id)).length;
  for (const h of x.ships) {
    if (!h.watched || s.watches.some(w => w.ship === h.id)) continue;
    const l = landingOf(g.city, h.via), q = l.slots[0]; if (dist2(q.x, q.z, p.x, p.z) > 45 * 45) continue;
    const beside = (o: Place, d: number) => ({ x: o.x + (o.x - q.x) * d, z: o.z + (o.z - q.z) * d }), end = beside(l.slots[4], 0.6), men = [officer(g, end.x, l.y, end.z, h.via === 'rail', q.yaw), officer(g, l.slots[3].x, l.y, l.slots[3].z, h.via === 'rail', q.yaw + 1)];
    s.watches.push({ ship: h.id, men, crates: left(h), turn: 4, paid: paidOff(sim, h.via) });
  }
  s.watches = s.watches.filter(w => {
    const h = x.ships.find(o => o.id === w.ship), n = h ? left(h) : 0; w.men = w.men.filter(a => g.crowd.list.includes(a));
    // Nothing left to look after, they were paid to go, or they were dealt with.
    if (!w.men.length) return false; // too far away: they are there again when the player comes back
    if (n < w.crates && sawIt(g, w)) { if (h) h.watched = false; return false; }
    const paid = !!h && !w.paid && paidOff(sim, h.via); if (paid && w.men.some(a => a.mode === 'stand')) g.hooks.toast('The officers by your crates have found somewhere else to be', 'good');
    if (!h || paid || w.men.every(a => a.mode === 'down')) { if (h) h.watched = false; leave(w.men); return false; }
    w.crates = n;
    if ((w.turn -= dt) <= 0) { const a = w.men[Math.floor(Math.random() * w.men.length)]; w.turn = 3 + Math.random() * 3; if (a.mode === 'stand') a.rest = a.yaw + (1.6 + Math.random() * 2) * (Math.random() < 0.5 ? -1 : 1); }
    return true;
  });
}
/** Whether one of them saw the player help themselves, which starts a chase. */
function sawIt(g: Game, w: Watch): boolean {
  const p = g.player, near = g.body.crouched ? CREEP : CLOSE;
  const seen = w.men.some(a => {
    const d = Math.sqrt(dist2(a.x, a.z, p.x, p.z)); if (a.mode === 'down' || d > LOOK || Math.abs(a.y - p.y) > 2 || !g.walls.clear(a.x, a.z, p.x, p.z, a.y)) return false;
    return d < near || Math.abs(wrapAngle(Math.atan2(-(p.x - a.x), -(p.z - a.z)) - a.yaw)) < 1.05;
  });
  if (seen) { g.hooks.toast('They were waiting for somebody to pick that up', 'bad'); g.setWanted(2); }
  return seen;
}

/** The patrol is back. Whoever is still up there has some explaining to do. */
function patrolBack(g: Game) {
  if (!upThere(g)) { g.hooks.toast('The patrol is back on the platform'); return; }
  const t = stationOf(g.city).top; for (const d of [-0.6, 0.6]) officer(g, t.x + d, t.y, t.z + d, true, t.yaw);
  g.hooks.toast('The patrol is back and you are still here', 'bad'); g.setWanted(2);
}
function climb(g: Game, to: Place) { Object.assign(g.player, { x: to.x, y: to.y, z: to.z, yaw: to.yaw, vy: 0, lag: 0 }); g.interiors.update(g.player); g.sfx('door'); g.hooks.fade(''); }

export const smugglingPlay: Play = {
  step(g, dt) {
    const s = of(g); for (const v of VIAS) s.away[v] = Math.max(0, s.away[v] - dt);
    if ((s.think -= dt) <= 0) { s.think = 0.5; staff(g, s); }
    guard(g, s, dt);
    if (s.visit && (s.visit.left -= dt) <= 0) { s.visit = null; patrolBack(g); }
  },
  targets(g, near, out) {
    const st = stationOf(g.city), p = g.player, up = upThere(g), s = of(g), x = g.sim.state.x.smuggling;
    if (!up) { if (p.y < 2 && near(st.foot.x, st.foot.z, 2.2)) out.push({ x: st.foot.x - Math.sin(st.foot.yaw) * 0.9, y: st.foot.y + 1.3, z: st.foot.z - Math.cos(st.foot.yaw) * 0.9, label: x.open.rail ? 'Climb to the platform' : 'The gate is locked. Ask the station master', act: () => (x.open.rail ? climb(g, st.top) : g.sfx('deny')) }); return; }
    if (near(st.top.x, st.top.z, 1.9)) out.push({ x: st.top.x - Math.sin(st.top.yaw) * -0.6, y: st.top.y + 0.9, z: st.top.z - Math.cos(st.top.yaw) * -0.6, label: 'Take the stairs down', act: () => climb(g, st.foot) });
    st.lockers.forEach((q, i) => {
      if (!near(q.x, q.z, 1.5)) return; const at = { x: q.x, y: q.y + 1.3, z: q.z }, v = s.visit;
      if (!v) { out.push({ ...at, label: 'Railway police. Locked', act: () => g.sfx('deny') }); return; }
      if (v.empty.includes(i)) { out.push({ ...at, label: 'This locker is empty', act: () => g.sfx('deny') }); return; }
      const r = v.lockers[i];
      out.push({ ...at, label: `Take ${rackName(r).toLowerCase()} (${SMUGGLING.armory.each}s)`, act: () => {
        const gun = !('rounds' in r); if (gun && v.took) { g.hooks.toast('One gun a visit. Any more and they would have to notice', 'bad'); g.sfx('deny'); return; }
        const a = g.ahead(0.7), res = loot(g.sim, r, a); if (!g.say(res)) return; v.empty.push(i); if (gun) v.took = true; v.left -= SMUGGLING.armory.each; g.sfx('latch');
      } });
    });
  },
  home(g) { const s = of(g); s.visit = null; s.watches = []; },
};
/** Whether the player is standing with this person at their post, where business is done. */
export const atPost = (g: Game, a: Actor) => { const via = a.person && runs(g.sim, a.person); if (!via) return null; const q = landingOf(g.city, via).contact; return dist2(a.x, a.z, q.x, q.z) < 36 ? via : null; };
