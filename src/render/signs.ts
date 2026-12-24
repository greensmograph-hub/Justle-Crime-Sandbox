/**
 * The signs of every business, painted from its branding (src/world/branding.ts): the one over the shop, the one that
 * sticks out over the pavement, the front of the awning, and the lettering on the glass. All of them share one sheet and
 * one material, in a few meshes so that streets out of sight cost nothing.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { hoursText } from '../sim/burglary';
import { brandingOf, kindOf, namedOnly, type Branding } from '../world/branding';
import type { Product } from '../world/ads';
import { CURB, FLOOR, GROUND_FLOOR, lotFrame, shopSpan, streetShop, wealthOf, type BizKind, type City, type Lot } from '../world/city';
import { baysOf, signSpan } from '../world/facade';
import { frontKind, shopDoor } from '../world/fixtures';
import { ownSign } from '../world/tenants';
import type { Item } from '../sim/data';
import { Panels, Sheet, cased, css, drawLogo, letter, mix, setFont, sheetMaterial, weather, type Pen } from './signkit';
import { hasAwning } from './storefront';

/** Squares of picture to a metre of sign. */
const FINE = 54;
/** The sign over a shop: its lower and upper edge, and how far it stands off the wall. */
export const SIGN = { y0: 3.12, y1: 3.98, out: 0.275 };
export const VALANCE = { y0: 2.48, y1: 2.77, out: 1.2 };
export const BLADE = { y: 4.42, gap: 0.3 };
const LIT: Record<Branding['form'], number> = { painted: 0.66, hand: 0.6, lightbox: 1, letters: 0.92, neon: 1.12 };

/** The sign over the door. */
export function paintSign(g: Pen, w: number, h: number, b: Branding, r: Rng) {
  const { board, ink, accent, form } = b, neon = form === 'neon', back = neon ? 0x15141a : form === 'hand' ? r.pick([0xd8c8a0, 0xc8b088, 0xe8e4d8]) : form === 'letters' ? mix(board, 0x202024, 0.25) : board, tone = neon ? (Math.max(ink >> 16, (ink >> 8) & 255, ink & 255) > 170 && board !== 0xf0ece0 ? r.pick([accent, ink, 0xff5070, 0x60e0ff]) : 0xff7060) : form === 'hand' ? r.pick([0x8a1c18, 0x1c2c5a, 0x1e1e1e]) : ink;
  g.fillStyle = css(back); g.fillRect(-4, -4, w + 8, h + 8);
  if (form === 'lightbox') { const shine = g.createLinearGradient(0, 0, 0, h); shine.addColorStop(0, css(0xffffff, 0.02)); shine.addColorStop(0.5, css(0xffffff, 0.16)); shine.addColorStop(1, css(0x000000, 0.14)); g.fillStyle = shine; g.fillRect(-4, -4, w + 8, h + 8); g.strokeStyle = css(0x3a3c40); g.lineWidth = 3; g.strokeRect(0, 0, w, h); }
  else if (form === 'painted') { g.strokeStyle = css(accent); g.lineWidth = 2; g.strokeRect(3, 3, w - 6, h - 6); } else if (form === 'neon') glow(g, accent, () => g.strokeRect(5, 5, w - 10, h - 10), 1.5);
  // The logo goes on the left, or at both ends of a wide sign. Then the name, with what they do under it or beside it.
  const s = h * (form === 'lightbox' ? 0.78 : 0.7), wide = w > h * 6.4, room = w - (s + 9) * (wide ? 2 : 1) - 8, mid = wide ? w / 2 : s + 10 + room / 2, main = cased(b, b.main), sub = b.sub.toUpperCase(), stack = !!sub && (room < h * 6 || main.length + sub.length > 17);
  for (const x of wide ? [s / 2 + 7, w - s / 2 - 7] : [s / 2 + 7]) if (neon) drawLogo(g, b.logo, 'bare', x, h / 2, s, mix(tone, 0xffffff, 0.35), back, back); else drawLogo(g, b.logo, form === 'hand' ? 'bare' : b.frame, x, h / 2, s, tone, back, accent);
  const write = (t: string, x: number, y: number, space: number, size: number, k = b.lettering, c = tone) => {
    if (neon) { tubes(g, t, x, y, space, size, k, c, b.wear, r); return; } if (form === 'letters') { g.fillStyle = css(0x000000, 0.45); letter(g, t, x + 1.5, y + 2, space, size, k); }
    if (form === 'hand') { g.save(); g.translate(x, y); g.rotate(r.range(-0.025, 0.025)); g.fillStyle = css(c); letter(g, t, 0, 0, space, size, k); g.restore(); return; } g.fillStyle = css(c); letter(g, t, x, y, space, size, k);
  };
  if (stack) { write(main, mid, h * 0.37, room, h * 0.56); const extra = b.since && b.wear < 0.95 && sub.length < 13 && !sub.includes('FLOOR') ? ` · SINCE ${b.since}` : ''; write(sub + extra, mid, h * 0.78, room, h * 0.3, form === 'hand' ? 'marker' : 'narrow', neon || form === 'hand' ? tone : ink); }
  else write(sub ? `${main} ${sub}` : main, mid, h * 0.53, room, h * 0.62);
  if (form === 'lightbox' && b.wear > 0.72) { const x = r.range(0.1, 0.75) * w, p = r.range(0.08, 0.16) * w; g.fillStyle = css(0x000000, 0.42); g.fillRect(x, 0, p, h); } // a tube has gone behind part of it
  if (neon) return; weather(g, w, h, form === 'letters' ? b.wear * 0.4 : b.wear, r, form !== 'hand');
}
function glow(g: Pen, c: number, line: () => void, wide = 2) { g.lineJoin = 'round'; for (const [k, a] of [[4.2, 0.16], [2.6, 0.3], [1, 1]]) { g.strokeStyle = css(k === 1 ? mix(c, 0xffffff, 0.3) : c, a); g.lineWidth = wide * k; line(); } }
/** Letters bent from glass tube, one at a time, because on an old sign some of them have gone out. The name can still be read. */
function tubes(g: Pen, t: string, x: number, y: number, room: number, size: number, k: Branding['lettering'], c: number, wear: number, r: Rng) {
  setFont(g, k, size); let wide = +g.measureText(t).width; if (wide > room) { size = (size * room) / wide; setFont(g, k, size); wide = +g.measureText(t).width; }
  g.textAlign = 'left'; g.textBaseline = 'middle'; const dead = new Set<number>(), most = wear > 0.45 && t.length > 4 ? (wear > 0.8 && t.length > 8 ? 2 : 1) : 0; while (dead.size < most) dead.add(r.int(1, t.length - 1));
  let at = x - Math.min(room, wide) / 2; [...t].forEach((ch, i) => { const n = +g.measureText(ch).width; if (dead.has(i)) { g.fillStyle = css(0x4a4650); g.fillText(ch, at, y); } else { glow(g, c, () => g.strokeText(ch, at, y), Math.max(1, size * 0.05)); g.fillStyle = css(mix(c, 0xffffff, 0.72)); g.fillText(ch, at, y); } at += n; });
}
function paintBlade(g: Pen, w: number, h: number, b: Branding, r: Rng) {
  const neon = b.form === 'neon', back = neon ? 0x15141a : b.board, tone = neon ? r.pick([0xff5070, 0x60e0ff, 0xffc040, 0x80ff90]) : b.ink;
  if (b.blade === 'round') { g.fillStyle = css(b.accent); g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, 7); g.fill(); g.fillStyle = css(back); g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 3, 0, 7); g.fill(); } else { g.fillStyle = css(neon ? tone : b.accent); g.fillRect(-4, -4, w + 8, h + 8); g.fillStyle = css(back); g.fillRect(3, 3, w - 6, h - 6); }
  if (b.blade === 'tall') { const word = b.word.slice(0, 7), top = w * 0.92, step = Math.min(w * 0.72, (h - top - 6) / word.length); drawLogo(g, b.logo, 'bare', w / 2, w * 0.48, w * 0.6, neon ? mix(tone, 0xffffff, 0.3) : tone, back, b.accent); [...word].forEach((c, i) => { const y = top + step * (i + 0.5); if (neon) tubes(g, c, w / 2, y, w - 8, step * 1.05, 'block', tone, 0, r); else { g.fillStyle = css(tone); letter(g, c, w / 2, y, w - 8, step * 1.05, 'block'); } }); }
  else { drawLogo(g, b.logo, 'bare', w / 2, h * 0.38, h * (b.blade === 'round' ? 0.42 : 0.5), tone, back, b.accent); g.fillStyle = css(tone); letter(g, b.word, w / 2, h * (b.blade === 'round' ? 0.74 : 0.81), w * (b.blade === 'round' ? 0.68 : 0.86), h * 0.22, 'narrow'); }
  if (!neon && b.blade !== 'round') weather(g, w, h, b.wear * 0.8, r);
}

/** The panes either side of a shop door that lettering can go on: from, to, bottom and top. The same sums as in storefront.ts. */
export function panesOf(l: Lot): [number, number, number, number][] {
  const kind = frontKind(l); if (!streetShop(l) || (kind !== 'glass' && kind !== 'pub')) return [];
  const [a, b] = shopSpan(l), W = b - a, d = shopDoor(l), c = d.u - a, out: [number, number, number, number][] = [], top = kind === 'pub' ? 2.15 : 2.3;
  for (const [p, q] of [[0, c - d.w / 2 - 0.06], [c + d.w / 2 + 0.06, W]]) { const n = Math.max(1, Math.min(4, Math.round((q - p) / 1.7))), w = (q - p) / n; for (let i = 0; i < n; i++) out.push([a + p + i * w, a + p + (i + 1) * w, kind === 'pub' ? 1.66 : 1.3, top]); }
  return out;
}
/** Where a sign can stick out from a wall without running into a fire escape, a bay window, a balcony or a chain's own emblem. */
export function bladeAt(city: City, l: Lot): number | null {
  const { w } = lotFrame(l), n = baysOf(l), [p, q] = signSpan(l), kind = kindOf(city, l), taken: [number, number][] = [[w / 2, l.floors > 2 ? 2 : 0]];
  if (kind === 'rowhouse') taken.push([w * 0.68, 1.3]); if (l.brand) taken.push([q - 0.7, 1.15], [p + 0.7, 1.15]); if (kind === 'downtown' && l.floors > 6 && l.id % 4 === 1) taken.push([w - 0.5, 0.6]);
  const f = lotFrame(l), posts = city.props.filter(o => o.kind === 'lamp' || o.kind === 'tree' || o.kind === 'busstop'), free = Array.from({ length: n + 1 }, (_, i) => Math.min(w - 0.35, Math.max(0.35, (i * w) / n))).filter(u => taken.every(([c, r]) => Math.abs(u - c) > r) && !posts.some(o => { const [x, z] = f.at(u, -1); return Math.hypot(o.x - x, o.z - z) < (o.kind === 'tree' ? 1.2 : 1.6); }));
  return free.sort((a, b) => Math.min(Math.abs(a - p), Math.abs(a - q)) - Math.min(Math.abs(b - p), Math.abs(b - q)))[0] ?? null;
}

/** What is taped to the inside of the glass. Many windows show the same few. */
const NOTES: [string, string, number, number][] = [['HELP', 'WANTED', 0xf4e8b0, 0x8a1c18], ['NO', 'CHANGE', 0xf0ece0, 0x202020], ['BACK IN', '5 MIN', 0xf0ece0, 0x24408a], ['LOST CAT', 'CALL 0117', 0xf8f4e8, 0x202020], ['ROOM', 'FOR RENT', 0xf0d0a0, 0x202020], ['SMILE', 'CAMERA ON', 0xf4d030, 0x202020], ['CASH', 'ONLY', 0xf08030, 0xffffff], ['SALE', 'TODAY', 0xd02828, 0xffffff], ['PLEASE', 'PULL', 0xe8e8e8, 0x202020], ['BAND', 'NEEDS DRUMMER', 0xa0e0a0, 0x202020]];
/** Which of the city's own products a kind of shop advertises in its window. */
const STOCKED: Partial<Record<BizKind, (Item | 'cola' | 'beer')[]>> = { corner: ['snacks', 'sims', 'cola', 'beer'], gas: ['snacks', 'water', 'cola'], liquor: ['beer'], diner: ['cola'], garden: ['soil', 'seeds'], print: ['paper', 'ink'], phones: ['sims', 'discs'], video: ['discs', 'snacks'], arcade: ['cola', 'snacks'], gym: ['water'], records: ['discs'], cycles: ['water'], bar: ['beer'], streetwear: ['tees'], laundry: ['cola'] };

/** Blocks that are drawn and hidden together, in metres. */
const PATCH = 110;
export function signs(city: City, product: (id: string) => Product | undefined): THREE.Mesh[] {
  const sheet = new Sheet(), patches = new Map<string, { p: Panels; x0: number; z0: number; x1: number; z1: number }>(), named = namedOnly(city);
  const notes = NOTES.map(([a, b, back, ink]) => sheet.cell(34, 42, (g, w, h) => { g.fillStyle = css(back); g.fillRect(-4, -4, w + 8, h + 8); g.fillStyle = css(ink); letter(g, a, w / 2, h * 0.33, w - 4, 13, 'narrow'); letter(g, b, w / 2, h * 0.68, w - 4, 10, 'narrow'); })), stickers = new Map<string, ReturnType<Sheet['cell']>>();
  const patch = (l: Lot) => { const k = `${Math.floor((l.x0 + l.x1) / 2 / PATCH)},${Math.floor((l.z0 + l.z1) / 2 / PATCH)}`; let q = patches.get(k); if (!q) patches.set(k, (q = { p: new Panels(), x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 })); q.x0 = Math.min(q.x0, l.x0); q.z0 = Math.min(q.z0, l.z0); q.x1 = Math.max(q.x1, l.x1); q.z1 = Math.max(q.z1, l.z1); return q.p; };
  for (const l of [...city.lots.filter(q => ownSign(city, q) && q.biz !== 'home'), ...city.lots.filter(q => q.biz === 'home'), ...named]) {
    const b = brandingOf(city, l), m = patch(l), f = lotFrame(l), r = new Rng((city.seed ^ Math.imul(l.id + 5, 0x85ebca6b)) >>> 0), home = l.biz === 'home', form = home ? 'painted' as const : b.form, lit = LIT[form];
    const P = (u: number, y: number, v: number) => { const [x, z] = f.at(u, v); return [x, y, z] as const; }, U = (k: number) => [f.rx * k, 0, f.rz * k] as const, N = (k: number) => [f.nx * k, 0, f.nz * k] as const, Y = (k: number) => [0, k, 0] as const;
    // The sign itself, with sides back to the wall, so that it is a thing and not a picture hanging in the air.
    const [u0, u1] = signSpan(l), w = u1 - u0, { y0, y1 } = SIGN, h = y1 - y0, v = -(form === 'lightbox' ? 0.36 : SIGN.out), back = !l.slant && ownSign(city, l) ? -0.24 : 0, edge = sheet.flat(form === 'painted' || form === 'letters' ? mix(b.board, 0, 0.35) : form === 'hand' ? 0x8a7048 : 0x2a2c30), d = back - v;
    m.add(sheet.cell(w * FINE, h * FINE, (g, W, H) => paintSign(g, W, H, { ...b, form }, r)), P(u0, y0, v), U(w), Y(h), lit);
    m.add(edge, P(u0, y0, back), N(-d), Y(h), 0.5); m.add(edge, P(u1, y0, v), N(d), Y(h), 0.5); m.add(edge, P(u0, y1, v), U(w), N(d), 0.6); m.add(edge, P(u0, y0, back), U(w), N(-d), 0.4);
    if (home || !l.biz) continue;
    if (streetShop(l) && hasAwning(l) && b.awning) { // small print along the hanging front of the awning, and its plain back
      const [p, q] = shopSpan(l), W = q - p, H = VALANCE.y1 - VALANCE.y0, cloth = b.board; m.add(sheet.cell(W * FINE, H * FINE, (g, w2, h2) => { g.fillStyle = css(cloth); g.fillRect(-4, -4, w2 + 8, h2 + 8); g.fillStyle = css(b.accent); g.fillRect(-4, h2 - 2, w2 + 8, 6); g.fillStyle = css(b.ink); letter(g, b.awning, w2 / 2, h2 * 0.5, w2 - 12, h2 * 0.8, 'narrow'); weather(g, w2, h2, b.wear * 0.6, r, false); }), P(p, VALANCE.y0, -VALANCE.out), U(W), Y(H), 0.62);
      m.add(sheet.flat(mix(cloth, 0, 0.4)), P(q, VALANCE.y0, -VALANCE.out), U(-W), Y(H), 0.5);
    }
    const at = b.blade ? bladeAt(city, l) : null;
    if (at !== null && b.word) {
      const tall = b.blade === 'tall', W = tall ? 0.72 : 0.96, H = tall ? Math.min(2.7, GROUND_FLOOR + (l.floors - 1) * FLOOR - BLADE.y - 0.9) : 0.96, a = -BLADE.gap, o = a - W, t = 0.05, y = BLADE.y, c = sheet.cell(W * FINE, H * FINE, (g, w2, h2) => paintBlade(g, w2, h2, b, r)), iron = sheet.flat(0x24262a), lb = b.form === 'neon' ? 1.1 : b.form === 'lightbox' ? 1 : 0.66;
      m.add(c, P(at + t, y, o), N(W), Y(H), lb); m.add(c, P(at - t, y, a), N(-W), Y(H), lb);
      if (b.blade !== 'round') { m.add(iron, P(at - t, y, o), U(t * 2), Y(H), 0.5); m.add(iron, P(at - t, y + H, o), U(t * 2), N(W), 0.5); m.add(iron, P(at - t, y, a), U(t * 2), N(-W), 0.4); }
      // The arm it hangs from.
      const q = y + H, e = 0.025; m.add(iron, P(at + e, q, o), N(W + BLADE.gap), Y(0.06), 0.5); m.add(iron, P(at - e, q, 0), N(-W - BLADE.gap), Y(0.06), 0.5); m.add(iron, P(at - e, q, o), U(e * 2), Y(0.06), 0.5); if (tall) { m.add(iron, P(at + e, y + 0.2, a), N(BLADE.gap), Y(0.06), 0.5); m.add(iron, P(at - e, y + 0.2, 0), N(-BLADE.gap), Y(0.06), 0.5); }
    }
    // Lettering on the glass, one pane a side, and notes taped low in a corner. The glass around them stays clear.
    const panes = panesOf(l); if (!panes.length) continue; const pick = r.shuffle([...panes]), word = (c: ReturnType<Sheet['cell']>, [a, z, , top]: (typeof panes)[number], wide: number, high: number, drop = 0.04) => { const n = Math.min(wide, z - a - 0.16), k = high * (n / wide), x = (a + z) / 2 - n / 2; m.add(c, P(x, CURB + top - drop - k, 0.045), U(n), Y(k), 0.8); };
    if (b.glass && pick[0]) word(sheet.cell(76, 20, (g, w2, h2) => { g.fillStyle = css(mix(b.ink, 0xffffff, contrastOnGlass(b.ink))); letter(g, b.glass, w2 / 2, h2 * 0.55, w2 - 2, h2 * 0.95, b.lettering === 'script' ? 'script' : 'narrow'); }), pick[0], 1.4, 0.37);
    if (pick[1] && wealthOf(kindOf(city, l)) !== 0) { const t = hoursText(l.biz).toUpperCase(); let c = stickers.get(t); if (!c) stickers.set(t, (c = sheet.cell(76, 14, (g, w2, h2) => { g.fillStyle = '#f4f0e0'; letter(g, t, w2 / 2, h2 * 0.55, w2 - 2, h2 * 0.95, 'narrow'); }))); word(c, pick[1], 1.3, 0.24); }
    const own = STOCKED[l.biz], what = own && r.chance(0.7) ? product(r.pick(own)) : undefined, low = pick[2] ?? pick[1];
    if (what && low) { let c = stickers.get(what.id); if (!c) stickers.set(what.id, (c = sheet.cell(40, 40, (g, w2, h2) => { g.fillStyle = css(what.board); g.beginPath(); g.arc(w2 / 2, h2 / 2, w2 / 2, 0, 7); g.fill(); drawLogo(g, what.logo, 'bare', w2 / 2, h2 * 0.33, 15, what.accent, what.board, what.ink); g.fillStyle = css(what.ink); const [one, two] = halves(what.name); letter(g, one, w2 / 2, h2 * 0.62, w2 - 5, 11, 'narrow'); letter(g, two, w2 / 2, h2 * 0.84, w2 - 14, 8, 'narrow'); }))); const [a, , y] = low; m.add(c, P(a + 0.12, CURB + y, 0.045), U(0.44), Y(0.44), 0.8); }
    if (r.chance([0.55, 0.35, 0.1][wealthOf(kindOf(city, l))]) && pick[0]) { const [, z, y] = pick[0]; m.add(r.pick(notes), P(z - 0.42, CURB + y - 0.02, 0.045), U(0.27), Y(0.34), 0.75); }
  }
  const mat = sheetMaterial(sheet.finish()); return [...patches.values()].map(q => { const mesh = q.p.build(sheet, mat); mesh.name = 'signs'; mesh.userData.seen = { x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1 }; return mesh; });
}
/** Dark letters vanish against a shop's window, so they are lightened. */
const contrastOnGlass = (c: number) => (Math.max(c >> 16, (c >> 8) & 255, c & 255) < 190 ? 0.8 : 0.1);
/** A name on two lines: all but the last word, and the last. */
export const halves = (name: string): [string, string] => { const i = name.lastIndexOf(' '); return i < 0 ? [name, ''] : [name.slice(0, i), name.slice(i + 1)]; };
