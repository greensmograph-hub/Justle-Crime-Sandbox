/**
 * Street-level 3D infrastructure & forensics:
 * - Physical Breaker Panels in basements / utility / stock rooms (Stealth: Circuit Bypass mini-game | Loud: smash with crowbar/bat).
 * - Physical Backroom CCTV DVRs in camera-equipped shops (Stealth: Tape Degausser mini-game | Loud: smash with crowbar/bat).
 * - Physical 3D forensic traces (spent casings, blood drops, lifted prints) that can be picked up / wiped before forensics arrives.
 */
import * as THREE from 'three';
import { lotFrame, lotOf, type Lot } from '../world/city';
import { levelAt, planOf, type Room } from '../world/interior';
import { securityOf } from '../sim/burglary';
import { activeScenes, cutBuildingPower, isDvrWiped, isPowerCut, leavePrint, tracesOf, cleanTrace, wipeBackroomDvr } from '../sim/infra';
import { dexterity, glovesBonus, maskBonus } from '../sim/needs';
import { contraband } from '../sim/laws';
import { inTheOpen } from '../sim/dolly';
import { say } from './chatter';
import { BREAKER_GRADES, CircuitRules } from './circuit';
import { DVR_GRADES, DegausserRules } from './degausser';
import { CircuitView } from '../ui/circuit';
import { DegausserView } from '../ui/degausser';
import { ring } from './breaking';
import { puff } from './juice';
import type { Play } from './features';
import type { Game } from './game';
import type { Hittable } from './breaking';

export interface InfraNode {
  kind: 'breaker' | 'dvr';
  lot: number;
  x: number;
  y: number;
  z: number;
  tier: 0 | 1 | 2 | 3;
}

const UTILITY_ROOMS = new Set(['electrical', 'boiler', 'laundry', 'staff', 'stock']);

/** Locates the physical main breaker panel for a building (basement utility room first, else stockroom). */
export function breakerOf(g: Game, lot: Lot): InfraNode | null {
  const plan = planOf(g.city, lot.id);
  let chosen: { r: Room; y: number } | null = null;
  for (const lv of plan.levels) {
    for (const r of lv.rooms) {
      if (r.kind === 'electrical' || r.kind === 'boiler') { chosen = { r, y: lv.y }; break; }
      if (!chosen && UTILITY_ROOMS.has(r.kind)) chosen = { r, y: lv.y };
    }
    if (chosen && (chosen.r.kind === 'electrical' || chosen.r.kind === 'boiler')) break;
  }
  if (!chosen) return null;
  const f = lotFrame(lot), [x, z] = f.at(chosen.r.u0 + 0.32, chosen.r.v0 + 0.35);
  const d = g.city.districts[g.sim.district(lot.id)];
  const tier = (d.kind === 'downtown' || lot.floors >= 5 ? 3 : d.kind === 'suburb' || d.kind === 'rowhouse' ? 2 : d.kind === 'oldtown' ? 1 : 0) as 0 | 1 | 2 | 3;
  return { kind: 'breaker', lot: lot.id, x, y: chosen.y + 1.35, z, tier };
}

/** Locates the physical backroom CCTV DVR unit for a camera-equipped business. */
export function dvrOf(g: Game, lot: Lot): InfraNode | null {
  const b = g.sim.bizAt(lot.id);
  if (!b || b.faction === 0) return null;
  const sec = securityOf(g.city, b.lot);
  if (sec < 1) return null;
  const plan = planOf(g.city, lot.id);
  const lv = plan.levels.find(v => v.n === 0);
  if (!lv) return null;
  const r = lv.rooms.find(rm => rm.kind === 'stock') ?? lv.rooms.find(rm => rm.kind === 'shop');
  if (!r) return null;
  const f = lotFrame(lot), [x, z] = f.at(r.u1 - 0.42, r.v0 + 0.45);
  const tier = Math.min(3, sec) as 0 | 1 | 2 | 3;
  return { kind: 'dvr', lot: lot.id, x, y: lv.y + 1.05, z, tier };
}

const BREAKER_KEYS = ['cheap', 'standard', 'commercial', 'highsec'] as const;
const DVR_KEYS = ['vhs', 'dual', 'digital', 'vault'] as const;

interface Visuals {
  group: THREE.Group;
  key: string;
}
const visuals = new WeakMap<Game, Visuals>();

function syncVisuals(g: Game) {
  let v = visuals.get(g);
  if (!v) {
    v = { group: new THREE.Group(), key: '' };
    g.interiors.group.add(v.group);
    visuals.set(g, v);
  }
  const here = g.interiors.at(g.player.x, g.player.z);
  const lot = here?.plan.lot;
  const brk = lot ? breakerOf(g, lot) : null;
  const dvr = lot ? dvrOf(g, lot) : null;
  const cut = brk ? isPowerCut(g.sim, brk.lot) : false;
  const wiped = dvr ? isDvrWiped(g.sim, dvr.lot) : false;
  const nearTraces = tracesOf(g.sim).filter(t => Math.hypot(t.x - g.player.x, t.z - g.player.z) < 28);
  const key = `${lot?.id ?? -1}|${cut}|${wiped}|${nearTraces.map(t => t.id).join(',')}`;
  if (key === v.key) return;
  v.key = key;

  while (v.group.children.length) {
    const ch = v.group.children.pop()!;
    if (ch instanceof THREE.Mesh) { ch.geometry.dispose(); (ch.material as THREE.Material).dispose(); }
  }

  if (brk) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.56, 0.16),
      new THREE.MeshLambertMaterial({ color: cut ? 0x2a2826 : 0x56606a }),
    );
    box.position.set(brk.x, brk.y, brk.z);
    v.group.add(box);
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.06, 0.02),
      new THREE.MeshBasicMaterial({ color: cut ? 0x331111 : 0x40ff70 }),
    );
    led.position.set(brk.x, brk.y + 0.18, brk.z + 0.09);
    v.group.add(led);
  }

  if (dvr) {
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.18, 0.34),
      new THREE.MeshLambertMaterial({ color: wiped ? 0x222024 : 0x262a34 }),
    );
    deck.position.set(dvr.x, dvr.y, dvr.z);
    v.group.add(deck);
    const rec = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.04, 0.02),
      new THREE.MeshBasicMaterial({ color: wiped ? 0x223322 : 0xff2828 }),
    );
    rec.position.set(dvr.x + 0.14, dvr.y + 0.02, dvr.z + 0.18);
    v.group.add(rec);
  }

  for (const t of nearTraces) {
    const col = t.kind === 'casing' ? 0xe8c448 : t.kind === 'blood' ? 0x8a1014 : 0x88c8ff;
    const geo = t.kind === 'casing' ? new THREE.CylinderGeometry(0.025, 0.025, 0.07, 6) : new THREE.BoxGeometry(0.22, 0.015, 0.22);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col }));
    mesh.position.set(t.x, t.y + 0.02, t.z);
    v.group.add(mesh);
  }
}

interface SceneWatch {
  linger: Map<number, number>;
  warned: Map<number, number>;
}
const sceneMem = new WeakMap<Game, SceneWatch>();
const sceneWatch = (g: Game) => {
  let w = sceneMem.get(g);
  if (!w) sceneMem.set(g, (w = { linger: new Map(), warned: new Map() }));
  return w;
};

/** Spawns 1-2 investigating police officers at active crime scenes and reacts if the player returns. */
function stepCrimeScenes(g: Game, dt: number) {
  const scenes = activeScenes(g.sim);
  const p = g.player, w = sceneWatch(g), hereLot = g.interiors.at(p.x, p.z)?.plan.lot.id ?? -1;

  // Release cops from expired or far-away scenes.
  for (const a of g.crowd.list) {
    if (!a.kept?.startsWith('scene:')) continue;
    const lot = +a.kept.slice(6);
    const sc = scenes.find(s => s.lot === lot);
    if (!sc || Math.hypot(sc.x - p.x, sc.z - p.z) > 58) {
      a.kept = undefined; a.role = '';
      if (a.mode !== 'down' && a.mode !== 'fight') g.crowd.walkOff(a, lot);
    }
  }

  for (const sc of scenes) {
    const dist = Math.hypot(sc.x - p.x, sc.z - p.z);
    if (dist > 44) { w.linger.delete(sc.lot); continue; }
    const key = `scene:${sc.lot}`;
    const cops = g.crowd.list.filter(a => a.kept === key && a.mode !== 'down');
    if (cops.length < 2) {
      const f = lotFrame(g.city.lots[sc.lot]);
      for (let i = cops.length; i < 2; i++) {
        const off = i === 0 ? -1.1 : 1.1;
        const cop = g.crowd.make('cop', sc.x + f.rx * off, sc.z + f.rz * off, null, sc.lot);
        cop.kept = key; cop.role = 'scene'; cop.mode = 'stand';
        cop.yaw = Math.atan2(-f.nx, -f.nz); cop.rest = cop.yaw;
      }
    }
    if (g.wanted > 0 || !cops.length) continue;
    const lead = cops[0];
    const insideScene = hereLot === sc.lot;
    const closeOutside = dist < 8.5 && Math.abs(p.y - lead.y) < 2;
    if (!insideScene && !closeOutside) {
      w.linger.set(sc.lot, Math.max(0, (w.linger.get(sc.lot) ?? 0) - dt));
      continue;
    }

    // Face the player and track how long they hang around or trespass inside.
    lead.greet = 1.5;
    const prevWarn = w.warned.get(sc.lot) ?? -99;
    const now = g.sim.now();
    const masked = !!maskBonus(g.sim).name;
    const hot = inTheOpen(g.sim).some(h => h.item && !h.covered && contraband(g.sim, h.item));

    if (insideScene || dist < 5.5) {
      const t = (w.linger.get(sc.lot) ?? 0) + dt * (insideScene ? 1.6 : 1);
      w.linger.set(sc.lot, t);
      if ((masked || hot) && t > 1.2) {
        say(g, lead, 'Hold it! You match the description — freeze!', 'alarm');
        g.hooks.toast('Investigating officers at the crime scene spotted you!', 'bad');
        g.setWanted(1);
        w.linger.set(sc.lot, 0);
      } else if (t > 2.2 && now - prevWarn > 0.08) {
        w.warned.set(sc.lot, now);
        say(g, lead, insideScene ? 'Hey! You can’t come back in here — active crime scene!' : 'Police line — step back, active crime scene.', 'alarm');
      } else if (t > 5.5) {
        say(g, lead, 'I told you to clear the scene! Hands up!', 'alarm');
        g.hooks.toast('You lingered at an active crime scene and drew police attention!', 'bad');
        g.setWanted(1);
        w.linger.set(sc.lot, 0);
      }
    } else if (now - prevWarn > 0.15) {
      w.warned.set(sc.lot, now);
      say(g, lead, 'Keep moving — officers are working a crime scene here.', 'alarm');
    }
  }
}

export const infraPlay: Play = {
  step(g, dt) {
    syncVisuals(g);
    stepCrimeScenes(g, dt);
  },
  targets(g, near, out) {
    const p = g.player, here = g.interiors.at(p.x, p.z);
    if (here) {
      const lot = here.plan.lot, floor = levelAt(p.y);
      const brk = breakerOf(g, lot);
      if (brk && levelAt(brk.y - 1) === floor && near(brk.x, brk.z, 2.2)) {
        const cut = isPowerCut(g.sim, lot.id);
        out.push({
          x: brk.x, y: brk.y, z: brk.z,
          label: cut ? 'Main breaker (power cut)' : `Bypass ${BREAKER_GRADES[BREAKER_KEYS[brk.tier]].name.toLowerCase()} (or smash loud)`,
          act: () => {
            if (cut || g.mini) return;
            const grade = BREAKER_GRADES[BREAKER_KEYS[brk.tier]];
            const steady = dexterity(g.sim) * glovesBonus(g.sim).steady;
            const rules = new CircuitRules(grade, steady);
            g.startMini(new CircuitView(rules, s => g.sfx(s)), o => {
              if (o === 'won') {
                cutBuildingPower(g.sim, lot.id, false);
                leavePrint(g.sim, lot.id, { x: brk.x, y: p.y, z: brk.z });
                g.hooks.toast('Power cut silently. Cameras, lasers, and fob locks in this building are offline.', 'good');
                g.hooks.save();
              } else if (o === 'lost') {
                cutBuildingPower(g.sim, lot.id, true);
                leavePrint(g.sim, lot.id, { x: brk.x, y: p.y, z: brk.z });
                puff(g, { x: brk.x, y: brk.y, z: brk.z }, 'spark');
                g.sfx('crash', 0.9, brk);
                ring(g, brk);
                g.hooks.toast('Short circuit! The breaker blew loud—power is out, but somebody heard it.', 'bad');
              }
            });
          },
        });
      }

      const dvr = dvrOf(g, lot);
      if (dvr && levelAt(dvr.y - 0.5) === floor && near(dvr.x, dvr.z, 2.2)) {
        const wiped = isDvrWiped(g.sim, lot.id);
        out.push({
          x: dvr.x, y: dvr.y, z: dvr.z,
          label: wiped ? 'CCTV DVR (wiped)' : `Wipe ${DVR_GRADES[DVR_KEYS[dvr.tier]].name.toLowerCase()} (or smash loud)`,
          act: () => {
            if (wiped || g.mini) return;
            const grade = DVR_GRADES[DVR_KEYS[dvr.tier]];
            const steady = dexterity(g.sim) * glovesBonus(g.sim).steady;
            const rules = new DegausserRules(grade, steady);
            g.startMini(new DegausserView(rules, s => g.sfx(s)), o => {
              if (o === 'won') {
                const had = wipeBackroomDvr(g.sim, lot.id, false);
                leavePrint(g.sim, lot.id, { x: dvr.x, y: p.y, z: dvr.z });
                g.hooks.toast(had ? 'Security footage erased cleanly.' : 'DVR wiped. Cameras here won\'t log footage for 24h.', 'good');
                g.hooks.save();
              } else if (o === 'lost') {
                g.sfx('alert');
                ring(g, dvr);
                g.hooks.toast('Tamper alarm chirped! Smash it or get out.', 'bad');
              }
            });
          },
        });
      }
    }

    // Physical forensic traces nearby can be collected/wiped cleanly.
    for (const t of tracesOf(g.sim)) {
      if (Math.abs(t.y - p.y) > 1.2 || !near(t.x, t.z, 2.0)) continue;
      const label = t.kind === 'casing' ? 'Pick up spent casing' : t.kind === 'blood' ? 'Wipe blood trace' : 'Wipe fingerprints';
      out.push({
        x: t.x, y: t.y + 0.15, z: t.z, label,
        act: () => {
          if (cleanTrace(g.sim, t.id)) {
            g.sfx('pin');
            g.hooks.toast(t.kind === 'casing' ? 'Spent casing pocketed.' : 'Scene trace wiped clean.', 'good');
          }
        },
      });
    }
  },
  breakables(g) {
    const out: Hittable[] = [];
    const here = g.interiors.at(g.player.x, g.player.z);
    if (!here) return out;
    const lot = here.plan.lot;
    const brk = breakerOf(g, lot);
    if (brk && !isPowerCut(g.sim, lot.id)) {
      out.push({
        site: 'breaker' as Hittable['site'], id: lot.id, i: 0,
        x0: brk.x - 0.3, y0: brk.y - 0.35, z0: brk.z - 0.25,
        x1: brk.x + 0.3, y1: brk.y + 0.35, z1: brk.z + 0.25,
      });
    }
    const dvr = dvrOf(g, lot);
    if (dvr && !isDvrWiped(g.sim, lot.id)) {
      out.push({
        site: 'dvr' as Hittable['site'], id: lot.id, i: 0,
        x0: dvr.x - 0.3, y0: dvr.y - 0.2, z0: dvr.z - 0.25,
        x1: dvr.x + 0.3, y1: dvr.y + 0.2, z1: dvr.z + 0.25,
      });
    }
    return out;
  },
};

/** Helper to drop a casing when the player fires a gun indoors or outdoors. */
export function dropCasingHere(g: Game) {
  const here = g.interiors.at(g.player.x, g.player.z);
  const lot = here ? lotOf(here.plan.lot.id) : g.corner().district;
  // Use building lot if inside, else -1 (street).
  const targetLot = here ? here.plan.lot.id : -1;
  void lot;
  if (targetLot >= 0) {
    const jitter = () => (Math.random() - 0.5) * 0.5;
    leavePrint(g.sim, targetLot, { x: g.player.x, y: g.player.y, z: g.player.z });
    import('../sim/infra').then(m => m.addTrace(g.sim, 'casing', targetLot, { x: g.player.x + jitter(), y: g.player.y, z: g.player.z + jitter() }));
  }
}
