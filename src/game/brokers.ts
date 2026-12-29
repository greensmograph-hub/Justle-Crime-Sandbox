/** Places the three information brokers inside their venues with tier-appropriate outfits, Tier 3 armed bodyguards, and death handling. */
import { dist2 } from '../core/rng';
import { angerBroker, brokerName, brokerPlace, killBroker, of as brokersOf, type BrokerTier } from '../sim/brokers';
import type { Body } from '../render/people';
import type { RackName } from '../render/wardrobe';
import { lotFrame, lotOf, lotPoint } from '../world/city';
import { placeLevel, placeY, roomsOf, type Lock } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { spotsIn } from './missions';

/** Armed security flanking the Tier 3 high-roller broker. */
export const BROKER_GUARD = { n: 2, hp: 170, aim: 0.22, arms: 'smg' as const, notice: 0.35, sees: 14 };

const STYLE: Record<BrokerTier, { dress: readonly RackName[]; wears: Body['wears'] }> = {
  1: { dress: ['oldworld'], wears: { top: 'jacket', topColor: 0x3a2e26, bottomColor: 0x24262c, hat: 'flatcap', hatColor: 0x2c2824, shades: 2 } },
  2: { dress: ['office'], wears: { top: 'suit', topColor: 0x2c3446, bottomColor: 0x2c3446, under: 0xe8e4da, neckwear: 'tie', neckColor: 0x232f4a, watch: 0xc4c8d0 } },
  3: { dress: ['office'], wears: { top: 'suit', print: 'pinstripe', topColor: 0x1c1b1d, bottomColor: 0x1c1b1d, under: 0xe8e4da, neckwear: 'tie', neckColor: 0x5c1f2c, watch: 0xd8a83c, shades: 2 } },
};

interface Live { t: number; at: Map<BrokerTier, { actor: Actor; place: number }>; guards: Actor[]; armed: number }
const games = new WeakMap<Game, Live>(), tiers = new WeakMap<Actor, BrokerTier>();
const liveOf = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { t: 0, at: new Map(), guards: [], armed: 0 }); return s; };
export const brokerTierOf = (a: Actor): BrokerTier | undefined => tiers.get(a);

/** The Tier 2 city broker's office unit door is unlocked during their office hours. */
export function brokerOpen(g: Game, k: Lock): boolean {
  if (k.kind !== 'unit') return false;
  return brokersOf(g.sim).list.some(b => b.tier === 2 && brokerPlace(g.sim, b) === k.place);
}

function clearGuards(g: Game, s: Live) {
  if (!s.guards.length) return;
  const set = new Set(s.guards);
  g.crowd.list = g.crowd.list.filter(o => !set.has(o) || o.mode === 'down');
  s.guards = []; s.armed = 0;
}

function sync(g: Game, s: Live) {
  const { sim } = g, here = new Set(g.crowd.list);
  for (const b of brokersOf(sim).list) {
    const place = brokerPlace(sim, b), cur = s.at.get(b.tier);
    if (cur && cur.actor.mode === 'down') {
      const msg = killBroker(sim, b.tier);
      if (msg) g.hooks.toast(msg, 'bad');
      g.setWanted(b.tier === 3 ? 3 : 2);
      s.at.delete(b.tier);
      if (b.tier === 3) for (const m of s.guards) if (m.mode !== 'down') { m.mode = 'fight'; m.via = null; m.hold = 0.2; }
      continue;
    }
    const lot = place >= 0 ? lotOf(place) : -1, level = place >= 0 ? placeLevel(sim.city, place) : 0;
    const loaded = place >= 0 && !!g.interiors.active.get(lot)?.floors.has(level);
    if (cur && (!loaded || cur.place !== place || !here.has(cur.actor))) {
      if (here.has(cur.actor) && cur.actor.mode === 'stand') g.crowd.list = g.crowd.list.filter(o => o !== cur.actor);
      s.at.delete(b.tier);
      if (b.tier === 3) clearGuards(g, s);
    }
    if (!loaded || s.at.has(b.tier)) continue;
    const l = sim.city.lots[lot], room = roomsOf(sim.city, place)[0]; if (!room) continue;
    const floor = g.interiors.active.get(lot)?.floors.get(level);
    const y = placeY(sim.city, place), nest = `${lot}:${level}`;
    const taken = g.crowd.list.filter(o => o.nest === nest);
    const f = lotFrame(l), doorPt = lotPoint(l, 0);

    // Prefer a real booth, barstool, or office chair (`s.seat > 0`) inside this room instead of standing in the middle of the floor.
    const seatSpots = (floor?.people ?? [])
      .filter(ps => (ps.seat ?? 0) > 0 && ps.role !== 'officer' && ps.u >= room.u0 && ps.u <= room.u1 && ps.v >= room.v0 && ps.v <= room.v1)
      .map(ps => {
        const [sx, sz] = f.at(ps.u, ps.v);
        const syaw = Math.atan2(-(f.rx * ps.fu + f.nx * ps.fv), -(f.rz * ps.fu + f.nz * ps.fv));
        const occupant = taken.find(o => Math.hypot(o.x - sx, o.z - sz) < 0.45);
        return { x: sx, z: sz, y: ps.y, yaw: syaw, seat: ps.seat ?? 0, occupant };
      })
      .filter(sp => !sp.occupant || (sp.occupant.kind === 'resident' && sp.occupant.role !== 'clerk' && !sp.occupant.person?.crew))
      // Prefer unoccupied seats first, then seats tucked further back from the street door.
      .sort((a, b) => Number(!!a.occupant) - Number(!!b.occupant) || dist2(b.x, b.z, doorPt.x, doorPt.z) - dist2(a.x, a.z, doorPt.x, doorPt.z));

    const chosenSeat = seatSpots[0];
    const need = b.tier === 3 ? 1 + BROKER_GUARD.n : 1;
    const free = spotsIn(g, l, room, y, need + taken.length + 2).filter(pt => taken.every(o => Math.hypot(o.x - pt.x, o.z - pt.z) > 0.7));
    if (!chosenSeat && !free.length) continue;

    // If claiming an occupied generic patron's seat, vacate that patron so the broker sits cleanly without clipping.
    if (chosenSeat?.occupant) {
      g.crowd.list = g.crowd.list.filter(o => o !== chosenSeat.occupant);
    }

    const q = chosenSeat ?? free[0];
    const yaw = chosenSeat ? chosenSeat.yaw : Math.atan2(-(doorPt.x - q.x), -(doorPt.z - q.z));
    const sy = chosenSeat ? chosenSeat.y : y;
    const st = STYLE[b.tier];
    const a = g.crowd.make('civ', q.x, q.z, null, lot);
    Object.assign(a, {
      y: sy, floor: sy, yaw, rest: yaw, seat: chosenSeat ? chosenSeat.seat : 0, look: b.look, nest, place, role: 'broker',
      title: brokerName(b), first: b.first, mode: 'stand', wears: st.wears, at: { ...a.at, dress: st.dress },
      ...(b.tier === 2 ? { arms: 'pistol' as const, hp: 115, full: 115, aim: 0.28, pace: 1.05 } : {}),
      ...(b.tier === 3 ? { hp: 140, full: 140 } : {}),
    });
    tiers.set(a, b.tier); s.at.set(b.tier, { actor: a, place });

    if (b.tier === 3) {
      // Position bodyguards closest to the broker's booth/seat.
      const guardPts = free
        .filter(pt => Math.hypot(pt.x - q.x, pt.z - q.z) > 0.75)
        .sort((p1, p2) => dist2(p1.x, p1.z, q.x, q.z) - dist2(p2.x, p2.z, q.x, q.z))
        .slice(0, BROKER_GUARD.n);
      s.guards = guardPts.map(pt => {
        const m = g.crowd.make('security', pt.x, pt.z, null, lot);
        const gyaw = Math.atan2(-(doorPt.x - pt.x), -(doorPt.z - pt.z));
        return Object.assign(m, {
          y, floor: y, nest, role: 'brokerguard', title: 'Broker security',
          yaw: gyaw, rest: gyaw, arms: BROKER_GUARD.arms, hp: BROKER_GUARD.hp, full: BROKER_GUARD.hp,
          aim: BROKER_GUARD.aim, pace: 1.15, post: { x: pt.x, y, z: pt.z, yaw: gyaw },
        });
      });
      g.crowd.list.push(...s.guards.filter(m => !g.crowd.list.includes(m)));
    }
  }
}

/** Tier 3's armed bodyguards open fire if the player pulls a weapon or attacks anyone in the room. */
function watchTier3(g: Game, s: Live, dt: number) {
  const boss = s.at.get(3)?.actor; if (!boss) return;
  const men = s.guards.filter(m => m.mode !== 'down' && g.crowd.list.includes(m));
  if (!men.length) return;
  const p = g.player;
  const near = (a: Actor, r: number) => Math.abs(a.y - p.y) < 2 && dist2(a.x, a.z, p.x, p.z) < r * r && g.walls.clear(a.x, a.z, p.x, p.z, a.y);
  const fire = (why: string) => {
    let any = false;
    for (const m of men) if (m.mode !== 'fight') { m.mode = 'fight'; m.via = null; m.hold = 0.25; any = true; }
    if (any) { angerBroker(g.sim, 3); g.hooks.toast(why, 'bad'); }
  };
  const hit = [boss, ...s.guards].some(a => a.wronged || (a.role === 'brokerguard' && a.hp < BROKER_GUARD.hp) || (a === boss && a.hp < (boss.full ?? 140)));
  if (hit && men.some(m => near(m, BROKER_GUARD.sees))) { fire('The broker\'s security opens fire'); return; }
  if (men.some(m => m.mode === 'fight')) { s.armed = 0; return; }
  s.armed = g.weapon && !g.driving && men.some(m => near(m, BROKER_GUARD.sees)) ? s.armed + dt : 0;
  if (s.armed > BROKER_GUARD.notice) { s.armed = 0; fire('You pulled a weapon on a high-roller broker. Security opens fire'); return; }
  for (const m of men) { const q = m.post!; if (m.mode === 'stand' && dist2(m.x, m.z, q.x, q.z) > 0.2) { m.rest = NaN; if (g.crowd.travel(m, q, 1.6, dt)) m.rest = q.yaw; } }
}

/** Tier 2 carries a pistol of their own and fights back if attacked in their office. */
function watchTier2(g: Game, s: Live) {
  const b2 = s.at.get(2)?.actor; if (!b2 || b2.mode === 'down' || b2.mode === 'fight') return;
  if (b2.wronged || b2.hp < (b2.full ?? 115)) {
    b2.mode = 'fight'; b2.via = null; b2.hold = 0.25;
    angerBroker(g.sim, 2);
    g.hooks.toast(`${b2.first} pulls a pistol`, 'bad');
  }
}

export const brokersPlay: Play = {
  step(g, dt) {
    const s = liveOf(g);
    watchTier2(g, s);
    watchTier3(g, s, dt);
    if ((s.t -= dt) > 0) return;
    s.t = 0.5; sync(g, s);
  },
};
