import * as THREE from 'three';
import { SPECS, type CarKind } from '../game/carPhysics';
import { DATA, META } from './carData';

type Mesh = readonly number[]; // where it starts in the data, corners, indices
/** Every car shape and skin in the game, unpacked from src/render/carData.ts. */
export interface CarModels { kinds: Record<CarKind, Shape>; crate: THREE.BufferGeometry; skins: Uint8Array; layers: number }
export interface Shape {
  /** Shut up tight, without its wheels. */ whole: THREE.BufferGeometry; /** With holes where the doors and trunk were, and what shows through them. */ open: THREE.BufferGeometry; inside: THREE.BufferGeometry | null; parts: THREE.BufferGeometry[]; wheel: THREE.BufferGeometry | null;
  /** The shut car with its wheels on, for a distance. */ far: THREE.BufferGeometry;
}
export const SKIN = 128, UNIT = 1 / 2000;

export async function loadCars(): Promise<CarModels> {
  const packed = Uint8Array.from(atob(DATA), c => c.charCodeAt(0)), raw = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  const read = ([at, n, count]: Mesh): THREE.BufferGeometry => {
    const src = new Int16Array(raw, at, n * 5), light = new Uint8Array(raw, at + n * 10, n), pos = new Int16Array(n * 4), uv = new Uint16Array(n * 2), steps = new Int16Array(raw, at + n * 11 + (n % 2), count), idx = new Uint16Array(count);
    for (let c = 0; c < 5; c++) { let v = 0; for (let i = 0; i < n; i++) { v += src[c * n + i]; if (c < 3) pos[i * 4 + c] = v; else uv[i * 2 + c - 3] = v; } }
    for (let i = 0, v = 0; i < count; i++) idx[i] = v += steps[i];
    return geometry(pos, uv, idx, light.slice());
  };
  const wheels = new Map(Object.entries(META.wheels).map(([k, m]) => [+k, read(m)])), kinds = {} as Record<CarKind, Shape>;
  for (const [name, k] of Object.entries(META.kinds)) {
    const s = SPECS[name as CarKind], open = read(k.body), parts = k.parts.map(p => read(p.mesh)), wheel = wheels.get(k.wheel) ?? null;
    const whole = join([{ g: open }, ...parts.map((g, i) => ({ g, m: new THREE.Matrix4().makeTranslation(new THREE.Vector3(...k.parts[i].at).divideScalar(UNIT)) }))]);
    const on = wheel ? wheelSpots(name as CarKind).map(w => ({ g: wheel, m: new THREE.Matrix4().makeRotationY(w.x > 0 ? Math.PI : 0).scale(new THREE.Vector3(s.wheel, s.wheel, s.wheel)).setPosition(w.x / UNIT, s.wheel / UNIT, w.z / UNIT) })) : [];
    kinds[name as CarKind] = { open, parts, wheel, whole, inside: k.inside && read(k.inside), far: join([{ g: whole }, ...on]) };
  }
  const { layers, pictures, palettes } = META, size = SKIN * SKIN, skins = new Uint8Array(layers.length * size * 4), bytes = new Uint8Array(raw);
  layers.forEach(([pic, pal], l) => {
    for (let i = 0, o = l * size * 4; i < size; i++, o += 4) { const c = palettes + pal + bytes[pictures + pic * size + i] * 3; skins[o] = bytes[c]; skins[o + 1] = bytes[c + 1]; skins[o + 2] = bytes[c + 2]; skins[o + 3] = 255; }
  });
  return { kinds, crate: read(META.crate), skins, layers: layers.length };
}
/** Positions are whole numbers of half millimetres, with a spare fourth place that keeps them aligned. */
function geometry(pos: Int16Array, uv: Uint16Array, idx: Uint16Array, light: Uint8Array) {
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
export function wheelSpots(kind: CarKind) { const s = SPECS[kind], [f, r] = META.kinds[kind].track; return [{ x: -f, z: -s.front, front: true }, { x: f, z: -s.front, front: true }, { x: -r, z: s.back, front: false }, { x: r, z: s.back, front: false }]; }
