/**
 * The name on the title screen: "Justle" painted on a brick wall, "World" in gold with a Cuban link chain hanging
 * from it. Everything is drawn once. What moves (the shine and the swinging chain) moves by CSS transform and opacity
 * alone, so it carries on while the city and its shaders are still being built.
 */
const FONT = '"Jersey 10"', SIZE = 400, PAD = 36;

/** The same picture every launch. */
function dice(seed: number) { return () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }; }

function sheet(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h);
  return { c, g: c.getContext('2d')! };
}

/** A canvas the size of a word in the title font, and where to write it. */
function word(text: string, size: number, below = 0) {
  const probe = sheet(1, 1).g; probe.font = `${size}px ${FONT}`;
  const m = probe.measureText(text), w = m.width, up = m.actualBoundingBoxAscent;
  const { c, g } = sheet(w + PAD * 2, up + PAD * 2 + below);
  g.font = probe.font; g.textBaseline = 'alphabetic';
  return { c, g, w, up, x: PAD, y: PAD + up };
}

function bricks(g: CanvasRenderingContext2D, w: number, h: number) {
  const r = dice(7), bw = 62, bh = 27;
  g.fillStyle = '#d8c8b4'; g.fillRect(0, 0, w, h);
  for (let row = 0; row * bh < h; row++) for (let x = row % 2 ? -bw / 2 : 0; x < w; x += bw) {
    const y = row * bh;
    g.fillStyle = `hsl(${6 + r() * 16} ${52 + r() * 22}% ${30 + r() * 20}%)`; g.fillRect(x + 2, y + 2, bw - 5, bh - 5);
    g.fillStyle = 'rgb(255 225 200 / .16)'; g.fillRect(x + 2, y + 2, bw - 5, 4);
    g.fillStyle = 'rgb(0 0 0 / .25)'; g.fillRect(x + 2, y + bh - 7, bw - 5, 4);
    for (let i = 0; i < 9; i++) { g.fillStyle = r() < 0.5 ? 'rgb(0 0 0 / .22)' : 'rgb(255 235 215 / .18)'; g.fillRect(x + 4 + r() * (bw - 12), y + 5 + r() * (bh - 13), 3, 3); }
  }
}

/** Spray paint over the wall: clouds of color, fat scribbled strokes with a white edge, drips and little marks. */
function graffiti(g: CanvasRenderingContext2D, w: number, h: number) {
  const r = dice(1994), colors = ['#ff2e93', '#18d6e8', '#ffd21f', '#7dff4a', '#a24bff', '#ff7a1a'];
  colors.forEach((color, i) => {
    const x = (i + r()) * w / 6, y = h * (i % 2 ? 0.75 : 0.4) + r() * 50, big = 50 + r() * 60, cloud = g.createRadialGradient(x, y, 0, x, y, big);
    cloud.addColorStop(0, `${color}d0`); cloud.addColorStop(0.55, `${color}60`); cloud.addColorStop(1, `${color}00`);
    g.fillStyle = cloud; g.fillRect(x - big, y - big, big * 2, big * 2);
    for (let d = 0; d < 90; d++) { const a = r() * 7, far = big * (0.6 + r() * 0.7); g.fillStyle = color; g.fillRect(x + Math.cos(a) * far, y + Math.sin(a) * far, 3, 3); }
  });
  g.lineCap = g.lineJoin = 'round';
  // One long throw-up stroke across the whole word, low enough to leave the bricks showing.
  for (const [base, color] of [[0.68, '#18d6e8']] as const) {
    const path = new Path2D(); let x = -20, y = h * base; path.moveTo(x, y);
    for (let i = 0; x < w; i++) { const nx = x + 70 + r() * 70, ny = h * base + (i % 2 ? 1 : -1) * (25 + r() * 45); path.bezierCurveTo(x + 40, y - 60, nx - 40, ny + 60, nx, ny); x = nx; y = ny; }
    g.strokeStyle = '#141014'; g.lineWidth = 26; g.stroke(path);
    g.strokeStyle = color; g.lineWidth = 16; g.stroke(path);
    g.strokeStyle = 'rgb(255 255 255 / .85)'; g.lineWidth = 4; g.stroke(path);
  }
  for (let i = 0; i < 10; i++) {
    const x = r() * w, y = h * (0.3 + r() * 0.4), long = 30 + r() * 80;
    g.strokeStyle = g.fillStyle = colors[Math.floor(r() * colors.length)];
    g.lineWidth = 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + long); g.stroke();
    g.beginPath(); g.arc(x, y + long, 6, 0, 7); g.fill();
  }
  for (let i = 0; i < 9; i++) {
    const x = r() * w, y = h * (0.15 + r() * 0.7), s = 12 + r() * 14;
    g.strokeStyle = i % 2 ? '#fff' : '#ffd21f'; g.lineWidth = 6; g.beginPath();
    if (i % 3) { g.moveTo(x - s, y); g.lineTo(x + s, y); g.moveTo(x, y - s); g.lineTo(x, y + s); g.moveTo(x - s * 0.6, y - s * 0.6); g.lineTo(x + s * 0.6, y + s * 0.6); }
    else { g.moveTo(x - s * 1.5, y + s * 0.6); g.lineTo(x - s, y - s); g.lineTo(x, y); g.lineTo(x + s, y - s); g.lineTo(x + s * 1.5, y + s * 0.6); g.closePath(); }
    g.stroke();
  }
}

function justle() {
  const t = word('JUSTLE', SIZE), wall = sheet(t.c.width, t.c.height), W = wall.c.width, H = wall.c.height;
  bricks(wall.g, W, H); graffiti(wall.g, W, H);
  wall.g.globalCompositeOperation = 'destination-in'; wall.g.font = t.g.font; wall.g.fillText('JUSTLE', t.x, t.y);
  const g = t.g; g.lineJoin = 'round';
  // A black block behind, then a white sticker edge and a black keyline, so it reads over any part of the city.
  g.fillStyle = 'rgb(0 0 0 / .75)'; for (let i = 6; i <= 18; i += 3) g.fillText('JUSTLE', t.x + i, t.y + i);
  g.strokeStyle = '#0c0a0a'; g.lineWidth = 26; g.strokeText('JUSTLE', t.x, t.y);
  g.strokeStyle = '#fff6e6'; g.lineWidth = 14; g.strokeText('JUSTLE', t.x, t.y);
  g.strokeStyle = '#0c0a0a'; g.lineWidth = 4; g.strokeText('JUSTLE', t.x, t.y);
  g.drawImage(wall.c, 0, 0);
  t.c.className = 'brick';
  return t.c;
}

function world() {
  const t = word('WORLD', SIZE * 0.6), g = t.g, gold = g.createLinearGradient(0, t.y - t.up, 0, t.y);
  for (const [at, color] of [[0, '#fff6c2'], [0.28, '#ffd34a'], [0.48, '#a86a08'], [0.52, '#fff0a0'], [0.75, '#f0b323'], [1, '#8a5206']] as const) gold.addColorStop(at, color);
  g.lineJoin = 'round';
  g.fillStyle = 'rgb(0 0 0 / .7)'; for (let i = 4; i <= 14; i += 2) g.fillText('WORLD', t.x + i, t.y + i);
  g.strokeStyle = '#3a2200'; g.lineWidth = 18; g.strokeText('WORLD', t.x, t.y);
  g.strokeStyle = '#ffe27a'; g.lineWidth = 6; g.strokeText('WORLD', t.x, t.y);
  g.fillStyle = gold; g.fillText('WORLD', t.x, t.y);
  // The shine shows only where the letters are.
  const mask = sheet(t.c.width, t.c.height); mask.g.font = g.font; mask.g.fillText('WORLD', t.x, t.y);
  t.c.className = 'gold';
  return { canvas: t.c, mask: mask.c.toDataURL(), x0: t.x + t.w * 0.04, x1: t.x + t.w * 0.96, y: t.y - 10 };
}

/** One Cuban link: a thick oval ring, seen flat or edge on by turns, so that each seems to pass through the next. */
function link(g: CanvasRenderingContext2D, x: number, y: number, angle: number, flat: boolean) {
  g.save(); g.translate(x, y); g.rotate(angle + 0.55);
  const rx = 21, ry = flat ? 15 : 9, ring = (color: string, width: number, dy = 0) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.ellipse(0, dy, rx, ry, 0, 0, 7); g.stroke(); };
  ring('#3a2200', 15); ring('#c98a12', 11); ring('#ffd34a', 6, -1); ring('#fff3b8', 2, -2.5);
  g.restore();
}

/** A heavy chain slung from one end of a word to the other, `drop` deep. */
function chain(width: number, x0: number, x1: number, drop: number) {
  const { c, g } = sheet(width, drop + 60), mid = (x0 + x1) / 2, half = (x1 - x0) / 2, at = (x: number) => 24 + drop * (1 - ((x - mid) / half) ** 2);
  g.shadowColor = 'rgb(0 0 0 / .6)'; g.shadowOffsetY = 8;
  // Walked in equal steps along the curve, not across, so the steep ends have no gaps.
  let x = x0, gone = 17, n = 0;
  while (x <= x1) {
    const slope = -2 * drop * (x - mid) / (half * half), step = 1 / Math.hypot(1, slope);
    if (gone >= 17) { link(g, x, at(x), Math.atan(slope), n++ % 2 === 0); gone = 0; }
    x += step; gone += 1;
  }
  c.className = 'chain';
  return c;
}

export async function dressTitle(h1: HTMLElement) {
  try { await document.fonts.load(`${SIZE}px ${FONT}`); } catch { /* the fallback font will do */ }
  const gold = world(), box = document.createElement('div'), shine = document.createElement('div'), width = gold.canvas.width;
  box.className = 'goldbox'; shine.className = 'shine'; shine.style.maskImage = `url(${gold.mask})`; shine.style.setProperty('--ratio', `${width} / ${gold.canvas.height}`); shine.append(document.createElement('i'));
  const sparks = [[14, 26], [47, 62], [83, 20]].map(([x, y], i) => { const s = document.createElement('b'); s.style.cssText = `left:${x}%;top:${y}%;animation-delay:${-i * 0.9}s`; return s; });
  const drop = 150, hang = chain(width, gold.x0, gold.x1, drop);
  hang.style.top = `${((gold.y - 24) / width) * 100}cqw`;
  box.append(gold.canvas, shine, hang, ...sparks);
  const brick = justle();
  // Both words are drawn at one scale, so their widths on screen keep it.
  box.style.width = `${(width / brick.width) * 100}%`;
  h1.setAttribute('aria-label', 'Justle World'); h1.classList.add('art'); h1.replaceChildren(brick, box);
}
