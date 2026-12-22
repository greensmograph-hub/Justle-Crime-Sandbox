import { lotOf, lotPoint, type City } from '../world/city';
import { BIZ } from '../sim/data';
import type { Game } from '../game/game';

export const TURF = ['#3f7fd0', '#b8385f', '#2a9a80'];
const PAL = { water: '#33454c', road: '#8a8c8f', block: '#b9b6ac', lot: '#96918a', shop: '#e6d9ae', park: '#6b8250' };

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
    g.fillStyle = PAL.lot;
    for (const q of city.wedges) { g.beginPath(); q.poly.forEach(([x, z], i) => (i ? g.lineTo(...this.px(x, z)) : g.moveTo(...this.px(x, z)))); g.fill(); }
    for (const a of city.alleys) r(PAL.block, a.x0, a.z0, a.x1, a.z1);
    for (const l of city.lots) r(l.biz ? PAL.shop : PAL.lot, l.x0 + 0.3, l.z0 + 0.3, l.x1 - 0.3, l.z1 - 0.3);
  }
  px(x: number, z: number): [number, number] { return [(x - this.x0) * this.k, (z - this.z0) * this.k]; }
  /** Turf, your places, the raid and tagged threats, in base-map pixels. */
  overlay(g: CanvasRenderingContext2D, game: Game, scale: number) {
    const { sim } = game;
    for (const c of this.city.corners) {
      const f = sim.control(c.id); if (f < 0) continue;
      const [x, y] = this.px(c.x, c.z); g.fillStyle = TURF[f]; g.globalAlpha = 0.42; g.fillRect(x - 52, y - 52, 104, 104); g.globalAlpha = 1;
    }
    const dot = (x: number, z: number, c: string, r: number) => { const [a, b] = this.px(x, z); g.fillStyle = '#000'; g.fillRect(a - r - 1 / scale, b - r - 1 / scale, 2 * r + 2 / scale, 2 * r + 2 / scale); g.fillStyle = c; g.fillRect(a - r, b - r, 2 * r, 2 * r); };
    for (const b of sim.state.biz) {
      const p = lotPoint(this.city.lots[lotOf(b.lot)], 3), known = b.owner >= 0 && sim.state.people[b.owner].met;
      if (b.faction >= 0) dot(p.x, p.z, sim.kind(b) === 'home' ? '#ffffff' : TURF[b.faction], 6); else if (known) dot(p.x, p.z, b.status === 'shut' ? '#777' : '#ffe27a', 4);
    }
    for (const j of sim.state.jobs) { const p = lotPoint(this.city.lots[lotOf(j.target)], 0); dot(p.x, p.z, '#ff8a2a', 7); }
    if (sim.state.raid) { const p = lotPoint(this.city.lots[lotOf(sim.state.raid.biz)], 0); dot(p.x, p.z, '#ff2020', 9); }
    if (game.waypoint) dot(game.waypoint.x, game.waypoint.z, '#ff50c8', 7);
    if (game.lastCar && !game.driving) dot(game.lastCar.x, game.lastCar.z, '#50e0ff', 4);
    for (const a of game.crowd.list) if (a.tagged && a.mode !== 'down') dot(a.x, a.z, a.kind === 'cop' ? '#4070ff' : '#ff4040', 3);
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
    g.font = '700 26px Arial'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#000'; g.fillStyle = '#fff';
    for (const d of this.city.districts) { const [px, y] = this.px(d.x, d.z), half = g.measureText(d.name).width / 2 + 6, x = Math.min(cv.width - half, Math.max(half, px)); g.strokeText(d.name, x, y); g.fillText(d.name, x, y); }
    g.font = '700 17px Arial'; g.lineWidth = 4;
    for (const m of this.city.landmarks) { const [px, y] = this.px(m.x, m.z), half = g.measureText(m.name).width / 2 + 6, x = Math.min(cv.width - half, Math.max(half, px)); g.strokeText(m.name, x, y); g.fillText(m.name, x, y); }
    const [x, y] = this.px(game.player.x, game.player.z); g.save(); g.translate(x, y); g.rotate(-game.player.yaw); g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(-11, 12); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
  /** What is at this point of the full map? */
  pick(px: number, py: number) {
    const x = px / this.k + this.x0, z = py / this.k + this.z0, l = this.city.lots.find(q => q.biz && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);
    if (!l) return { x, z, label: 'Marked spot' };
    return { ...lotPoint(l, 0), label: l.biz === 'home' ? 'Home' : `${l.name} (${BIZ[l.biz!].label.toLowerCase()})` };
  }
}
