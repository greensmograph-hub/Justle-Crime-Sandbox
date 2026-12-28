/**
 * Billboards, bus stop adverts, fly posters, tags and old painted walls. They share one sheet and are one draw call.
 * What hangs where comes from src/world/ads.ts. When the game has something to say (src/sim/adverts.ts), a few spare
 * cells of the sheet are painted and the places concerned point at them instead.
 */
import * as THREE from 'three';
import { Rng, hashSeed } from '../core/rng';
import { liveAds } from '../sim/adverts';
import type { Sim } from '../sim/sim';
import { displaysOf, type Ad, type Ghost, type Hung, type Spot } from '../world/ads';
import type { City } from '../world/city';
import { HAIR, INKS, SKIN, pick } from './campaign';
import { spray, type GraffitiKind } from './graffiti';
import { walkwayTags } from './terrain';
import { Panels, Sheet, bite, cased, css, drawLogo, letter, mix, sheetMaterial, weather, type Cell, type Pen } from './signkit';

/** Size of a billboard's picture and of a poster's, and how many of each are kept free for news. */
const WIDE = [288, 144] as const, TALL = [98, 160] as const; export const SPARE = { wide: 14, tall: 30 };
type Shape = 'wide' | 'tall';
const shapeOf = (h: Hung): Shape => (h.where === 'board' ? 'wide' : 'tall');

/** Breaks a line of words so that no row is longer than it has to be. */
function rows(text: string, most: number): string[] {
  const words = text.split(' '), out = [''], long = Math.max(text.length / most + 1, ...words.map(w => w.length)); for (const w of words) { const i = out.length - 1; if (out[i] && out[i].length + 1 + w.length > long && out.length < most) out.push(w); else out[i] = out[i] ? `${out[i]} ${w}` : w; } return out;
}
/** Something big and plain behind the words, so that no two makers' adverts look alike. */
function backdrop(g: Pen, ad: Ad, w: number, h: number, r: Rng) {
  const { board, accent } = ad.look, soft = mix(board, accent, 0.55); g.fillStyle = css(board); g.fillRect(-4, -4, w + 8, h + 8); g.fillStyle = css(soft); const x = w * 0.78, y = h * (w > h ? 0.42 : 0.3);
  if (ad.kind === 'film') { // a skyline at the bottom, with a few windows lit
    for (let i = 0, u = -4; u < w; i++) { const n = r.int(8, 24), t = r.range(0.2, 0.5) * h; g.fillStyle = css(mix(board, accent, 0.45)); g.fillRect(u, h - t, n, t + 4); g.fillStyle = css(ad.look.ink, 0.6); for (let k = 0; k < 4; k++) if (r.chance(0.5)) g.fillRect(u + r.int(2, n - 3), h - t + r.int(3, Math.floor(t) - 2), 2, 2); u += n + 1; } return;
  }
  if (ad.kind === 'radio') { g.strokeStyle = css(soft); g.lineWidth = Math.max(3, h * 0.03); for (let i = 1; i < 6; i++) { g.beginPath(); g.arc(x, y, i * Math.min(w, h) * 0.16, 0, 7); g.stroke(); } return; }
  switch (r.int(0, 4)) {
    case 0: g.beginPath(); for (let i = 0; i < 24; i++) { const q = (i % 2 ? 0.36 : 0.62) * Math.min(w, h), a = (i / 24) * Math.PI * 2; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); break;
    case 1: for (let i = -2; i < 9; i++) { g.beginPath(); g.moveTo(i * w * 0.18, h + 4); g.lineTo(i * w * 0.18 + w * 0.08, h + 4); g.lineTo(i * w * 0.18 + w * 0.08 + h * 0.6, -4); g.lineTo(i * w * 0.18 + h * 0.6, -4); g.fill(); } break;
    case 2: g.beginPath(); g.arc(x, y, Math.min(w, h) * 0.46, 0, 7); g.fill(); break;
    case 3: g.fillRect(w > h ? w * 0.6 : -4, w > h ? -4 : h * 0.06, w, w > h ? h + 8 : h * 0.42); break;
    default: for (let j = 0; j < h; j += 14) for (let i = (j / 14) % 2 ? 7 : 0; i < w; i += 14) { g.beginPath(); g.arc(i, j, 3, 0, 7); g.fill(); }
  }
}
/** A candidate, in the same colours as on the posters the player puts up. */
function face(g: Pen, look: number, x: number, y: number, s: number) {
  const skin = pick(SKIN, look, 7), hair = pick(HAIR, look, 31), B = (a: number, b: number, c: number, d: number, k: number) => { g.fillStyle = css(k); g.fillRect(Math.round(x + a * s), Math.round(y + b * s), Math.ceil((c - a) * s), Math.ceil((d - b) * s)); };
  B(-0.5, 0.42, 0.5, 0.75, 0x24262c); B(-0.12, 0.3, 0.12, 0.5, skin); B(-0.1, 0.44, 0.1, 0.75, 0xf4f0e8); B(-0.04, 0.46, 0.04, 0.75, pick(INKS, look, 1)); B(-0.3, -0.45, 0.3, look % 2 ? 0 : 0.25, hair); B(-0.24, -0.32, 0.24, 0.34, skin); B(-0.14, -0.06, -0.06, 0.02, 0x1c1816); B(0.06, -0.06, 0.14, 0.02, 0x1c1816); B(-0.16, -0.13, -0.04, -0.1, hair); B(0.04, -0.13, 0.16, -0.1, hair); B(-0.1, 0.16, 0.1, 0.21, 0xf8f4ec); B(-0.1, 0.21, 0.1, 0.23, 0x9a4a40);
}
export function paintAd(g: Pen, w: number, h: number, ad: Ad, torn = 0) {
  const r = new Rng(hashSeed(ad.key)), k = ad.look, wide = w > h, head = cased(k, ad.head), ink = css(k.ink); backdrop(g, ad, w, h, r);
  if (ad.kind === 'vote') {
    const s = wide ? h * 0.95 : w * 0.8; g.fillStyle = css(mix(k.board, 0xffffff, 0.8)); g.fillRect(wide ? w * 0.03 : w * 0.07, h * 0.06, wide ? h * 0.8 : w * 0.86, wide ? h * 0.88 : h * 0.5); g.save(); g.beginPath(); g.rect(wide ? w * 0.03 : w * 0.07, h * 0.06, wide ? h * 0.8 : w * 0.86, wide ? h * 0.88 : h * 0.5); g.clip(); face(g, ad.face ?? 0, wide ? w * 0.03 + h * 0.4 : w / 2, wide ? h * 0.46 : h * 0.33, s * (wide ? 0.72 : 0.62)); g.restore();
    const x = wide ? w * 0.71 : w / 2, room = wide ? w * 0.52 : w - 10; g.fillStyle = ink; const two = head.split(' '); if (wide) { letter(g, two[0], x, h * 0.2, room, h * 0.2, 'block'); letter(g, two.slice(1).join(' '), x, h * 0.44, room, h * 0.28, 'block'); } else { letter(g, two[0], x, h * 0.635, room, 17, 'block'); letter(g, two.slice(1).join(' '), x, h * 0.75, room, 23, 'block'); }
    g.fillStyle = css(k.accent); g.fillRect(wide ? w * 0.44 : 5, wide ? h * 0.61 : h * 0.835, room, 2); g.fillStyle = ink; letter(g, ad.line, x, wide ? h * 0.7 : h * 0.89, room, wide ? 17 : 11, 'narrow'); letter(g, ad.foot.toUpperCase(), x, wide ? h * 0.83 : h * 0.96, room, wide ? 13 : 8, 'narrow');
  } else if (wide) {
    const s = h * 0.44; if (ad.kind !== 'film') drawLogo(g, k.logo, k.frame, w - s * 0.72, h * 0.32, s, k.ink, k.board, k.accent); const room = ad.kind === 'film' ? w - 20 : w - s * 1.5 - 14, lines = rows(head, head.length > 11 ? 2 : 1), size = lines.length > 1 ? h * 0.3 : h * 0.4;
    g.fillStyle = ink; lines.forEach((t, i) => letter(g, t, 10, h * (lines.length > 1 ? 0.18 + i * 0.28 : 0.32), room, size, k.lettering, 'left'));
    g.fillStyle = css(k.board, 0.82); g.fillRect(-4, h * 0.62, w + 8, h); g.fillStyle = css(k.accent); g.fillRect(-4, h * 0.62, w + 8, 2); g.fillStyle = ink; letter(g, ad.line, 10, h * (ad.foot ? 0.72 : 0.77), w - 20, 22, 'narrow', 'left'); if (ad.foot) letter(g, ad.foot.toUpperCase(), 10, h * 0.85, w - 20, 14, 'narrow', 'left');
  } else {
    const film = ad.kind === 'film', s = w * 0.54; if (!film) drawLogo(g, k.logo, k.frame, w / 2, h * 0.23, s, k.ink, k.board, k.accent); const lines = rows(head, 3), size = Math.min(26, (h * (film ? 0.34 : 0.3)) / lines.length), top = film ? h * 0.12 : h * 0.47; g.fillStyle = ink; lines.forEach((t, i) => letter(g, t, w / 2, top + (i + 0.4) * size * 1.02, w - 10, size, k.lettering));
    if (film) drawLogo(g, k.logo, 'bare', w / 2, h * 0.58, w * 0.3, k.ink, k.board, k.accent); g.fillStyle = css(k.board, 0.85); g.fillRect(-4, h * 0.8, w + 8, h); g.fillStyle = css(k.accent); g.fillRect(-4, h * 0.8, w + 8, 2); g.fillStyle = ink; const say = rows(ad.line, ad.line.length > 19 ? 2 : 1); say.forEach((t, i) => letter(g, t, w / 2, h * (say.length > 1 ? 0.85 + i * 0.06 : 0.87), w - 8, 11, 'narrow')); letter(g, ad.foot.toUpperCase(), w / 2, h * 0.965, w - 8, 8, 'narrow');
  }
  if (!torn) return;
  weather(g, w, h, 0.5, r, false); const t = new Rng(torn * 7919 + hashSeed(ad.key)); // strips pulled off from a corner, with white paper along the rip
  for (let i = 0; i < torn; i++) { const side = t.chance(0.5), y0 = t.range(0.1, 0.75) * h, deep = t.range(0.2, 0.62) * w, tall = t.range(0.12, 0.32) * h, P: [number, number][] = [[-6, y0]]; for (let j = 1; j < 6; j++) P.push([deep * Math.sin((j / 6) * Math.PI) * t.range(0.6, 1.1), y0 + (tall * j) / 6]); P.push([-6, y0 + tall]);
    const path = (grow: number) => { g.beginPath(); P.forEach(([x, y], j) => { const q = x < 0 ? x : x + grow, d = y + (j < 3 ? -grow : grow); g.lineTo(side ? q : w - q, d); }); g.closePath(); g.fill(); }; g.fillStyle = '#e4dfd0'; path(3); bite(g, () => path(0)); }
}
/** An advert painted on brick long ago. Most of it has worn off, and the wall shows through what is left. */
function paintGhost(g: Pen, w: number, h: number, q: Ghost, r: Rng) {
  g.strokeStyle = g.fillStyle = css(q.ink); g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6); const [a, b, c] = q.lines, s = h * 0.26; letter(g, a.toUpperCase(), w / 2, h * 0.2, w - 24, h * 0.2, 'slab'); letter(g, b.toUpperCase(), w / 2, h * 0.5, w - 20, h * 0.34, 'narrow'); letter(g, c.toUpperCase(), w / 2 + (w > 130 ? s * 0.6 : 0), h * 0.81, w * 0.55, h * 0.16, 'slab'); if (w > 130) drawLogo(g, q.logo, 'bare', w * 0.2, h * 0.8, s, q.ink, q.ink, q.ink);
  // Gone in courses of brick first, then in specks.
  bite(g, () => { for (let y = 0; y < h; y += 4) { g.fillRect(0, y, w, 1); for (let x = (y / 4) % 2 ? 0 : 5; x < w; x += 11) if (r.next() > q.left + 0.12) g.fillRect(x, y, 10, 3); } for (let n = (w * h * (1 - q.left)) / 5; n > 0; n--) g.fillRect(r.int(0, w), r.int(0, h), r.int(1, 2), 1); });
}
/** What the small walls get, in turn: mostly quick tags, some bubble letters, now and then a stencil. */
const SMALL: GraffitiKind[] = ['handstyle', 'throwup', 'handstyle', 'stencil', 'handstyle', 'throwup', 'handstyle'];

export class AdvertView {
  readonly mesh: THREE.Mesh; private sheet = new Sheet(); private usual: Cell[] = []; private spare: Record<Shape, Cell[]>; private painted = new Map<Cell, string>(); private showing = new Map<number, Cell>(); private hung: Hung[]; private key = '';
  constructor(city: City) {
    const { hung, scrawls, ghosts, painted } = displaysOf(city), p = new Panels(), known = new Map<string, Cell>(), { sheet } = this; this.hung = hung;
    const cell = (h: Hung) => { const s = shapeOf(h), k = `${s}|${h.ad.key}|${h.torn}`; let c = known.get(k); if (!c) known.set(k, (c = sheet.cell(s === 'wide' ? WIDE[0] : TALL[0], s === 'wide' ? WIDE[1] : TALL[1], (g, a, b) => paintAd(g, a, b, h.ad, h.torn)))); return c; };
    const put = (c: Cell, s: Spot, lit: number) => p.add(c, [s.x, s.y, s.z], [s.rx * s.w, 0, s.rz * s.w], [0, s.h, 0], lit);
    for (const h of hung) { const c = cell(h); this.usual.push(c); put(c, h, h.where === 'poster' ? 0.6 : 1); }
    // Every small wall has work of its own, and so do the footways of the bridges. A quarter have been at it more than once.
    // A stencil is square, and goes up in the middle of its stretch of wall.
    for (const [i, s] of [...scrawls, ...walkwayTags(city)].entries()) {
      const bridge = !('wear' in s), kind = bridge ? 'handstyle' : SMALL[i % SMALL.length], square = kind === 'stencil', wear = bridge ? 1 : s.wear as number;
      const c = sheet.cell(square ? 128 : 160, square ? 128 : 67, (g, w, h) => spray(g, w, h, city.seed, { kind, wall: i, layers: !bridge && i % 4 === 0 ? 2 : 1, wear }));
      put(c, square ? { ...s, w: 0.9, h: 0.9, x: s.x + (s.rx * (s.w - 0.9)) / 2, z: s.z + (s.rz * (s.w - 0.9)) / 2 } : s, 0.6);
    }
    // The big end walls: a full piece low down, and on a tall one a name rolled high up. A few of each go round the city.
    const often = (cells: Map<number, Cell>, n: number, make: () => Cell) => { let c = cells.get(n); if (!c) cells.set(n, (c = make())); return c; }, pieces = new Map<number, Cell>(), rollers = new Map<number, Cell>();
    for (const [i, s] of painted.entries()) {
      const wide = Math.min(s.w, 9.6), low = { ...s, w: wide, h: wide / 2.4, x: s.x + (s.rx * (s.w - wide)) / 2, z: s.z + (s.rz * (s.w - wide)) / 2 };
      put(often(pieces, i % 8, () => sheet.cell(384, 160, (g, w, h) => spray(g, w, h, city.seed, { kind: 'piece', wall: 1000 + (i % 8), layers: 3 }))), low, 0.55);
      const thin = Math.min(s.w, 7.2), up = s.h - low.h - 0.6; if (up < thin / 2.4) continue;
      put(often(rollers, i % 6, () => sheet.cell(256, 108, (g, w, h) => spray(g, w, h, city.seed, { kind: 'roller', wall: 1100 + (i % 6) }))), { ...s, w: thin, h: thin / 2.4, y: s.y + s.h - thin / 2.4, x: s.x + (s.rx * (s.w - thin)) / 2, z: s.z + (s.rz * (s.w - thin)) / 2 }, 0.55);
    }
    for (const q of ghosts) put(sheet.cell(q.w * 26, q.h * 26, (g, w, h) => paintGhost(g, w, h, q, new Rng(Math.round(q.x * 97 + q.z * 31) >>> 0))), q, 0.5);
    const some = (n: number, [w, h]: readonly [number, number]) => Array.from({ length: n }, () => sheet.cell(w, h, (g, a, b) => { g.fillStyle = '#24262a'; g.fillRect(0, 0, a, b); }));
    this.spare = { wide: some(SPARE.wide, WIDE), tall: some(SPARE.tall, TALL) }; const tex = sheet.finish(); this.mesh = p.build(sheet, sheetMaterial(tex)); this.mesh.name = 'adverts'; this.mesh.frustumCulled = false;
  }
  /** Changes what is hanging when there is news. Cheap when there is none. */
  update(sim: Sim) {
    const { key, ads } = liveAds(sim, this.hung); if (key === this.key) return; this.key = key;
    const now = ads(), want = new Map<number, Cell>(), used: Record<Shape, Map<string, Cell>> = { wide: new Map(), tall: new Map() };
    for (const [i, ad] of now) {
      const s = shapeOf(this.hung[i]), have = used[s]; let c = have.get(ad.key); if (!c) { c = this.spare[s].find(q => this.painted.get(q) === ad.key && ![...have.values()].includes(q)) ?? undefined; if (c) have.set(ad.key, c); }
      if (c) want.set(i, c);
    }
    for (const [i, ad] of now) if (!want.has(i)) { const s = shapeOf(this.hung[i]), have = used[s]; let c = have.get(ad.key); if (!c) { c = this.spare[s].find(q => ![...have.values()].includes(q)); if (!c) continue; have.set(ad.key, c); this.painted.set(c, ad.key); this.sheet.paint(c, (g, w, h) => paintAd(g, w, h, ad)); } want.set(i, c); }
    for (const i of new Set([...this.showing.keys(), ...want.keys()])) { const c = want.get(i) ?? this.usual[i]; if ((this.showing.get(i) ?? this.usual[i]) !== c) Panels.show(this.mesh, this.sheet, i, c); } this.showing = want;
  }
}
