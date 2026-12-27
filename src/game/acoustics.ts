import type { Heard, Outside, Space } from '../audio';
import type { Door } from '../render/doors';
import { WALL, lotHeight, skeleton } from '../world/city';
import type { Room, RoomKind } from '../world/interior';
import type { Game } from './game';
import type { Box, Colliders } from './physics';

/**
 * How sound gets from where it is made to the player's ears: how far it has to go, what it goes through or round on
 * the way, and how the place they stand in rings. Only numbers come out of here. src/audio.ts turns them into sound.
 * The formulas are the real ones, with losses scaled down so that things behind a wall can still be made out.
 */
export interface Point { x: number; y: number; z: number }
/** Where something happens. y is the floor it happens on, and the player's own if left out. */
export interface At { x: number; z: number; y?: number }
const SOUND = 343, clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export const loudness = (db: number) => 10 ** (-db / 20);

// ---------- through walls ----------
/** What is lost on the way: decibels off the whole sound, and the pitch above which nothing much is left. */
export interface Loss { db: number; hz: number }
const OPEN_HZ = 11000;
/** The mass law: every doubling of a wall's weight takes 6 dB more, and high notes go first. Weight goes by thickness: 8 dB for one skin of a partition, 19 for an outside wall, and next to nothing is left behind a whole building. */
export function wallLoss(b: Box): Loss {
  const t = Math.min(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0), k = 1 + 25 * t;
  return b.clear ? { db: 12, hz: 1800 } : { db: 20 * Math.log10(k), hz: 2200 / k };
}
/** Losses one after another. */
export const together = (list: Loss[]): Loss => ({ db: list.reduce((n, l) => n + l.db, 0), hz: 1 / Math.sqrt(list.reduce((n, l) => n + 1 / l.hz ** 2, 1 / OPEN_HZ ** 2)) });
/** Going round an edge, by how many metres longer the way is (Maekawa's curve at 500 Hz). Low notes bend, high ones don't. */
export const bendLoss = (extra: number): Loss => ({ db: Math.min(26, 10 * Math.log10(3 + 20 * ((2 * extra * 500) / SOUND)) - 3), hz: 4500 / (1 + 2.2 * extra) ** 0.9 });
/** What the air itself takes from high notes: about 3 dB at 8 kHz over 30 metres. */
export const airHz = (d: number) => Math.min(OPEN_HZ, 8000 * Math.sqrt(30 / Math.max(1, d)));
/** Between two points out in the street nothing is ever silent: sound comes over the roofs and off the buildings opposite. */
const OVER_ROOFS: Loss = { db: 24, hz: 520 };

export interface Path extends Loss { /** The corner or doorway it comes round, if that is louder than straight through. */ via: Point | null; /** Metres it travels. */ long: number }
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const free = (w: Colliders, a: Point, b: Point) => { const d = apart(a, b); return d < 0.05 || w.ray(a.x, a.y, a.z, (b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d, d) >= d - 0.02; };
/** The loudest way from one point to another: straight, through what is between, round a corner of it, or by an open door. */
export function trace(w: Colliders, doors: Iterable<Door>, a: Point, b: Point, bothOutside = false): Path {
  const d = apart(a, b), hit = w.pierce(a.x, a.y, a.z, b.x, b.y, b.z); if (!hit.length) return { db: 0, hz: OPEN_HZ, via: null, long: d };
  let best: Path = { ...together(hit.map(wallLoss)), via: null, long: d };
  const round = (c: Point) => {
    const long = apart(a, c) + apart(c, b), loss = bendLoss(long - d);
    if (loss.db < best.db && free(w, a, c) && free(w, c, b)) best = { ...loss, via: c, long };
  };
  const y = (a.y + b.y) / 2, G = 0.3, near = hit.length > 3 ? [hit[0], hit[1], hit[hit.length - 1]] : hit;
  for (const q of near) {
    if (q.y1 - q.y0 < 0.5) continue; // a floor: nobody hears round the edge of that
    for (const x of [q.x0 - G, q.x1 + G]) for (const z of [q.z0 - G, q.z1 + G]) round({ x, y, z });
    if (bothOutside && q.y1 - Math.max(a.y, b.y) < 5) round({ x: (Math.max(q.x0, Math.min(q.x1, a.x)) + Math.max(q.x0, Math.min(q.x1, b.x))) / 2, y: q.y1 + G, z: (Math.max(q.z0, Math.min(q.z1, a.z)) + Math.max(q.z0, Math.min(q.z1, b.z))) / 2 });
  }
  const by = (p: Point, o: Door) => Math.abs(p.x - o.x) < 14 && Math.abs(p.z - o.z) < 14 && Math.abs(p.y - 1.2 - o.y) < 2.5;
  for (const o of doors) if (o.t > 0.25 && (by(a, o) || by(b, o))) round({ x: o.x, y: o.y + 1.2, z: o.z });
  return bothOutside && best.db > OVER_ROOFS.db ? { ...OVER_ROOFS, via: null, long: d } : best;
}

// ---------- the ring of a room ----------
/** How much of the sound that reaches the walls each kind of room swallows, 0 to 1: tile and concrete little, beds and carpets a lot. */
const SOFT: Record<RoomKind, number> = {
  shop: 0.16, stock: 0.14, vault: 0.05, lobby: 0.08, passage: 0.08, corridor: 0.1, stairs: 0.045, hut: 0.1, staff: 0.12,
  living: 0.28, studio: 0.26, kitchen: 0.13, bath: 0.07, bedroom: 0.36, study: 0.3, loft: 0.15, penthouse: 0.17,
  office: 0.26, manager: 0.26, executive: 0.3, meeting: 0.28, breakroom: 0.16, warehouse: 0.06, club: 0.24, boiler: 0.07, electrical: 0.08, laundry: 0.07, lockup: 0.1, storage: 0.06, storehall: 0.05, storedesk: 0.12,
  nave: 0.08, turbine: 0.06, clockroom: 0.07, lighthouse: 0.05, rotunda: 0.07, chamber: 0.16, ward: 0.3, concourse: 0.09, checkpoint: 0.12, baggage: 0.07, frontdesk: 0.1, squadroom: 0.18, captain: 0.28, interrogation: 0.09, armory: 0.05, foyer: 0.2, auditorium: 0.3, capitolhall: 0.07, gallery: 0.09, millhall: 0.08, markethall: 0.1, dome: 0.08,
};
/** Sabine's formula: seconds until a sound has died away by 60 dB, and how far from its source the ring is as loud as the sound itself. `things` is how much furniture there is to soak it up. */
export function ringOf(kind: RoomKind, w: number, d: number, h: number, things = 0): { rt: number; reach: number } {
  const V = w * d * h, S = 2 * (w * d + w * h + d * h), A = S * SOFT[kind] + things * 0.5 + 0.004 * V;
  return { rt: (0.161 * V) / A, reach: 0.14 * Math.sqrt(A) };
}

/** Which side of the player a point is on, and how much that shows. Something at arm's length is on neither. */
export function side(ear: Point & { fx: number; fz: number }, p: Point): { pan: number; behind: number } {
  const dx = p.x - ear.x, dz = p.z - ear.z, d = Math.hypot(dx, dz); if (d < 0.05) return { pan: 0, behind: 0 };
  const k = clamp01(d / 1.5) * clamp01((d / Math.hypot(d, p.y - ear.y)) * 1.2);
  return { pan: ((dx * -ear.fz + dz * ear.fx) / d) * 0.85 * k, behind: clamp01(-(dx * ear.fx + dz * ear.fz) / d) * k };
}

/** The player's ears: where they are, which way they face, and what sort of place they are in. */
export class Ears implements Point {
  x = 0; y = 0; z = 0; fx = 0; fz = -1;
  space: Space = { kind: 'street', rt: 0.9, wet: 0.2, reach: 2, left: null, right: null };
  outside: Outside = { gain: 1, hz: OPEN_HZ, pan: 0 };
  /** The room the ears are in, or null out of doors. */ room: { room: Room; lot: number } | null = null;
  private aged = 9; private sky = 1;
  constructor(private g: Game) {}
  /** Open sky, or at least no building round the point. Roofs count as outside. */
  isOutside(p: Point) { const a = this.g.interiors.at(p.x, p.z); return !a || (p.y > lotHeight(a.plan.lot) && !a.plan.lot.mark); }
  place(p: Point, fx: number, fz: number, dt: number) {
    const l = Math.hypot(fx, fz) || 1, jumped = Math.hypot(p.x - this.x, p.y - this.y, p.z - this.z) > 3;
    this.x = p.x; this.y = p.y; this.z = p.z; this.fx = fx / l; this.fz = fz / l;
    if ((this.aged += dt) > 0.25 || jumped) { this.aged = 0; this.survey(); }
  }
  /** What a sound made at a point sounds like from here. `ref` is how far off it is still at full strength, `reach` where it is gone. */
  hear(p: Point, ref: number, reach: number, path?: Path): Heard {
    if (!path) { if (apart(this, p) > reach) return { gain: 0, wet: 0, hz: 1000, pan: 0, lag: 0 }; path = this.trace(p); }
    const d = path.long, from = side(this, path.via ?? p), open = clamp01((reach - d) / (reach * 0.35)), loss = loudness(path.db) * open, { space } = this;
    // The direct sound fades with distance. In a room the ring is the same everywhere, so far things are mostly ring; in the street it fades too, only slower.
    const direct = ref / Math.max(ref, d), ring = space.kind === 'room' ? ref / Math.max(ref, space.reach) : direct ** 0.6;
    return { gain: direct * loss * (1 - 0.12 * from.behind), wet: ring * loss * space.wet, hz: Math.min(path.hz, airHz(d)) * (1 - 0.35 * from.behind), pan: from.pan, lag: d / SOUND };
  }
  trace(p: Point): Path {
    // From the pavement a cellar is behind its ceiling and the ground.
    if (p.y < -0.5 && !this.room) return { db: 20, hz: 170, via: null, long: apart(this, p) };
    return trace(this.g.walls, this.g.doors.all.values(), this, p, !this.room && this.isOutside(p));
  }

  /** Measures the place: a room by its size and what is in it, a street by how close the walls are. */
  private survey() {
    const g = this.g, a = g.interiors.at(this.x, this.z), roofed = !this.isOutside(this), at = a && roofed ? g.interiors.room(a.plan.lot.id, this.x, this.y - 1.4, this.z) : null;
    // Standing in a doorway is in no room at all, so the last one stays.
    if (at) this.room = { room: at.room, lot: a!.plan.lot.id }; else if (!roofed) this.room = null;
    if (this.room) {
      const r = this.room.room, level = at?.level, high = r.high ?? level?.ceil ?? 3, things = r.place < 0 ? 0 : g.sim.state.furn.reduce((n, f) => n + (f.lot === r.place ? 1 : 0), 0);
      const { rt, reach } = ringOf(r.kind, r.u1 - r.u0, r.v1 - r.v0, high, things);
      this.space = { kind: 'room', rt, reach, wet: 0.65, left: null, right: null }; this.outside = this.leak(at?.level.n ?? 0); return;
    }
    this.outside = { gain: 1, hz: OPEN_HZ, pan: 0 };
    const cast = (dx: number, dz: number) => g.walls.ray(this.x, this.y, this.z, dx, 0, dz, 40);
    let walls = 0; for (let i = 0; i < 8; i++) walls += 1 - cast(Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)) / 40;
    this.sky += (1 - walls / 8 - this.sky) * 0.5; const shut = 1 - this.sky;
    const wall = (s: 1 | -1) => { const d = cast(-this.fz * s, this.fx * s); return d > 2 && d < 40 ? { lag: (2 * d) / SOUND, gain: 0.5 * Math.min(1, 4 / d) } : null; };
    this.space = { kind: 'street', rt: 0.6 + 1.3 * shut, wet: 0.08 + 0.35 * shut, reach: 2, left: wall(-1), right: wall(1) };
  }
  /** How much of the street comes in: through the walls and windows of this room, and by any door that stands open. */
  private leak(n: number): Outside {
    const { room: r, lot } = this.room!, l = this.g.city.lots[lot], front = r.v0 <= WALL + 0.01, rear = r.v1 >= skeleton(l).back - 0.01;
    const shut: Loss = n < 0 ? { db: 24, hz: 170 } : r.kind === 'shop' && front ? { db: 7, hz: 1300 } : front || rear ? { db: 9, hz: 650 } : { db: 15, hz: 300 };
    let gain = loudness(shut.db), hz = shut.hz, pan = 0;
    for (const d of this.g.doors.all.values()) if (d.lot === lot && d.t > 0.05 && (d.o.v < 0.2 || d.o.type === 'back') && Math.abs(d.y - (this.y - 1.4)) < 2) {
      const at = { x: d.x, y: d.y + 1.2, z: d.z }, off = apart(this, at), here = 0.85 * d.t * Math.min(1.4, d.o.w) / (1 + (off / 2.5) ** 1.2) * (free(this.g.walls, this, at) ? 1 : 0.35);
      const all = Math.hypot(gain, here), k = (here / all) ** 2; hz = hz ** (1 - k) * 6000 ** k; pan += (side(this, at).pan - pan) * k; gain = all;
    }
    return { gain: Math.min(1, gain), hz, pan };
  }
}
