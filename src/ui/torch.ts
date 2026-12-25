import type { Sfx } from '../audio';
import { lookFor } from '../render/peopleLooks';
import type { Torch } from '../sim/handover';
import { money } from '../core/money';

/**
 * Passing the torch: the scene between handing it over and playing on as whoever took it. Two figures in the dark, the flame
 * goes across, the old boss walks off and the new name lands. Any key or a click skips to the end, and a second starts play.
 */
const W = 320, H = 160, FLOOR = 138, css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
/** When each beat comes, in seconds. */
const AT = { reach: 1.4, pass: 2.6, walk: 3.4, name: 4.4, how: 5.0, file: 5.6, cost: 6.8, go: 7.6 };
const HOW = { smooth: 'It went smoothly.', shaky: 'It was a bumpy week.', rough: 'It went badly.' };
interface Figure { skin: string; top: string; legs: string; hair: string; shoes: string }
interface Spark { x: number; y: number; vx: number; vy: number; life: number }

/** Somebody in blocks, facing `to` (1 right, -1 left), with the near arm out by `reach` from 0 to 1. Returns where the hand is. */
function figure(g: CanvasRenderingContext2D, f: Figure, x: number, to: 1 | -1, reach: number, step: number, dim: number): [number, number] {
  const box = (c: string, dx: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(x + (to > 0 ? dx : -dx - w)), Math.round(y), w, h); };
  g.globalAlpha = dim; const swing = Math.sin(step) * 5, bob = Math.abs(Math.cos(step)) * 1.5 - 1.5, y = FLOOR + (step ? bob : 0);
  box(f.legs, -7 - swing, y - 34, 7, 31); box(f.legs, 1 + swing, y - 34, 7, 31); box(f.shoes, -8 - swing, y - 4, 10, 4); box(f.shoes, 1 + swing, y - 4, 10, 4);
  box(f.top, -9, y - 66, 19, 33); box(f.skin, -6, y - 81, 13, 14); box(f.hair, -7, y - 84, 14, 6); box(f.hair, -7, y - 80, 3, 8); box('#111', 3, y - 75, 2, 2);
  const hx = 8 + 17 * reach, hy = y - 40 - 14 * reach;
  for (let i = 0; i <= 6; i++) box(f.top, 3 + (hx - 3) * (i / 6), y - 62 + (hy - (y - 62)) * (i / 6), 6, 6);
  box(f.skin, hx, hy, 6, 6); g.globalAlpha = 1;
  return [x + to * (hx + 3), hy];
}

export function playTorch(t: Torch, sound: (n: Sfx, volume?: number) => void, done: () => void) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, c = '', text = '', into?: HTMLElement) => { const e = document.createElement(tag); e.className = c; e.textContent = text; into?.append(e); return e; };
  const box = el('div'); box.id = 'torch'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Passing the torch'); box.tabIndex = -1;
  el('h1', '', 'PASSING THE TORCH', box);
  const canvas = el('canvas', '', '', box); canvas.width = W; canvas.height = H;
  const card = el('div', 'card', '', box), skip = el('small', 'skip', 'Click or press a key to skip', box);
  const name = el('div', 'name', t.name.toUpperCase(), card), how = el('p', t.fit === 'rough' ? 'bad' : '', `You are ${t.first} now. ${HOW[t.fit]}`, card);
  const file = el('div', 'file', '', card), label = el('b', '', '', file), figureNow = (el('span', '', 'Federal file', label), el('span', '', `${t.from}`, label)), bar = el('i', '', '', el('span', '', '', file)); bar.style.width = `${t.from}%`;
  const costs = [t.lost ? `${money(t.lost)} went missing on the way` : '', t.walked.length ? `${t.walked.join(' and ')} walked out` : ''].filter(Boolean);
  const cost = el('p', costs.length ? 'bad' : 'cash', costs.join('. ') || 'Nothing lost on the way.', card), go = el('button', '', `Start as ${t.first}`, card);

  const k = lookFor({ seed: t.seed, kind: 'civ', first: t.first }), heir: Figure = { skin: css(k.skin), top: css(k.topColor), legs: css(k.bottomColor), hair: css(k.hair), shoes: css(k.shoes) };
  const boss: Figure = { skin: '#b4815e', top: '#24262c', legs: '#1b1c22', hair: '#2a201c', shoes: '#0e0e10' };
  const g = canvas.getContext('2d'), sparks: Spark[] = [];
  let time = 0, last = performance.now(), frame = 0, counted = 0;
  const beats: [number, () => void][] = [
    [0.2, () => sound('crash', 0.35)], [AT.reach, () => sound('crackle', 0.9)], [AT.pass, () => { sound('chime'); box.classList.add('shake'); }], [AT.walk, () => sound('door', 0.8)],
    [AT.name, () => { name.classList.add('on'); sound('done'); box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }], [AT.how, () => how.classList.add('on')],
    [AT.file, () => { file.classList.add('on'); bar.style.width = `${t.to}%`; }], [AT.cost, () => { cost.classList.add('on'); sound(costs.length ? 'deny' : 'cash'); }],
    [AT.go, () => { go.classList.add('on'); skip.textContent = ''; go.focus(); }],
  ];
  let next = 0;
  const draw = (dt: number) => {
    if (!g) return;
    const ease = (a: number, b: number) => { const n = Math.min(1, Math.max(0, (time - a) / (b - a))); return n * n * (3 - 2 * n); };
    const passed = time >= AT.pass, away = ease(AT.walk, AT.walk + 2.6), reach = ease(AT.reach, AT.pass);
    g.fillStyle = '#0b0809'; g.fillRect(0, 0, W, H); g.fillStyle = '#17110f'; g.fillRect(0, FLOOR, W, H - FLOOR);
    // The city behind them, lit window by lit window.
    for (let i = 0; i < 16; i++) { const h = 30 + ((i * 37) % 47); g.fillStyle = '#141017'; g.fillRect(i * 21, FLOOR - h, 18, h); g.fillStyle = '#5a4a24'; for (let w = 0; w < 4; w++) if ((i * 7 + w * 5) % 3 === 0) g.fillRect(i * 21 + 4 + (w % 2) * 8, FLOOR - h + 6 + Math.floor(w / 2) * 10, 3, 4); }
    const glowAt = passed ? 185 : 135, glow = g.createRadialGradient(glowAt, 80, 4, glowAt, 90, 90), flick = 0.3 + 0.05 * Math.sin(time * 23) + 0.04 * Math.sin(time * 37);
    glow.addColorStop(0, `rgba(255,150,50,${flick})`); glow.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
    const old = figure(g, boss, 128 - 110 * away, away > 0.02 ? -1 : 1, away > 0.02 ? 0 : reach, away > 0.02 && away < 1 ? time * 9 : 0, 1 - 0.85 * away);
    const mine = figure(g, heir, 192, -1, passed ? 1 - 0.45 * ease(AT.walk, AT.name) : reach, 0, 1);
    const [fx, fy] = passed ? mine : old;
    g.fillStyle = '#6b4a2a'; g.fillRect(Math.round(fx) - 1, Math.round(fy) - 12, 3, 16); g.fillStyle = '#c9a44a'; g.fillRect(Math.round(fx) - 3, Math.round(fy) - 14, 7, 3);
    const rush = time >= AT.pass && time < AT.pass + 0.3 ? 8 : 1;
    for (let i = 0; i < 2 * rush && sparks.length < 120; i++) sparks.push({ x: fx + (Math.random() - 0.5) * 6, y: fy - 15, vx: (Math.random() - 0.5) * 12 * rush, vy: -18 - Math.random() * 22, life: 0.35 + Math.random() * 0.45 });
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.life <= 0) { sparks.splice(i, 1); continue; }
      g.fillStyle = s.life > 0.55 ? '#fff0b0' : s.life > 0.3 ? '#ffa426' : '#d9381e'; const n = s.life > 0.3 ? 3 : 2; g.fillRect(Math.round(s.x), Math.round(s.y), n, n);
    }
  };
  const tick = (now: number) => {
    const gap = (now - last) / 1000, dt = Math.min(0.1, gap); last = now; time += Math.min(0.5, gap);
    while (next < beats.length && time >= beats[next][0]) beats[next++][1]();
    if (time >= AT.file) { const n = Math.round(t.from + (t.to - t.from) * Math.min(1, (time - AT.file) / 1.1)); if (n !== counted) { if (n !== t.to && n % 4 === 0) sound('tick', 0.5); counted = n; figureNow.textContent = `${n}`; } }
    draw(dt); frame = requestAnimationFrame(tick);
  };
  const finish = () => { cancelAnimationFrame(frame); removeEventListener('keydown', key, true); box.remove(); done(); };
  /** The first press jumps to the last card. */
  const forward = () => { if (time >= AT.go) return false; time = AT.go; while (next < beats.length) beats[next++][1](); figureNow.textContent = `${t.to}`; return true; };
  // Ahead of the game's own keys, so nothing moves or opens under the scene.
  const key = (e: KeyboardEvent) => { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && !forward() && ['Enter', 'Space', 'Escape'].includes(e.code)) finish(); };
  addEventListener('keydown', key, true);
  box.onclick = () => { forward(); }; go.onclick = e => { e.stopPropagation(); finish(); };
  document.body.append(box); box.focus(); frame = requestAnimationFrame(tick);
}
