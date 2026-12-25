import './escapeScene.css';
import type { Sfx } from '../audio';
import { cutscene } from './cutscene';

/**
 * Getting away, as a scene over the whole screen: the city's lights sink behind a boat (or drop away under a plane), the
 * days cross the sea, and it all ends on a beach somewhere warm. Drawn small on a canvas and scaled up, to sit with the
 * game's own picture. It leads into the screen with the run's figures.
 */
export const ESCAPE = { /** Seconds for leaving, for the crossing and for coming in to the island. */ away: 3.6, cross: 3.2, land: 3.4 };
export interface Getaway { by: 'sea' | 'air'; /** Cash in the bag, as words. */ cash: string; /** Who came along. */ with: string[] }
const W = 320, H = 180, SEA = 112;

type G = CanvasRenderingContext2D;
const box = (g: G, c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h)); };
const disc = (g: G, c: string, x: number, y: number, r: number) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
const poly = (g: G, c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
/** The sky in bands, top to horizon, and the water under it with moving glints. */
function seascape(g: G, t: number, sky: string[], sea: string[], glint: string) {
  sky.forEach((c, i) => box(g, c, 0, (i * SEA) / sky.length, W, SEA / sky.length + 1));
  sea.forEach((c, i) => box(g, c, 0, SEA + (i * (H - SEA)) / sea.length, W, (H - SEA) / sea.length + 1));
  for (let i = 0; i < 46; i++) { const y = SEA + 3 + ((i * 29) % (H - SEA - 4)), x = (((i * 83 + t * (8 + (y - SEA) / 3)) % (W + 30)) + W + 30) % (W + 30) - 20; box(g, glint, x, y, 3 + (i % 3) * 3, 1); }
}
function boat(g: G, x: number, y: number, k: number) {
  const r = (c: string, dx: number, dy: number, w: number, h: number) => box(g, c, x + dx * k, y + dy * k, w * k, h * k);
  poly(g, '#14161c', x - 26 * k, y - 6 * k, x + 30 * k, y - 6 * k, x + 22 * k, y + 5 * k, x - 20 * k, y + 5 * k);
  r('#8a2a22', -20, 2, 42, 3); r('#d8d6c8', -16, -14, 16, 8); r('#31424c', -13, -12, 10, 3); r('#14161c', 8, -26, 2, 20); r('#ffe8b0', 8, -28, 2, 2); r('#6a5238', 12, -11, 8, 5); r('#6a5238', 2, -10, 7, 4);
  // Somebody at the rail, looking back.
  r('#0b0c10', -23, -13, 3, 8); r('#c89a78', -23, -16, 3, 3);
}
function plane(g: G, x: number, y: number, k: number, tilt: number) {
  g.save(); g.translate(x, y); g.rotate(tilt); g.scale(k, k);
  poly(g, '#e8e6dc', -22, -3, 18, -3, 27, 0, 18, 3, -22, 2); poly(g, '#c4140a', -22, -3, -26, -13, -19, -13, -13, -3); poly(g, '#a8a89e', -4, 1, -14, 12, -7, 12, 8, 1);
  for (let i = 0; i < 5; i++) box(g, '#31424c', -8 + i * 5, -2, 2, 2);
  g.restore();
}
/** The city from the water: blocks with lit windows, sliding and sinking away as `far` grows. */
function city(g: G, far: number) {
  const k = 1 - far * 0.75, base = SEA + far * 6;
  for (let i = 0; i < 17; i++) {
    const w = (12 + ((i * 7) % 11)) * k, h = (16 + ((i * 37) % 46)) * k, x = i * 19 * k - far * 30;
    box(g, '#0d0f1c', x, base - h, w, h);
    for (let y = base - h + 3; y < base - 3; y += 5) for (let u = 2; u < w - 2; u += 4) if ((Math.round(u) * 7 + Math.round(y) * 13 + i) % 5 === 0) { box(g, '#ffcb5e', x + u, y, 1, 2); box(g, '#5a4a2a', x + u, base * 2 - y + 2, 1, 1); }
  }
}
function palm(g: G, x: number, y: number, h: number, sway: number) {
  const top = x + h * 0.25 + sway, up = y - h;
  g.strokeStyle = '#5a3a22'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - h * 0.6, top, up); g.stroke();
  for (const [dx, dy] of [[-28, 8], [-22, -10], [-4, -16], [18, -11], [28, 6], [8, 14]]) { g.fillStyle = dx % 4 ? '#1f7a3a' : '#2a9446'; g.beginPath(); g.moveTo(top, up); g.quadraticCurveTo(top + dx * 0.5, up + dy - 7, top + dx + sway, up + dy); g.quadraticCurveTo(top + dx * 0.5, up + dy + 1, top, up + 3); g.fill(); }
  disc(g, '#5a3a22', top - 2, up + 3, 2); disc(g, '#6a482a', top + 2, up + 4, 2);
}
/** The island, `near` going from a shape on the horizon to the beach underfoot. */
function island(g: G, t: number, near: number) {
  const k = 0.25 + 0.75 * near, cx = 232 - 40 * near, y = SEA + 2 + 30 * near;
  poly(g, '#1d5a3c', cx - 90 * k, y, cx - 40 * k, y - 44 * k, cx - 6 * k, y - 22 * k, cx + 34 * k, y - 62 * k, cx + 96 * k, y);
  g.fillStyle = '#f2d79a'; g.beginPath(); g.ellipse(cx, y + 3 * k, 118 * k, 14 * k, 0, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 3; i++) box(g, '#fff6e0', cx - 108 * k + i * 12 + Math.sin(t * 2 + i) * 4, y + (12 + i * 3) * k, 190 * k - i * 24, 1);
  // A hut with a light on, and palms round it.
  box(g, '#7a5232', cx + 18 * k, y - 16 * k, 26 * k, 16 * k); poly(g, '#c89a4a', cx + 13 * k, y - 16 * k, cx + 31 * k, y - 30 * k, cx + 49 * k, y - 16 * k); box(g, '#ffd97a', cx + 27 * k, y - 10 * k, 7 * k, 10 * k);
  const sway = Math.sin(t * 1.4) * 2; for (const [dx, h] of [[-66, 58], [-46, 44], [62, 52], [82, 36]]) palm(g, cx + dx * k, y + 2, h * k, sway * k);
}

/** One frame of the scene, `t` seconds in. */
export function drawGetaway(g: G, t: number, by: Getaway['by']) {
  const { away, cross, land } = ESCAPE;
  g.clearRect(0, 0, W, H);
  if (t < away) {
    const k = t / away;
    seascape(g, t, ['#070a1c', '#0d1230', '#1b1c44', '#3a2650', '#6a3050'], ['#141a3a', '#0c1028', '#070a1a'], '#3a4470');
    disc(g, '#e8e6dc', 268, 26, 9); disc(g, '#070a1c', 264, 23, 8); for (let i = 0; i < 40; i++) box(g, '#c8d0ff', (i * 71) % W, (i * 23) % 60, 1, 1);
    city(g, k * (by === 'air' ? 1 : 0.85));
    if (by === 'sea') { boat(g, 120 + k * 90, 146, 1.6 - k * 0.3); for (let i = 1; i < 10; i++) box(g, '#8a94c0', 80 + k * 90 - i * 9, 153 + (i % 3) * 2 + i, 8, 1); }
    else plane(g, 40 + k * 190, 120 - k * k * 92, 1.4 - k * 0.4, -0.32 * (1 - k * 0.6));
  } else if (t < away + cross) {
    // Days on the way: the sky turns over and over, and it gets warmer each time.
    const k = (t - away) / cross, day = (k * 3) % 1, warm = Math.floor(k * 3);
    const skies = [['#070a1c', '#141a40', '#2a2a58', '#4a3a68'], ['#f0a060', '#f4bc78', '#f8d090', '#fce0a8'], ['#3a8ad8', '#5aa6e4', '#86c4ee', '#b8e0f4'], ['#4a2a6a', '#a8486a', '#e8784a', '#f8b058']];
    const sky = skies[day < 0.18 ? 0 : day < 0.36 ? 1 : day < 0.78 ? 2 : 3];
    seascape(g, t * 6, sky, warm > 0 ? ['#1a8aa0', '#126a88', '#0c4c70'] : ['#24508a', '#1a3a6a', '#10284c'], '#d8f0ff');
    disc(g, day < 0.18 ? '#e8e6dc' : '#fff0a0', day * W, SEA - 8 - Math.sin(day * Math.PI) * 76, day < 0.18 ? 6 : 10);
    for (let i = 0; i < 4; i++) box(g, '#ffffff55', ((i * 97 - t * 60) % (W + 60) + W + 60) % (W + 60) - 40, 18 + i * 17, 34, 4);
    if (by === 'sea') boat(g, 160, 146 + Math.sin(t * 4) * 2, 1.5);
    else plane(g, 160, 70 + Math.sin(t * 3) * 3, 1.8, -0.03);
  } else {
    const k = Math.min(1, (t - away - cross) / land), near = k * k * (3 - 2 * k);
    seascape(g, t, ['#2a6ac8', '#3f8cda', '#6ab4e8', '#9ad4ee', '#ffe2b0', '#ffc888'], ['#38c8c0', '#20b0b8', '#1490a8', '#0e7894'], '#c8fff4');
    disc(g, '#fff6c0', 66, 74 - near * 24, 17); disc(g, '#fffbe6', 66, 74 - near * 24, 12);
    for (let i = 0; i < 5; i++) { const x = ((i * 53 + t * 14) % (W + 20)) - 10, y = 30 + ((i * 17) % 30) + Math.sin(t * 3 + i) * 2; box(g, '#ffffff', x, y, 3, 1); box(g, '#ffffff', x + 4, y, 3, 1); box(g, '#ffffff', x + 3, y + 1, 1, 1); }
    island(g, t, near);
    if (by === 'sea') boat(g, 34 + near * 56, 142 + near * 18 + Math.sin(t * 2), 0.8 + near * 0.5);
    else if (k < 0.8) plane(g, -30 + k * 260, 30 + k * 62, 1.1 - k * 0.7, 0.2);
  }
}

/** Puts the scene up. `done` is called once the player goes on to the figures. */
export function escapeScene(e: Getaway, sound: (n: Sfx, volume?: number) => void, done: () => void): void {
  const { away, cross, land } = ESCAPE, arrive = away + cross + land;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'The city falls behind, and a tropical island comes up ahead');
  const g = canvas.getContext('2d')!;
  const stamp = document.createElement('div'); stamp.className = 'stamp';
  const company = e.with.length ? `${e.with.join(', ')} beside you` : 'Nobody beside you';
  const scene = cutscene({
    id: 'escape', sound, done,
    end(s) {
      stamp.textContent = '';
      s.splash('YOU MADE IT', `${company}. ${e.cash} in the bag, and nobody here knows your name.`);
      s.each(t => { drawGetaway(g, arrive + t, e.by); });
      s.sound('done'); s.sound('cash');
      s.button('See what you did');
    },
  });
  scene.root.prepend(canvas, stamp);
  drawGetaway(g, 0, e.by);
  scene.splash(e.by === 'sea' ? 'CAST OFF' : 'WHEELS UP', 'The city gets smaller. The warrant stays with it.');
  scene.sound(e.by === 'sea' ? 'horn' : 'crank');
  scene.each(t => {
    if (t >= arrive) { scene.finish(); return true; }
    drawGetaway(g, t, e.by);
    stamp.textContent = t >= away && t < away + cross ? `DAY ${1 + Math.floor(((t - away) / cross) * (e.by === 'sea' ? 12 : 2))}` : '';
  });
  scene.at(away, () => { scene.splash('GONE'); scene.sound('crash', 0.5); });
  if (e.by === 'sea') scene.at(away + cross * 0.6, () => scene.sound('bell'));
  scene.at(away + cross, () => { scene.splash('PARADISE'); scene.sound('chime'); });
  scene.at(away + cross + land * 0.5, () => scene.sound('drip'));
}
