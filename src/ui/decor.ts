import type * as THREE from 'three';
import type { Game } from '../game/game';
import { uniforms } from '../render/psx';
import { S } from '../render/surfaces';
import { layer } from '../render/textures';
import { THEMES, decorPlaces, hasPaid, redecorate, themePrice, wornAt, type Theme } from '../sim/decor';
import { money } from '../sim/sim';
import type { Screen } from './features';
import type { Panel, Row } from './panel';

/** One surface as a swatch, from the same picture the walls are drawn with. */
function swatch(g: CanvasRenderingContext2D, s: Theme['wall'], x: number, y: number, w: number, h: number) {
  const data = (uniforms.uTex.value as THREE.DataArrayTexture | null)?.image.data as Uint8Array | undefined; if (!data) return;
  const tile = document.createElement('canvas'); tile.width = tile.height = S;
  const at = layer(s.tex) * S * S * 4, px = new ImageData(S, S); px.data.set(data.subarray(at, at + S * S * 4));
  for (let i = 3; i < px.data.length; i += 4) px.data[i] = 255;
  tile.getContext('2d')!.putImageData(px, 0, 0);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let i = x; i < x + w; i += h) g.drawImage(tile, i, y, h, h);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = `#${(s.color ?? 0xffffff).toString(16).padStart(6, '0')}`; g.fillRect(x, y, w, h); g.restore();
}
/** Every pair side by side with its name: wall above, floor below. */
function samples(): HTMLCanvasElement {
  const W = 860, H = 260, cols = 3, cw = W / cols, ch = H / Math.ceil(THEMES.length / cols), cv = document.createElement('canvas'); cv.width = W; cv.height = Math.ceil(THEMES.length / cols) * ch;
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Samples of each wall and floor'); cv.style.width = '100%';
  const g = cv.getContext('2d')!;
  THEMES.forEach((t, i) => {
    const x = (i % cols) * cw + 6, y = Math.floor(i / cols) * ch + 4, w = cw - 12;
    swatch(g, t.wall, x, y, w, ch * 0.45); swatch(g, t.floor, x, y + ch * 0.45, w, ch * 0.3);
    g.fillStyle = '#fff'; g.font = '600 20px sans-serif'; g.textBaseline = 'middle'; g.fillText(t.name, x, y + ch * 0.86);
  });
  return cv;
}

/** The place the player is standing in, if it is one of theirs. */
const hereIn = (g: Game, places: number[]) => { const p = g.player, r = g.roomAt(p.x, p.z, p.y); return r && places.includes(r.lot) ? r.lot : null; };

export function openDecor(g: Game, panel: Panel, place: number) {
  const { sim } = g;
  let cv: HTMLCanvasElement | null = null;
  const pick = (id: string | null) => () => { const r = redecorate(sim, place, id); if (r.ok) { g.sfx('drop'); g.repaint(); } return r; };
  panel.open(() => {
    const on = wornAt(sim, place), price = themePrice(sim, place);
    const rows: Row[] = [{ banner: (cv ??= samples()) }, { h: 'Walls and floor', tone: 'goal' },
      { label: 'As it came', note: 'Free', on: !on, run: pick(null) },
      ...THEMES.map(t => { const paid = hasPaid(sim, place, t.id), worn = on?.id === t.id; return { label: t.name, note: `${t.note}. ${worn ? 'On now' : paid ? 'Yours already, free' : money(price)}`, on: worn, off: !worn && !paid && sim.state.dirty < price, run: pick(t.id) }; }),
      { p: 'Washrooms and stairs stay as they are. Paid in cash, once for each look in each place.' }];
    return { title: 'Redecorate', tone: 'goal', sub: `${sim.lotName(place)} · You have ${money(sim.state.dirty)} cash`, rows };
  });
}

const row = (g: Game, panel: Panel, place: number, label: string): Row => ({ label, note: wornAt(g.sim, place)?.name ?? 'As it came', run: () => openDecor(g, panel, place) });

/** Walls and floors: listed on the Empire page, and on the card of a shop of the player's. */
export const decorScreen: Screen = {
  page: {
    Empire(g, panel) {
      const places = decorPlaces(g.sim); if (!places.length) return [];
      const here = hereIn(g, places), all = here === null ? places : [here, ...places.filter(p => p !== here)];
      return [{ h: 'Walls and floors', tone: 'goal', n: places.length }, ...all.map(p => row(g, panel, p, p === here ? `${g.sim.lotName(p)} (you are here)` : g.sim.lotName(p)))];
    },
  },
  shop(g, b, _p, panel) { return decorPlaces(g.sim).includes(b.lot) ? [row(g, panel, b.lot, 'Redecorate')] : []; },
};
