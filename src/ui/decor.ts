import type * as THREE from 'three';
import type { Game } from '../game/game';
import { uniforms } from '../render/psx';
import { S } from '../render/surfaces';
import { layer } from '../render/textures';
import { BIZ, ITEMS, type Item } from '../sim/data';
import { THEMES, decorPlaces, wornAt, type Theme } from '../sim/decor';
import { callOff, cantPlan, deliver, hoursLeft, jobAt, lookName, needsFor, order, painters, planLook, sendRound, stepOf } from '../sim/reno';
import { money, type Biz } from '../sim/sim';
import { count, listGoods } from '../sim/upgrades';
import { lotOf, lotPoint } from '../world/city';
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
  const W = 860, cols = 3, cw = W / cols, ch = 120, cv = document.createElement('canvas'); cv.width = W; cv.height = Math.ceil(THEMES.length / cols) * ch;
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

/** The nearest open shop that has some of this. */
function seller(g: Game, k: Item): Biz | undefined {
  const { sim } = g, far = (b: Biz) => { const q = lotPoint(g.city.lots[lotOf(b.lot)], 0); return Math.hypot(q.x - g.player.x, q.z - g.player.z); };
  return sim.state.biz.filter(b => b.faction <= 0 && b.status !== 'shut' && !sim.isClosed(b) && BIZ[sim.kind(b)].sells.includes(k) && (b.stock[k] ?? 0) > 0).sort((a, b) => far(a) - far(b))[0];
}
/** The job planned or under way in a place. */
export function jobRows(g: Game, place: number): Row[] {
  const { sim } = g, j = jobAt(sim, place); if (!j) return [];
  const step = stepOf(j), miss = (Object.keys(j.need) as Item[]).filter(k => j.need[k]), rows: Row[] = [];
  rows.push({ h: lookName(j.theme), tone: 'goal', n: miss.length ? 'needs materials' : step < 4 ? `wall ${step + 1} of 4` : 'the floor' });
  if (miss.length) {
    const b = sim.bizAt(place) ?? sim.bizAt(sim.city.home)!, got = miss.some(k => sim.carrying(k) || b.store[k]), o = order(sim, place);
    rows.push(...miss.map((k): Row => {
      const from = k === 'marble' ? undefined : seller(g, k);
      return { icon: k, label: `${j.need[k]} ${ITEMS[k].name.toLowerCase()}`, note: k === 'marble' ? "Only from the steward at the longshoremen's hall" : from ? `Sold at ${sim.lotName(from.lot)}, ${money(sim.shelfPrice(from, k))} each. Press to mark it` : 'No shop that is open has any', off: !from, run: () => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(from!.lot)], 0), label: sim.lotName(from!.lot) }; return 'Marked on your map.'; } };
    }));
    rows.push({ label: 'Hand over what is here', main: got, off: !got, note: 'From your hands, the floor and the racks', run: () => { const r = deliver(sim, place); if (r.ok) g.sfx('drop'); return r; } });
    if (o) rows.push({ label: `Have it sent round · ${money(o.cost)}`, note: `Left outside the door for you to carry in${miss.includes('marble') ? '. Not the marble' : ''}`, off: sim.state.dirty < o.cost, run: () => { const r = sendRound(sim, place); if (r.ok) g.sfx('cash'); return r; } });
    rows.push({ p: 'Building sites also have materials lying about, if nobody is looking.' });
  } else {
    const team = painters(sim, place), h = hoursLeft(sim, place);
    rows.push({ p: h ? `${team.map(p => p.first).join(' and ')} ${team.length > 1 ? 'are' : 'is'} on it. About ${h} hours to go.` : 'Do it yourself at the ladder, or post crew here and they will.' });
  }
  if (step) rows.push({ p: 'Nobody is let in until it is finished.' });
  rows.push({ label: 'Call it off', tone: 'bad', note: step ? 'The walls go back and what is left of the materials goes on the racks' : 'Materials go on the racks', run: () => callOff(sim, place) });
  return rows;
}

export function openDecor(g: Game, panel: Panel, place: number) {
  const { sim } = g;
  let cv: HTMLCanvasElement | null = null;
  const pick = (id: string | null) => () => { const r = planLook(sim, place, id); if (r.ok) { g.sfx('tick'); g.repaint(); } return r; };
  panel.open(() => {
    const on = wornAt(sim, place), j = jobAt(sim, place);
    const row = (id: string | null, name: string, note: string): Row => {
      const needs = needsFor(sim, place, id), planned = j && j.theme === id, worn = (on?.id ?? null) === id;
      return { label: name, note: `${note}. ${planned ? 'Planned' : worn ? 'On now' : count(needs) ? `Takes ${listGoods(needs)}` : 'Bought already, only the work'}`, on: planned || (!j && worn), off: !planned && !!cantPlan(sim, place, id), run: pick(id) };
    };
    const rows: Row[] = [...jobRows(g, place), ...(j ? [] : [{ banner: (cv ??= samples()) }]), { h: 'Walls and floor', tone: 'goal' },
      row(null, 'As it came', 'Strip it back'),
      ...THEMES.map(t => row(t.id, t.name, t.note)),
      { p: 'Washrooms and stairs stay as they are. A new look is work: four walls, then the floor.' }];
    return { title: 'Redecorate', tone: 'goal', sub: `${sim.lotName(place)} · You have ${money(sim.state.dirty)} cash`, rows };
  });
}

const row = (g: Game, panel: Panel, place: number, label: string): Row => { const j = jobAt(g.sim, place); return { label, note: j ? `${lookName(j.theme)}: ${count(j.need) ? `needs ${listGoods(j.need)}` : `${stepOf(j)} of 5 done`}` : wornAt(g.sim, place)?.name ?? 'As it came', run: () => openDecor(g, panel, place) }; };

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
