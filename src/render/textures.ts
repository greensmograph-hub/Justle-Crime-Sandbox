import * as THREE from 'three';
import { Rng } from '../core/rng';
import { BUILDING_PICTURES } from '../assets/buildings';
import { PICTURES } from '../assets/streetFurniture';
import { TREE_PICTURES } from '../assets/trees';
import { HOME_TILES } from '../interiors/tiles/homes';
import { NIGHTLIFE_TILES } from '../interiors/tiles/nightlife';
import { SERVICE_TILES } from '../interiors/tiles/service';
import { SHOP_TILES } from '../interiors/tiles/shops';
import { TRADE_TILES } from '../interiors/tiles/trades';
import { WORK_TILES } from '../interiors/tiles/work';
import { FINE, Fine, S } from './surfaces';
import type { Tile } from './tile';

/** Ready-made pictures by tile. Those in `assets/private` may not be shared as files, so they are absent from a fresh copy of the code, and the tiles drawn below stand in. */
const PICKED: Record<string, string> = Object.assign({}, ...Object.values(import.meta.glob<Record<string, string>>('../assets/private/*.ts', { eager: true, import: 'default' })));
const ALL: Record<string, string> = { ...PICTURES, ...TREE_PICTURES, ...PICKED, ...BUILDING_PICTURES };

/** Every surface is a 128px tile painted at start-up into one texture array, so the whole city shares a single material. */
const BASE = [
  'white', 'asphalt', 'sidewalk', 'grass', 'brick', 'brickWin', 'panel', 'panelWin', 'tower', 'siding', 'sidingWin', 'metal', 'metalWin',
  'roof', 'door', 'wood', 'tiles', 'shelf', 'plaster', 'awning', 'leaves', 'water', 'cloth', 'bed', 'crate', 'line', 'paving',
  'fabric', 'grain', 'carton', 'steel', 'bark', 'keys', 'dumpster', 'drumRust', 'kit', 'trees0', 'trees1', 'trees2', 'trees3', 'trees4', 'mesh',
  'web', 'stain', 'pale', 'paleWin', 'tripleWin', 'loftWin', 'gridWin', 'painted', 'paintedWin', 'shingle', 'rollup', 'garage',
] as const;
const EXTRA = { ...HOME_TILES, ...WORK_TILES, ...NIGHTLIFE_TILES, ...SHOP_TILES, ...SERVICE_TILES, ...TRADE_TILES };
export type Layer = (typeof BASE)[number] | keyof typeof EXTRA;
export const LAYERS: readonly Layer[] = [...BASE, ...(Object.keys(EXTRA) as (keyof typeof EXTRA)[])];
const INDEX = new Map(LAYERS.map((n, i) => [n, i]));
export const layer = (n: Layer) => INDEX.get(n)!;

type Ctx = CanvasRenderingContext2D;
/** Alpha below half marks window glass, which the shader lights up at night. Tiles without a full-size painting are drawn in 64 units and scaled up. */
function paint(name: Layer, g: Ctx, rng: Rng) {
  const f = FINE[name]; if (f) { f(new Fine(g, rng)); return; }
  g.save(); g.scale(S / 64, S / 64);
  const fill = (c: string, x = 0, y = 0, w = 64, h = 64) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const noise = (n: number, a: number) => { for (let i = 0; i < n * 5; i++) fill(rng.chance(0.5) ? `rgba(0,0,0,${a * 0.7 * rng.next()})` : `rgba(255,255,255,${a * 0.45 * rng.next()})`, rng.int(0, 127) / 2, rng.int(0, 127) / 2, rng.int(1, 2) / 2, 0.5); };
  const extra = (EXTRA as Record<string, Tile>)[name];
  if (extra) extra({ g, rng, fill, noise });
  else switch (name) {
    case 'white': fill('#fff'); break;
    case 'dumpster': case 'drumRust': case 'kit': default: fill('#4a4a4a'); break;
    case 'door': fill('#7c5a40'); noise(80, 0.2); fill('#5b412d', 8, 6, 20, 22); fill('#5b412d', 36, 6, 20, 22); fill('#5b412d', 8, 34, 20, 24); fill('#5b412d', 36, 34, 20, 24); fill('#d8b65a', 54, 30, 5, 5); break;
    case 'cloth': fill('#f0f0f0'); noise(200, 0.14); fill('rgba(0,0,0,.25)', 31, 0, 2, 64); fill('rgba(0,0,0,.18)', 0, 0, 64, 5); break;
  }
  g.restore();
}

/** Carries the colour of leaves out into the clear space round them, which a canvas leaves black, so that their edges don't go dark when they are blended. */
function bleed(px: Uint8ClampedArray) {
  for (let pass = 0, known = Uint8Array.from({ length: S * S }, (_, i) => (px[i * 4 + 3] > 100 ? 1 : 0)); pass < 6; pass++) {
    const next = known.slice();
    for (let i = 0; i < S * S; i++) {
      if (known[i]) continue; let n = 0, r = 0, g = 0, b = 0;
      for (const j of [i - 1, i + 1, i - S, i + S]) if (known[j]) { n++; r += px[j * 4]; g += px[j * 4 + 1]; b += px[j * 4 + 2]; }
      if (n) { px[i * 4] = r / n; px[i * 4 + 1] = g / n; px[i * 4 + 2] = b / n; next[i] = 1; }
    }
    known = next;
  }
}

export function buildTextureArray(): THREE.DataArrayTexture {
  const data = new Uint8Array(S * S * 4 * LAYERS.length), cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  LAYERS.forEach((n, i) => {
    g.clearRect(0, 0, S, S); paint(n, g, new Rng(1000 + i)); const px = g.getImageData(0, 0, S, S).data;
    // Threads and marks are one colour right through, so that only how much shows changes toward their edges.
    if (n === 'web' || n === 'stain') for (let j = 0; j < px.length; j += 4) px[j] = px[j + 1] = px[j + 2] = n === 'web' ? 255 : 200;
    data.set(px, i * S * S * 4);
  });
  const t = new THREE.DataArrayTexture(data, S, S, LAYERS.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  // Pictures take a moment to decode, so each fills its layer once it is ready. Until then the layer is a plain dark grey.
  void Promise.all(Object.entries(ALL).map(async ([n, src]) => {
    const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = S; const h = c.getContext('2d', { willReadFrequently: true })!;
    h.drawImage(im, 0, 0, S, S); const px = h.getImageData(0, 0, S, S).data; if (n in TREE_PICTURES) bleed(px); data.set(px, layer(n as Layer) * S * S * 4);
  })).then(() => { t.needsUpdate = true; });
  return t;
}
