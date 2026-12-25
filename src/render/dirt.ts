import * as THREE from 'three';
import { Rng, hashSeed } from '../core/rng';
import { stainPaint, webPaint } from '../interiors/decay';
import type { Game } from '../game/game';
import { MAX_DECALS_PER_ROOM, dirtAt, isDirtPlace, placeAt, roomDirtSpots, scrubbedSpots } from '../sim/dirt';
import { WALL, lotFrame, within } from '../world/city';
import type { Level, Room } from '../world/interior';
import { MeshBuilder } from './mesh';

/**
 * Dynamic dirt overlay for places the player owns or rents. Reuses the exact stain and cobweb decals from
 * src/interiors/decay.ts on the shared worldMaterial (one draw call total, no new materials, no floor rebuilds).
 * Rebuilt only when a loaded dirty place's dirt bucket, scrubbed spots, or machines change.
 */
export class DirtView {
  readonly mesh: THREE.Mesh;
  private key = '';
  /** Last drawn decal counts by room key, for tests and performance checks. */
  lastCounts = new Map<string, number>();

  constructor(material: THREE.Material) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(g: Game) {
    const { sim, city, interiors } = g;
    let key = '';
    const furn = sim.state.furn;

    for (const active of interiors.active.values()) {
      const lotId = active.plan.lot.id;
      for (const n of active.floors.keys()) {
        const level = active.plan.levels.find(v => v.n === n);
        if (!level) continue;
        const rooms = level.rooms;
        for (let idx = 0; idx < rooms.length; idx++) {
          const room = rooms[idx];
          const place = placeAt(sim, lotId, n, room.place);
          if (!isDirtPlace(sim, place) || room.kind === 'stairs' || room.kind === 'hut') continue;
          const d = dirtAt(sim, place);
          if (d < 8) continue;
          const bucket = Math.floor(d / 4);
          const scrubbed = scrubbedSpots(sim, place);
          let mach = 0;
          for (let i = 0; i < furn.length; i++) {
            const f = furn[i];
            if (f.lot === place) mach = (mach * 31 + f.id * 4 + (f.left > 0 ? 2 : 0) + (f.done > 0 ? 1 : 0)) | 0;
          }
          key += `${lotId}:${n}:${idx}:${bucket}:${scrubbed.length}:${scrubbed[scrubbed.length - 1] ?? ''}:${mach}|`;
        }
      }
    }

    if (key === this.key) return;
    this.key = key;
    this.lastCounts.clear();
    this.mesh.geometry.dispose();
    if (!key) {
      this.mesh.geometry = new THREE.BufferGeometry();
      this.mesh.visible = false;
      return;
    }

    const m = new MeshBuilder();
    for (const active of interiors.active.values()) {
      const lotId = active.plan.lot.id;
      for (const n of active.floors.keys()) {
        const level = active.plan.levels.find(v => v.n === n);
        if (!level) continue;
        const rooms = level.rooms;
        for (let idx = 0; idx < rooms.length; idx++) {
          const room = rooms[idx];
          const place = placeAt(sim, lotId, n, room.place);
          if (!isDirtPlace(sim, place) || room.kind === 'stairs' || room.kind === 'hut') continue;
          const d = dirtAt(sim, place);
          if (d < 8) continue;
          const count = drawRoomDirt(m, sim, city, lotId, level, room, idx, d);
          this.lastCounts.set(`${lotId}:${level.n}:${idx}`, count);
        }
      }
    }
    this.mesh.geometry = m.build();
    this.mesh.visible = m.triangles > 0;
  }
}

/** Draws floor stains (door, machine, general), lower wall grime, and corner webs for one room, strictly capped. */
export function drawRoomDirt(m: MeshBuilder, sim: Game['sim'], city: Game['city'], lotId: number, level: Level, room: Room, idx: number, dirt: number): number {
  const l = city.lots[lotId], f = lotFrame(l), y = level.y, top = y + (room.high ?? level.ceil), glow = 0.8;
  const P = (u: number, h: number, v: number): [number, number, number] => { const [x, z] = f.at(u, v); return [x, h, z]; };
  const R = (n: number): [number, number, number] => [f.rx * n, 0, f.rz * n];
  const N = (n: number): [number, number, number] => [f.nx * n, 0, f.nz * n];
  const r = new Rng(hashSeed(`${city.seed}:dirtdraw:${room.place}:${idx}`));
  const intensity = Math.max(0, Math.min(1, (dirt - 8) / 92));
  let drawn = 0;

  // 1. Floor stains (near doors, near busy machines, and scattered grime).
  const spots = roomDirtSpots(sim, lotId, level, room, idx);
  for (let i = 0; i < spots.length && drawn < MAX_DECALS_PER_ROOM; i++) {
    const s = spots[i];
    const paint = stainPaint(r, glow);
    // Fade visual contrast gently as dirt rises: lighter at low dirt, darker when filthy.
    const shade = 0.65 + 0.35 * s.strength;
    m.quad(P(s.u - s.w / 2, y + 0.028 + i * 0.001, s.v - s.d / 2), R(s.w), N(s.d), 1, 1, paint, shade);
    drawn++;
  }

  // 2. Low wall grime when dirty (40+), capped to keep decals light.
  if (dirt >= 40 && drawn < MAX_DECALS_PER_ROOM) {
    const wallBudget = Math.min(3, Math.ceil(((dirt - 40) / 60) * 3), MAX_DECALS_PER_ROOM - drawn);
    const W = room.u1 - room.u0, D = room.v1 - room.v0;
    const walls: { u0: number; v0: number; u1: number; v1: number; e: [number, number, number]; len: number }[] = [
      { u0: room.u0 + 0.3, v0: room.v1 - 0.016, u1: room.u1 - 0.3, v1: room.v1 - 0.016, e: R(1), len: W - 0.6 },
      { u0: room.u0 + 0.016, v0: room.v0 + 0.3, u1: room.u0 + 0.016, v1: room.v1 - 0.3, e: N(1), len: D - 0.6 },
      { u0: room.u1 - 0.016, v0: room.v1 - 0.3, u1: room.u1 - 0.016, v1: room.v0 + 0.3, e: N(-1), len: D - 0.6 },
    ];
    for (let i = 0; i < wallBudget && i < walls.length && drawn < MAX_DECALS_PER_ROOM; i++) {
      const w = walls[i];
      if (w.len < 1.2) continue;
      if (!within(l, w.u0, w.v0, WALL) || !within(l, w.u1, w.v1, WALL)) continue;
      const span = Math.min(1.5, w.len * 0.45), off = r.range(0, Math.max(0.01, w.len - span)), h = r.range(0.32, 0.62) * (0.6 + 0.4 * intensity);
      const base = P(w.u0, y + 0.02, w.v0);
      const start: [number, number, number] = [base[0] + w.e[0] * off, base[1], base[2] + w.e[2] * off];
      m.quad(start, [w.e[0] * span, 0, w.e[2] * span], [0, h, 0], 1, 1, stainPaint(r, glow), 0.72 + 0.23 * intensity);
      drawn++;
    }
  }

  // 3. Corner cobwebs when very dirty (65+), reusing webPaint from decay.ts.
  if (dirt >= 65 && drawn < MAX_DECALS_PER_ROOM) {
    const W = room.u1 - room.u0, D = room.v1 - room.v0, s = Math.min(0.7, W / 3, D / 3) * (0.7 + 0.3 * ((dirt - 65) / 35));
    const webBudget = Math.min(2, dirt >= 82 ? 2 : 1, MAX_DECALS_PER_ROOM - drawn);
    const corners: [number, number, number, number][] = [
      [room.u0, room.v1, 1, -1],
      [room.u1, room.v1, -1, -1],
      [room.u0, room.v0, 1, 1],
      [room.u1, room.v0, -1, 1],
    ];
    let webs = 0;
    for (const [u, v, du, dv] of corners) {
      if (webs >= webBudget || drawn >= MAX_DECALS_PER_ROOM) break;
      if (!within(l, u + du * s, v + dv * s, WALL)) continue;
      const a = P(u + du * s, top - s * 0.55, v), b = P(u, top - s * 0.55, v + dv * s);
      const [p, q] = du * dv > 0 ? [a, b] : [b, a];
      m.quad(p, [q[0] - p[0], 0, q[2] - p[2]], [0, s * 0.54, 0], 1, 1, webPaint(glow));
      webs++;
      drawn++;
    }
  }

  return drawn;
}
