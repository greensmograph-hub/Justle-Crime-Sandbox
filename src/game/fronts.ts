import { dist2 } from '../core/rng';
import { wrong } from './rescue';
import { canPush, grit, push, settle, tillOf, waiting } from '../sim/fronts';
import { breakAll } from '../sim/breaking';
import { money } from '../core/money';
import { ENERGY, tire } from '../sim/needs';
import { is } from '../sim/persona';
import type { Biz } from '../sim/sim';
import { lotFrame, lotOf, shopCentre, shopDepth, shopFrom, shopLevel, shopSpan } from '../world/city';
import { levelY } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game, Target } from './game';

/** Fronts at street level: envelopes to pick up, and smashing up the shop of somebody who will not pay. */
interface Spot { x: number; y: number; z: number; name: string; left: number }
export interface Pile { x: number; y: number; z: number; turn: number; lot: number }
interface Live {
  /** The shop being smashed up, what is left to break, and seconds until somebody calls the police. */ job: { b: Biz; spots: Spot[]; call: number; clerk: Actor | null } | null;
  /** Broken things on shop floors, until the player is far away. */ piles: Pile[]; cool: number; think: number;
}
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, (s = { job: null, piles: [], cool: 0, think: 0 })); return s; };
/** What it takes to break one thing with fists, a bat or a pistol, and how far the player can stray before it is off. */
const BLOWS = [3, 1, 1], FAR = 16;

/** Where a place keeps its envelopes: on the shop counter, or inside the safehouse door. */
export function envelopeSpot(g: Game, lot: number) {
  const l = g.city.lots[lotOf(lot)], f = lotFrame(l), home = l.biz === 'home', [x, z] = home ? f.at(shopCentre(l) + 0.95, 0.5) : f.at(shopCentre(l) + 0.1, shopFrom(l) + shopDepth(l) - 2.12);
  return { x, y: levelY(shopLevel(l)) + (home ? 0.02 : 1.06), z, yaw: Math.atan2(f.nx, f.nz), n: tillOf(g.sim, lot), lot };
}
/** Envelopes close enough to draw, and the wreckage. */
export const envelopes = (g: Game) => waiting(g.sim).filter(l => tillOf(g.sim, l) >= 1).map(l => envelopeSpot(g, l)).filter(e => dist2(e.x, e.z, g.player.x, g.player.z) < 40 * 40);
export const piles = (g: Game) => live(g).piles;

/** Starts smashing up a shop. The owner puts their hands up, or comes round the counter. */
export function startWreck(g: Game, b: Biz) {
  if (live(g).job || !canPush(g.sim, b)) return; if (g.sim.state.hand) { g.hooks.toast('Put down what you are carrying first', 'bad'); return; }
  const l = g.sim.lot(b), f = lotFrame(l), [a, e] = shopSpan(l), from = shopFrom(l), D = shopDepth(l), base = levelY(shopLevel(l)), p = g.sim.state.people[b.owner], spot = (name: string, u: number, v: number, y: number): Spot => { const [x, z] = f.at(u, from + v); return { name, x, y: base + y, z, left: 1 }; };
  const clerk = g.crowd.list.find(o => o.kind === 'clerk' && o.lot === b.lot && o.mode !== 'down') ?? null, fights = g.weapon < 2 && (is(p, 'brave') || is(p, 'hothead'));
  live(g).job = { b, clerk, call: is(p, 'upright') ? 14 : is(p, 'timid') ? 45 : 24, spots: [spot('register', a + (e - a) * 0.72, D - 2.1, 1.15), spot('counter', a + 1.2 + (e - a) * 0.2, D - 2.4, 0.6), spot('displays', a + 0.35, D * 0.42, 1.1), spot('shelves', e - 0.35, D * 0.42, 1.1)] };
  g.commit(4, clerk ?? undefined);
  for (const o of g.crowd.list) if (o !== clerk && o.kind === 'civ' && o.mode === 'walk' && dist2(o.x, o.z, g.player.x, g.player.z) < 100) { o.mode = 'flee'; o.hold = 6; }
  if (clerk) { if (fights) { wrong(g, clerk); clerk.temper = 12; clerk.hold = 0.8; clerk.mode = 'fight'; } else clerk.mode = 'held'; }
  g.hooks.toast(fights ? `"Not in my shop!" ${p.first} comes at you` : '"Please! Not the shop!"', 'bad');
}
/** What is happening, for the lines above the health bar. */
export function wreckNote(g: Game): string | null { const j = live(g).job; if (!j) return null; const n = j.spots.filter(s => s.left > 0).length; return `Break ${n} more ${n === 1 ? 'thing' : 'things'} · ${j.call > 0 ? `police called in ${Math.ceil(j.call)}s` : 'the police are on their way'}`; }

function blow(g: Game, s: Live, spot: Spot) {
  const j = s.job!; spot.left -= 1 / BLOWS[g.weapon]; if (spot.left > 0.01) { g.sfx('hit', 0.8); return; }
  spot.left = 0; g.sfx('crash', 0.7); g.commit(3, j.clerk ?? undefined);
  // The mess lands on the customers' side.
  const l = g.sim.lot(j.b), f = lotFrame(l), mid = f.at(shopCentre(l), shopFrom(l) + shopDepth(l) * 0.42), dx = mid[0] - spot.x, dz = mid[1] - spot.z, d = Math.hypot(dx, dz) || 1, out = spot.name === 'register' || spot.name === 'counter' ? 0.75 : 0.5;
  s.piles.push({ x: spot.x + (dx / d) * out, y: levelY(shopLevel(l)) + 0.005, z: spot.z + (dz / d) * out, turn: Math.random() * 6, lot: j.b.lot }); if (s.piles.length > 24) s.piles.shift();
  if (j.spots.some(o => o.left > 0)) return;
  s.job = null; const r = push(g.sim, j.b, 1 + (g.weapon === 2 ? 0.5 : 0)); g.hooks.toast(r.text, r.ok ? 'good' : 'bad'); calm(j.clerk);
  // Their equipment goes with the rest. `push` has taken the trust and the money already, so neither is taken twice.
  breakAll(g.sim, 'shop', j.b.lot, 'crew', true);
}
function calm(a: Actor | null) { if (a?.mode === 'held') a.mode = 'stand'; }
/** Walking out half way through settles nothing, and the owner still remembers. */
function giveUp(g: Game, s: Live) {
  const j = s.job!; s.job = null; calm(j.clerk); if (j.spots.some(o => o.left < 1)) g.sim.feel(g.sim.state.people[j.b.owner], -6, 'You broke things in their shop'); g.hooks.toast('You left before making your point', 'bad');
}
const labelOf = (s: Spot) => `Smash the ${s.name}`;

export const frontsPlay: Play = {
  targets(g, near, out) {
    const s = live(g), p = g.player;
    if (s.job) for (const q of s.job.spots) if (q.left > 0 && near(q.x, q.z, 3)) out.push({ x: q.x, y: q.y, z: q.z, reach: 2.4, label: labelOf(q), act: () => { if (g.cool > 0) return; g.cool = [0.42, 0.6, 0.6][g.weapon]; s.cool = g.cool; g.hooks.strike(); tire(g.sim, ENERGY.swing); blow(g, s, q); } } satisfies Target);
    if (s.job) return;
    for (const l of waiting(g.sim)) {
      const n = Math.round(tillOf(g.sim, l)); if (n < 1) continue; const e = envelopeSpot(g, l); if (!near(e.x, e.z, 2.6) || Math.abs(e.y - p.y) > 2) continue;
      out.push({ x: e.x, y: e.y + 0.05, z: e.z, label: `Take the envelopes, ${money(n)}`, act: () => { if (g.say(settle(g.sim, l))) g.sfx('cash'); } });
    }
  },
  step(g, dt) {
    const s = live(g), j = s.job;
    // A punch, a swing or a shot at something counts just like pressing E on it.
    if (j) {
      if (g.cool > s.cool + 0.01 && g.target) { const q = j.spots.find(o => o.left > 0 && labelOf(o) === g.target!.label); if (q) blow(g, s, q); }
      if (s.job) {
        const p = g.player, l = g.sim.lot(j.b), [x, z] = lotFrame(l).at(shopCentre(l), shopFrom(l) + shopDepth(l) / 2);
        if (j.call > 0 && (j.call -= dt) <= 0 && j.clerk?.mode !== 'down') { g.hooks.toast('Somebody called the police', 'bad'); g.setWanted(1); }
        if (dist2(x, z, p.x, p.z) > FAR * FAR || g.driving) giveUp(g, s);
      }
    }
    s.cool = g.cool;
    if ((s.think += dt) > 1) { s.think = 0; if (s.piles.length) s.piles = s.piles.filter(q => dist2(q.x, q.z, g.player.x, g.player.z) < 60 * 60); }
  },
  home(g) { const s = live(g); if (s.job) giveUp(g, s); },
};
/** How somebody looks like they would take it, for the player to weigh up. */
export const looks = (g: Game, b: Biz) => { const n = grit(g.sim.state.people[b.owner]); return n === Infinity ? 'They would sooner lose the shop' : n > 2 ? 'They look like they can take a lot' : n > 1 ? 'It may take more than one visit' : 'They look close to giving in'; };
