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
    name: 'SMASHBOX',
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

function paintBodyBase(g: Pen, w: number, h: number, d: FoodTruckDesign) {
  g.fillStyle = css(d.body);
  g.fillRect(0, 0, w, h);
  // Two-tone lower band & trim stripe
  g.fillStyle = css(d.trim);
  g.fillRect(0, Math.round(h * 0.68), w, h - Math.round(h * 0.68));
  g.fillStyle = css(d.accent);
  g.fillRect(0, Math.round(h * 0.65), w, 3);
  g.fillStyle = css(d.trim);
  g.fillRect(0, 0, w, 4);
  g.fillStyle = css(d.accent);
  g.fillRect(0, 4, w, 2);
}

function paintStreetSide(g: Pen, w: number, h: number, d: FoodTruckDesign, r: Rng) {
  paintBodyBase(g, w, h, d);
  // Diagonal speed stripe behind emblem
  g.fillStyle = css(d.accent, 0.25);
  g.beginPath();
  g.moveTo(0, h * 0.65); g.lineTo(w * 0.24, 6); g.lineTo(w * 0.36, 6); g.lineTo(w * 0.12, h * 0.65);
  g.closePath(); g.fill();
  drawEmblem(g, d.emblem, 38, 34, 42);
  pxText(g, d.name, 126, 26, 118, 28, css(d.ink), '#111111');
  pxText(g, d.short, 126, 48, 118, 20, css(d.accent), '#111111');
  pxText(g, d.tagline, 96, 73, 160, 10, '#fff6e0', 'rgba(0,0,0,0.6)');
  drawSticker(g, 'cash', w - 26, h - 26);
  drawSticker(g, 'hot', 8, h - 24);
  applyWear(g, w, h, r);
}

function paintServeSide(g: Pen, w: number, h: number, d: FoodTruckDesign, r: Rng) {
  paintBodyBase(g, w, h, d);
  // Left half (rear of truck in serve-side view, behind hatch): bold brand + emblem
  drawEmblem(g, d.emblem, 32, 31, 34);
  pxText(g, d.name, 33, 52, 60, 12, css(d.ink), '#111111');
  pxText(g, d.short, 33, 72, 60, 13, css(d.accent), '#111111');
  // Under-hatch painted panel (right two-thirds, under counter at y ~ 40)
  pxText(g, d.tagline, 128, 72, 112, 10, '#fff6e0', 'rgba(0,0,0,0.6)');
  // Stickers near hatch edge
  drawSticker(g, 'grade', 58, 42);
  drawSticker(g, 'cash', 164, 48);
  // Grease runs heavily under the serving hatch counter (right two-thirds of serve panel, z=+0.95..-0.28)
  applyWear(g, w, h, r, [96, 188, 38]);
}

function paintRear(g: Pen, w: number, h: number, d: FoodTruckDesign, r: Rng) {
  paintBodyBase(g, w, h, d);
  // Painted rear door emblem & huge name
  pxText(g, d.name, w / 2, 19, w - 12, 20, css(d.ink), '#111111');
  pxText(g, d.short, w / 2, 35, w - 16, 16, css(d.accent), '#111111');
  drawEmblem(g, d.emblem, w / 2, 56, 30);
  pxText(g, 'OPEN LATE', w / 2, 77, w - 16, 9, '#fff6e0', 'rgba(0,0,0,0.65)');
  // Rear door center split seam + rubber hinges + latch
  g.fillStyle = '#18181a';
  g.fillRect(Math.floor(w / 2) - 1, 0, 2, h);
  g.fillStyle = '#8a9096';
  for (const hy of [16, 62]) { g.fillRect(1, hy, 4, 5); g.fillRect(w - 5, hy, 4, 5); }
  g.fillRect(Math.floor(w / 2) - 6, 46, 3, 10);
  g.fillRect(Math.floor(w / 2) + 3, 46, 3, 10);
  // Bumper hazard strips & stickers
  drawSticker(g, 'grade', 8, 42);
  drawSticker(g, 'cash', w - 26, 68);
  applyWear(g, w, h, r);
}

function paintBrow(g: Pen, w: number, h: number, d: FoodTruckDesign, r: Rng) {
  g.fillStyle = css(d.trim);
  g.fillRect(0, 0, w, h);
  g.fillStyle = css(d.accent);
  g.fillRect(0, 0, w, 2);
  g.fillRect(0, h - 2, w, 2);
  pxText(g, `${d.name} ${d.short}`, w / 2, h / 2 + 1, w - 8, 14, '#fff8e8', '#141210');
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
