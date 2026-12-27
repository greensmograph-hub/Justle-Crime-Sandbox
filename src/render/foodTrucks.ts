/**
 * Textured street food trucks: 6 distinct made-up 1990s designs painted once onto a single shared
 * low-resolution canvas sheet (NearestFilter, zero extra textures per truck, nothing loaded online).
 * All coordinates in `addFoodTruckPanels` match the step van (`truck`) in `carData.ts` (yaw 0 faces -z,
 * serving hatch faces +x toward the pavement, rear doors at +z).
 */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { Panels, Sheet, css, sheetMaterial, type Cell, type Pen } from './signkit';

export type FoodTruckEmblem = 'taco' | 'chicken' | 'halal' | 'coffee' | 'burger' | 'noodle';

export interface FoodTruckDesign {
  readonly id: string;
  readonly name: string;
  readonly short: string;
  readonly tagline: string;
  /** Index into PAINTS in src/sim/tune.ts so the step van's cab/roof match the wrap. */
  readonly paint: number;
  readonly body: number;
  readonly trim: number;
  readonly accent: number;
  readonly ink: number;
  readonly stripeA: number;
  readonly stripeB: number;
  readonly boardBg: number;
  readonly boardInk: number;
  readonly emblem: FoodTruckEmblem;
  readonly menu: readonly [string, string][];
}

export const FOOD_TRUCKS: readonly FoodTruckDesign[] = [
  {
    id: 'tacos',
    name: 'EL GALLO',
    short: 'TACOS',
    tagline: 'FRESH & HOT',
    paint: 5, // Burnt orange
    body: 0xc9581a,
    trim: 0x26823b,
    accent: 0xf4cf38,
    ink: 0xfff5dc,
    stripeA: 0xc82820,
    stripeB: 0xf4ecd4,
    boardBg: 0x1b2b1e,
    boardInk: 0xffe46b,
    emblem: 'taco',
    menu: [['TACOS', '$3'], ['BURRITO', '$6'], ['QUESADILLA', '$5'], ['HORCHATA', '$2']],
  },
  {
    id: 'chicken',
    name: "BIG LOU'S",
    short: 'CHICKEN',
    tagline: 'CRISPY HOT',
    paint: 4, // Candy red
    body: 0xb01622,
    trim: 0xf0c22e,
    accent: 0xfff2d2,
    ink: 0xfff8e6,
    stripeA: 0xb01622,
    stripeB: 0xf6eed8,
    boardBg: 0x2a1010,
    boardInk: 0xffd24c,
    emblem: 'chicken',
    menu: [['3PC WINGS', '$5'], ['SNACK BOX', '$7'], ['BISCUIT', '$2'], ['SWEET TEA', '$2']],
  },
  {
    id: 'halal',
    name: 'CRESCENT',
    short: 'HALAL',
    tagline: 'PLATTERS',
    paint: 6, // Taxi yellow
    body: 0xd6ae1c,
    trim: 0x14459c,
    accent: 0xe62c2c,
    ink: 0xffffff,
    stripeA: 0x14459c,
    stripeB: 0xf7e36c,
    boardBg: 0x0f2554,
    boardInk: 0xffffff,
    emblem: 'halal',
    menu: [['CHKN RICE', '$7'], ['LAMB GYRO', '$6'], ['FALAFEL', '$5'], ['SODA', '$1']],
  },
  {
    id: 'coffee',
    name: 'NIGHT OWL',
    short: 'COFFEE',
    tagline: 'HOT & FRESH',
    paint: 11, // Midnight blue
    body: 0x1a2450,
    trim: 0xd98a2b,
    accent: 0xf5e0b8,
    ink: 0xfff0d4,
    stripeA: 0x24346c,
    stripeB: 0xf2dfc0,
    boardBg: 0x1a1510,
    boardInk: 0xffcf7a,
    emblem: 'coffee',
    menu: [['COFFEE', '$2'], ['ESPRESSO', '$3'], ['DONUT', '$2'], ['BAGEL', '$3']],
  },
  {
    id: 'burgers',
    name: 'SMASHYARD',
    short: 'BURGERS',
    tagline: 'GRILLED TO ORDER',
    paint: 8, // Racing green
    body: 0x1c5938,
    trim: 0xe89f1e,
    accent: 0xd83b24,
    ink: 0xfff6dc,
    stripeA: 0x1c5938,
    stripeB: 0xf2d99b,
    boardBg: 0x181c18,
    boardInk: 0xffe066,
    emblem: 'burger',
    menu: [['SINGLE', '$5'], ['DOUBLE', '$7'], ['FRIES', '$3'], ['SHAKE', '$4']],
  },
  {
    id: 'noodles',
    name: 'KOWLOON',
    short: 'NOODLES',
    tagline: 'WOK & STEAM',
    paint: 3, // Pearl white
    body: 0xdcd7cc,
    trim: 0xb82420,
    accent: 0xf2c230,
    ink: 0xb82420,
    stripeA: 0xb82420,
    stripeB: 0xf2e8c8,
    boardBg: 0x281010,
    boardInk: 0xffe27a,
    emblem: 'noodle',
    menu: [['LO MEIN', '$6'], ['DUMPLINGS', '$5'], ['EGG ROLL', '$2'], ['TEA', '$2']],
  },
];

/** Deterministic style index for a food truck from its world-layout tint. */
export const foodTruckStyle = (tint: number): number =>
  Math.abs(Math.floor(tint * FOOD_TRUCKS.length)) % FOOD_TRUCKS.length;

export interface TruckCells {
  street: Cell;
  serve: Cell;
  rear: Cell;
  brow: Cell;
  awning: Cell;
  valance: Cell;
  menu: Cell;
  roof: Cell;
  hatch: Cell;
  counter: Cell;
  counterEdge: Cell;
}

export interface FoodTruckAtlas {
  readonly sheet: Sheet;
  readonly material: THREE.ShaderMaterial;
  readonly trucks: readonly TruckCells[];
  dispose(): void;
}

// Low-resolution cell sizes (PSX pixel look, all 6 trucks fit comfortably inside one 1024x1024 sheet).
const SZ = {
  street: [192, 88] as const,
  serve: [192, 88] as const,
  rear: [112, 88] as const,
  brow: [112, 24] as const,
  awning: [128, 36] as const,
  valance: [128, 16] as const,
  menu: [96, 72] as const,
  roof: [128, 32] as const,
  hatch: [112, 56] as const,
  counter: [112, 20] as const,
  counterEdge: [112, 10] as const,
};

const font = (px: number, weight = 900, fam = 'Impact, "Arial Narrow", "Arial Black", sans-serif') =>
  `${weight} ${Math.max(6, Math.round(px))}px ${fam}`;

function pxText(g: Pen, text: string, x: number, y: number, w: number, px: number, fill: string, edge?: string, align: CanvasTextAlign = 'center') {
  g.font = font(px);
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (edge) {
    g.strokeStyle = edge;
    g.lineWidth = Math.max(1.5, Math.min(3.5, px * 0.14));
    g.strokeText(text, Math.round(x), Math.round(y), w);
  }
  g.fillStyle = fill;
  g.fillText(text, Math.round(x), Math.round(y), w);
}

/** Pixel-art food emblem drawn on a crisp integer grid centered at (cx, cy). */
function drawEmblem(g: Pen, kind: FoodTruckEmblem, cx: number, cy: number, s: number) {
  const u = Math.max(1, Math.round(s / 14));
  const ox = Math.round(cx - 7 * u), oy = Math.round(cy - 6 * u);
  const px = (x: number, y: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(ox + x * u, oy + y * u, w * u, h * u);
  };
  // Soft dark badge circle behind emblem for punchy readability
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath();
  g.arc(Math.round(cx), Math.round(cy), Math.round(s * 0.56), 0, Math.PI * 2);
  g.fill();

  if (kind === 'taco') {
    px(1, 5, 12, 4, '#2f9638'); // lettuce
    px(2, 4, 10, 2, '#d83220'); // tomato
    px(3, 5, 8, 2, '#5a3218'); // meat
    px(1, 6, 12, 5, '#e8b648'); // shell
    px(2, 5, 10, 1, '#f4cf6a');
    px(0, 8, 14, 3, '#c89228'); // lower crust
    px(3, 8, 1, 1, '#9c6818'); px(7, 9, 1, 1, '#9c6818'); px(10, 8, 1, 1, '#9c6818');
    // tiny chili beside
    px(11, 2, 2, 3, '#d82018'); px(12, 1, 1, 1, '#2a8a32');
  } else if (kind === 'chicken') {
    // red-and-white bucket + golden drumstick
    px(3, 6, 8, 6, '#e8e2d4');
    px(3, 6, 2, 6, '#c82020'); px(7, 6, 2, 6, '#c82020'); px(11, 6, 0, 6, '#c82020');
    px(2, 5, 10, 2, '#d89228');
    px(3, 2, 6, 4, '#c8721a'); px(4, 1, 4, 1, '#e6a030');
    px(9, 2, 3, 2, '#f4eee0'); px(11, 1, 2, 3, '#f4eee0'); // bone
  } else if (kind === 'halal') {
    // white plate with yellow rice, brown meat, red/white sauce drizzle + crescent
    px(1, 6, 12, 5, '#f0ece0');
    px(2, 7, 10, 3, '#e8c438');
    px(4, 5, 6, 3, '#6e3a1c');
    px(5, 6, 4, 1, '#d82820'); px(4, 7, 6, 1, '#fffdf4');
    px(1, 8, 2, 2, '#3a9c3a'); // salad
    px(5, 1, 4, 3, '#fff080'); px(6, 1, 3, 2, '#14459c'); // crescent
  } else if (kind === 'coffee') {
    // steaming mug + glazed donut
    px(2, 5, 6, 6, '#f4ece0');
    px(2, 6, 6, 2, '#d98a2b');
    px(8, 6, 2, 4, '#f4ece0'); px(8, 7, 1, 2, '#1a2450');
    px(3, 2, 1, 2, '#d8d8e0'); px(5, 1, 1, 3, '#d8d8e0'); // steam
    px(8, 7, 5, 5, '#d69048');
    px(8, 7, 5, 2, '#ff8eb0'); // icing
    px(10, 9, 1, 1, '#1a2450'); // hole
  } else if (kind === 'burger') {
    px(2, 2, 10, 3, '#d89a40'); px(3, 1, 8, 1, '#e8b660'); // top bun
    px(4, 2, 1, 1, '#fff0c0'); px(8, 2, 1, 1, '#fff0c0'); // sesame
    px(1, 5, 12, 1, '#3ca03c'); // lettuce
    px(2, 6, 10, 1, '#f4c62a'); // cheese
    px(1, 7, 12, 2, '#5a2e18'); // patty
    px(2, 9, 10, 1, '#d82a1e'); // tomato
    px(2, 10, 10, 2, '#c88832'); // bottom bun
  } else {
    // steaming red noodle bowl + chopsticks
    px(3, 2, 1, 3, '#d8d0c4'); px(6, 1, 1, 4, '#d8d0c4'); // steam
    px(8, 2, 5, 1, '#a06a30'); px(9, 4, 4, 1, '#a06a30'); // chopsticks
    px(2, 5, 10, 2, '#f0d270'); // noodles
    px(1, 7, 12, 3, '#c8241c'); // bowl
    px(2, 10, 10, 2, '#9c1a14');
    px(4, 8, 6, 1, '#f2c840'); // gold band
  }
}

/** Authentic road dirt along rocker panels, scuffs, paint chips, rivets and optional grease drips. */
function applyWear(g: Pen, w: number, h: number, r: Rng, greaseRange?: readonly [number, number, number]) {
  // Subtle panel seam & rivet lines
  g.fillStyle = 'rgba(0,0,0,0.16)';
  for (let x = 32; x < w; x += 36) g.fillRect(x, 0, 1, h);
  g.fillStyle = 'rgba(255,255,255,0.08)';
  for (let x = 33; x < w; x += 36) g.fillRect(x, 0, 1, h);

  // Road dirt gradient low on the body (heavier near bottom edge)
  const dirt = g.createLinearGradient(0, h * 0.62, 0, h);
  dirt.addColorStop(0, 'rgba(58,48,36,0)');
  dirt.addColorStop(0.65, 'rgba(54,44,32,0.28)');
  dirt.addColorStop(1, 'rgba(38,30,22,0.62)');
  g.fillStyle = dirt;
  g.fillRect(0, h * 0.62, w, h * 0.38);

  // Mud splatters & grit
  for (let i = 0; i < Math.round(w * 0.65); i++) {
    g.fillStyle = r.chance(0.5) ? 'rgba(42,34,26,0.42)' : 'rgba(92,78,58,0.28)';
    const y = h - Math.pow(r.next(), 1.8) * h * 0.35;
    g.fillRect(r.int(0, w - 2), Math.floor(y), r.int(1, 3), r.int(1, 2));
  }

  // Scuffs & chipped paint along edges
  for (let i = 0; i < 10; i++) {
    g.fillStyle = r.chance(0.6) ? 'rgba(30,28,26,0.28)' : 'rgba(190,192,188,0.34)';
    g.fillRect(r.int(2, w - 12), r.int(4, h - 6), r.int(4, 14), 1);
  }
  // Tiny corner rust spots
  for (let i = 0; i < 5; i++) {
    const x = r.chance(0.5) ? r.int(0, 14) : r.int(w - 16, w - 2);
    g.fillStyle = 'rgba(110,54,24,0.42)';
    g.fillRect(x, r.int(Math.floor(h * 0.55), h - 4), r.int(2, 5), r.int(2, 4));
  }

  // Grease streaks running down under the serving counter/hatch
  if (greaseRange) {
    const [x0, x1, yTop] = greaseRange;
    const stain = g.createLinearGradient(0, yTop, 0, Math.min(h, yTop + 26));
    stain.addColorStop(0, 'rgba(32,24,14,0.58)');
    stain.addColorStop(1, 'rgba(32,24,14,0)');
    g.fillStyle = stain;
    g.fillRect(x0, yTop, x1 - x0, 24);
    for (let x = x0 + 2; x < x1 - 2; x += r.int(3, 7)) {
      const len = r.int(4, 24);
      g.fillStyle = r.chance(0.5) ? 'rgba(28,20,10,0.52)' : 'rgba(68,48,22,0.38)';
      g.fillRect(x, yTop, r.int(1, 2), Math.min(h - yTop, len));
    }
  }
}

/** Small authentic street-food stickers: health grade A, CASH ONLY, HOT! */
function drawSticker(g: Pen, kind: 'grade' | 'cash' | 'hot', x: number, y: number) {
  if (kind === 'grade') {
    g.fillStyle = '#f4f2ec'; g.fillRect(x, y, 10, 12);
    g.fillStyle = '#1854a8'; g.fillRect(x, y, 10, 3);
    pxText(g, 'A', x + 5, y + 8, 9, 9, '#14387a');
  } else if (kind === 'cash') {
    g.fillStyle = '#1e7232'; g.fillRect(x, y, 20, 8);
    g.fillStyle = '#f2eed8'; g.strokeStyle = '#f2eed8'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, 19, 7);
    pxText(g, 'CASH', x + 10, y + 4.5, 18, 6, '#f6f2dc');
  } else {
    g.fillStyle = '#d42c1c'; g.fillRect(x, y, 14, 8);
    pxText(g, 'HOT!', x + 7, y + 4.5, 13, 6, '#ffe66a');
  }
}

function drawCheckers(g: Pen, x: number, y: number, w: number, h: number, s: number, colA: string, colB: string) {
  for (let py = y; py < y + h; py += s) {
    for (let px = x; px < x + w; px += s) {
      g.fillStyle = ((Math.floor((px - x) / s) + Math.floor((py - y) / s)) % 2) ? colB : colA;
      g.fillRect(px, py, Math.min(s, x + w - px), Math.min(s, y + h - py));
    }
  }
}

/** Crisp pixel saguaro cactus with arms and optional yellow desert blossom. */
function drawCactus(g: Pen, cx: number, bottomY: number, scale: number, blossom = true) {
  const u = Math.max(1, Math.round(scale));
  const px = (dx: number, dy: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(Math.round(cx + dx * u), Math.round(bottomY + dy * u), w * u, h * u);
  };
  // Dark outline / shadow behind trunk & arms
  px(-2, -17, 5, 17, '#154421');
  px(-6, -12, 4, 3, '#154421'); px(-6, -16, 3, 6, '#154421');
  px(3, -10, 4, 3, '#154421'); px(4, -14, 3, 6, '#154421');
  // Bright green fill
  px(-1, -16, 3, 16, '#2e9e42');
  px(0, -16, 1, 16, '#4cc45a');
  // Left arm
  px(-5, -11, 4, 2, '#2e9e42'); px(-5, -15, 2, 5, '#2e9e42');
  px(-4, -15, 1, 4, '#4cc45a');
  // Right arm
  px(2, -9, 4, 2, '#2e9e42'); px(4, -13, 2, 5, '#2e9e42');
  px(5, -13, 1, 4, '#4cc45a');
  // Subtle ribs / needles
  px(-1, -13, 1, 1, '#d8f4b8'); px(1, -8, 1, 1, '#d8f4b8'); px(-1, -4, 1, 1, '#d8f4b8');
  if (blossom) {
    px(-1, -18, 3, 2, '#ffd838');
    px(0, -18, 1, 1, '#ff6830');
  }
}

/** Papel-picado triangle pennant banner along top edge for El Gallo Tacos. */
function drawPapelPicado(g: Pen, w: number, y: number, h: number) {
  const cols = ['#26a844', '#f4cf38', '#e63028', '#ff92c2', '#38b6d8'];
  g.fillStyle = '#241812';
  g.fillRect(0, y, w, 1);
  const sw = 10;
  for (let i = 0; i * sw < w; i++) {
    const x0 = i * sw;
    g.fillStyle = cols[i % cols.length];
    g.beginPath();
    g.moveTo(x0, y + 1);
    g.lineTo(x0 + sw, y + 1);
    g.lineTo(x0 + sw / 2, y + h);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(x0 + Math.floor(sw / 2), y + 3, 1, 2);
  }
}

/** Large, expressive pixel-art cartoonish chicken mascot for Big Lou's Chicken. */
function drawCartoonChicken(g: Pen, cx: number, cy: number, s: number, headOnly = false) {
  const u = Math.max(1, Math.round(s));
  const px = (dx: number, dy: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(Math.round(cx + dx * u), Math.round(cy + dy * u), w * u, h * u);
  };
  const top = headOnly ? -11 : -13;
  if (!headOnly) {
    // Tight silhouette outline for tail, body, legs
    px(-14, top + 9, 6, 3, '#1c1010');
    px(-15, top + 12, 7, 3, '#1c1010');
    px(-9, top + 10, 16, 13, '#1c1010');
    px(-8, top + 9, 14, 15, '#1c1010');
    // Flaring tail feathers on the left
    px(-13, top + 10, 5, 2, '#f4eedc');
    px(-14, top + 12, 5, 2, '#e8dcc0');
    // Plump white body + shading + wing
    px(-8, top + 10, 14, 13, '#fffaf0');
    px(-7, top + 19, 12, 4, '#e0d6c2');
    px(-5, top + 13, 8, 6, '#e8e0cf');
    px(-4, top + 14, 7, 4, '#ffffff');
    px(-6, top + 16, 4, 2, '#cfc4b0');
    // Cartoon stick legs & orange feet
    px(-4, top + 23, 2, 4, '#f0a61e'); px(-6, top + 26, 4, 2, '#f0a61e');
    px(1, top + 23, 2, 4, '#f0a61e'); px(1, top + 26, 4, 2, '#f0a61e');
  }
  // Tight rounded outline for head & neck
  px(-6, top + 2, 11, 10, '#1c1010');
  px(-7, top + 4, 13, 8, '#1c1010');
  px(-5, top + 1, 9, 12, '#1c1010');
  // Head & neck
  px(-5, top + 2, 9, 10, '#fffaf0');
  px(-6, top + 5, 11, 7, '#fffaf0');
  px(-5, top + 10, 9, 2, '#e4dac6');
  // Big floppy red comb
  px(-4, top - 2, 3, 4, '#d81e24');
  px(-1, top - 4, 3, 6, '#ee282e');
  px(2, top - 2, 3, 4, '#d81e24');
  px(0, top - 3, 1, 2, '#ff6a64');
  // Tiny tilted chef hat perched atop left of comb
  px(-8, top - 5, 6, 4, '#1c1010');
  px(-7, top - 4, 4, 3, '#ffffff');
  px(-8, top - 6, 5, 2, '#ffffff');
  px(-7, top - 2, 4, 1, '#e0d8c8');
  // Wide goofy cartoon eyes
  px(-2, top + 4, 3, 4, '#1c1010'); px(-1, top + 5, 2, 2, '#ffffff'); px(0, top + 5, 1, 2, '#1c1010');
  px(2, top + 4, 3, 4, '#1c1010'); px(3, top + 5, 2, 2, '#ffffff'); px(3, top + 5, 1, 2, '#1c1010');
  // Raised cocky brow
  px(-3, top + 3, 4, 1, '#1c1010'); px(2, top + 3, 4, 1, '#1c1010');
  // Big grinning yellow beak
  px(4, top + 6, 6, 3, '#1c1010');
  px(4, top + 7, 5, 2, '#ffd028');
  px(4, top + 8, 4, 1, '#e69814');
  px(5, top + 9, 3, 2, '#ffd028'); // open lower beak
  // Wobbly red wattle
  px(3, top + 10, 3, 4, '#d81e24');
  px(4, top + 11, 1, 2, '#ff5c5c');
}

/** Sunburst rays radiating behind a focal mascot or burger. */
function drawSunburst(g: Pen, cx: number, cy: number, r: number, rays: number, col: string) {
  g.save();
  g.fillStyle = col;
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * Math.PI * 2;
    const a1 = a0 + Math.PI / rays;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
    g.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
    g.closePath();
    g.fill();
  }
  g.restore();
}

/** Repeating geometric diamond tile band for Crescent Halal. */
function drawDiamondBand(g: Pen, y: number, w: number, h: number) {
  g.fillStyle = '#0d2e6e';
  g.fillRect(0, y, w, h);
  g.fillStyle = '#f5d238';
  g.fillRect(0, y, w, 1);
  g.fillRect(0, y + h - 1, w, 1);
  const step = 12, mid = y + h / 2, r = h / 2 - 1.5;
  for (let x = -step / 2; x < w + step; x += step) {
    g.fillStyle = '#f5d238';
    g.beginPath();
    g.moveTo(x, mid - r); g.lineTo(x + step / 2 - 1, mid); g.lineTo(x, mid + r); g.lineTo(x - step / 2 + 1, mid);
    g.closePath(); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(x, mid - r + 2); g.lineTo(x + step / 2 - 3, mid); g.lineTo(x, mid + r - 2); g.lineTo(x - step / 2 + 3, mid);
    g.closePath(); g.fill();
    g.fillStyle = '#e62c2c';
    g.fillRect(Math.round(x - 1), Math.round(mid - 1), 2, 2);
  }
}

/** Steaming coffee mug with a tiny stylized night owl perched on the rim + glazed donut. */
function drawOwlMug(g: Pen, cx: number, cy: number, s: number) {
  const u = Math.max(1, Math.round(s));
  const px = (dx: number, dy: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(Math.round(cx + dx * u), Math.round(cy + dy * u), w * u, h * u);
  };
  // Steam wisps
  px(-4, -12, 1, 3, '#c8d0e4'); px(-3, -14, 1, 2, '#c8d0e4');
  px(2, -13, 1, 3, '#c8d0e4'); px(3, -15, 1, 2, '#c8d0e4');
  // Tall ceramic coffee mug (tight outline around body + handle separately)
  px(-7, -3, 11, 9, '#0e1430');
  px(-6, -4, 9, 11, '#0e1430');
  px(3, -3, 4, 8, '#0e1430');
  px(-6, -3, 9, 9, '#f6ebd4');
  px(-6, -1, 9, 3, '#d98a2b'); // amber stripe
  px(-5, 3, 7, 1, '#c8b698');
  px(3, -2, 3, 6, '#f6ebd4'); px(3, 0, 2, 2, '#1a2450'); // handle
  // Tiny perched owl on rim (left side)
  px(-5, -10, 6, 7, '#0e1430');
  px(-4, -9, 4, 6, '#c88034'); // body
  px(-4, -10, 1, 1, '#c88034'); px(-1, -10, 1, 1, '#c88034'); // ear tufts
  px(-3, -8, 1, 1, '#fff4b0'); px(-1, -8, 1, 1, '#fff4b0'); // glowing eyes
  px(-2, -7, 1, 1, '#ffd028'); // beak
  px(-3, -5, 2, 2, '#f0d8b0'); // belly
  // Glazed donut beside mug
  px(4, 1, 7, 7, '#0e1430');
  px(5, 2, 5, 5, '#d69048');
  px(5, 2, 5, 3, '#ff8eb0');
  px(6, 2, 1, 1, '#ffe66a'); px(8, 3, 1, 1, '#68e4ff'); // sprinkles
  px(7, 4, 1, 1, '#1a2450'); // donut hole
}

/** Big layered pixel double cheeseburger for Smashyard Burgers. */
function drawBigBurger(g: Pen, cx: number, cy: number, s: number) {
  const u = Math.max(1, Math.round(s));
  const px = (dx: number, dy: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(Math.round(cx + dx * u), Math.round(cy + dy * u), w * u, h * u);
  };
  // Tight rounded bun-shaped dark outline (no square backing box)
  px(-7, -8, 14, 16, '#141210');
  px(-8, -6, 16, 13, '#141210');
  px(-9, -4, 18, 10, '#141210');
  // Top sesame bun
  px(-7, -7, 14, 2, '#e8b658');
  px(-8, -5, 16, 3, '#d89a38');
  px(-5, -6, 1, 1, '#fff4cc'); px(-1, -6, 1, 1, '#fff4cc'); px(3, -5, 1, 1, '#fff4cc'); px(5, -6, 1, 1, '#fff4cc');
  // Lettuce + tomato
  px(-8, -2, 16, 2, '#34a83c');
  px(-7, -1, 3, 1, '#58d45c'); px(2, -1, 4, 1, '#58d45c');
  px(-7, 0, 14, 1, '#d8281c');
  // First patty + melted cheese drip
  px(-8, 1, 16, 2, '#5a2c16');
  px(-8, 2, 16, 1, '#f6c828');
  px(-5, 3, 2, 2, '#f6c828'); px(3, 3, 2, 2, '#f6c828');
  // Second patty + bottom bun
  px(-8, 3, 16, 2, '#4a2210');
  px(-7, 5, 14, 2, '#c88830');
  px(-6, 6, 12, 1, '#a86a20');
}

/** Large folded takeout noodle carton with spilling noodles & crossed chopsticks, drawn at any angle. */
function drawNoodleCarton(g: Pen, cx: number, cy: number, s: number, angleRad: number) {
  g.save();
  g.translate(Math.round(cx), Math.round(cy));
  g.rotate(angleRad);
  const u = Math.max(1, Math.round(s));
  const px = (dx: number, dy: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(Math.round(dx * u), Math.round(dy * u), w * u, h * u);
  };
  // Crossed wooden chopsticks sticking out of top
  px(-2, -15, 2, 10, '#8c5a28'); px(-1, -15, 1, 10, '#c89250');
  px(2, -14, 2, 9, '#8c5a28'); px(3, -14, 1, 9, '#c89250');
  // Wire handle loop arching behind
  px(-8, -7, 1, 8, '#6a7076'); px(7, -7, 1, 8, '#6a7076');
  // Open folded white oyster-pail flaps
  px(-10, -7, 20, 4, '#241818');
  px(-9, -6, 18, 3, '#f6f2ea');
  px(-10, -5, 4, 2, '#e4dcd0'); px(6, -5, 4, 2, '#e4dcd0');
  // Mound of golden lo mein noodles spilling out
  px(-7, -8, 14, 4, '#c88a1e');
  px(-6, -9, 12, 3, '#f4d048');
  px(-5, -8, 3, 1, '#ffe88a'); px(1, -8, 4, 1, '#ffe88a');
  px(-3, -6, 6, 1, '#d89a28');
  // Crisp green scallion flecks & red chili bits
  px(-4, -8, 1, 1, '#2f9838'); px(2, -7, 1, 1, '#2f9838'); px(0, -8, 1, 1, '#d82820');
  // Main tapered white takeout carton body (dark outline + shadow side + front face)
  px(-8, -3, 16, 13, '#241818');
  px(-7, -2, 14, 11, '#fffaf0');
  px(3, -2, 4, 11, '#dfd6c6'); // right shadow fold
  // Classic crimson bands & pagoda motif on front of carton
  px(-7, -1, 14, 2, '#c8221e');
  px(-7, 7, 14, 2, '#c8221e');
  // Stylized red pagoda roof + pillars
  px(-5, 2, 8, 1, '#c8221e');
  px(-4, 1, 6, 1, '#c8221e');
  px(-3, 3, 1, 3, '#c8221e'); px(0, 3, 1, 3, '#c8221e');
  px(-3, 4, 4, 1, '#f2c230'); // gold lantern glow inside
  // Subtle carton fold crease lines
  px(-2, -2, 1, 11, 'rgba(0,0,0,0.12)');
  px(3, -2, 1, 11, 'rgba(0,0,0,0.22)');
  g.restore();
}

/** Traditional crimson double-border with fret/key corners for Kowloon Noodles. */
function drawCrimsonFrame(g: Pen, w: number, h: number) {
  g.strokeStyle = '#b82420';
  g.lineWidth = 3;
  g.strokeRect(2.5, 2.5, w - 5, h - 5);
  g.strokeStyle = '#f2c230';
  g.lineWidth = 1;
  g.strokeRect(5.5, 5.5, w - 11, h - 11);
  // Corner fret L-brackets
  g.fillStyle = '#b82420';
  for (const [cx, cy, sx, sy] of [[4, 4, 1, 1], [w - 5, 4, -1, 1], [4, h - 5, 1, -1], [w - 5, h - 5, -1, -1]]) {
    g.fillRect(cx, cy, sx * 8, sy * 2);
    g.fillRect(cx, cy, sx * 2, sy * 8);
  }
}

function paintStreetSide(g: Pen, w: number, h: number, d: FoodTruckDesign, r: Rng) {
  if (d.id === 'tacos') {
    // Burnt-orange desert sky with repeating saguaro cactus pattern & papel-picado flags
    g.fillStyle = '#d4601e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e07a2c'; g.fillRect(0, 0, w, 34);
    g.fillStyle = '#b84218'; g.fillRect(0, 58, w, h - 58); // terracotta desert ground
    g.fillStyle = '#f4cf38'; g.fillRect(0, 57, w, 2);
    // Repeating varied-height cactus pattern across background
    for (const [cx, by, sc, fl] of [[14, 72, 2, true], [40, 62, 1, false], [62, 74, 2, true], [98, 63, 1, true], [134, 72, 2, false], [160, 62, 1, true], [180, 74, 2, true]] as const) {
      drawCactus(g, cx, by, sc, fl);
    }
    drawPapelPicado(g, w, 0, 9);
    // Small taco badge bottom-left + bold centered-high lettering
    drawEmblem(g, 'taco', 34, 52, 26);
    pxText(g, d.name, 102, 28, 128, 28, '#fff6dc', '#182c16');
    g.fillStyle = '#1f6e32'; g.fillRect(62, 42, 86, 18);
    g.strokeStyle = '#f4cf38'; g.lineWidth = 1.5; g.strokeRect(62.5, 42.5, 85, 17);
    pxText(g, d.short, 105, 51, 78, 16, '#ffe66a', '#0f2814');
    pxText(g, d.tagline, 105, 73, 118, 9, '#fff6e0', 'rgba(0,0,0,0.65)');
    drawSticker(g, 'hot', 8, h - 22);
    drawSticker(g, 'cash', w - 26, h - 22);
  } else if (d.id === 'chicken') {
    // Candy-red sunburst + LARGE cartoonish chicken mascot on left + checkered bottom border
    g.fillStyle = '#b01622'; g.fillRect(0, 0, w, h);
    drawSunburst(g, 48, 38, 160, 14, 'rgba(240,194,46,0.28)');
    drawCheckers(g, 0, 71, w, 17, 6, '#f6eed8', '#221414');
    g.fillStyle = '#f0c22e'; g.fillRect(0, 69, w, 3);
    drawCartoonChicken(g, 50, 42, 2.0, false);
    pxText(g, d.name, 134, 24, 108, 26, '#fff8e6', '#1c0c0c');
    g.fillStyle = '#f0c22e'; g.fillRect(88, 37, 94, 19);
    g.strokeStyle = '#1c0c0c'; g.lineWidth = 2; g.strokeRect(88, 37, 94, 19);
    pxText(g, d.short, 135, 47, 86, 17, '#1c0c0c');
    pxText(g, d.tagline, 135, 62, 92, 9, '#fff0c4', '#2a0c0c');
    drawSticker(g, 'cash', w - 24, h - 19);
  } else if (d.id === 'halal') {
    // Royal blue upper / diamond tile waist band / taxi-yellow lower, symmetrical centered crest
    g.fillStyle = '#14459c'; g.fillRect(0, 0, w, 51);
    g.fillStyle = '#d6ae1c'; g.fillRect(0, 51, w, h - 51);
    drawDiamondBand(g, 49, w, 11);
    // Centered arched blue & gold crest plaque
    g.fillStyle = '#0d2e6e';
    g.beginPath(); g.arc(w / 2, 34, 46, Math.PI, 0); g.lineTo(w / 2 + 46, 52); g.lineTo(w / 2 - 46, 52); g.closePath(); g.fill();
    g.strokeStyle = '#f5d238'; g.lineWidth = 2; g.stroke();
    // Crescent moon & stars flanking crest
    g.fillStyle = '#ffe052';
    g.beginPath(); g.arc(w / 2, 13, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0d2e6e';
    g.beginPath(); g.arc(w / 2 + 2.5, 12, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffe052';
    for (const [sx, sy] of [[24, 16], [34, 28], [168, 16], [158, 28]]) g.fillRect(sx, sy, 3, 3);
    pxText(g, d.name, w / 2, 29, 136, 25, '#ffffff', '#0a1e44');
    g.fillStyle = '#d82820'; g.fillRect(60, 41, 72, 15);
    g.strokeStyle = '#f5d238'; g.lineWidth = 1.5; g.strokeRect(60.5, 41.5, 71, 14);
    pxText(g, d.short, w / 2, 49, 66, 13, '#ffffff', '#3a0a0a');
    drawEmblem(g, 'halal', 26, 73, 22);
    pxText(g, d.tagline, w / 2, 73, 100, 11, '#0d2e6e', '#fff6c8');
    drawSticker(g, 'cash', w - 26, h - 22);
  } else if (d.id === 'coffee') {
    // Full starry midnight sky — FLIPPED layout: neon plaque LEFT, owl-on-mug RIGHT
    g.fillStyle = '#141c42'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f2b5e'; g.fillRect(0, 0, w, 40);
    // Twinkling pixel stars
    for (let i = 0; i < 28; i++) {
      g.fillStyle = i % 3 ? 'rgba(255,244,196,0.72)' : '#ffd470';
      const sz = i % 5 === 0 ? 2 : 1;
      g.fillRect(r.int(4, w - 4), r.int(3, h - 18), sz, sz);
    }
    // Glowing amber crescent moon upper-left
    g.fillStyle = '#ffd268';
    g.beginPath(); g.arc(20, 17, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1f2b5e';
    g.beginPath(); g.arc(24, 15, 8, 0, Math.PI * 2); g.fill();
    // Retro double-bordered neon plaque on the LEFT
    g.fillStyle = '#1a1510'; g.fillRect(14, 24, 106, 42);
    g.strokeStyle = '#d98a2b'; g.lineWidth = 2; g.strokeRect(14, 24, 106, 42);
    g.strokeStyle = '#ffdf9a'; g.lineWidth = 1; g.strokeRect(17, 27, 100, 36);
    pxText(g, d.name, 67, 38, 94, 20, '#fff0d4', '#1a120a');
    pxText(g, d.short, 67, 54, 92, 16, '#ffb84a', '#1a120a');
    // Large owl-on-mug + donut artwork on the RIGHT
    drawOwlMug(g, 154, 46, 3);
    // Thin amber pinstripe & bottom tagline
    g.fillStyle = '#d98a2b'; g.fillRect(0, 72, w, 2);
    pxText(g, d.tagline, 67, 80, 110, 9, '#f5e0b8', '#0c1028');
    drawSticker(g, 'cash', w - 26, h - 14);
  } else if (d.id === 'burgers') {
    // Racing green, checkered top trim, bold diagonal amber/red racing stripes, stacked SMASH / YARD left, giant burger right
    g.fillStyle = '#1c5938'; g.fillRect(0, 0, w, h);
    drawCheckers(g, 0, 0, w, 8, 4, '#f2d99b', '#142e20');
    // Twin bold diagonal racing stripes sweeping across the middle
    g.save();
    g.fillStyle = '#e89f1e';
    g.beginPath(); g.moveTo(64, h); g.lineTo(104, 8); g.lineTo(122, 8); g.lineTo(82, h); g.closePath(); g.fill();
    g.fillStyle = '#d83b24';
    g.beginPath(); g.moveTo(86, h); g.lineTo(126, 8); g.lineTo(140, 8); g.lineTo(100, h); g.closePath(); g.fill();
    g.restore();
    // Stacked stencil wordmark on the LEFT
    pxText(g, 'SMASH', 46, 26, 80, 26, '#fff6dc', '#0e2418');
    pxText(g, 'YARD', 46, 46, 80, 24, '#ffd04c', '#0e2418');
    g.fillStyle = '#d83b24'; g.fillRect(10, 60, 74, 15);
    pxText(g, d.short, 47, 68, 68, 12, '#ffffff', '#2a0c08');
    // Starburst + giant double cheeseburger on the RIGHT
    drawSunburst(g, 148, 43, 44, 10, 'rgba(255,214,72,0.28)');
    drawBigBurger(g, 148, 43, 3.2);
    pxText(g, d.tagline, 140, 79, 96, 8, '#fff6dc', '#0e2418');
    drawSticker(g, 'hot', 8, 8);
    drawSticker(g, 'cash', w - 24, h - 14);
  } else {
    // KOWLOON NOODLES: cream body with crimson double border + fret corners + LARGE diagonal takeout carton
    g.fillStyle = '#eae2d2'; g.fillRect(0, 0, w, h);
    drawCrimsonFrame(g, w, h);
    // Subtle gold diagonal accent ribbon behind carton
    g.fillStyle = 'rgba(242,194,48,0.28)';
    g.beginPath(); g.moveTo(8, h - 6); g.lineTo(54, 6); g.lineTo(94, 6); g.lineTo(48, h - 6); g.closePath(); g.fill();
    // LARGE takeout noodle carton tilted diagonally across the side
    drawNoodleCarton(g, 52, 48, 2.7, -0.36);
    // Upper-right bold crimson title + gold shadow, red seal stamp NOODLES
    pxText(g, d.name, 138, 28, 96, 26, '#b82420', '#f6dc84');
    g.fillStyle = '#b82420'; g.fillRect(98, 42, 80, 18);
    g.strokeStyle = '#f2c230'; g.lineWidth = 1.5; g.strokeRect(98.5, 42.5, 79, 17);
    pxText(g, d.short, 138, 51, 72, 14, '#ffe684', '#380a08');
    pxText(g, d.tagline, 138, 70, 88, 9, '#6e1c14');
    drawSticker(g, 'hot', w - 24, h - 16);
  }
  applyWear(g, w, h, r);
}

function paintServeSide(g: Pen, w: number, h: number, d: FoodTruckDesign, r: Rng) {
  if (d.id === 'tacos') {
    g.fillStyle = '#d4601e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#b84218'; g.fillRect(0, 58, w, h - 58);
    g.fillStyle = '#f4cf38'; g.fillRect(0, 57, w, 2);
    for (const [cx, by, sc] of [[12, 80, 1], [34, 82, 1], [76, 82, 1], [116, 82, 1], [164, 80, 1], [184, 82, 1]] as const) {
      drawCactus(g, cx, by, sc, cx > 50);
    }
    drawPapelPicado(g, w, 0, 8);
    g.fillStyle = '#1f6e32'; g.fillRect(88, 66, 88, 14);
    pxText(g, `${d.name} • ${d.short}`, 132, 73, 84, 9, '#ffe66a', '#0f2814');
  } else if (d.id === 'chicken') {
    g.fillStyle = '#b01622'; g.fillRect(0, 0, w, h);
    drawSunburst(g, 30, 34, 70, 10, 'rgba(240,194,46,0.22)');
    drawCheckers(g, 0, 74, w, 14, 5, '#f6eed8', '#221414');
    g.fillStyle = '#f0c22e'; g.fillRect(0, 71, w, 3);
    drawCartoonChicken(g, 32, 62, 1.3, true);
    g.fillStyle = '#1c0c0c'; g.fillRect(88, 59, 94, 12);
    pxText(g, `${d.name} • ${d.tagline}`, 135, 65, 88, 8.5, '#ffe66a');
  } else if (d.id === 'halal') {
    g.fillStyle = '#14459c'; g.fillRect(0, 0, w, 58);
    g.fillStyle = '#d6ae1c'; g.fillRect(0, 58, w, h - 58);
    drawDiamondBand(g, 56, w, 10);
    pxText(g, `${d.name} ${d.short}`, 132, 76, 108, 10, '#0d2e6e', '#fff6c8');
  } else if (d.id === 'coffee') {
    g.fillStyle = '#141c42'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) {
      g.fillStyle = 'rgba(255,244,196,0.68)';
      g.fillRect(r.int(2, w - 2), r.int(2, h - 10), 1, 1);
    }
    g.fillStyle = '#d98a2b'; g.fillRect(0, 66, w, 2);
    pxText(g, `${d.name} • ${d.tagline}`, 132, 76, 112, 9, '#f5e0b8', '#0c1028');
  } else if (d.id === 'burgers') {
    g.fillStyle = '#1c5938'; g.fillRect(0, 0, w, h);
    drawCheckers(g, 0, 0, w, 7, 4, '#f2d99b', '#142e20');
    g.fillStyle = '#e89f1e';
    g.beginPath(); g.moveTo(92, h); g.lineTo(118, 56); g.lineTo(132, 56); g.lineTo(106, h); g.closePath(); g.fill();
    g.fillStyle = '#d83b24';
    g.beginPath(); g.moveTo(110, h); g.lineTo(136, 56); g.lineTo(148, 56); g.lineTo(122, h); g.closePath(); g.fill();
    pxText(g, `${d.name} ${d.short}`, 136, 73, 102, 10, '#fff6dc', '#0e2418');
  } else {
    g.fillStyle = '#eae2d2'; g.fillRect(0, 0, w, h);
    drawCrimsonFrame(g, w, h);
    // Red lantern dots & tagline under counter
    for (const lx of [106, 176]) {
      g.fillStyle = '#c8221e'; g.beginPath(); g.arc(lx, 73, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f2c230'; g.fillRect(lx - 1, 68, 2, 2);
    }
    pxText(g, d.tagline, 141, 73, 58, 9, '#8c1c16');
  }
  drawSticker(g, 'grade', 58, 60);
  drawSticker(g, 'cash', 164, 62);
  // Grease runs heavily under the serving hatch counter (right two-thirds of serve panel, z=+0.95..-0.28)
  applyWear(g, w, h, r, [96, 188, 58]);
}

function paintRear(g: Pen, w: number, h: number, d: FoodTruckDesign, r: Rng) {
  if (d.id === 'tacos') {
    g.fillStyle = '#d4601e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#b84218'; g.fillRect(0, 62, w, h - 62);
    g.fillStyle = '#f4cf38'; g.fillRect(0, 61, w, 2);
    drawPapelPicado(g, w, 0, 8);
    drawCactus(g, 18, 70, 2, true);
    drawCactus(g, w - 18, 70, 2, true);
    pxText(g, d.name, w / 2, 22, w - 20, 19, '#fff6dc', '#182c16');
    drawEmblem(g, 'taco', w / 2, 48, 26);
    g.fillStyle = '#1f6e32'; g.fillRect(14, 68, w - 28, 13);
    pxText(g, 'TACOS • OPEN LATE', w / 2, 74.5, w - 32, 8, '#ffe66a', '#0f2814');
  } else if (d.id === 'chicken') {
    g.fillStyle = '#b01622'; g.fillRect(0, 0, w, h);
    drawSunburst(g, w / 2, 46, 80, 12, 'rgba(240,194,46,0.28)');
    drawCheckers(g, 0, 72, w, 16, 5, '#f6eed8', '#221414');
    pxText(g, d.name, w / 2, 16, w - 12, 18, '#fff8e6', '#1c0c0c');
    drawCartoonChicken(g, w / 2, 60, 2, true);
    pxText(g, 'OPEN LATE', w / 2, 79, w - 20, 8, '#ffe66a', '#1c0c0c');
  } else if (d.id === 'halal') {
    g.fillStyle = '#d6ae1c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0d2e6e';
    g.beginPath(); g.arc(w / 2, 42, 42, Math.PI, 0); g.lineTo(w / 2 + 42, 66); g.lineTo(w / 2 - 42, 66); g.closePath(); g.fill();
    g.strokeStyle = '#f5d238'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#ffe052'; g.beginPath(); g.arc(w / 2, 16, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0d2e6e'; g.beginPath(); g.arc(w / 2 + 2.5, 15, 5, 0, Math.PI * 2); g.fill();
    pxText(g, d.name, w / 2, 34, w - 18, 17, '#ffffff', '#0a1e44');
    g.fillStyle = '#d82820'; g.fillRect(24, 45, w - 48, 14);
    pxText(g, d.short, w / 2, 52, w - 54, 12, '#ffffff', '#3a0a0a');
    drawDiamondBand(g, 74, w, 9);
    g.fillStyle = '#0d2e6e'; g.fillRect(28, 63, w - 56, 10);
    pxText(g, 'OPEN LATE', w / 2, 68, w - 60, 7, '#ffe052');
  } else if (d.id === 'coffee') {
    g.fillStyle = '#141c42'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) {
      g.fillStyle = i % 3 ? 'rgba(255,244,196,0.72)' : '#ffd470';
      g.fillRect(r.int(4, w - 4), r.int(3, h - 14), 1, 1);
    }
    g.fillStyle = '#1a1510'; g.fillRect(10, 8, w - 20, 22);
    g.strokeStyle = '#d98a2b'; g.lineWidth = 1.5; g.strokeRect(10, 8, w - 20, 22);
    pxText(g, d.name, w / 2, 19, w - 26, 15, '#fff0d4');
    drawOwlMug(g, w / 2, 54, 2.3);
    g.fillStyle = '#d98a2b'; g.fillRect(0, 71, w, 2);
    pxText(g, 'OPEN LATE', w / 2, 80, w - 16, 8, '#f5e0b8');
  } else if (d.id === 'burgers') {
    g.fillStyle = '#1c5938'; g.fillRect(0, 0, w, h);
    drawCheckers(g, 0, 0, w, 6, 4, '#f2d99b', '#142e20');
    // Twin vertical racing stripes down center seam
    g.fillStyle = '#e89f1e'; g.fillRect(w / 2 - 14, 6, 10, h - 6);
    g.fillStyle = '#d83b24'; g.fillRect(w / 2 + 4, 6, 10, h - 6);
    pxText(g, d.name, w / 2, 20, w - 10, 18, '#fff6dc', '#0e2418');
    drawBigBurger(g, w / 2, 48, 2.3);
    g.fillStyle = '#d83b24'; g.fillRect(18, 69, w - 36, 13);
    pxText(g, 'BURGERS', w / 2, 75.5, w - 42, 11, '#ffffff', '#2a0c08');
  } else {
    g.fillStyle = '#eae2d2'; g.fillRect(0, 0, w, h);
    drawCrimsonFrame(g, w, h);
    pxText(g, d.name, w / 2, 18, w - 14, 18, '#b82420', '#f6dc84');
    drawNoodleCarton(g, w / 2, 46, 1.85, -0.22);
    g.fillStyle = '#b82420'; g.fillRect(10, 68, w - 20, 14);
    pxText(g, 'NOODLES • OPEN LATE', w / 2, 75, w - 24, 8, '#ffe684', '#380a08');
  }
  // Rear door center split seam + rubber hinges + latch
  g.fillStyle = '#18181a';
  g.fillRect(Math.floor(w / 2) - 1, 0, 2, h);
  g.fillStyle = '#8a9096';
  for (const hy of [16, 62]) { g.fillRect(1, hy, 4, 5); g.fillRect(w - 5, hy, 4, 5); }
  g.fillRect(Math.floor(w / 2) - 6, 46, 3, 10);
  g.fillRect(Math.floor(w / 2) + 3, 46, 3, 10);
  // Bumper stickers
  drawSticker(g, 'grade', 8, 42);
  drawSticker(g, 'cash', w - 26, 54);
  applyWear(g, w, h, r);
}

function paintBrow(g: Pen, w: number, h: number, d: FoodTruckDesign, r: Rng) {
  if (d.id === 'chicken') {
    g.fillStyle = '#b01622'; g.fillRect(0, 0, w, h);
    drawCheckers(g, 0, 0, w, 4, 4, '#f6eed8', '#221414');
    drawCheckers(g, 0, h - 4, w, 4, 4, '#f6eed8', '#221414');
    pxText(g, `${d.name} ${d.short}`, w / 2, h / 2 + 1, w - 8, 12, '#fff8e6', '#1c0c0c');
  } else if (d.id === 'noodles') {
    g.fillStyle = '#eae2d2'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b82420'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    g.strokeStyle = '#f2c230'; g.lineWidth = 1; g.strokeRect(3, 3, w - 6, h - 6);
    pxText(g, `${d.name} ${d.short}`, w / 2, h / 2 + 1, w - 12, 13, '#b82420', '#f6dc84');
  } else if (d.id === 'burgers') {
    g.fillStyle = '#1c5938'; g.fillRect(0, 0, w, h);
    drawCheckers(g, 0, 0, w, 4, 4, '#f2d99b', '#142e20');
    g.fillStyle = '#d83b24'; g.fillRect(0, h - 3, w, 3);
    pxText(g, `${d.name} ${d.short}`, w / 2, h / 2 + 1, w - 8, 13, '#ffd04c', '#0e2418');
  } else if (d.id === 'coffee') {
    g.fillStyle = '#141c42'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d98a2b'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    g.fillStyle = '#ffd268'; g.fillRect(5, 5, 2, 2); g.fillRect(w - 7, h - 7, 2, 2);
    pxText(g, `${d.name} ${d.short}`, w / 2, h / 2 + 1, w - 12, 13, '#fff0d4', '#1a120a');
  } else if (d.id === 'halal') {
    g.fillStyle = '#14459c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f5d238'; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2);
    g.fillStyle = '#d82820'; g.fillRect(0, 2, w, 2); g.fillRect(0, h - 4, w, 2);
    pxText(g, `${d.name} ${d.short}`, w / 2, h / 2 + 1, w - 8, 13, '#ffffff', '#0a1e44');
  } else {
    g.fillStyle = '#d4601e'; g.fillRect(0, 0, w, h);
    drawPapelPicado(g, w, 0, 5);
    g.fillStyle = '#1f6e32'; g.fillRect(0, h - 3, w, 3);
    pxText(g, `${d.name} ${d.short}`, w / 2, h / 2 + 2, w - 8, 13, '#fff6dc', '#182c16');
  }
  // Light weather/bug specks
  for (let i = 0; i < 14; i++) {
    g.fillStyle = 'rgba(28,22,16,0.22)';
    g.fillRect(r.int(2, w - 4), r.int(2, h - 4), r.int(1, 2), 1);
  }
}

function paintAwning(g: Pen, w: number, h: number, d: FoodTruckDesign, r: Rng) {
  const n = 8, sw = w / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = css(i % 2 ? d.stripeB : d.stripeA);
    g.fillRect(Math.floor(i * sw), 0, Math.ceil(sw) + 1, h);
  }
  // Subtle canvas weave & sun fade
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  for (let i = 0; i < 24; i++) {
    g.fillStyle = 'rgba(40,34,24,0.16)';
    g.fillRect(r.int(0, w - 6), r.int(0, h - 4), r.int(3, 8), r.int(1, 3));
  }
}

function paintValance(g: Pen, w: number, h: number, d: FoodTruckDesign) {
  const n = 8, sw = w / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = css(i % 2 ? d.stripeB : d.stripeA);
    g.fillRect(Math.floor(i * sw), 0, Math.ceil(sw) + 1, h);
  }
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(0, 0, w, 2);
  g.fillRect(0, h - 1, w, 1);
  pxText(g, `${d.short} • ${d.tagline}`, w / 2, h / 2 + 1, w - 8, 9, '#ffffff', '#111111');
}

function paintMenu(g: Pen, w: number, h: number, d: FoodTruckDesign) {
  // Backlit menu board frame
  g.fillStyle = css(d.boardBg);
  g.fillRect(0, 0, w, h);
  g.strokeStyle = css(d.accent);
  g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, w - 3, h - 3);
  g.fillStyle = css(d.trim);
  g.fillRect(3, 3, w - 6, 15);
  pxText(g, d.short, w / 2, 11, w - 12, 11, '#ffffff', '#111111');
  // Four crisp menu rows with prices
  d.menu.forEach(([item, price], i) => {
    const y = 26 + i * 11;
    pxText(g, item, 7, y, 60, 8, css(d.boardInk), undefined, 'left');
    pxText(g, price, w - 7, y, 22, 8, '#ffffff', undefined, 'right');
    if (i < 3) { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(6, y + 5, w - 12, 1); }
  });
}

function paintRoofSign(g: Pen, w: number, h: number, d: FoodTruckDesign) {
  g.fillStyle = css(d.accent);
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#181410';
  g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, w - 3, h - 3);
  pxText(g, `${d.name} ${d.short}`, w / 2, h / 2 + 1, w - 12, 17, '#181210');
}

function paintHatch(g: Pen, w: number, h: number, d: FoodTruckDesign, r: Rng) {
  // Warm glowing kitchen interior visible through serving window
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#fff2b8');
  bg.addColorStop(0.28, '#ffcf74');
  bg.addColorStop(1, '#9c6228');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // Fluorescent tube glow bar at top
  g.fillStyle = '#fffff0';
  g.fillRect(10, 3, w - 20, 4);
  // Back wall tile & stainless hood
  g.fillStyle = '#70685c';
  g.fillRect(0, 14, w, 6);
  g.fillStyle = '#484038';
  g.fillRect(0, 20, w, h - 20);
  // Hanging ticket rail & condiment bottles & warmer pans
  g.fillStyle = '#e8e2d0';
  for (let i = 0; i < 4; i++) g.fillRect(14 + i * 16, 12, 9, 10);
  // Warm silhouette pots/pans/equipment
  g.fillStyle = '#2c2620';
  g.fillRect(6, 26, 26, 22);
  g.fillStyle = '#9aa0a6';
  g.fillRect(42, 34, 62, 18); // counter/warmer
  g.fillStyle = css(d.accent);
  g.fillRect(48, 30, 8, 8);
  g.fillStyle = css(d.trim);
  g.fillRect(60, 28, 8, 10);
  // Napkin dispenser & squeeze bottles
  g.fillStyle = '#d82820'; g.fillRect(80, 30, 5, 10);
  g.fillStyle = '#f0cc28'; g.fillRect(87, 30, 5, 10);
  g.fillStyle = '#f0ece0'; g.fillRect(96, 32, 10, 10);
  // Slight glass/frame shadow at edges
  g.strokeStyle = 'rgba(20,16,12,0.75)';
  g.lineWidth = 4;
  g.strokeRect(2, 2, w - 4, h - 4);
  void r;
}

function paintCounter(g: Pen, w: number, h: number, r: Rng) {
  // Scratched brushed stainless steel serving shelf
  g.fillStyle = '#adb2b8';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    g.fillStyle = y % 4 ? 'rgba(255,255,255,0.16)' : 'rgba(30,34,38,0.12)';
    g.fillRect(0, y, w, 1);
  }
  // Scratches, grease spots, and condiment rings
  for (let i = 0; i < 18; i++) {
    g.fillStyle = r.chance(0.5) ? 'rgba(240,244,248,0.35)' : 'rgba(40,42,46,0.26)';
    g.fillRect(r.int(0, w - 16), r.int(0, h - 1), r.int(6, 22), 1);
  }
  for (let i = 0; i < 5; i++) {
    g.fillStyle = 'rgba(62,44,22,0.28)';
    g.beginPath();
    g.arc(r.range(10, w - 10), r.range(4, h - 4), r.range(2, 5), 0, Math.PI * 2);
    g.fill();
  }
}

/** Builds ONE shared low-resolution atlas containing every painted panel for all food truck designs. */
export function buildFoodTruckAtlas(): FoodTruckAtlas {
  const sheet = new Sheet(1024);
  const trucks: TruckCells[] = FOOD_TRUCKS.map((d, idx) => {
    const r = (off: number) => new Rng(771 + idx * 131 + off);
    return {
      street: sheet.cell(...SZ.street, (g, w, h) => paintStreetSide(g, w, h, d, r(1))),
      serve: sheet.cell(...SZ.serve, (g, w, h) => paintServeSide(g, w, h, d, r(2))),
      rear: sheet.cell(...SZ.rear, (g, w, h) => paintRear(g, w, h, d, r(3))),
      brow: sheet.cell(...SZ.brow, (g, w, h) => paintBrow(g, w, h, d, r(4))),
      awning: sheet.cell(...SZ.awning, (g, w, h) => paintAwning(g, w, h, d, r(5))),
      valance: sheet.cell(...SZ.valance, (g, w, h) => paintValance(g, w, h, d)),
      menu: sheet.cell(...SZ.menu, (g, w, h) => paintMenu(g, w, h, d)),
      roof: sheet.cell(...SZ.roof, (g, w, h) => paintRoofSign(g, w, h, d)),
      hatch: sheet.cell(...SZ.hatch, (g, w, h) => paintHatch(g, w, h, d, r(6))),
      counter: sheet.cell(...SZ.counter, (g, w, h) => paintCounter(g, w, h, r(7))),
      counterEdge: sheet.cell(...SZ.counterEdge, (g, w, h) => paintCounter(g, w, h, r(8))),
    };
  });
  const tex = sheet.finish();
  const material = sheetMaterial(tex);
  return {
    sheet,
    material,
    trucks,
    dispose() {
      tex.dispose();
      material.dispose();
    },
  };
}

/**
 * Adds all textured panels for one food truck at world position `(x, y, z)` facing `yaw` (0 looks along -z).
 * Serving side is +x (curb/pavement), matching `carData.ts` step van dimensions verified by probe:
 * - Cargo walls at x = ±0.956 (panels placed at ±0.972, clear of wheel arch y >= 0.68)
 * - Rear doors at z = +2.607 (panel placed at +2.625)
 * - Windshield brow at z = -1.335 (panel placed at -1.355)
 * - Menu board & hatch use high `aLit` so they glow warmly after dark; art stays readable (~0.45-0.60).
 */
export function addFoodTruckPanels(
  panels: Panels,
  atlas: FoodTruckAtlas,
  x: number,
  y: number,
  z: number,
  yaw: number,
  tint: number,
) {
  const tc = atlas.trucks[foodTruckStyle(tint)];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  // Car local (lx, ly, lz) -> world: matching car yaw=0 facing -z.
  const pt = (lx: number, ly: number, lz: number): [number, number, number] => [
    x + c * lx + s * lz,
    y + ly,
    z - s * lx + c * lz,
  ];
  const vec = (dx: number, dy: number, dz: number): [number, number, number] => [
    c * dx + s * dz,
    dy,
    -s * dx + c * dz,
  ];

  // 1. Street side (-x outward, viewer faces +x so left->right is -z -> +z; (-z)x(+y)=-x -> (+z)x(+y)=-x)
  panels.add(tc.street, pt(-0.972, 0.69, -0.28), vec(0, 0, 2.84), vec(0, 1.42, 0), 0.56);

  // 2. Serving side (+x outward, viewer faces -x so left->right is +z -> -z; (-z)x(+y)=+x)
  panels.add(tc.serve, pt(0.972, 0.69, 2.56), vec(0, 0, -2.84), vec(0, 1.42, 0), 0.56);
  // Glowing hatch interior window (car z = -0.75..+0.95, y = 1.12..1.98)
  panels.add(tc.hatch, pt(1.012, 1.15, 0.92), vec(0, 0, -1.64), vec(0, 0.80, 0), 0.98);
  // Worn stainless counter top (+y outward) & front lip (+x outward)
  panels.add(tc.counter, pt(1.31, 1.145, 1.00), vec(0, 0, -1.80), vec(-0.34, 0, 0), 0.60);
  panels.add(tc.counterEdge, pt(1.318, 1.07, 1.00), vec(0, 0, -1.80), vec(0, 0.075, 0), 0.56);

  // 3. Striped printed awning (top + underside + front valance with lettering)
  // Slopes from (x=0.97, y=2.14) to (x=1.76, y=1.96), car z = -0.83..+1.05
  panels.add(tc.awning, pt(1.76, 1.965, 1.05), vec(0, 0, -1.88), vec(-0.79, 0.18, 0), 0.62);
  panels.add(tc.awning, pt(0.97, 2.13, 1.05), vec(0, 0, -1.88), vec(0.79, -0.18, 0), 0.74);
  panels.add(tc.valance, pt(1.78, 1.86, 1.05), vec(0, 0, -1.88), vec(0, 0.105, 0), 0.74);

  // 4. Backlit readable menu board mounted on serving side beside hatch (aft of hatch, facing pavement)
  panels.add(tc.menu, pt(0.992, 1.18, 2.34), vec(0, 0, -1.24), vec(0, 0.84, 0), 0.98);
  // A-frame menu board faces flush on the pavement stand (apex x=1.52,y=0.95 -> bases 1.72 and 1.32, car z=-1.55..-1.0)
  panels.add(tc.menu, pt(1.715, 0.12, -1.01), vec(0, 0, -0.53), vec(-0.175, 0.82, 0), 0.88);
  panels.add(tc.menu, pt(1.325, 0.12, -1.54), vec(0, 0, 0.53), vec(0.175, 0.82, 0), 0.88);

  // 5. Rear doors (+z outward, viewer faces -z so left->right is -x -> +x; (+x)x(+y)=+z)
  panels.add(tc.rear, pt(-0.94, 0.74, 2.628), vec(1.88, 0, 0), vec(0, 1.46, 0), 0.56);

  // 6. Front brow above windshield (-z outward, viewer faces +z so left->right is +x -> -x; (-x)x(+y)=-z)
  panels.add(tc.brow, pt(0.90, 2.02, -1.355), vec(-1.80, 0, 0), vec(0, 0.30, 0), 0.78);

  // 7. Glowing roof sign box (sides + front/back ends, x = ±0.56, y = 2.34..2.72, car z = -0.50..+0.90)
  panels.add(tc.roof, pt(0.568, 2.34, 0.90), vec(0, 0, -1.40), vec(0, 0.38, 0), 0.92);
  panels.add(tc.roof, pt(-0.568, 2.34, -0.50), vec(0, 0, 1.40), vec(0, 0.38, 0), 0.92);
  panels.add(tc.brow, pt(0.55, 2.34, -0.515), vec(-1.10, 0, 0), vec(0, 0.38, 0), 0.88);
  panels.add(tc.brow, pt(-0.55, 2.34, 0.915), vec(1.10, 0, 0), vec(0, 0.38, 0), 0.88);
}
