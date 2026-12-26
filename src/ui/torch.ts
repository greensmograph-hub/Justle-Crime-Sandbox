import type { Sfx } from '../audio';
import { cutscene } from './cutscene';
import { lookFor } from '../render/peopleLooks';
import type { Torch } from '../sim/handover';
import { money } from '../core/money';

/**
 * Passing the torch: the scene between handing it over and playing on as whoever took it. Two figures in the dark, the flame
 * goes across, the old boss walks off and the new name lands. It sits on the endings' shared layer, see cutscene.ts.
 */
const W = 320, H = 180, FLOOR = 142, css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
/** When each beat comes, in seconds. */
const AT = { reach: 1.4, pass: 2.6, walk: 3.4, name: 4.4, file: 5.4, cost: 6.6, go: 8 };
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
  // Where the scene has got to. A skip jumps it to the end.
  let time = 0, seen = 0, counted = 0, last = false;
  const scene = cutscene({
    id: 'torch', sound, done,
    end: () => {
      last = true; time = AT.go; name(); card.classList.add('on'); bar.style.width = `${t.to}%`; figureNow.textContent = `${t.to}`; cost.hidden = false;
      // The flame keeps burning behind the way out.
      run(); scene.button(`Start as ${t.first}`);
    },
  });
  const canvas = el('canvas', '', '', scene.root); canvas.width = W; canvas.height = H;
  const card = el('div', 'card', '', scene.root), file = el('div', 'file', '', card), label = el('b', '', '', file), figureNow = (el('span', '', 'Federal file', label), el('span', '', `${t.from}`, label)), bar = el('i', '', '', el('span', '', '', file)); bar.style.width = `${t.from}%`;
  const costs = [t.lost ? `${money(t.lost)} went missing on the way` : '', t.walked.length ? `${t.walked.join(' and ')} walked out` : ''].filter(Boolean);
  const cost = el('p', costs.length ? 'bad' : 'cash', costs.join('. ') || 'Nothing lost on the way.', card); cost.hidden = true;
  let named = false;
  const name = () => { if (named) return; named = true; scene.splash(t.name, `You are ${t.first} now. ${HOW[t.fit]}`); };
  const shake = () => { scene.root.classList.remove('shake'); void scene.root.offsetWidth; scene.root.classList.add('shake'); };

  const k = lookFor({ seed: t.seed, kind: 'civ', first: t.first }), heir: Figure = { skin: css(k.skin), top: css(k.topColor), legs: css(k.bottomColor), hair: css(k.hair), shoes: css(k.shoes) };
  const boss: Figure = { skin: '#b4815e', top: '#24262c', legs: '#1b1c22', hair: '#2a201c', shoes: '#0e0e10' };
  const g = canvas.getContext('2d'), sparks: Spark[] = [];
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
  /** Draws every frame, and counts the file down once its turn comes. */
  const run = () => {
    const from = time; seen = 0;
    scene.each(now => {
      const dt = Math.min(0.1, now - seen); seen = now; time = from + now;
      if (!last && time >= AT.file) { const n = Math.round(t.from + (t.to - t.from) * Math.min(1, (time - AT.file) / 1.1)); if (n !== counted) { if (n !== t.to && n % 4 === 0) sound('tick', 0.5); counted = n; figureNow.textContent = `${n}`; } }
      draw(dt);
    });
  };
  scene.splash('Passing the torch');
  scene.at(0.2, () => sound('crash', 0.35)); scene.at(AT.reach, () => sound('crackle', 0.9)); scene.at(AT.pass, () => { sound('chime'); shake(); }); scene.at(AT.walk, () => sound('door', 0.8));
  scene.at(AT.name, () => { name(); sound('done'); shake(); }); scene.at(AT.file, () => { card.classList.add('on'); bar.style.width = `${t.to}%`; }); scene.at(AT.cost, () => { cost.hidden = false; sound(costs.length ? 'deny' : 'cash'); });
  scene.at(AT.go, () => scene.finish());
  run();
}
