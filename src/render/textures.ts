import * as THREE from 'three';
import { Rng } from '../core/rng';
import { PICTURES } from '../assets/streetFurniture';
import { HOME_TILES } from '../interiors/tiles/homes';
import { NIGHTLIFE_TILES } from '../interiors/tiles/nightlife';
import { SERVICE_TILES } from '../interiors/tiles/service';
import { SHOP_TILES } from '../interiors/tiles/shops';
import { TRADE_TILES } from '../interiors/tiles/trades';
import { WORK_TILES } from '../interiors/tiles/work';
import { FINE, Fine, S } from './surfaces';
import type { Tile } from './tile';

/** Every surface is a 128px tile painted at start-up into one texture array, so the whole city shares a single material. */
const BASE = [
  'white', 'asphalt', 'sidewalk', 'grass', 'brick', 'brickWin', 'panel', 'panelWin', 'tower', 'siding', 'sidingWin', 'metal', 'metalWin',
  'roof', 'door', 'wood', 'tiles', 'shelf', 'plaster', 'awning', 'leaves', 'water', 'face', 'cloth', 'bed', 'crate', 'carSide', 'carFront', 'carTop', 'line', 'paving',
  'fabric', 'grain', 'carton', 'steel', 'bark', 'sprig', 'keys', 'dumpster', 'drumRust', 'kit',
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
    case 'dumpster': case 'drumRust': case 'kit': fill('#4a4a4a'); break;
    case 'door': fill('#7c5a40'); noise(80, 0.2); fill('#5b412d', 8, 6, 20, 22); fill('#5b412d', 36, 6, 20, 22); fill('#5b412d', 8, 34, 20, 24); fill('#5b412d', 36, 34, 20, 24); fill('#d8b65a', 54, 30, 5, 5); break;
    case 'face': fill('#fff'); fill('#e6e0dc', 0, 48, 64, 16); fill('#1c1a1a', 14, 26, 10, 7); fill('#1c1a1a', 40, 26, 10, 7); fill('#fff', 16, 27, 3, 3); fill('#fff', 42, 27, 3, 3); fill('#6b5a55', 12, 20, 14, 3); fill('#6b5a55', 38, 20, 14, 3); fill('#c9b9b2', 28, 30, 8, 12); fill('#7a4a45', 22, 48, 20, 4); break;
    case 'cloth': fill('#f0f0f0'); noise(200, 0.14); fill('rgba(0,0,0,.25)', 31, 0, 2, 64); fill('rgba(0,0,0,.18)', 0, 0, 64, 5); break;
    case 'carSide': fill('#f4f4f4'); fill('rgba(0,0,0,.3)', 0, 52, 64, 12); fill('rgba(0,0,0,.35)', 31, 0, 1, 52); fill('#444', 36, 16, 6, 2); break;
    case 'carFront': fill('#f4f4f4'); fill('#2a2a2c', 16, 22, 32, 18); fill('#fff6d0', 3, 22, 11, 11); fill('#fff6d0', 50, 22, 11, 11); fill('#55565a', 0, 48, 64, 10); break;
    case 'carTop': fill('#f4f4f4'); noise(60, 0.1); break;
  }
  g.restore();
}

export function buildTextureArray(): THREE.DataArrayTexture {
  const data = new Uint8Array(S * S * 4 * LAYERS.length), cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  LAYERS.forEach((n, i) => { g.clearRect(0, 0, S, S); paint(n, g, new Rng(1000 + i)); data.set(g.getImageData(0, 0, S, S).data, i * S * S * 4); });
  const t = new THREE.DataArrayTexture(data, S, S, LAYERS.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  // Pictures take a moment to decode, so each fills its layer once it is ready. Until then the layer is a plain dark grey.
  void Promise.all(Object.entries(PICTURES).map(async ([n, src]) => {
    const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = S; const h = c.getContext('2d', { willReadFrequently: true })!;
    h.drawImage(im, 0, 0, S, S); data.set(h.getImageData(0, 0, S, S).data, layer(n as Layer) * S * S * 4);
  })).then(() => { t.needsUpdate = true; });
  return t;
}
