import { clamp, dist2 } from '../core/rng';
import { blockAt, groundHeight, lotFrame, lotPoint, nearestCornerId, shopDepth, type City } from '../world/city';
import { FURN, ITEMS, type FurnKind } from '../sim/data';
import { Sim, type Crate, type Furn, type Result } from '../sim/sim';
import type { Doors } from '../render/cityMesh';
import { CRATE_HALF } from '../render/dynamic';
import type { Sfx, Surface } from '../audio';
import { Colliders } from './physics';
import { Crowd, type Actor } from './actors';
import { Traffic, type Car } from './traffic';

export interface Input { x: number; z: number; run: boolean; jump: boolean; brake: boolean; up: number }
export interface Target { x: number; y: number; z: number; label: string; act: () => void; alt?: { label: string; act: () => void }; reach?: number }
export interface Hooks {
  sfx(n: Sfx, v?: number, on?: Surface): void; toast(text: string, tone?: 'info' | 'good' | 'bad'): void; flash(): void; strike(): void;
  talk(a: Actor): void; rack(f: Furn): void; door(lot: number): void; trunk(): void; tv(): void; fade(text: string): void; save(): void;
}
const HEAVY = (k: { n: number } | null) => (k ? 0.82 : 1);

/** The street-level game: what the player does with their body. Rules and money stay in Sim. */
export class Game {
  readonly city: City; readonly walls = new Colliders(); crowd: Crowd; traffic!: Traffic; doors!: Doors;
  player = { x: 0, y: 0.15, z: 0, yaw: 0, pitch: 0, vy: 0, bob: 0 };
  driving: Car | null = null; lastCar: Car | null = null;
  radio = 1; weapon = 0; cool = 0; wanted = 0; unseen = 0; cuffing = 0; target: Target | null = null;
  ghost: Furn | null = null; ghostOk = false; turn = 0;
  drone: { x: number; y: number; z: number; yaw: number; pitch: number; power: number; on: boolean } = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, power: 1, on: false };
  police = { on: false, x: 0, y: 9, z: 0, yaw: 0, hp: 30, wait: 0, see: 0 };
  picking: { lot: number; t: number } | null = null;
  waypoint: { x: number; z: number; label: string } | null = null;
  decor: Furn[] = [];
  private flying = new Map<number, { vx: number; vy: number; vz: number }>();
  private furnKey = ''; private stepAt = 0; private home = { x: 0, z: 0, yaw: 0 };

  constructor(readonly sim: Sim, readonly hooks: Hooks) {
    this.city = sim.city; this.crowd = new Crowd(this);
    const l = this.city.lots[this.city.home], p = lotPoint(l, 1.6), yaw = [Math.PI, 0, -Math.PI / 2, Math.PI / 2][l.face];
    this.home = { ...p, yaw };
    Object.assign(this.player, sim.state.at ?? this.home);
  }
  start(doors: Doors) {
    this.doors = doors; this.traffic = new Traffic(this);
    this.lastCar = this.sim.state.car ? this.traffic.cars[this.traffic.cars.length - 1] : null;
    for (const c of this.sim.state.crates) this.flying.set(c.id, { vx: 0, vy: 0, vz: 0 });
  }
  sfx(n: Sfx, v = 1) { this.hooks.sfx(n, v); }
  say(r: Result) { this.hooks.toast(r.text, r.ok ? 'good' : 'bad'); this.sfx(r.ok ? 'pickup' : 'deny'); return r.ok; }

  // ---------- where am I ----------
  corner() { return this.city.corners[nearestCornerId(this.city, this.player.x, this.player.z)]; }
  localHeat() { return this.sim.state.heat[this.corner().district]; }
  roomAt(x: number, z: number): { lot: number; u: number; v: number } | null {
    for (const l of this.city.lots) if (x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1) {
      const f = lotFrame(l), [ox, oz] = f.at(0, 0);
      return { lot: l.id, u: (x - ox) * f.rx + (z - oz) * f.rz, v: (x - ox) * f.nx + (z - oz) * f.nz };
    }
    return null;
  }
  private surface(): Surface {
    const p = this.player, r = this.roomAt(p.x, p.z), kind = r && this.city.lots[r.lot].biz;
    if (r) return !kind || kind === 'home' || kind === 'bar' ? 'wood' : 'tile';
    const b = blockAt(this.city, p.x, p.z); if (!b) return groundHeight(this.city, p.x, p.z) ? 'concrete' : 'asphalt';
    const inner = p.x > b.x0 + 2.5 && p.x < b.x1 - 2.5 && p.z > b.z0 + 2.5 && p.z < b.z1 - 2.5;
    return inner && b.kind === 'park' ? 'grass' : inner && b.kind === 'lot' ? 'asphalt' : 'concrete';
  }
  sheltered() { const r = this.roomAt(this.player.x, this.player.z); return !!r && this.sim.bizAt(r.lot)?.faction === 0; }
  private ahead(d: number) {
    const p = this.player, r = { x: p.x, z: p.z }, dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw), k = Math.max(0.2, this.walls.ray(p.x, p.y + 0.8, p.z, dx, 0, dz, d + CRATE_HALF) - CRATE_HALF - 0.05);
    return { x: r.x + dx * k, y: p.y + 0.7, z: r.z + dz * k };
  }

  // ---------- trouble ----------
  setWanted(n: number) { if (n > this.wanted) { this.wanted = Math.min(3, n); this.sfx('siren'); this.hooks.toast(['', 'Police are looking for you', 'Police are closing in', 'Police are shooting on sight'][this.wanted], 'bad'); } this.unseen = 0; }
  seen() { this.unseen = 0; }
  /** A crime at the player's feet. It only brings police if somebody saw it. */
  commit(severity: number) {
    const p = this.player;
    this.sim.crime(this.corner().district, severity);
    const eyes = this.crowd.list.some(a => a.mode !== 'down' && a.kind !== 'goon' && a.kind !== 'guard' && dist2(a.x, a.z, p.x, p.z) < (a.kind === 'cop' ? 900 : 324) && this.walls.clear(a.x, a.z, p.x, p.z));
    if (eyes) this.setWanted(Math.max(this.wanted, severity >= 14 ? 2 : 1) + (this.wanted && severity >= 10 ? 1 : 0));
  }
  hurtPlayer(n: number) {
    const s = this.sim.state; s.health -= n; this.sfx('hurt'); this.hooks.flash();
    if (s.health <= 0) this.respawn(this.sim.downed());
  }
  cuff(dt: number) { this.cuffing += dt * 1.6; this.seen(); if (this.cuffing > 1.4) this.respawn(this.sim.busted()); }
  private respawn(text: string) {
    if (this.sim.state.raid?.active) this.endRaid(false);
    this.leaveCar(); this.drone.on = false; this.picking = null; this.wanted = 0; this.cuffing = 0;
    Object.assign(this.player, this.home, { y: 0.15, vy: 0, pitch: 0 });
    this.crowd.list = []; this.hooks.fade(text); this.hooks.save();
  }
  cleared(lot: number) { this.hooks.toast(`Nobody is guarding ${this.sim.lotName(lot)}. Talk to the clerk.`, 'good'); }

  // ---------- hands ----------
  attack() {
    if (this.drone.on || this.driving) return;
    const s = this.sim.state;
    if (s.hand) {
      if (s.hand.furn && this.ghost) {
        const g = this.ghost;
        if (this.say(this.sim.place(g.lot, g.u, g.v, g.rot))) { this.sfx('drop'); this.ghost = null; }
      } else this.toss(6.5);
      return;
    }
    if (this.cool > 0) return;
    const p = this.player, dx = -Math.sin(p.yaw) * Math.cos(p.pitch), dy = Math.sin(p.pitch), dz = -Math.cos(p.yaw) * Math.cos(p.pitch), ey = p.y + 1.6;
    const gun = this.weapon === 2;
    if (gun && s.weapons.ammo < 1) { this.hooks.toast('Out of ammo', 'bad'); this.sfx('deny'); return; }
    this.cool = gun ? 0.28 : this.weapon === 1 ? 0.6 : 0.42; this.hooks.strike(); this.sfx(gun ? 'shot' : 'punch');
    const reach = gun ? this.walls.ray(p.x, ey, p.z, dx, dy, dz, 70) : 2;
    if (gun) { s.weapons.ammo--; this.commit(6); for (const a of this.crowd.list) if (a.kind === 'civ' && a.mode === 'walk' && dist2(a.x, a.z, p.x, p.z) < 625) { a.mode = 'flee'; a.hold = 7; } }
    let best: Actor | null = null, bd = reach;
    for (const a of this.crowd.list) {
      if (a.mode === 'down') continue;
      const t = (a.x - p.x) * dx + (a.z - p.z) * dz, flat = dx * dx + dz * dz;
      if (t <= 0) continue;
      const k = t / flat, off = Math.hypot(p.x + dx * k - a.x, p.z + dz * k - a.z), h = ey + dy * k - a.y;
      if (k < bd && off < (gun ? 0.38 : 0.75) && h > -0.2 && h < 1.95) { best = a; bd = k; }
    }
    const d = this.police;
    if (gun && d.on) { const k = (d.x - p.x) * dx + (d.y - ey) * dy + (d.z - p.z) * dz; if (k > 0 && k < bd && Math.hypot(p.x + dx * k - d.x, ey + dy * k - d.y, p.z + dz * k - d.z) < 0.6) { d.hp -= 15; this.sfx('hit'); if (d.hp <= 0) { d.on = false; d.wait = 60; this.setWanted(2); this.hooks.toast('Police drone down', 'good'); } return; } }
    if (best) this.crowd.hurt(best, gun ? (Math.abs(ey + dy * bd - best.y - 1.6) < 0.2 ? 90 : 38) : this.weapon === 1 ? 30 : 14, true);
  }
  toss(power: number) {
    const p = this.player, c = this.sim.drop(this.ahead(0.7)); if (!c) return;
    this.flying.set(c.id, { vx: -Math.sin(p.yaw) * power, vy: power > 1 ? 1.5 + p.pitch * 4 : 0, vz: -Math.cos(p.yaw) * power });
    this.sfx('drop', 0.6);
  }
  private crateStep(dt: number) {
    const { crates } = this.sim.state;
    for (const c of crates) if (!this.flying.has(c.id) && c.y > 10) this.flying.set(c.id, { vx: 0, vy: -1, vz: 0 }); // drone deliveries
    for (const [id, v] of this.flying) {
      const c = crates.find(k => k.id === id);
      if (!c) { this.flying.delete(id); continue; }
      c.x += v.vx * dt; c.z += v.vz * dt;
      if (this.walls.resolve(c, CRATE_HALF, c.y)) { v.vx *= 0.3; v.vz *= 0.3; }
      v.vy -= 14 * dt; c.y += v.vy * dt;
      const floor = this.support(c);
      if (c.y <= floor) { if (v.vy < -2) this.sfx('drop'); c.y = floor; v.vy = 0; const k = Math.exp(-dt * 9); v.vx *= k; v.vz *= k; if (Math.hypot(v.vx, v.vz) < 0.15) this.flying.delete(id); }
    }
  }
  private support(c: Crate) {
    let h = this.walls.top(c.x, c.z, c.y + 0.3, groundHeight(this.city, c.x, c.z));
    for (const o of this.sim.state.crates) if (o !== c && Math.abs(o.x - c.x) < CRATE_HALF * 1.6 && Math.abs(o.z - c.z) < CRATE_HALF * 1.6) { const t = o.y + CRATE_HALF * (o.furn ? 2.3 : 1.7); if (t <= c.y + 0.3 && t > h) h = t; }
    return h;
  }
  /** Wake crates resting on something that just moved. */
  settle(x: number, z: number) { for (const c of this.sim.state.crates) if (dist2(c.x, c.z, x, z) < 9 && !this.flying.has(c.id)) this.flying.set(c.id, { vx: 0, vy: 0, vz: 0 }); }

  // ---------- what can I use ----------
  private furnPoint(f: Furn) { const [x, z] = lotFrame(this.city.lots[f.lot]).at(f.u, f.v); return { x, z }; }
  private targets(): Target[] {
    const p = this.player, out: Target[] = [], s = this.sim.state, near = (x: number, z: number, r: number) => dist2(x, z, p.x, p.z) < r * r;
    for (const a of this.crowd.list) if (a.mode !== 'down' && a.mode !== 'fight' && !a.raider && near(a.x, a.z, a.kind === 'clerk' ? 3.6 : 2.4))
      out.push({ x: a.x, y: a.y + 1.4, z: a.z, reach: a.kind === 'clerk' ? 3.8 : 2.6, label: `Talk to ${a.person ? this.sim.name(a.person) : a.kind === 'cop' ? 'the officer' : 'the lookout'}`, act: () => this.hooks.talk(a) });
    for (const c of s.crates) if (near(c.x, c.z, 2.2)) {
      const name = c.furn ? `${FURN[c.furn].name} (boxed)` : `${c.n} ${ITEMS[c.item!].name.toLowerCase()}`;
      out.push({ x: c.x, y: c.y + 0.25, z: c.z, label: `Pick up ${name}`, act: () => { if (this.say(this.sim.pickUp(c.id))) this.settle(c.x, c.z); } });
    }
    const box = (f: Furn) => ({ label: 'Box it up', act: () => { const q = this.furnPoint(f); if (this.say(this.sim.unplace(f.id))) this.settle(q.x, q.z); } });
    for (const f of s.furn) {
      const q = this.furnPoint(f); if (!near(q.x, q.z, 2.4)) continue;
      const spec = FURN[f.kind], r = spec.recipe, t = { x: q.x, y: 0.17 + spec.h * 0.6, z: q.z }, at = () => this.ahead(0.7);
      if (r) {
        const wants = s.hand?.item && r.needs[s.hand.item], loaded = Object.entries(f.load).filter(e => e[1]).map(e => `${e[1]} ${ITEMS[e[0] as keyof typeof ITEMS].name.toLowerCase()}`).join(', ');
        const status = f.left > 0 ? `${r.verb}, ${Math.ceil(f.left)}h left` : loaded ? `Holding ${loaded}` : 'Empty';
        if (f.done && !wants) out.push({ ...t, label: `Collect from ${spec.name.toLowerCase()}${f.done > 1 ? ` (${f.done} batches)` : ''}`, act: () => { if (this.say(this.sim.collect(f, at()))) this.sfx('cash'); } });
        else out.push({ ...t, label: `Load ${spec.name.toLowerCase()} · ${status}`, act: () => this.say(this.sim.load(f)), alt: box(f) });
      } else if (f.kind === 'shelf') out.push({ ...t, label: s.hand?.item ? 'Put on the rack' : 'Open the rack', act: () => (s.hand?.item ? this.say(this.sim.load(f)) : this.hooks.rack(f)), alt: box(f) });
      else if (f.kind === 'bed') out.push({ ...t, label: 'Sleep until morning', act: () => this.sleep(), alt: box(f) });
      else if (f.kind === 'sofa') out.push({ ...t, label: 'Rest for an hour', act: () => { this.sim.advance(1); s.health = Math.min(100, s.health + 25); this.hooks.fade('An hour passes.'); }, alt: box(f) });
      else if (f.kind === 'tv') out.push({ ...t, label: 'Watch the news', act: () => this.hooks.tv(), alt: box(f) });
      else out.push({ ...t, label: spec.name, act: box(f).act, alt: box(f) });
    }
    for (const l of this.city.lots) if (!l.biz) {
      const d = lotPoint(l, 0.05); if (!near(d.x, d.z, 2.3)) continue;
      const open = this.doors.open.has(l.id), mine = this.sim.bizAt(l.id);
      out.push({ x: d.x, y: 1.3, z: d.z, label: open ? 'Close the door' : mine ? 'Open your door' : 'Try the door', act: () => { if (open || mine) { this.doors.set(l.id, !open); this.sfx('door'); this.syncRooms(true); } else this.hooks.door(l.id); } });
    }
    if (!s.hand) for (const c of this.traffic.cars) if (near(c.x, c.z, 3)) out.push({ x: c.x, y: 0.9, z: c.z, reach: 3.2, label: c === this.lastCar ? 'Drive' : c.mode === 'traffic' ? 'Drag the driver out' : 'Steal the car', act: () => this.enterCar(c), alt: c === this.lastCar ? { label: 'Open the trunk', act: () => this.hooks.trunk() } : undefined });
    if (s.hand && this.lastCar && near(this.lastCar.x, this.lastCar.z, 3)) out.push({ x: this.lastCar.x, y: 0.9, z: this.lastCar.z, reach: 3.2, label: 'Put it in the trunk', act: () => this.say(this.sim.toTrunk()) });
    return out;
  }
  private aim() {
    const p = this.player, fx = -Math.sin(p.yaw) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * Math.cos(p.pitch);
    let best: Target | null = null, score = 0.72;
    for (const t of this.targets()) {
      const dx = t.x - p.x, dy = t.y - p.y - 1.6, dz = t.z - p.z, d = Math.hypot(dx, dy, dz) || 1;
      if (d > (t.reach ?? 2.5) + 0.6) continue;
      const v = (dx * fx + dy * fy + dz * fz) / d - d * 0.03;
      if (v > score) { score = v; best = t; }
    }
    this.target = best;
  }
  sleep() {
    if (this.wanted) { this.hooks.toast('Not with the police outside', 'bad'); return; }
    const h = this.sim.state.hour; this.sim.advance(h < 7 ? 7 - h : 31 - h); this.sim.state.health = 100;
    this.hooks.fade(`Day ${this.sim.state.day}`); this.hooks.save();
  }
  use() { if (this.driving) this.leaveCar(); else if (!this.drone.on) this.target?.act(); }
  useAlt() { if (!this.driving && !this.drone.on) this.target?.alt?.act(); }

  // ---------- doors, cars, drones ----------
  pickLock(lot: number) { this.picking = { lot, t: 0 }; }
  private lockStep(dt: number) {
    const k = this.picking; if (!k) return;
    const d = lotPoint(this.city.lots[k.lot], 0);
    if (dist2(d.x, d.z, this.player.x, this.player.z) > 9) { this.picking = null; return; }
    if ((k.t += dt) < 3) return;
    this.picking = null;
    const r = this.sim.burgle(k.lot); this.say(r); if (!r.ok) return;
    this.doors.set(k.lot, true); this.sfx('door'); this.syncRooms(true);
    for (const c of this.sim.state.crates.slice(-4)) this.flying.set(c.id, { vx: 0, vy: 0, vz: 0 });
    if (Math.random() < 0.35) {
      const l = this.city.lots[k.lot], q = lotPoint(l, shopDepth(l) - 1.6), a = this.crowd.make('resident', q.x, q.z, this.sim.state.people.find(p => p.lot === k.lot && p.job === 'street' && !p.crew) ?? null, k.lot);
      a.hold = 5; this.hooks.toast('Someone is home, and they are calling the police', 'bad'); setTimeout(() => { if (a.mode !== 'down') this.setWanted(1); }, 5000);
    }
    this.commit(9);
  }
  private enterCar(c: Car) {
    if (c.mode === 'traffic') { const a = this.crowd.make('civ', c.x + Math.cos(c.yaw) * -1.8, c.z + Math.sin(c.yaw) * 1.8, null); a.mode = 'flee'; a.hold = 10; }
    if (!c.stolen) { c.stolen = true; this.commit(7); this.sim.state.trunk = c === this.lastCar ? this.sim.state.trunk : []; }
    c.mode = 'player'; this.driving = c; this.lastCar = c; this.player.yaw = c.yaw; this.player.pitch = 0; this.sfx('door');
  }
  private leaveCar() {
    const c = this.driving; if (!c) return;
    const side = { x: c.x - Math.cos(c.yaw) * 1.7, z: c.z + Math.sin(c.yaw) * 1.7 };
    this.walls.resolve(side, 0.35, 0); Object.assign(this.player, side); c.mode = 'parked'; c.speed = 0; this.driving = null; this.sfx('door');
  }
  toggleDrone() {
    const d = this.drone, p = this.player;
    if (d.on) { d.on = false; return; }
    if (!this.sim.state.drone) { this.hooks.toast('Buy a drone on your phone first', 'bad'); return; }
    if (this.driving || d.power < 0.15) { this.hooks.toast(this.driving ? 'Not while driving' : 'The drone is charging', 'bad'); return; }
    const r = this.roomAt(p.x, p.z); if (r) { this.hooks.toast('Take it outside first', 'bad'); return; }
    Object.assign(d, { on: true, x: p.x, y: 3, z: p.z, yaw: p.yaw, pitch: -0.2 });
  }
  private flyDrone(i: Input, dt: number) {
    const d = this.drone, p = this.player, sp = i.run ? 15 : 9;
    d.x += (-Math.sin(d.yaw) * -i.z + Math.cos(d.yaw) * i.x) * sp * dt; d.z += (-Math.cos(d.yaw) * -i.z - Math.sin(d.yaw) * i.x) * sp * dt;
    d.y = clamp(d.y + i.up * 6 * dt, 1, 45); this.walls.resolve(d, 0.5, d.y);
    const far = Math.hypot(d.x - p.x, d.z - p.z); if (far > 130) { d.x = p.x + ((d.x - p.x) * 130) / far; d.z = p.z + ((d.z - p.z) * 130) / far; }
    for (const a of this.crowd.list) if ((a.kind === 'goon' || a.kind === 'cop') && !a.tagged && dist2(a.x, a.z, d.x, d.z) < 900) { a.tagged = true; this.sfx('pickup', 0.5); }
    if ((d.power -= dt / 90) <= 0) { d.power = 0; d.on = false; this.hooks.toast('Drone battery flat. It flew home.'); }
  }
  /** Police fly a drone over hot districts. Being seen with product in your arms is enough. */
  private policeDrone(dt: number) {
    const d = this.police, p = this.player;
    if (!d.on) { if ((d.wait -= dt) <= 0) { d.wait = 8; if (this.wanted >= 2 || this.localHeat() > 45) { Object.assign(d, { on: true, x: p.x + 50, z: p.z + 30, y: 11, hp: 30, see: 0 }); this.hooks.toast('A police drone is overhead', 'bad'); } } return; }
    const dx = p.x - d.x, dz = p.z - d.z, l = Math.hypot(dx, dz) || 1, v = Math.min(l > 5 ? 6.5 : 0, l) * dt;
    d.x += (dx / l) * v; d.z += (dz / l) * v; d.yaw = Math.atan2(-dx, -dz); d.y = 9 + Math.sin(performance.now() / 700) * 0.4;
    const spotted = l < 15 && !this.roomAt(p.x, p.z), h = this.sim.state.hand;
    if (spotted && this.wanted) this.seen();
    if (spotted && h?.item && ITEMS[h.item].illegal) { if ((d.see += dt) > 2.5) { d.see = 0; this.setWanted(1); } } else d.see = 0;
    if (this.wanted === 0 && this.localHeat() < 30) { d.on = false; d.wait = 30; }
  }

  // ---------- raids ----------
  private raidStep() {
    const r = this.sim.state.raid; if (!r) return;
    const q = lotPoint(this.city.lots[r.biz], -1), d = dist2(q.x, q.z, this.player.x, this.player.z);
    if (!r.active) {
      if (d < 45 * 45 && r.eta < 1.5) {
        r.active = true; this.hooks.toast('They are here', 'bad');
        const from = this.crowd.streetPoint(q.x, q.z, 18), n = 3 + Math.min(2, Math.floor(this.sim.corners(0) / 10));
        for (let i = 0; i < n; i++) { const s = { x: from.x + (i % 3) * 0.9, z: from.z + Math.floor(i / 3) * 0.9 }; this.walls.resolve(s, 0.4, 0); this.crowd.goon(s.x, s.z, r.gang, r.biz, true); }
      }
      return;
    }
    if (!this.crowd.list.some(a => a.raider && a.mode !== 'down')) this.endRaid(true); else if (d > 75 * 75) this.endRaid(false);
  }
  private endRaid(won: boolean) { this.sim.resolveRaid(won); for (const a of this.crowd.list) if (a.raider && a.mode !== 'down') { a.raider = false; a.mode = 'flee'; a.hold = 20; } }

  // ---------- rooms ----------
  /** Furnish opened flats and keep furniture solid. */
  syncRooms(force = false) {
    const s = this.sim.state, key = s.furn.map(f => `${f.id}:${f.u}:${f.v}:${f.rot}`).join() + [...this.doors.open].join();
    if (!force && key === this.furnKey) return;
    this.furnKey = key; this.decor = [];
    for (const lot of this.doors.open) if (!this.sim.bizAt(lot)) {
      const l = this.city.lots[lot], w = lotFrame(l).w, D = shopDepth(l), put = (kind: FurnKind, u: number, v: number, rot = 0) => this.decor.push({ id: -this.decor.length - 1, kind, lot, u, v, rot, load: {}, left: 0, done: 0 });
      put('bed', w - 1.3, D - 1.3); put('tv', 1.3, D - 0.7); if (w > 8) { put('table', 1.4, 2.4, 1); put('sofa', w - 1, 2.2, 1); }
    }
    this.walls.extra = [...s.furn, ...this.decor].map(f => {
      const spec = FURN[f.kind], fr = lotFrame(this.city.lots[f.lot]), [w, d] = f.rot % 2 ? [spec.d, spec.w] : [spec.w, spec.d], [ax, az] = fr.at(f.u - w / 2, f.v - d / 2), [bx, bz] = fr.at(f.u + w / 2, f.v + d / 2);
      return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), y0: 0, y1: 0.17 + spec.h };
    });
  }
  private aimGhost() {
    const h = this.sim.state.hand, p = this.player;
    this.ghost = null; if (!h?.furn || this.driving) return;
    const down = Math.tan(Math.max(0.12, -p.pitch)), d = clamp(1.45 / down, 0.9, 3.6), r = this.roomAt(p.x - Math.sin(p.yaw) * d, p.z - Math.cos(p.yaw) * d);
    if (!r || this.sim.bizAt(r.lot)?.status !== 'owned') return;
    const u = Math.round(r.u * 5) / 5, v = Math.round(r.v * 5) / 5;
    this.ghost = { id: -99, kind: h.furn, lot: r.lot, u, v, rot: this.turn, load: {}, left: 0, done: 0 }; this.ghostOk = this.sim.fits(r.lot, h.furn, u, v, this.turn);
  }

  // ---------- frame ----------
  update(dt: number, i: Input) {
    const p = this.player, s = this.sim.state;
    this.sim.tick(dt); this.cool = Math.max(0, this.cool - dt); this.cuffing = Math.max(0, this.cuffing - dt * 0.5);
    if (this.drone.on) this.flyDrone(i, dt);
    else {
      this.drone.power = Math.min(1, this.drone.power + dt / 120);
      if (this.driving) {
        const c = this.driving; this.traffic.drive(c, -i.z, i.x, i.brake, dt); p.yaw += c.yaw - (this.carYaw ?? c.yaw); this.carYaw = c.yaw;
        p.x = c.x; p.z = c.z; p.y = 0;
      } else {
        this.carYaw = null;
        const l = Math.hypot(i.x, i.z) || 1, sp = (i.run ? 6.6 : 4) * HEAVY(s.hand) * (Math.hypot(i.x, i.z) > 0 ? 1 : 0), vx = (Math.cos(p.yaw) * i.x + Math.sin(p.yaw) * i.z) / l, vz = (-Math.sin(p.yaw) * i.x + Math.cos(p.yaw) * i.z) / l;
        p.x += vx * sp * dt; p.z += vz * sp * dt;
        this.walls.resolve(p, 0.35, p.y); for (const c of this.traffic.cars) { const d2 = dist2(p.x, p.z, c.x, c.z); if (d2 < 9) this.carPush(c); }
        const floor = this.walls.top(p.x, p.z, p.y, groundHeight(this.city, p.x, p.z)), ground = p.y <= floor + 0.02;
        if (i.jump && ground) p.vy = 5; p.vy -= 15 * dt; p.y += p.vy * dt; if (p.y <= floor) { p.y = floor; p.vy = 0; }
        if (sp && ground) { p.bob += sp * dt * 1.9; if (p.bob > this.stepAt) { this.stepAt = p.bob + Math.PI; this.hooks.sfx('step', 1, this.surface()); } }
      }
    }
    this.crowd.update(dt); this.traffic.update(dt); this.crateStep(dt); this.lockStep(dt); this.policeDrone(dt); this.raidStep(); this.syncRooms(); this.aimGhost();
    if (this.driving || this.drone.on || this.ghost) this.target = null; else this.aim();
    if (this.wanted && (this.unseen += dt) > 14) { this.wanted--; this.unseen = 0; if (!this.wanted) this.hooks.toast('You lost them', 'good'); }
    for (const lot of this.doors.open) if (!this.sim.bizAt(lot)) { const q = lotPoint(this.city.lots[lot], 0); if (dist2(q.x, q.z, p.x, p.z) > 1600) { this.doors.set(lot, false); this.syncRooms(true); } }
    if (this.waypoint && dist2(this.waypoint.x, this.waypoint.z, p.x, p.z) < 25) this.waypoint = null;
    for (const m of this.sim.feed.splice(0)) this.hooks.toast(m.text, m.tone);
  }
  private carYaw: number | null = null;
  private carPush(c: Car) {
    // The car as a turned box: work in its own frame, then push the player out of the nearest side.
    const p = this.player, dx = p.x - c.x, dz = p.z - c.z, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, W = 1.25, L = 2.45;
    if (Math.abs(lx) >= W || Math.abs(lz) >= L || p.y > 1.4) return;
    let nx = lx, nz = lz; if (W - Math.abs(lx) < L - Math.abs(lz)) nx = Math.sign(lx || 1) * W; else nz = Math.sign(lz || 1) * L;
    p.x = c.x + nx * cs + nz * sn; p.z = c.z - nx * sn + nz * cs;
  }
  snapshot() {
    const p = this.player, c = this.lastCar, s = this.sim.state;
    s.at = { x: p.x, z: p.z, yaw: p.yaw }; s.car = c ? { x: c.x, z: c.z, yaw: c.yaw, color: c.color } : null;
    return this.sim.snapshot();
  }
}
