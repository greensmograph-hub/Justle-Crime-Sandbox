import * as THREE from 'three';
import { Rng } from '../core/rng';
import { HOME_TILES } from '../interiors/tiles/homes';
import { NIGHTLIFE_TILES } from '../interiors/tiles/nightlife';
import { SERVICE_TILES } from '../interiors/tiles/service';
import { SHOP_TILES } from '../interiors/tiles/shops';
import { TRADE_TILES } from '../interiors/tiles/trades';
import { WORK_TILES } from '../interiors/tiles/work';
import type { Tile } from './tile';

/** Every surface is a 64px tile painted at start-up into one texture array, so the whole city shares a single material. */
const BASE = [
  'white', 'asphalt', 'sidewalk', 'grass', 'brick', 'brickWin', 'panel', 'panelWin', 'tower', 'siding', 'sidingWin', 'metal', 'metalWin',
  'roof', 'door', 'wood', 'tiles', 'shelf', 'plaster', 'awning', 'leaves', 'water', 'face', 'cloth', 'bed', 'crate', 'carSide', 'carFront', 'carTop', 'line', 'paving',
] as const;
const EXTRA = { ...HOME_TILES, ...WORK_TILES, ...NIGHTLIFE_TILES, ...SHOP_TILES, ...SERVICE_TILES, ...TRADE_TILES };
export type Layer = (typeof BASE)[number] | keyof typeof EXTRA;
export const LAYERS: readonly Layer[] = [...BASE, ...(Object.keys(EXTRA) as (keyof typeof EXTRA)[])];
const INDEX = new Map(LAYERS.map((n, i) => [n, i]));
export const layer = (n: Layer) => INDEX.get(n)!;
const S = 64;

type Ctx = CanvasRenderingContext2D;
/** Alpha below half marks window glass, which the shader lights up at night. */
function paint(name: Layer, g: Ctx, rng: Rng) {
  const fill = (c: string, x = 0, y = 0, w = S, h = S) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const noise = (n: number, a: number) => { for (let i = 0; i < n; i++) fill(rng.chance(0.5) ? `rgba(0,0,0,${a * rng.next()})` : `rgba(255,255,255,${a * 0.6 * rng.next()})`, rng.int(0, 63), rng.int(0, 63), rng.int(1, 3), rng.int(1, 2)); };
  const glass = (x: number, y: number, w: number, h: number, frame: string) => {
    fill(frame, x - 2, y - 2, w + 4, h + 5);
    g.clearRect(x, y, w, h); fill('rgba(70,84,104,0.4)', x, y, w, h);
    fill(frame, x, y + (h >> 1), w, 2);
  };
  const bricks = () => {
    fill('#8d8580');
    for (let y = 0; y < 16; y++) for (let x = -1; x < 5; x++) { const v = rng.int(150, 205); fill(`rgb(${v},${v - 12},${v - 18})`, x * 16 + (y % 2) * 8, y * 4, 15, 3); }
    noise(120, 0.25);
  };
  const extra = (EXTRA as Record<string, Tile>)[name];
  if (extra) { extra({ g, rng, fill, noise }); return; }
  switch (name) {
    case 'white': fill('#fff'); break;
    case 'asphalt': fill('#55565c'); noise(500, 0.22); g.strokeStyle = 'rgba(20,20,24,.5)'; g.beginPath(); g.moveTo(8, 0); g.lineTo(20, 30); g.lineTo(14, 64); g.stroke(); break;
    case 'sidewalk': fill('#a09d98'); noise(300, 0.16); fill('#77746f', 0, 0, 64, 1); fill('#77746f', 0, 32, 64, 1); fill('#77746f', 0, 0, 1, 64); fill('#77746f', 32, 0, 1, 64); break;
    case 'paving': fill('#77716b'); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = rng.int(95, 130); fill(`rgb(${v},${v - 5},${v - 9})`, x * 8, y * 8, 7, 7); } noise(200, 0.2); break;
    case 'grass': fill('#4f6338'); for (let i = 0; i < 500; i++) fill(rng.pick(['#5d7340', '#43562f', '#6b7a44', '#584f35']), rng.int(0, 63), rng.int(0, 63), 1, rng.int(1, 3)); break;
    case 'brick': bricks(); break;
    case 'brickWin': bricks(); glass(20, 16, 24, 32, '#d8d2c4'); fill('#b9b2a4', 16, 51, 32, 3); break;
    case 'panel': fill('#b4b0a8'); noise(260, 0.16); fill('rgba(0,0,0,.35)', 0, 0, 64, 2); fill('rgba(0,0,0,.25)', 0, 0, 1, 64); for (let i = 0; i < 6; i++) fill('rgba(50,40,30,.14)', rng.int(0, 60), 0, rng.int(1, 4), rng.int(14, 60)); break;
    case 'panelWin': fill('#b4b0a8'); noise(260, 0.16); fill('rgba(0,0,0,.35)', 0, 0, 64, 2); glass(8, 16, 20, 28, '#6d6a66'); glass(36, 16, 20, 28, '#6d6a66'); fill('rgba(40,30,20,.3)', 10, 47, 3, 12); break;
    case 'tower': fill('#8b9097'); noise(100, 0.1); for (let x = 0; x < 4; x++) glass(x * 16 + 3, 12, 10, 40, '#5d626b'); break;
    case 'siding': fill('#c9c5bb'); for (let y = 0; y < 8; y++) { fill('rgba(0,0,0,.28)', 0, y * 8, 64, 1); fill('rgba(255,255,255,.12)', 0, y * 8 + 1, 64, 1); } noise(120, 0.15); break;
    case 'sidingWin': fill('#c9c5bb'); for (let y = 0; y < 8; y++) fill('rgba(0,0,0,.28)', 0, y * 8, 64, 1); noise(120, 0.15); glass(20, 14, 24, 32, '#efece4'); break;
    case 'metal': for (let x = 0; x < 8; x++) { fill('#9b9c9e', x * 8, 0, 5, 64); fill('#75777b', x * 8 + 5, 0, 3, 64); } for (let i = 0; i < 14; i++) fill('rgba(120,66,30,.35)', rng.int(0, 60), rng.int(0, 50), rng.int(2, 6), rng.int(4, 16)); break;
    case 'metalWin': for (let x = 0; x < 8; x++) { fill('#9b9c9e', x * 8, 0, 5, 64); fill('#75777b', x * 8 + 5, 0, 3, 64); } glass(6, 10, 52, 16, '#5d5f63'); break;
    case 'roof': fill('#5a5753'); noise(400, 0.25); break;
    case 'door': fill('#7c5a40'); noise(80, 0.2); fill('#5b412d', 8, 6, 20, 22); fill('#5b412d', 36, 6, 20, 22); fill('#5b412d', 8, 34, 20, 24); fill('#5b412d', 36, 34, 20, 24); fill('#d8b65a', 54, 30, 5, 5); break;
    case 'wood': for (let y = 0; y < 8; y++) { const v = rng.int(-10, 10); fill(`rgb(${150 + v},${112 + v},${76 + v})`, 0, y * 8, 64, 7); fill('#5e442c', 0, y * 8 + 7, 64, 1); } noise(160, 0.18); break;
    case 'tiles': for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) fill((x + y) % 2 ? '#c9c3b4' : '#8d8578', x * 16, y * 16, 16, 16); noise(160, 0.15); break;
    case 'shelf': fill('#5d4a38'); for (let y = 0; y < 4; y++) { let x = 2; while (x < 58) { const w = rng.int(4, 9), h = rng.int(7, 12); fill(rng.pick(['#c4533e', '#d9a13b', '#4f8a8b', '#e4dccb', '#6d8f4e', '#7b5a8c', '#3d5a80']), x, y * 16 + 14 - h, w, h); x += w + 1; } fill('#3c2d20', 0, y * 16 + 14, 64, 2); } break;
    case 'plaster': fill('#c8bfae'); noise(200, 0.1); fill('#8d7f6c', 0, 56, 64, 8); break;
    case 'awning': for (let x = 0; x < 4; x++) { fill('#ffffff', x * 16, 0, 8, 64); fill('#a8a8a8', x * 16 + 8, 0, 8, 64); } break;
    case 'leaves': fill('#4a6236'); for (let i = 0; i < 300; i++) fill(rng.pick(['#5f7c40', '#374c2a', '#75904c', '#2e3f24']), rng.int(0, 62), rng.int(0, 62), rng.int(2, 5), rng.int(2, 4)); break;
    case 'water': fill('#33454c'); for (let i = 0; i < 70; i++) fill(rng.pick(['#3f545b', '#2b3b42', '#4d646a']), rng.int(0, 56), rng.int(0, 63), rng.int(4, 14), 1); break;
    case 'face': fill('#fff'); fill('#e6e0dc', 0, 48, 64, 16); fill('#1c1a1a', 14, 26, 10, 7); fill('#1c1a1a', 40, 26, 10, 7); fill('#fff', 16, 27, 3, 3); fill('#fff', 42, 27, 3, 3); fill('#6b5a55', 12, 20, 14, 3); fill('#6b5a55', 38, 20, 14, 3); fill('#c9b9b2', 28, 30, 8, 12); fill('#7a4a45', 22, 48, 20, 4); break;
    case 'cloth': fill('#f0f0f0'); noise(200, 0.14); fill('rgba(0,0,0,.25)', 31, 0, 2, 64); fill('rgba(0,0,0,.18)', 0, 0, 64, 5); break;
    case 'bed': fill('#6d7f8f'); noise(120, 0.15); fill('#e2ddd0', 4, 2, 56, 16); break;
    case 'crate': fill('#cfa877'); for (let y = 0; y < 5; y++) fill('#94713f', 0, y * 13, 64, 2); fill('#b18a55', 0, 0, 6, 64); fill('#b18a55', 58, 0, 6, 64); noise(100, 0.2); break;
    case 'carSide': fill('#f4f4f4'); fill('rgba(0,0,0,.3)', 0, 52, 64, 12); fill('rgba(0,0,0,.35)', 31, 0, 1, 52); fill('#444', 36, 16, 6, 2); break;
    case 'carFront': fill('#f4f4f4'); fill('#2a2a2c', 16, 22, 32, 18); fill('#fff6d0', 3, 22, 11, 11); fill('#fff6d0', 50, 22, 11, 11); fill('#55565a', 0, 48, 64, 10); break;
    case 'carTop': fill('#f4f4f4'); noise(60, 0.1); break;
    case 'line': fill('#d8c668'); noise(120, 0.35); break;
  }
}

export function buildTextureArray(): THREE.DataArrayTexture {
  const data = new Uint8Array(S * S * 4 * LAYERS.length), cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  LAYERS.forEach((n, i) => { g.clearRect(0, 0, S, S); paint(n, g, new Rng(1000 + i)); data.set(g.getImageData(0, 0, S, S).data, i * S * S * 4); });
  const t = new THREE.DataArrayTexture(data, S, S, LAYERS.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
