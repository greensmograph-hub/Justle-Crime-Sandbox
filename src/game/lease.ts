import * as THREE from 'three';
import type { Door } from '../render/doors';
import { chained, inPlace } from '../sim/lease';
import { lotFrame } from '../world/city';
import type { Play } from './features';
import type { Game } from './game';

/** The chains on the doors of places the player was locked out of. The rules are in src/sim/lease.ts. */
const hung = new WeakMap<Game, Map<number, THREE.Group>>();
const link = new THREE.TorusGeometry(0.045, 0.013, 4, 8), lock = new THREE.BoxGeometry(0.13, 0.11, 0.06);
const steel = new THREE.MeshBasicMaterial({ color: 0x9a9da3 }), dark = new THREE.MeshBasicMaterial({ color: 0x60646b }), brass = new THREE.MeshBasicMaterial({ color: 0xb08a34 });

/** Two chains crossed over each face of a door, with a padlock where they meet. */
function chain(g: Game, d: Door) {
  const out = new THREE.Group(), f = lotFrame(g.city.lots[d.lot]), along = d.o.along === 'u', w = d.o.w + 0.16;
  const low = 0.7, high = 1.55, n = Math.ceil(Math.hypot(w, high - low) / 0.065);
  for (const face of [-0.11, 0.11]) {
    for (const way of [1, -1]) for (let i = 0; i <= n; i++) {
      const t = i / n, m = new THREE.Mesh(link, i % 2 ? dark : steel), x = (t - 0.5) * w;
      m.position.set(x, low + (way > 0 ? t : 1 - t) * (high - low) - Math.sin(t * Math.PI) * 0.04, face);
      m.rotation.set(i % 2 ? Math.PI / 2 : 0, 0, way * Math.atan2(high - low, w)); m.scale.x = 1.35; out.add(m);
    }
    const p = new THREE.Mesh(lock, brass); p.position.set(0, (low + high) / 2 - 0.08, face * 1.15); out.add(p);
  }
  out.position.set(d.x, d.y, d.z); out.rotation.y = Math.atan2(-(along ? f.rz : f.nz), along ? f.rx : f.nx);
  return out;
}

export const leasePlay: Play = {
  step(g) {
    let map = hung.get(g); if (!map) hung.set(g, (map = new Map()));
    for (const [key, mesh] of map) { const d = g.doors.all.get(key); if (!d?.lock || !chained(g.sim, d.lock.place)) { g.doors.group.remove(mesh); map.delete(key); } else mesh.visible = !d.open && d.t < 0.05; }
    for (const d of g.doors.all.values()) {
      if (d.lock?.kind !== 'unit' || !chained(g.sim, d.lock.place)) continue;
      // A door standing open when the landlord comes is pulled shut, unless the player is in there.
      const p = g.player; if (d.open && !inPlace(g.sim, d.lock.place, p) && Math.hypot(p.x - d.x, p.z - d.z) > 1.4) g.doors.set(d, false);
      if (!map.has(d.key)) { const mesh = chain(g, d); map.set(d.key, mesh); g.doors.group.add(mesh); }
    }
  },
};
