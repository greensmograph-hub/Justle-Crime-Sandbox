import { bayPoint, baysOf, carLotsOf } from '../world/carlots';
import { lotOf, lotPoint, onLot, shopLevel, type City, type Lot, walkways } from '../world/city';
import { BIZ, GANGS } from '../sim/data';
import { errands } from '../sim/missions';
import { tillOf, waiting } from '../sim/fronts';
import type { Faction } from '../sim/sim';
import { CREW_TURF, TONES, sideTone } from './tone';
import { ART, type Place } from '../world/logos';
import { knownCrew, knownGang, seenHolder } from '../sim/unlocks';
import { crewAt } from '../sim/rivals';
import type { Gang } from '../sim/data';
import { riseOf } from '../sim/rise';
import { knownSpots } from '../sim/nightlife';
import { crewTone } from './rise';
import { route } from '../game/route';
import type { Game } from '../game/game';
import { outOfTown } from '../world/country';

const PAL = { water: '#0c2f4d', hill: '#5a4a30', slope: '#6d5c3a', road: '#4a4a4e', block: '#242427', lot: '#333338', shop: '#74747c', park: '#1f4a2a', field: '#4e4a26', wood: '#1a3d24', dirt: '#5a4630' };
/** Metres of open water or hillside drawn between town and the county, which is really much further off. */
const BETWEEN = 80;

/** Kinds of mark the full map can switch off. The raid, your marker, your pins and your own vehicles always show. */
export type Layer = 'yours' | 'rivals' | 'people' | 'jobs' | 'turf' | 'police' | 'names';

/** How each faction's turf is drawn: yours is a plain wash, rivals are stripes, dots, bars and crosses, so it reads without colour too. */
let washes: (string | CanvasPattern)[] | null = null;
function wash(f: number, scale = 1) {
  washes ??= [0, ...GANGS, CREW_TURF].map(n => {
    const ink = TONES[sideTone(n)]; if (!n) return `${ink}80`;
    const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 12; g.fillStyle = g.strokeStyle = `${ink}d0`; g.lineWidth = 2.5;
    if (n === 1) for (const o of [-12, 0, 12]) { g.beginPath(); g.moveTo(o - 2, 14); g.lineTo(o + 14, -2); g.stroke(); } else if (n === 2) for (const [x, y] of [[3, 3], [9, 9]]) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } else if (n === 3) g.fillRect(0, 4, 12, 4); else if (n === 4) { g.fillRect(4.8, 2, 2.4, 8); g.fillRect(2, 4.8, 8, 2.4); } else { g.lineWidth = 1.6; for (const o of [-12, 0, 12]) { g.beginPath(); g.moveTo(o - 2, -2); g.lineTo(o + 14, 14); g.stroke(); } }
    return g.createPattern(c, 'repeat')!;
  });
  // Patterns keep their size on screen however far the map is zoomed in.
  const w = washes[f]; if (typeof w !== 'string') w.setTransform?.(new DOMMatrix().scale(1 / Math.max(1, scale)));
  return w;
}

/** Fills a shape in a side's colour, and for rivals lays their pattern faintly over it, so it reads without colour too. */
function tint(g: CanvasRenderingContext2D, f: number, scale: number, strength: number, fill: () => void) {
  g.globalAlpha = strength; g.fillStyle = TONES[sideTone(f)]; fill();
  if (f) { g.globalAlpha = 0.3; g.fillStyle = wash(f, scale); fill(); }
  g.globalAlpha = 1;
}

export type Mark = 'yours' | 'rival' | 'known' | 'shut' | 'job' | 'raid' | 'envelope' | 'goal' | 'car' | 'goon' | 'cop' | 'lair' | 'crew' | 'pin';
/** Map markers differ by shape, so they read without colour. On a black edge. */
const INK: Record<Mark, string> = { yours: TONES.you, rival: '#fff', known: '#fff', shut: '#999', job: TONES.bank, raid: TONES.bad, envelope: TONES.cash, goal: TONES.goal, car: TONES.cash, goon: '#fff', cop: TONES.bad, lair: '#fff', crew: '#fff', pin: TONES.net };
export function mark(g: CanvasRenderingContext2D, kind: Mark, x: number, y: number, r: number, ink = INK[kind]) {
  const path = (...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(x + p[i] * r, y + p[i + 1] * r); g.closePath(); };
  const ring = (k: number) => { g.beginPath(); g.arc(x, y, r * k, 0, 7); };
  const draw = (fill: string, line: string, w: number) => { g.lineWidth = w + 3; g.strokeStyle = '#000'; g.stroke(); g.fillStyle = fill; g.fill(); g.lineWidth = w; g.strokeStyle = line; if (w) g.stroke(); };
  const cross = (a: number, b: number) => { g.beginPath(); g.moveTo(x - a * r, y - b * r); g.lineTo(x + a * r, y + b * r); g.moveTo(x - b * r, y + a * r); g.lineTo(x + b * r, y - a * r); g.lineWidth = r * 0.5 + 3; g.strokeStyle = '#000'; g.stroke(); g.lineWidth = r * 0.5; g.strokeStyle = ink; g.stroke(); };
  g.save(); g.lineJoin = 'miter';
  if (kind === 'yours') { path(-1, -1, 1, -1, 1, 1, -1, 1); draw(ink, ink, 0); }
  else if (kind === 'rival') { path(-0.8, -0.8, 0.8, -0.8, 0.8, 0.8, -0.8, 0.8); draw('#000', ink, 2.5); }
  else if (kind === 'known') { ring(1); draw(ink, ink, 0); }
  else if (kind === 'shut') { ring(0.9); draw('#000', ink, 2); }
  else if (kind === 'job') { path(0, -1.3, 1.3, 0, 0, 1.3, -1.3, 0); draw(ink, ink, 0); }
  else if (kind === 'raid') { path(0, -1.3, 1.25, 1, -1.25, 1); draw(ink, ink, 0); g.fillStyle = '#000'; g.fillRect(x - r * 0.15, y - r * 0.5, r * 0.3, r * 0.8); g.fillRect(x - r * 0.15, y + r * 0.5, r * 0.3, r * 0.3); }
  else if (kind === 'envelope') { path(-1.2, -0.8, 1.2, -0.8, 1.2, 0.8, -1.2, 0.8); draw(ink, ink, 0); g.beginPath(); g.moveTo(x - r * 1.2, y - r * 0.8); g.lineTo(x, y + r * 0.2); g.lineTo(x + r * 1.2, y - r * 0.8); g.lineWidth = Math.max(1, r * 0.3); g.strokeStyle = '#000'; g.stroke(); }
  else if (kind === 'goal') { ring(1.1); draw('#000', ink, 3); ring(0.4); g.fillStyle = ink; g.fill(); }
  else if (kind === 'car') { path(-1.3, -0.6, 1.3, -0.6, 1.3, 0.6, -1.3, 0.6); draw(ink, ink, 0); }
  else if (kind === 'lair') { path(0, -1.4, 1.2, -0.2, 1.2, 1.1, -1.2, 1.1, -1.2, -0.2); draw(ink, ink, 0); g.fillStyle = '#000'; g.fillRect(x - r * 0.3, y + r * 0.1, r * 0.6, r); }
  else if (kind === 'crew') { path(-1.1, -0.9, 1.1, -0.9, 0, 1.2); draw('#000', ink, 2.5); }
  else if (kind === 'pin') { g.beginPath(); g.moveTo(x, y + r * 0.3); g.arc(x, y - r * 1.1, r, Math.PI * 0.78, Math.PI * 0.22); g.closePath(); draw(ink, ink, 0); g.beginPath(); g.arc(x, y - r * 1.1, r * 0.35, 0, 7); g.fillStyle = '#000'; g.fill(); }
  else if (kind === 'goon') cross(1, 1);
  else cross(1.3, 0);
  g.restore();
}
/** A legend swatch, drawn by the same code as the map. */
export function swatch(kind: Mark | Faction | typeof CREW_TURF) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 44; g.fillStyle = PAL.block; g.fillRect(0, 0, 44, 44);
  if (typeof kind === 'number') { g.scale(2, 2); tint(g, kind, 1, 0.55, () => g.fillRect(0, 0, 22, 22)); g.strokeStyle = TONES[sideTone(kind)]; g.lineWidth = 2; g.strokeRect(1, 1, 20, 20); } else { g.scale(2, 2); mark(g, kind, 11, 11, 6); }
  return c;
}

export type { Place };
const badges = new Map<string, HTMLCanvasElement>();
/** A business's picture on its square, `size` across. Home is on blue and the bank on gold. */
export function badge(kind: Place, size: number) {
  const key = `${kind}/${size}`; let c = badges.get(key);
  if (!c) {
    const cell = Math.max(1, Math.floor((size - 2) / 9)), side = Math.max(size, cell * 9 + 2), pad = Math.floor((side - cell * 9) / 2), light = kind === 'home' || kind === 'bank';
    c = document.createElement('canvas'); c.width = c.height = side; const g = c.getContext('2d')!;
    g.fillStyle = '#000'; g.fillRect(0, 0, side, side); g.fillStyle = kind === 'home' ? TONES.you : kind === 'bank' ? TONES.bank : '#17171a'; g.fillRect(1, 1, side - 2, side - 2);
    g.fillStyle = light ? '#000' : kind === 'police' ? '#8fc4ff' : kind === 'clinic' ? '#ff8f8f' : '#fff';
    ART[kind].split(' ').forEach((row, j) => { for (let i = 0; i < 9; i++) if (row[i] === '#') g.fillRect(pad + i * cell, pad + j * cell, cell, cell); });
    badges.set(key, c);
  }
  return c;
}

/** The street plan never changes, so it is painted once and reused by the minimap and the phone. */
export class CityMap {
  readonly base = document.createElement('canvas'); readonly k = 2; readonly x0: number; readonly z0: number;
  /** Where the county starts on the map, and how far it has been moved to stand there. */ private at = Infinity; private shift = 0;
  constructor(private city: City) {
    // Wide enough for the streets plus whatever reaches out into the water.
    const all = [...city.blocks.filter(b => !outOfTown(city, b.x0)), ...city.dock.piers], ex = city.roadX, ez = city.roadZ;
    const X0 = ex[0] - 5, X1 = ex[ex.length - 1] + 5, Z0 = ez[0] - 5, Z1 = ez[ez.length - 1] + 5;
    const edge = city.ringed ? 34 : 7;
    this.x0 = Math.min(X0, ...all.map(b => b.x0)) - edge; this.z0 = Math.min(Z0, ...all.map(b => b.z0)) - edge;
    const w = Math.max(X1, ...all.map(b => b.x1)) + edge - this.x0, h = Math.max(Z1, ...all.map(b => b.z1)) + edge - this.z0;
    // The county stands to the east of town, a little way off, with the tunnel between them as a dashed line, or the bridge as a deck with rails.
    const far = city.country; let W = w, H = h;
    if (far) {
      const v = 26, last = far.roadX.length - 1, deep = far.roadZ[far.roadZ.length - 1] - far.roadZ[0] + v * 2; this.at = this.x0 + w + BETWEEN - v; this.shift = far.roadX[0] - v - this.at;
      W = this.at - this.x0 + far.roadX[last] - far.roadX[0] + v * 2; if (deep > h) { this.z0 -= (deep - h) / 2; H = deep; }
    }
    this.base.width = Math.ceil(W * this.k); this.base.height = Math.ceil(H * this.k);
    const g = this.base.getContext('2d')!, r = (c: string, x0: number, z0: number, x1: number, z1: number) => { const [a, b] = this.px(x0, z0); g.fillStyle = c; g.fillRect(a, b, (x1 - x0) * this.k, (z1 - z0) * this.k); }, top = this.z0 + (H - h) / 2;
    g.fillStyle = PAL.water; g.fillRect(0, 0, this.base.width, this.base.height);
    if (city.ringed) {
      // Hills past every side but the quay's.
      const s = city.dock.side;
      r(PAL.hill, s === 2 ? X0 : this.x0, s === 0 ? Z0 : top, s === 3 ? X1 : this.x0 + w, s === 1 ? Z1 : top + h);
    }
    if (far) {
      const v = 26, X = far.roadX, Z = far.roadZ, x1 = X[X.length - 1], z1 = Z[Z.length - 1]; r(PAL.wood, X[0] - v, Z[0] - v, x1 + v, z1 + v); r(PAL.road, X[0] - 5, Z[0] - 5, x1 + 5, z1 + 5);
      const [p, q] = far.gates.map(t => city.corners[t.corner]).map(c => this.px(c.x, c.z)); g.save(); const line = (colour: string, width: number) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); };
      if (city.ringed) { g.setLineDash([16, 12]); line('#8a8a92', 7); } else { line('#c8c4b8', 16); line(PAL.road, 9); }
      g.restore();
    }
    r(PAL.road, X0, Z0, X1, Z1);
    for (const b of city.blocks) r(b.kind === 'park' ? PAL.park : b.kind === 'wood' || b.kind === 'lake' ? PAL.wood : b.kind === 'field' ? PAL.field : PAL.block, b.x0, b.z0, b.x1, b.z1);
    if (far) { for (const f of far.farms) for (const s of f.dirt) r(PAL.dirt, s.x0, s.z0, s.x1, s.z1); g.fillStyle = PAL.water; g.beginPath(); far.lake.forEach(([x, z], i) => (i ? g.lineTo(...this.px(x, z)) : g.moveTo(...this.px(x, z)))); g.fill(); const j = far.jetty; r(PAL.dirt, j.x0, j.z0, j.x1, j.z1); }
    for (const p of city.dock.piers) r(PAL.block, p.x0, p.z0, p.x1, p.z1);
    for (const t of city.water) r(PAL.water, t.x0, t.z0, t.x1, t.z1);
    for (const t of walkways(city)) r(PAL.block, t.x0, t.z0, t.x1, t.z1);
    for (const t of city.high) r(PAL.hill, t.x0, t.z0, t.x1, t.z1);
    for (const b of city.blocks) if (b.kind === 'hill') r(PAL.slope, b.x0 + 9, b.z0 + 9, b.x1 - 9, b.z1 - 9);
    g.strokeStyle = PAL.road; g.lineWidth = 10 * this.k;
    for (const v of city.avenues) { const A = city.corners[v.a], B = city.corners[v.b]; g.beginPath(); g.moveTo(...this.px(A.x, A.z)); g.lineTo(...this.px(B.x, B.z)); g.stroke(); }
    for (const q of city.wedges) { g.fillStyle = city.lots[q.lot].biz ? PAL.shop : PAL.lot; g.beginPath(); q.poly.forEach(([x, z], i) => (i ? g.lineTo(...this.px(x, z)) : g.moveTo(...this.px(x, z)))); g.fill(); }
    for (const a of city.alleys) r(PAL.block, a.x0, a.z0, a.x1, a.z1);
    for (const l of city.lots) if (!l.slant) r(l.biz ? PAL.shop : PAL.lot, l.x0 + 0.3, l.z0 + 0.3, l.x1 - 0.3, l.z1 - 0.3);
    // Car lots: open ground with its rows of cars.
    for (const l of carLotsOf(city)) {
      r(PAL.shop, l.x0 + 0.3, l.z0 + 0.3, l.x1 - 0.3, l.z1 - 0.3);
      for (const b of baysOf(l)) if (!b.inside) { const c = bayPoint(l, b), across = b.side !== 0 && l.face < 2; r('#cfd2d6', c.x - (across ? 2 : 0.9), c.z - (across ? 0.9 : 2), c.x + (across ? 2 : 0.9), c.z + (across ? 0.9 : 2)); }
    }
  }
  /** Draws a building that went up after the map was made. */
  add(l: Lot) { const g = this.base.getContext('2d')!; g.fillStyle = l.biz ? PAL.shop : PAL.lot; const [x, z] = this.px(l.x0 + 0.3, l.z0 + 0.3); g.fillRect(x, z, (l.x1 - l.x0 - 0.6) * this.k, (l.z1 - l.z0 - 0.6) * this.k); }
  px(x: number, z: number): [number, number] { return [(x - (outOfTown(this.city, x) ? this.shift : 0) - this.x0) * this.k, (z - this.z0) * this.k]; }
  /** The place in the world under a point of the map. */
  world(px: number, py: number) { const x = px / this.k + this.x0; return { x: x >= this.at ? x + this.shift : x, z: py / this.k + this.z0 }; }
  /** Turf, the way to your marker, your places, the raid and tagged threats, in base-map pixels. */
  overlay(g: CanvasRenderingContext2D, game: Game, scale: number) { this.turf(g, game, scale); this.marks(g, game, scale); }
  /**
   * Who holds what. A corner holds the buildings nearest it, which is a quarter of each block around it, so those quarters
   * are tinted and edged, and the buildings on them coloured more strongly. Streets and water are left alone.
   */
  turf(g: CanvasRenderingContext2D, game: Game, scale: number) {
    const city = this.city, held = city.corners.map(c => {
      const f = seenHolder(game.sim, c.id);
      if (f >= 0) return f;
      const crew = crewAt(game.sim, c.id);
      return crew && knownCrew(game.sim, crew.corner) ? CREW_TURF : -1;
    });
    if (held.every(f => f < 0)) return;
    const { roadX: X, roadZ: Z } = city, across = Z.length, at = new Map(city.corners.map(c => [c.i * across + c.j, held[c.id]]));
    // The stretch of ground along one direction that is nearer this road than its neighbours.
    const reach = (r: number[], i: number) => [i ? (r[i - 1] + r[i]) / 2 : -Infinity, i < r.length - 1 ? (r[i] + r[i + 1]) / 2 : Infinity];
    const edge = new Path2D(), pieces: { f: number; x: number; y: number; w: number; h: number }[] = [];
    for (const b of city.blocks) {
      if (b.kind === 'water' || b.kind === 'hill' || outOfTown(city, b.x0)) continue;
      for (const c of city.corners) {
        const f = held[c.id]; if (f < 0 || c.roads) continue;
        const [l, r] = reach(X, c.i), [t, d] = reach(Z, c.j), x0 = Math.max(b.x0, l), x1 = Math.min(b.x1, r), z0 = Math.max(b.z0, t), z1 = Math.min(b.z1, d);
        if (x1 - x0 < 0.5 || z1 - z0 < 0.5) continue;
        const [a, e] = this.px(x0, z0), [p, q] = this.px(x1, z1); pieces.push({ f, x: a, y: e, w: p - a, h: q - e });
        // An edge is drawn unless the same side holds the ground on the other side of it, in the same block.
        const same = (di: number, dj: number) => at.get((c.i + di) * across + c.j + dj) === f;
        if (!(x0 > b.x0 + 0.5 && same(-1, 0))) { edge.moveTo(a, e); edge.lineTo(a, q); }
        if (!(x1 < b.x1 - 0.5 && same(1, 0))) { edge.moveTo(p, e); edge.lineTo(p, q); }
        if (!(z0 > b.z0 + 0.5 && same(0, -1))) { edge.moveTo(a, e); edge.lineTo(p, e); }
        if (!(z1 < b.z1 - 0.5 && same(0, 1))) { edge.moveTo(a, q); edge.lineTo(p, q); }
      }
    }
    g.save();
    for (const p of pieces) tint(g, p.f, scale, 0.24, () => g.fillRect(p.x, p.y, p.w, p.h));
    const sides = [...new Set(pieces.map(p => p.f))];
    for (const f of sides) {
      // Each side's edge is clipped to its own ground, so where two meet the line is half one colour and half the other.
      g.save(); g.beginPath(); for (const p of pieces) if (p.f === f) g.rect(p.x, p.y, p.w, p.h); g.clip();
      g.strokeStyle = TONES[sideTone(f)]; g.lineWidth = 5 / Math.max(0.6, scale); g.stroke(edge); g.restore();
    }
    // Water, hills and the avenues cut through blocks, so they go back over the tint.
    const rect = (c: string, q: { x0: number; z0: number; x1: number; z1: number }) => { const [a, e] = this.px(q.x0, q.z0), [p, r] = this.px(q.x1, q.z1); g.fillStyle = c; g.fillRect(a, e, p - a, r - e); };
    for (const q of city.water) rect(PAL.water, q);
    for (const q of city.high) rect(PAL.hill, q);
    g.strokeStyle = PAL.road; g.lineWidth = 10 * this.k;
    for (const v of city.avenues) { const A = city.corners[v.a], B = city.corners[v.b]; g.beginPath(); g.moveTo(...this.px(A.x, A.z)); g.lineTo(...this.px(B.x, B.z)); g.stroke(); }
    for (const l of city.lots) {
      const f = held[l.corner]; if (l.slant || l.mark || f < 0) continue;
      tint(g, f, scale, 0.55, () => { const [a, e] = this.px(l.x0 + 0.3, l.z0 + 0.3), [p, q] = this.px(l.x1 - 0.3, l.z1 - 0.3); g.fillRect(a, e, p - a, q - e); });
    }
    for (const w of city.wedges) {
      const f = held[city.lots[w.lot].corner]; if (f < 0) continue;
      tint(g, f, scale, 0.55, () => { g.beginPath(); w.poly.forEach(([x, z], i) => (i ? g.lineTo(...this.px(x, z)) : g.moveTo(...this.px(x, z)))); g.fill(); });
    }
    g.restore();
  }
  /** Everything that is not turf. `shops` off leaves out the marks on businesses, which the full map puts on their pictures. */
  marks(g: CanvasRenderingContext2D, game: Game, scale: number, hide: ReadonlySet<Layer> = new Set(), shops = true) {
    const { sim } = game, show = (l: Layer) => !hide.has(l);
    const zone = show('police') ? game.searchZone() : null;
    if (zone) {
      // Where the police are looking. It flashes between their two colours, and is dashed so it reads without them.
      const [x, y] = this.px(zone.x, zone.z), ink = Math.floor(performance.now() / 350) % 2 ? '#3d8bff' : TONES.bad;
      g.save(); g.beginPath(); g.arc(x, y, zone.r * this.k, 0, 7); g.fillStyle = `${ink}40`; g.fill(); g.setLineDash([14, 8]); g.lineWidth = 3 / scale; g.strokeStyle = ink; g.stroke(); g.restore();
    }
    if (game.waypoint) this.way(g, game.player, game.waypoint, scale);
    const dot = (x: number, z: number, k: Mark, r: number, ink?: string) => { const [a, b] = this.px(x, z); mark(g, k, a, b, r / Math.sqrt(scale), ink); };
    for (const b of shops ? sim.state.biz : []) {
      const p = lotPoint(this.city.lots[lotOf(b.lot)], 3), known = b.owner >= 0 && sim.state.people[b.owner].met;
      if (b.faction === 0 || b.faction > 0 && knownGang(sim, b.faction as Gang)) dot(p.x, p.z, b.faction ? 'rival' : 'yours', 6, TONES[sideTone(b.faction)]); else if (known) dot(p.x, p.z, b.status === 'shut' ? 'shut' : 'known', 4);
    }
    for (const lot of show('jobs') ? waiting(sim) : []) { const n = tillOf(sim, lot), p = lotPoint(this.city.lots[lotOf(lot)], -1); if (n >= 20 || n < 0) dot(p.x, p.z, 'envelope', 5, n < 0 ? TONES.bad : undefined); }
    for (const c of show('rivals') ? sim.state.x.rivals.crews.filter(q => knownCrew(sim, q.corner)) : []) if (c.state === 'here') { const p = lotPoint(this.city.lots[c.lot], -3), r = riseOf(sim, c), ink = r?.stage ? TONES[crewTone(r)] : undefined; dot(p.x, p.z, 'crew', 5, ink); for (const q of r && !c.hustle ? r.more : []) dot(this.city.corners[q].x, this.city.corners[q].z, 'crew', 5, ink); } else if (c.state === 'beaten' && c.stash >= 0) { const p = lotPoint(this.city.lots[lotOf(c.stash)], 3); dot(p.x, p.z, 'lair', 6); }
    for (const o of show('rivals') ? sim.state.x.rivals.outfits : []) if (o.found && !o.looted) { const p = lotPoint(this.city.lots[lotOf(o.lair)], 3); dot(p.x, p.z, 'lair', 8, TONES[sideTone(o.gang)]); }
    for (const j of show('jobs') ? sim.state.jobs : []) { const p = lotPoint(this.city.lots[lotOf(j.target)], 0); dot(p.x, p.z, 'job', 7); }
    for (const p of show('jobs') ? errands(sim) : []) { dot(p.x, p.z, 'job', 7); }
    if (sim.state.raid) { const p = lotPoint(this.city.lots[lotOf(sim.state.raid.biz)], 0); dot(p.x, p.z, 'raid', 10); }
    for (const q of sim.state.pins ?? []) dot(q.x, q.z, 'pin', 6);
    if (game.waypoint) dot(game.waypoint.x, game.waypoint.z, 'goal', 8);
    if (game.lastCar && !game.driving) dot(game.lastCar.x, game.lastCar.z, 'car', 5);
    for (const b of sim.state.x.bicycles.list) if (b.id !== sim.state.x.bicycles.on) dot(b.x, b.z, 'car', 3.5, TONES.you);
    if (show('police') && game.police.on) dot(game.police.x, game.police.z, 'cop', 5);
    for (const v of sim.state.x.routes.vans) dot(v.x, v.z, 'car', v.run ? 5 : 3.5, TONES.you);
    for (const a of game.crowd.list) if (a.tagged && a.mode !== 'down' && show(a.kind === 'cop' ? 'police' : 'rivals')) dot(a.x, a.z, a.kind === 'cop' ? 'cop' : 'goon', 4, a.kind === 'cop' ? undefined : TONES[sideTone(a.gang)]);
  }
  /** The line along the streets to the marker. The short hops between the street and either end are dotted. */
  private way(g: CanvasRenderingContext2D, from: { x: number; z: number }, to: { x: number; z: number }, scale: number) {
    const path = route(this.city, from, to), w = 8 / Math.sqrt(scale);
    const line = (p: { x: number; z: number }[], width: number, ink: string) => { g.lineWidth = width; g.strokeStyle = ink; g.beginPath(); for (const q of p) g.lineTo(...this.px(q.x, q.z)); g.stroke(); };
    g.save(); g.lineJoin = g.lineCap = 'round';
    line(path, w + 4, '#000'); line(path, w, TONES.goal);
    g.setLineDash([w * 0.2, w * 1.2]);
    for (const hop of [[from, path[0]], [path[path.length - 1], to]]) { line(hop, w * 0.8, '#000'); line(hop, w * 0.5, TONES.goal); }
    g.restore();
  }
  mini(cv: HTMLCanvasElement, game: Game) {
    const g = cv.getContext('2d')!, p = game.drone.on ? game.drone : game.player, [x, y] = this.px(p.x, p.z), s = game.driving ? 0.5 : 0.75, W = cv.width;
    g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = PAL.water; g.fillRect(0, 0, W, W);
    g.translate(W / 2, W / 2); g.scale(s, s); g.rotate(p.yaw); g.translate(-x, -y); g.drawImage(this.base, 0, 0); this.overlay(g, game, s);
    g.setTransform(1, 0, 0, 1, W / 2, W / 2); g.fillStyle = '#000'; g.beginPath(); g.moveTo(0, -8); g.lineTo(7, 7); g.lineTo(-7, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -5); g.lineTo(4.5, 5); g.lineTo(-4.5, 5); g.fill();
  }
  full(cv: HTMLCanvasElement, game: Game) {
    cv.width = this.base.width; cv.height = this.base.height;
    const g = cv.getContext('2d')!; g.drawImage(this.base, 0, 0); this.overlay(g, game, 1);
    // A picture on every business, so a particular kind can be found at a glance.
    g.imageSmoothingEnabled = false;
    for (const l of this.city.lots) {
      if (!l.biz && !l.civic) continue;
      const [px, py] = this.px((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2), c = badge(l.civic ?? l.biz!, 20);
      g.drawImage(c, Math.round(px - c.width / 2), Math.round(py - c.height / 2));
    }
    for (const l of knownSpots(game.sim)) {
      const [px, py] = this.px((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2);
      g.font = '26px Arial'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#000'; g.fillStyle = TONES.net; g.strokeText('♫', px, py + 8); g.fillText('♫', px, py + 8);
    }
    g.font = '38px "Jersey 10", Arial'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#000'; g.fillStyle = '#fff';
    for (const d of this.city.districts) { const [px, y] = this.px(d.x, d.z), half = g.measureText(d.name).width / 2 + 6, x = Math.min(cv.width - half, Math.max(half, px)); g.strokeText(d.name, x, y); g.fillText(d.name, x, y); }
    g.font = '28px "Jersey 10", Arial'; g.lineWidth = 4;
    for (const l of carLotsOf(this.city)) { const [px, y] = this.px((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2), half = g.measureText(l.name).width / 2 + 6, x = Math.min(cv.width - half, Math.max(half, px)); g.strokeText(l.name, x, y); g.fillText(l.name, x, y); }
    for (const m of this.city.landmarks) { const [px, y] = this.px(m.x, m.z), half = g.measureText(m.name).width / 2 + 6, x = Math.min(cv.width - half, Math.max(half, px)); g.strokeText(m.name, x, y); g.fillText(m.name, x, y); }
    const [x, y] = this.px(game.player.x, game.player.z); g.save(); g.translate(x, y); g.rotate(-game.player.yaw); g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(-11, 12); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
  /** What is at this point of the full map? */
  pick(px: number, py: number) {
    const { x, z } = this.world(px, py), l = this.city.lots.find(q => (q.biz || q.civic || q.nightspot) && onLot(q, x, z));
    if (!l) return { x, z, label: 'Marked spot' };
    if (l.civic || l.nightspot) return { ...lotPoint(l, 0), label: l.name };
    return { ...lotPoint(l, 0), label: l.biz === 'home' ? 'Home' : `${l.name} (${BIZ[l.biz!].label.toLowerCase()}${shopLevel(l) ? ', 2nd floor' : ''})` };
  }
}
