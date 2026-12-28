// @ts-nocheck
/**
 * The spray paint engine, taken from the Graffiti Lab Gemini made (tools/graffiti/index.html): five kinds of work
 * (handstyle, throw-up, full piece, stencil, roller), older layers, buffing, drips and weathering, all drawn on a 2D canvas
 * from a seed. It is left as plain script so that it can be compared with the lab. src/render/graffiti.ts is how the game
 * calls it.
 */
import { Rng, hashSeed } from '../core/rng';

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

// Seeded 1D smooth value noise for organic hand tremor & uneven can pressure
function makeNoise1D(r, count = 32) {
  const vals = Array.from({ length: count }, () => r.next());
  return (t) => {
    const x = clamp(t, 0, 0.9999) * (count - 1);
    const i = Math.floor(x), f = x - i;
    const u = f * f * (3 - 2 * f);
    return lerp(vals[i], vals[Math.min(count - 1, i + 1)], u);
  };
}

// ============================================================================
// 2. MADE-UP JUSTLE WORLD NAMES, CREWS, MOTTOES & PALETTES
//    (100% original — no real writers, crews or brands, zero youth references)
// ============================================================================
const NAMES_SHORT = [
  'KROX','VEXL','ZORN','BRIK','DUSK','MORK','GILT','KAVX','PLUX','SOLK',
  'TRUV','WROK','NULK','JEXA','RIVT','FRAY','SKOV','ZEVN','BALT','CRUX',
  'LORN','VULT','KEST','DROV','HEXN','TARK','ZALK','MERV','QUEX','PALK',
  'VROK','GAVT','STOV','KLIN','ZURK','DREN','RUXO','KELM','NARK','SOVN',
  'ZOKR','PREN','VAXO','GRIM','KORV','JALT'
];
const NAMES_LONG = [
  'NIGHTPAY','CONCRETE','OVERTIME','DEADBOLT','RUSTBELT','MIDSHIFT',
  'IRONWORK','BLACKTOP','ASPHALT','DOWNTOWN','BACKROOM','PAYDAY',
  'COLDDECK','GRAVEL','NOCTURN','HARDLINE'
];
const CREWS = ['KVR','ZTX','NKL','BVR','QXL','GRV','VLT','DXN','MKT','PRX'];
const STENCIL_LINES = [
  'EYES OPEN','CASH ONLY','NO SLEEP','PAYDAY','NIGHT SHIFT',
  'OFF CLOCK','LOCKED OUT','WATCH OUT','STAY QUIET','COLD CASH',
  'MIND THE CURB','NO CREDIT'
];

// Palettes inspired by real street pieces & the user's reference art
const PALETTES = [
  // 0: Sunset Heat (Red -> Orange -> Gold, deep purple 3D, mint keyline - ref #7)
  { name: 'Sunset Heat', top: '#ffdf42', mid: '#ff6a1f', bot: '#d91644', outline: '#110b16', shadow: '#44116b', keyline: '#4cf5b6', tag: ['#e02438','#ff7722','#141218','#f4f1ea'], roller: ['#f5f0e2','#16141a'] },
  // 1: Neon Candy (Coral/Pink -> Peach/Cream, dark outline, sky/teal aura - ref #1 & #6)
  { name: 'Neon Candy', top: '#ff5277', mid: '#ff9e7d', bot: '#ffe0d4', outline: '#16111c', shadow: '#16594f', keyline: '#38d9ff', tag: ['#ff3b8d','#27c8f5','#15131c','#f7f5ee'], roller: ['#ffd6e0','#1b1526'] },
  // 2: Acid Slime (Chartreuse -> Acid Green, deep forest shadow, yellow aura - ref #1)
  { name: 'Acid Slime', top: '#e4ff47', mid: '#7cf032', bot: '#29b84c', outline: '#0e170f', shadow: '#133d1f', keyline: '#ffee44', tag: ['#8cf536','#161916','#ffe033','#f0f5ea'], roller: ['#d9ff4d','#111a12'] },
  // 3: Chrome Street (Classic silver/chrome bombing with black outline & red accents)
  { name: 'Chrome Street', top: '#f4f7fb', mid: '#bfc8d4', bot: '#7a8494', outline: '#0c0d10', shadow: '#1e222b', keyline: '#ff3636', tag: ['#121318','#eef2f7','#d92626','#2c52c9'], roller: ['#eef1f5','#111216'] },
  // 4: Electric Night (Ice blue -> Periwinkle -> Hot violet, yellow keyline)
  { name: 'Electric Night', top: '#63f2ff', mid: '#5685ff', bot: '#a94cff', outline: '#0f0c24', shadow: '#1d1054', keyline: '#ffe94d', tag: ['#2850e8','#a038ff','#141320','#5ce6ff'], roller: ['#cfe4ff','#13112b'] },
  // 5: Rust & Bone (Mustard gold -> Amber -> Cream, espresso outline)
  { name: 'Rust & Bone', top: '#ffd24c', mid: '#e08224', bot: '#fff0c2', outline: '#21120c', shadow: '#5e2314', keyline: '#ff5238', tag: ['#c9401e','#1a1410','#f2c84b','#f5eee0'], roller: ['#f2e4c4','#241610'] }
];

const BUFF_COLORS = ['#8f8c84','#a49b8d','#7b7d7c','#968477','#b8b1a3','#74787c'];

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}
function mixHex(h1, h2, k) {
  const a = hexToRgb(h1), b = hexToRgb(h2);
  const c = [0,1,2].map(i => Math.round(lerp(a[i], b[i], k)));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}

// ============================================================================
// 3. REAL SPRAY PAINT & ROLLER PHYSICS ENGINE
// ============================================================================
// Pre-baked soft aerosol dab sprite cache per color for blazing fast load-time baking
const dabCache = new Map();
function getSprayDab(hex, hardness = 0.35) {
  const key = `${hex}|${hardness.toFixed(2)}`;
  let c = dabCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 48;
  const g = c.getContext('2d');
  const [r, gr, b] = hexToRgb(hex);
  const grad = g.createRadialGradient(24, 24, 24 * hardness * 0.45, 24, 24, 24);
  grad.addColorStop(0, `rgba(${r},${gr},${b},0.92)`);
  grad.addColorStop(clamp(hardness, 0.15, 0.7), `rgba(${r},${gr},${b},0.48)`);
  grad.addColorStop(0.76, `rgba(${r},${gr},${b},0.14)`);
  grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 48, 48);
  dabCache.set(key, c);
  return c;
}

// Reusable scratch canvases to avoid repeated allocations during atlas baking
let _scratchA = null, _scratchB = null;
function scratches() { if (!_scratchA) { _scratchA = document.createElement('canvas'); _scratchB = document.createElement('canvas'); } }
function getScratch(c, w, h) {
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, w, h);
  return g;
}

// Smooth Catmull-Rom interpolation along control points
function samplePolyline(pts, stepsPerSeg = 9) {
  if (pts.length < 2) return pts.slice();
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, y]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * Draw a real aerosol spray stroke with:
 *  - soft mist halo / overspray spatter
 *  - uneven can pressure & speed thinning
 *  - optional fat-cap flares at start/end/downstrokes
 *  - optional chisel-nib angle modulation
 *  - seeded gravity drips at heavy/slow spots
 */
function sprayStroke(g, pts, opts, r) {
  const {
    color = '#111111',
    radius = 6,
    softness = 0.65,
    pressure = 0.7,
    drips = 0.5,
    flare = 0.4,
    chisel = 0, // angle in rad if chisel cap > 0
    alpha = 1.0,
    scale = 1
  } = opts;

  const dense = samplePolyline(pts, 8);
  if (dense.length < 2) return;
  const noiseP = makeNoise1D(r, 20);
  const noiseJ = makeNoise1D(r, 20);
  const softDab = getSprayDab(color, clamp(0.65 - softness * 0.45, 0.15, 0.68));
  const coreDab = getSprayDab(color, 0.72);
  const dripPoints = [];

  g.save();
  // Step along path by arc distance
  let accDist = 0, totalDist = 0;
  for (let i = 1; i < dense.length; i++) totalDist += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
  if (totalDist < 0.5) { g.restore(); return; }

  const stepDist = Math.max(1.8, radius * 0.52);
  let nextMark = 0;

  for (let i = 1; i < dense.length; i++) {
    const x0 = dense[i - 1][0], y0 = dense[i - 1][1];
    const x1 = dense[i][0], y1 = dense[i][1];
    const seg = Math.hypot(x1 - x0, y1 - y0);
    if (seg < 0.01) continue;
    const ang = Math.atan2(y1 - y0, x1 - x0);

    let d = nextMark;
    while (d <= seg) {
      const frac = d / seg;
      const t = (accDist + d) / totalDist;
      const x = lerp(x0, x1, frac);
      const y = lerp(y0, y1, frac);

      // Uneven can pressure
      const pNoise = noiseP(t);
      const press = clamp(1 - pressure * 0.45 + pNoise * pressure * 0.72, 0.35, 1.35);

      // Flare envelope (wider, mistier near start/end or downward sweeps)
      const endProx = Math.max(Math.exp(-t * 9), Math.exp(-(1 - t) * 7));
      const downBoost = Math.max(0, Math.sin(ang)) * 0.45;
      const flareK = 1 + flare * (endProx * 1.15 + downBoost * 0.5);

      // Chisel nib width modulation
      let nibK = 1;
      if (chisel) {
        nibK = 0.38 + 0.88 * Math.abs(Math.sin(ang - chisel));
      }

      const rad = radius * press * flareK * nibK;
      const mistRad = rad * (1.25 + softness * 1.15 + flare * endProx * 0.9);

      // Outer mist / overspray halo
      if (softness > 0.05) {
        g.globalAlpha = clamp(alpha * (0.22 + softness * 0.25) / Math.sqrt(flareK), 0.04, 0.65);
        g.drawImage(softDab, x - mistRad, y - mistRad, mistRad * 2, mistRad * 2);
      }

      // Core paint deposit
      const jx = (noiseJ(t) - 0.5) * radius * 0.22 * pressure;
      const jy = (r.next() - 0.5) * radius * 0.18 * pressure;
      g.globalAlpha = clamp(alpha * (0.58 + press * 0.35) * (1 - flare * endProx * 0.28), 0.15, 0.96);
      if (chisel) {
        g.save();
        g.translate(x + jx, y + jy);
        g.rotate(chisel);
        g.drawImage(coreDab, -rad * 1.1, -rad * 0.48, rad * 2.2, rad * 0.96);
        g.restore();
      } else {
        g.drawImage(coreDab, x + jx - rad, y + jy - rad, rad * 2, rad * 2);
      }

      // Fine aerosol spatter droplets around edges
      if (softness > 0.12 && r.chance(0.45 + softness * 0.4)) {
        const spCount = Math.ceil((1 + softness * 3) * (1 + flare * endProx));
        g.fillStyle = color;
        for (let k = 0; k < spCount; k++) {
          const sa = r.next() * Math.PI * 2;
          const sr = rad * (0.7 + r.next() * (0.9 + softness * 1.2 + flare * endProx));
          g.globalAlpha = clamp(alpha * r.range(0.22, 0.72), 0.1, 0.85);
          const ds = Math.max(0.9 * scale, r.range(0.7, 1.8) * scale);
          g.fillRect(x + Math.cos(sa) * sr, y + Math.sin(sa) * sr, ds, ds);
        }
      }

      // Track heavy spots for drips
      if (drips > 0.05 && (press > 0.95 || endProx > 0.35) && r.chance(drips * 0.035)) {
        dripPoints.push([x, y + rad * 0.4, rad]);
      }

      d += stepDist;
    }
    nextMark = d - seg;
    accDist += seg;
  }

  // Render gravity drips
  for (const [dx, dy, dr] of dripPoints.slice(0, 7)) {
    drawDrip(g, dx, dy, color, r.range(10, 42) * scale * (0.5 + drips * 0.8), clamp(dr * 0.36, 1.4 * scale, 4.2 * scale), alpha * 0.92, r);
  }
  g.restore();
}

/** Realistic liquid spray drip: tapered run with wobble and bulbous bead at bottom */
function drawDrip(g, x, y, color, len, width, alpha, r) {
  if (len < 3) return;
  g.save();
  g.fillStyle = color;
  let cx = x;
  const steps = Math.max(5, Math.floor(len / 2.2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    cx += (r.next() - 0.5) * 0.45;
    const cy = y + t * len;
    const w = width * (1 - t * 0.45) * (t > 0.86 ? 1.45 : 1);
    g.globalAlpha = alpha * (0.78 + t * 0.2);
    g.beginPath();
    g.arc(cx, cy, Math.max(0.7, w * 0.5), 0, Math.PI * 2);
    g.fill();
  }
  // Tiny wet highlight on drip bead
  g.globalAlpha = alpha * 0.35;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(cx - width * 0.16, y + len - width * 0.16, Math.max(0.5, width * 0.2), 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Soft aerosol mist puff cloud (for piece forcefields, stencil edge overspray, flares) */
function sprayMist(g, x, y, rx, ry, color, alpha, softness, r, scale = 1) {
  const dab = getSprayDab(color, 0.25);
  g.save();
  const puffs = Math.max(6, Math.floor((rx + ry) / (14 * scale)));
  for (let i = 0; i < puffs; i++) {
    const px = x + (r.next() - 0.5) * rx * 1.4;
    const py = y + (r.next() - 0.5) * ry * 1.4;
    const pr = r.range(0.45, 1.05) * Math.min(rx, ry) * (0.65 + softness * 0.45);
    g.globalAlpha = alpha * r.range(0.18, 0.45);
    g.drawImage(dab, px - pr, py - pr, pr * 2, pr * 2);
  }
  // Fine mist spatter specks
  g.fillStyle = color;
  const specks = Math.floor((14 + softness * 36) * clamp(scale, 0.45, 1.4));
  for (let i = 0; i < specks; i++) {
    const a = r.next() * Math.PI * 2;
    const d = Math.pow(r.next(), 0.65);
    const sx = x + Math.cos(a) * rx * 1.15 * d;
    const sy = y + Math.sin(a) * ry * 1.15 * d;
    g.globalAlpha = alpha * (1 - d * 0.7) * r.range(0.25, 0.8);
    const sz = r.range(0.8, 2.0) * scale;
    g.fillRect(sx, sy, sz, sz);
  }
  g.restore();
}

/** Paint-roller stroke: wide nap texture with dry edges & uneven pass overlap */
function rollerStroke(g, x0, y0, x1, y1, width, color, pressure, r, scale = 1) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 0.5) return;
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const nx = -Math.sin(ang), ny = Math.cos(ang);
  const steps = Math.max(4, Math.ceil(len / Math.max(2.6, 3.6 * scale)));
  g.save();
  g.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wob = (r.next() - 0.5) * 1.6 * scale;
    const cx = lerp(x0, x1, t) + nx * wob;
    const cy = lerp(y0, y1, t) + ny * wob;
    const dry = clamp(0.82 - pressure * 0.25 + Math.sin(t * Math.PI) * 0.22 + (r.next() - 0.5) * 0.2, 0.45, 0.98);
    g.globalAlpha = dry;
    // Main nap pass
    g.save();
    g.translate(cx, cy);
    g.rotate(ang);
    g.fillRect(-2.4 * Math.max(0.7, scale), -width * 0.5, 4.8 * Math.max(0.7, scale), width);
    // Dry-roller edge speckles
    g.globalAlpha = dry * 0.55;
    for (let k = 0; k < 3; k++) {
      const ey = (r.chance(0.5) ? -1 : 1) * width * r.range(0.45, 0.58);
      g.fillRect(r.range(-2, 2) * scale, ey, r.range(1.2, 3.2) * scale, r.range(1.2, 2.6) * scale);
    }
    g.restore();
  }
  g.restore();
}

// ============================================================================
// 4. PROCEDURAL GRAFFITI ALPHABETS (A-Z, 0-9)
//    A) HANDSTYLE STROKES  B) THROW-UP BUBBLE/FLAME LOBES  C) PIECE BARS
// ============================================================================

// A) HANDSTYLE SKELETONS (normalized 0..1 box, expressive street tag strokes - ref #4 & #5)
const HAND_GLYPHS = {
  A: [[[0.06,0.98],[0.48,0.02],[0.88,0.96]], [[0.02,0.68],[0.55,0.52],[1.05,0.62]]],
  B: [[[0.18,0.04],[0.12,0.98]], [[0.14,0.08],[0.78,0.06],[0.74,0.44],[0.18,0.48],[0.88,0.56],[0.82,0.96],[0.08,0.96]]],
  C: [[[0.88,0.16],[0.45,0.02],[0.08,0.34],[0.14,0.88],[0.58,0.98],[0.95,0.82]]],
  D: [[[0.18,0.04],[0.12,0.96]], [[0.12,0.08],[0.78,0.12],[0.94,0.52],[0.72,0.94],[0.08,0.96]]],
  E: [[[0.86,0.06],[0.24,0.08],[0.12,0.92],[0.92,0.94]], [[0.16,0.50],[0.78,0.42]]],
  F: [[[0.88,0.04],[0.22,0.08],[0.14,0.98]], [[0.06,0.52],[0.80,0.44]]],
  G: [[[0.88,0.16],[0.44,0.02],[0.10,0.36],[0.16,0.90],[0.76,0.94],[0.86,0.54],[0.48,0.54]]],
  H: [[[0.16,0.04],[0.10,0.96]], [[0.84,0.04],[0.78,0.98]], [[0.04,0.54],[0.52,0.44],[0.96,0.50]]],
  I: [[[0.18,0.08],[0.82,0.04]], [[0.52,0.06],[0.44,0.94]], [[0.12,0.96],[0.88,0.90]]],
  J: [[[0.24,0.06],[0.86,0.04]], [[0.66,0.06],[0.58,0.84],[0.32,0.98],[0.08,0.78]]],
  K: [[[0.18,0.02],[0.10,0.98]], [[0.88,0.06],[0.16,0.54],[0.94,0.96]]],
  L: [[[0.24,0.04],[0.12,0.92],[0.94,0.96]]],
  M: [[[0.06,0.98],[0.18,0.04],[0.48,0.62],[0.78,0.04],[0.94,0.98]]],
  N: [[[0.10,0.98],[0.18,0.04],[0.82,0.96],[0.90,0.04]]],
  O: [[[0.52,0.04],[0.12,0.28],[0.10,0.78],[0.48,0.98],[0.90,0.74],[0.88,0.24],[0.46,0.04]]],
  P: [[[0.18,0.98],[0.18,0.04],[0.84,0.10],[0.86,0.48],[0.16,0.56]]],
  Q: [[[0.52,0.04],[0.12,0.30],[0.14,0.82],[0.56,0.96],[0.90,0.68],[0.84,0.20],[0.46,0.04]], [[0.52,0.62],[0.98,1.02]]],
  R: [[[0.16,0.98],[0.18,0.04],[0.84,0.10],[0.80,0.48],[0.18,0.54],[0.92,0.98]]],
  S: [[[0.88,0.12],[0.42,0.02],[0.12,0.26],[0.86,0.62],[0.78,0.94],[0.14,0.96],[0.06,0.78]]],
  T: [[[0.02,0.10],[0.52,0.04],[0.98,0.08]], [[0.52,0.06],[0.42,0.98]]],
  U: [[[0.14,0.06],[0.14,0.82],[0.48,0.98],[0.86,0.80],[0.88,0.04]]],
  V: [[[0.08,0.06],[0.46,0.98],[0.94,0.04]]],
  W: [[[0.04,0.06],[0.24,0.96],[0.52,0.42],[0.76,0.96],[0.98,0.04]]],
  X: [[[0.08,0.06],[0.92,0.96]], [[0.92,0.06],[0.06,0.96]]],
  Y: [[[0.08,0.06],[0.48,0.52],[0.92,0.04]], [[0.48,0.50],[0.38,0.98]]],
  Z: [[[0.08,0.10],[0.92,0.06],[0.08,0.94],[0.96,0.92]], [[0.26,0.52],[0.76,0.48]]],
  '0': [[[0.5,0.04],[0.14,0.32],[0.16,0.82],[0.52,0.98],[0.88,0.72],[0.84,0.22],[0.48,0.04]], [[0.22,0.78],[0.82,0.22]]],
  '1': [[[0.26,0.24],[0.54,0.04],[0.48,0.96]], [[0.20,0.96],[0.82,0.94]]],
  '2': [[[0.14,0.24],[0.52,0.04],[0.86,0.24],[0.12,0.94],[0.94,0.92]]],
  '3': [[[0.16,0.12],[0.82,0.08],[0.42,0.48],[0.88,0.68],[0.72,0.96],[0.14,0.92]]],
  '4': [[[0.72,0.04],[0.10,0.62],[0.94,0.58]], [[0.70,0.06],[0.64,0.98]]],
  '5': [[[0.86,0.06],[0.22,0.08],[0.16,0.46],[0.84,0.54],[0.80,0.94],[0.14,0.94]]],
  '6': [[[0.82,0.08],[0.32,0.16],[0.12,0.66],[0.46,0.98],[0.86,0.76],[0.76,0.48],[0.16,0.56]]],
  '7': [[[0.10,0.08],[0.92,0.06],[0.32,0.98]], [[0.34,0.52],[0.76,0.48]]],
  '8': [[[0.50,0.48],[0.16,0.26],[0.50,0.04],[0.84,0.26],[0.50,0.48],[0.12,0.74],[0.48,0.98],[0.88,0.74],[0.50,0.48]]],
  '9': [[[0.84,0.34],[0.52,0.04],[0.16,0.28],[0.38,0.56],[0.84,0.38],[0.70,0.98]]],
  '!': [[[0.52,0.04],[0.46,0.72]], [[0.46,0.88],[0.48,0.96]]],
  '-': [[[0.16,0.52],[0.84,0.48]]]
};

// B) STRUCTURAL BAR GLYPHS (used by BOTH Full Pieces/Wildstyle AND Throw-Up Lobes AND Rollers!)
// Each letter has:
//   bars: array of [x0, y0, x1, y1, w0, w1] in 0..1 normalized space
//   cuts: optional inner counter marks for throw-ups: ['line'|'dot'|'star', x, y, len]
const BAR_GLYPHS = {
  A: { bars: [[0.14,0.94,0.46,0.08,0.30,0.28],[0.54,0.08,0.86,0.94,0.28,0.30],[0.24,0.64,0.76,0.64,0.22,0.22]], cuts: [['star',0.50,0.40,0.09],['line',0.50,0.82,0.14]] },
  B: { bars: [[0.20,0.08,0.20,0.92,0.30,0.30],[0.22,0.12,0.78,0.24,0.26,0.28],[0.78,0.24,0.72,0.46,0.26,0.24],[0.22,0.48,0.82,0.54,0.24,0.28],[0.82,0.54,0.78,0.88,0.28,0.28],[0.22,0.90,0.78,0.88,0.26,0.26]], cuts: [['dot',0.48,0.30,0.07],['dot',0.50,0.70,0.08]] },
  C: { bars: [[0.84,0.20,0.42,0.10,0.28,0.28],[0.42,0.10,0.18,0.48,0.28,0.30],[0.18,0.48,0.36,0.90,0.30,0.28],[0.36,0.90,0.86,0.82,0.28,0.28]], cuts: [['line',0.58,0.50,0.16]] },
  D: { bars: [[0.20,0.08,0.20,0.92,0.30,0.30],[0.22,0.12,0.76,0.22,0.26,0.28],[0.76,0.22,0.82,0.76,0.28,0.28],[0.82,0.76,0.22,0.90,0.28,0.26]], cuts: [['line',0.50,0.50,0.20]] },
  E: { bars: [[0.22,0.10,0.22,0.90,0.30,0.30],[0.22,0.12,0.84,0.14,0.26,0.26],[0.22,0.50,0.74,0.50,0.24,0.24],[0.22,0.88,0.86,0.88,0.26,0.26]], cuts: [['line',0.58,0.32,0.12],['line',0.58,0.70,0.12]] },
  F: { bars: [[0.22,0.10,0.22,0.92,0.30,0.30],[0.22,0.12,0.86,0.14,0.26,0.26],[0.22,0.52,0.76,0.52,0.24,0.24]], cuts: [['line',0.58,0.32,0.12]] },
  G: { bars: [[0.84,0.18,0.42,0.10,0.26,0.28],[0.42,0.10,0.18,0.50,0.28,0.30],[0.18,0.50,0.40,0.90,0.30,0.28],[0.40,0.90,0.84,0.86,0.28,0.28],[0.84,0.86,0.84,0.52,0.26,0.26],[0.84,0.52,0.52,0.52,0.22,0.22]], cuts: [['line',0.48,0.68,0.12]] },
  H: { bars: [[0.20,0.08,0.20,0.92,0.30,0.30],[0.80,0.08,0.80,0.92,0.30,0.30],[0.20,0.50,0.80,0.50,0.26,0.26]], cuts: [['line',0.50,0.28,0.12],['line',0.50,0.74,0.12]] },
  I: { bars: [[0.50,0.10,0.50,0.90,0.34,0.34],[0.20,0.12,0.80,0.12,0.24,0.24],[0.20,0.88,0.80,0.88,0.24,0.24]], cuts: [['dot',0.50,0.50,0.06]] },
  J: { bars: [[0.26,0.12,0.84,0.12,0.24,0.24],[0.66,0.14,0.66,0.84,0.30,0.30],[0.66,0.84,0.22,0.84,0.28,0.28],[0.22,0.84,0.18,0.62,0.26,0.24]], cuts: [['line',0.44,0.66,0.10]] },
  K: { bars: [[0.20,0.08,0.20,0.92,0.30,0.30],[0.84,0.10,0.26,0.52,0.28,0.26],[0.36,0.48,0.86,0.92,0.26,0.30]], cuts: [['line',0.56,0.76,0.12]] },
  L: { bars: [[0.24,0.08,0.24,0.88,0.32,0.32],[0.24,0.86,0.86,0.86,0.28,0.28]], cuts: [['line',0.58,0.68,0.10]] },
  M: { bars: [[0.14,0.92,0.18,0.10,0.28,0.28],[0.18,0.10,0.50,0.60,0.26,0.24],[0.50,0.60,0.82,0.10,0.24,0.26],[0.82,0.10,0.86,0.92,0.28,0.28]], cuts: [['line',0.34,0.72,0.12],['line',0.66,0.72,0.12]] },
  N: { bars: [[0.18,0.92,0.18,0.10,0.28,0.28],[0.20,0.12,0.80,0.88,0.28,0.28],[0.82,0.90,0.82,0.08,0.28,0.28]], cuts: [['line',0.38,0.72,0.12],['line',0.62,0.28,0.12]] },
  O: { bars: [[0.50,0.10,0.18,0.34,0.28,0.30],[0.18,0.34,0.18,0.70,0.30,0.30],[0.18,0.70,0.50,0.90,0.30,0.28],[0.50,0.90,0.82,0.68,0.28,0.30],[0.82,0.68,0.82,0.32,0.30,0.30],[0.82,0.32,0.50,0.10,0.30,0.28]], cuts: [['star',0.50,0.50,0.10]] },
  P: { bars: [[0.22,0.92,0.22,0.10,0.30,0.30],[0.22,0.12,0.80,0.20,0.28,0.28],[0.80,0.20,0.78,0.52,0.28,0.26],[0.78,0.52,0.22,0.56,0.26,0.26]], cuts: [['line',0.52,0.34,0.12]] },
  Q: { bars: [[0.50,0.10,0.18,0.34,0.28,0.30],[0.18,0.34,0.18,0.68,0.30,0.30],[0.18,0.68,0.50,0.88,0.30,0.28],[0.50,0.88,0.82,0.66,0.28,0.30],[0.82,0.66,0.82,0.32,0.30,0.30],[0.82,0.32,0.50,0.10,0.30,0.28],[0.56,0.66,0.92,0.96,0.22,0.24]], cuts: [['dot',0.48,0.46,0.08]] },
  R: { bars: [[0.20,0.92,0.20,0.10,0.30,0.30],[0.22,0.12,0.80,0.20,0.28,0.28],[0.80,0.20,0.76,0.50,0.28,0.26],[0.76,0.50,0.22,0.54,0.26,0.26],[0.48,0.52,0.86,0.92,0.26,0.30]], cuts: [['dot',0.50,0.32,0.07],['line',0.46,0.78,0.12]] },
  S: { bars: [[0.84,0.18,0.42,0.10,0.26,0.28],[0.42,0.10,0.18,0.32,0.28,0.28],[0.18,0.32,0.82,0.64,0.28,0.28],[0.82,0.64,0.56,0.90,0.28,0.28],[0.56,0.90,0.14,0.82,0.28,0.26]], cuts: [['line',0.58,0.34,0.10],['line',0.40,0.68,0.10]] },
  T: { bars: [[0.10,0.14,0.90,0.14,0.28,0.28],[0.50,0.16,0.50,0.92,0.32,0.32]], cuts: [['dot',0.50,0.18,0.05]] },
  U: { bars: [[0.20,0.10,0.20,0.76,0.30,0.30],[0.20,0.76,0.50,0.90,0.30,0.28],[0.50,0.90,0.80,0.76,0.28,0.30],[0.80,0.76,0.80,0.10,0.30,0.30]], cuts: [['line',0.50,0.46,0.18]] },
  V: { bars: [[0.14,0.10,0.48,0.92,0.30,0.28],[0.52,0.92,0.86,0.10,0.28,0.30]], cuts: [['line',0.50,0.34,0.16]] },
  W: { bars: [[0.12,0.10,0.26,0.90,0.26,0.26],[0.26,0.90,0.50,0.44,0.26,0.24],[0.50,0.44,0.74,0.90,0.24,0.26],[0.74,0.90,0.88,0.10,0.26,0.26]], cuts: [['line',0.36,0.36,0.12],['line',0.64,0.36,0.12]] },
  X: { bars: [[0.16,0.10,0.84,0.90,0.30,0.30],[0.84,0.10,0.16,0.90,0.30,0.30]], cuts: [['star',0.50,0.50,0.08]] },
  Y: { bars: [[0.16,0.10,0.50,0.52,0.28,0.28],[0.84,0.10,0.50,0.52,0.28,0.28],[0.50,0.50,0.50,0.92,0.30,0.32]], cuts: [['line',0.50,0.24,0.10]] },
  Z: { bars: [[0.14,0.14,0.86,0.14,0.28,0.28],[0.84,0.16,0.16,0.86,0.28,0.28],[0.14,0.86,0.88,0.86,0.28,0.28]], cuts: [['line',0.36,0.36,0.10],['line',0.64,0.64,0.10]] },
  '0': { bars: [[0.50,0.10,0.18,0.34,0.28,0.30],[0.18,0.34,0.18,0.70,0.30,0.30],[0.18,0.70,0.50,0.90,0.30,0.28],[0.50,0.90,0.82,0.68,0.28,0.30],[0.82,0.68,0.82,0.32,0.30,0.30],[0.82,0.32,0.50,0.10,0.30,0.28]], cuts: [['line',0.50,0.50,0.18]] },
  '1': { bars: [[0.24,0.26,0.54,0.10,0.24,0.28],[0.54,0.10,0.54,0.90,0.32,0.32],[0.22,0.88,0.84,0.88,0.24,0.24]], cuts: [] },
  '2': { bars: [[0.18,0.26,0.54,0.10,0.26,0.28],[0.54,0.10,0.84,0.30,0.28,0.28],[0.84,0.30,0.16,0.88,0.28,0.28],[0.16,0.88,0.88,0.88,0.28,0.28]], cuts: [] },
  '3': { bars: [[0.18,0.14,0.82,0.18,0.26,0.26],[0.82,0.18,0.44,0.48,0.26,0.24],[0.44,0.48,0.84,0.70,0.26,0.28],[0.84,0.70,0.20,0.88,0.28,0.26]], cuts: [] },
  '4': { bars: [[0.68,0.10,0.16,0.62,0.28,0.28],[0.16,0.62,0.88,0.62,0.26,0.26],[0.68,0.10,0.68,0.92,0.30,0.30]], cuts: [] },
  '5': { bars: [[0.84,0.14,0.24,0.14,0.26,0.26],[0.24,0.14,0.20,0.48,0.26,0.26],[0.20,0.48,0.82,0.56,0.26,0.28],[0.82,0.56,0.76,0.88,0.28,0.28],[0.76,0.88,0.18,0.86,0.28,0.26]], cuts: [] },
  '6': { bars: [[0.78,0.12,0.26,0.26,0.26,0.28],[0.26,0.26,0.18,0.76,0.28,0.30],[0.18,0.76,0.56,0.90,0.30,0.28],[0.56,0.90,0.84,0.66,0.28,0.28],[0.84,0.66,0.24,0.52,0.26,0.26]], cuts: [['dot',0.52,0.70,0.07]] },
  '7': { bars: [[0.14,0.14,0.86,0.14,0.28,0.28],[0.86,0.14,0.36,0.92,0.28,0.30]], cuts: [] },
  '8': { bars: [[0.50,0.10,0.20,0.30,0.26,0.28],[0.20,0.30,0.80,0.66,0.28,0.28],[0.80,0.66,0.50,0.90,0.28,0.28],[0.50,0.90,0.18,0.68,0.28,0.28],[0.18,0.68,0.80,0.30,0.28,0.28],[0.80,0.30,0.50,0.10,0.28,0.26]], cuts: [['dot',0.50,0.28,0.06],['dot',0.50,0.70,0.07]] },
  '9': { bars: [[0.82,0.34,0.50,0.10,0.28,0.28],[0.50,0.10,0.18,0.32,0.28,0.28],[0.18,0.32,0.48,0.54,0.28,0.26],[0.48,0.54,0.82,0.34,0.26,0.28],[0.82,0.34,0.66,0.92,0.28,0.30]], cuts: [['dot',0.50,0.32,0.07]] },
  '!': { bars: [[0.50,0.08,0.50,0.64,0.32,0.24],[0.50,0.84,0.50,0.90,0.30,0.30]], cuts: [] }
};

// Build a tapered beveled bar quad polygon in world coords
function barQuad(x0, y0, x1, y1, w0, w1, flareEnd = 0.08) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const nx = -uy, ny = ux;
  const ex0 = x0 - ux * w0 * flareEnd, ey0 = y0 - uy * w0 * flareEnd;
  const ex1 = x1 + ux * w1 * flareEnd, ey1 = y1 + uy * w1 * flareEnd;
  return [
    [ex0 + nx * w0 * 0.5, ey0 + ny * w0 * 0.5],
    [ex1 + nx * w1 * 0.5, ey1 + ny * w1 * 0.5],
    [ex1 - nx * w1 * 0.5, ey1 - ny * w1 * 0.5],
    [ex0 - nx * w0 * 0.5, ey0 - ny * w0 * 0.5]
  ];
}

// Optional kinked/bent bar (splits a long bar with a wildstyle elbow bend)
function barPolys(x0, y0, x1, y1, w0, w1, flareEnd, kinkAmt, r) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (kinkAmt > 0.05 && len > 18 && r.chance(kinkAmt * 0.45)) {
    const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
    const dx = x1 - x0, dy = y1 - y0;
    const nx = -dy / (len || 1), ny = dx / (len || 1);
    const bend = (r.chance(0.5) ? 1 : -1) * len * r.range(0.08, 0.17) * kinkAmt;
    const wm = (w0 + w1) * 0.48;
    return [
      barQuad(x0, y0, mx + nx * bend, my + ny * bend, w0, wm, flareEnd),
      barQuad(mx + nx * bend, my + ny * bend, x1, y1, wm, w1, flareEnd)
    ];
  }
  return [barQuad(x0, y0, x1, y1, w0, w1, flareEnd)];
}

// ============================================================================
// 4.5 GEOMETRY, KERNING, SKEW & FLOURISH RESOLVER (shared across styles!)
// ============================================================================
function resolveGeometry(params, r, baseOverlap, baseSkewDeg) {
  const vary = params.autoVary ? 1 : 0;
  // Kerning: slider (-0.30..+0.35) + optional per-wall seeded spread
  const kernBias = params.kern + (vary ? r.range(-0.14, 0.14) : 0);
  const overlap = clamp(baseOverlap + kernBias, 0.52, 1.18);

  // Skew: full flexibility left (-35°) through upright (0°) to right (+35°)
  const skewDeg = clamp(
    (params.autoVary ? params.skew * 0.55 + baseSkewDeg * 0.45 + r.range(-20, 20) : params.skew),
    -38, 38
  );
  const shear = Math.tan((skewDeg * Math.PI) / 180);

  // Bounce / baseline arch / wave / ramp / alternating swing
  const bounce = clamp(params.bounce + (vary ? r.range(-0.28, 0.28) : 0), 0, 1);
  const curveModes = ['arch', 'wave', 'rampUp', 'rampDown', 'alternate', 'sag', 'flat'];
  const curveMode = bounce < 0.08 ? 'flat' : r.pick(curveModes);

  // Flourish richness (0..1)
  const flourish = clamp(params.flourish + (vary ? r.range(-0.25, 0.25) : 0), 0, 1);

  return { overlap, kernBias, skewDeg, shear, bounce, curveMode, flourish };
}

/** Compute per-letter horizontal positions with variable pair kerning, plus Y offset & rotation */
function layoutWordLetters(chars, w, h, availW, charH, maxAspect, geo, r) {
  const n = chars.length;
  // Variable per-pair kerning weights (narrow letters like I/J/1 tuck tighter, plus organic jitter!)
  const widths = chars.map(ch => {
    let wf = (ch === 'I' || ch === '1' || ch === '!') ? 0.68 : (ch === 'M' || ch === 'W') ? 1.12 : 1.0;
    wf *= 1 + (r.next() - 0.5) * (0.14 + geo.bounce * 0.12);
    return wf;
  });
  const pairGaps = [];
  let sumUnits = widths[0];
  for (let i = 1; i < n; i++) {
    const jitter = (r.next() - 0.5) * (0.18 + Math.abs(geo.kernBias) * 0.25);
    const stepFrac = clamp(geo.overlap + jitter, 0.48, 1.24);
    const adv = (widths[i - 1] * 0.5 + widths[i] * 0.5) * stepFrac;
    pairGaps.push(adv);
    sumUnits += adv;
  }

  const unitW = Math.min(charH * maxAspect, availW / Math.max(0.8, sumUnits));
  const totalW = sumUnits * unitW;
  const startX = (w - totalW) * 0.5;
  const baseY = (h - charH) * 0.5;

  const items = [];
  let cx = startX + widths[0] * 0.5 * unitW;
  for (let i = 0; i < n; i++) {
    if (i > 0) cx += pairGaps[i - 1] * unitW;
    const t = n > 1 ? i / (n - 1) : 0.5;
    const u = t * 2 - 1; // -1..+1
    const amp = charH * 0.14 * geo.bounce;
    let dy = 0, rot = 0;
    switch (geo.curveMode) {
      case 'arch':     dy = -amp * (1 - u * u) + amp * 0.45; rot = u * 0.18 * geo.bounce; break;
      case 'sag':      dy = amp * (1 - u * u) - amp * 0.45; rot = -u * 0.16 * geo.bounce; break;
      case 'rampUp':   dy = -u * amp * 0.9; rot = -0.10 * geo.bounce; break;
      case 'rampDown': dy = u * amp * 0.9; rot = 0.10 * geo.bounce; break;
      case 'wave':     dy = Math.sin(t * Math.PI * 2) * amp; rot = Math.cos(t * Math.PI * 2) * 0.14 * geo.bounce; break;
      case 'alternate': dy = (i % 2 === 0 ? -1 : 1) * amp * 0.65; rot = (i % 2 === 0 ? -1 : 1) * 0.13 * geo.bounce; break;
      default:         dy = 0; rot = 0; break;
    }
    rot += (r.next() - 0.5) * 0.14 * (0.3 + geo.bounce);
    const localScale = 1 + (r.next() - 0.5) * 0.14 * geo.bounce;
    const localShear = geo.shear + (r.next() - 0.5) * 0.12 * geo.bounce;
    items.push({
      ch: chars[i],
      i,
      cx,
      cy: baseY + charH * 0.5 + dy,
      cw: unitW * widths[i] * localScale,
      chH: charH * localScale,
      rot,
      shear: localShear
    });
  }
  return { items, startX, totalW, baseY, unitW };
}

/** Shared helper: chunky stylized graffiti crown (for handstyles, throwies, or full pieces) */
function drawGraffitiCrown(g, cx, cy, sz, rot, fillCol, outCol, keyCol, isStrokeOnly, r, scale, params) {
  g.save();
  g.translate(cx, cy);
  g.rotate(rot);
  const pts = [
    [-sz * 0.52, sz * 0.34],
    [-sz * 0.66, -sz * 0.28],
    [-sz * 0.22, sz * 0.04],
    [0, -sz * 0.46],
    [sz * 0.22, sz * 0.04],
    [sz * 0.66, -sz * 0.28],
    [sz * 0.52, sz * 0.34]
  ];
  if (isStrokeOnly) {
    sprayStroke(g, [...pts, pts[0]], { color: fillCol, radius: Math.max(1.8, 2.5 * scale), softness: params.soft, pressure: params.pressure, drips: 0, flare: 0.25, alpha: 0.94, scale }, r);
  } else {
    g.lineJoin = 'round';
    if (keyCol) {
      g.strokeStyle = keyCol; g.lineWidth = 7 * scale;
      g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.stroke();
    }
    g.fillStyle = outCol;
    g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x + 2.5 * scale, y + 3 * scale) : g.moveTo(x + 2.5 * scale, y + 3 * scale)); g.closePath(); g.fill();
    g.fillStyle = fillCol;
    g.strokeStyle = outCol; g.lineWidth = 3 * scale;
    g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); g.stroke();
    // Tiny dots over crown tips
    for (const [tx, ty] of [pts[1], pts[3], pts[5]]) {
      g.beginPath(); g.arc(tx, ty - 4.5 * scale, 2.2 * scale, 0, Math.PI * 2); g.fill(); g.stroke();
    }
  }
  g.restore();
}

// ============================================================================
// 4.6 CACHED SVG Path2D LIBRARY — 12 STREET ICONS + 8 CARTOON CHARACTERS
//     All normalized 0..100 viewBox; compiled ONCE to native Path2D objects.
//     100% original adult street motifs — zero fonts, zero external files.
// ============================================================================
const ICON_DEFS = {
  skull: {
    label: 'Skull',
    body: 'M50 10 C25 10 14 26 14 48 C14 62 22 70 28 74 L28 89 L72 89 L72 74 C78 70 86 62 86 48 C86 26 75 10 50 10 Z',
    cut: 'M24 44 L44 50 L36 62 L24 56 Z M76 44 L56 50 L64 62 L76 56 Z M50 58 L44 70 L56 70 Z M38 77 L38 89 L42 89 L42 77 Z M48 77 L48 89 L52 89 L52 77 Z M58 77 L58 89 L62 89 L62 77 Z',
    accent: 'M30 48 A4 4 0 1 0 38 48 A4 4 0 1 0 30 48 Z M62 48 A4 4 0 1 0 70 48 A4 4 0 1 0 62 48 Z'
  },
  gasmask: {
    label: 'Gas Mask',
    body: 'M50 12 C28 12 18 26 18 46 C18 62 28 72 34 76 L34 90 L66 90 L66 76 C72 72 82 62 82 46 C82 26 72 12 50 12 Z M10 58 A14 14 0 1 0 38 58 A14 14 0 1 0 10 58 Z M62 58 A14 14 0 1 0 90 58 A14 14 0 1 0 62 58 Z',
    cut: 'M25 38 C25 30 45 30 45 42 C45 50 25 50 25 38 Z M75 38 C75 30 55 30 55 42 C55 50 75 50 75 38 Z M40 68 L60 68 L60 73 L40 73 Z M40 78 L60 78 L60 83 L40 83 Z',
    accent: 'M17 58 A6 6 0 1 0 29 58 A6 6 0 1 0 17 58 Z M71 58 A6 6 0 1 0 83 58 A6 6 0 1 0 71 58 Z'
  },
  boombox: {
    label: 'Boombox',
    body: 'M6 34 L94 34 L94 84 L6 84 Z M24 18 L76 18 L76 26 L24 26 Z M24 18 L31 18 L31 36 L24 36 Z M69 18 L76 18 L76 36 L69 36 Z',
    cut: 'M12 58 A16 16 0 1 0 44 58 A16 16 0 1 0 12 58 Z M56 58 A16 16 0 1 0 88 58 A16 16 0 1 0 56 58 Z M41 42 L59 42 L59 51 L41 51 Z M41 56 L59 56 L59 74 L41 74 Z',
    accent: 'M22 58 A6 6 0 1 0 34 58 A6 6 0 1 0 22 58 Z M66 58 A6 6 0 1 0 78 58 A6 6 0 1 0 66 58 Z M44 45 L56 45 L56 48 L44 48 Z'
  },
  spraycan: {
    label: 'Spray Can',
    body: 'M24 38 L64 38 L64 92 L24 92 Z M24 38 C24 22 64 22 64 38 Z M37 12 L51 12 L51 24 L37 24 Z M56 18 L94 6 L94 30 Z',
    cut: 'M22 36 L66 36 L66 41 L22 41 Z M32 52 L56 52 L56 76 L32 76 Z',
    accent: 'M36 58 L52 58 L44 72 Z M72 18 L89 12 L89 24 Z'
  },
  crow: {
    label: 'Crow',
    body: 'M12 82 L38 52 L44 26 L62 14 L90 22 L68 34 L76 68 L44 82 L36 90 L26 90 L32 78 Z',
    cut: 'M57 24 A4.5 4.5 0 1 0 66 24 A4.5 4.5 0 1 0 57 24 Z M38 48 L68 42 L68 48 L38 54 Z',
    accent: 'M66 22 L84 22 L68 29 Z'
  },
  rat: {
    label: 'Street Rat',
    body: 'M22 62 C22 40 54 34 68 48 C78 48 92 54 90 64 C84 72 68 74 58 74 L24 74 C10 74 6 58 14 44 C18 36 10 30 6 38 C2 50 6 70 22 76 Z M58 32 A11 11 0 1 0 80 32 A11 11 0 1 0 58 32 Z',
    cut: 'M72 54 A3.5 3.5 0 1 0 79 54 A3.5 3.5 0 1 0 72 54 Z M64 32 A5 5 0 1 0 74 32 A5 5 0 1 0 64 32 Z',
    accent: 'M85 60 A3.5 3.5 0 1 0 92 60 A3.5 3.5 0 1 0 85 60 Z'
  },
  eyeball: {
    label: 'Eyeball',
    body: 'M6 50 Q50 10 94 50 Q50 90 6 50 Z',
    cut: 'M32 50 A18 18 0 1 0 68 50 A18 18 0 1 0 32 50 Z M47 16 L53 16 L53 84 L47 84 Z',
    accent: 'M41 50 A9 9 0 1 0 59 50 A9 9 0 1 0 41 50 Z'
  },
  crown: {
    label: 'Crown',
    body: 'M12 72 L8 26 L34 48 L50 16 L66 48 L92 26 L88 72 Z M12 78 L88 78 L88 88 L12 88 Z',
    cut: 'M28 58 L36 58 L36 65 L28 65 Z M46 54 L54 54 L54 65 L46 65 Z M64 58 L72 58 L72 65 L64 65 Z',
    accent: 'M46 10 A5 5 0 1 0 56 10 A5 5 0 1 0 46 10 Z M5 19 A4 4 0 1 0 13 19 A4 4 0 1 0 5 19 Z M87 19 A4 4 0 1 0 95 19 A4 4 0 1 0 87 19 Z'
  },
  dice: {
    label: 'Dice',
    body: 'M22 14 L82 22 L76 84 L16 76 Z',
    cut: 'M30 30 A5.5 5.5 0 1 0 41 30 A5.5 5.5 0 1 0 30 30 Z M60 34 A5.5 5.5 0 1 0 71 34 A5.5 5.5 0 1 0 60 34 Z M44 49 A5.5 5.5 0 1 0 55 49 A5.5 5.5 0 1 0 44 49 Z M27 64 A5.5 5.5 0 1 0 38 64 A5.5 5.5 0 1 0 27 64 Z M57 68 A5.5 5.5 0 1 0 68 68 A5.5 5.5 0 1 0 57 68 Z',
    accent: 'M46 49 A3 3 0 1 0 52 49 A3 3 0 1 0 46 49 Z'
  },
  padlock: {
    label: 'Padlock',
    body: 'M20 44 L80 44 L80 90 L20 90 Z M30 46 L30 30 C30 10 70 10 70 30 L70 46 L60 46 L60 31 C60 21 40 21 40 31 L40 46 Z',
    cut: 'M42 60 A8 8 0 1 0 58 60 A8 8 0 1 0 42 60 Z M46 64 L54 64 L56 80 L44 80 Z',
    accent: 'M26 50 L74 50 L74 54 L26 54 Z'
  },
  cassette: {
    label: 'Cassette',
    body: 'M8 22 L92 22 L92 78 L8 78 Z M22 78 L28 66 L72 66 L78 78 Z',
    cut: 'M22 46 A9 9 0 1 0 40 46 A9 9 0 1 0 22 46 Z M60 46 A9 9 0 1 0 78 46 A9 9 0 1 0 60 46 Z M42 40 L58 40 L58 52 L42 52 Z M18 28 L82 28 L82 34 L18 34 Z',
    accent: 'M28 46 A3.5 3.5 0 1 0 35 46 A3.5 3.5 0 1 0 28 46 Z M65 46 A3.5 3.5 0 1 0 72 46 A3.5 3.5 0 1 0 65 46 Z'
  },
  bomb: {
    label: 'Bomb',
    body: 'M14 58 A32 32 0 1 0 78 58 A32 32 0 1 0 14 58 Z M38 22 L56 22 L56 32 L38 32 Z M52 24 C60 12 72 10 80 18 L75 23 C70 17 62 18 57 26 Z M82 6 L85 15 L95 16 L87 22 L89 31 L81 26 L73 30 L76 21 L69 14 L79 14 Z',
    cut: 'M24 46 C26 36 36 32 44 36 C36 38 30 44 28 52 Z',
    accent: 'M78 14 L86 14 L82 24 Z'
  }
};

// 8 Original Adult Street-Graffiti Cartoon Characters (inspired by 80s/90s subway pieces & ref #6)
// Color slots map dynamically to the active graffiti palette:
//   'primary' (pal.top), 'mid' (pal.mid), 'secondary' (pal.bot), 'key' (pal.keyline),
//   'shadow' (pal.shadow), 'dark' (pal.outline), 'light' ('#f6efe2'), 'white' ('#ffffff')
const CHAR_DEFS = {
  writer: {
    label: 'Spray Writer',
    sil: 'M18 96 L22 68 C24 58 28 52 24 44 L10 38 L22 26 C26 10 66 8 76 22 L92 26 L78 36 C78 48 76 60 72 68 L84 68 L84 96 Z M80 42 L94 42 L94 74 L80 74 Z',
    layers: [
      ['shadow',  'M18 96 L24 68 L74 68 L80 96 Z'],
      ['light',   'M28 34 C26 56 34 72 52 72 C68 72 76 56 74 34 Z'],
      ['primary', 'M22 30 C24 10 68 8 76 26 L22 30 Z'],
      ['secondary','M10 36 L88 24 L80 35 L16 40 Z'],
      ['dark',    'M28 40 L48 40 L46 53 L30 53 Z M52 40 L73 40 L71 53 L54 53 Z M46 44 L54 44 L54 48 L46 48 Z'],
      ['white',   'M31 43 L38 43 L33 50 Z M55 43 L62 43 L57 50 Z'],
      ['key',     'M80 46 L94 46 L94 74 L80 74 Z'],
      ['white',   'M83 38 L91 38 L91 46 L83 46 Z']
    ],
    lines: 'M22 30 C24 10 68 8 76 26 M10 36 L88 24 L80 35 L16 40 Z M28 38 C28 58 36 72 52 72 C68 72 75 56 74 36 M40 60 Q54 66 64 58 M80 46 L94 46 L94 74 L80 74 Z M76 34 L68 28 M76 38 L66 38'
  },
  respirator: {
    label: 'Masked Bomber',
    sil: 'M12 96 L16 46 C16 14 84 14 84 46 L88 96 Z M14 64 A13 13 0 1 0 40 64 A13 13 0 1 0 14 64 Z M60 64 A13 13 0 1 0 86 64 A13 13 0 1 0 60 64 Z',
    layers: [
      ['shadow',  'M12 96 L16 46 C16 14 84 14 84 46 L88 96 Z'],
      ['dark',    'M26 42 C26 24 74 24 74 42 L74 68 L26 68 Z'],
      ['key',     'M31 44 L47 48 L44 54 L30 51 Z M69 44 L53 48 L56 54 L70 51 Z'],
      ['primary', 'M34 56 L66 56 L62 84 L38 84 Z'],
      ['secondary','M16 64 A12 12 0 1 0 40 64 A12 12 0 1 0 16 64 Z M60 64 A12 12 0 1 0 84 64 A12 12 0 1 0 60 64 Z'],
      ['dark',    'M21 64 A6 6 0 1 0 35 64 A6 6 0 1 0 21 64 Z M65 64 A6 6 0 1 0 79 64 A6 6 0 1 0 65 64 Z M42 64 L58 64 L58 68 L42 68 Z M42 72 L58 72 L58 76 L42 76 Z']
    ],
    lines: 'M16 46 C16 14 84 14 84 46 M26 42 C26 24 74 24 74 42 M34 56 L66 56 L62 84 L38 84 Z M16 64 A12 12 0 1 0 40 64 M60 64 A12 12 0 1 0 84 64'
  },
  alleycat: {
    label: 'Alley Cat',
    sil: 'M16 46 L14 10 L38 26 L62 26 L86 10 L84 46 C90 66 78 88 50 88 C22 88 10 66 16 46 Z',
    layers: [
      ['primary', 'M16 46 L14 10 L38 26 L62 26 L86 10 L84 46 C90 66 78 88 50 88 C22 88 10 66 16 46 Z'],
      ['secondary','M20 20 L34 28 L22 36 Z M80 20 L66 28 L78 36 Z'],
      ['light',   'M28 58 C28 50 72 50 72 58 C72 78 60 84 50 84 C40 84 28 78 28 58 Z'],
      ['key',     'M24 44 L45 48 L43 56 L26 54 Z M76 44 L55 48 L57 56 L74 54 Z'],
      ['dark',    'M33 47 L38 47 L38 55 L33 55 Z M62 47 L67 47 L67 55 L62 55 Z M45 56 L55 56 L50 63 Z'],
      ['white',   'M32 68 Q50 78 68 68 L64 76 Q50 82 36 76 Z'],
      ['primary', 'M56 71 L62 70 L61 77 L56 77 Z']
    ],
    lines: 'M16 46 L14 10 L38 26 L62 26 L86 10 L84 46 C90 66 78 88 50 88 C22 88 10 66 16 46 Z M22 42 L46 47 M78 42 L54 47 M32 68 Q50 78 68 68 M10 62 L28 64 M8 70 L28 70 M90 62 L72 64 M92 70 L72 70'
  },
  streetdog: {
    label: 'Scrapyard Hound',
    sil: 'M12 46 L10 22 L32 22 L50 16 L68 22 L90 22 L88 46 C92 72 78 88 50 88 C22 88 8 72 12 46 Z M22 82 L78 82 L78 95 L22 95 Z',
    layers: [
      ['mid',     'M12 46 L10 22 L32 22 L50 16 L68 22 L90 22 L88 46 C92 72 78 88 50 88 C22 88 8 72 12 46 Z'],
      ['shadow',  'M10 22 L28 24 L20 52 L10 44 Z M90 22 L72 24 L80 52 L90 44 Z'],
      ['light',   'M22 58 C22 48 78 48 78 58 C78 78 66 84 50 84 C34 84 22 78 22 58 Z'],
      ['dark',    'M20 34 L48 38 L46 52 L22 50 Z M80 34 L52 38 L54 52 L78 50 Z M44 40 L56 40 L56 45 L44 45 Z'],
      ['white',   'M24 38 L34 39 L26 47 Z M56 39 L66 38 L58 47 Z'],
      ['dark',    'M42 54 L58 54 L54 64 L46 64 Z'],
      ['white',   'M30 74 L36 62 L41 74 Z M70 74 L64 62 L59 74 Z'],
      ['secondary','M22 82 L78 82 L78 94 L22 94 Z'],
      ['key',     'M28 84 L34 92 L24 92 Z M50 84 L55 92 L45 92 Z M72 84 L76 92 L66 92 Z']
    ],
    lines: 'M12 46 L10 22 L32 22 L50 16 L68 22 L90 22 L88 46 C92 72 78 88 50 88 C22 88 8 72 12 46 Z M26 74 Q50 66 74 74 M22 82 L78 82 L78 94 L22 94 Z'
  },
  pigeon: {
    label: 'Boss Pigeon',
    sil: 'M24 94 C16 74 20 46 34 34 L32 14 L46 22 L54 10 L62 22 L76 14 L72 34 C80 42 84 52 94 56 L78 66 C80 78 76 88 72 94 Z',
    layers: [
      ['mid',     'M24 94 C16 74 20 46 34 34 L72 34 C80 44 82 76 72 94 Z'],
      ['key',     'M20 74 Q50 64 78 74 L74 86 Q50 78 24 86 Z'],
      ['primary', 'M32 32 L30 14 L44 22 L52 10 L60 22 L74 14 L70 32 Z'],
      ['secondary','M70 46 L94 55 L74 64 Z'],
      ['white',   'M48 44 A11 11 0 1 0 70 44 A11 11 0 1 0 48 44 Z'],
      ['dark',    'M56 45 A5 5 0 1 0 66 45 A5 5 0 1 0 56 45 Z M45 36 L72 42 L72 46 L45 42 Z']
    ],
    lines: 'M24 94 C16 74 20 46 34 34 L72 34 C80 44 82 76 72 94 M32 32 L30 14 L44 22 L52 10 L60 22 L74 14 L70 32 Z M70 46 L94 55 L74 64'
  },
  gremlin: {
    label: 'Subway Lurker',
    sil: 'M12 52 C14 26 36 8 60 12 C78 14 90 30 88 52 L96 60 L82 66 C80 82 68 92 50 92 C30 92 18 82 16 66 L4 60 Z',
    layers: [
      ['primary', 'M12 52 C14 24 38 8 62 12 C80 15 90 30 88 52 Z'],
      ['secondary','M4 58 Q50 42 96 58 Q50 70 4 58 Z'],
      ['dark',    'M18 62 L82 62 C80 82 68 90 50 90 C32 90 20 82 18 62 Z'],
      ['white',   'M26 64 A10 10 0 1 0 46 64 A10 10 0 1 0 26 64 Z M54 64 A10 10 0 1 0 74 64 A10 10 0 1 0 54 64 Z'],
      ['dark',    'M33 65 A4 4 0 1 0 41 65 A4 4 0 1 0 33 65 Z M59 65 A4 4 0 1 0 67 65 A4 4 0 1 0 59 65 Z'],
      ['light',   'M40 72 C40 60 62 60 62 72 C62 84 40 84 40 72 Z']
    ],
    lines: 'M12 52 C14 24 38 8 62 12 C80 15 90 30 88 52 M4 58 Q50 42 96 58 Q50 70 4 58 Z M40 72 C40 60 62 60 62 72 C62 84 40 84 40 72 Z M26 28 Q50 22 76 30'
  },
  skullboss: {
    label: 'Crowned Skull',
    sil: 'M24 34 L20 10 L38 22 L50 8 L62 22 L80 10 L76 34 C86 42 88 64 74 74 L74 92 L26 92 L26 74 C12 64 14 42 24 34 Z',
    layers: [
      ['light',   'M22 36 C14 46 14 66 26 74 L26 92 L74 92 L74 74 C86 66 86 46 78 36 Z'],
      ['primary', 'M22 36 L18 10 L38 22 L50 8 L62 22 L82 10 L78 36 Z'],
      ['dark',    'M24 46 L46 52 L40 65 L24 60 Z M76 46 L54 52 L60 65 L76 60 Z M50 61 L44 72 L56 72 Z'],
      ['key',     'M31 54 A4.5 4.5 0 1 0 40 54 A4.5 4.5 0 1 0 31 54 Z M60 54 A4.5 4.5 0 1 0 69 54 A4.5 4.5 0 1 0 60 54 Z'],
      ['white',   'M30 78 L70 78 L70 89 L30 89 Z']
    ],
    lines: 'M22 36 L18 10 L38 22 L50 8 L62 22 L82 10 L78 36 Z M22 36 C14 46 14 66 26 74 L26 92 L74 92 L74 74 C86 66 86 46 78 36 M30 78 L70 78 M30 84 L70 84 M40 78 L40 89 M50 78 L50 89 M60 78 L60 89'
  },
  ratking: {
    label: 'Sewer Rat',
    sil: 'M10 34 A16 16 0 1 0 42 34 A16 16 0 1 0 10 34 Z M58 34 A16 16 0 1 0 90 34 A16 16 0 1 0 58 34 Z M20 44 C20 26 80 26 80 44 L92 66 L50 88 L8 66 Z',
    layers: [
      ['mid',     'M10 34 A16 16 0 1 0 42 34 A16 16 0 1 0 10 34 Z M58 34 A16 16 0 1 0 90 34 A16 16 0 1 0 58 34 Z'],
      ['secondary','M16 34 A10 10 0 1 0 36 34 A10 10 0 1 0 16 34 Z M64 34 A10 10 0 1 0 84 34 A10 10 0 1 0 64 34 Z'],
      ['light',   'M20 44 C20 26 80 26 80 44 L90 66 L50 88 L10 66 Z'],
      ['dark',    'M20 44 L48 48 L45 60 L22 57 Z M80 44 L52 48 L55 60 L78 57 Z M45 50 L55 50 L55 54 L45 54 Z'],
      ['key',     'M24 48 L34 49 L27 56 Z M56 49 L66 48 L59 56 Z'],
      ['primary', 'M42 74 A8 6 0 1 0 58 74 A8 6 0 1 0 42 74 Z']
    ],
    lines: 'M20 44 C20 26 80 26 80 44 L90 66 L50 88 L10 66 Z M34 66 Q50 74 68 64 M4 62 L24 64 M4 72 L24 70 M96 62 L76 64 M96 72 L76 70'
  }
};

const ICON_KEYS = Object.keys(ICON_DEFS);
const CHAR_KEYS = Object.keys(CHAR_DEFS);
const _iconCache = new Map();
const _charCache = new Map();

function getCachedIcon(id) {
  let c = _iconCache.get(id);
  if (c) return c;
  const def = ICON_DEFS[id] || ICON_DEFS.skull;
  c = {
    label: def.label,
    body: new Path2D(def.body),
    cut: def.cut ? new Path2D(def.cut) : null,
    accent: def.accent ? new Path2D(def.accent) : null
  };
  _iconCache.set(id, c);
  return c;
}

function getCachedChar(id) {
  let c = _charCache.get(id);
  if (c) return c;
  const def = CHAR_DEFS[id] || CHAR_DEFS.writer;
  c = {
    label: def.label,
    sil: new Path2D(def.sil),
    layers: def.layers.map(([slot, d]) => [slot, new Path2D(d)]),
    lines: new Path2D(def.lines)
  };
  _charCache.set(id, c);
  return c;
}

function charSlotColor(slot, pal) {
  switch (slot) {
    case 'primary':   return pal.top;
    case 'mid':       return pal.mid;
    case 'secondary': return pal.bot;
    case 'key':       return pal.keyline;
    case 'shadow':    return pal.shadow;
    case 'dark':      return pal.outline;
    case 'light':     return '#f4ead8';
    case 'white':     return '#ffffff';
    default:          return pal.top;
  }
}

/** Render a cached Path2D Street Icon in 'stencil' or 'badge' (3D/outlined) mode */
function drawCachedIcon(ctx, id, cx, cy, sz, mode, pal, rot = 0) {
  const ic = getCachedIcon(id);
  const s = sz / 100;
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.translate(-50, -50);

  if (mode === 'stencil') {
    ctx.fill(ic.body);
    if (ic.cut) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fill(ic.cut);
      ctx.restore();
    }
    if (ic.accent) ctx.fill(ic.accent);
  } else {
    // Bold 3D graffiti badge (keyline + drop shadow + outline + gradient fill + accent)
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (mode === 'piece') {
      ctx.strokeStyle = pal.keyline; ctx.lineWidth = 14; ctx.stroke(ic.body);
    }
    // Offset 3D shadow
    ctx.save(); ctx.translate(6, 7);
    ctx.fillStyle = pal.outline; ctx.strokeStyle = pal.outline; ctx.lineWidth = 8;
    ctx.fill(ic.body); ctx.stroke(ic.body);
    ctx.restore();
    // Main silhouette outline + gradient fill
    ctx.strokeStyle = pal.outline; ctx.lineWidth = 9; ctx.stroke(ic.body);
    const g = ctx.createLinearGradient(0, 10, 0, 90);
    g.addColorStop(0, pal.top); g.addColorStop(0.55, pal.mid); g.addColorStop(1, pal.bot);
    ctx.fillStyle = g; ctx.fill(ic.body);
    if (ic.cut) { ctx.fillStyle = pal.outline; ctx.fill(ic.cut); }
    if (ic.accent) { ctx.fillStyle = mode === 'piece' ? pal.keyline : '#ffffff'; ctx.fill(ic.accent); }
  }
  ctx.restore();
  return ic.label;
}

/** Render a cached Path2D Cartoon Character in 'piece', 'throwup', or 'stencil' style */
function drawCachedCharacter(ctx, id, cx, cy, sz, rot, flipX, pal, mode = 'piece') {
  const ch = getCachedChar(id);
  const s = sz / 100;
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  ctx.scale(flipX ? -s : s, s);
  ctx.translate(-50, -50);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (mode === 'stencil') {
    ctx.fill(ch.sil);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = 4.5;
    ctx.stroke(ch.lines);
    for (const [slot, path] of ch.layers) {
      if (slot === 'white' || slot === 'key') ctx.fill(path);
    }
    ctx.restore();
  } else {
    // 1) Neon keyline halo (on Full Pieces)
    if (mode === 'piece') {
      ctx.strokeStyle = pal.keyline;
      ctx.lineWidth = 14;
      ctx.stroke(ch.sil);
    }
    // 2) Chunky offset 3D drop shadow
    ctx.save();
    ctx.translate(flipX ? -5 : 5, 6);
    ctx.fillStyle = pal.outline;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 9;
    ctx.fill(ch.sil);
    ctx.stroke(ch.sil);
    ctx.restore();
    // 3) Thick black comic silhouette outline
    ctx.fillStyle = pal.outline;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 9;
    ctx.fill(ch.sil);
    ctx.stroke(ch.sil);
    // 4) Multi-layer palette-matched cartoon fills
    for (const [slot, path] of ch.layers) {
      ctx.fillStyle = charSlotColor(slot, pal);
      ctx.fill(path);
    }
    // 5) Crisp comic ink lines on top
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 3.2;
    ctx.stroke(ch.lines);
  }
  ctx.restore();
  return ch.label;
}

// ============================================================================
// 5. THE 5 GRAFFITI GENERATORS
// ============================================================================

// --- 5.1 HANDSTYLE TAG (quick street scrawl, chisel, fat-cap flare) ---
function drawHandstyle(g, w, h, word, pal, params, r, variant) {
  const scale = h / 160;
  const chars = word.toUpperCase().replace(/[^A-Z0-9!-]/g, '').split('');
  if (!chars.length) return;

  const color = r.pick(pal.tag);
  const sub = variant % 3; // 0: sharp street tag, 1: fat-cap flare, 2: chisel calligraphy
  const geo = resolveGeometry(params, r, 0.84, sub === 2 ? -22 : -14);
  const tilt = (r.next() - 0.5) * 0.14 * (0.4 + geo.bounce);

  const availW = w * 0.80;
  const charH = h * (sub === 1 ? 0.56 : 0.52);
  const layout = layoutWordLetters(chars, w, h, availW, charH, 0.78, geo, r);

  const baseRadius = Math.max(2.1, (sub === 1 ? 4.4 : sub === 2 ? 3.8 : 3.0) * scale * clamp(w / 320, 0.72, 1.25));
  const flareAmt = sub === 1 ? 0.65 + params.pressure * 0.55 : params.pressure * 0.35;
  const chiselAng = sub === 2 ? 0.62 : 0;

  g.save();
  g.translate(w * 0.5, h * 0.5);
  g.rotate(tilt);
  g.translate(-w * 0.5, -h * 0.5);

  // Flourish: Halo OR Crown above tag
  if (geo.flourish > 0.2 && r.chance(0.35 + geo.flourish * 0.55)) {
    const first = layout.items[0];
    if (r.chance(0.42)) {
      drawGraffitiCrown(g, first.cx, first.cy - first.chH * 0.58, 20 * scale, -0.18 + geo.shear * 0.3, color, color, null, true, r, scale, params);
    } else {
      const hx = w * 0.5 + r.range(-w * 0.10, w * 0.10);
      const hy = layout.baseY - charH * 0.04;
      const hrx = layout.totalW * r.range(0.18, 0.36), hry = charH * 0.11;
      const halo = [];
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.3;
        halo.push([hx + Math.cos(a) * hrx, hy + Math.sin(a) * hry]);
      }
      sprayStroke(g, halo, { color, radius: baseRadius * 0.72, softness: params.soft, pressure: params.pressure, drips: 0, flare: flareAmt * 0.5, chisel: chiselAng, alpha: 0.9, scale }, r);
    }
  }

  // Draw each letter's handstyle strokes with variable kerning, skew & swing
  for (const L of layout.items) {
    const glyph = HAND_GLYPHS[L.ch] || HAND_GLYPHS.X;
    const cos = Math.cos(L.rot), sin = Math.sin(L.rot);
    for (const stroke of glyph) {
      const pts = stroke.map(([px, py]) => {
        const lx = (px - 0.5) * L.cw * 1.12;
        const ly = (py - 0.5) * L.chH;
        const sx = lx + ly * L.shear;
        return [
          L.cx + sx * cos - ly * sin + r.range(-1.6, 1.6) * scale,
          L.cy + sx * sin + ly * cos + r.range(-1.6, 1.6) * scale
        ];
      });
      sprayStroke(g, pts, {
        color,
        radius: baseRadius,
        softness: params.soft,
        pressure: params.pressure,
        drips: params.drips,
        flare: flareAmt,
        chisel: chiselAng,
        alpha: 0.96,
        scale
      }, r);
    }
  }

  // Flourish: Sweeping underline (single, double-swish, or looped arrow tail)
  if (geo.flourish > 0.12 && r.chance(0.45 + geo.flourish * 0.5)) {
    const uy = layout.baseY + charH * 1.04;
    const ux0 = layout.startX - w * 0.03;
    const ux1 = layout.startX + layout.totalW + w * 0.05;
    const uPts = [
      [ux0, uy + r.range(-3, 5) * scale],
      [lerp(ux0, ux1, 0.35), uy - r.range(2, 8) * scale],
      [lerp(ux0, ux1, 0.72), uy + r.range(0, 6) * scale],
      [ux1, uy - r.range(3, 9) * scale]
    ];
    sprayStroke(g, uPts, { color, radius: baseRadius * 0.95, softness: params.soft, pressure: params.pressure, drips: params.drips * 0.6, flare: flareAmt * 0.85, chisel: chiselAng, alpha: 0.95, scale }, r);
    // Double-swish return underline
    if (geo.flourish > 0.55 && r.chance(0.5)) {
      const u2 = [[ux1 - 4 * scale, uy + 5 * scale], [lerp(ux0, ux1, 0.5), uy + 9 * scale], [ux0 + layout.totalW * 0.25, uy + 4 * scale]];
      sprayStroke(g, u2, { color, radius: baseRadius * 0.68, softness: params.soft, pressure: params.pressure, drips: 0, flare: flareAmt * 0.4, chisel: chiselAng, alpha: 0.88, scale }, r);
    }
    // Arrowhead at right end
    if (r.chance(0.5 + geo.flourish * 0.35)) {
      const tip = uPts[uPts.length - 1];
      const as = 10 * scale;
      sprayStroke(g, [[tip[0] - as * 1.2, tip[1] - as * 0.7], tip, [tip[0] - as * 0.9, tip[1] + as * 0.9]], { color, radius: baseRadius * 0.72, softness: params.soft, pressure: params.pressure, drips: 0, flare: 0.1, scale }, r);
    }
  }

  // Flourish: Quotes, star/asterisk, or three-dot flare
  if (geo.flourish > 0.25 && r.chance(0.35 + geo.flourish * 0.55)) {
    const kindF = r.int(0, 2);
    if (kindF === 0) {
      // Asterisk star
      const sx = layout.startX + layout.totalW + 8 * scale, sy = layout.baseY + charH * 0.18;
      const sr = 6.5 * scale;
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI + 0.2;
        sprayStroke(g, [[sx - Math.cos(a) * sr, sy - Math.sin(a) * sr], [sx + Math.cos(a) * sr, sy + Math.sin(a) * sr]], { color, radius: baseRadius * 0.55, softness: params.soft * 0.6, pressure: 0.3, drips: 0, flare: 0, scale }, r);
      }
    } else if (kindF === 1) {
      // Graffiti quotes framing both sides (“ ”)
      const qy = layout.baseY + charH * 0.12;
      for (const qx of [layout.startX - 9 * scale, layout.startX + layout.totalW + 7 * scale]) {
        for (const off of [0, 5.5 * scale]) {
          sprayStroke(g, [[qx + off, qy - 5 * scale], [qx + off - 2 * scale, qy + 6 * scale]], { color, radius: baseRadius * 0.65, softness: params.soft * 0.5, pressure: 0.2, drips: 0, flare: 0.1, scale }, r);
        }
      }
    } else {
      // Exclamation / 3-dot flourish
      const ex = layout.startX + layout.totalW + 10 * scale, ey = layout.baseY + charH * 0.45;
      for (let k = -1; k <= 1; k++) {
        sprayStroke(g, [[ex + k * 5 * scale, ey - 10 * scale + Math.abs(k) * 4 * scale], [ex + k * 5 * scale, ey - 9 * scale + Math.abs(k) * 4 * scale]], { color, radius: baseRadius * 0.9, softness: params.soft * 0.5, pressure: 0.2, drips: 0, flare: 0.2, scale }, r);
      }
    }
  }
  g.restore();
}

// --- 5.2 THROW-UP ("THROWIE": Bubble, Flame-Tip Dirty, Hollow / Dusty Fill) ---
function drawThrowUp(g, w, h, word, pal, params, r, variant) {
  const scale = h / 160;
  const chars = word.toUpperCase().replace(/[^A-Z0-9!]/g, '').slice(0, 7).split('');
  if (!chars.length) return;

  const sub = variant % 3; // 0: plump marshmallow bubble (ref #1), 1: flame-tip dirty (ref #2), 2: slanted hollow/dusty chrome (ref #3)
  const isHollow = sub === 2 && r.chance(0.55);
  const isFlame = sub === 1;
  const geo = resolveGeometry(params, r, 0.74, sub === 2 ? -14 : -4);

  const availW = w * 0.84;
  const charH = h * 0.66;
  const layout = layoutWordLetters(chars, w, h, availW, charH, 0.88, geo, r);
  const bulge = isFlame ? 1.24 : 1.38;

  const letters = layout.items.map(L => ({
    ...L,
    def: BAR_GLYPHS[L.ch] || BAR_GLYPHS.O,
    bulge
  }));

  // Helper: draw one letter's solid fat silhouette (round capsules + optional flame-tip whip!)
  function drawLetterSilhouette(ctx, L, extraR = 0, oxOff = 0, oyOff = 0) {
    ctx.save();
    ctx.translate(L.cx + oxOff, L.cy + oyOff);
    ctx.rotate(L.rot);
    ctx.transform(1, 0, L.shear, 1, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const [x0, y0, x1, y1, w0, w1] of L.def.bars) {
      const ax = (x0 - 0.5) * L.cw * 0.86, ay = (y0 - 0.5) * L.chH * 0.86;
      const bx = (x1 - 0.5) * L.cw * 0.86, by = (y1 - 0.5) * L.chH * 0.86;
      const thick = Math.max(w0, w1) * Math.min(L.cw, L.chH) * L.bulge + extraR * 2;
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      if (y0 > 0.65 || y1 > 0.65) {
        const lx = y0 > y1 ? ax : bx, ly = Math.max(ay, by);
        ctx.beginPath();
        ctx.arc(lx, ly + 2 * scale, thick * 0.54, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (isFlame) {
      const peakX = -L.cw * 0.16, peakY = -L.chH * 0.44;
      const rOff = extraR;
      ctx.beginPath();
      ctx.moveTo(peakX - L.cw * 0.24 - rOff, peakY + L.chH * 0.22);
      ctx.quadraticCurveTo(peakX - L.cw * 0.08, peakY - L.chH * 0.26 - rOff * 1.4, peakX + L.cw * 0.10 + rOff * 0.5, peakY - L.chH * 0.24 - rOff);
      ctx.quadraticCurveTo(peakX + L.cw * 0.06, peakY - L.chH * 0.02, peakX + L.cw * 0.28 + rOff, peakY + L.chH * 0.14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Shadow direction reacts to skew sign!
  const shSign = geo.skewDeg > 8 ? -1 : 1;
  const shDx = shSign * (isFlame ? 6.5 : 5.5) * scale;
  const shDy = (isFlame ? 7.5 : 6.5) * scale;
  const outW = (isFlame ? 4.8 : 4.2) * scale;

  // PASS 0: Subtle overspray halo behind the throw-up
  if (params.soft > 0.15) {
    sprayMist(g, w * 0.5, h * 0.52, layout.totalW * 0.56, charH * 0.56, pal.outline, 0.22 * params.soft, params.soft, r, scale);
  }

  // PASS 1: Solid stepped 3D drop shadow behind entire word
  g.save();
  g.fillStyle = pal.outline;
  g.strokeStyle = pal.outline;
  const shSteps = Math.max(3, Math.round(Math.hypot(shDx, shDy) / (1.8 * scale)));
  for (let s = shSteps; s >= 1; s--) {
    const k = s / shSteps;
    for (const L of letters) {
      drawLetterSilhouette(g, L, outW * 0.92, shDx * k, shDy * k);
    }
  }
  g.restore();

  // PASS 2: Each letter overlapping cleanly
  const tg = getScratch(_scratchB, w, h);
  const grad = tg.createLinearGradient(0, layout.baseY - charH * 0.1, 0, layout.baseY + charH * 1.05);
  grad.addColorStop(0, pal.top);
  grad.addColorStop(0.55, pal.mid);
  grad.addColorStop(1, pal.bot);

  for (const L of letters) {
    g.save();
    g.fillStyle = pal.outline;
    g.strokeStyle = pal.outline;
    drawLetterSilhouette(g, L, outW, 0, 0);
    g.restore();

    tg.clearRect(0, 0, w, h);
    tg.save();
    tg.fillStyle = isHollow ? rgba(pal.top, 0.16) : grad;
    tg.strokeStyle = isHollow ? rgba(pal.top, 0.16) : grad;
    drawLetterSilhouette(tg, L, 0, 0, 0);

    tg.globalCompositeOperation = 'source-atop';
    const sweepCount = isHollow ? 9 : 7;
    const ox = L.cx - L.cw * 0.5, oy = L.cy - L.chH * 0.5;
    for (let s = 0; s < sweepCount; s++) {
      const sy = oy + (s / sweepCount) * L.chH + r.range(-4, 4) * scale;
      tg.strokeStyle = s % 2 ? rgba(pal.top, isHollow ? 0.38 : 0.25 * params.pressure) : rgba(pal.bot, isHollow ? 0.26 : 0.22 * params.pressure);
      tg.lineWidth = r.range(5, 13) * scale;
      tg.beginPath();
      tg.moveTo(ox - 10, sy + r.range(-5, 5) * scale);
      tg.lineTo(ox + L.cw + 10, sy + r.range(-5, 5) * scale);
      tg.stroke();
    }
    if (params.soft > 0.1) {
      for (let k = 0; k < 24; k++) {
        tg.fillStyle = r.chance(0.5) ? rgba('#ffffff', 0.14 * params.soft) : rgba(pal.outline, 0.12 * params.soft);
        tg.fillRect(ox + r.next() * L.cw, oy + r.next() * L.chH, 2 * scale, 2 * scale);
      }
    }
    if (!isHollow) {
      tg.fillStyle = rgba('#ffffff', 0.45);
      tg.beginPath();
      tg.ellipse(L.cx - L.cw * 0.14, L.cy - L.chH * 0.26, L.cw * 0.12, L.chH * 0.055, -0.35, 0, Math.PI * 2);
      tg.fill();
    }
    tg.restore();
    g.drawImage(_scratchB, 0, 0);

    // Inner counter cuts, slits & tiny star (ref #1 & #2)
    g.save();
    g.translate(L.cx, L.cy);
    g.rotate(L.rot);
    g.transform(1, 0, L.shear, 1, 0, 0);
    g.strokeStyle = pal.outline;
    g.fillStyle = pal.outline;
    g.lineCap = 'round';
    for (const [kind, cx, cy, sz] of L.def.cuts) {
      const px = (cx - 0.5) * L.cw * 0.82;
      const py = (cy - 0.5) * L.chH * 0.82;
      const sPx = sz * Math.min(L.cw, L.chH);
      if (kind === 'line') {
        g.lineWidth = Math.max(2.2, 3.2 * scale);
        g.beginPath(); g.moveTo(px, py - sPx * 0.65); g.lineTo(px, py + sPx * 0.65); g.stroke();
      } else if (kind === 'dot') {
        g.beginPath(); g.ellipse(px, py, sPx * 0.55, sPx * 0.85, 0, 0, Math.PI * 2); g.fill();
      } else if (kind === 'star') {
        g.lineWidth = Math.max(1.8, 2.4 * scale);
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI;
          g.beginPath(); g.moveTo(px - Math.cos(a) * sPx, py - Math.sin(a) * sPx); g.lineTo(px + Math.cos(a) * sPx, py + Math.sin(a) * sPx); g.stroke();
        }
      }
    }
    g.restore();
  }

  // PASS 3: Drips + Throw-Up Flourishes (Crown, Halo, Splashes, Starbursts, Cached Character/Icon)
  const dripCount = Math.round(params.drips * 9);
  for (let i = 0; i < dripCount; i++) {
    const dx = layout.startX + r.range(0.05, 0.95) * layout.totalW;
    const dy = layout.baseY + charH * r.range(0.84, 0.96);
    const col = r.chance(0.55) ? pal.outline : pal.bot;
    drawDrip(g, dx, dy, col, r.range(10, 34) * scale * (0.5 + params.drips * 0.7), r.range(2.2, 4.2) * scale, 0.9, r);
  }
  const gMode = params.graphicMode || 'auto';
  if (gMode !== 'none' && w >= 180 && (gMode !== 'auto' || (geo.flourish > 0.35 && r.chance(0.52)))) {
    const side = r.chance(0.5) ? -1 : 1;
    const gx = side < 0 ? Math.max(charH * 0.34, layout.startX - 4 * scale) : Math.min(w - charH * 0.34, layout.startX + layout.totalW + 4 * scale);
    const gy = layout.baseY + charH * r.range(0.38, 0.62);
    const gsz = charH * 0.62;
    const useChar = gMode === 'char' || gMode === 'both' || (gMode === 'auto' && r.chance(0.6));
    if (useChar) {
      const cid = params.charPick === 'auto' ? r.pick(CHAR_KEYS) : params.charPick;
      drawCachedCharacter(g, cid, gx, gy, gsz, side * 0.12, side > 0, pal, 'throwup');
    } else {
      const iid = params.iconPick === 'auto' ? r.pick(ICON_KEYS) : params.iconPick;
      drawCachedIcon(g, iid, gx, gy, gsz * 0.82, 'throwup', pal, side * 0.14);
    }
  }
  if (geo.flourish > 0.2) {
    // Perched crown or halo over leading letter
    if (r.chance(geo.flourish * 0.58)) {
      const lead = letters[0];
      drawGraffitiCrown(g, lead.cx - lead.cw * 0.1, lead.cy - lead.chH * 0.56, 22 * scale, -0.22, pal.top, pal.outline, null, false, r, scale, params);
    }
    // Flanking splash droplets & jagged burst (ref #1 & #2)
    if (r.chance(0.35 + geo.flourish * 0.55)) {
      for (const side of [-1, 1]) {
        const sx = side < 0 ? layout.startX - 10 * scale : layout.startX + layout.totalW + 12 * scale;
        const sy = layout.baseY + charH * r.range(0.25, 0.72);
        g.save();
        if (isFlame && side < 0) {
          // Jagged burst star (ref #2)
          g.fillStyle = pal.outline;
          g.beginPath();
          for (let k = 0; k < 14; k++) {
            const a = (k / 14) * Math.PI * 2;
            const rad = (k % 2 ? 5 : 11.5) * scale;
            k ? g.lineTo(sx + Math.cos(a) * rad + 2 * scale, sy + Math.sin(a) * rad + 2 * scale) : g.moveTo(sx + Math.cos(a) * rad + 2 * scale, sy + Math.sin(a) * rad + 2 * scale);
          }
          g.closePath(); g.fill();
          g.fillStyle = pal.top; g.strokeStyle = pal.outline; g.lineWidth = 2 * scale;
          g.beginPath();
          for (let k = 0; k < 14; k++) {
            const a = (k / 14) * Math.PI * 2;
            const rad = (k % 2 ? 4.5 : 10.5) * scale;
            k ? g.lineTo(sx + Math.cos(a) * rad, sy + Math.sin(a) * rad) : g.moveTo(sx + Math.cos(a) * rad, sy + Math.sin(a) * rad);
          }
          g.closePath(); g.fill(); g.stroke();
        } else {
          // Dual bubble droplets
          for (let d = 0; d < (geo.flourish > 0.6 ? 2 : 1); d++) {
            const dx = sx + side * d * 7 * scale, dy = sy + d * 8 * scale, dr = (4.8 - d * 1.4) * scale;
            g.fillStyle = pal.outline; g.beginPath(); g.arc(dx + 2 * scale, dy + 2 * scale, dr + 1 * scale, 0, Math.PI * 2); g.fill();
            g.fillStyle = pal.top; g.beginPath(); g.arc(dx, dy, dr, 0, Math.PI * 2); g.fill();
            g.strokeStyle = pal.outline; g.lineWidth = 2 * scale; g.stroke();
          }
        }
        g.restore();
      }
    }
  }
}

// --- 5.3 FULL PIECE / WILDSTYLE BURNER (Multi-Layer Modular Burner System!) ---
const PIECE_BG_NAMES = ['Mist Cloud', 'Bubble Cloud', 'Starburst', 'Checker/Bars', 'Glow Band'];
const PIECE_3D_NAMES = ['Diagonal 3D', 'Striped 3D', 'Vanishing-Pt 3D', 'Rim-Glow 3D', 'Hatched 3D'];
const PIECE_FILL_NAMES = ['Spray Fade', 'Chrome Horizon', 'Marbled Bubbles', 'Candy Stripes', 'Halftone Dots', 'Electric Cracks'];

function drawFullPiece(g, w, h, word, pal, params, r, variant) {
  const scale = h / 160;
  const chars = word.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8).split('');
  if (!chars.length) return;

  const sub = variant % 3;
  // Pick each full-piece layer style independently (full combinatorial range!)
  const bgStyle   = params.pieceBg === 'auto'   ? r.int(0, 4) : Number(params.pieceBg);
  const d3Style   = params.piece3d === 'auto'   ? r.int(0, 4) : Number(params.piece3d);
  const fillStyle = params.pieceFill === 'auto' ? r.int(0, 5) : Number(params.pieceFill);

  const geo = resolveGeometry(params, r, sub === 0 ? 0.74 : 0.80, sub === 2 ? -18 : sub === 0 ? -12 : -5);
  const availW = w * 0.82;
  const charH = h * 0.60;
  const layout = layoutWordLetters(chars, w, h, availW, charH, 0.86, geo, r);

  // Pick graphic accent (character / icon) BEFORE Pass 1 using an independent sub-RNG
  // so the exact same character, icon & placement appear across all PSX resolutions!
  const rGfx = new Rng(r.s ^ 0x9e3779b9);
  const gMode = params.graphicMode || 'auto';
  const wantChar = gMode === 'char' || gMode === 'both' || (gMode === 'auto' && w >= 180 && geo.flourish > 0.25 && rGfx.chance(0.55));
  const wantIcon = gMode === 'icon' || gMode === 'both' || (gMode === 'auto' && !wantChar && w >= 180 && geo.flourish > 0.35 && rGfx.chance(0.45));
  const placePref = params.graphicPlace === 'auto' ? (rGfx.chance(0.52) ? 'peek' : 'side') : params.graphicPlace;
  const chosenChar = wantChar ? (params.charPick === 'auto' ? rGfx.pick(CHAR_KEYS) : params.charPick) : null;
  const chosenIcon = wantIcon ? (params.iconPick === 'auto' ? rGfx.pick(ICON_KEYS) : params.iconPick) : null;
  const sideDir = rGfx.chance(0.5) ? -1 : 1;
  const peekXFrac = rGfx.range(0.36, 0.64);
  const peekRot = rGfx.range(-0.10, 0.10);
  const peekFlip = rGfx.chance(0.5);
  const iconYFrac = rGfx.range(0.35, 0.65);

  // When a character peeks over the top (Ref #6), nudge letters slightly lower so eyes & face clear the top edge!
  const peekShiftY = (chosenChar && placePref === 'peek') ? h * 0.09 : 0;
  if (peekShiftY) {
    for (const L of layout.items) L.cy += peekShiftY;
    layout.baseY += peekShiftY;
  }

  // Precompute structural bars (with optional wildstyle kink/elbow bends!), arrows, bridges & floating shards
  const allBars = [];
  const allArrows = [];
  const allShards = [];
  const flourishTags = [];
  const kinkAmt = sub === 0 ? 0.85 : sub === 2 ? 0.45 : 0.15;

  for (const L of layout.items) {
    const def = BAR_GLYPHS[L.ch] || BAR_GLYPHS.X;
    const cos = Math.cos(L.rot), sin = Math.sin(L.rot);

    const xf = (px, py) => {
      const lx = (px - 0.5) * L.cw * 0.92;
      const ly = (py - 0.5) * L.chH * 0.92;
      const sx = lx + ly * L.shear;
      return [L.cx + sx * cos - ly * sin, L.cy + sx * sin + ly * cos];
    };

    const thickBase = Math.min(L.cw, L.chH) * (sub === 0 ? 0.70 : sub === 1 ? 0.88 : 0.78);
    for (const [x0, y0, x1, y1, w0, w1] of def.bars) {
      const p0 = xf(x0, y0), p1 = xf(x1, y1);
      const qs = barPolys(p0[0], p0[1], p1[0], p1[1], w0 * thickBase, w1 * thickBase, sub === 0 ? 0.22 : 0.12, kinkAmt, r);
      for (const q of qs) allBars.push({ poly: q, letterIdx: L.i });
    }

    // Wildstyle Arrows (scaled by flourish density — straight, double-barbed, or kickers!)
    const edgeLetter = L.i === 0 || L.i === layout.items.length - 1;
    if (geo.flourish > 0.18 && (edgeLetter ? r.chance(0.45 + geo.flourish * 0.55) : r.chance(geo.flourish * 0.42))) {
      const dir = L.i === 0 ? -1 : L.i === layout.items.length - 1 ? 1 : (r.chance(0.5) ? -1 : 1);
      const vSign = r.chance(0.5) ? -1 : 1;
      const ax = L.cx + dir * L.cw * 0.38;
      const ay = L.cy + vSign * L.chH * r.range(0.24, 0.44);
      const alen = L.cw * r.range(0.32, 0.62) * (0.7 + geo.flourish * 0.45);
      const aang = (dir < 0 ? Math.PI : 0) + vSign * r.range(0.05, 0.55);
      const tx = ax + Math.cos(aang) * alen, ty = ay + Math.sin(aang) * alen;
      const nx = -Math.sin(aang), ny = Math.cos(aang);
      const headW = (8 + geo.flourish * 3.5) * scale, shaftW = 4.6 * scale;
      // Optional elbow-bent arrow shaft!
      const qs = barPolys(ax, ay, tx - Math.cos(aang) * headW, ty - Math.sin(aang) * headW, shaftW, shaftW * 0.72, 0, geo.flourish * 0.9, r);
      for (const q of qs) allBars.push({ poly: q, letterIdx: L.i });
      allArrows.push([
        [tx, ty],
        [tx - Math.cos(aang) * headW * 1.65 + nx * headW, ty - Math.sin(aang) * headW * 1.65 + ny * headW],
        [tx - Math.cos(aang) * headW * 1.15, ty - Math.sin(aang) * headW * 1.15],
        [tx - Math.cos(aang) * headW * 1.65 - nx * headW, ty - Math.sin(aang) * headW * 1.65 - ny * headW]
      ]);
      if (!flourishTags.includes('Arrows')) flourishTags.push('Arrows');
    }
  }

  // Wildstyle Flourish: Sweeping Under-Bar / Over-Bar Connector Bridge linking start to end
  if (geo.flourish > 0.35 && r.chance(geo.flourish * 0.55)) {
    const topBridge = r.chance(0.35);
    const first = layout.items[0], last = layout.items[layout.items.length - 1];
    const by = topBridge ? layout.baseY - 4 * scale : layout.baseY + charH + 4 * scale;
    const mx = (first.cx + last.cx) * 0.5;
    const my = by + (topBridge ? -8 : 8) * scale;
    allBars.push({ poly: barQuad(first.cx - first.cw * 0.42, by, mx, my, 5.5 * scale, 3.8 * scale, 0.1), letterIdx: -1 });
    allBars.push({ poly: barQuad(mx, my, last.cx + last.cw * 0.42, by, 3.8 * scale, 5.5 * scale, 0.1), letterIdx: -1 });
    flourishTags.push('Bridge');
  }

  // Wildstyle Flourish: Floating Angular Shards / Chips orbiting outer corners
  if (geo.flourish > 0.3 && r.chance(0.35 + geo.flourish * 0.6)) {
    const shardN = Math.max(2, Math.round(geo.flourish * 6));
    for (let i = 0; i < shardN; i++) {
      const side = i % 2 ? 1 : -1;
      const sx = w * 0.5 + side * layout.totalW * r.range(0.34, 0.56);
      const sy = layout.baseY + charH * r.range(-0.08, 1.05);
      const sa = r.range(0, Math.PI), sl = r.range(7, 15) * scale, sw = r.range(3.5, 6.5) * scale;
      allShards.push(barQuad(sx - Math.cos(sa) * sl * 0.5, sy - Math.sin(sa) * sl * 0.5, sx + Math.cos(sa) * sl * 0.5, sy + Math.sin(sa) * sl * 0.5, sw, sw * 0.55, 0));
    }
    flourishTags.push('Shards');
  }

  function tracePoly(ctx, poly, ox = 0, oy = 0) {
    ctx.beginPath();
    ctx.moveTo(poly[0][0] + ox, poly[0][1] + oy);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0] + ox, poly[i][1] + oy);
    ctx.closePath();
  }

  const allShapes = [...allBars.map(b => b.poly), ...allArrows, ...allShards];

  // ==========================================================================
  // PASS 1: FULL PIECE BACKDROP / FORCEFIELD LAYER (5 distinct styles!)
  // ==========================================================================
  const auraAlpha = 0.50 + params.soft * 0.36;
  if (bgStyle === 0) {
    // 0: Aerosol Mist Cloud (ref #7 electric mint halo)
    for (let i = 0; i < 9; i++) {
      const ax = layout.startX + (i / 8) * layout.totalW + r.range(-10, 10) * scale;
      const ay = layout.baseY + charH * 0.5 + r.range(-charH * 0.22, charH * 0.22);
      sprayMist(g, ax, ay, layout.unitW * 0.72, charH * 0.50, pal.keyline, auraAlpha * 0.46, params.soft, r, scale);
    }
  } else if (bgStyle === 1) {
    // 1: Chunky Scalloped Bubble Puddle Cloud (outlined cartoon cloud behind burner!)
    const bubbles = [];
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const bx = layout.startX + t * layout.totalW + r.range(-12, 12) * scale;
      const by = layout.baseY + charH * r.range(0.18, 0.86);
      const br = charH * r.range(0.24, 0.42);
      bubbles.push([bx, by, br]);
    }
    g.save();
    g.fillStyle = pal.outline;
    for (const [bx, by, br] of bubbles) { g.beginPath(); g.arc(bx, by, br + 3.5 * scale, 0, Math.PI * 2); g.fill(); }
    const bgG = g.createLinearGradient(0, layout.baseY, 0, layout.baseY + charH);
    bgG.addColorStop(0, pal.keyline);
    bgG.addColorStop(1, mixHex(pal.keyline, pal.shadow, 0.45));
    g.fillStyle = bgG;
    for (const [bx, by, br] of bubbles) { g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill(); }
    // Cloud inner highlight rims
    g.strokeStyle = rgba('#ffffff', 0.42); g.lineWidth = 2 * scale;
    for (let i = 0; i < bubbles.length; i += 2) {
      const [bx, by, br] = bubbles[i];
      g.beginPath(); g.arc(bx, by, br * 0.78, Math.PI * 1.1, Math.PI * 1.65); g.stroke();
    }
    g.restore();
  } else if (bgStyle === 2) {
    // 2: Starburst & Paint Splatters
    g.save();
    const cx = w * 0.5, cy = h * 0.52;
    const rays = 20;
    g.fillStyle = pal.keyline;
    g.strokeStyle = pal.outline; g.lineWidth = 2.5 * scale;
    g.beginPath();
    for (let i = 0; i < rays * 2; i++) {
      const a = (i / (rays * 2)) * Math.PI * 2;
      const rx = (i % 2 ? layout.totalW * 0.36 : layout.totalW * r.range(0.54, 0.66));
      const ry = (i % 2 ? charH * 0.34 : charH * r.range(0.58, 0.78));
      const px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath(); g.fill(); g.stroke();
    // Big outer paint splatters
    for (let i = 0; i < 16; i++) {
      const sx = cx + (r.next() - 0.5) * layout.totalW * 1.25;
      const sy = cy + (r.next() - 0.5) * charH * 1.35;
      g.fillStyle = i % 2 ? pal.keyline : pal.top;
      g.beginPath(); g.arc(sx, sy, r.range(2.2, 6.5) * scale, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  } else if (bgStyle === 3) {
    // 3: Tilted Checkerboard & Speed Bars (ref #6 subway mural energy!)
    g.save();
    g.translate(w * 0.5, h * 0.52);
    g.rotate(geo.shear * 0.25 + r.range(-0.08, 0.08));
    const bw = layout.totalW * 1.04, bh = charH * 0.82;
    const cell = Math.max(9, Math.round(16 * scale));
    const cols = Math.ceil(bw / cell), rows = Math.ceil(bh / cell);
    for (let ry = 0; ry < rows; ry++) {
      for (let rx = 0; rx < cols; rx++) {
        if ((rx + ry) % 2 === 0 && r.chance(0.84)) {
          g.fillStyle = (rx + ry) % 4 === 0 ? pal.keyline : pal.outline;
          g.globalAlpha = 0.78;
          g.fillRect(-bw * 0.5 + rx * cell, -bh * 0.5 + ry * cell, cell - 1, cell - 1);
        }
      }
    }
    g.restore();
  } else {
    // 4: Electric Horizontal Glow Band / Speed Streak
    const gy = layout.baseY + charH * 0.5;
    const gh = charH * 0.62;
    const gBand = g.createLinearGradient(0, gy - gh * 0.5, 0, gy + gh * 0.5);
    gBand.addColorStop(0, rgba(pal.keyline, 0));
    gBand.addColorStop(0.3, rgba(pal.keyline, 0.62));
    gBand.addColorStop(0.5, rgba('#ffffff', 0.55));
    gBand.addColorStop(0.7, rgba(pal.keyline, 0.62));
    gBand.addColorStop(1, rgba(pal.keyline, 0));
    g.save();
    g.fillStyle = gBand;
    g.fillRect(layout.startX - 18 * scale, gy - gh * 0.5, layout.totalW + 36 * scale, gh);
    sprayMist(g, w * 0.5, gy, layout.totalW * 0.55, gh * 0.45, pal.keyline, 0.35, params.soft, r, scale);
    g.restore();
  }

  // ==========================================================================
  // PASS 1.5: OPTIONAL PEEKING CARTOON CHARACTER BEHIND UPPER LETTERS (Ref #6!)
  // ==========================================================================
  if (chosenChar && placePref === 'peek') {
    const psz = Math.min(h * 0.62, charH * 0.94);
    const px = w * peekXFrac;
    const py = Math.max(psz * 0.44, layout.baseY - charH * 0.04);
    const lbl = drawCachedCharacter(g, chosenChar, px, py, psz, peekRot, peekFlip, pal, 'piece');
    flourishTags.push(lbl);
  }

  // ==========================================================================
  // PASS 2 & 3: OUTER KEYLINE + 3D EXTRUSION BLOCK (5 distinct 3D styles!)
  // ==========================================================================
  const extSign = geo.skewDeg > 10 ? -1 : (r.chance(0.45) ? -1 : 1);
  const extDx = extSign * r.range(7, 13) * scale;
  const extDy = r.range(10, 17) * scale;
  const vpX = w * 0.5 + r.range(-w * 0.14, w * 0.14);
  const vpY = h * 1.55; // Vanishing point below piece

  function offsetFor(poly, k) {
    if (d3Style === 2) {
      // Vanishing-point 3D: pull every polygon toward (vpX, vpY)!
      let px = 0, py = 0;
      for (const pt of poly) { px += pt[0]; py += pt[1]; }
      px /= poly.length; py /= poly.length;
      const vx = vpX - px, vy = vpY - py;
      const dist = Math.hypot(vx, vy) || 1;
      const pull = 16 * scale * k;
      return [(vx / dist) * pull, (vy / dist) * pull];
    }
    return [extDx * k, extDy * k];
  }

  // Outer Forcefield Keyline wrapping piece + 3D
  g.save();
  g.strokeStyle = pal.keyline;
  g.lineJoin = 'round';
  g.lineWidth = (bgStyle === 1 ? 8 : 11) * scale;
  for (const p of allShapes) {
    const [ox, oy] = offsetFor(p, 1);
    tracePoly(g, p, ox, oy); g.stroke();
    tracePoly(g, p); g.stroke();
  }
  g.restore();

  // Extruded 3D Block
  const extSteps = Math.max(6, Math.round(Math.hypot(extDx, extDy) / (1.5 * scale)));
  g.save();
  g.lineJoin = 'round';
  for (let s = extSteps; s >= 1; s--) {
    const k = s / extSteps;
    g.strokeStyle = (d3Style === 3 && s === extSteps) ? pal.keyline : pal.outline;
    g.lineWidth = 5.5 * scale;
    for (const p of allShapes) {
      const [ox, oy] = offsetFor(p, k);
      tracePoly(g, p, ox, oy); g.stroke();
    }
    let col3d;
    if (d3Style === 1) {
      // Striped / Ribbed 3D (ref #6)
      col3d = s % 3 === 0 ? mixHex(pal.shadow, pal.keyline, 0.48) : mixHex(pal.shadow, '#000000', k * 0.45);
    } else if (d3Style === 3) {
      // Rim-Glow Step 3D
      col3d = k > 0.72 ? mixHex(pal.shadow, pal.bot, 0.45) : mixHex(pal.shadow, '#000000', 0.35);
    } else if (d3Style === 4) {
      // Cross-Hatched Dark 3D
      col3d = s % 2 === 0 ? mixHex(pal.shadow, '#101014', 0.65) : mixHex(pal.shadow, '#3a3c48', 0.25);
    } else {
      // Smooth shaded 3D (Diagonal or Vanishing Point)
      col3d = mixHex(pal.shadow, '#000000', k * 0.5);
    }
    g.fillStyle = col3d;
    for (const p of allShapes) {
      const [ox, oy] = offsetFor(p, k);
      tracePoly(g, p, ox, oy); g.fill();
    }
  }
  g.restore();

  // ==========================================================================
  // PASS 4: INTERIOR FILL FX (6 distinct burner fill styles!)
  // ==========================================================================
  const tg = getScratch(_scratchB, w, h);
  const fillGrad = tg.createLinearGradient(layout.startX, layout.baseY, layout.startX + (sub === 0 ? layout.totalW * 0.45 : 0), layout.baseY + charH);
  fillGrad.addColorStop(0, pal.top);
  fillGrad.addColorStop(0.5, pal.mid);
  fillGrad.addColorStop(1, pal.bot);
  tg.fillStyle = fillGrad;
  for (const p of allShapes) { tracePoly(tg, p); tg.fill(); }

  tg.save();
  tg.globalCompositeOperation = 'source-atop';

  if (fillStyle === 0) {
    // 0: Smooth Spray Fade + luminous horizon band
    const bandY = layout.baseY + charH * r.range(0.35, 0.60);
    const bandG = tg.createLinearGradient(0, bandY - 16 * scale, 0, bandY + 18 * scale);
    bandG.addColorStop(0, rgba(pal.top, 0));
    bandG.addColorStop(0.5, rgba('#ffffff', 0.45));
    bandG.addColorStop(1, rgba(pal.bot, 0));
    tg.fillStyle = bandG;
    tg.fillRect(0, bandY - 18 * scale, w, 36 * scale);
  } else if (fillStyle === 1) {
    // 1: Iconic Subway Chrome Horizon Reflection!
    const hzY = layout.baseY + charH * r.range(0.46, 0.58);
    const skyG = tg.createLinearGradient(0, layout.baseY, 0, hzY);
    skyG.addColorStop(0, '#ffffff');
    skyG.addColorStop(0.55, mixHex('#dff6ff', pal.top, 0.35));
    skyG.addColorStop(1, '#ffffff');
    tg.fillStyle = skyG;
    tg.fillRect(0, 0, w, hzY);
    const gndG = tg.createLinearGradient(0, hzY, 0, layout.baseY + charH);
    gndG.addColorStop(0, mixHex(pal.shadow, '#1a1e28', 0.5));
    gndG.addColorStop(0.4, pal.mid);
    gndG.addColorStop(1, '#eef2f8');
    tg.fillStyle = gndG;
    tg.fillRect(0, hzY, w, h - hzY);
    // Wavy chrome horizon squiggle line
    tg.strokeStyle = pal.outline; tg.lineWidth = 2.4 * scale;
    tg.beginPath();
    for (let x = 0; x <= w; x += 12 * scale) {
      const y = hzY + Math.sin(x * 0.06 + r.range(-0.2, 0.2)) * 4.5 * scale;
      x === 0 ? tg.moveTo(x, y) : tg.lineTo(x, y);
    }
    tg.stroke();
  } else if (fillStyle === 2) {
    // 2: Marbled Bubbles & Translucent Splatters (ref #6)
    for (let i = 0; i < 40; i++) {
      const bx = layout.startX + r.next() * layout.totalW;
      const by = layout.baseY + r.next() * charH;
      const br = r.range(2.5, 11) * scale;
      tg.fillStyle = i % 3 === 0 ? rgba('#ffffff', 0.38) : i % 2 ? rgba(pal.top, 0.55) : rgba(pal.bot, 0.48);
      tg.beginPath(); tg.arc(bx, by, br, 0, Math.PI * 2); tg.fill();
      if (i % 4 === 0) {
        tg.strokeStyle = rgba('#ffffff', 0.55); tg.lineWidth = 1.2 * scale;
        tg.beginPath(); tg.arc(bx, by, br * 0.72, Math.PI * 1.1, Math.PI * 1.6); tg.stroke();
      }
    }
  } else if (fillStyle === 3) {
    // 3: Candy Diagonal Stripes / Zebra Sweeps
    tg.strokeStyle = rgba('#ffffff', 0.34);
    tg.lineWidth = 7 * scale;
    for (let x = -h; x < w + h; x += 18 * scale) {
      tg.beginPath(); tg.moveTo(x, 0); tg.lineTo(x + h * 0.65, h); tg.stroke();
    }
    tg.strokeStyle = rgba(pal.shadow, 0.28);
    tg.lineWidth = 3.5 * scale;
    for (let x = -h + 9 * scale; x < w + h; x += 18 * scale) {
      tg.beginPath(); tg.moveTo(x, 0); tg.lineTo(x + h * 0.65, h); tg.stroke();
    }
  } else if (fillStyle === 4) {
    // 4: Halftone / Polka Graphic Spray Dots
    const step = Math.max(6, Math.round(9 * scale));
    for (let y = layout.baseY; y < layout.baseY + charH; y += step) {
      const t = (y - layout.baseY) / charH;
      const rad = (1.2 + t * 3.0) * scale;
      tg.fillStyle = t > 0.5 ? rgba(pal.shadow, 0.42) : rgba('#ffffff', 0.38);
      for (let x = layout.startX + ((Math.round(y / step) % 2) * step * 0.5); x < layout.startX + layout.totalW; x += step) {
        tg.beginPath(); tg.arc(x, y, rad, 0, Math.PI * 2); tg.fill();
      }
    }
  } else {
    // 5: Electric Cracks & Jagged Lightning Veins
    for (let i = 0; i < 12; i++) {
      let vx = layout.startX + r.next() * layout.totalW, vy = layout.baseY + r.next() * charH * 0.4;
      const pts = [[vx, vy]];
      for (let k = 0; k < 5; k++) { vx += r.range(-14, 14) * scale; vy += r.range(6, 16) * scale; pts.push([vx, vy]); }
      tg.strokeStyle = rgba(pal.outline, 0.62); tg.lineWidth = 2.4 * scale;
      tg.beginPath(); pts.forEach(([x, y], j) => j ? tg.lineTo(x, y) : tg.moveTo(x, y)); tg.stroke();
      tg.strokeStyle = rgba('#ffffff', 0.72); tg.lineWidth = 1.1 * scale;
      tg.beginPath(); pts.forEach(([x, y], j) => j ? tg.lineTo(x - 1.2 * scale, y - 1 * scale) : tg.moveTo(x - 1.2 * scale, y - 1 * scale)); tg.stroke();
    }
  }

  // Subtle uneven spray dust over every fill
  if (params.pressure > 0.1) {
    for (let i = 0; i < 55; i++) {
      tg.fillStyle = r.chance(0.5) ? rgba('#ffffff', 0.15 * params.pressure) : rgba(pal.outline, 0.13 * params.pressure);
      tg.fillRect(layout.startX + r.next() * layout.totalW, layout.baseY + r.next() * charH, 2.2 * scale, 2.2 * scale);
    }
  }
  tg.restore();

  // Heavy black outer outline behind the fill
  g.save();
  g.strokeStyle = pal.outline;
  g.lineWidth = 6.2 * scale;
  g.lineJoin = 'round';
  for (const p of allShapes) { tracePoly(g, p); g.stroke(); }
  g.restore();

  // Composite rich fill onto wall
  g.drawImage(_scratchB, 0, 0);

  // ==========================================================================
  // PASS 5: INTERLOCKING BAR OUTLINES + OPTIONAL INNER INLINE + WHITE SHINES
  // ==========================================================================
  const useInline = r.chance(0.55);
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const p of allShapes) {
    g.strokeStyle = pal.outline;
    g.lineWidth = 2.4 * scale;
    tracePoly(g, p);
    g.stroke();

    // Bright top-left highlight edge along each bar
    g.strokeStyle = rgba('#ffffff', useInline ? 0.90 : 0.76);
    g.lineWidth = (useInline ? 2.0 : 1.5) * scale;
    g.beginPath();
    g.moveTo(lerp(p[0][0], p[2][0], 0.17), lerp(p[0][1], p[2][1], 0.17));
    g.lineTo(lerp(p[1][0], p[3][0], 0.17), lerp(p[1][1], p[3][1], 0.17));
    g.stroke();
  }
  g.restore();

  // ==========================================================================
  // PASS 6: FLOURISHES (Side Character/Icon, Crown, Star Glints, Drips, Crew Tag)
  // ==========================================================================
  if (chosenChar && placePref === 'side') {
    const sx = sideDir < 0 ? Math.max(h * 0.26, layout.startX - 4 * scale) : Math.min(w - h * 0.26, layout.startX + layout.totalW + 4 * scale);
    const sy = layout.baseY + charH * 0.44;
    const ssz = Math.min(h * 0.64, charH * 0.92);
    const lbl = drawCachedCharacter(g, chosenChar, sx, sy, ssz, sideDir * 0.10, sideDir > 0, pal, 'piece');
    flourishTags.push(lbl);
  }
  if (chosenIcon) {
    const iside = chosenChar && placePref === 'side' ? -sideDir : sideDir;
    const ix = iside < 0 ? Math.max(h * 0.20, layout.startX - 6 * scale) : Math.min(w - h * 0.20, layout.startX + layout.totalW + 6 * scale);
    const iy = layout.baseY + charH * iconYFrac;
    const isz = Math.min(h * 0.44, charH * 0.64);
    const ilbl = drawCachedIcon(g, chosenIcon, ix, iy, isz, 'piece', pal, iside * 0.16);
    flourishTags.push(ilbl);
  }

  if (geo.flourish > 0.35 && r.chance(geo.flourish * 0.55)) {
    const lead = layout.items[0];
    drawGraffitiCrown(g, lead.cx - lead.cw * 0.12, lead.cy - lead.chH * 0.56, 22 * scale, -0.24 + geo.shear * 0.25, pal.top, pal.outline, pal.keyline, false, r, scale, params);
    flourishTags.push('Crown');
  }

  // 4-point star glints
  const glintN = Math.round(2 + geo.flourish * 7);
  g.save();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2.0 * scale;
  for (let i = 0; i < glintN; i++) {
    const sx = layout.startX + r.range(0.05, 0.95) * layout.totalW;
    const sy = layout.baseY + r.range(0.05, 0.55) * charH;
    const sr = r.range(4, 9.5) * scale;
    g.beginPath();
    g.moveTo(sx - sr, sy); g.lineTo(sx + sr, sy);
    g.moveTo(sx, sy - sr); g.lineTo(sx, sy + sr);
    g.stroke();
  }
  g.restore();

  // Gravity drips
  const dripCount = Math.round(params.drips * 8);
  for (let i = 0; i < dripCount; i++) {
    const dx = layout.startX + r.range(0.04, 0.96) * layout.totalW;
    const dy = layout.baseY + charH * r.range(0.78, 0.98);
    drawDrip(g, dx, dy, r.chance(0.5) ? pal.keyline : pal.bot, r.range(10, 32) * scale * (0.5 + params.drips * 0.7), r.range(2.0, 3.6) * scale, 0.88, r);
  }

  // Small corner crew stamp + year (e.g. "KVR 98") when flourishes are high
  if (geo.flourish > 0.5 && w >= 240 && r.chance(geo.flourish * 0.65)) {
    const crew = r.pick(CREWS) + ' ' + r.int(84, 99);
    g.save();
    g.font = `900 ${Math.round(11 * scale)}px Impact, sans-serif`;
    g.textAlign = 'right';
    g.textBaseline = 'bottom';
    const cx = w - 10 * scale, cy = h - 7 * scale;
    g.strokeStyle = pal.outline; g.lineWidth = 3.2 * scale;
    g.strokeText(crew, cx, cy);
    g.fillStyle = pal.keyline;
    g.fillText(crew, cx, cy);
    g.restore();
    flourishTags.push(crew);
  }

  return `${PIECE_BG_NAMES[bgStyle]} · ${PIECE_3D_NAMES[d3Style]} · ${PIECE_FILL_NAMES[fillStyle]} · skew ${Math.round(geo.skewDeg)}°${flourishTags.length ? ' · ' + flourishTags.join('+') : ''}`;
}

// --- 5.4 STENCIL (cardboard mask overspray, bridge gaps, cached SVG Path2D icons & characters!) ---
function drawStencil(g, w, h, word, pal, params, r, variant) {
  const scale = h / 160;
  const sub = variant % 3; // 0: Icon/Char + Motto, 1: 2-Color Misaligned Stencil, 2: Wide Stencil Text Block
  const useCharStencil = params.graphicMode === 'char' || (params.graphicMode === 'auto' && r.chance(0.40));
  const motif = useCharStencil
    ? (params.charPick === 'auto' ? r.pick(CHAR_KEYS) : params.charPick)
    : (params.iconPick === 'auto' ? r.pick(ICON_KEYS) : params.iconPick);
  const ink1 = r.chance(0.55) ? '#141519' : pal.tag[0];
  const ink2 = pal.top;
  const text = word.toUpperCase();

  const stampStencilGraphic = (tg, cx, cy, sz) => {
    if (params.graphicMode === 'none') return;
    if (useCharStencil) drawCachedCharacter(tg, motif, cx, cy, sz, 0, false, pal, 'stencil');
    else drawCachedIcon(tg, motif, cx, cy, sz, 'stencil', pal, 0);
  };

  // Cardboard frame bounds (for authentic rectangular overspray mist!)
  const fx = w * 0.10, fy = h * 0.12, fw = w * 0.80, fh = h * 0.76;

  // PASS 1: Subtle rectangular cardboard edge overspray mist
  if (params.soft > 0.1) {
    const oversprayA = 0.14 + params.soft * 0.22;
    sprayMist(g, fx, fy + fh * 0.5, 10 * scale, fh * 0.52, ink1, oversprayA, params.soft, r, scale);
    sprayMist(g, fx + fw, fy + fh * 0.5, 10 * scale, fh * 0.52, ink1, oversprayA, params.soft, r, scale);
    sprayMist(g, fx + fw * 0.5, fy, fw * 0.52, 8 * scale, ink1, oversprayA, params.soft, r, scale);
    sprayMist(g, fx + fw * 0.5, fy + fh, fw * 0.52, 8 * scale, ink1, oversprayA, params.soft, r, scale);
  }

  // Helper to paint a stencil mask layer with authentic uneven aerosol fill + stencil bridges
  function renderStencilLayer(color, offX, offY, drawFn) {
    const tg = getScratch(_scratchB, w, h);
    tg.fillStyle = color;
    tg.strokeStyle = color;
    tg.save();
    tg.translate(offX, offY);
    drawFn(tg);
    tg.restore();

    // Uneven aerosol pass mottling inside the stencil cutout
    tg.save();
    tg.globalCompositeOperation = 'destination-out';
    const blotches = Math.floor(14 + params.pressure * 28);
    for (let i = 0; i < blotches; i++) {
      const bx = fx + r.next() * fw, by = fy + r.next() * fh;
      const br = r.range(4, 18) * scale;
      tg.fillStyle = `rgba(0,0,0,${r.range(0.06, 0.26 * params.pressure)})`;
      tg.beginPath(); tg.arc(bx, by, br, 0, Math.PI * 2); tg.fill();
    }
    tg.restore();
    g.drawImage(_scratchB, 0, 0);
  }

  // Stencil text helper with real vertical bridge gaps cut through counters
  function drawStencilText(tg, str, cx, cy, maxW, fontSize) {
    tg.font = `900 ${Math.round(fontSize)}px Impact, "Arial Black", sans-serif`;
    tg.textAlign = 'center';
    tg.textBaseline = 'middle';
    tg.fillText(str, cx, cy, maxW);
    const meas = Math.min(maxW, tg.measureText(str).width);
    const step = meas / Math.max(1, str.length);
    tg.save();
    tg.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < str.length; i++) {
      const lx = cx - meas * 0.5 + (i + 0.5) * step;
      if ('ABDOQPR04689'.includes(str[i])) {
        tg.fillRect(lx - 1.2 * scale, cy - fontSize * 0.56, 2.4 * scale, fontSize * 1.12);
      }
    }
    tg.restore();
  }

  // Optional accent shadow/misaligned registration layer (sub === 1)
  if (sub === 1) {
    const shX = r.range(-3.5, 3.5) * scale, shY = r.range(-2.5, 3.5) * scale;
    renderStencilLayer(ink2, shX, shY, (tg) => {
      const iconSz = Math.min(fw * 0.36, fh * 0.90);
      stampStencilGraphic(tg, fx + iconSz * 0.58, fy + fh * 0.5, iconSz);
      drawStencilText(tg, text, fx + iconSz + (fw - iconSz) * 0.54, fy + fh * 0.52, fw - iconSz - 10 * scale, fh * 0.44);
    });
  }

  // Primary stencil layer
  renderStencilLayer(ink1, 0, 0, (tg) => {
    if (sub === 2 || w / h < 1.35) {
      if (w / h < 1.35) {
        stampStencilGraphic(tg, w * 0.5, h * 0.40, Math.min(w, h) * 0.50);
        drawStencilText(tg, text, w * 0.5, h * 0.80, fw * 0.94, h * 0.18);
      } else {
        tg.fillRect(fx + 6 * scale, fy + 8 * scale, fw - 12 * scale, 5 * scale);
        tg.fillRect(fx + 6 * scale, fy + fh - 13 * scale, fw - 12 * scale, 5 * scale);
        drawStencilText(tg, text, w * 0.5, h * 0.51, fw * 0.90, fh * 0.56);
      }
    } else {
      const iconSz = Math.min(fw * 0.36, fh * 0.90);
      stampStencilGraphic(tg, fx + iconSz * 0.58, fy + fh * 0.5, iconSz);
      drawStencilText(tg, text, fx + iconSz + (fw - iconSz) * 0.54, fy + fh * 0.52, fw - iconSz - 10 * scale, fh * 0.44);
    }
  });

  // Occasional small drip from heavy stencil corner
  if (params.drips > 0.25 && r.chance(0.7)) {
    const n = Math.ceil(params.drips * 3);
    for (let i = 0; i < n; i++) {
      drawDrip(g, fx + r.range(0.15, 0.85) * fw, fy + fh * r.range(0.65, 0.88), ink1, r.range(8, 22) * scale, 1.9 * scale, 0.85, r);
    }
  }
}

// --- 5.5 ROLLER (Giant paint-roller blockbusters on an extension pole!) ---
function drawRoller(g, w, h, word, pal, params, r, variant) {
  const scale = h / 160;
  const chars = word.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8).split('');
  if (!chars.length) return;

  const sub = variant % 3; // 0: White/black classic blockbuster, 1: Colored roller w/ rolled background slab, 2: Raw single-color roller
  const [fillCol, outCol] = sub === 0 ? ['#f0ede6', '#131418'] : sub === 1 ? [pal.roller[0], pal.roller[1]] : [pal.top, pal.outline];
  const geo = resolveGeometry(params, r, 0.98, 0);

  const availW = w * 0.90;
  const charH = h * 0.78;
  const layout = layoutWordLetters(chars, w, h, availW, charH, 0.88, { ...geo, bounce: geo.bounce * 0.35, shear: geo.shear * 0.45 }, r);

  // Optional hastily rolled solid background strip (classic rooftop/highway roller!)
  if (sub === 1) {
    const bgCol = mixHex(outCol, pal.mid, 0.25);
    const passes = 6;
    for (let p = 0; p < passes; p++) {
      const py = h * 0.08 + (p / (passes - 1)) * (h * 0.84);
      rollerStroke(g, w * 0.02, py, w * 0.98, py + r.range(-3, 3) * scale, (h / passes) * 1.15, bgCol, params.pressure, r, scale);
    }
  }

  const barW = clamp(Math.min(layout.unitW * 0.28, charH * 0.20), 6 * scale, 22 * scale);
  const ptOf = (L, x, y) => {
    const lx = (x - 0.5) * L.cw * 0.90, ly = (y - 0.5) * L.chH;
    return [L.cx + lx + ly * L.shear, L.cy + ly];
  };

  // PASS 1: Bold dark roller outline / drop block
  if (sub !== 2) {
    for (const L of layout.items) {
      const def = BAR_GLYPHS[L.ch] || BAR_GLYPHS.H;
      for (const [x0, y0, x1, y1] of def.bars) {
        const [ax, ay] = ptOf(L, x0, y0), [bx, by] = ptOf(L, x1, y1);
        rollerStroke(g, ax + 3.5 * scale, ay + 4 * scale, bx + 3.5 * scale, by + 4 * scale, barW * 1.48, outCol, params.pressure * 0.6, r, scale);
        rollerStroke(g, ax, ay, bx, by, barW * 1.38, outCol, params.pressure * 0.6, r, scale);
      }
    }
  }

  // PASS 2: Stark matte roller fill strokes (wobbly from extension pole!)
  for (const L of layout.items) {
    const def = BAR_GLYPHS[L.ch] || BAR_GLYPHS.H;
    for (const [x0, y0, x1, y1] of def.bars) {
      const [ax, ay] = ptOf(L, x0, y0), [bx, by] = ptOf(L, x1, y1);
      rollerStroke(g, ax, ay, bx, by, barW * 0.94, fillCol, params.pressure, r, scale);
      if (params.drips > 0.1 && Math.abs(y1 - y0) < 0.25 && r.chance(0.45 + params.drips * 0.45)) {
        const dx = lerp(ax, bx, r.range(0.15, 0.85));
        const dy = Math.max(ay, by) + barW * 0.35;
        drawDrip(g, dx, dy, fillCol, r.range(10, 32) * scale * (0.4 + params.drips * 0.8), r.range(2.6, 5.2) * scale, 0.92, r);
      }
    }
  }

  // Optional roller underline or top/bottom framing bar when flourishes are active
  if (geo.flourish > 0.45 && r.chance(geo.flourish * 0.6)) {
    const uy = h * 0.93;
    rollerStroke(g, layout.startX, uy, layout.startX + layout.totalW, uy + r.range(-2, 2) * scale, barW * 0.55, fillCol, params.pressure, r, scale);
  }
}

// ============================================================================
// 6. WALL SUBSTRATES, WEATHERING, BUFF PATCH & MULTI-LAYER WALL COMPOSITOR
// ============================================================================
function paintWallSubstrate(g, w, h, mat, seed) {
  const r = new Rng(seed ^ 0x51a7);
  if (mat === 'none') { g.clearRect(0, 0, w, h); return; }

  if (mat === 'brick') {
    g.fillStyle = '#5a3a30'; g.fillRect(0, 0, w, h);
    const bh = Math.max(8, Math.round(h / 14)), bw = Math.round(bh * 2.15);
    for (let row = 0; row * bh < h + bh; row++) {
      const y = row * bh, off = (row % 2) * (bw * 0.5);
      for (let x = -bw; x < w + bw; x += bw) {
        const v = r.int(-14, 14);
        g.fillStyle = `rgb(${128 + v},${64 + Math.round(v * 0.6)},${52 + Math.round(v * 0.5)})`;
        g.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
      }
    }
    // Mortar grime
    g.fillStyle = 'rgba(20,16,14,0.18)';
    for (let i = 0; i < 120; i++) g.fillRect(r.next() * w, r.next() * h, r.range(2, 12), r.range(1, 3));
  } else if (mat === 'cinder') {
    g.fillStyle = '#b4b8b2'; g.fillRect(0, 0, w, h);
    const bh = Math.max(12, Math.round(h / 9)), bw = Math.round(bh * 2.1);
    g.strokeStyle = 'rgba(60,64,60,0.45)'; g.lineWidth = 1.5;
    for (let row = 0; row * bh < h + bh; row++) {
      const y = row * bh, off = (row % 2) * (bw * 0.5);
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      for (let x = -bw; x < w + bw; x += bw) {
        const v = r.int(-8, 8);
        g.fillStyle = `rgba(${175+v},${180+v},${174+v},0.45)`;
        g.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
        g.beginPath(); g.moveTo(x + off, y); g.lineTo(x + off, y + bh); g.stroke();
      }
    }
  } else if (mat === 'concrete') {
    g.fillStyle = '#7e807d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      const v = r.int(95, 145);
      g.fillStyle = `rgba(${v},${v},${v - 2},0.16)`;
      g.fillRect(r.next() * w, r.next() * h, r.range(4, 28), r.range(3, 18));
    }
    // Rain streaks from top
    for (let i = 0; i < 18; i++) {
      g.fillStyle = 'rgba(32,34,32,0.18)';
      g.fillRect(r.next() * w, 0, r.range(2, 7), r.range(h * 0.2, h * 0.85));
    }
  } else if (mat === 'shutter') {
    g.fillStyle = '#686e76'; g.fillRect(0, 0, w, h);
    const slat = Math.max(6, Math.round(h / 20));
    for (let y = 0; y < h; y += slat) {
      g.fillStyle = (y / slat) % 2 ? '#787f88' : '#6f767f';
      g.fillRect(0, y, w, slat - 1);
      g.fillStyle = '#383d44';
      g.fillRect(0, y + slat - 1, w, 1.5);
    }
    // Rust patches
    for (let i = 0; i < 14; i++) {
      g.fillStyle = 'rgba(122,68,36,0.28)';
      g.fillRect(r.next() * w, r.range(h * 0.45, h), r.range(8, 36), r.range(4, 24));
    }
  } else if (mat === 'stucco') {
    g.fillStyle = '#d4cbb8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 320; i++) {
      g.fillStyle = r.chance(0.5) ? 'rgba(90,82,70,0.09)' : 'rgba(255,250,240,0.14)';
      g.fillRect(r.next() * w, r.next() * h, r.range(2, 6), r.range(2, 5));
    }
  }
}

/** Municipal buff roller patch partially covering older graffiti */
function drawBuffPatch(g, w, h, r) {
  const col = r.pick(BUFF_COLORS);
  const bx = w * r.range(0.06, 0.28);
  const by = h * r.range(0.10, 0.26);
  const bw = w * r.range(0.45, 0.78);
  const bh = h * r.range(0.45, 0.72);
  const scale = h / 160;
  g.save();
  // Messy translucent municipal roller strokes so old tag ghosts faintly underneath!
  const rows = Math.max(5, Math.round(bh / (14 * scale)));
  for (let i = 0; i < rows; i++) {
    const ry = by + (i / Math.max(1, rows - 1)) * bh;
    rollerStroke(g, bx + r.range(-6, 6) * scale, ry, bx + bw + r.range(-6, 6) * scale, ry + r.range(-3, 3) * scale, (bh / rows) * 1.25, rgba(col, 0.84), 0.55, r, scale);
  }
  g.restore();
  return col;
}

/** Sun/rain/mortar weathering bite (removes paint along brick courses & speckles so wall shows through!) */
function applyWeathering(g, w, h, fadeAmt, r) {
  if (fadeAmt <= 0.02) return;
  const scale = h / 160;
  g.save();
  g.globalCompositeOperation = 'destination-out';
  // Faint overall sun fade
  g.fillStyle = `rgba(0,0,0,${(fadeAmt * 0.28).toFixed(3)})`;
  g.fillRect(0, 0, w, h);
  // Horizontal mortar / surface flaking lines
  const course = Math.max(5, Math.round(10 * scale));
  for (let y = 0; y < h; y += course) {
    if (r.chance(0.45 + fadeAmt * 0.45)) {
      g.fillStyle = `rgba(0,0,0,${(fadeAmt * r.range(0.18, 0.52)).toFixed(3)})`;
      g.fillRect(0, y, w, Math.max(1, 1.3 * scale));
    }
  }
  // Peeling paint specks
  const specks = Math.floor(w * h * 0.0022 * fadeAmt);
  for (let i = 0; i < specks; i++) {
    g.fillStyle = `rgba(0,0,0,${r.range(0.25, 0.85).toFixed(2)})`;
    g.fillRect(r.next() * w, r.next() * h, r.range(1, 3.2) * scale, r.range(1, 2.4) * scale);
  }
  g.restore();
}

/**
 * Simulate Justle World's `sheetMaterial()` (`if (t.a < 0.5) discard;`).
 * When `dither` is true, semi-transparent spray mist / flares / fades are quantized
 * via seeded aerosol-droplet thresholding into 0 or 255 alpha so soft spray edges survive cutout!
 */
function applyPsxAlphaCutout(ctx, w, h, dither, seed) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const r = new Rng(seed ^ 0xa1fa);
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 0 || a === 255) continue;
    if (dither) {
      // Seeded stochastic aerosol mist threshold (gentle S-curve to keep cores solid and mist airy)
      const p = a / 255;
      const keep = p > 0.78 || (p > 0.05 && r.next() < Math.pow(p, 1.15));
      d[i + 3] = keep ? 255 : 0;
    } else {
      // Raw hard alpha clip at 0.5 (what signkit.ts does without aerosol dither)
      d[i + 3] = a >= 128 ? 255 : 0;
    }
  }
  ctx.putImageData(img, 0, 0);
}

// ============================================================================
// 7. MASTER WALL GENERATOR (Deterministic from citySeed + wallIdx + config)
// ============================================================================
const KINDS = ['handstyle', 'throwup', 'piece', 'stencil', 'roller'];

function pickWordForKind(kind, customWord, r) {
  const clean = (customWord || '').trim().toUpperCase().replace(/[^A-Z0-9! -]/g, '');
  if (clean) return clean;
  if (kind === 'stencil') return r.pick(STENCIL_LINES);
  if (kind === 'roller') return r.chance(0.55) ? r.pick(NAMES_LONG) : r.pick(NAMES_SHORT);
  if (kind === 'piece') return r.chance(0.28) ? r.pick(NAMES_LONG) : r.pick(NAMES_SHORT);
  return r.pick(NAMES_SHORT);
}

/**
 * Generates a full multi-layer graffiti cell onto a transparent canvas of size (w, h).
 * Uses independent sub-RNGs per layer so the EXACT same word, palette, and composition
 * appear identically across High-Res, 384×160, 256×256, and 112×47 PSX targets!
 */
function generateGraffitiCell(ctx, w, h, cfg) {
  const seed = ((cfg.citySeed * 2654435761) ^ (cfg.wallIdx * 374761393) ^ hashSeed(cfg.kind + '|' + (cfg.customWord || ''))) >>> 0;
  const rMeta = new Rng(seed ^ 0x1010101);
  const rOld1 = new Rng(seed ^ 0x2020202);
  const rOld2 = new Rng(seed ^ 0x3030303);
  const rBuff = new Rng(seed ^ 0x4040404);
  const rHero = new Rng(seed ^ 0x5050505);
  const rOver1 = new Rng(seed ^ 0x6060606);
  const rOver2 = new Rng(seed ^ 0x7070707);

  scratches();
  ctx.clearRect(0, 0, w, h);
  const heroKind = cfg.kind === 'auto' ? rMeta.pick(KINDS) : cfg.kind;
  const palIdx = cfg.paletteMood === 'auto' ? rMeta.int(0, PALETTES.length - 1) : Number(cfg.paletteMood);
  const pal = PALETTES[palIdx];
  const heroVar = cfg.subStyle === 'auto' ? rMeta.int(0, 2) : Number(cfg.subStyle);
  const heroWord = pickWordForKind(heroKind, cfg.customWord, rMeta);
  const oldKind = rMeta.pick(['handstyle', 'throwup', 'stencil']);
  const oldWord = pickWordForKind(oldKind, '', rMeta);
  const oldPal = PALETTES[(palIdx + rMeta.int(1, PALETTES.length - 1)) % PALETTES.length];
  const oldVar = rMeta.int(0, 2);
  const wantBuffAuto = rMeta.chance(0.55);
  const overWord = cfg.layers >= 5 ? rMeta.pick(CREWS) : pickWordForKind('handstyle', '', rMeta);
  const overPal = PALETTES[(palIdx + 3) % PALETTES.length];
  const overVar = rMeta.int(0, 2);
  const layersLog = [];

  const drawKind = (targetCtx, kind, word, p, prm, rng, variant) => {
    switch (kind) {
      case 'handstyle': return drawHandstyle(targetCtx, w, h, word, p, prm, rng, variant);
      case 'throwup':   return drawThrowUp(targetCtx, w, h, word, p, prm, rng, variant);
      case 'piece':     return drawFullPiece(targetCtx, w, h, word, p, prm, rng, variant);
      case 'stencil':   return drawStencil(targetCtx, w, h, word, p, prm, rng, variant);
      case 'roller':    return drawRoller(targetCtx, w, h, word, p, prm, rng, variant);
    }
  };

  // LAYER 1 (Optional): Older faded graffiti underneath
  if (cfg.layers >= 2) {
    const lg = getScratch(_scratchA, w, h);
    lg.save();
    lg.translate(rOld1.range(-w * 0.14, w * 0.14), rOld1.range(-h * 0.08, h * 0.08));
    drawKind(lg, oldKind, oldWord, oldPal, { ...cfg.params, drips: cfg.params.drips * 0.6 }, rOld1, oldVar);
    lg.restore();
    applyWeathering(lg, w, h, clamp(cfg.params.fade + 0.45, 0.35, 0.85), rOld1);
    ctx.save(); ctx.globalAlpha = 0.72; ctx.drawImage(_scratchA, 0, 0); ctx.restore();
    layersLog.push({ idx: 1, desc: `Old ${oldKind} "${oldWord}" (faded)` });
  }

  // LAYER 2 (Optional): Another old corner tag when layers >= 4
  if (cfg.layers >= 4) {
    const old2Word = pickWordForKind('handstyle', '', rOld2);
    const old2Pal = PALETTES[(palIdx + 2) % PALETTES.length];
    const lg = getScratch(_scratchA, w, h);
    lg.save();
    const side = rOld2.chance(0.5) ? -0.24 : 0.24;
    lg.translate(w * side, h * rOld2.range(-0.12, 0.12));
    lg.scale(0.68, 0.68);
    drawHandstyle(lg, w, h, old2Word, old2Pal, cfg.params, rOld2, rOld2.int(0, 2));
    lg.restore();
    applyWeathering(lg, w, h, 0.55, rOld2);
    ctx.drawImage(_scratchA, 0, 0);
    layersLog.push({ idx: layersLog.length + 1, desc: `Old side tag "${old2Word}"` });
  }

  // BUFF PATCH (Optional): Municipal roller cover-up over the old layers
  const wantBuff = cfg.buffMode === 'always' || (cfg.buffMode === 'auto' && cfg.layers >= 3 && wantBuffAuto);
  if (wantBuff) {
    const buffHex = drawBuffPatch(ctx, w, h, rBuff);
    layersLog.push({ idx: layersLog.length + 1, desc: `Municipal buff (${buffHex})` });
  }

  // HERO LAYER: Primary piece / throw-up / handstyle / stencil / roller
  const lgHero = getScratch(_scratchA, w, h);
  const heroDetail = drawKind(lgHero, heroKind, heroWord, pal, cfg.params, rHero, heroVar);
  if (cfg.params.fade > 0.03) applyWeathering(lgHero, w, h, cfg.params.fade, rHero);
  ctx.drawImage(_scratchA, 0, 0);
  layersLog.push({ idx: layersLog.length + 1, desc: `Hero ${heroKind} "${heroWord}" (${pal.name})${heroDetail ? ' — ' + heroDetail : ''}` });

  // OVER-TAG LAYER (when layers >= 3): Newer quick handstyle catching a corner or crossing edge
  if (cfg.layers >= 3) {
    const lg = getScratch(_scratchA, w, h);
    lg.save();
    const ox = rOver1.chance(0.5) ? w * 0.58 : w * 0.04;
    const oy = rOver1.chance(0.5) ? h * 0.52 : h * 0.06;
    lg.translate(ox, oy);
    lg.scale(0.38, 0.38);
    drawHandstyle(lg, w, h, overWord, overPal, { ...cfg.params, drips: cfg.params.drips * 0.7 }, rOver1, overVar);
    lg.restore();
    ctx.drawImage(_scratchA, 0, 0);
    layersLog.push({ idx: layersLog.length + 1, desc: `Fresh over-tag "${overWord}"` });
  }

  // SECOND OVER-TAG / CREW STAMP (when layers === 5)
  if (cfg.layers >= 5) {
    const crew = rOver2.pick(CREWS);
    const lg = getScratch(_scratchA, w, h);
    lg.save();
    lg.translate(w * 0.04, h * 0.58);
    lg.scale(0.34, 0.34);
    drawHandstyle(lg, w, h, crew, pal, cfg.params, rOver2, 1);
    lg.restore();
    ctx.drawImage(_scratchA, 0, 0);
    layersLog.push({ idx: layersLog.length + 1, desc: `Crew stamp "${crew}"` });
  }

  return { heroKind, heroWord, palette: pal.name, layers: layersLog, seed };
}

export { KINDS, PALETTES, NAMES_SHORT, NAMES_LONG, CREWS, STENCIL_LINES, generateGraffitiCell, applyPsxAlphaCutout };
