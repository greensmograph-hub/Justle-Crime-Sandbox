/**
 * 3D world gameplay, targets, actors, vehicles, and floating markers for all 9 side job types
 * (clean, haul, flyer, watch, repo, sabotage, drop, papers, tail).
 */
import { dist2 } from '../core/rng';
import { is } from '../sim/persona';
import { failSideJob, sideJobsOf, type SideJob } from '../sim/sidejobs';
import { lotOf, lotPoint, shopLevel } from '../world/city';
import { placeY, roomsOf } from '../world/interior';
import type { Actor } from './actors';
import type { CarKind } from './carPhysics';
import { leaveCar } from './drive';
import { place as placeCar } from './exporter';
import type { Play } from './features';
import type { Game, Near, Target } from './game';
import { doorway, type Marker } from './markers';
import { spotsIn } from './missions';
import type { Car } from './traffic';

interface Live {
  /** Mess spots generated inside a shop for 'clean' jobs, keyed by job id. */
  cleanSpots: Map<number, { x: number; y: number; z: number; done: boolean }[]>;
  /** Spawned repo target cars, keyed by job id. */
  repoCars: Map<number, Car>;
  /** Spawned troublemaker actor for 'watch' jobs, keyed by job id. */
  watchTrouble: Map<number, { a: Actor; handled: boolean }>;
  /** Spawned tail target actor + blow-cover timer, keyed by job id. */
  tailTargets: Map<number, { a: Actor; closeTime: number; destIdx: number }>;
}

const games = new WeakMap<Game, Live>();
const liveOf = (g: Game): Live => {
  let s = games.get(g);
  if (!s) games.set(g, s = { cleanSpots: new Map(), repoCars: new Map(), watchTrouble: new Map(), tailTargets: new Map() });
  return s;
};

/** Marks a job done with sound + toast feedback. */
function finishJob(g: Game, j: SideJob, msg: string) {
  j.progress = j.need;
  j.done = true;
  g.sfx('done');
  g.hooks.toast(msg, 'good');
  g.hooks.save();
}

/** Ensures 4 mess spots exist inside the shop for a 'clean' job when the room is loaded. */
function ensureCleanSpots(g: Game, s: Live, j: SideJob) {
  if (s.cleanSpots.has(j.id)) return s.cleanSpots.get(j.id)!;
  const l = g.city.lots[lotOf(j.targetLot)], level = shopLevel(l);
  if (!g.interiors.active.get(l.id)?.floors.has(level)) return null;
  const room = roomsOf(g.city, l.id)[0]; if (!room) return null;
  const y = placeY(g.city, l.id);
  const pts = spotsIn(g, l, room, y, 16);
  const chosen: { x: number; y: number; z: number; done: boolean }[] = [];
  for (const pt of pts) {
    if (chosen.every(c => dist2(c.x, c.z, pt.x, pt.z) > 1.8 * 1.8)) {
      chosen.push({ x: pt.x, y, z: pt.z, done: false });
      if (chosen.length >= j.need) break;
    }
  }
  while (chosen.length < j.need) {
    const p = lotPoint(l, 2 + chosen.length * 0.8);
    chosen.push({ x: p.x, y, z: p.z, done: false });
  }
  // Respect already-cleaned progress (e.g. across save reload).
  for (let i = 0; i < Math.min(j.progress, chosen.length); i++) chosen[i].done = true;
  s.cleanSpots.set(j.id, chosen);
  return chosen;
}

/** Updates active watch, repo, and tail jobs every frame. */
function stepJobs(g: Game, dt: number) {
  const s = liveOf(g), list = sideJobsOf(g.sim).list;
  const activeIds = new Set(list.map(j => j.id));

  // Cleanup entries for finished/expired jobs.
  for (const id of [...s.cleanSpots.keys()]) if (!activeIds.has(id)) s.cleanSpots.delete(id);
  for (const [id, c] of [...s.repoCars]) {
    if (!activeIds.has(id)) { s.repoCars.delete(id); if (c !== g.driving && g.traffic.cars.includes(c)) c.hot = undefined; }
  }
  for (const [id, wt] of [...s.watchTrouble]) {
    if (!activeIds.has(id)) { if (wt.a.kept === `watch:${id}`) wt.a.kept = undefined; s.watchTrouble.delete(id); }
  }
  for (const [id, tt] of [...s.tailTargets]) {
    if (!activeIds.has(id)) { if (tt.a.kept === `tail:${id}`) tt.a.kept = undefined; s.tailTargets.delete(id); }
  }

  for (const j of list) {
    if (j.done) continue;

    // 1. Door watch shift
    if (j.kind === 'watch') {
      const door = lotPoint(g.city.lots[lotOf(j.targetLot)], -1);
      const nearDoor = dist2(g.player.x, g.player.z, door.x, door.z) < 15 * 15;
      const wt = s.watchTrouble.get(j.id);
      if (wt && !wt.handled && (wt.a.mode === 'down' || wt.a.mode === 'flee' || !g.crowd.list.includes(wt.a))) {
        wt.handled = true;
        g.hooks.toast('Troublemaker handled — finish your shift.', 'good');
      }
      if (nearDoor && !g.driving) {
        j.progress = Math.min(j.need, j.progress + dt);
        // Spawn a rowdy troublemaker halfway through the shift.
        if (j.progress >= j.need * 0.45 && !wt) {
          const sp = lotPoint(g.city.lots[lotOf(j.targetLot)], -5);
          const a = g.crowd.make('civ', sp.x, sp.z, null, j.targetLot);
          Object.assign(a, { kept: `watch:${j.id}`, title: 'Rowdy troublemaker', mode: 'stand', hp: 65, full: 65 });
          s.watchTrouble.set(j.id, { a, handled: false });
          g.sfx('whistle', 0.6);
          g.hooks.toast('A rowdy troublemaker is making a scene at the door! Talk them down (E) or toss them out.', 'bad');
        }
        if (j.progress >= j.need && (!s.watchTrouble.get(j.id) || s.watchTrouble.get(j.id)!.handled)) {
          finishJob(g, j, `Door watch shift at ${g.sim.lotName(j.targetLot)} complete! Collect your pay in Jobs.`);
        }
      }
    }

    // 2. Repo job
    if (j.kind === 'repo' && j.carX !== undefined && j.carZ !== undefined) {
      let c = s.repoCars.get(j.id);
      if (c && !g.traffic.cars.includes(c)) { s.repoCars.delete(j.id); c = undefined; }
      if (!c && dist2(g.player.x, g.player.z, j.carX, j.carZ) < 85 * 85) {
        const placed = placeCar(g, { x: j.carX, z: j.carZ, yaw: 0 }, (j.carKind ?? 'sedan') as CarKind, { paint: 0 });
        if (placed) {
          if (j.carColor !== undefined) placed.color = j.carColor;
          s.repoCars.set(j.id, placed);
          c = placed;
        }
      }
      if (c) {
        const drop = lotPoint(g.city.lots[lotOf(j.giverLot)], -3);
        if (dist2(c.x, c.z, drop.x, drop.z) < 20 * 20 && Math.abs(c.speed) < 3) {
          if (g.driving === c) leaveCar(g);
          g.traffic.cars = g.traffic.cars.filter(o => o !== c);
          if (g.lastCar === c) g.lastCar = null;
          s.repoCars.delete(j.id);
          finishJob(g, j, `Repo car delivered to ${g.sim.lotName(j.giverLot)}! Collect your pay in Jobs.`);
        }
      }
    }

    // 3. Tail & watch
    if (j.kind === 'tail' && j.spots && j.spots.length >= 2) {
      let tt = s.tailTargets.get(j.id);
      if (tt && !g.crowd.list.includes(tt.a)) { s.tailTargets.delete(j.id); tt = undefined; }
      const start = j.spots[0];
      if (!tt && dist2(g.player.x, g.player.z, start.x, start.z) < 60 * 60) {
        const a = g.crowd.make('civ', start.x, start.z, null);
        Object.assign(a, { kept: `tail:${j.id}`, title: 'Target (keep distance)', mode: 'walk', pace: 0.9 });
        tt = { a, closeTime: 0, destIdx: 1 };
        s.tailTargets.set(j.id, tt);
        g.hooks.toast('Target spotted — stay 8–32m behind them without blowing cover.', 'info');
      }
      if (tt) {
        if (tt.a.mode === 'down') {
          failSideJob(g.sim, j.id, 'Target was knocked out.');
          s.tailTargets.delete(j.id);
          continue;
        }
        // Keep the target walking steadily between the two route spots.
        const goal = j.spots[tt.destIdx];
        const dx = goal.x - tt.a.x, dz = goal.z - tt.a.z, dGoal = Math.hypot(dx, dz);
        if (dGoal < 3) {
          tt.destIdx = tt.destIdx === 1 ? 0 : 1;
        } else if (tt.a.mode === 'walk') {
          const step = Math.min(dGoal, 1.55 * dt);
          tt.a.yaw = Math.atan2(-dx, -dz);
          tt.a.x += (dx / dGoal) * step;
          tt.a.z += (dz / dGoal) * step;
          tt.a.y = g.ground(tt.a.x, tt.a.z);
        }
        const dPlayer = Math.hypot(g.player.x - tt.a.x, g.player.z - tt.a.z);
        if (dPlayer < 4.5) {
          tt.closeTime += dt;
          if (tt.closeTime > 3) {
            tt.a.mode = 'flee';
            tt.a.kept = undefined;
            s.tailTargets.delete(j.id);
            failSideJob(g.sim, j.id, 'You got too close and blew your cover!');
            continue;
          }
        } else {
          tt.closeTime = Math.max(0, tt.closeTime - dt);
          if (dPlayer >= 5 && dPlayer <= 36) {
            j.progress = Math.min(j.need, j.progress + dt);
            if (j.progress >= j.need) {
              tt.a.kept = undefined;
              s.tailTargets.delete(j.id);
              finishJob(g, j, 'Got all the intel on the target! Collect your pay in Jobs.');
            }
          }
        }
      }
    }
  }
}

/** Serves legal papers to a target ped, handling hothead reactions. */
export function servePapers(g: Game, j: SideJob, actor?: Actor) {
  const p = j.targetPerson !== undefined ? g.sim.state.people[j.targetPerson] : undefined;
  const hot = p && is(p, 'hothead');
  if (hot && actor && actor.mode !== 'down') {
    actor.mode = 'fight';
    actor.temper = 20;
    g.hooks.toast(`${p.first} tore up the envelope and took a swing at you — papers still count as served!`, 'bad');
  } else {
    g.hooks.toast(`Served legal notice to ${p ? g.sim.name(p) : 'the target'}. Collect your pay in Jobs.`, 'good');
  }
  finishJob(g, j, `Papers served! Collect ${j.pay > 0 ? `$${j.pay}` : 'pay'} in Jobs.`);
}

export const sideJobsPlay: Play = {
  step: stepJobs,

  targets(g: Game, near: Near, out: Target[]) {
    const s = liveOf(g), p = g.player;
    for (const j of sideJobsOf(g.sim).list) {
      if (j.done) continue;

      // 1. Clean-up spots inside shop
      if (j.kind === 'clean') {
        const spots = ensureCleanSpots(g, s, j);
        if (!spots) continue;
        for (const sp of spots) {
          if (sp.done || Math.abs(sp.y - p.y) > 1.8 || !near(sp.x, sp.z, 2.4)) continue;
          out.push({
            x: sp.x, y: sp.y + 0.4, z: sp.z,
            label: `Scrub mess (${j.progress}/${j.need})`,
            act: () => {
              sp.done = true;
              j.progress++;
              g.sfx('trowel', 0.85);
              if (j.progress >= j.need) finishJob(g, j, `${g.sim.lotName(j.targetLot)} is spotless! Collect your pay in Jobs.`);
              else g.hooks.toast(`Cleaned spot ${j.progress} of ${j.need}.`, 'info');
            },
          });
        }
      }

      // 2. Crate haul pickup & drop-off
      if (j.kind === 'haul' && j.fromLot !== undefined) {
        if (!j.pickedUp) {
          const at = lotPoint(g.city.lots[lotOf(j.fromLot)], -1.4);
          if (near(at.x, at.z, 3.2)) {
            out.push({
              x: at.x, y: p.y + 0.9, z: at.z,
              label: `Load supply crates (${j.need})`,
              act: () => {
                j.pickedUp = true;
                j.progress = 1;
                g.sfx('pickup');
                g.hooks.toast(`Crates loaded — deliver them to ${g.sim.lotName(j.targetLot)}.`, 'good');
                const dest = lotPoint(g.city.lots[lotOf(j.targetLot)], 0);
                g.waypoint = { x: dest.x, z: dest.z, label: g.sim.lotName(j.targetLot) };
              },
            });
          }
        } else {
          const at = lotPoint(g.city.lots[lotOf(j.targetLot)], -1.4);
          if (near(at.x, at.z, 3.5)) {
            out.push({
              x: at.x, y: p.y + 0.9, z: at.z,
              label: `Unload supply crates at ${g.sim.lotName(j.targetLot)}`,
              act: () => {
                g.sfx('drop');
                finishJob(g, j, `Crates delivered to ${g.sim.lotName(j.targetLot)}! Collect your pay in Jobs.`);
              },
            });
          }
        }
      }

      // 3. Flyer wheatpasting spots
      if (j.kind === 'flyer' && j.spots) {
        for (const sp of j.spots) {
          if (sp.done || !near(sp.x, sp.z, 2.8)) continue;
          out.push({
            x: sp.x, y: p.y + 1.2, z: sp.z,
            label: `Paste promo flyer (${j.progress}/${j.need})`,
            act: () => {
              sp.done = true;
              j.progress++;
              g.sfx('trowel', 0.75);
              if (j.progress >= j.need) finishJob(g, j, `All ${j.need} flyers up! Collect your pay in Jobs.`);
              else g.hooks.toast(`Flyer ${j.progress} of ${j.need} pasted.`, 'info');
            },
          });
        }
      }

      // 4. Door watch troublemaker talk-down
      if (j.kind === 'watch') {
        const wt = s.watchTrouble.get(j.id);
        if (wt && !wt.handled && wt.a.mode !== 'down' && near(wt.a.x, wt.a.z, 3.0)) {
          out.push({
            x: wt.a.x, y: wt.a.y + 1.5, z: wt.a.z,
            label: 'Tell troublemaker to take a walk',
            act: () => {
              wt.handled = true;
              wt.a.mode = 'flee';
              wt.a.hold = 12;
              wt.a.kept = undefined;
              g.sfx('done', 0.6);
              g.hooks.toast('You talked them down and sent them packing.', 'good');
            },
          });
        }
      }

      // 5. Quiet sabotage (camera/breaker box inside or at back of target shop)
      if (j.kind === 'sabotage') {
        const at = lotPoint(g.city.lots[lotOf(j.targetLot)], 1.2);
        if (near(at.x, at.z, 3.5)) {
          out.push({
            x: at.x, y: p.y + 1.3, z: at.z,
            label: `Cut security wire at ${g.sim.lotName(j.targetLot)}`,
            act: () => {
              g.sfx('snip');
              const witnessed = g.crowd.list.some(a => (a.kind === 'cop' || a.kind === 'clerk') && a.mode !== 'down' && dist2(a.x, a.z, p.x, p.z) < 12 * 12);
              if (witnessed) {
                g.commit(12);
                g.hooks.toast('Someone saw you tampering with the wiring! Clear out!', 'bad');
              }
              finishJob(g, j, `Sabotaged ${g.sim.lotName(j.targetLot)}! Collect your pay in Jobs.`);
            },
          });
        }
      }

      // 6. Alley dead drop
      if (j.kind === 'drop' && j.spots?.[0]) {
        const sp = j.spots[0];
        if (!sp.done && near(sp.x, sp.z, 3.0)) {
          out.push({
            x: sp.x, y: p.y + 0.8, z: sp.z,
            label: 'Stash dead-drop package',
            act: () => {
              sp.done = true;
              g.sfx('drop');
              const copNear = g.crowd.list.some(a => a.kind === 'cop' && a.mode !== 'down' && dist2(a.x, a.z, p.x, p.z) < 18 * 18);
              if (copNear) {
                g.commit(10);
                g.hooks.toast('A cop spotted you stashing the package!', 'bad');
              }
              finishJob(g, j, 'Dead drop stashed cleanly! Collect your pay in Jobs.');
            },
          });
        }
      }

      // 7. Serve legal papers directly in the world
      if (j.kind === 'papers' && j.targetPerson !== undefined) {
        const a = g.crowd.list.find(o => o.person?.id === j.targetPerson && o.mode !== 'down');
        if (a && near(a.x, a.z, 3.2)) {
          out.push({
            x: a.x, y: a.y + 1.5, z: a.z,
            label: `Serve legal papers to ${g.sim.name(a.person!)}`,
            act: () => servePapers(g, j, a),
          });
        }
      }
    }
  },

  markers(g: Game): Marker[] {
    const s = liveOf(g), out: Marker[] = [];
    for (const j of sideJobsOf(g.sim).list) {
      if (j.done) continue;
      if (j.kind === 'clean') {
        const spots = s.cleanSpots.get(j.id);
        const inside = g.roomAt(g.player.x, g.player.z, g.player.y)?.building === j.targetLot;
        if (inside && spots) {
          for (const sp of spots) if (!sp.done) out.push({ x: sp.x, y: sp.y + 1.2, z: sp.z, kind: 'mark' });
        } else {
          out.push({ ...doorway(g, j.targetLot), kind: 'mark' });
        }
      } else if (j.kind === 'haul') {
        const lot = j.pickedUp ? j.targetLot : (j.fromLot ?? j.targetLot);
        out.push({ ...doorway(g, lot), kind: j.pickedUp ? 'drop' : 'pickup' });
      } else if (j.kind === 'flyer' && j.spots) {
        for (const sp of j.spots) if (!sp.done) out.push({ x: sp.x, y: 2.2, z: sp.z, kind: 'mark' });
      } else if (j.kind === 'watch') {
        out.push({ ...doorway(g, j.targetLot), kind: 'meet' });
      } else if (j.kind === 'repo') {
        const c = s.repoCars.get(j.id);
        if (c && g.driving === c) out.push({ ...doorway(g, j.giverLot), kind: 'drop' });
        else if (c) out.push({ x: c.x, y: c.y + 2.2, z: c.z, kind: 'mark' });
        else if (j.carX !== undefined && j.carZ !== undefined) out.push({ x: j.carX, y: 2.2, z: j.carZ, kind: 'mark' });
      } else if (j.kind === 'sabotage') {
        out.push({ ...doorway(g, j.targetLot), kind: 'mark' });
      } else if (j.kind === 'drop' && j.spots?.[0]) {
        out.push({ x: j.spots[0].x, y: 2.2, z: j.spots[0].z, kind: 'drop' });
      } else if (j.kind === 'papers') {
        out.push({ ...doorway(g, j.targetLot), kind: 'meet' });
      } else if (j.kind === 'tail') {
        const tt = s.tailTargets.get(j.id);
        if (tt) out.push({ x: tt.a.x, y: tt.a.y + 2.3, z: tt.a.z, kind: 'meet' });
        else if (j.spots?.[0]) out.push({ x: j.spots[0].x, y: 2.2, z: j.spots[0].z, kind: 'meet' });
      }
    }
    return out;
  },

  home(g: Game) {
    games.delete(g);
  },
};
