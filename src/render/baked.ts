import { MODELS } from '../assets/streetFurniture';
import type { Baked } from './shape';

const ready = new Map<string, Baked>();
/** Unpacks a ready-made model the first time it is needed. */
export function baked(name: keyof typeof MODELS): Baked {
  let b = ready.get(name);
  if (!b) { const s = atob(MODELS[name]), d = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i); const [n, m] = new Uint16Array(d.buffer, 0, 2); ready.set(name, (b = { n, v: new Int16Array(d.buffer, 4, n * 8), i: new Uint16Array(d.buffer, 4 + n * 16, m) })); }
  return b;
}
