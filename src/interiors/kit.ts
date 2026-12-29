import type { CarKind } from '../game/carPhysics';
import { fitCar, type IndoorCar } from '../render/indoorCars';
import type { Rng } from '../core/rng';
import type { MeshBuilder, Paint } from '../render/mesh';
import { picture } from '../render/models';
import { Shape } from '../render/shape';
import { SIDE, WALL, depthAt, fromCore, within, type Slant, type lotFrame } from '../world/city';
import { clearance, hits, type Level, type Opening, type Plan, type Rect, type Room } from '../world/interior';

export type Side = 'front' | 'back' | 'left' | 'right';
export interface SinkSpot { x: number; y: number; z: number; lot: number; kind: 'bath' | 'kitchen' | 'utility' }
export interface PersonSpot { u: number; v: number; y: number; role: Role; /** Unit direction they face, in u and v. */ fu: number; fv: number; /** Height of the seat under them, when they are sitting. */ seat?: number }
export type Role = 'resident' | 'worker' | 'staff' | 'guest' | 'dancer' | /** A police officer on duty indoors. */ 'officer';
export type BoxSink = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number) => void;

/** A clear piece of floor against a wall. x runs along the wall from 0 to w, z out into the room from 0 to d. */
export interface Spot {
  w: number; d: number;
  /** A box in the spot's own frame. Solid boxes block people. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, side: Paint, top?: Paint, solid?: boolean): void;
  /** One textured rectangle facing into the room, for screens, posters and cabinet fronts. The cheapest way to add detail. */
  face(x0: number, y0: number, x1: number, y1: number, z: number, p: Paint): void;
  /** The same place as a frame for drawing models and round shapes in: see `render/models.ts`. Nothing drawn with it blocks anybody. */
  art: Shape;
  /** A real car lengthwise along the spot, its middle `x` along and `z` out, `y` above the floor, shrunk to `len` if longer. */
  car(x: number, z: number, y: number, kind: CarKind, color: number, stage: IndoorCar['stage'], len: number): void;
  /** Records a sink/faucet location in world space so tapwater filling only triggers right at the sink. */
  sink?(x: number, z: number, kind: SinkSpot['kind']): void;
  /** Where a point of the spot is in the world, along it and out from it. */
  at(x: number, z: number): [number, number];
  /** Something that blocks people without being drawn. */
  solid(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void;
  /** Somebody standing or working here, facing into the room (or toward the wall). */
  person(x: number, z: number, role: Role, toWall?: boolean): void;
  /** Somebody sitting here on a seat of this height, facing along (dx, dz) in the spot's own frame. */
  sitter(x: number, z: number, role: Role, dx: number, dz: number, seat: number): void;
}

/**
 * What a room decorator gets to work with. It keeps doorways clear and stops things overlapping, so a decorator only
 * says what belongs in the room. Heights are measured from the floor. Everything lands in the floor's single mesh.
 */
export class Kit {
  readonly w: number; readonly d: number; people: PersonSpot[] = [];
  /** How brightly the room is lit, 0 to 1. Use it as the glow of every paint. */
  glow = 0.9;
  /** What the room is finished in, for a decorator whose trim goes with it. */
  skin?: Skin;
  /** Ceiling lamps, in lot metres, which the light of the room follows. */
  lamps: { u: number; v: number; y: number; size: number }[] = [];
  /** Lamps the damage has put out. `at` is how they hang, in lot metres. */
  busted: { u: number; v: number; y: number; w: number; d: number }[] = [];
  /** What the damage has taken from this room: the power, and how the boiler and the fuse box are. */
  out: { power?: boolean; boiler?: 'broken' | 'clean' | 'fair' | 'bad'; fuses?: 'broken' | 'clean' | 'fair' | 'bad' } = {};
  /** Cars standing in the room, in world metres. */
  cars: IndoorCar[] = [];
  /** Sinks/basins in the room, in world metres. */
  sinks: SinkSpot[] = [];
  private taken: Rect[] = []; private slant?: Slant;
  /** Once the floor's mesh has this many triangles, what follows is drawn more simply. */
  limit = Infinity;
  // Extra shop trim must not affect the triangle count used to choose
  // furnishings, collision boxes and searchable items on this floor.
  fittings?: () => void;
  readonly trim: (() => void)[] = [];
  constructor(readonly room: Room, readonly level: Level, readonly plan: Plan, readonly rng: Rng, private m: MeshBuilder, private f: ReturnType<typeof lotFrame>, private solid: BoxSink, /** The glass in this floor's outer walls, in lot metres. v0 is 0 for the front wall and 1 for the back. */ readonly windows: Rect[], /** The player owns it: fittings only, no movable furniture. */ readonly bare: boolean) {
    this.slant = plan.lot.slant; this.w = room.u1 - room.u0; this.d = room.v1 - room.v0;
    for (const o of level.openings) { const c = clearance(o, o.type ? 0.95 : 0.4); if (!o.type && this.slant && o.along === 'v') { c.u0 -= 0.6; c.u1 += 0.6; } if (hits(c, room)) this.taken.push(c); }
    // Corner buildings are tight round the stairs: the hall stays empty, and the big rooms keep an aisle along the wall between their doors.
    if (this.slant) { if (room.kind === 'corridor') this.taken.push(room); else { const u = fromCore(plan.lot, SIDE, SIDE + 0.95); if (room.u0 < u[1] && room.u1 > u[0]) this.taken.push({ u0: u[0], u1: u[1], v0: 0, v1: depthAt(plan.lot, u[0] < room.u0 + 0.1 ? u[0] : u[1], WALL + 0.8) }); } }
  }
  /** Part of the room, in room metres, to furnish as an area of its own. Its edges are not all real walls, so mind what you hang. */
  zone(u0: number, v0: number, u1: number, v1: number): Kit {
    const r = this.room, z = new Kit({ ...r, u0: r.u0 + u0, v0: r.v0 + v0, u1: r.u0 + u1, v1: r.v0 + v1 }, this.level, this.plan, this.rng, this.m, this.f, this.solid, this.windows, this.bare);
    z.taken = this.taken; z.people = this.people; z.lamps = this.lamps; z.busted = this.busted; z.out = this.out; z.cars = this.cars; z.sinks = this.sinks; z.glow = this.glow; z.layoutOffset = this.layoutOffset; z.limit = this.limit; z.skin = this.skin; return z;
  }
  /** A floor of its own over this room, such as a balcony, `h` up. */
  upstairs(h: number): Kit {
    const z = new Kit({ ...this.room, high: this.ceil - h }, { ...this.level, y: this.level.y + h }, this.plan, this.rng, this.m, this.f, this.solid, this.windows, this.bare);
    z.people = this.people; z.lamps = this.lamps; z.busted = this.busted; z.out = this.out; z.cars = this.cars; z.sinks = this.sinks; z.glow = this.glow; z.layoutOffset = this.layoutOffset; z.limit = this.limit; z.skin = this.skin; return z;
  }
  /** The room's own random numbers, for models that want some. */
  readonly rnd = () => this.rng.next();
  get ceil() { return this.room.high ?? this.level.ceil; }
  /** Difference between layout cost and rendered triangles. Visual trim must not reshuffle furniture. */
  layoutOffset = 0;
  /** The floor, or this room's share of it, holds so much already that extras are better left out. */
  get full() { return this.drawn > 9800 || this.drawn > this.limit + 900; }
  /** Budget used on the floor so far, for a decorator whose centrepiece may go past the room's share. */
  get drawn() { return this.m.triangles + this.layoutOffset; }
  /** Whether this room has used up its share of the floor's detail. */
  get lite() { return this.drawn > this.limit; }
  /** A surface. Timber and cloth without a scale are taken to be furniture, and get a polished grain and an upholstery weave. */
  paint(tex: Paint['tex'], color = 0xffffff, scale?: number, glow = this.glow): Paint { return tex === 'wood' && !scale ? { tex: 'grain', color, glow, scale: 1.1 } : tex === 'cloth' ? { tex: 'fabric', color, glow, scale: scale ? scale * 0.4 : 0.5 } : { tex, color, glow, scale }; }
  flat(color: number, glow = this.glow): Paint { return { tex: 'white', color, glow }; }
  /** A box anywhere in the room, in metres from its front left corner. Does not check for space. */
  box(u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, side: Paint, top: Paint = side, solid = false) {
    const { room: r, level: l } = this, [ax, az] = this.f.at(r.u0 + u0, r.v0 + v0), [bx, bz] = this.f.at(r.u0 + u1, r.v0 + v1);
    const s = (this.art ??= new Shape(this.m, 0, l.y, 0)); s.lite = this.lite; s.auto(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), side, top);
    if (solid) this.solid(r.u0 + u0, l.y + y0, r.v0 + v0, r.u0 + u1, l.y + y1, r.v0 + v1);
  }
  /** Whether a rectangle, in room metres, is still free. */
  free(u0: number, v0: number, u1: number, v1: number) {
    if (u0 < -0.001 || v0 < -0.001 || u1 > this.w + 0.001 || v1 > this.d + 0.001) return false;
    // This runs thousands of times a floor, so it stays free of closures and allocation.
    const a = this.room.u0, b = this.room.v0, list = this.taken; u0 += a; u1 += a; v0 += b; v1 += b;
    const s = this.slant; if (s && s.a * (s.a > 0 ? u1 : u0) + s.b * v1 > s.c - WALL) return false;
    for (let i = 0; i < list.length; i++) { const t = list[i]; if (t.u0 < u1 && t.u1 > u0 && t.v0 < v1 && t.v1 > v0) return false; }
    return true;
  }
  /** Something to bump into that is drawn some other way, or not at all. */
  block(u0: number, v0: number, u1: number, v1: number, h: number) { const r = this.room, y = this.level.y; this.solid(r.u0 + u0, y, r.v0 + v0, r.u0 + u1, y + h, r.v0 + v1); }
  claim(u0: number, v0: number, u1: number, v1: number) { const r = this.room; this.taken.push({ u0: r.u0 + u0, v0: r.v0 + v0, u1: r.u0 + u1, v1: r.v0 + v1 }); }
  /**
   * Finds space for something w wide and d deep against a wall, or returns null when there is none. `gap` leaves
   * walking room in front. Things taller than a window sill stay clear of the glass.
   */
  against(w: number, d: number, h = 1, gap = 0, sides: Side[] = this.rng.shuffle<Side>(['left', 'right', 'back', 'front'])): Spot | null {
    for (const s of sides) {
      const len = s === 'front' || s === 'back' ? this.w : this.d, room = len - w;
      if (room < 0) continue;
      const from = this.rng.next() * room;
      for (let k = 0; k < 14; k++) {
        const a = Math.round(((from + (k * room) / 14) % (room + 1e-6)) * 20) / 20, r = this.strip(s, a, 0, a + w, d + gap);
        if (!this.free(r.u0, r.v0, r.u1, r.v1) || (h > 0.8 && this.glazed(s, a, w))) continue;
        const c = this.strip(s, a, 0, a + w, d); this.claim(c.u0, c.v0, c.u1, c.v1);
        return this.spot(s, a, w, d);
      }
    }
    return null;
  }
  /** Finds space for something standing free of the walls, with walking room all round. It faces the street. */
  middle(w: number, d: number, gap = 0.6): Spot | null {
    for (let k = 0; k < 16; k++) {
      const u = gap + this.rng.next() * (this.w - w - gap * 2), v = gap + this.rng.next() * (this.d - d - gap * 2);
      if (u < gap || v < gap || !this.free(u - gap, v - gap, u + w + gap, v + d + gap)) continue;
      this.claim(u, v, u + w, v + d); return this.frame('back', u, this.d - v - d, w, d);
    }
    return null;
  }
  /** Fills the room with rows of the same thing, wherever there is space. */
  rows(w: number, d: number, gapU: number, gapV: number, put: (s: Spot, i: number) => void, max = 12) {
    const nu = Math.floor((this.w - gapU) / (w + gapU)), nv = Math.floor((this.d - gapV) / (d + gapV)), pu = (this.w - nu * w) / (nu + 1), pv = (this.d - nv * d) / (nv + 1);
    let i = 0;
    for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) {
      const u = pu + a * (w + pu), v = pv + b * (d + pv);
      if (i >= max || !this.free(u, v, u + w, v + d)) continue;
      this.claim(u, v, u + w, v + d); put(this.frame('back', u, this.d - v - d, w, d), i++);
    }
  }
  /** Something flat on a wall, such as a poster, a clock or a sign. Takes no floor. */
  hang(w: number, y0: number, y1: number, p: Paint, sides: Side[] = this.rng.shuffle<Side>(['left', 'right', 'back']), /** What to frame it in, if anything. */ frame?: Paint, trim?: (art: Shape) => void) {
    for (const s of sides) {
      const len = s === 'front' || s === 'back' ? this.w : this.d;
      for (let k = 0; k < 6; k++) {
        const a = 0.1 + this.rng.next() * (len - w - 0.2), r = this.strip(s, a, 0, a + w, 0.04);
        if (a < 0.1 || (this.slant && !this.free(r.u0, r.v0, r.u1, r.v1)) || this.taken.some(t => hits(t, { u0: r.u0 + this.room.u0, u1: r.u1 + this.room.u0, v0: r.v0 + this.room.v0, v1: r.v1 + this.room.v0 })) || this.glazed(s, a, w)) continue;
        const f = this.frame(s, a, 0, w, 0.04); if (frame) picture(f.art, 0, y0, w, y1 - y0, frame, p); else f.face(0, y0, w, y1, 0.03, p);
        if (trim) this.trim.push(() => trim(f.art));
        return true;
      }
    }
    return false;
  }
  /** Light from something that isn't a ceiling lamp, such as a hanging lamp in a hall, at a height above the floor. */
  light(u: number, v: number, y: number, size = 1.1) { const r = this.room; this.lamps.push({ u: r.u0 + u, v: r.v0 + v, y: this.level.y + y, size }); }
  /** A lit panel on the ceiling. Two triangles. */
  lamp(u = this.w / 2, v = this.d / 2, w = 0.5, d = 0.5, color = 0xfff4dc) {
    // In a corner building, a light that would hang past the slanted wall moves in toward the stairs.
    if (this.slant) { const l = this.plan.lot, r = this.room, in0 = this.slant.a > 0 ? 0 : this.w; for (let i = 0; i < 12 && !(within(l, r.u0 + u - w / 2, r.v0 + v + d / 2, WALL) && within(l, r.u0 + u + w / 2, r.v0 + v + d / 2, WALL)); i++) { u += (in0 - u) * 0.15; v *= 0.85; } }
    const { f, room: r } = this, [x, z] = f.at(r.u0 + u - w / 2, r.v0 + v + d / 2);
    // In a warehouse shop the lamps hang down on rods, or the floor would be too far from them to see by.
    const at = r.kind === 'shop' && this.ceil > 4.5 ? 3.9 : this.ceil - 0.03;
    if (at < this.ceil - 0.5) { for (const e of [0.1, w - 0.1]) this.box(u - w / 2 + e - 0.015, at, v - 0.015, u - w / 2 + e + 0.015, this.ceil, v + 0.015, this.flat(0x2a2c30)); this.box(u - w / 2 - 0.04, at + 0.005, v - d / 2 - 0.04, u + w / 2 + 0.04, at + 0.09, v + d / 2 + 0.04, this.flat(0x54585c)); }
    // With the fuses blown the fitting is dark and gives a fraction of the light. A botched fuse box leaves one in the basement stuttering.
    const dead = this.out.power, stutter = dead || (this.out.fuses === 'bad' && this.level.n < 0 && !this.busted.length);
    this.lamps.push({ u: r.u0 + u, v: r.v0 + v, y: this.level.y + at, size: (0.55 + Math.min(0.6, w * d * 1.2)) * (dead ? 0.35 : 1) });
    if (stutter) this.busted.push({ u: r.u0 + u, v: r.v0 + v, y: this.level.y + at, w, d });
    if (dead) color = 0x3a3830;
    // The housing goes round the panel and never behind it: two surfaces that close together flicker, and the dark one wins from across a room.
    if (r.kind === 'shop' && at >= this.ceil - 0.5) this.trim.push(() => {
      const p = this.flat(0x484c50), e = 0.03, u0 = u - w / 2, u1 = u + w / 2, v0 = v - d / 2, v1 = v + d / 2;
      for (const [a, b] of [[u0 - e, u0], [u1, u1 + e]]) this.box(a, at - 0.006, v0 - e, b, this.ceil, v1 + e, p);
      for (const [a, b] of [[v0 - e, v0], [v1, v1 + e]]) this.box(u0, at - 0.006, a, u1, this.ceil, b, p);
    });
    this.m.quad([x, this.level.y + at, z], [f.rx * w, 0, f.rz * w], [-f.nx * d, 0, -f.nz * d], 1, 1, this.flat(color, dead ? 0.4 : 1));
  }
  person(u: number, v: number, role: Role, fu = 0, fv = -1, seat?: number) { this.people.push({ u: this.room.u0 + u, v: this.room.v0 + v, y: this.level.y, role, fu, fv, seat }); }

  private art?: Shape;
  /** The room's own frame for models: x along the front wall, z into the room. Heights are from the floor. */
  shape() { const { room: r, f } = this, [x, z] = f.at(r.u0, r.v0); return new Shape(this.m, x, this.level.y, z, f.rx, f.rz, f.nx, f.nz, this.glow, this.lite); }
  private glazed(s: Side, a: number, w: number) { const at = this.room.u0 + a; return (s === 'front' || s === 'back') && this.windows.some(p => p.v0 === (s === 'front' ? 0 : 1) && at < p.u1 && at + w > p.u0); }
  private strip(s: Side, a0: number, b0: number, a1: number, b1: number): Rect {
    return s === 'front' ? { u0: a0, u1: a1, v0: b0, v1: b1 } : s === 'back' ? { u0: a0, u1: a1, v0: this.d - b1, v1: this.d - b0 } : s === 'left' ? { u0: b0, u1: b1, v0: a0, v1: a1 } : { u0: this.w - b1, u1: this.w - b0, v0: a0, v1: a1 };
  }
  private spot(s: Side, a: number, w: number, d: number) { return this.frame(s, a, 0, w, d); }
  /** A spot at an exact place: `a` along the wall, `b` out from it. Does not check for space, so claim it yourself. */
  frame(s: Side, a: number, b: number, w: number, d: number): Spot {
    const { room, level } = this, at = (x: number, z: number) => { const r = this.strip(s, a + x, b + z, a + x, b + z); return this.f.at(room.u0 + r.u0, room.v0 + r.v0); };
    const [ox, oz] = at(0, 0), [ax, az] = at(1, 0), [bx, bz] = at(0, 1);
    return {
      car: (x, z, y, kind, color, stage, len) => { const [px, pz] = at(x, z), [qx, qz] = at(x + 1, z); this.cars.push({ x: px, y: level.y + y, z: pz, yaw: Math.atan2(px - qx, pz - qz), kind, color, stage, size: fitCar(kind, len) }); },
      sink: (x, z, kind) => { const [px, pz] = at(x, z); this.sinks.push({ x: px, y: level.y, z: pz, lot: room.place >= 0 ? room.place : this.plan.lot.id, kind }); },
      w, d, at, art: new Shape(this.m, ox, level.y, oz, ax - ox, az - oz, bx - ox, bz - oz, this.glow, this.lite),
      solid: (x0, y0, z0, x1, y1, z1) => { const r = this.strip(s, a + x0, b + z0, a + x1, b + z1); this.solid(room.u0 + r.u0, level.y + y0, room.v0 + r.v0, room.u0 + r.u1, level.y + y1, room.v0 + r.v1); },
      box: (x0, y0, z0, x1, y1, z1, side, top = side, solid = true) => { const r = this.strip(s, a + x0, b + z0, a + x1, b + z1); this.box(r.u0, y0, r.v0, r.u1, y1, r.v1, side, top, solid); },
      face: (x0, y0, x1, y1, z, p) => {
        // Drawn left to right as somebody in the room sees it.
        const flip = s === 'front' || s === 'right', [p0, p1] = flip ? [x1, x0] : [x0, x1], q = (x: number) => { const r = this.strip(s, a + x, b + z, a + x, b + z), [wx, wz] = this.f.at(room.u0 + r.u0, room.v0 + r.v0); return [wx, wz]; };
        const [ax, az] = q(p0), [bx, bz] = q(p1), len = Math.abs(x1 - x0);
        this.m.quad([ax, level.y + y0, az], [bx - ax, 0, bz - az], [0, y1 - y0, 0], p.scale ? len / p.scale : 1, p.scale ? (y1 - y0) / p.scale : 1, p, 0.95);
      },
      person: (x, z, role, toWall = false) => { const r = this.strip(s, a + x, b + z, a + x, b + z), k = toWall ? -1 : 1, [fu, fv] = { front: [0, k], back: [0, -k], left: [k, 0], right: [-k, 0] }[s]; this.person(r.u0, r.v0, role, fu, fv); },
      sitter: (x, z, role, dx, dz, seat) => { const p = this.strip(s, a + x, b + z, a + x, b + z), q = this.strip(s, a + x + dx, b + z + dz, a + x + dx, b + z + dz); this.person(p.u0, p.v0, role, q.u0 - p.u0, q.v0 - p.v0, seat); },
    };
  }
}
export type Decorator = (k: Kit) => void;
/** Surfaces and lighting for one kind of room. */
export interface Skin { wall: Omit<Paint, 'glow'>; floor: Omit<Paint, 'glow'>; ceil?: Omit<Paint, 'glow'>; glow: number }
export type { Opening };
