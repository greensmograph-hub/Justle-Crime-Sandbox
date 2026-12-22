import { clamp, dist2, wrapAngle } from '../core/rng';
import { SIDEWALK, blockAt, groundHeight, lotOf, lotPoint, shopDepth, skeleton, lotFrame, outwardYaw, type Block } from '../world/city';
import { shopLayout } from '../render/cityMesh';
import type { Body } from '../render/people';
import type { Person } from '../sim/sim';
import { Paths } from './paths';
import type { Game } from './game';
import { isLocked } from './locks';
import { shopDoor } from '../world/fixtures';
import { levelAt, wayThrough, type Opening } from '../world/interior';
import { SHOP_KEY, STREET_KEY } from '../render/doors';

export type ActorKind = 'civ' | 'clerk' | 'cop' | 'goon' | 'guard' | 'resident';
export interface Actor extends Body {
  kind: ActorKind; person: Person | null; lot: number; hp: number; mode: 'walk' | 'stand' | 'flee' | 'fight' | 'down';
  tx: number; tz: number; corner: number; block: number; speed: number; timer: number; hold: number; gang: 0 | 1 | 2; raider: boolean; tagged: boolean; home: number; via: { x: number; z: number; t: number } | null;
  /** Height of the floor they are on inside a building, or null at street level. */
  floor: number | null; /** The loaded floor they belong to, if any. */ nest: string; place: number; role: string; rest: number; climb: number;
  /** Going into a shop and out again: where to walk, how far along they are, and how long to stay at the farthest point. */
  visit: { lot: number; path: { x: number; z: number }[]; i: number; stay: number } | null;
}

/** The two pavement corners at either end of each side of a block. */
const SIDES = [[0, 1], [2, 3], [0, 3], [1, 2]];

/** Everyone near the player. People further off exist only in the simulation. */
export class Crowd {
  list: Actor[] = [];
  private think = 0;
  /** Gang shops whose guards were beaten, until this hour. */
  cleared = new Map<number, number>();
  private nodes: { x: number; z: number }[];
  private paths: Paths; private clock = 0;
  constructor(private g: Game) { this.paths = new Paths(g.walls); this.nodes = g.city.blocks.flatMap(b => [0, 1, 2, 3].map(c => { const [x, z] = this.cornerPoint(b, c); return { x, z }; })); }

  /** The nearest pavement corner at least this far away. */
  streetPoint(x: number, z: number, min: number) { return this.nodes.filter(n => dist2(n.x, n.z, x, z) > min * min).reduce((a, b) => (dist2(a.x, a.z, x, z) < dist2(b.x, b.z, x, z) ? a : b)); }
  make(kind: ActorKind, x: number, z: number, person: Person | null, lot = -1): Actor {
    const a: Actor = {
      kind, person, lot, x, y: groundHeight(this.g.city, x, z), z, yaw: 0, look: person?.look ?? Math.floor(Math.random() * 1e6), walk: Math.random() * 6, swing: 0, down: 0,
      hp: kind === 'cop' ? 90 : kind === 'goon' ? 75 : 45, mode: 'stand', tx: x, tz: z, corner: 0, block: -1, speed: 1.3 + Math.random() * 0.4, timer: 0, hold: 0, gang: 0, raider: false, tagged: false, home: -1, via: null, floor: null, nest: '', place: -1, role: '', rest: 0, climb: 0, visit: null,
    };
    this.list.push(a);
    return a;
  }
  goon(x: number, z: number, gang: 1 | 2, lot: number, raider = false) {
    const a = this.make('goon', x, z, null, lot); a.gang = gang; a.raider = raider; a.speed = 3.9;
    if (raider) a.mode = 'fight';
    return a;
  }
  private cornerPoint(b: Block, c: number): [number, number] {
    const m = SIDEWALK / 2;
    return [c === 0 || c === 3 ? b.x0 + m : b.x1 - m, c < 2 ? b.z0 + m : b.z1 - m];
  }
  /** Walk round the block, or cross to the next one. Corners run clockwise from the north-west. */
  private wander(a: Actor) {
    const { blocks } = this.g.city, b = blocks[a.block];
    if (a.kind === 'civ' && Math.random() < 0.3 && this.shop(a)) return;
    if (Math.random() < 0.3) {
      const di = a.corner === 0 || a.corner === 3 ? -1 : 1, dj = a.corner < 2 ? -1 : 1, across = Math.random() < 0.5;
      const n = blocks.find(q => q.i === b.i + (across ? di : 0) && q.j === b.j + (across ? 0 : dj));
      if (n) { a.block = n.id; a.corner = across ? [1, 0, 3, 2][a.corner] : [3, 2, 1, 0][a.corner]; [a.tx, a.tz] = this.cornerPoint(n, a.corner); return; }
    }
    a.corner = (a.corner + (Math.random() < 0.5 ? 1 : 3)) % 4;
    [a.tx, a.tz] = this.cornerPoint(b, a.corner);
  }
  /** Drop in at a shop on this side of the block: along the pavement, through the door, and up to the counter. */
  private shop(a: Actor): boolean {
    const g = this.g, open = g.city.lots.filter(l => l.block === a.block && l.biz && l.biz !== 'home' && SIDES[l.face].includes(a.corner) && !this.list.some(b => b.visit?.lot === l.id)).filter(l => { const b = g.sim.bizAt(l.id); return !!b && (b.status === 'free' || b.status === 'front') && !g.sim.isClosed(b); });
    if (!open.length) return false;
    const l = open[Math.floor(Math.random() * open.length)], f = lotFrame(l), u = shopDoor(l).u, at = (v: number) => { const [x, z] = f.at(u, v); return { x, z }; }, d = at(1), deep = 1 + g.walls.ray(d.x, 0.65, d.z, f.nx, 0, f.nz, shopDepth(l) - 4.2) - 0.5;
    a.visit = { lot: l.id, path: [at(-SIDEWALK / 2), at(Math.max(1.2, deep)), at(-SIDEWALK / 2)], i: 0, stay: 5 + Math.random() * 12 };
    return true;
  }
  private browse(a: Actor, dt: number): boolean {
    const v = a.visit!, q = v.path[v.i];
    if (dist2(a.x, a.z, q.x, q.z) > 0.03) { this.step(a, q.x, q.z, a.speed, dt); return true; }
    if (v.i === 1 && (v.stay -= dt) > 0) return false;
    if (++v.i >= v.path.length) {
      // Carry on to either end of this side of the block, never across it.
      a.visit = null; a.corner = SIDES[this.g.city.lots[v.lot].face][Math.random() < 0.5 ? 0 : 1]; [a.tx, a.tz] = this.cornerPoint(this.g.city.blocks[a.block], a.corner);
    }
    return true;
  }
  /** Somebody who ran indoors walks out again by the door, instead of through a wall. */
  private leaveShop(a: Actor) {
    const r = this.g.roomAt(a.x, a.z, a.y), l = r && this.g.city.lots[r.building]; if (!l?.biz || r!.kind !== 'shop') return;
    const f = lotFrame(l), at = (v: number) => { const [x, z] = f.at(shopDoor(l).u, v); return { x, z }; };
    a.visit = { lot: l.id, path: [at(1), at(-SIDEWALK / 2)], i: 0, stay: 0 };
  }
  private spawnWalker(kind: 'civ' | 'cop', near: number, far: number) {
    const { city, player: p, sim } = this.g;
    for (let t = 0; t < 8; t++) {
      const b = city.blocks[Math.floor(Math.random() * city.blocks.length)], c = Math.floor(Math.random() * 4), [x, z] = this.cornerPoint(b, c), d = Math.sqrt(dist2(x, z, p.x, p.z));
      if (d < near || d > far) continue;
      const ahead = ((x - p.x) * -Math.sin(p.yaw) + (z - p.z) * -Math.cos(p.yaw)) / d;
      if (ahead > 0.5 && d < 60) continue;
      let who: Person | null = null;
      if (kind === 'civ') {
        const busy = new Set(this.list.map(a => a.person?.id));
        const locals = sim.state.people.filter(q => q.job === 'street' && !q.crew && !busy.has(q.id)).sort((q, r) => { const m = lotPoint(city.lots[lotOf(q.lot)], 0), n = lotPoint(city.lots[lotOf(r.lot)], 0); return dist2(m.x, m.z, x, z) - dist2(n.x, n.z, x, z); });
        who = locals[Math.floor(Math.random() * Math.min(12, locals.length))] ?? null;
      }
      const a = this.make(kind, x, z, who); a.block = b.id; a.corner = c; a.mode = 'walk'; this.wander(a);
      if (kind === 'cop' && this.g.wanted > 0) a.mode = 'fight';
      return a;
    }
    return null;
  }

  /** Bring people in and out as the player moves. Runs a few times a second, not every frame. */
  private populate() {
    const { sim, city, player: p } = this.g, night = sim.state.hour < 6 || sim.state.hour > 21, now = sim.now();
    this.list = this.list.filter(a => {
      const d = dist2(a.x, a.z, p.x, p.z);
      if (a.mode === 'down' && a.timer <= 0) return false;
      if (a.nest) return true;
      if (a.kind === 'clerk' || a.kind === 'guard' || (a.kind === 'goon' && !a.raider)) {
        const b = sim.bizAt(a.lot);
        if (!b || d > 60 ** 2 || sim.isClosed(b) || b.status === 'shut') return false;
        if (a.kind === 'clerk') return b.owner === a.person?.id;
        if (a.kind === 'guard') return a.person?.crew === 'guard' && a.person.post === a.lot;
        return b.faction === a.gang;
      }
      return d < 100 ** 2;
    });
    const has = (lot: number, kind: ActorKind) => this.list.some(a => a.lot === lot && a.kind === kind);
    for (const b of sim.state.biz) {
      const l = city.lots[lotOf(b.lot)], q = lotPoint(l, 0);
      if (dist2(q.x, q.z, p.x, p.z) > 48 ** 2 || b.status === 'shut' || sim.isClosed(b)) continue;
      if (b.owner >= 0 && !has(b.lot, 'clerk')) {
        const s = shopLayout(l).clerk, a = this.make('clerk', s.x, s.z, sim.state.people[b.owner], b.lot); a.yaw = outwardYaw(l);
      }
      if ((b.faction === 1 || b.faction === 2) && (this.cleared.get(b.lot) ?? 0) < now && !has(b.lot, 'goon')) for (const side of [-1, 1]) {
        const o = lotPoint(l, -1.3), y = outwardYaw(l), a = this.goon(o.x + Math.cos(y) * side * 2.6, o.z - Math.sin(y) * side * 2.6, b.faction, b.lot); a.yaw = y; a.home = b.lot;
      }
      if (b.faction === 0) sim.guards(b).forEach((w, i) => {
        if (this.list.some(a => a.person === w)) return;
        const o = lotPoint(l, -1.1), y = outwardYaw(l), a = this.make('guard', o.x + Math.cos(y) * (2.4 - i * 4.8), o.z - Math.sin(y) * (2.4 - i * 4.8), w, b.lot); a.yaw = y; a.hp = 90;
      });
    }
    const civs = this.list.filter(a => a.kind === 'civ').length, cops = this.list.filter(a => a.kind === 'cop').length;
    for (let i = civs; i < (night ? 12 : 28) && i < civs + 4; i++) this.spawnWalker('civ', 24, 90);
    if (cops < 1 + (this.g.localHeat() > 40 ? 1 : 0) + this.g.wanted * 2) this.spawnWalker('cop', this.g.wanted ? 30 : 40, this.g.wanted ? 60 : 90);
  }

  hurt(a: Actor, dmg: number, byPlayer: boolean) {
    const g = this.g;
    if (a.mode === 'down') return;
    a.hp -= dmg; g.sfx('hit');
    if (byPlayer) {
      if (a.person && !a.person.crew && a.timer <= 0) { g.sim.feel(a.person, -12, 'You attacked them'); a.timer = 30; }
      if (a.kind === 'goon') { const h = g.sim.state.hostility; h[a.gang] = clamp(h[a.gang] + 4, 0, 100); }
      if (a.kind === 'cop') g.setWanted(2);
      else if (a.kind !== 'goon' || !a.raider) g.commit(a.kind === 'goon' ? 4 : 10);
    }
    if (a.kind === 'goon' || a.kind === 'cop') { for (const b of this.list) if (b.kind === a.kind && b.mode !== 'down' && dist2(a.x, a.z, b.x, b.z) < 400) b.mode = 'fight'; }
    else if (a.kind !== 'guard') { a.mode = 'flee'; a.hold = 8; }
    if (a.hp <= 0) {
      a.mode = 'down'; a.timer = 25; a.swing = 0; a.armed = false;
      if (a.kind === 'goon' && a.home >= 0 && !this.list.some(b => b.home === a.home && b.mode !== 'down')) { this.g.cleared(a.home); this.cleared.set(a.home, g.sim.now() + 30); }
    }
  }
  private step(a: Actor, tx: number, tz: number, speed: number, dt: number) {
    const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return d;
    a.yaw += wrapAngle(Math.atan2(-dx, -dz) - a.yaw) * Math.min(1, dt * 9);
    const m = Math.min(d, speed * dt); a.x += (dx / d) * m; a.z += (dz / d) * m;
    a.walk += speed * dt * 2.6; a.swing = Math.min(1, a.swing + dt * 6);
    return d;
  }

  update(dt: number) {
    const g = this.g, p = g.player; this.clock += dt;
    if ((this.think -= dt) <= 0) { this.think = 0.35; this.populate(); }
    for (const a of this.list) {
      a.timer = Math.max(0, a.timer - dt);
      if (a.mode === 'down') { a.down = Math.min(1, a.down + dt * 4); continue; }
      if (a.mode !== 'walk') a.visit = null;
      const d2 = dist2(a.x, a.z, p.x, p.z), far = d2 > 50 * 50;
      if (a.mode !== 'fight') a.armed = false;
      if (a.mode !== 'stand') a.seat = 0;
      if (a.swing > 1) a.swing = Math.max(1, a.swing - dt * 3);
      let moved = false;
      if (a.mode === 'walk') {
        // Give way to the player instead of walking through them.
        if (d2 > 1.4 || Math.abs(a.y - p.y) > 1.5) { if (a.visit) moved = this.browse(a, dt); else { if (this.step(a, a.tx, a.tz, a.speed, dt) < 0.4) this.wander(a); moved = true; } }
      } else if (a.mode === 'flee') {
        const d = Math.sqrt(d2) || 1; this.step(a, a.x + ((a.x - p.x) / d) * 4, a.z + ((a.z - p.z) / d) * 4, 4.6, dt); moved = true;
        if ((a.hold -= dt) <= 0) { const b = blockAt(g.city, a.x, a.z); if (a.kind === 'civ' && b) { a.block = b.id; a.mode = 'walk'; this.wander(a); a.visit = null; this.leaveShop(a); } else a.mode = 'stand'; }
      } else if (a.mode === 'fight') moved = this.fight(a, Math.sqrt(d2), dt);
      else {
        if (a.role === 'dancer') { a.yaw = a.rest + Math.sin(a.walk) * 0.9; a.walk += dt * 5; a.swing = 0.7; moved = true; }
        else if (!a.seat && d2 < (a.nest ? 9 : 36) && Math.abs(a.y - p.y) < 1.5) a.yaw += wrapAngle(Math.atan2(-(p.x - a.x), -(p.z - a.z)) - a.yaw) * Math.min(1, dt * 4);
        if (a.kind === 'goon' && d2 < 64 && Math.abs(a.y - p.y) < 1.5 && g.sim.state.hostility[a.gang] > 60 && !g.sheltered()) a.mode = 'fight';
        if (a.kind === 'cop' && g.wanted > 0) a.mode = 'fight';
      }
      if (a.kind === 'cop' && a.mode === 'walk' && g.wanted > 0 && d2 < 55 * 55) a.mode = 'fight';
      if (!moved) a.swing = a.swing > 1 ? a.swing : Math.max(0, a.swing - dt * 5);
      // Walkers follow sidewalks and never meet walls, so only free movers pay for collision.
      if (moved && !far && a.mode !== 'walk') g.walls.resolve(a, 0.3, a.y);
      a.y = a.floor ?? (far ? 0.15 : groundHeight(g.city, a.x, a.z));
    }
    // Your guards take on anyone attacking nearby.
    for (const w of this.list) if (w.kind === 'guard' && w.mode !== 'down') {
      const foe = this.list.find(a => a.kind === 'goon' && a.mode === 'fight' && dist2(a.x, a.z, w.x, w.z) < 225);
      if (foe) { if (this.step(w, foe.x, foe.z, 4, dt) < 1.6 && (w.hold -= dt) <= 0) { w.hold = 0.8; w.swing = 2; this.hurt(foe, 16, false); } }
    }
  }
  /** The next doorway on the way from a to b in one building, where null is the street outside it. Locked doors are no use. */
  private door(lot: number, y: number, from: { x: number; z: number } | null, to: { x: number; z: number } | null) {
    const g = this.g, l = g.city.lots[lot], f = lotFrame(l), [ox, oz] = f.at(0, 0), n = levelAt(y);
    const uv = (p: { x: number; z: number } | null) => p && { u: (p.x - ox) * f.rx + (p.z - oz) * f.rz, v: (p.x - ox) * f.nx + (p.z - oz) * f.nz };
    const shut = (o: Opening) => { const d = g.doors.all.get(o.type === 'street' ? STREET_KEY(lot) : n === 0 && o.v === 0 ? SHOP_KEY(lot) : o.key); return !!d && isLocked(g, d); };
    const q = wayThrough(g.city, lot, n, uv(from), uv(to), shut); if (!q) return null;
    const [x, z] = f.at(q.u, q.v); return { x, z };
  }
  /** Where to go first when a counter or a table stands between somebody and the way out of a room. Searches the floor close around them. */
  private round(a: Actor, to: { x: number; z: number }) {
    const N = 25, S = 0.4, mid = N >> 1, from = new Int16Array(N * N).fill(-1), at = (i: number) => ({ x: a.x + ((i % N) - mid) * S, z: a.z + (Math.floor(i / N) - mid) * S }), start = mid * N + mid, todo = [start]; from[start] = start;
    for (let k = 0; k < todo.length; k++) {
      const c = todo[k], p = at(c);
      if (dist2(p.x, p.z, to.x, to.z) < 6.5 && this.paths.open(p, to, a.y)) { // back along the way there, to the last spot in plain reach
        let n = c; while (n !== start && from[n] !== start && !this.paths.open(a, at(n), a.y)) n = from[n]; return n === start ? null : at(n);
      }
      for (const n of [c % N ? c - 1 : -1, c % N < N - 1 ? c + 1 : -1, c - N, c + N]) if (n >= 0 && n < N * N && from[n] === -1) { const q = at(n); if (this.g.walls.resolve(q, 0.29, a.y)) from[n] = -2; else { from[n] = c; todo.push(n); } }
    }
    return null;
  }
  /** Whether a body, and not only a look, fits along a straight line. Only matters close by, around door frames. */
  private fits(a: Actor, x: number, z: number) {
    const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz); if (d < 0.8 || d > 12) return true;
    const px = (-dz / d) * 0.26, pz = (dx / d) * 0.26, w = this.g.walls;
    return w.clear(a.x + px, a.z + pz, x + px, z + pz, a.y, 'gate') && w.clear(a.x - px, a.z - pz, x - px, z - pz, a.y, 'gate');
  }
  /** Head straight for a target in view, otherwise around what is in the way, by a street corner, or through the doors between here and there. */
  private chase(a: Actor, x: number, z: number, speed: number, dt: number) {
    const g = this.g;
    if (a.via && ((a.via.t -= dt) <= 0 || dist2(a.x, a.z, a.via.x, a.via.z) < 0.06)) a.via = null;
    if (!a.via) {
      a.via = { x, z, t: 0.4 };
      const outside = !g.roomAt(a.x, a.z, a.y) && !g.roomAt(x, z, a.y), around = outside && !this.paths.open(a, { x, z }, a.y) ? this.paths.next(a, { x, z }, a.y, this.clock) : null;
      if (around) a.via = { ...around, t: 1.5 };
      else if (!g.walls.clear(a.x, a.z, x, z, a.y, 'gate') || !this.fits(a, x, z)) {
        const room = g.roomAt(x, z, a.y), own = g.roomAt(a.x, a.z, a.y), to = { x, z };
        if (own) { const q = this.door(own.building, a.y, a, room?.building === own.building ? to : null); const n = q ?? to; a.via = { ...(this.paths.open(a, n, a.y) ? n : this.round(a, n) ?? n), t: 1.2 }; }
        else {
          const out = (room && this.door(room.building, a.y, null, to)) ?? to, near = dist2(a.x, a.z, out.x, out.z);
          // At the door, or in the doorway already: go through it.
          if (room && near < 1.5) a.via = { ...(this.door(room.building, a.y, a, to) ?? to), t: 1.2 };
          else if (room && g.walls.clear(a.x, a.z, out.x, out.z, a.y, 'gate')) a.via = { ...out, t: 3 };
          else {
            const score = (n: { x: number; z: number }) => Math.sqrt(dist2(a.x, a.z, n.x, n.z)) + 1.3 * Math.sqrt(dist2(n.x, n.z, out.x, out.z));
            const spots = this.nodes.filter(n => { const d = dist2(a.x, a.z, n.x, n.z); return d > 6 && d < 6400; }).sort((p, q) => score(p) - score(q)).slice(0, 12);
            const n = spots.find(q => g.walls.clear(a.x, a.z, q.x, q.z, a.y, 'gate')); if (n) a.via = { ...n, t: 6 };
          }
        }
      }
    }
    this.step(a, a.via.x, a.via.z, speed, dt);
  }
  /** Take the stairs after somebody. It costs time rather than a path: they turn up where the player would hear them coming. */
  private follow(a: Actor, dt: number) {
    const g = this.g, p = g.player, b = g.interiors.at(p.x, p.z);
    if ((a.climb += dt) < 4 + Math.abs(a.y - p.y) * 0.5 || a.swing > 1) return;
    a.climb = 0;
    if (!b) { if (a.floor !== null) { const q = lotPoint(g.city.lots[g.roomAt(a.x, a.z, a.y)?.building ?? 0], -1); if (dist2(q.x, q.z, a.x, a.z) < 900) { a.x = q.x; a.z = q.z; } a.floor = null; } return; }
    const l = b.plan.lot, k = skeleton(l), [x, z] = lotFrame(l).at(k.u + 1.5, k.c1 - 0.5), level = b.plan.levels.find(v => Math.abs(v.y - p.y) < 1); if (!level) return;
    a.x = x; a.z = z; a.floor = level.n ? level.y : null; a.via = null; g.sfx('step');
  }
  private fight(a: Actor, d: number, dt: number): boolean {
    const g = this.g, p = g.player;
    if (a.kind === 'cop' && g.wanted === 0) { a.mode = a.block >= 0 ? 'walk' : 'stand'; return false; }
    if (a.kind === 'goon' && !a.raider && d > 32) { a.mode = 'stand'; return false; }
    const target = a.raider && d > 14 ? lotPoint(g.city.lots[lotOf(a.lot)], -0.5) : p;
    a.hold -= dt;
    const level = Math.abs(a.y - p.y) < 1.6;
    if (!level && d < 22) this.follow(a, dt); else a.climb = 0;
    const armed = a.kind === 'cop' ? g.wanted >= 3 : a.raider, sees = d < 22 && level && g.walls.clear(a.x, a.z, p.x, p.z, a.y);
    a.armed = armed && (sees || d < 30);
    if (a.kind === 'cop' && sees) g.seen();
    if (armed && sees && d > 4 && a.hold <= 0 && target === p) {
      a.hold = 1.3 + Math.random(); a.swing = 2; g.sfx('shot', 0.5);
      if (Math.random() < (g.driving ? 0.2 : 0.42) - d * 0.008) g.hurtPlayer(a.kind === 'cop' ? 9 : 7);
    }
    if (d < 1.7 && level && target === p && !g.driving) {
      a.yaw = Math.atan2(-(p.x - a.x), -(p.z - a.z));
      if (a.kind === 'cop' && g.wanted < 3) { g.cuff(dt); return false; }
      if (a.hold <= 0) { a.hold = 0.9; a.swing = 2; g.hurtPlayer(a.kind === 'cop' ? 12 : 8); }
      return false;
    }
    if (a.raider && target !== p && dist2(a.x, a.z, target.x, target.z) < 2) return false;
    this.chase(a, target.x, target.z, a.kind === 'cop' ? 4.9 : 4.2, dt);
    return true;
  }
}
