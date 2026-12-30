import { cameraArm, cameraHead, recorder } from './securityFixtures';
import { dvrOf } from '../game/infra';
import { isDvrWiped } from '../sim/infra';
import * as THREE from 'three';
import { dist2 } from '../core/rng';
import { armed, cameraYaw, clockOf, closedPlace, CONE, looseSize, looseThings, shelvesNear, systemOf, type System } from '../game/security';
import { shelfStock, wareColor } from '../sim/burglary';
import { dark as powerOff } from '../sim/lease';
import { placeLevel, placeY, planOf } from '../world/interior';
import { DARK, lightUniforms } from './light';
import type { Game } from '../game/game';
import { FINDS } from '../sim/street';
import { lotFrame, lotOf, lotPoint } from '../world/city';
import { trouble } from '../sim/crooks';
import { MeshBuilder, type Paint } from './mesh';
import { ShopSafes } from './shopSafe';

const flat = (color: number, glow = 0.8): Paint => ({ tex: 'white', color, glow });
/** Draws the cameras, beams and keypads of the businesses nearby, and the loose things that belong to somebody. */
export class SecurityView {
  readonly group = new THREE.Group(); private still: THREE.Mesh; private lamps: THREE.Mesh; private key = ''; private heads = new Map<number, THREE.Group>(); private head: THREE.BufferGeometry; private cone: THREE.BufferGeometry;
  private wedge = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  constructor(private mat: THREE.Material) {
    this.still = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.still.frustumCulled = false; this.group.add(this.still);
    // Beams and pilot lights shine by themselves, so they show in a dark shop.
    this.lamps = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true })); this.lamps.frustumCulled = false; this.group.add(this.lamps);
    this.head = cameraHead();
    // What the camera sees, as a patch on the floor below it.
    const reach = 4.2; this.cone = new THREE.BufferGeometry(); const pts = [0, 0, 0];
    for (let i = 0; i <= 6; i++) { const a = -CONE + (i / 6) * CONE * 2; pts.push(-Math.sin(a) * reach, 0, -Math.cos(a) * reach); }
    this.cone.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); this.cone.setIndex([...Array(6)].flatMap((_, i) => [0, i + 1, i + 2]));
  }
  /** A red marker over anybody you have caught, or who has had too much. */
  private marks: THREE.Mesh[] = [];
  private mark(g: Game) {
    const bad = new Set(g.sim.state.x.gambling.regulars.filter(r => r.here && trouble(r)).map(r => r.who));
    const over = bad.size ? g.crowd.list.filter(a => a.person && (a.role === 'gambler') && bad.has(a.person.id) && dist2(a.x, a.z, g.player.x, g.player.z) < 22 ** 2) : [];
    while (this.marks.length < over.length) { const m = new MeshBuilder(); m.box(-0.022, 0.035, -0.022, 0.022, 0.15, 0.022, flat(0xff2a1a, 1)); m.box(-0.022, -0.03, -0.022, 0.022, 0.012, 0.022, flat(0xff2a1a, 1)); const q = new THREE.Mesh(m.build(), this.mat); this.marks.push(q); this.group.add(q); }
    this.marks.forEach((q, i) => { const a = over[i]; q.visible = !!a; if (a) { q.position.set(a.x, a.y + (a.seat ? 1.56 : 2.05), a.z); q.rotation.y = performance.now() / 500; } });
  }
  /** Turns the lights off in the closed businesses nearby, and in places whose power is cut. Cached until the player moves, the hour steps, or periodically. */
  private darkKey = ''; private darkTick = 0;
  private dark(g: Game) {
    const p = g.player, key = `${Math.round(p.x / 2.5)},${Math.round(p.z / 2.5)},${Math.floor(g.sim.state.hour * 12)},${g.sim.state.biz.length}`;
    if (key === this.darkKey && ++this.darkTick % 15 !== 0) return;
    this.darkKey = key;
    const u = lightUniforms, near: { lot: number; d: number }[] = [];
    for (const b of g.sim.state.biz) {
      const q = lotPoint(g.city.lots[lotOf(b.lot)], 0), d = dist2(q.x, q.z, p.x, p.z);
      if (d < 70 ** 2 && (closedPlace(g, b.lot) || powerOff(g.sim, b.lot))) near.push({ lot: b.lot, d });
    }
    let n = 0, minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity, maxY = -1e9;
    for (const { lot } of near.sort((a, b) => a.d - b.d)) {
      const level = planOf(g.city, lotOf(lot)).levels.find(v => v.n === placeLevel(g.city, lot)), rooms = level?.rooms.filter(r => r.place === lot); if (!level || !rooms?.length || n >= DARK) continue;
      const f = lotFrame(g.city.lots[lotOf(lot)]), [ax, az] = f.at(Math.min(...rooms.map(r => r.u0)) - 0.02, Math.max(0.02, Math.min(...rooms.map(r => r.v0)) - 0.02)), [bx, bz] = f.at(Math.max(...rooms.map(r => r.u1)) + 0.02, Math.max(...rooms.map(r => r.v1)) + 0.02);
      const x0 = Math.min(ax, bx), z0 = Math.min(az, bz), x1 = Math.max(ax, bx), z1 = Math.max(az, bz), y = placeY(g.city, lot), y1 = y + level.ceil + 0.05;
      u.uDark.value[n].set(x0, z0, x1, z1); u.uDarkY.value[n].set(y - 0.1, y1);
      if (x0 < minX) minX = x0; if (z0 < minZ) minZ = z0; if (x1 > maxX) maxX = x1; if (z1 > maxZ) maxZ = z1; if (y1 > maxY) maxY = y1;
      n++;
    }
    u.uDarkN.value = n;
    if (n > 0) { u.uDarkBox.value.set(minX, minZ, maxX, maxZ); u.uDarkMaxY.value = maxY; } else { u.uDarkBox.value.set(0, 0, -1, -1); u.uDarkMaxY.value = -1e9; }
  }
  private safes = new ShopSafes();
  update(g: Game, dt: number) {
    this.safes.update(g, dt);
    this.mark(g); this.dark(g);
    const p = g.player, near: { s: System; on: boolean }[] = [];
    for (const b of g.sim.state.biz) {
      if (b.faction === 0) continue;
      const q = lotPoint(g.city.lots[lotOf(b.lot)], 0); if (dist2(q.x, q.z, p.x, p.z) > 22 ** 2) continue;
      const s = systemOf(g, b); if (s) near.push({ s, on: armed(g, b) });
    }
    const loose = looseThings(g), shelves = shelvesNear(g).map(q => ({ q, stock: shelfStock(g.sim, q.place, q.index) }));
    const lot = g.interiors.at(p.x, p.z)?.plan.lot;
    const dvr = lot && dvrOf(g, lot);
    const wiped = !!dvr && isDvrWiped(g.sim, dvr.lot);
    const key = `${dvr?.lot}:${wiped}|` + near.map(n => `${n.s.biz.lot}:${+n.on}:${!!n.s.camera}`).join() + '|' + loose.map(q => `${q.place}.${q.item.id}:${q.y.toFixed(2)}`).join() + '|' + shelves.map(s => `${s.q.place}.${s.q.index}:${s.stock.length}`).join();
    if (key !== this.key) {
      this.key = key; const m = new MeshBuilder(), lights = new MeshBuilder();
      if (lot && dvr) recorder(m, lights, lot, dvr, wiped);
      // The goods set out on the shelves: one block for each thing that is left.
      for (const { q, stock } of shelves) stock.forEach((unit, i) => {
        const a = ((i % 3) - 1) * 0.11, c = (Math.floor(i / 3) - 0.5) * 0.12, x = q.x + (q.turn ? c : a), z = q.z + (q.turn ? a : c), h = 0.1 + (unit.id % 3) * 0.02;
        m.box(x - 0.042, q.y, z - 0.042, x + 0.042, q.y + h, z + 0.042, flat(wareColor(unit.ware)));
        m.box(x - 0.044, q.y + h * 0.35, z - 0.044, x + 0.044, q.y + h * 0.6, z + 0.044, flat(0xf0ece0));
      });
      for (const q of loose) {
        const k = q.item.thing.kind, [hx, hz, h] = looseSize(k);
        m.box(q.x - hx, q.y, q.z - hz, q.x + hx, q.y + h, q.z + hz, flat(FINDS[k].color));
      }
      for (const { s, on } of near) {
        if (s.camera) cameraArm(m, g.city.lots[lotOf(s.biz.lot)], s.camera);
        if (s.keypad) { const k = s.keypad; m.box(k.x - 0.09, k.y - 0.14, k.z - 0.09, k.x + 0.09, k.y + 0.14, k.z + 0.09, flat(0x3a3e44, 0.5)); lights.box(k.x - 0.05, k.y + 0.15, k.z - 0.05, k.x + 0.05, k.y + 0.2, k.z + 0.05, flat(on ? 0xff3020 : 0x30e060, 1)); }
        if (on) for (const b of s.beams) lights.box(Math.min(b.x0, b.x1) - 0.008, b.y - 0.008, Math.min(b.z0, b.z1) - 0.008, Math.max(b.x0, b.x1) + 0.008, b.y + 0.008, Math.max(b.z0, b.z1) + 0.008, flat(0xff2010, 1));
      }
      this.still.geometry.dispose(); this.still.geometry = m.build();
      this.lamps.geometry.dispose(); this.lamps.geometry = lights.build();
    }
    const want = new Set(near.filter(n => n.s.camera).map(n => n.s.biz.lot));
    for (const [lot, h] of this.heads) if (!want.has(lot)) { this.group.remove(h); this.heads.delete(lot); }
    for (const { s, on } of near) {
      const c = s.camera; if (!c) continue;
      let h = this.heads.get(s.biz.lot);
      if (!h) {
        h = new THREE.Group(); const body = new THREE.Mesh(this.head, this.mat), wedge = new THREE.Mesh(this.cone, this.wedge); body.rotation.x = -0.22; wedge.position.y = s.floor + 0.05 - c.y; h.add(body, wedge);
        h.position.set(c.x, c.y, c.z); this.heads.set(s.biz.lot, h); this.group.add(h);
      }
      h.children[1].visible = on; h.rotation.y = on ? cameraYaw(c, clockOf(g), s.biz.lot) : c.yaw;
    }
  }
}
