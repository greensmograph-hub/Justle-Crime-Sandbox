import { clamp, dist2, hashSeed } from '../core/rng';
import { dexterity } from '../sim/needs';
import {
  OWNER_PERSONAS,
  completeFixJob,
  ownerTodayLot,
  ownerVisitingNow,
  ownersOf,
  personaOf,
  repairGearMods,
  severityLabel,
} from '../sim/owners';
import type { Job } from '../sim/sim';
import { lotFrame, lotOf, lotPoint } from '../world/city';
import { mainRoom, placeY } from '../world/interior';
import { REPAIR_NAMES, Repair, type RepairKind } from './handyRules';
import { Handy } from '../ui/handy';
import type { Play } from './features';
import type { Game } from './game';
import { puff } from './juice';

const FAULT_HINTS: Record<RepairKind, string> = {
  fuses: 'fuse box on the back wall',
  ac: 'AC unit by the side wall',
  boiler: 'boiler in the back corner',
  cooler: 'cooler unit near the back',
  door: 'front door frame',
  flood: 'floor drain in the back',
  holes: 'damaged wall section inside',
  leak: 'leaky pipe in the back corner',
  sign: 'sign switch near the front window',
  stairs: 'stairwell landing inside',
  storage: 'back storage shelving',
  vent: 'ceiling vent duct in the back',
  windows: 'front window frame',
};

/** Short human-readable location inside the building for a repair fault. */
export const fixSpotHint = (fault: RepairKind) => FAULT_HINTS[fault] ?? 'faulty fixture inside';

/** World position inside the target building where a 'fix' job's broken fixture is located. */
export function fixSpot(g: Game, j: Job) {
  const place = j.target, r = mainRoom(g.city, place), fault = j.fault ?? 'fuses';
  const padU = Math.min(0.45, (r.u1 - r.u0) * 0.2), padV = Math.min(0.45, (r.v1 - r.v0) * 0.2);
  let u = (r.u0 + r.u1) / 2, v = r.v1 - padV, h = 1.25;
  if (fault === 'door' || fault === 'windows' || fault === 'sign') {
    u = fault === 'door' ? (r.u0 + r.u1) / 2 : r.u0 + (r.u1 - r.u0) * 0.28;
    v = r.v0 + padV; h = 1.2;
  } else if (fault === 'fuses' || fault === 'ac' || fault === 'holes') {
    u = r.u0 + padU; v = r.v1 - Math.min(0.95, (r.v1 - r.v0) * 0.35); h = 1.35;
  } else if (fault === 'leak' || fault === 'flood' || fault === 'boiler') {
    u = r.u1 - padU; v = r.v1 - padV; h = fault === 'flood' ? 0.55 : 1.0;
  } else if (fault === 'stairs') {
    u = r.u1 - padU; v = r.v0 + (r.v1 - r.v0) * 0.5; h = 1.1;
  } else {
    // cooler, storage, vent
    u = r.u0 + Math.min(0.9, (r.u1 - r.u0) * 0.32); v = r.v1 - padV; h = 1.25;
  }
  u = clamp(u, r.u0 + 0.3, r.u1 - 0.3);
  v = clamp(v, r.v0 + 0.3, r.v1 - 0.3);
  const [x, z] = lotFrame(g.city.lots[lotOf(place)]).at(u, v);
  const floorY = placeY(g.city, place);
  return { x, y: floorY + h, z, floorY };
}

/** Launches the Handy repair mini-game for a 'fix' ped job (shopkeeper or property owner). */
export function startFixJob(g: Game, j: Job) {
  if (j.kind !== 'fix' || j.done || g.mini) return;
  const fault = j.fault ?? 'fuses';
  const sev = j.sev ?? 1;
  const { steadyBonus, mods } = repairGearMods(g.sim, fault, sev);
  const steady = dexterity(g.sim) + steadyBonus;
  const rules = new Repair(fault, hashSeed(`fix:${g.sim.state.seed}:${j.id}:${g.sim.state.day}`), steady, mods);
  const title = `${REPAIR_NAMES[fault]} (${severityLabel(sev)})`;
  const at = fixSpot(g, j);
  g.startMini(new Handy(rules, title, (n, v) => g.sfx(n, v)), o => {
    if (o === 'won') {
      const r = completeFixJob(g.sim, j, rules.score);
      if (r.ok) {
        puff(g, at, 'spark');
        g.sfx('cash', 0.7);
        g.hooks.toast(r.text, 'good');
      }
    } else if (o === 'lost') {
      g.hooks.toast('Repair botched — take a breather or grab better tools and try again.', 'bad');
    }
  });
}

let tick = 0;

/** Spawns Property Owner peds outside their building of the day during visiting hours (9 AM – 6 PM) and exposes in-building repair spots. */
export const ownersPlay: Play = {
  targets(g, near, out) {
    const p = g.player, here = g.roomAt(p.x, p.z, p.y)?.building;
    for (const j of g.sim.state.jobs) {
      if (j.kind !== 'fix' || j.done) continue;
      if (here !== lotOf(j.target)) continue;
      const at = fixSpot(g, j);
      if (!near(at.x, at.z, 2.6) || Math.abs(p.y - at.floorY) > 1.8) continue;
      const label = `Fix ${REPAIR_NAMES[j.fault ?? 'fuses'].toLowerCase()} (${severityLabel(j.sev ?? 1)})`;
      out.push({ x: at.x, y: at.y, z: at.z, reach: 2.5, label, act: () => startFixJob(g, j) });
    }
  },
  step(g, dt) {
    if ((tick -= dt) > 0) return;
    tick = 1.0;
    const { sim } = g, p = g.player;
    const open = ownerVisitingNow(sim);
    for (const o of ownersOf(sim).list) {
      const key = `owner:${o.who}`;
      const existing = g.crowd.list.find(a => a.kept === key);
      const lot = ownerTodayLot(sim, o);
      const spot = lotPoint(g.city.lots[lot], 1.6);
      const near = open && dist2(spot.x, spot.z, p.x, p.z) < 62 ** 2;
      if (!near) {
        if (existing && dist2(existing.x, existing.z, p.x, p.z) > 72 ** 2) {
          g.crowd.list = g.crowd.list.filter(a => a !== existing);
        } else if (existing && !open && dist2(existing.x, existing.z, p.x, p.z) > 25 ** 2) {
          g.crowd.list = g.crowd.list.filter(a => a !== existing);
        }
        continue;
      }
      if (existing) {
        // Move if the day rolled over and they rotated to another building.
        if (existing.lot !== lot && dist2(existing.x, existing.z, p.x, p.z) > 24 ** 2) {
          existing.x = spot.x; existing.z = spot.z; existing.lot = lot;
        }
        continue;
      }
      const person = sim.state.people[o.who];
      if (!person) continue;
      const a = g.crowd.make('civ', spot.x, spot.z, person);
      a.kept = key;
      a.role = 'owner';
      a.lot = lot;
      const persona = personaOf(o);
      a.title = person.met ? OWNER_PERSONAS[persona].label.toLowerCase() : 'property owner';
      a.wears = persona === 'old_money'
        ? { top: 'suit', topColor: 0x202838, bottom: 'slacks', bottomColor: 0x1a202c, shoe: 'loafer', shoes: 0x2a1810, watch: 0xe0b848 }
        : persona === 'developer'
          ? { top: 'suit', topColor: 0x3a3e4c, bottom: 'slacks', bottomColor: 0x2e3240, shoe: 'loafer', shoes: 0x1a1818, watch: 0xd8d8e0, shades: 0x141418 }
          : persona === 'neighborhood'
            ? { top: 'hoodie', topColor: 0x3a5248, bottom: 'jeans', bottomColor: 0x2c3a50, shoe: 'sneaker', shoes: 0x383430 }
            : { top: 'leather', topColor: 0x423228, bottom: 'slacks', bottomColor: 0x302e2c, shoe: 'loafer', shoes: 0x221c18 };
      a.pose = { clip: 'wait' };
    }
  },
};
