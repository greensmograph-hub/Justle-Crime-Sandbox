import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Colliders } from '../src/game/physics';
import { buildCity } from '../src/render/cityMesh';
import { Glass } from '../src/render/glass';
import { onYard, yardOf } from '../src/sim/exporter';
import { Sim } from '../src/sim/sim';
import { CURB } from '../src/world/city';

const blank = (): unknown => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' ? 10 : blank()), set: () => true, apply: () => blank() });

describe('parking lots', () => {
  // Corners snap to the pixels, so two level surfaces a few centimetres apart flicker from a distance.
  it('have one layer of ground, with the paint let into it', () => {
    const doc = globalThis as { document?: unknown }, had = doc.document; doc.document = { createElement: () => blank() };
    for (const seed of [7, 11, 3]) {
      const city = new Sim(seed).city, mat = new THREE.MeshBasicMaterial(), group = buildCity(city, mat, new Colliders(), new Glass(3000));
      const flat: number[][][] = [];
      group.traverse(o => {
        if (!(o instanceof THREE.Mesh) || o.material !== mat || !o.visible) return;
        const p = o.geometry.getAttribute('position'), ix = o.geometry.index!;
        for (let i = 0; i < ix.count; i += 3) { const t = [0, 1, 2].map(k => { const n = ix.getX(i + k); return [p.getX(n), p.getY(n), p.getZ(n)]; }); if (t.every(v => Math.abs(v[1] - CURB) < 0.08)) flat.push(t); }
      });
      /** How many places on a patch of ground have a second surface within 3 cm of the top one. */
      const doubled = (x0: number, z0: number, x1: number, z1: number) => {
        const near = flat.filter(t => Math.max(...t.map(v => v[0])) > x0 && Math.min(...t.map(v => v[0])) < x1 && Math.max(...t.map(v => v[2])) > z0 && Math.min(...t.map(v => v[2])) < z1);
        let bad = 0;
        for (let x = x0 + 0.137; x < x1; x += 0.23) for (let z = z0 + 0.113; z < z1; z += 0.31) {
          const h: number[] = [];
          for (const [a, b, c] of near) { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (!d) continue; const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; if (u >= 0 && v >= 0 && u + v <= 1) h.push(u * a[1] + v * b[1] + (1 - u - v) * c[1]); }
          h.sort((p, q) => q - p); if (h.length > 1 && h[0] - h[1] < 0.03) bad++;
        }
        return bad;
      };
      const y = yardOf(city), a = onYard(y, -y.wide / 2, -y.deep / 2), b = onYard(y, y.wide / 2, y.deep / 2);
      expect(doubled(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z)), `the quay, seed ${seed}`).toBe(0);
      const stations = city.landmarks.filter(l => l.kind === 'precinct' || l.kind === 'substation');
      expect(stations.length).toBeGreaterThan(0);
      for (const l of stations) { const small = l.kind === 'substation', W = small ? 7.6 : 9.6, D = small ? 6 : 8.5; expect(doubled(l.x - W + 0.1, l.z + D + 0.2, l.x + W - 0.1, l.z + D + (small ? 6.7 : 9.2)), `${l.kind}, seed ${seed}`).toBe(0); }
    }
    doc.document = had;
  }, 60000);
});
