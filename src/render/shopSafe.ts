import * as THREE from 'three';
import type { Game } from '../game/game';
import { isPicked } from '../game/security';
import type { Cache } from '../interiors/build';
import { stashKey, stashStock, type Ware } from '../sim/burglary';
import { MeshBuilder } from './mesh';
import { Shape } from './shape';

// Local origin is the centre of the front sill at floor height. +Z faces staff.
const hinge = 0.22;
function casing(a: Shape, open: boolean) {
  const casework = a.flat(0x414957), rim = a.flat(0x697382), dark = a.flat(0x161923);
  // Connect successive rectangular sections, winding back into the cupboard.
  function section(w: number, h: number, z: number) {
    return [[-w, 0.3 - h, z], [w, 0.3 - h, z], [w, 0.3 + h, z], [-w, 0.3 + h, z]];
  }
  function join(b: number[][], c: number[][], paint: typeof rim) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      a.quad(b[i], b[j], c[j], c[i], paint);
    }
  }
  const rear = section(0.26, 0.25, -0.36), lip = section(0.26, 0.25, -0.024);
  const front = section(0.244, 0.234, 0), mouth = section(hinge, 0.21, 0);
  // The rear sits against the counter. Leave out that coincident face.
  join(rear, lip, casework);
  join(lip, front, rim);
  join(front, mouth, casework);
  for (const x of [-0.21, 0.14]) a.box(x, 0, -0.32, x + 0.07, 0.065, -0.04, dark);
  for (const y of [0.13, 0.39]) a.box(0.19, y, -0.026, 0.246, y + 0.08, 0.03, rim, rim, true);
  if (!open) {
    // With the door shut only the gasket and front face are visible.
    join(mouth, section(0.204, 0.194, 0), dark);
    return;
  }
  join(mouth, section(hinge, 0.21, -0.32), a.flat(0x343d48));
  a.face(-hinge, 0.09, hinge, 0.51, -0.32, dark);
  a.box(-hinge, 0.273, -0.32, hinge, 0.3, -0.095, rim, casework, true);
}

function door(a: Shape, open: boolean) {
  const nickel = a.flat(0xc5c4b6), steel = a.flat(0x566173);
  if (open) a.box(-0.204, 0.106, -0.061, 0.204, 0.494, 0, steel, steel, true);
  else a.face(-0.204, 0.106, 0.204, 0.494, 0, steel);
  a.tube(0.042, 0.318, -0.012, 0.042, 0.318, 0.049, 0.081, nickel, 0.061, 8, true);
  a.box(0.032, 0.337, 0.026, 0.052, 0.378, 0.064, a.flat(0x242831));
  a.box(-0.161, 0.212, -0.012, -0.112, 0.35, 0.066, nickel, nickel, true);
}

function contents(a: Shape, stock: Ware[]) {
  // Up to eight bundles downtown. Keep even the taller wrapped stack below the shelf.
  const bills = stock.filter(w => w === 'bills').length;
  for (let i = 0; i < Math.min(2, bills); i++) {
    const x = i ? 0.025 : -0.178, top = 0.09 + Math.ceil((bills - i) / 2) * 0.037;
    a.box(x, 0.09, -0.22, x + 0.156, top, -0.12, a.flat(0x91ad79), a.flat(0xb3c798));
    a.box(x + 0.055, 0.09, -0.21, x + 0.1, top + 0.012, -0.106, a.flat(0xffe4ad));
  }
  let picks = 0;
  for (const item of stock) {
    if (item === 'bills') continue;
    if (item === 'picks') {
      const x = 0.075 + picks++ * 0.045;
      a.box(x, 0.3, -0.22, x + 0.026, 0.32, -0.12, a.flat(0xc1ccd3));
    } else {
      const gold = a.flat(0xffcb58), r = item === 'ring' ? 0.032 : 0.058;
      a.lathe(-0.082, -0.18, [[r, 0.3], [r, 0.336], [r - 0.016, 0.336], [r - 0.016, 0.3]], gold, 6);
      if (item === 'watch') a.box(-0.11, 0.3, -0.14, -0.054, 0.353, -0.105, gold);
    }
  }
}

function geometry(draw: (a: Shape) => void) {
  const m = new MeshBuilder();
  draw(new Shape(m, 0, 0, 0));
  return m.build();
}

/** Share the closed model. Only separate the leaf and show stock while the lock is open. */
export class ShopSafes {
  private closed = geometry(a => { casing(a, false); door(a, false); });
  private open = geometry(a => casing(a, true));
  private leaf = geometry(a => door(a.at(-hinge, 0, 0), true));
  private stock = new Map<string, THREE.BufferGeometry>();
  private models = new WeakMap<Cache, ReturnType<ShopSafes['mount']>>();

  private mount(floor: THREE.Mesh, q: Cache, lot: number) {
    const { nx, nz } = q.behind!;
    const body = new THREE.Mesh(this.closed, floor.material), panel = new THREE.Mesh(this.leaf, floor.material);
    // shopSpot is 30 cm from the back and 35 cm above the floor, in a 36 cm deep safe.
    body.position.set(q.x + nx * 0.06, q.y - 0.35, q.z + nz * 0.06);
    body.rotation.y = Math.atan2(nx, nz);
    panel.position.x = hinge;
    panel.visible = false;
    body.add(panel);
    floor.add(body);
    const stash = { key: stashKey(q.place, lot), id: q.id, kind: q.kind };
    return { body, panel, spot: { ...q, stash }, swing: 0, goods: null as THREE.Mesh | null };
  }

  update(g: Game, dt: number) {
    for (const room of g.interiors.active.values()) for (const floor of room.floors.values()) for (const q of floor.caches) {
      if (q.kind !== 'safe' || !q.behind) continue;
      let s = this.models.get(q);
      if (!s) {
        s = this.mount(floor.mesh, q, room.plan.lot.id);
        this.models.set(q, s);
      }
      const unlocked = isPicked(g, s.spot);
      if (!unlocked && !s.swing) continue;
      s.swing = THREE.MathUtils.clamp(s.swing + (unlocked ? dt : -dt) / 0.46, 0, 1);
      s.panel.visible = s.swing > 0;
      s.body.geometry = s.panel.visible ? this.open : this.closed;
      if (s.goods) s.goods.visible = false;
      if (!s.panel.visible) continue;
      s.panel.rotation.y = 1.85 * s.swing ** 2 * (3 - 2 * s.swing);
      const items = stashStock(g.sim, s.spot.stash).map(i => i.ware);
      if (!items.length) continue;
      const key = items.join(',');
      let geo = this.stock.get(key);
      if (!geo) {
        geo = geometry(a => contents(a, items));
        this.stock.set(key, geo);
      }
      if (!s.goods) {
        s.goods = new THREE.Mesh(geo, floor.mesh.material);
        s.body.add(s.goods);
      }
      s.goods.geometry = geo;
      s.goods.visible = true;
    }
  }
}
