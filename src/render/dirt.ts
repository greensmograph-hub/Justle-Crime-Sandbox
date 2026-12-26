import * as THREE from 'three';
import { Rng, hashSeed } from '../core/rng';
import type { Game } from '../game/game';
import { patchesFor, toolOut } from '../game/dirt';
import { FULL, GRID, dirtAt, isDirtPlace, placeAt, wipedOf, type Patch } from '../sim/dirt';
import { GrimeMesh, grimeMaterial, type V3 } from './grime';

/**
 * What there is to clean in places the player owns or rents: stains and litter on the floor, marks up the walls and
 * cobwebs, each wiped away a square at a time (sim/dirt.ts). One mesh and one draw call over the whole building, rebuilt
 * only when something is wiped or the dirt changes.
 */
const STAINS = [0x4a3016, 0x2e2212, 0x1e1a10, 0x54380e, 0x2c2a08], SCRAPS = [0xd8d2c0, 0xb89a68, 0x8a3a2a, 0x3a5a7a, 0x6a5a40, 0x2a241c];

export class DirtView {
  readonly mesh: THREE.Mesh;
  private key = '';
  private draw = new GrimeMesh();
  /** Patches drawn in each room, by room key, for tests and performance checks. */
  lastCounts = new Map<string, number>();

  constructor() {
    this.mesh = new THREE.Mesh(this.draw.geometry, grimeMaterial());
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 1;
  }

  update(g: Game, dt = 0) {
    const { sim, interiors } = g;
    const sense = (this.mesh.material as THREE.ShaderMaterial).uniforms.uSense, want = toolOut(g)?.sense ? 1 : 0;
    sense.value += (want - sense.value) * Math.min(1, dt * 10);
    (this.mesh.material as THREE.ShaderMaterial).uniforms.uPulse.value += dt;

    const shown: { place: number; lot: number; patches: Patch[] }[] = [], seen = new Set<string>();
    let key = '';
    for (const active of interiors.active.values()) {
      const lot = active.plan.lot.id;
      for (const n of active.floors.keys()) {
        const level = active.plan.levels.find(v => v.n === n);
        if (!level) continue;
        for (const room of level.rooms) {
          const place = placeAt(sim, lot, n, room.place);
          if (!isDirtPlace(sim, place) || dirtAt(sim, place) <= 0 || seen.has(`${lot}:${n}:${place}`)) continue;
          seen.add(`${lot}:${n}:${place}`);
          const patches = patchesFor(g, place).filter(p => p.level === n);
          let h = patches.length;
          for (const p of patches) h = (Math.imul(h, 31) + wipedOf(sim, place, p.id) + Math.round(p.strength * 40)) | 0;
          key += `${lot}:${n}:${place}:${h}|`;
          shown.push({ place, lot, patches });
        }
      }
    }
    if (key === this.key) return;
    this.key = key;
    this.lastCounts.clear();
    this.draw.clear();
    for (const { place, lot, patches } of shown) {
      for (const p of patches) {
        const wiped = wipedOf(sim, place, p.id);
        if (wiped === FULL) continue;
        paintPatch(this.draw, p, wiped, sim.city.seed);
        const room = `${lot}:${p.level}:${p.roomIndex}`;
        this.lastCounts.set(room, (this.lastCounts.get(room) ?? 0) + 1);
      }
    }
    this.mesh.geometry = this.draw.build(this.mesh.geometry);
    this.mesh.visible = this.draw.triangles > 0;
  }
}

/** One patch with what is left on it, thinning out softly round the squares that have been wiped. */
function paintPatch(m: GrimeMesh, p: Patch, wiped: number, seed: number) {
  const r = new Rng(hashSeed(`${seed}:paint:${p.id}`));
  const left = (i: number, j: number) => (wiped & (1 << (j * GRID + i)) ? 0 : 1);
  /** How much is left at a corner of the grid: the average of the squares that meet there. */
  const corner = (i: number, j: number) => {
    let sum = 0, n = 0;
    for (let y = Math.max(0, j - 1); y <= Math.min(GRID - 1, j); y++) for (let x = Math.max(0, i - 1); x <= Math.min(GRID - 1, i); x++) { sum += left(x, y); n++; }
    return sum / n;
  };
  const at = (s: number, t: number, off: number): V3 => [p.o[0] + p.a[0] * s + p.b[0] * t + p.n[0] * off, p.o[1] + p.a[1] * s + p.b[1] * t + p.n[1] * off, p.o[2] + p.a[2] * s + p.b[2] * t + p.n[2] * off];
  const web = p.kind === 'web';
  const layer = (color: number, alpha: number, off: number, flipS: boolean, flipT: boolean) => {
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const c = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
      if (!c.some(v => v > 0)) continue;
      const s0 = i / GRID, s1 = (i + 1) / GRID, t0 = j / GRID, t1 = (j + 1) / GRID, u = (s: number) => (flipS ? 1 - s : s), v = (t: number) => (flipT ? 1 - t : t);
      m.quad([at(s0, t0, off), at(s1, t0, off), at(s1, t1, off), at(s0, t1, off)], [[u(s0), v(t0)], [u(s1), v(t0)], [u(s1), v(t1)], [u(s0), v(t1)]], web ? 'web' : 'stain', color, c.map(k => k * alpha), 0.55);
    }
  };
  const tone = STAINS[r.int(0, STAINS.length - 1)];
  if (web) { layer(0xe4e0d4, 0.95, 0, false, false); return; }
  layer(tone, 0.8 + 0.2 * p.strength, 0, r.chance(0.5), r.chance(0.5));
  // Filth is built up in two coats.
  if (p.strength > 0.45) layer(STAINS[r.int(0, STAINS.length - 1)], 0.5 + p.strength * 0.5, 0.002, r.chance(0.5), true);
  if (p.kind === 'wall') return;

  // Litter lying in it: scraps of paper, bottle caps and crumbs, each gone with the square it is on.
  const w = Math.hypot(...p.a), h = Math.hypot(...p.b);
  for (let k = 0, n = Math.round(2 + p.strength * 9); k < n; k++) {
    const s = r.range(0.14, 0.86), t = r.range(0.14, 0.86), turn = r.range(0, Math.PI), size = r.range(0.018, 0.05), color = SCRAPS[r.int(0, SCRAPS.length - 1)], tall = r.range(0.006, 0.022);
    if (!left(Math.floor(s * GRID), Math.floor(t * GRID))) continue;
    const c = Math.cos(turn) * size, q = Math.sin(turn) * size, long = r.range(0.45, 1);
    const pt = (x: number, y: number, up: number): V3 => at(s + x / w, t + y / h, up);
    m.quad([pt(-c, -q, 0.006), pt(q * long, -c * long, 0.006), pt(c, q, tall), pt(-q * long, c * long, 0.006 + tall * 0.5)], [[0, 0], [1, 0], [1, 1], [0, 1]], 'white', color, [1, 1, 1, 1], 0.6);
  }
}
