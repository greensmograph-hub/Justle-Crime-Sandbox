/**
 * What signs, adverts, posters and painted walls share: one sheet that pictures are packed onto, the flat shapes that
 * show them, lettering, logos and wear. A sheet is one texture, and everything on it uses one small shader.
 */
import * as THREE from 'three';
import type { Rng } from '../core/rng';
import type { Frame, Lettering, Look } from '../world/branding';
import { squares, type Logo } from '../world/logos';
import { HAZE } from './light';
import { uniforms } from './psx';

export type Pen = CanvasRenderingContext2D;
export interface Cell { x: number; y: number; w: number; h: number; draw: ((g: Pen, w: number, h: number) => void) | null }
type V3 = readonly [number, number, number];
const PAD = 2;
export const css = (c: number, a = 1) => (a < 1 ? `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})` : `#${c.toString(16).padStart(6, '0')}`);
export const mix = (a: number, b: number, k: number) => [16, 8, 0].reduce((n, s) => n | (Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s), 0);

/** The shader of everything on a sheet: fog, vertex snapping and daylight as in the city, holes where the picture has none, and `aLit` for how bright it stays after dark. Leave `aLit` out for the usual. */
export function sheetMaterial(map: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uMap: { value: map } }, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -24,
    vertexShader: /* glsl */ `in float aLit; uniform vec2 uGrid; out vec2 vUv; out float vDist; out float vLit; out vec3 vWorld;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vWorld = position; vUv = uv; vLit = aLit > 0.0 ? aLit : 0.88; vDist = length(mv.xyz); vec4 p = projectionMatrix * mv; if (p.w > 0.0) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; gl_Position = p; }`,
    fragmentShader: /* glsl */ `uniform sampler2D uMap; uniform vec3 uDay; uniform float uFogFar; ${HAZE} in vec2 vUv; in float vDist; in float vLit; in vec3 vWorld; out vec4 frag;
      void main() { vec4 t = texture(uMap, vUv); if (t.a < 0.5) discard; float f = clamp(vDist / uFogFar, 0.0, 1.0); frag = vec4(mix(t.rgb * max(uDay, vec3(1.0, 0.955, 0.84) * vLit), haze((vWorld - cameraPosition) / vDist), f * f), 1.0); }`,
  });
}

/** Pictures packed onto one canvas. Ask for cells first; `finish` lays them out and paints them. */
export class Sheet {
  private cells: Cell[] = []; private plain = new Map<number, Cell>(); readonly canvas = document.createElement('canvas'); private g: Pen | null = null; texture!: THREE.CanvasTexture;
  constructor(readonly wide = 2048) {}
  cell(w: number, h: number, draw: Cell['draw']): Cell { const c = { x: 0, y: 0, w: Math.min(this.wide - PAD * 2, Math.max(2, Math.round(w))), h: Math.max(2, Math.round(h)), draw }; this.cells.push(c); return c; }
  /** A few squares of one colour, for the sides of things. */
  flat(color: number): Cell { let c = this.plain.get(color); if (!c) this.plain.set(color, (c = this.cell(4, 4, (g, w, h) => { g.fillStyle = css(color); g.fillRect(0, 0, w, h); }))); return c; }
  finish(): THREE.CanvasTexture {
    let x = 0, y = 0, row = 0; for (const c of [...this.cells].sort((a, b) => b.h - a.h || b.w - a.w)) { if (x + c.w + PAD * 2 > this.wide) { x = 0; y += row; row = 0; } c.x = x + PAD; c.y = y + PAD; x += c.w + PAD * 2; row = Math.max(row, c.h + PAD * 2); }
    this.canvas.width = this.wide; this.canvas.height = Math.max(4, Math.ceil((y + row) / 4) * 4); this.g = this.canvas.getContext('2d')!; for (const c of this.cells) this.paint(c);
    const t = (this.texture = new THREE.CanvasTexture(this.canvas)); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
  }
  /** Paints one cell again, over what was there. The texture goes to the graphics card once, whatever has changed. */
  paint(c: Cell, draw = c.draw) {
    if (!draw || !this.g) return; const g = this.g; g.save(); g.beginPath(); g.rect(c.x - PAD, c.y - PAD, c.w + PAD * 2, c.h + PAD * 2); g.clip(); g.clearRect(c.x - PAD, c.y - PAD, c.w + PAD * 2, c.h + PAD * 2); g.translate(c.x, c.y);
    draw(g, c.w, c.h); g.restore(); if (this.texture) this.texture.needsUpdate = true;
  }
  uv(c: Cell): [number, number, number, number] { const W = this.wide, H = this.canvas.height, e = 0.25; return [(c.x + e) / W, 1 - (c.y + c.h - e) / H, (c.x + c.w - e) / W, 1 - (c.y + e) / H]; }
}

/** Flat pieces that show cells of a sheet. The places are fixed at once and the pictures filled in when the sheet is laid out. */
export class Panels {
  private pos: number[] = []; private lit: number[] = []; private at: Cell[] = [];
  get count() { return this.at.length; }
  /** From the lower left corner as seen from the front, along `e` to the right and along `up`. */
  add(c: Cell, p: V3, e: V3, up: V3, lit = 0) {
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { this.pos.push(p[0] + e[0] * i + up[0] * j, p[1] + e[1] * i + up[1] * j, p[2] + e[2] * i + up[2] * j); this.lit.push(lit); } this.at.push(c);
  }
  build(sheet: Sheet, material: THREE.Material): THREE.Mesh {
    const uv: number[] = [], idx: number[] = []; this.at.forEach((c, i) => { const [a, b, d, e] = sheet.uv(c), n = i * 4; uv.push(a, b, d, b, d, e, a, e); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('aLit', new THREE.Float32BufferAttribute(this.lit, 1)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, material); m.matrixAutoUpdate = false; return m;
  }
  /** Gives a piece another picture. */
  static show(mesh: THREE.Mesh, sheet: Sheet, i: number, c: Cell) { const [a, b, d, e] = sheet.uv(c), t = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute; [[a, b], [d, b], [d, e], [a, e]].forEach(([u, v], k) => t.setXY(i * 4 + k, u, v)); t.needsUpdate = true; }
}

// ---------- painting ----------
const FONT: Record<Lettering, string> = {
  block: '900 1px "Arial Black", "Inter Display Black", Arial, sans-serif', narrow: '700 1px Impact, "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif', serif: '700 1px Georgia, "Times New Roman", serif', slab: '700 1px Rockwell, "Courier 10 Pitch", Georgia, serif', script: 'italic 700 1px "Brush Script MT", "Segoe Script", "Bitstream Charter", cursive',
  round: '700 1px "Trebuchet MS", Verdana, "DejaVu Sans", sans-serif', digital: '400 1px "Jersey 10", Impact, monospace', marker: '700 1px "Comic Sans MS", "Segoe Print", "Chalkboard SE", "DejaVu Sans", cursive',
};
export const setFont = (g: Pen, k: Lettering, size: number) => { g.font = FONT[k].replace('1px', `${Math.max(5, Math.round(size))}px`); };
/** Letters no wider than `room`: smaller first, then squeezed. Says how wide they came out. */
export function letter(g: Pen, text: string, x: number, y: number, room: number, size: number, k: Lettering, align: CanvasTextAlign = 'center'): number {
  setFont(g, k, size); let wide = +g.measureText(text).width; if (wide > room) { size = Math.max(size * 0.72, (size * room) / wide); setFont(g, k, size); wide = +g.measureText(text).width; }
  g.textAlign = align; g.textBaseline = 'middle'; g.fillText(text, x, y, room); return Math.min(room, wide);
}
/** A logo in its frame, `s` across, with its middle at x, y. */
export function drawLogo(g: Pen, logo: Logo, frame: Frame, x: number, y: number, s: number, ink: number, board: number, accent: number) {
  const r = s / 2; let k = s * 0.92, tone = ink;
  if (frame === 'disc') { g.fillStyle = css(accent); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); k = s * 0.62; tone = near(accent, board) ? ink : board; } else if (frame === 'tile') { g.fillStyle = css(accent); g.fillRect(x - r, y - r, s, s); k = s * 0.74; tone = near(accent, board) ? ink : board; }
  else if (frame === 'ring') { g.strokeStyle = css(ink); g.lineWidth = Math.max(1, s * 0.07); g.beginPath(); g.arc(x, y, r - g.lineWidth / 2, 0, 7); g.stroke(); k = s * 0.6; }
  const q = Math.max(1, k / 9), x0 = Math.round(x - q * 4.5), y0 = Math.round(y - q * 4.5); g.fillStyle = css(tone); for (const [i, j] of squares(logo)) { const a = Math.round(i * q), b = Math.round(j * q); g.fillRect(x0 + a, y0 + b, Math.max(1, Math.round((i + 1) * q) - a), Math.max(1, Math.round((j + 1) * q) - b)); }
}
const near = (a: number, b: number) => [16, 8, 0].reduce((n, s) => n + Math.abs(((a >> s) & 255) - ((b >> s) & 255)), 0) < 140;

/** Sun, rain and rust on a painted surface. Never so much that it can't be read. */
export function weather(g: Pen, w: number, h: number, wear: number, r: Rng, rust = true) {
  if (wear < 0.12) return;
  g.fillStyle = css(0xb8b0a0, 0.26 * wear); g.fillRect(-PAD, -PAD, w + PAD * 2, h + PAD * 2);
  for (let n = Math.round(w * h * 0.0045 * wear); n > 0; n--) { g.fillStyle = r.chance(0.5) ? css(0x2a241c, 0.2 + 0.25 * wear) : css(0xd8d0c0, 0.25 + 0.2 * wear); g.fillRect(r.int(0, w - 1), r.int(0, h - 1), r.int(1, 3), r.int(1, 2)); }
  if (rust) for (let n = Math.round((w / 46) * wear * 1.6); n > 0; n--) { const x = r.int(2, w - 4), len = r.range(0.25, 0.8) * h; g.fillStyle = css(0x7a4020, 0.32 * wear + 0.08); g.fillRect(x, 0, r.int(1, 3), len); g.fillRect(x + 1, 0, 1, len * 1.25); }
  // Paint that has come away in flakes, along the edges first.
  if (wear > 0.6) for (let n = Math.round(((w + h) / 26) * wear); n > 0; n--) { const e = r.chance(0.5); g.fillStyle = css(r.pick([0x8a8478, 0x6a6258]), 0.85); g.fillRect(r.int(0, w - 5), e ? 0 : h - r.int(2, 4), r.int(3, 9), r.int(2, 4)); }
}
/** Bits of the picture taken right out, so that the wall behind shows. */
export function bite(g: Pen, draw: () => void) { g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; draw(); g.restore(); }
export const cased = (l: Pick<Look, 'caps'>, t: string) => (l.caps ? t.toUpperCase() : t);
