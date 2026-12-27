/**
 * The pictures of doing the time, drawn small on a canvas and scaled up, to sit with the game's own picture: the court,
 * the bus to the walls, intake, the cell, a picture for every year and the gate. `t` is seconds into the picture.
 * Everybody in them is an adult.
 */
export const W = 480, H = 270;
type G = CanvasRenderingContext2D;
export type Life = 'yard' | 'mess' | 'laundry' | 'visit' | 'library' | 'night';
/** What goes round as the years pass. */
export const LIVES: readonly Life[] = ['yard', 'mess', 'laundry', 'library', 'visit', 'night'];
export const PLACES: Record<Life, string> = { yard: 'The yard', mess: 'The mess hall', laundry: 'Prison laundry', visit: 'Visiting day', library: 'The library', night: 'Lights out' };

const box = (g: G, c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h)); };
const disc = (g: G, c: string, x: number, y: number, r: number) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
const poly = (g: G, c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
const line = (g: G, c: string, w: number, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
const ease = (k: number) => { const q = Math.max(0, Math.min(1, k)); return q * q * (3 - 2 * q); };
const bricks = (g: G, c: string, mortar: string, x: number, y: number, w: number, h: number) => { box(g, c, x, y, w, h); for (let j = 0; j < h; j += 12) { box(g, mortar, x, y + j, w, 1); for (let i = (j % 24) / 2; i < w; i += 28) box(g, mortar, x + i, y + j, 1, Math.min(12, h - j)); } };
const words = (g: G, s: string, x: number, y: number, size: number, c: string) => { g.font = `${size}px "Jersey 10", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, x, y); };

const SKIN = '#b07a54', ORANGE = '#e8701a', ORANGE_DARK = '#b85410', GUARD = '#2c3a58', CIVVY = '#3a4250';
/** How the years show on somebody: `age` from 0 (the day they went in) to 1 (ten years on). */
const hairOf = (age: number) => (age < 0.2 ? '#1c140e' : age < 0.45 ? '#3a302a' : age < 0.7 ? '#6a625c' : '#9a948e');
interface Guy { top?: string; legs?: string; skin?: string; hair?: string; beard?: number; pose?: 'stand' | 'sit' | 'walk' | 'lift' | 'fold' | 'back'; step?: number; cap?: string }
/** Somebody standing with their feet at (x, y), `s` times 72 pixels tall. */
function guy(g: G, x: number, y: number, s: number, { top = ORANGE, legs = top === ORANGE ? ORANGE_DARK : '#23262e', skin = SKIN, hair = '#1c140e', beard = 0, pose = 'stand', step = 0, cap }: Guy = {}) {
  const r = (c: string, dx: number, dy: number, w: number, h: number) => box(g, c, x + dx * s, y + dy * s, w * s, h * s), sit = pose === 'sit' ? 16 : 0, swing = pose === 'walk' ? Math.sin(step) * 5 : 0;
  if (pose === 'sit') { r(legs, -9, -22, 20, 8); r(legs, 5, -16, 7, 16); r('#141418', 5, -3, 11, 3); }
  else { r(legs, -9 + swing, -30, 8, 30); r(legs, 1 - swing, -30, 8, 30); r('#141418', -10 + swing, -3, 10, 3); r('#141418', 1 - swing, -3, 10, 3); }
  r(top, -12, -56 + sit, 24, 28); r('#0003', -12, -34 + sit, 24, 2);
  if (pose === 'lift') { const up = (Math.sin(step) + 1) / 2 * 22; for (const d of [-18, 13]) { r(top, d, -54 - up * 0.3, 5, 14); r(skin, d, -54 - up, 5, up + 3); } r('#14141a', -34, -58 - up, 68, 4); for (const d of [-38, 30]) r('#1c1c22', d, -66 - up, 8, 20); }
  else if (pose === 'fold') { const a = Math.sin(step) * 4; r(top, -17, -52, 5, 14); r(top, 12, -52, 5, 14); r(skin, -14 + a, -39, 7, 5); r(skin, 7 - a, -39, 7, 5); }
  else { r(top, -17, -54 + sit + swing * 0.3, 5, 20); r(top, 12, -54 + sit - swing * 0.3, 5, 20); r(skin, -17, -34 + sit + swing * 0.3, 5, 6); r(skin, 12, -34 + sit - swing * 0.3, 5, 6); }
  r(skin, -4, -61 + sit, 8, 6); r(skin, -8, -75 + sit, 16, 15);
  r(hair, -9, -77 + sit, 18, 5); r(hair, -9, -73 + sit, 3, 6); r(hair, 6, -73 + sit, 3, 6);
  if (pose === 'back') r(hair, -8, -74 + sit, 16, 10);
  else { r('#141010', -5, -69 + sit, 3, 2); r('#141010', 2, -69 + sit, 3, 2); r('#0004', -3, -63 + sit, 6, 1); if (beard > 0.15) { r(hair, -8, -65 + sit, 3, 5); r(hair, 5, -65 + sit, 3, 5); r(hair, -6, -62 + sit, 12, 2 + beard * 6); r(skin, -3, -63 + sit, 6, 2); } }
  if (cap) { r(cap, -9, -79 + sit, 18, 6); r(cap, -11, -74 + sit, 22, 2); }
}

/** The federal court: the bench, the flag, the gavel coming down, and your own back to us. */
export function court(g: G, t: number, plea: boolean) {
  box(g, '#3a2416', 0, 0, W, H); for (let x = 0; x < W; x += 40) { box(g, '#4a2e1c', x + 3, 8, 34, 150); box(g, '#2c1a10', x + 8, 16, 24, 134); box(g, '#43291a', x + 10, 18, 20, 130); }
  // Flag and seal.
  box(g, '#8a7440', 62, 30, 4, 140); for (let i = 0; i < 9; i++) box(g, i % 2 ? '#e8e4da' : '#a8201c', 66, 32 + i * 7, 58 - i, 7); box(g, '#1c2c5a', 66, 32, 26, 28); for (let i = 0; i < 12; i++) box(g, '#e8e4da', 69 + (i % 4) * 6, 36 + Math.floor(i / 4) * 8, 2, 2);
  disc(g, '#c8a040', 240, 46, 26); disc(g, '#3a2416', 240, 46, 21); disc(g, '#c8a040', 240, 46, 16); poly(g, '#3a2416', 226, 40, 240, 48, 254, 40, 246, 58, 240, 52, 234, 58);
  // The judge, and the bench in front of them.
  const hit = Math.max(0, ...[1.3, 2.1].map(at => (t > at && t < at + 0.18 ? 1 - (t - at) / 0.18 : 0))), up = t < 1.3 ? ease((t - 0.6) / 0.6) : t < 2.1 ? ease((t - 1.5) / 0.5) : 0;
  guy(g, 240, 158, 1.15, { top: '#141216', skin: '#e0b48c', hair: '#c8c4be' }); box(g, '#e8e4da', 235, 97, 10, 6);
  box(g, '#5a3820', 150, 122, 180, 62); box(g, '#7a5030', 144, 116, 192, 9); for (const x of [162, 214, 266]) box(g, '#43291a', x, 134, 40, 40); box(g, '#c8a040', 216, 130, 48, 3);
  g.save(); g.translate(292, 112); g.rotate(-up * 1.1); box(g, '#2c1a10', -30, -3, 30, 5); box(g, '#8a5a30', -40, -9, 13, 16); g.restore(); box(g, '#2c1a10', 250, 112, 22, 5);
  if (hit) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, q = 8 + (1 - hit) * 18; line(g, '#fff2b0', 2, 258 + Math.cos(a) * q, 110 + Math.sin(a) * q * 0.6, 258 + Math.cos(a) * (q + 6), 110 + Math.sin(a) * (q + 6) * 0.6); }
  // A marshal each side, a stenographer, and the floor.
  box(g, '#24160e', 0, 184, W, H - 184); for (let x = 0; x < W; x += 60) box(g, '#2e1c12', x, 184, 1, H);
  guy(g, 410, 188, 1.05, { top: GUARD, skin: '#74492f', cap: '#1a2236' }); box(g, '#c8a040', 403, 140, 5, 6);
  guy(g, 118, 196, 0.85, { top: '#6a4a5a', skin: '#e0b48c', hair: '#6e2f1a', pose: 'sit' }); box(g, '#43291a', 96, 180, 46, 22);
  // You and your lawyer at the table, from behind.
  guy(g, 188, 262, 1.5, { top: CIVVY, pose: 'back' }); guy(g, 292, 262, 1.5, { top: '#22242c', skin: '#eac0a2', hair: '#5a3c22', pose: 'back' });
  box(g, '#5a3820', 130, 236, 220, 12); box(g, '#3a2416', 138, 248, 204, 22); box(g, '#e8e4da', 214, 231, 26, 5); box(g, '#2a2c34', 262, 224, 22, 12);
  words(g, plea ? 'THE PEOPLE ACCEPT THE PLEA' : 'ALL RISE', 240, 210, 14, '#c8b890');
}

/** The transfer bus at night, the city behind, and then the walls with their towers. */
export function ride(g: G, t: number, length: number) {
  const k = Math.min(1, t / length);
  ['#070a1c', '#0d1230', '#161a40', '#2a2450'].forEach((c, i) => box(g, c, 0, i * 45, W, 46));
  for (let i = 0; i < 60; i++) box(g, (i + Math.floor(t * 3)) % 11 ? '#c8d0ff' : '#ffffff', (i * 137) % W, (i * 53) % 110, 1, 1);
  disc(g, '#e8e6dc', 80, 40, 13); disc(g, '#070a1c', 74, 36, 12);
  // The city slides away behind.
  for (let i = 0; i < 16; i++) { const x = i * 24 - k * 260, h = 22 + ((i * 37) % 44); box(g, '#0c0e1e', x, 178 - h, 20, h); for (let y = 182 - h; y < 172; y += 7) if ((i + y) % 3 === 0) box(g, '#c8a050', x + 4 + (y % 3) * 4, y, 2, 3); }
  // The prison coming on: wall, wire, two towers and a searchlight.
  const wx = W - ease((t - 1.2) / (length - 1.6)) * 250;
  box(g, '#2a2c34', wx, 108, 300, 80); for (let x = wx; x < wx + 300; x += 36) box(g, '#22242c', x, 108, 2, 80); box(g, '#3a3d46', wx, 104, 300, 5);
  for (let x = wx; x < W; x += 9) { g.strokeStyle = '#9096a0'; g.lineWidth = 1; g.beginPath(); g.arc(x, 101, 5, 0, Math.PI * 2); g.stroke(); }
  for (const tx of [wx + 6, wx + 190]) { box(g, '#2a2c34', tx, 62, 34, 126); box(g, '#1a1c22', tx - 6, 50, 46, 28); box(g, '#ffd97a', tx, 57, 34, 13); box(g, '#1a1c22', tx + 10, 57, 3, 13); box(g, '#1a1c22', tx + 22, 57, 3, 13); poly(g, '#14161c', tx - 10, 50, tx + 17, 36, tx + 44, 50); }
  const beam = Math.sin(t * 1.3) * 70; poly(g, '#fff6c022', wx + 23, 64, wx - 90 + beam, 214, wx - 30 + beam, 214);
  // The gate slides up as the bus arrives.
  const open = ease((t - length + 1.6) / 1.4); box(g, '#05060a', wx + 70, 128, 80, 60); for (let x = 0; x < 80; x += 8) box(g, '#6a7078', wx + 72 + x, 128, 3, 60 * (1 - open)); box(g, '#c8a040', wx + 70, 122, 80, 6); words(g, 'FEDERAL CORRECTIONAL', wx + 110, 116, 13, '#c8c8c0');
  // Road.
  box(g, '#16171c', 0, 188, W, H - 188); box(g, '#2c2e36', 0, 188, W, 3); for (let x = -((t * 220) % 60); x < W; x += 60) box(g, '#c8a84a', x, 232, 30, 4);
  // The bus, barred, with you at one window.
  const bx = 34 + ease(k) * 92, by = 222 + Math.sin(t * 17) * (k < 0.92 ? 1 : 0);
  box(g, '#c8ccd2', bx, by - 72, 168, 62); box(g, '#aab0b8', bx + 168, by - 52, 22, 42); box(g, '#2c3a58', bx, by - 30, 190, 7); words(g, 'U.S. MARSHALS', bx + 90, by - 17, 12, '#2c3a58');
  for (let i = 0; i < 6; i++) { const x = bx + 8 + i * 27; box(g, '#1c2634', x, by - 66, 22, 28); if (i === 3) { box(g, SKIN, x + 7, by - 58, 9, 10); box(g, '#1c140e', x + 6, by - 61, 11, 4); box(g, ORANGE, x + 3, by - 48, 17, 10); } for (let b = 3; b < 22; b += 6) box(g, '#8a9098', x + b, by - 66, 1, 28); }
  box(g, '#9ec4d8', bx + 172, by - 48, 14, 16); box(g, '#fff0c0', bx + 186, by - 24, 5, 7); poly(g, '#fff0c030', bx + 191, by - 22, bx + 280, by - 30, bx + 280, by + 4); box(g, '#ff3a2a', bx - 3, by - 24, 4, 8);
  for (const x of [bx + 30, bx + 150]) { disc(g, '#0a0a0c', x, by - 6, 14); disc(g, '#6a7078', x, by - 6, 6); const a = t * 14 * (k < 0.92 ? 1 : 0); line(g, '#2a2c32', 2, x - Math.cos(a) * 6, by - 6 - Math.sin(a) * 6, x + Math.cos(a) * 6, by - 6 + Math.sin(a) * 6); }
}

/** Intake: the height chart, the number held up, the flash, and your things going in a bag. */
export function intake(g: G, t: number, years: number) {
  box(g, '#8a8e88', 0, 0, W, H); box(g, '#767a74', 0, 204, W, H - 204); for (let x = 0; x < W; x += 34) box(g, '#6a6e68', x, 204, 1, H);
  box(g, '#d8d8d0', 70, 18, 170, 190); for (let i = 0; i < 16; i++) { const y = 30 + i * 11; box(g, '#3a3c40', 70, y, 170, 1); if (i % 2 === 0) { words(g, `${6 - Math.floor(i / 8)}'${(11 - ((i * 3) / 2) % 12 + 12) % 12}"`, 84, y - 5, 11, '#3a3c40'); } }
  const side = t > 2.6;
  guy(g, 155, 232, 2.1, { beard: 0.2 });
  if (side) { box(g, SKIN, 162, 80, 7, 9); box(g, '#1c140e', 134, 72, 12, 26); }
  box(g, '#14161a', 122, 150, 66, 30); words(g, 'FCI 40817', 155, 159, 13, '#e8e8e0'); words(g, `${years} ${years === 1 ? 'YEAR' : 'YEARS'}`, 155, 172, 12, '#e8e8e0'); box(g, SKIN, 116, 158, 8, 13); box(g, SKIN, 187, 158, 8, 13);
  // The camera and the officer working it, and your things on the counter.
  line(g, '#2a2c30', 4, 290, 232, 302, 150); line(g, '#2a2c30', 4, 318, 232, 302, 150); box(g, '#1c1e22', 282, 130, 40, 26); disc(g, '#0a0a0c', 282, 143, 9); disc(g, '#3a5a7a', 281, 142, 5);
  guy(g, 348, 232, 1.6, { top: GUARD, skin: '#e0b48c', hair: '#5a3c22', cap: '#1a2236' });
  box(g, '#5a5048', 372, 176, 108, 60); box(g, '#7a6e62', 368, 170, 112, 8);
  const things: [number, () => void][] = [[0.8, () => { box(g, '#3a2416', 382, 160, 20, 10); }], [1.7, () => { disc(g, '#d8a83c', 416, 165, 5); box(g, '#d8a83c', 409, 164, 15, 2); }], [2.9, () => { for (let i = 0; i < 3; i++) box(g, '#c4c8d0', 432 + i * 4, 162 + i, 10, 2); }], [3.6, () => { box(g, '#5a8a50', 450, 160, 22, 10); box(g, '#c8e0c0', 456, 163, 10, 4); }]];
  for (const [at, draw] of things) if (t > at) draw();
  if (t > 3.9) { box(g, '#d8e8f044', 376, 152, 102, 22); words(g, 'PROPERTY', 424, 188, 14, '#f0ece0'); }
  for (const at of [1.5, 3.2]) if (t > at && t < at + 0.28) box(g, `rgba(255,255,255,${1 - (t - at) / 0.28})`, 0, 0, W, H);
}

/** The bars across the whole picture, `shut` from 0 to 1. */
export function bars(g: G, shut: number) {
  const x = (1 - ease(shut)) * W; if (x >= W) return;
  for (let i = 0; i < 11; i++) { const bx = x + 14 + i * 46; box(g, '#0c0d10', bx - 1, 0, 14, H); box(g, '#5a6068', bx + 2, 0, 6, H); box(g, '#a0a6ae', bx + 3, 0, 1, H); }
  for (const y of [52, 196]) { box(g, '#0c0d10', x, y - 1, W, 16); box(g, '#5a6068', x, y + 2, W, 7); box(g, '#a0a6ae', x, y + 3, W, 1); }
}

/** The cell: bunks, steel toilet, a slot of a window with the moon in it. */
function cell(g: G, t: number, age: number, lights: boolean) {
  bricks(g, '#4a4e52', '#3a3d42', 0, 0, W, 204); box(g, '#2c2e32', 0, 204, W, H - 204); for (let x = -40; x < W; x += 56) line(g, '#383a40', 1, x + 40, 204, x, H);
  box(g, '#16181c', 320, 30, 86, 58); box(g, lights ? '#8fc0ee' : '#141c3a', 325, 35, 76, 48); if (!lights) disc(g, '#e8e6dc', 380, 52, 8); for (const x of [342, 361, 380]) box(g, '#16181c', x, 35, 5, 48);
  poly(g, lights ? '#ffffff12' : '#a0b8ff14', 325, 83, 401, 83, 340, 250, 190, 250);
  // Bunks.
  for (const x of [40, 204]) box(g, '#23262c', x, 70, 7, 166); for (const y of [112, 190]) { box(g, '#23262c', 40, y, 171, 9); box(g, '#7a8478', 47, y - 13, 157, 13); box(g, '#5a6458', 47, y - 13, 110, 4); box(g, '#d8d8d0', 172, y - 19, 30, 8); }
  // Somebody else's feet up top, a shelf with photographs, the toilet and basin.
  box(g, ORANGE_DARK, 62, 92, 80, 9); box(g, '#141418', 142, 90, 12, 11);
  box(g, '#6a5238', 232, 104, 64, 5); box(g, '#e8e4da', 238, 84, 16, 20); box(g, '#b07a54', 243, 89, 6, 7); box(g, '#e8e4da', 260, 88, 20, 16); box(g, '#6a9ad0', 263, 91, 14, 10); for (let i = 0; i < 3; i++) box(g, ['#a8201c', '#2c3a58', '#3a6a3a'][i], 283 + i * 4, 86, 3, 18);
  box(g, '#c4c8cc', 420, 160, 36, 22); box(g, '#9aa0a8', 430, 182, 18, 40); box(g, '#aab0b6', 416, 156, 44, 6); box(g, '#c4c8cc', 424, 118, 28, 14); line(g, '#9aa0a8', 3, 438, 118, 438, 108, 430, 108);
  // The days scratched on the wall.
  const marks = Math.min(48, Math.floor(t * 9 + age * 30)); for (let i = 0; i < marks; i++) { const x = 232 + (i % 24) * 3.6 + Math.floor((i % 24) / 5) * 4, y = 124 + Math.floor(i / 24) * 20; if (i % 5 === 4) line(g, '#d8d8d0', 1, x - 16, y + 11, x + 1, y + 2); else box(g, '#d8d8d0', x, y, 1, 13); }
}
export function lockup(g: G, t: number) {
  cell(g, t, 0, false);
  guy(g, 132, 228, 1.5, { pose: 'sit', beard: 0.2 });
  bars(g, (t - 0.6) / 0.55);
}

/** The sky through a year: summer, autumn, winter and spring, with leaves and snow. */
function season(g: G, k: number, t: number, y: number, h: number) {
  const q = Math.min(3, Math.floor(k * 4));
  box(g, ['#6ab4e8', '#c88a5a', '#9aa8b8', '#8ac4e0'][q], 0, y, W, h); box(g, ['#9ad4ee', '#e8b070', '#c4ccd4', '#b8e0e8'][q], 0, y + h * 0.6, W, h * 0.4);
  if (q === 0) disc(g, '#fff6c0', 70 + k * 300, y + 24, 13);
  return () => { if (q === 1 || q === 2) for (let i = 0; i < 46; i++) box(g, q === 2 ? '#ffffff' : ['#c86a20', '#a84a18', '#d8a030'][i % 3], ((i * 61 + Math.sin(t * 2 + i) * 14) % W + W) % W, ((i * 43 + t * (q === 2 ? 34 : 56)) % H), q === 2 ? 2 : 4, q === 2 ? 2 : 3); };
}

/** One year, in one corner of the place. `k` runs from 0 to 1 through it and `age` from 0 to 1 over ten years. */
export function life(g: G, what: Life, t: number, k: number, age: number) {
  const me: Guy = { hair: hairOf(age), beard: 0.2 + Math.min(0.8, age * 1.5 + k * 0.1) };
  if (what === 'yard') {
    const weather = season(g, k, t, 0, 150);
    box(g, '#3a3d46', 0, 96, W, 60); for (let x = 0; x < W; x += 9) { g.strokeStyle = '#8a909a'; g.lineWidth = 1; g.beginPath(); g.arc(x, 93, 5, 0, Math.PI * 2); g.stroke(); }
    box(g, '#2a2c34', 396, 34, 30, 122); box(g, '#1a1c22', 386, 22, 50, 28); box(g, '#31424c', 392, 30, 38, 12); guy(g, 411, 52, 0.3, { top: GUARD });
    box(g, '#8a8478', 0, 156, W, H - 156); for (let i = 0; i < 40; i++) box(g, '#7a746a', (i * 97) % W, 160 + (i * 31) % 100, 6, 2);
    // A hoop and a game going on, and the weight bench.
    line(g, '#3a3c40', 4, 80, 176, 80, 92); box(g, '#e8e4da', 66, 80, 30, 20); box(g, '#c4501a', 74, 98, 14, 3);
    const bx = 112 + Math.sin(t * 2.2) * 24, by = 150 - Math.abs(Math.sin(t * 2.2)) * 62; guy(g, 140 + Math.sin(t * 1.4) * 10, 196, 0.8, { pose: 'walk', step: t * 7, skin: '#74492f' }); guy(g, 60, 200, 0.8, { pose: 'walk', step: t * 7 + 2, skin: '#e0b48c', hair: '#8a6638' }); disc(g, '#c4601a', bx, by, 5);
    box(g, '#23262c', 230, 226, 100, 10); box(g, '#23262c', 238, 236, 8, 18); box(g, '#23262c', 314, 236, 8, 18);
    guy(g, 280, 252, 1.5, { ...me, pose: 'lift', step: t * 4.2 });
    guy(g, 430, 224, 1.1, { top: GUARD, skin: '#e0b48c', cap: '#1a2236' });
    weather();
  } else if (what === 'mess') {
    bricks(g, '#a8a088', '#948c76', 0, 0, W, 150); box(g, '#5a5448', 0, 150, W, H - 150);
    for (const x of [40, 150, 260, 370]) { box(g, '#3a3c40', x, 24, 74, 48); box(g, '#9ec4d8', x + 4, 28, 66, 40); for (let i = 12; i < 70; i += 14) box(g, '#3a3c40', x + i, 28, 3, 40); }
    box(g, '#3a3c40', 320, 96, 150, 50); box(g, '#c4c8cc', 318, 92, 154, 7); for (let i = 0; i < 4; i++) box(g, ['#c8a050', '#8a5a30', '#6a8a50', '#d8d0c0'][i], 328 + i * 36, 86, 28, 6); guy(g, 390, 130, 0.9, { top: '#e8e4da', skin: '#9c6b4a', cap: '#e8e4da' });
    for (let i = 0; i < 4; i++) guy(g, 44 + i * 66, 184, 0.9, { pose: 'sit', skin: ['#e0b48c', '#74492f', '#c08a62', '#d29c77'][i], hair: ['#5a3c22', '#17130f', '#1c140e', '#9a4a22'][i] });
    box(g, '#c4c8cc', 6, 166, 300, 10); box(g, '#6a7078', 20, 176, 6, 34); box(g, '#6a7078', 284, 176, 6, 34);
    const queue = (t * 16) % 46; for (let i = 0; i < 3; i++) guy(g, 298 + i * 46 + queue, 196, 1, { pose: 'walk', step: t * 3 + i, skin: ['#ac7a56', '#eac0a2', '#5d3a26'][i] });
    const bite = Math.max(0, Math.sin(t * 3.4));
    guy(g, 190, 262, 1.55, { ...me, pose: 'sit' }); box(g, me.skin ?? SKIN, 210, 226 - bite * 36, 9, 9); box(g, '#c4c8cc', 214, 220 - bite * 36, 3, 10);
    box(g, '#aab0b6', 40, 230, 320, 14); box(g, '#6a7078', 70, 244, 10, 26); box(g, '#6a7078', 320, 244, 10, 26);
    for (const x of [78, 168, 268]) { box(g, '#8a7a5a', x, 222, 46, 9); box(g, '#c8a050', x + 5, 219, 12, 4); box(g, '#6a8a50', x + 22, 219, 9, 4); box(g, '#d8d0c0', x + 34, 217, 8, 7); }
  } else if (what === 'laundry') {
    box(g, '#6a7a80', 0, 0, W, 190); for (let x = 0; x < W; x += 24) box(g, '#62727a', x, 0, 1, 190); box(g, '#4a4e52', 0, 190, W, H - 190);
    box(g, '#3a3c40', 0, 28, W, 6); for (const x of [30, 190, 350]) { box(g, '#3a3c40', x, 0, 6, 70); for (let i = 0; i < 5; i++) { const s = (t * 0.7 + i / 5 + x) % 1; disc(g, `rgba(235,240,245,${0.3 * (1 - s)})`, x + 3 + Math.sin(i + t) * 8, 70 - s * 40, 4 + s * 11); } }
    for (let i = 0; i < 4; i++) { const x = 18 + i * 86; box(g, '#c4c8cc', x, 76, 76, 112); box(g, '#9aa0a8', x, 76, 76, 18); disc(g, '#3a3c40', x + 12, 85, 4); box(g, i % 2 ? '#40e080' : '#f0c030', x + 56, 82, 10, 5); disc(g, '#6a7078', x + 38, 138, 30); disc(g, '#1c2634', x + 38, 138, 24); for (let j = 0; j < 4; j++) { const a = t * (5 + i) + (j * Math.PI) / 2; disc(g, ['#e8701a', '#e8e4da', '#b85410', '#c4ccd4'][j], x + 38 + Math.cos(a) * 13, 138 + Math.sin(a) * 13, 7); } }
    guy(g, 420, 200, 1.2, { top: GUARD, skin: '#74492f', cap: '#1a2236' });
    guy(g, 250, 262, 1.55, { ...me, pose: 'fold', step: t * 6 });
    box(g, '#8a7a5a', 130, 218, 240, 12); box(g, '#6a5a40', 140, 230, 10, 40); box(g, '#6a5a40', 350, 230, 10, 40);
    for (let i = 0; i < Math.min(5, 1 + Math.floor(k * 6)); i++) { box(g, ORANGE, 148, 210 - i * 7, 40, 6); box(g, '#e8e4da', 316, 210 - i * 7, 36, 6); }
    box(g, '#aab0b6', 26, 214, 74, 40); for (let i = 0; i < 6; i++) disc(g, i % 2 ? ORANGE : '#e8e4da', 34 + i * 11, 213, 9); for (const x of [36, 90]) disc(g, '#1c1c22', x, 258, 7);
  } else if (what === 'library') {
    box(g, '#4a3a2a', 0, 0, W, 196); box(g, '#2c221a', 0, 196, W, H - 196);
    for (let shelf = 0; shelf < 4; shelf++) { const y = 20 + shelf * 40; box(g, '#6a5238', 16, y + 32, 250, 5); for (let x = 20, i = 0; x < 258; i++) { const w = 5 + ((i * 7 + shelf * 3) % 6); box(g, ['#a8201c', '#2c3a58', '#3a6a3a', '#c8a050', '#6a2a4a', '#8a8478'][(i + shelf) % 6], x, y + 6 + ((i * 5) % 7), w - 1, 26 - ((i * 5) % 7)); x += w; } }
    box(g, '#16181c', 320, 26, 110, 84); const weather = season(g, k, t, 32, 72); box(g, '#4a3a2a', 0, 32, 325, 72); box(g, '#4a3a2a', 425, 32, 55, 72); void weather; for (const x of [346, 371, 396]) box(g, '#16181c', x, 32, 4, 72);
    for (let shelf = 0; shelf < 2; shelf++) { const y = 20 + shelf * 40; box(g, '#6a5238', 16, y + 32, 250, 5); for (let x = 20, i = 0; x < 258; i++) { const w = 5 + ((i * 7 + shelf * 3) % 6); box(g, ['#a8201c', '#2c3a58', '#3a6a3a', '#c8a050', '#6a2a4a', '#8a8478'][(i + shelf) % 6], x, y + 6 + ((i * 5) % 7), w - 1, 26 - ((i * 5) % 7)); x += w; } }
    guy(g, 420, 208, 1, { top: '#6a4a5a', skin: '#e0b48c', hair: '#8a8478', pose: 'sit' });
    guy(g, 210, 258, 1.7, { ...me, pose: 'sit' });
    box(g, '#7a5232', 90, 214, 270, 13); box(g, '#5a3a22', 104, 227, 12, 43); box(g, '#5a3a22', 336, 227, 12, 43);
    const turn = (t * 0.7) % 1; box(g, '#f0ece0', 176, 205, 34, 10); box(g, '#e0dcd0', 212, 205, 34, 10); if (turn < 0.3) poly(g, '#fffdf4', 211, 215, 211 + Math.cos((turn / 0.3) * Math.PI) * 33, 205 - Math.sin((turn / 0.3) * Math.PI) * 16, 211, 205);
    for (let i = 0; i < Math.floor(age * 8) + 2; i++) box(g, ['#2c3a58', '#a8201c', '#3a6a3a'][i % 3], 120, 208 - i * 7, 36 - (i % 2) * 5, 6);
    line(g, '#1c1c22', 3, 310, 214, 318, 184, 300, 176); poly(g, '#3a6a3a', 286, 186, 296, 170, 316, 174); poly(g, '#fff2b026', 288, 186, 314, 176, 340, 214, 236, 214);
  } else if (what === 'visit') {
    bricks(g, '#8a8478', '#787266', 0, 0, W, H);
    box(g, '#2c2e32', 70, 40, 340, 170); box(g, '#6a7a86', 78, 48, 324, 154);
    guy(g, 318, 226, 1.6, { top: '#7a3a4a', skin: '#c08a62', hair: '#2a1c13', pose: 'sit' }); box(g, '#2a1c13', 300, 118, 36, 34); box(g, '#c08a62', 307, 122, 22, 24); box(g, '#141010', 311, 131, 3, 2); box(g, '#141010', 322, 131, 3, 2);
    guy(g, 162, 226, 1.6, { ...me, pose: 'sit' });
    // Hand to the glass, both sides.
    const lift = ease((k - 0.2) * 3); box(g, SKIN, 222, 160 - lift * 26, 13, 15); box(g, ORANGE, 190, 164 - lift * 14, 34, 10); box(g, '#c08a62', 245, 160 - lift * 26, 13, 15); box(g, '#7a3a4a', 256, 164 - lift * 14, 34, 10);
    for (const x of [130, 344]) { box(g, '#14141a', x, 108, 10, 26); line(g, '#14141a', 2, x + 5, 134, x + 14, 180, x - 2, 204); }
    box(g, '#3a3c40', 236, 48, 8, 154); box(g, '#ffffff18', 244, 48, 158, 154); poly(g, '#ffffff14', 260, 48, 300, 48, 250, 202, 244, 202, 244, 90);
    box(g, '#5a5448', 60, 204, 360, 22); box(g, '#3a362e', 60, 226, 360, H - 226);
    guy(g, 440, 252, 1.25, { top: GUARD, skin: '#e0b48c', cap: '#1a2236' });
    words(g, 'VISITS 15 MINUTES', 240, 24, 15, '#2c2e32');
  } else {
    cell(g, t, age, false);
    guy(g, 130, 228, 1.5, { ...me, pose: 'sit' });
    box(g, '#f0ece0', 152, 182, 20, 14); for (let i = 0; i < 3; i++) box(g, '#6a6a70', 155, 185 + i * 3, 14, 1);
    bars(g, 1); box(g, '#05081844', 0, 0, W, H);
  }
}

/** The morning you are let out: the steel door, you coming through it, and whoever is or isn't waiting. */
export function gate(g: G, t: number, age: number, met: boolean) {
  ['#2a3a6a', '#6a5a8a', '#d8806a', '#f8b870', '#ffdca0'].forEach((c, i) => box(g, c, 0, i * 26, W, 27));
  box(g, '#ffdca0', 0, 130, W, 76); disc(g, '#fff2c0', 396, 126 - ease(t / 4) * 34, 22);
  for (let i = 0; i < 4; i++) { const x = ((i * 130 + t * 8) % (W + 40)) - 20, y = 30 + (i * 19) % 40 + Math.sin(t * 2 + i) * 2; line(g, '#2a2438', 1, x - 5, y - 2, x, y, x + 5, y - 2); }
  bricks(g, '#5a5660', '#4a4650', 0, 70, 296, 134); for (let x = 0; x < 296; x += 9) { g.strokeStyle = '#a0a6b0'; g.lineWidth = 1; g.beginPath(); g.arc(x, 67, 5, 0, Math.PI * 2); g.stroke(); }
  box(g, '#3a3842', 8, 26, 34, 178); box(g, '#22202a', 0, 14, 52, 30); box(g, '#31424c', 6, 22, 40, 12);
  const open = ease((t - 0.3) / 1.1); box(g, '#0c0a10', 100, 96, 86, 108); box(g, '#3a3d46', 100 - open * 70, 96, 86 - open * 16, 108); if (open < 1) for (let y = 108; y < 200; y += 22) box(g, '#23252c', 100 - open * 70, y, 86 - open * 16, 3); box(g, '#c8a040', 96, 88, 94, 8);
  box(g, '#8a7a6a', 0, 204, W, H - 204); box(g, '#6a5a4e', 0, 236, W, 4); box(g, '#3a3438', 0, 240, W, 30);
  if (met) {
    // A car at the kerb, and somebody leaning on it.
    box(g, '#1c2030', 318, 202, 140, 34); poly(g, '#1c2030', 342, 203, 362, 180, 420, 180, 438, 203); poly(g, '#8ab0c8', 350, 201, 365, 185, 388, 185, 388, 201); poly(g, '#8ab0c8', 394, 185, 416, 185, 429, 201, 394, 201); box(g, '#fff0c0', 452, 210, 6, 8); box(g, '#ff3a2a', 317, 210, 5, 8);
    for (const x of [346, 432]) { disc(g, '#0a0a0c', x, 236, 14); disc(g, '#8a9098', x, 236, 6); }
    guy(g, 306, 236, 1.05, { top: '#2a4a3a', skin: '#74492f', hair: '#17130f' }); if (t > 2) { box(g, '#2a4a3a', 290, 178, 6, 18); box(g, '#74492f', 290, 170, 6, 9); }
  } else { line(g, '#2a2c30', 4, 356, 236, 356, 140); box(g, '#2a5aa8', 338, 130, 38, 24); words(g, 'BUS', 357, 142, 18, '#fff'); box(g, '#6a5238', 380, 216, 70, 8); box(g, '#3a2c20', 386, 224, 6, 14); box(g, '#3a2c20', 438, 224, 6, 14); }
  // Out you come, with your things in a paper bag.
  const k = ease((t - 1.1) / 2.6), x = 143 + k * 90, y = 204 + k * 48, s = 1 + k * 0.7;
  if (t > 1.1) { guy(g, x, y, s, { top: CIVVY, hair: hairOf(age), beard: 0.2 + Math.min(0.8, age * 1.5), pose: k < 1 ? 'walk' : 'stand', step: t * 8 }); box(g, '#a8865a', x + 12 * s, y - 36 * s, 15 * s, 18 * s); box(g, '#8a6a44', x + 12 * s, y - 36 * s, 15 * s, 3 * s); }
}
