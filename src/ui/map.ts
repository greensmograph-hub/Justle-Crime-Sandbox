import { lotOf, lotPoint, onLot, shopLevel, type City } from '../world/city';
import { BIZ, GANGS } from '../sim/data';
import { errands } from '../sim/missions';
import { tillOf, waiting } from '../sim/fronts';
import type { Faction } from '../sim/sim';
import { TONES, sideTone } from './tone';
import type { Game } from '../game/game';

const PAL = { water: '#0c2f4d', road: '#4a4a4e', block: '#242427', lot: '#333338', shop: '#74747c', park: '#1f4a2a' };

/** How each faction's turf is drawn: yours is a plain wash, rivals are stripes, dots, bars and crosses, so it reads without colour too. */
let washes: (string | CanvasPattern)[] | null = null;
function wash(f: number) {
  washes ??= [0, ...GANGS].map(n => {
    const ink = TONES[sideTone(n)]; if (!n) return `${ink}80`;
    const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 12; g.fillStyle = g.strokeStyle = `${ink}d0`; g.lineWidth = 2.5;
    if (n === 1) for (const o of [-12, 0, 12]) { g.beginPath(); g.moveTo(o - 2, 14); g.lineTo(o + 14, -2); g.stroke(); } else if (n === 2) for (const [x, y] of [[3, 3], [9, 9]]) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } else if (n === 3) g.fillRect(0, 4, 12, 4); else { g.fillRect(4.8, 2, 2.4, 8); g.fillRect(2, 4.8, 8, 2.4); }
    return g.createPattern(c, 'repeat')!;
  });
  return washes[f];
}

export type Mark = 'yours' | 'rival' | 'known' | 'shut' | 'job' | 'raid' | 'envelope' | 'goal' | 'car' | 'goon' | 'cop' | 'lair' | 'crew';
/** Map markers differ by shape, so they read without colour. On a black edge. */
const INK: Record<Mark, string> = { yours: TONES.you, rival: '#fff', known: '#fff', shut: '#999', job: TONES.bank, raid: TONES.bad, envelope: TONES.cash, goal: TONES.goal, car: TONES.cash, goon: '#fff', cop: TONES.bad, lair: '#fff', crew: '#fff' };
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
  else if (kind === 'goon') cross(1, 1);
  else cross(1.3, 0);
  g.restore();
}
/** A legend swatch, drawn by the same code as the map. */
export function swatch(kind: Mark | Faction) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 44; g.fillStyle = PAL.block; g.fillRect(0, 0, 44, 44);
  if (typeof kind === 'number') { g.fillStyle = wash(kind); g.fillRect(0, 0, 44, 44); } else { g.scale(2, 2); mark(g, kind, 11, 11, 6); }
  return c;
}

/** The street plan never changes, so it is painted once and reused by the minimap and the phone. */
export class CityMap {
  readonly base = document.createElement('canvas'); readonly k = 2; readonly x0: number; readonly z0: number;
  constructor(private city: City) {
    // Wide enough for the streets plus whatever reaches out into the water.
    const all = [...city.blocks, ...city.dock.piers], ex = city.roadX, ez = city.roadZ;
    const X0 = ex[0] - 5, X1 = ex[ex.length - 1] + 5, Z0 = ez[0] - 5, Z1 = ez[ez.length - 1] + 5;
    this.x0 = Math.min(X0, ...all.map(b => b.x0)) - 7; this.z0 = Math.min(Z0, ...all.map(b => b.z0)) - 7;
    const w = Math.max(X1, ...all.map(b => b.x1)) + 7 - this.x0, h = Math.max(Z1, ...all.map(b => b.z1)) + 7 - this.z0;
    this.base.width = Math.ceil(w * this.k); this.base.height = Math.ceil(h * this.k);
    const g = this.base.getContext('2d')!, r = (c: string, x0: number, z0: number, x1: number, z1: number) => { g.fillStyle = c; g.fillRect((x0 - this.x0) * this.k, (z0 - this.z0) * this.k, (x1 - x0) * this.k, (z1 - z0) * this.k); };
    r(PAL.water, this.x0, this.z0, this.x0 + w, this.z0 + h); r(PAL.road, X0, Z0, X1, Z1);
    for (const b of city.blocks) r(b.kind === 'park' ? PAL.park : PAL.block, b.x0, b.z0, b.x1, b.z1);
    for (const p of city.dock.piers) r(PAL.block, p.x0, p.z0, p.x1, p.z1);
    g.strokeStyle = PAL.road; g.lineWidth = 10 * this.k;
    for (const v of city.avenues) { const A = city.corners[v.a], B = city.corners[v.b]; g.beginPath(); g.moveTo(...this.px(A.x, A.z)); g.lineTo(...this.px(B.x, B.z)); g.stroke(); }
    for (const q of city.wedges) { g.fillStyle = city.lots[q.lot].biz ? PAL.shop : PAL.lot; g.beginPath(); q.poly.forEach(([x, z], i) => (i ? g.lineTo(...this.px(x, z)) : g.moveTo(...this.px(x, z)))); g.fill(); }
    for (const a of city.alleys) r(PAL.block, a.x0, a.z0, a.x1, a.z1);
    for (const l of city.lots) if (!l.slant) r(l.biz ? PAL.shop : PAL.lot, l.x0 + 0.3, l.z0 + 0.3, l.x1 - 0.3, l.z1 - 0.3);
  }
  px(x: number, z: number): [number, number] { return [(x - this.x0) * this.k, (z - this.z0) * this.k]; }
  /** Turf, your places, the raid and tagged threats, in base-map pixels. */
  overlay(g: CanvasRenderingContext2D, game: Game, scale: number) {
    const { sim } = game;
    for (const c of this.city.corners) {
      const f = sim.control(c.id); if (f < 0) continue;
      const [x, y] = this.px(c.x, c.z); g.fillStyle = wash(f); g.fillRect(x - 52, y - 52, 104, 104);
    }
    const dot = (x: number, z: number, k: Mark, r: number, ink?: string) => { const [a, b] = this.px(x, z); mark(g, k, a, b, r / Math.sqrt(scale), ink); };
    for (const b of sim.state.biz) {
      const p = lotPoint(this.city.lots[lotOf(b.lot)], 3), known = b.owner >= 0 && sim.state.people[b.owner].met;
      if (b.faction >= 0) dot(p.x, p.z, b.faction ? 'rival' : 'yours', 6, TONES[sideTone(b.faction)]); else if (known) dot(p.x, p.z, b.status === 'shut' ? 'shut' : 'known', 4);
    }
    for (const lot of waiting(sim)) { const n = tillOf(sim, lot), p = lotPoint(this.city.lots[lotOf(lot)], -1); if (n >= 20 || n < 0) dot(p.x, p.z, 'envelope', 5, n < 0 ? TONES.bad : undefined); }
    for (const c of sim.state.x.rivals.crews) if (c.state === 'here') { const p = lotPoint(this.city.lots[c.lot], -3); dot(p.x, p.z, 'crew', 5); } else if (c.state === 'beaten' && c.stash >= 0) { const p = lotPoint(this.city.lots[lotOf(c.stash)], 3); dot(p.x, p.z, 'lair', 6); }
    for (const o of sim.state.x.rivals.outfits) if (o.found && !o.looted) { const p = lotPoint(this.city.lots[lotOf(o.lair)], 3); dot(p.x, p.z, 'lair', 8, TONES[sideTone(o.gang)]); }
    for (const j of sim.state.jobs) { const p = lotPoint(this.city.lots[lotOf(j.target)], 0); dot(p.x, p.z, 'job', 7); }
    for (const lot of errands(sim)) { const p = lotPoint(this.city.lots[lotOf(lot)], 0); dot(p.x, p.z, 'job', 7); }
    if (sim.state.raid) { const p = lotPoint(this.city.lots[lotOf(sim.state.raid.biz)], 0); dot(p.x, p.z, 'raid', 10); }
    if (game.waypoint) dot(game.waypoint.x, game.waypoint.z, 'goal', 8);
    if (game.lastCar && !game.driving) dot(game.lastCar.x, game.lastCar.z, 'car', 5);
    for (const v of sim.state.x.routes.vans) dot(v.x, v.z, 'car', v.run ? 5 : 3.5, TONES.you);
    for (const a of game.crowd.list) if (a.tagged && a.mode !== 'down') dot(a.x, a.z, a.kind === 'cop' ? 'cop' : 'goon', 4, a.kind === 'cop' ? undefined : TONES[sideTone(a.gang)]);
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
    g.font = '38px "Jersey 10", Arial'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#000'; g.fillStyle = '#fff';
    for (const d of this.city.districts) { const [px, y] = this.px(d.x, d.z), half = g.measureText(d.name).width / 2 + 6, x = Math.min(cv.width - half, Math.max(half, px)); g.strokeText(d.name, x, y); g.fillText(d.name, x, y); }
    g.font = '28px "Jersey 10", Arial'; g.lineWidth = 4;
    for (const m of this.city.landmarks) { const [px, y] = this.px(m.x, m.z), half = g.measureText(m.name).width / 2 + 6, x = Math.min(cv.width - half, Math.max(half, px)); g.strokeText(m.name, x, y); g.fillText(m.name, x, y); }
    const [x, y] = this.px(game.player.x, game.player.z); g.save(); g.translate(x, y); g.rotate(-game.player.yaw); g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(-11, 12); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
  /** What is at this point of the full map? */
  pick(px: number, py: number) {
    const x = px / this.k + this.x0, z = py / this.k + this.z0, l = this.city.lots.find(q => q.biz && onLot(q, x, z));
    if (!l) return { x, z, label: 'Marked spot' };
    return { ...lotPoint(l, 0), label: l.biz === 'home' ? 'Home' : `${l.name} (${BIZ[l.biz!].label.toLowerCase()}${shopLevel(l) ? ', 2nd floor' : ''})` };
  }
}
