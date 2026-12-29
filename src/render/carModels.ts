import * as THREE from 'three';
import { SPECS, type CarKind } from '../game/carPhysics';
import { BIKE_DATA, BIKE_META } from './bikeData';
import { DATA, META } from './carData';
import { isBike, KIND } from './vehicles';

type Mesh = readonly number[]; // where it starts in the data, corners, indices
/** Every car shape and skin in the game, unpacked from src/render/carData.ts. */
export interface CarModels { kinds: Record<CarKind, Shape>; crate: THREE.BufferGeometry; skins: Uint8Array; layers: number; /** How bright the paint of each skin is, 0 to 1. New paint keeps the shading by dividing by it. */ coat: number[] }
export interface Shape {
  /** Shut up tight, without its wheels. */ whole: THREE.BufferGeometry; /** With holes where the doors and trunk were, and what shows through them. */ open: THREE.BufferGeometry; inside: THREE.BufferGeometry | null; parts: THREE.BufferGeometry[]; wheel: THREE.BufferGeometry | null;
  /** The shut car with its wheels on, for a distance. */ far: THREE.BufferGeometry; /** A motorcycle's side stand. */ stand?: THREE.BufferGeometry | null;
}
export const SKIN = 128, UNIT = 1 / 2000;

const unpack = (data: string) => new Response(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
// Inverse of by_column in build-cars.py. Restore the original offsets once
// at load time. The low three bits select a stream, the rest give byte count.
function unpackColumns(buffer: ArrayBuffer) {
  const count = new DataView(buffer).getUint32(0, true);
  const runs = new Uint32Array(buffer, 4, count), src = new Uint8Array(buffer, 4 + 4 * count);
  const offset = new Uint32Array(9), out = new Uint8Array(src.length);
  for (const r of runs) offset[(r & 7) + 1] += r >>> 3;
  for (let i = 1; i < offset.length; i++) offset[i] += offset[i - 1];
  let pos = 0;
  for (const r of runs) {
    const col = r & 7, size = r >>> 3, start = offset[col];
    out.set(src.subarray(start, start + size), pos);
    offset[col] += size;
    pos += size;
  }
  return out.buffer;
}

export async function loadCars(): Promise<CarModels> {
  const [raw, bikes] = await Promise.all([unpack(DATA).then(unpackColumns), unpack(BIKE_DATA)]);
  const read = ([at, n, count, offset = -1, ...extra]: Mesh, raw: ArrayBuffer): THREE.BufferGeometry => {
    const src = new Int16Array(raw, at, n * 5), light = new Uint8Array(raw, at + n * 10, n), pos = new Int16Array(n * 4), uv = new Uint16Array(n * 2), steps = new Int16Array(raw, at + n * 11 + (n % 2), count), idx = new Uint16Array(count);
    for (let c = 0; c < 5; c++) { let v = 0; for (let i = 0; i < n; i++) { v += src[c * n + i]; if (c < 3) pos[i * 4 + c] = v; else uv[i * 2 + c - 3] = v; } }
    for (let i = 0, v = 0; i < count; i++) idx[i] = v += steps[i];
    // Variants borrow the donor topology and UVs. Apply the packed
    // position changes once at load, then join any additional panels.
    if (offset >= 0) {
      const delta = new Int16Array(raw, offset, n * 3);
      for (let axis = 0; axis < 3; axis++) for (let i = 0; i < n; i++) pos[4 * i + axis] += delta[axis * n + i];
    }
    const g = geometry(pos, uv, idx, light.slice());
    return extra.length ? join([{ g }, { g: read(extra, raw) }]) : g;
  };
  const wheels = new Map(Object.entries(META.wheels).map(([k, m]) => [+k, read(m, raw)])), kinds = {} as Record<CarKind, Shape>;
  for (const [name, k] of Object.entries(META.kinds)) {
    const s = SPECS[name as CarKind], open = read(k.body, raw), parts = k.parts.map(p => read(p.mesh, raw)), wheel = wheels.get(k.wheel) ?? null;
    const whole = join([{ g: open }, ...parts.map((g, i) => ({ g, m: new THREE.Matrix4().makeTranslation(new THREE.Vector3(...k.parts[i].at).divideScalar(UNIT)) }))]);
    const on = wheel ? wheelSpots(name as CarKind).map(w => ({ g: wheel, m: new THREE.Matrix4().makeRotationY(w.x > 0 ? Math.PI : 0).scale(new THREE.Vector3(s.wheel, s.wheel, s.wheel)).setPosition(w.x / UNIT, s.wheel / UNIT, w.z / UNIT) })) : [];
    kinds[name as CarKind] = { open, parts, wheel, whole, inside: k.inside && read(k.inside, raw), far: join([{ g: whole }, ...on]) };
  }
  for (const name of Object.keys(BIKE_META.kinds) as CarKind[]) {
    const s = SPECS[name], k = KIND[name], body = read(k.body, bikes), wheel = read(BIKE_META.kinds[name as keyof typeof BIKE_META.kinds].wheel as Mesh, bikes);
    const on = wheelSpots(name).map(w => ({ g: wheel, m: new THREE.Matrix4().makeScale(s.wheel, s.wheel, s.wheel).setPosition(0, s.wheel / UNIT, w.z / UNIT) }));
    kinds[name] = { open: body, whole: body, inside: null, parts: [], wheel, far: join([{ g: body }, ...on]), stand: k.stand ? read(k.stand, bikes) : null };
  }
  const layerOf = new Map(Object.entries(META.kinds).flatMap(([k, v]) => v.skins.map(l => [l, k] as const)));
  const { layers, pictures, palettes } = META, size = SKIN * SKIN, skins = new Uint8Array((layers.length + BIKE_META.layers.length) * size * 4), bytes = new Uint8Array(raw);
  layers.forEach(([pic, pal], l) => {
    for (let i = 0, o = l * size * 4; i < size; i++, o += 4) { const c = palettes + pal + bytes[pictures + pic * size + i] * 3; skins[o] = bytes[c]; skins[o + 1] = bytes[c + 1]; skins[o + 2] = bytes[c + 2]; skins[o + 3] = 255; }
    const base = BASE[layerOf.get(l) ?? '']; if (base) glaze(skins.subarray(l * size * 4, (l + 1) * size * 4), GLASS[base]);
  });
  const bytes2 = new Uint8Array(bikes);
  BIKE_META.layers.forEach(([pic, pal], l) => {
    for (let i = 0, o = (layers.length + l) * size * 4; i < size; i++, o += 4) { const c = BIKE_META.palettes + pal + bytes2[BIKE_META.pictures + pic * size + i] * 3; skins[o] = bytes2[c]; skins[o + 1] = bytes2[c + 1]; skins[o + 2] = bytes2[c + 2]; skins[o + 3] = 255; }
  });
  return { kinds, crate: read(META.crate, raw), skins, layers: layers.length + BIKE_META.layers.length, coat: findPaint(skins, layers.map(l => l[0]), layers.length + BIKE_META.layers.length) };
}
/** Which car of the pack a kind was made from, and where the windows are on each one's skin: corners in pixels, clockwise. */
const BASE: Record<string, keyof typeof GLASS> = { wagon: 1, offroad: 1, sedan: 2, hatch: 3, van: 4, cruiser: 5, taxi: 5, police: 5, coupe: 5, pickup: 5, limo: 5, vintage: 7, truck: 8, riot: 8, icecream: 8, tow: 5, boxtruck: 8, ambulance: 4, armored: 8, lowrider: 5, compact: 3, gt: 5, minivan: 4, hearse: 1, trail: 5, luxsuv: 1, wedge: 5, executive: 5, roundback: 2 };
const box = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, x1, y0, x1, y1, x0, y1];
const GLASS = {
  1: [[35, 95, 47, 74, 106, 74, 117, 95], box(67, 2, 85, 38), box(89, 0, 105, 28)], 2: [[41, 103, 58, 86, 93, 86, 106, 103], box(33, 48, 54, 78), box(96, 48, 111, 77)],
  3: [[43, 103, 54, 86, 101, 86, 110, 103], box(32, 57, 53, 82), box(108, 56, 125, 71)], 4: [[27, 98, 40, 78, 122, 78, 123, 98], box(19, 48, 40, 78), box(97, 3, 122, 24)],
  5: [[42, 109, 55, 98, 84, 98, 94, 109], box(41, 77, 55, 99), box(90, 77, 101, 99)], 7: [box(5, 74, 24, 90), box(59, 84, 83, 100), box(85, 84, 109, 100), box(102, 13, 113, 22)], 8: [box(74, 10, 98, 27), box(102, 11, 113, 25), box(78, 82, 96, 101), box(98, 82, 109, 100)],
} satisfies Record<number, number[][]>;
/** Marks the dark pixels inside those outlines as glass, by clearing their fourth byte. The shader only cracks what is marked. */
function glaze(skin: Uint8Array, panes: number[][]) {
  for (const p of panes) for (let y = 0; y < SKIN; y++) for (let x = 0; x < SKIN; x++) {
    let inside = true; for (let i = 0; i < p.length && inside; i += 2) { const j = (i + 2) % p.length; inside = (p[j] - p[i]) * (y - p[i + 1]) - (p[j + 1] - p[i + 1]) * (x - p[i]) >= -1e-6; }
    const o = (y * SKIN + x) * 4, [r, g, b] = [skin[o], skin[o + 1], skin[o + 2]]; if (inside && Math.max(r, g, b) < 66 && Math.max(r, g, b) - Math.min(r, g, b) < 12) skin[o + 3] = 0;
  }
}
/**
 * Which pixels are paint. The pack sells each car in several colors, so whatever differs between those is paint, and what
 * stays the same is glass, chrome, lamps and rubber. Marked in the fourth byte: 255 paint, 0 glass, 190 the rest.
 */
function findPaint(skins: Uint8Array, pictures: number[], count: number): number[] {
  const size = SKIN * SKIN * 4, coat = Array<number>(count).fill(0.5), sets = new Map<string, number[]>(), add = (key: string, l: number) => { const s = sets.get(key); if (!s) sets.set(key, [l]); else if (!s.includes(l)) s.push(l); };
  for (const [kind, k] of Object.entries(KIND)) for (const l of k.skins) add(isBike(kind) ? kind : `${pictures[l]}`, l);
  for (const set of sets.values()) {
    const sum = set.map(() => 0); let n = 0;
    for (let o = 0; o < size; o += 4) {
      let apart = 0; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (const l of set) { const v = skins[l * size + o + c]; if (v < lo) lo = v; if (v > hi) hi = v; } apart = Math.max(apart, hi - lo); }
      const glass = skins[set[0] * size + o + 3] === 0, paint = !glass && apart > 22; if (paint) n++;
      set.forEach((l, i) => { const at = l * size + o; if (!glass) skins[at + 3] = paint ? 255 : 190; if (paint) sum[i] += Math.max(skins[at], skins[at + 1], skins[at + 2]); });
    }
    if (n) set.forEach((l, i) => { coat[l] = Math.max(0.08, sum[i] / n / 255); });
  }
  return coat;
}
/** Positions are whole numbers of half millimetres, with a spare fourth place that keeps them aligned. */
export function geometry(pos: Int16Array, uv: Uint16Array, idx: Uint16Array, light: Uint8Array) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 4)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('shade', new THREE.BufferAttribute(light, 1, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
function join(list: { g: THREE.BufferGeometry; m?: THREE.Matrix4 }[]) {
  const n = list.reduce((a, { g }) => a + g.attributes.position.count, 0), t = list.reduce((a, { g }) => a + g.index!.count, 0), pos = new Int16Array(n * 4), uv = new Uint16Array(n * 2), idx = new Uint16Array(t), light = new Uint8Array(n), v = new THREE.Vector3(); let a = 0, b = 0;
  for (const { g, m } of list) {
    const p = g.attributes.position.array as Int16Array, c = p.length / 4; pos.set(p, a * 4); uv.set(g.attributes.uv.array as Uint16Array, a * 2); light.set(g.attributes.shade.array as Uint8Array, a);
    if (m) for (let i = 0; i < c; i++) { v.set(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]).applyMatrix4(m); pos.set([Math.round(v.x), Math.round(v.y), Math.round(v.z)], (a + i) * 4); }
    const q = g.index!.array; for (let i = 0; i < q.length; i++) idx[b + i] = q[i] + a;
    a += c; b += q.length;
  }
  return geometry(pos, uv, idx, light);
}
export function wheelSpots(kind: CarKind) { const s = SPECS[kind], [f, r] = KIND[kind].track; if (isBike(kind)) return [{ x: 0, z: -s.front, front: true }, { x: 0, z: s.back, front: false }]; return [{ x: -f, z: -s.front, front: true }, { x: f, z: -s.front, front: true }, { x: -r, z: s.back, front: false }, { x: r, z: s.back, front: false }]; }
