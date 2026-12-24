/**
 * The name on the title screen, drawn after Brogreen's mockup: "Justle" painted on brick and "World" in banded gold,
 * both leaning uphill with deep block sides, and a Cuban link chain slung under them. It is drawn once, at twice the
 * size of the mockup so it stays sharp. What moves does so by CSS transform and opacity alone, so it carries on while
 * the city and its shaders are still being built.
 */
const FONT = '"Jersey 10"';
/** The logo's box in the mockup's pixels, and how many canvas pixels each of those gets. */
const LEFT = 363, TOP = 70, W = 1015, H = 680, SHARP = 2;

/** A letter's box as its top left, top right and bottom left corners. */
type Box = [string, number, number, number, number, number, number];
/** Both words are measured in "Justle"'s own leaning space: across its baseline, and down its letters. */
const ORIGIN = [441, 232], ACROSS = [1, -0.167], DOWN = [-0.2, 1];
const JUSTLE: Box[] = [['J', 0, 0, 131, -3, 0, 236], ['U', 141, -2, 295, -3, 141, 235], ['S', 308, -1, 458, -4, 308, 236], ['T', 468, -3, 606, -7, 468, 236], ['L', 616, -7, 741, -8, 619, 238], ['E', 746, -9, 882, -10, 748, 237]];
const WORLD: Box[] = [['W', 100, 261, 284, 265, 130, 418], ['O', 310, 263, 432, 268, 326, 428], ['R', 444, 266, 564, 271, 458, 440], ['L', 580, 270, 690, 272, 598, 447], ['D', 700, 264, 824, 270, 712, 446]];
/** The corners were measured round each letter's border, so the letter itself sits `by` inside them. */
const inset = (word: Box[], by: number): Box[] => word.map(([ch, x, y, rx, ry, bx, low]) => [ch, x + by, y + by, rx - by, ry + by, bx + by, low - by]);
/** How far the block sides reach, down and to the right. */
const DEEP = [30, 32];

function sheet() {
  const c = document.createElement('canvas'); c.width = W * SHARP; c.height = H * SHARP;
  const g = c.getContext('2d')!; g.lineJoin = 'miter'; g.miterLimit = 2;
  return { c, g };
}
/** Draws in the mockup's pixels, moved by `dx`, `dy`. */
const flat = (g: CanvasRenderingContext2D, dx = 0, dy = 0) => g.setTransform(SHARP, 0, 0, SHARP, (dx - LEFT) * SHARP, (dy - TOP) * SHARP);
/** Draws in the leaning space of the words. */
function lean(g: CanvasRenderingContext2D, dx = 0, dy = 0) { flat(g, dx, dy); g.transform(ACROSS[0], ACROSS[1], DOWN[0], DOWN[1], ORIGIN[0], ORIGIN[1]); }

/** Each letter stretched to fill its box, filled or outlined. */
function letters(g: CanvasRenderingContext2D, word: Box[], dx: number, dy: number, paint: (ch: string, stretch: number) => void) {
  for (const [ch, x, y, rx, ry, bx, by] of word) {
    lean(g, dx, dy); g.font = `200px ${FONT}`; g.textBaseline = 'alphabetic';
    const m = g.measureText(ch), l = -m.actualBoundingBoxLeft, w = m.actualBoundingBoxRight - l, up = m.actualBoundingBoxAscent;
    g.transform((rx - x) / w, (ry - y) / w, (bx - x) / up, (by - y) / up, x, y);
    g.translate(-l, up); paint(ch, (by - y) / up);
  }
}
/** The letters grown by `edge` of the mockup's pixels, in one color. */
function solid(g: CanvasRenderingContext2D, word: Box[], dx: number, dy: number, color: string, edge: number) {
  g.fillStyle = g.strokeStyle = color;
  letters(g, word, dx, dy, (ch, stretch) => { if (edge) { g.lineWidth = edge * 2 / stretch; g.strokeText(ch, 0, 0); } g.fillText(ch, 0, 0); });
}
/** The block sides: the letters stacked back from the face, darkest furthest away, inside a black line. */
function sides(g: CanvasRenderingContext2D, word: Box[], rim: number, far: string, near: string) {
  const steps = 16, at = (i: number) => [DEEP[0] * i / steps, DEEP[1] * i / steps] as const;
  for (let i = steps; i >= 0; i--) solid(g, word, ...at(i), '#0b0706', rim + 7);
  for (let i = steps; i >= 1; i--) solid(g, word, ...at(i), i > steps / 2 ? far : near, rim);
}

/** The same picture every launch. */
function dice(seed: number) { return () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }; }

/** The brick wall and the paint on it, in the leaning space. */
function wall(g: CanvasRenderingContext2D) {
  const r = dice(7), bw = 50, bh = 21;
  lean(g); g.fillStyle = '#d9c3ae'; g.fillRect(-20, -20, 940, 280);
  for (let row = -1; row * bh < 260; row++) for (let x = (row & 1) * -bw / 2 - 25; x < 920; x += bw) {
    const y = row * bh;
    g.fillStyle = `hsl(${4 + r() * 14} ${58 + r() * 20}% ${27 + r() * 17}%)`; g.fillRect(x + 1.5, y + 1.5, bw - 3.5, bh - 3.5);
    g.fillStyle = 'rgb(255 215 190 / .18)'; g.fillRect(x + 1.5, y + 1.5, bw - 3.5, 3);
    g.fillStyle = 'rgb(0 0 0 / .2)'; g.fillRect(x + 1.5, y + bh - 5, bw - 3.5, 3);
  }
  // Clouds of spray: teal low on the U, orange on the S, green low on the T, purple high on the E.
  for (const [x, y, big, color, strength] of [[235, 215, 95, '23 214 232', 0.85], [395, 95, 100, '255 190 20', 0.9], [540, 190, 70, '90 240 40', 1], [810, 55, 110, '176 50 255', 0.85]] as const) {
    const c = g.createRadialGradient(x, y, 0, x, y, big);
    c.addColorStop(0, `rgb(${color} / ${strength})`); c.addColorStop(0.6, `rgb(${color} / ${strength * 0.7})`); c.addColorStop(1, `rgb(${color} / 0)`);
    g.fillStyle = c; g.fillRect(x - big, y - big, big * 2, big * 2);
    for (let i = 0; i < 40; i++) { const a = r() * 7, far = big * (0.3 + r() * 0.7); g.fillStyle = `rgb(${color})`; g.fillRect(x + Math.cos(a) * far, y + Math.sin(a) * far, 3, 3); }
  }
  // The blue neon stroke that runs the length of the word.
  const wave = new Path2D('M20 120 C60 105 85 150 115 195 C135 225 150 225 170 205 C200 175 215 185 240 170 C275 145 285 100 330 130 C365 165 370 215 405 208 C445 195 470 140 505 125 C530 80 555 65 580 100 C600 135 600 180 635 180 C665 175 680 140 720 130 C750 115 770 90 800 95 C825 110 830 180 860 180 C885 175 890 140 930 120');
  g.lineCap = 'round';
  for (const [color, width] of [['#0d0a10', 27], ['#12cfee', 19], ['#eafdff', 6]] as const) { g.strokeStyle = color; g.lineWidth = width; g.stroke(wave); }
  const line = (color: string, width: number, ...p: number[]) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  // Drips and tags.
  line('#6dff2e', 7, 18, 185, 68, 178); line('#6dff2e', 7, 46, 168, 40, 232);
  line('#ff8a14', 6, 158, 130, 152, 216); line('#ff8a14', 6, 408, 178, 405, 220); line('#9a3cff', 6, 232, 118, 228, 165); line('#9a3cff', 5, 108, 45, 105, 105);
  line('#ff2e93', 7, 508, 140, 505, 188); line('#ffc814', 6, 868, 150, 866, 200);
  line('#ffc814', 5, 420, 132, 434, 98, 446, 112, 452, 134, 420, 132);
  line('#ffd21f', 6, 816, 92, 818, 60, 832, 78, 846, 56, 858, 90, 816, 92);
  for (let i = 0; i < 70; i++) { g.fillStyle = ['#ffd21f', '#ff2e93', '#18d6e8', '#ffffff'][Math.floor(r() * 4)]; g.globalAlpha = 0.6; g.fillRect(r() * 880, r() * 235, 3, 3); }
  g.globalAlpha = 1;
  // The glint on the S.
  for (let a = 0; a < 4; a++) { const x = Math.cos(a * Math.PI / 4), y = Math.sin(a * Math.PI / 4), n = a % 2 ? 10 : 18; line('#fff', 5, 350 - x * n, 62 - y * n, 350 + x * n, 62 + y * n); }
}

/** Gold in hard steps of light and dark, as on a chunky old console, each letter shaded on its own. */
function goldFace(g: CanvasRenderingContext2D) {
  const bands = ['#fff27a', '#ffdf3a', '#ffd321', '#fff6a0', '#ffc915', '#ffd92e', '#ffea6b', '#f4ae0c', '#dd920a', '#f7b514'];
  const r = dice(11);
  for (let row = 0; row < bands.length; row++) {
    // A stair of short blocks rather than a ruled line between one band and the next.
    for (let x = 60; x < 880; x += 26) { lean(g); g.fillStyle = bands[row]; g.fillRect(x, 255 + row * 20 + Math.floor(r() * 3) * 4 - 4, 27, 28); }
  }
}

/** One Cuban link: a fat ring lying across the chain, turned one way or the other. */
function ring(g: CanvasRenderingContext2D, x: number, y: number, angle: number, rx: number, ry: number) {
  flat(g); g.translate(x, y); g.rotate(angle);
  const oval = (color: string, width: number, dy = 0) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.ellipse(0, dy, rx, ry, 0, 0, 7); g.stroke(); };
  oval('#160c02', 14); oval('#a86c06', 10); oval('#ffc417', 6.5, -0.5); oval('#fff09a', 2, -2);
}
const ENDS = [[565, 619], [1088, 570]] as const;
function chain() {
  const { c, g } = sheet();
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M565 619 C625 700 700 722 800 718 C920 710 1020 660 1088 570');
  const long = path.getTotalLength();
  for (let d = 24, n = 0; d < long - 20; d += 15, n++) {
    const p = path.getPointAtLength(d), q = path.getPointAtLength(d + 2), along = Math.atan2(q.y - p.y, q.x - p.x);
    ring(g, p.x, p.y, along + (n % 2 ? 0.8 : -0.8), 16, 9);
  }
  for (const [x, y] of ENDS) ring(g, x, y, -0.3, 19, 16);
  return c;
}

function words() {
  const { c, g } = sheet(), justle = inset(JUSTLE, 8), world = inset(WORLD, 3);
  // "Justle": block sides, a black line, a cream border, another black line, then the wall showing through.
  sides(g, justle, 8, '#17100d', '#2c1d17');
  solid(g, justle, 0, 0, '#0d0807', 13); solid(g, justle, 0, 0, '#fff0cc', 8); solid(g, justle, 0, 0, '#2a120c', 2);
  const painted = sheet(); wall(painted.g);
  const cut = sheet(); solid(cut.g, justle, 0, 0, '#000', 0);
  painted.g.setTransform(1, 0, 0, 1, 0, 0); painted.g.globalCompositeOperation = 'destination-in'; painted.g.drawImage(cut.c, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(painted.c, 0, 0);
  // "World" sits in front of it.
  sides(g, world, 5, '#2b1a02', '#6a4304');
  solid(g, world, 0, 0, '#140b01', 8); solid(g, world, 0, 0, '#ffe98c', 4.5);
  const gold = sheet(); goldFace(gold.g);
  const shape = sheet(); solid(shape.g, world, 0, 0, '#000', 0);
  gold.g.setTransform(1, 0, 0, 1, 0, 0); gold.g.globalCompositeOperation = 'destination-in'; gold.g.drawImage(shape.c, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(gold.c, 0, 0);
  return { canvas: c, shine: shape.c.toDataURL() };
}

export async function dressTitle(h1: HTMLElement) {
  try { await document.fonts.load(`200px ${FONT}`); } catch { /* the fallback font will do */ }
  const name = words(), box = document.createElement('div'), shine = document.createElement('div'), hang = chain();
  box.className = 'logo'; shine.className = 'shine'; shine.style.maskImage = `url(${name.shine})`; shine.append(document.createElement('i'));
  name.canvas.className = 'base'; hang.className = 'chain';
  const sparks = [[17, 65], [52, 61], [80, 54]].map(([x, y], i) => { const s = document.createElement('b'); s.style.cssText = `left:${x}%;top:${y}%;animation-delay:${-i * 0.9}s`; return s; });
  box.append(name.canvas, shine, hang, ...sparks);
  h1.setAttribute('aria-label', 'Justle World'); h1.classList.add('art'); h1.replaceChildren(box);
}

/** Starts the pulse, and holds it to the beat. `time` is how far into the loop the sound is, if it plays. */
export function keepTime(h1: HTMLElement, time: () => number | null) {
  h1.classList.add('beat');
  const step = () => {
    const at = time();
    if (at === null) return;
    const pulse = h1.firstElementChild?.getAnimations()[0];
    if (pulse && Math.abs(Number(pulse.currentTime) - at * 1000) > 50) pulse.currentTime = at * 1000;
  };
  step();
  const timer = setInterval(() => { if (h1.offsetParent) step(); }, 500);
  return () => clearInterval(timer);
}
