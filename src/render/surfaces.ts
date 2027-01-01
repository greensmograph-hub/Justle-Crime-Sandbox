import type { Rng } from '../core/rng';

/** Tiles are this many pixels square. */
export const S = 128;
type Ctx = CanvasRenderingContext2D;
/** Tools for painting one tile at full size. Everything wraps, so tiles repeat without a seam. */
export class Fine {
  constructor(readonly g: Ctx, readonly rng: Rng) {}
  fill(c: string, x = 0, y = 0, w = S, h = S) { this.g.fillStyle = c; this.g.fillRect(x, y, w, h); }
  /** Changes every pixel's brightness by a factor. Leaves glass and holes as they are. */
  private mul(f: (x: number, y: number) => number, x0 = 0, y0 = 0, w = S, h = S) {
    const im = this.g.getImageData(x0, y0, w, h), d = im.data;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { if (d[i + 3] < 250) continue; const k = f(x + x0, y + y0); d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
    this.g.putImageData(im, x0, y0);
  }
  /** Fine grain. */
  grain(a: number) { this.mul(() => 1 + (this.rng.next() - 0.5) * 2 * a); return this; }
  /** Soft cloudy patches, `nx` by `ny` of them. Unequal numbers make streaks. */
  mottle(a: number, nx: number, ny: number) {
    const v = Array.from({ length: nx * ny }, () => this.rng.next() - 0.5), e = (t: number) => t * t * (3 - 2 * t);
    this.mul((x, y) => { const u = (x / S) * nx, w = (y / S) * ny, i = Math.floor(u), j = Math.floor(w), p = e(u - i), q = e(w - j), i1 = (i + 1) % nx, j1 = ((j + 1) % ny) * nx, j0 = j * nx, t = v[j0 + i] * (1 - p) + v[j0 + i1] * p, b = v[j1 + i] * (1 - p) + v[j1 + i1] * p; return 1 + (t * (1 - q) + b * q) * 2 * a; });
    return this;
  }
  /** A raised or sunken panel: light on two edges, shadow on the other two. */
  edge(x: number, y: number, w: number, h: number, lit = 'rgba(255,255,255,.35)', dark = 'rgba(0,0,0,.35)', t = 1) { this.fill(lit, x, y, w, t); this.fill(lit, x, y, t, h); this.fill(dark, x, y + h - t, w, t); this.fill(dark, x + w - t, y, t, h); }
  stain(x: number, y: number, w: number, h: number, c: string) { const k = this.g.createLinearGradient(0, y, 0, y + h); k.addColorStop(0, c); k.addColorStop(1, 'rgba(0,0,0,0)'); this.g.fillStyle = k; this.g.fillRect(x, y, w, h); }
  line(pts: number[], c: string, w = 1) { const { g } = this; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); }
  /** Window glass. Its alpha tells the shader to light it at night, so nothing else may be this transparent. */
  glass(x: number, y: number, w: number, h: number, frame: string, bars: 'sash' | 'plain' = 'sash') {
    this.fill('rgba(0,0,0,.35)', x - 5, y - 5, w + 10, h + 12); this.fill(frame, x - 4, y - 4, w + 8, h + 9); this.edge(x - 4, y - 4, w + 8, h + 9); this.fill('rgba(0,0,0,.3)', x - 1, y - 1, w + 2, 1);
    const im = this.g.createImageData(w, h), blind = this.rng.range(0.1, 0.45), slant = this.rng.range(0.2, 0.6);
    for (let j = 0, i = 0; j < h; j++) for (let q = 0; q < w; q++, i += 4) {
      const sky = 1 - j / h, band = Math.abs(((q / w + (j / h) * slant) % 0.7) - 0.3) < 0.1 ? 22 : 0, drape = j / h < blind ? 46 - (j % 3) * 8 : 0, edge = j < 3 || q < 2 ? -26 : 0;
      im.data[i] = 62 + sky * 34 + band + drape + edge; im.data[i + 1] = 78 + sky * 36 + band + drape + edge; im.data[i + 2] = 98 + sky * 38 + band + drape * 0.8 + edge; im.data[i + 3] = 102;
    }
    this.g.putImageData(im, x, y);
    if (bars === 'sash') { this.fill(frame, x, y + (h >> 1) - 1, w, 4); this.fill('rgba(0,0,0,.35)', x, y + (h >> 1) + 3, w, 1); }
  }
  planks(rows: number, base: [number, number, number], vary: number, joints = true) {
    for (let y = 0; y < rows; y++) {
      const top = Math.round(y * S / rows), h = Math.round((y + 1) * S / rows) - top;
      const v = this.rng.range(-vary, vary);
      const c = (d: number) => `rgb(${base[0] + v + d},${base[1] + v * 0.9 + d},${base[2] + v * 0.75 + d})`;
      this.fill(c(0), 0, top, S, h);
      // Two staggered joints leave one continuous board across the tile boundary.
      const left = this.rng.int(6, 62), right = left + this.rng.int(40, 60);
      if (joints) this.fill(c(this.rng.range(-9, 9)), left, top, right - left, h);
      for (let i = 0; i < 7; i++) {
        const tone = `rgba(${this.rng.chance(0.6) ? '40,20,5' : '255,230,190'},${this.rng.range(0.04, 0.16)})`;
        const x = this.rng.int(0, S - 1), py = top + this.rng.next() * (h - 1), w = this.rng.int(16, 90);
        this.fill(tone, x, py, w, 0.7);
        if (x + w > S) this.fill(tone, x - S, py, w, 0.7);
      }
      this.fill('rgba(255,240,215,.16)', 0, top, S, 1);
      this.fill('rgba(30,16,6,.55)', 0, top + h - 1, S, 1);
      if (joints) for (const x of [left, right]) {
        this.fill('rgba(30,16,6,.46)', x, top, 1, h);
        this.fill('rgba(255,240,215,.16)', x + 1, top + 1, 1, h - 2);
      }
    }
  }
  ribs(n: number) { const w = S / n; for (let x = 0; x < S; x++) { const f = (x % w) / w, v = 150 + Math.sin(f * Math.PI * 2) * 34 + (f < 0.12 ? 18 : 0); this.fill(`rgb(${v},${v + 1},${v + 3})`, x, 0, 1, S); } this.mottle(0.07, 6, 3); for (let i = 0; i < 12; i++) this.stain(this.rng.int(0, 122), this.rng.int(0, 90), this.rng.int(2, 9), this.rng.int(14, 46), `rgba(128,66,28,${this.rng.range(0.15, 0.42)})`); for (let x = w / 2; x < S; x += w * 2) for (const y of [6, 70]) { this.fill('rgba(30,30,32,.6)', x, y, 2, 2); this.fill('rgba(255,255,255,.35)', x, y, 1, 1); } this.grain(0.03); }
}

const GOODS = ['#b84a38', '#cf9a3a', '#4a7f80', '#ddd4c2', '#66864a', '#6f5280', '#3a5578', '#a8623a', '#2e3238', '#c8b48a'];
/** Surfaces painted at full size. The rest come from the 64 unit tiles and are scaled up. */
export const FINE: Record<string, (f: Fine) => void> = {
  asphalt: f => { const { rng } = f; f.fill('#55565b'); f.mottle(0.1, 3, 3).mottle(0.08, 13, 13).grain(0.13); for (let i = 0; i < 260; i++) f.fill(rng.chance(0.5) ? 'rgba(205,205,200,.2)' : 'rgba(12,12,16,.34)', rng.int(0, 127), rng.int(0, 127), 1, 1); let x = 24; const pts: number[] = []; for (let y = 0; y <= 128; y += 8) { pts.push(y === 128 ? 24 : x, y); x += rng.range(-5, 5); } f.line(pts, 'rgba(16,16,20,.6)', 1.1); f.line([60, 74, 74, 82, 92, 80, 110, 90], 'rgba(16,16,20,.4)', 0.9); },
  sidewalk: f => { const { rng } = f; f.fill('#a3a09a'); f.mottle(0.06, 4, 4).mottle(0.05, 15, 15).grain(0.06); for (let i = 0; i < 5; i++) { f.g.fillStyle = 'rgba(40,36,34,.22)'; f.g.beginPath(); f.g.arc(rng.int(6, 122), rng.int(6, 122), rng.range(1, 2.4), 0, 7); f.g.fill(); } for (const a of [0, 64]) for (const b of [0, 64]) { f.fill(`rgba(${rng.chance(0.5) ? '0,0,0' : '255,255,255'},.045)`, a, b, 64, 64); f.fill('rgba(38,34,32,.6)', a, b, 64, 1.5); f.fill('rgba(38,34,32,.6)', a, b, 1.5, 64); f.fill('rgba(255,255,255,.22)', a, b + 1.5, 64, 1); f.fill('rgba(255,255,255,.16)', a + 1.5, b, 1, 64); } },
  paving: f => {
    f.fill('#5c5650');
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const v = f.rng.int(102, 136), left = x * 16 + (y % 2) * 8, b = y * 16;
      // A stone straddling the repeat must have the same wear on both halves.
      const chip = f.rng.int(2, 12);
      for (let a = left; a > -16; a -= S) {
        f.fill(`rgb(${v},${v - 6},${v - 11})`, a + 1, b + 1, 15, 15);
        f.fill('rgba(255,243,214,.24)', a + 2, b + 1, 13, 1);
        f.fill('rgba(255,243,214,.11)', a + 1, b + 2, 1, 12);
        f.fill('rgba(30,22,18,.25)', a + 1, b + 14, 15, 2);
        f.fill('#5c5650', a + chip, b + 1, 2, 1);
      }
    }
    f.mottle(0.065, 4, 5).grain(0.09);
  },
  grass: f => { const { rng } = f; f.fill('#4b5d34'); f.mottle(0.07, 4, 4).mottle(0.1, 11, 11); for (let i = 0; i < 1500; i++) { const x = rng.range(0, 128), y = rng.range(0, 128); f.line([x, y, x + rng.range(-1.6, 1.6), y - rng.range(2, 5)], rng.pick(['rgba(110,138,72,.5)', 'rgba(56,74,38,.55)', 'rgba(134,150,84,.35)', 'rgba(96,86,54,.35)']), 0.8); } f.grain(0.06); },
  tower: f => { f.fill('#8b9097'); f.mottle(0.04, 4, 4).grain(0.03); f.fill('rgba(0,0,0,.25)', 0, 0, S, 3); f.fill('rgba(255,255,255,.2)', 0, 3, S, 1); for (let x = 0; x < 4; x++) { f.fill('#a4a9b0', x * 32, 4, 3, 124); f.fill('rgba(0,0,0,.28)', x * 32 + 3, 4, 1, 124); f.glass(x * 32 + 6, 24, 20, 80, '#5d626b', 'plain'); f.fill('#5d626b', x * 32 + 6, 74, 20, 2); } },
  metal: f => f.ribs(16),
  metalWin: f => { f.ribs(16); f.glass(12, 20, 104, 32, '#5d5f63', 'plain'); for (let x = 1; x < 6; x++) f.fill('#5d5f63', 12 + x * 17.4, 20, 2, 32); f.stain(12, 56, 104, 30, 'rgba(90,50,24,.28)'); },
  wood: f => { f.planks(16, [152, 114, 78], 13); f.mottle(0.05, 5, 16).grain(0.035); },
  /** Polished timber for furniture, without boards. */
  grain: f => { const { rng } = f; f.fill('#a57b52'); f.mottle(0.1, 2, 14); for (let i = 0; i < 120; i++) { const y = rng.range(0, 128), a = rng.range(0.4, 2.2); f.line([0, y, 32, y + a, 64, y, 96, y - a, 128, y], `rgba(${rng.chance(0.66) ? '62,34,14' : '235,200,150'},${rng.range(0.05, 0.2)})`, rng.range(0.5, 1.5)); } f.mottle(0.05, 3, 5).grain(0.03); },
  tiles: f => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = f.rng.range(-5, 5), [r, g, b] = (x + y) % 2 ? [203, 197, 182] : [142, 134, 121]; f.fill(`rgb(${r + v},${g + v},${b + v})`, x * 32, y * 32, 32, 32); f.fill('rgba(50,44,38,.5)', x * 32, y * 32, 32, 1); f.fill('rgba(50,44,38,.5)', x * 32, y * 32, 1, 32); f.fill('rgba(255,255,255,.22)', x * 32 + 1, y * 32 + 1, 31, 1); f.fill('rgba(255,255,255,.1)', x * 32 + 1, y * 32 + 1, 1, 31); } f.mottle(0.04, 6, 6).mottle(0.03, 17, 17).grain(0.02); },
  shelf: f => {
    const { rng } = f;
    f.fill('#403630');
    // The room trim sits over the bottom four pixels of each row.
    for (let row = 0; row < 4; row++) {
      const b = row * 32 + 28;
      f.stain(0, b - 28, S, 18, 'rgba(0,0,0,.55)');
      let x = [1, 5, 2, 0][row];
      while (x <= S - 9) {
        const tin = rng.chance(row === 2 ? 0.8 : 0.26);
        const w = Math.min(S - x - 1, tin ? 8 : rng.int(9, 14));
        const h = tin ? rng.int(12, 16) : rng.int(17, 25);
        const c = rng.pick(GOODS), accent = rng.pick(GOODS);
        const count = Math.min(rng.int(1, 3), Math.floor((S - x - 1) / w));
        for (let i = 0; i < count; i++, x += w) {
          const y = b - h, label = y + (tin ? 3 : 5);
          f.fill(c, x, y, w, h);
          f.fill(tin ? '#c2bfb0' : accent, x, y, w, tin ? 1 : 3);
          f.fill('#f1dfb6', x + 1, label, w - 2, 4);
          f.fill('#48352c', x + 2, label + 1, w - 4, 1);
          f.fill(accent, x + 2, label + 5, w - 4, h - (label - y) - 7);
          if (!tin) f.fill('#edd395', x + 3, label + 6, 2, 2);
          f.fill(tin ? '#acaba2' : 'rgba(0,0,0,.3)', x, b - 1, w, 1);
          f.fill('rgba(255,249,207,.28)', x + (tin ? 1 : 0), y, 1, h);
          f.fill('rgba(20,12,16,.35)', x + w - 2, y, 2, h);
          f.fill('rgba(20,12,16,.5)', x + w - 1, y, 1, h);
        }
        x += rng.int(0, 3);
      }
      f.fill('#937452', 0, b, S, 4);
      f.fill('#c8ad83', 0, b, S, 1);
      f.fill('#463225', 0, b + 3, S, 1);
    }
    f.grain(0.045);
  },
  plaster: f => { f.fill('#cac1b0'); f.mottle(0.035, 3, 3).mottle(0.03, 9, 9).grain(0.022); for (let i = 0; i < 7; i++) f.fill(`rgba(90,76,58,${f.rng.range(0.04, 0.12)})`, f.rng.int(0, 116), f.rng.int(84, 108), f.rng.int(3, 14), 1); f.stain(0, 0, S, 14, 'rgba(0,0,0,.1)'); f.fill('#9a8c78', 0, 114, S, 14); f.fill('rgba(255,255,255,.4)', 0, 114, S, 1); f.fill('rgba(0,0,0,.24)', 0, 117, S, 1); f.fill('rgba(0,0,0,.4)', 0, 126, S, 2); f.stain(0, 104, S, 10, 'rgba(0,0,0,0)'); },
  awning: f => { for (let x = 0; x < 4; x++) { f.fill('#fbfbfa', x * 32, 0, 16, S); f.fill('#a4a4a4', x * 32 + 16, 0, 16, S); f.fill('rgba(0,0,0,.16)', x * 32, 0, 1, S); f.fill('rgba(0,0,0,.16)', x * 32 + 16, 0, 1, S); } f.mottle(0.05, 9, 3).grain(0.04); f.stain(0, 0, S, 22, 'rgba(0,0,0,.12)'); },
  /** Chain link, with nothing between the wires. It hangs on tint 5, which thins it out with distance instead of losing it. */
  // A cobweb spun into the top left corner: spokes out from it, and threads sagging between them.
  web: f => {
    const g = f.g; g.clearRect(0, 0, S, S); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineCap = 'round';
    const spokes = [0.02, 0.3, 0.56, 0.82, 1.1, 1.36, 1.55], at = (a: number, q: number): [number, number] => [1 + Math.cos(a) * q, 1 + Math.sin(a) * q];
    g.lineWidth = 2; for (const a of spokes) { g.beginPath(); g.moveTo(1, 1); g.lineTo(...at(a, 118 + Math.sin(a * 9) * 8)); g.stroke(); }
    g.lineWidth = 1.5; for (const q of [22, 40, 60, 82, 106]) { g.beginPath(); g.moveTo(...at(spokes[0], q)); for (let i = 1; i < spokes.length; i++) g.quadraticCurveTo(...at((spokes[i - 1] + spokes[i]) / 2, q * 0.86), ...at(spokes[i], q)); g.stroke(); }
  },
  // A damp, dirty mark: thin at the edges, so that it dithers away into the surface.
  stain: f => {
    const g = f.g; g.clearRect(0, 0, S, S);
    for (let i = 0; i < 22; i++) { const a = i * 2.4, q = (i % 7) * 5.5, x = 64 + Math.cos(a) * q, y = 64 + Math.sin(a) * q * 0.85, r = 12 + ((i * 13) % 17); const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(255,255,255,.3)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 90; i++) { const a = i * 2.39996, q = 8 + ((i * 29) % 47); g.fillRect(64 + Math.cos(a) * q, 64 + Math.sin(a) * q * 0.9, 2 + (i % 3), 2 + (i % 2)); }
  },
  mesh: f => { f.g.clearRect(0, 0, S, S); for (let i = -8; i <= 8; i++) for (const d of [1, -1]) for (const [c, w, o] of [['#5e6468', 2.6, 0.5], ['#b4babd', 1.5, 0]] as const) f.line([i * 16 + o, -2, i * 16 + d * 132 + o, 130], c, w); },
  bark: f => { const { rng } = f; f.fill('#6a5848'); f.mottle(0.16, 12, 3); for (let i = 0; i < 90; i++) { const x = rng.range(0, 128), y = rng.range(-20, 128); f.line([x, y, x + rng.range(-3, 3), y + rng.range(10, 34)], rng.chance(0.62) ? 'rgba(28,20,14,.5)' : 'rgba(176,156,132,.28)', rng.range(0.8, 2.2)); } f.grain(0.08); },
  water: f => { f.fill('#33454c'); f.mottle(0.2, 5, 11).mottle(0.14, 9, 26); for (let i = 0; i < 80; i++) { const x = f.rng.range(0, 128), y = f.rng.range(0, 128), w = f.rng.range(6, 22); f.line([x, y, x + w / 2, y - 1.4, x + w, y], 'rgba(150,178,184,.2)', 1); } },
  /** A close weave for upholstery, carpets and curtains. */
  fabric: f => { f.fill('#e6e6e6'); const im = f.g.getImageData(0, 0, S, S); for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) { const k = ((x + (y >> 1)) & 3) < 2 ? 1.03 : 0.93, v = 228 * k * ((y & 1) ? 0.965 : 1.02) * (1 + (f.rng.next() - 0.5) * 0.09); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; } f.g.putImageData(im, 0, 0); f.mottle(0.05, 5, 5); },
  bed: f => { f.fill('#6d7f8f'); f.mottle(0.1, 5, 4).grain(0.05); f.fill('#e2ddd0', 8, 4, 112, 32); },
  crate: f => {
    f.planks(6, [205, 168, 120], 11, false); f.mottle(0.06, 6, 10); for (const [x, y, w, h] of [[0, 0, 13, 128], [115, 0, 13, 128], [13, 0, 102, 12], [13, 116, 102, 12]]) { f.fill('#bb925c', x, y, w, h); f.edge(x, y, w, h, 'rgba(255,240,210,.35)', 'rgba(40,24,8,.55)'); }
    for (const x of [6, 121]) for (const y of [6, 34, 64, 94, 121]) { f.fill('rgba(40,36,34,.8)', x - 1, y - 1, 2.5, 2.5); f.fill('rgba(255,255,255,.4)', x - 1, y - 1, 1, 1); } f.grain(0.05);
  },
  /** A taped cardboard box with a shipping label. */
  carton: f => { f.fill('#c39e70'); f.mottle(0.06, 3, 5); for (let x = 0; x < S; x += 4) f.fill('rgba(90,58,24,.05)', x, 0, 2, S); f.fill('rgba(236,214,170,.6)', 54, 0, 20, S); f.fill('rgba(120,86,46,.35)', 54, 0, 1, S); f.fill('rgba(120,86,46,.35)', 73, 0, 1, S); f.edge(0, 0, S, S, 'rgba(255,240,210,.4)', 'rgba(60,34,10,.5)', 2); f.fill('#efeade', 84, 70, 32, 24); f.fill('#2c2a28', 87, 74, 26, 1.5); f.fill('#2c2a28', 87, 78, 18, 1.5); for (let x = 0; x < 13; x++) f.fill('#1c1a18', 87 + x * 2, 82, x % 3 ? 1 : 1.6, 9); f.line([14, 104, 14, 92, 10, 96, 14, 92, 18, 96], 'rgba(60,36,16,.8)', 1.6); f.line([28, 104, 28, 92, 24, 96, 28, 92, 32, 96], 'rgba(60,36,16,.8)', 1.6); f.grain(0.035); },
  /** Painted or brushed sheet metal, clean enough for appliances and machines. */
  steel: f => { f.fill('#dadcdd'); f.mottle(0.035, 2, 24); const { rng } = f; for (let i = 0; i < 160; i++) f.fill(`rgba(${rng.chance(0.5) ? '255,255,255' : '40,44,50'},${rng.range(0.03, 0.1)})`, rng.range(0, 100), rng.range(0, 128), rng.range(10, 70), 0.6); for (let i = 0; i < 6; i++) f.line([rng.range(0, 128), rng.range(0, 128), rng.range(0, 128), rng.range(0, 128)], 'rgba(60,60,64,.1)', 0.6); f.mottle(0.03, 5, 5); },
  /** Rows of keys. */
  keys: f => { f.fill('#b8b4a4'); for (let y = 0; y < 5; y++) for (let x = 0; x < 15; x++) { const a = x * 8.4 + 2, b = y * 25 + 2; if (y === 4 && x > 3 && x < 10) { if (x === 4) { f.fill('#efece0', a, b, 48, 20); f.edge(a, b, 48, 20); } continue; } f.fill('#efece0', a, b, 7, 20); f.edge(a, b, 7, 20); f.fill('#6a675e', a + 2, b + 5, 2.4, 6); } },
  line: f => { f.fill('#d6c56a'); f.mottle(0.12, 6, 6); for (let i = 0; i < 260; i++) f.fill(`rgba(86,84,80,${f.rng.range(0.2, 0.7)})`, f.rng.range(0, 128), f.rng.range(0, 128), f.rng.range(0.7, 3), f.rng.range(0.7, 2)); f.grain(0.07); },
  wallpaper: f => { f.fill('#e0dcd4'); const { g } = f; for (let x = 0; x < 128; x += 8) f.fill('rgba(255,255,255,.3)', x, 0, 4, 114); for (let y = 0; y < 11; y++) for (let x = 0; x < 16; x++) { const a = x * 8 + 6, b = y * 10 + (x % 2 ? 8 : 3); g.fillStyle = 'rgba(120,108,92,.34)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(a + Math.cos(i * 1.57) * 1.1, b + Math.sin(i * 1.57) * 1.1, 1, 0.6, i * 1.57, 0, 7); g.fill(); } f.fill('rgba(120,108,92,.25)', a - 0.3, b + 2, 0.6, 3); } f.mottle(0.025, 4, 4).grain(0.015); f.fill('#cfc9bc', 0, 114, S, 14); f.fill('rgba(255,255,255,.55)', 0, 114, S, 1.4); f.fill('rgba(0,0,0,.24)', 0, 117, S, 1); f.fill('rgba(0,0,0,.36)', 0, 126, S, 2); },
  rug: f => { const { g } = f; f.fill('#8a8a8a'); const frame = (i: number, c: string) => f.fill(c, i, i, 128 - i * 2, 128 - i * 2); frame(3, '#efefef'); frame(7, '#9c9c9c'); frame(9, '#cfcfcf'); for (let i = 0; i < 14; i++) for (const [x, y] of [[13 + i * 7.6, 13], [13 + i * 7.6, 115], [13, 13 + i * 7.6], [115, 13 + i * 7.6]]) { g.fillStyle = i % 2 ? '#7c7c7c' : '#f6f6f6'; g.beginPath(); g.moveTo(x, y - 3); g.lineTo(x + 3, y); g.lineTo(x, y + 3); g.lineTo(x - 3, y); g.fill(); } frame(19, '#828282'); frame(21, '#dadada'); for (const [r, c] of [[36, '#8c8c8c'], [31, '#f4f4f4'], [24, '#9a9a9a'], [15, '#ededed'], [7, '#747474']] as const) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 48; i++) { const a = (i / 48) * 6.283, q = r * (1 + 0.1 * Math.cos(a * 8)); g.lineTo(64 + Math.cos(a) * q, 64 + Math.sin(a) * q); } g.fill(); } f.mottle(0.05, 8, 8).grain(0.08); },
};
