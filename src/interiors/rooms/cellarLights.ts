import type { Shape } from '../../render/shape';
import { BALCONY, STAIR } from '../../world/interior';
import type { Kit, Spot } from '../kit';
import type { Theme } from '../themes';
import type { Style } from './clublayout';

// All the light sources are faces in the existing room mesh. No lights to update per frame.
type Look = Theme['id'];

/** Diffusers recessed into the ceiling, seen from underneath. Each strip costs two triangles. */
function canopy(k: Kit, look: Look, q: Style) {
  const a = k.shape(), y = k.ceil - (look === 'neon' ? 0.12 : 0.31);
  const start = k.room.deck ? BALCONY + 0.5 : 1, end = k.d - 1.2;
  if (end - start < 1.8) return;
  const z = (start + end) / 2, x = k.w / 2;
  const line = (x0: number, z0: number, x1: number, z1: number, color: number, width = 0.09) => {
    const scale = width / (2 * Math.hypot(x1 - x0, z1 - z0));
    const dx = (z1 - z0) * scale, dz = (x0 - x1) * scale;
    a.quad([x0 + dx, y, z0 + dz], [x1 + dx, y, z1 + dz],
      [x1 - dx, y, z1 - dz], [x0 - dx, y, z0 - dz], k.flat(color, 1));
  };
  if (look === 'rave') {
    // Serrated banks of fluorescent strips over the two sides of the audience.
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
      const u = x + side * (1.1 + i * 0.82);
      line(u, start, u + side * 0.55, z, q.lights[i % 2], 0.14);
      line(u + side * 0.55, z, u, end, q.lights[i % 2], 0.14);
    }
  } else if (look === 'deco') {
    // Stepped brass coffers with an opal centre.
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      const u = x + side * (1.5 + i * 0.42), reach = 0.38 * (end - start) - i * 0.2;
      line(u, z - reach, u, z + reach, i === 1 ? q.lights[1] : q.trim);
      for (const sign of [-1, 1]) line(u, z + sign * reach, u + side * 0.33, z + sign * reach, q.trim);
    }
    a.lathe(x, z, [[0, y - 0.12], [0.44, y - 0.12], [0.55, y], [0.55, k.ceil]],
      [k.flat(0xffe7ac, 1), k.flat(q.trim, 1), k.flat(q.wood)], 8);
  } else {
    // A pair of hot pink and ice-blue racetrack outlines.
    for (let i = 0; i < 2; i++) {
      const w = Math.min(3.8, x - 0.8) - i * 0.36, d = (end - start) / 2 - i * 0.34;
      const points = [[-w + 0.5, -d], [w - 0.5, -d], [w, -d + 0.45], [w, d - 0.45],
        [w - 0.5, d], [-w + 0.5, d], [-w, d - 0.45], [-w, -d + 0.45]];
      points.forEach(([u, v], j) => {
        const [next, far] = points[(j + 1) % points.length];
        line(x + u, z + v, x + next, z + far, q.lights[i]);
      });
    }
  }
}

export function cellarLights(k: Kit, look: Look, q: Style) {
  canopy(k, look, q);
  const deck = k.room.deck;
  if (!deck) return;
  const a = k.shape(), end = k.w - STAIR.w;
  // Light the risers, away from the handrail. Leave the top landing open.
  for (let i = 0; i < 12; i++) {
    const h = (i + 1) * deck / 12;
    a.face(end + 0.12, h - 0.09, k.w - 0.09, h - 0.03,
      BALCONY + STAIR.run * (1 - i / 12) + 0.035, k.flat(q.lights[1], 1));
  }
  // Solid colour along the rail, with a second rhythm of lit panels below.
  a.face(0, deck + 0.9, end, deck + 0.98, BALCONY + 0.035, k.flat(q.trim, 1));
  for (let x = 0.12; x < end - 0.6; x += 0.62) {
    if (Math.abs(x + 0.23 - k.w / 2) < 2) continue;
    a.face(x, deck + 0.12, x + 0.44, deck + 0.23, BALCONY + 0.035, k.flat(q.lights[0], 1));
  }
}

/** A squared bottle with a paper label, tapered shoulder and neck. */
export function shelfBottle(a: Shape, x: number, color: number) {
  const glass = a.flat(color);
  a.lathe(x, 0.2, [[0.04, 0.9], [0.04, 0.96], [0.04, 1.04], [0.015, 1.1], [0.015, 1.18], [0, 1.18]],
    [glass, a.flat(0xf6e5bc), glass, glass, a.flat(0x292631)], 4);
}

/** Illuminated panels behind the row of stools. */
export function counterLights(s: Spot, look: Look, q: Style) {
  const a = s.art, width = (s.w - 0.16) / 5;
  for (let i = 0; i < 5; i++) {
    const x = 0.08 + (i + 0.5) * width, w = width * 0.41;
    const lamp = a.flat(q.lights[i % 2], 1);
    a.face(x - w, 0.24, x + w, 0.91, 1.89, a.flat(q.carpet));
    if (look === 'deco') {
      for (const j of [-1, 0, 1]) {
        const u = x + j * w * 0.53;
        a.face(u - 0.025, 0.3, u + 0.025, j ? 0.66 : 0.84, 1.93, lamp);
      }
    } else if (look === 'rave') {
      a.quad([x - w, 0.29, 1.93], [x - w + 0.12, 0.29, 1.93], [x + w, 0.86, 1.93], [x + w - 0.12, 0.86, 1.93], lamp);
    } else {
      a.quad([x - w, 0.57, 1.93], [x, 0.31, 1.93], [x + w, 0.57, 1.93], [x, 0.83, 1.93], lamp);
    }
  }
}

/** Backlit fan, zigzag or sunset behind a velvet-rope booth. */
export function boothPanel(a: Shape, look: Look, q: Style) {
  const lamp = a.flat(q.lights[1], 1), edge = a.flat(q.trim, 1);
  a.face(0.09, 1.13, 2.11, 2.13, 0.105, a.flat(0x100d1c));
  for (const h of [1.15, 2.06]) a.face(0.11, h, 2.09, h + 0.04, 0.15, edge);
  if (look === 'neon') {
    for (let i = -3; i <= 3; i++) {
      const w = 0.4 * Math.sqrt(1 - i * i / 11);
      const y = 1.58 + i * 0.11;
      a.face(1.1 - w, y, 1.1 + w, y + 0.08, 0.15, a.flat(i < 0 ? q.lights[2] : q.lights[0], 1));
    }
    for (const x of [0.2, 1.6]) a.face(x, 1.54, x + 0.4, 1.62, 0.15, lamp);
  } else if (look === 'deco') {
    for (let i = -4; i <= 4; i++) {
      const x = 1.1 + i * 0.2, h = 2 - Math.abs(i) * 0.095;
      a.quad([1.08 + i * 0.05, 1.24, 0.15], [1.12 + i * 0.05, 1.24, 0.15],
        [x + 0.07, h, 0.15], [x - 0.07, h, 0.15], i % 2 ? lamp : edge);
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const x = 0.22 + i * 0.22, y = i % 2 ? 1.84 : 1.32;
      a.quad([x, y, 0.15], [x + 0.22, 3.16 - y, 0.15], [x + 0.22, 3.26 - y, 0.15], [x, y + 0.1, 0.15], i % 2 ? lamp : edge);
    }
  }
}

/** Narrow insets keep the edges of the dark support columns visible from the floor. */
export function columnLights(k: Kit, u: number, v: number, q: Style) {
  const a = k.shape();
  for (let i = 0; i < 4; i++) {
    const side = a.at(u, 0, v, i * Math.PI / 2);
    if (q.look === 'deco') {
      for (const x of [-0.13, 0.09]) side.face(x, 0.26, x + 0.04, k.ceil - 0.38, 0.24, k.flat(q.trim, 0.93));
    } else {
      const lamp = k.flat(q.lights[i % 2], 1);
      side.face(-0.034, 0.23, 0.034, 1.18, 0.24, lamp);
      side.face(-0.034, 1.52, 0.034, k.ceil - 0.36, 0.24, lamp);
    }
  }
}
