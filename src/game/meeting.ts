import type { Gang } from '../sim/data';
import { MEET, armed, broken, massacre, meetingNow, moveMeeting, sit as takeSeat, table as whoSits } from '../sim/meeting';
import { vassal } from '../sim/bosses';
import { bossOf, outfitOf } from '../sim/rivals';
import type { Result } from '../sim/sim';
import { lotFrame, lotOf } from '../world/city';
import { placeLevel, placeY, roomsOf } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import type { Box } from './physics';
import { dist2 } from '../core/rng';

/** The bosses' meeting as it happens: one long table in a big room, the bosses down its sides with their people behind them, and the player's chair at the end. */
export interface LongTable {
  /** The middle of the table, and the way along it, from the player's end to the far one. */ x: number; y: number; z: number; ux: number; uz: number;
  /** Which day it was laid for. */ day: number; place: number; nest: string;
}
interface Live { think: number; table: LongTable | null; boxes: Box[]; up: { x: number; y: number; z: number } | null }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { think: 0, table: null, boxes: [], up: null }); return s; };
export const longTableOf = (g: Game) => live(g).table;

export const LONG = { w: 3.6, d: 1.32, h: 0.8, seat: 0.48 };
/** Where the bosses sit, as metres along and across the table, and where the player does. */
export const PLACES: [number, number][] = [[-0.4, -1.01], [-0.4, 1.01], [0.9, -1.01], [0.9, 1.01]];
export const HEAD: [number, number] = [-LONG.w / 2 - 0.45, 0];
export const along = (t: Pick<LongTable, 'x' | 'z' | 'ux' | 'uz'>, a: number, c: number) => ({ x: t.x + t.ux * a - t.uz * c, z: t.z + t.uz * a + t.ux * c });
/** Every spot that has to be clear: along, across, and how much room it takes. */
const FLOOR: [number, number, number][] = [
  ...[-1.6, -0.8, 0, 0.8, 1.6].flatMap(a => [-0.4, 0.4].map((c): [number, number, number] => [a, c, 0.25])),
  ...PLACES.flatMap(([a, c]): [number, number, number][] => [[a, c, 0.22], [a, c * 1.7, 0.25]]),
  [HEAD[0], 0, 0.25], [HEAD[0] - 0.55, -0.7, 0.25], [HEAD[0] - 0.55, 0.7, 0.25], [HEAD[0] - 0.2, 0.75, 0.3],
];
const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const NEAR = 45, FAR = 62, EYE = 1.2;

/** A clear patch of floor big enough for all of them, as near the middle of the room as there is one. */
function lay(g: Game): LongTable | null {
  const m = meetingNow(g.sim)!, l = g.city.lots[lotOf(m.place)], f = lotFrame(l), y = placeY(g.city, m.place), r = roomsOf(g.city, m.place).filter(q => !q.annex).reduce((a, b) => ((b.u1 - b.u0) * (b.v1 - b.v0) > (a.u1 - a.u0) * (a.v1 - a.v0) ? b : a));
  const cu = (r.u0 + r.u1) / 2, cv = (r.v0 + r.v1) / 2, spots: { u: number; v: number; d: number }[] = [];
  for (let u = r.u0 + 1.5; u <= r.u1 - 1.5; u += 0.3) for (let v = r.v0 + 1.5; v <= r.v1 - 1.5; v += 0.3) spots.push({ u, v, d: Math.hypot(u - cu, v - cv) });
  const ways: [number, number][] = r.u1 - r.u0 >= r.v1 - r.v0 ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 1], [0, -1], [1, 0], [-1, 0]];
  for (const q of spots.sort((a, b) => a.d - b.d)) for (const [du, dv] of ways) {
    const [x, z] = f.at(q.u, q.v), t = { x, z, ux: f.rx * du + f.nx * dv, uz: f.rz * du + f.nz * dv };
    if (FLOOR.every(([a, c, size]) => !g.walls.resolve(along(t, a, c), size, y))) return { ...t, y, day: m.day, place: m.place, nest: `${l.id}:${placeLevel(g.city, m.place)}` };
  }
  return null;
}
const sitters = (g: Game) => g.crowd.list.filter(a => a.kept === 'meet');
/** Whether it is the night, and the doors are open. */
const tonight = (g: Game) => { const m = meetingNow(g.sim); return !!m && g.sim.state.day === m.day && g.sim.state.hour >= MEET.from; };

function arrive(g: Game, s: Live) {
  const t = lay(g);
  // Crates or machines in the way: they send word and meet somewhere else.
  if (!t) { const r = moveMeeting(g.sim); if (r) g.waypoint = r; return; }
  s.table = t;
  const block = (a0: number, c0: number, a1: number, c1: number, h: number) => { const p = along(t, a0, c0), q = along(t, a1, c1); s.boxes.push(g.walls.add(p.x, p.z, q.x, q.z, t.y, t.y + h)); };
  block(-LONG.w / 2, -LONG.d / 2, LONG.w / 2, LONG.d / 2, LONG.h);
  const place = (a: Actor, at: { x: number; z: number }, face: number, seat: number) => { a.yaw = a.rest = face; a.kept = 'meet'; a.seat = seat; a.y = a.floor = t.y; a.nest = t.nest; a.place = t.place; a.x = at.x; a.z = at.z; return a; };
  const stand = (gang: Gang | 0, at: { x: number; z: number }, face: number) => place(g.crowd.goon(at.x, at.z, gang, t.place), at, face, 0);
  whoSits(g.sim).slice(0, PLACES.length).forEach((G, i) => {
    const boss = bossOf(outfitOf(g.sim, G))!, [a, c] = PLACES[i], at = along(t, a, c), face = yawTo(-t.uz * -Math.sign(c), t.ux * -Math.sign(c));
    block(a - 0.2, c - 0.2, a + 0.2, c + 0.2, 0.9);
    const lead = g.crowd.name(stand(G, at, face), boss.who, boss.gun, true); lead.seat = LONG.seat; lead.use = () => sitDown(g, lead);
    Object.assign(stand(G, along(t, a, c * 1.7), face), { arms: 'pistol', title: `${g.sim.state.people[boss.who].first}'s guard` });
  });
  // Whoever the player can bring stands behind their chair.
  const mine = g.sim.crew().filter(p => p.crew === 'guard'), face = yawTo(t.ux, t.uz);
  for (let i = 0; i < Math.min(2, armed(g.sim)); i++) {
    const at = along(t, HEAD[0] - 0.55, i ? 0.7 : -0.7), p = mine[i] ?? null;
    if (p) g.crowd.list = g.crowd.list.filter(a => a.person?.id !== p.id);
    Object.assign(place(g.crowd.make('guard', at.x, at.z, p), at, face, 0), { arms: 'pistol', hp: 100, title: p ? undefined : 'One of your crew' });
  }
}
/** Everybody at the table goes for their guns, the player's against the rest. */
function shootOut(g: Game, s: Live) {
  for (const a of sitters(g)) { Object.assign(a, { kept: 'bolt', nest: '', seat: 0, use: undefined }); if (a.kind === 'goon' && a.mode !== 'down') { a.mode = 'fight'; a.arms ??= 'pistol'; } }
  s.up = null;
}
/** Takes the chair at the end of the table. */
export function sitDown(g: Game, to: Actor): void {
  const s = live(g), t = s.table; if (!t || to.mode !== 'stand') return;
  const m = meetingNow(g.sim); if (!m) { g.hooks.toast('"We\'re done here."'); return; }
  if (!m.seated) {
    const r = takeSeat(g.sim);
    if (!r.ok) { g.hooks.toast(r.text, 'bad'); if (!meetingNow(g.sim)) shootOut(g, s); return; }
  }
  const p = g.player; s.up ??= { x: p.x, y: p.y, z: p.z }; const at = along(t, ...HEAD);
  Object.assign(p, at, { y: t.y, yaw: yawTo(t.ux, t.uz), pitch: 0, vy: 0, lag: 0 }); g.body.eye = EYE; g.hooks.talk(to);
}
/** The player gives the word, and their people open fire. */
export function openFire(g: Game): Result {
  const bosses = sitters(g).filter(a => a.role === 'boss' && !vassal(g.sim, a.gang as Gang)), r = massacre(g.sim); if (!r.ok) return r;
  const s = live(g);
  for (const a of bosses) Object.assign(a, { hp: 0, mode: 'down', down: 0, seat: 0 });
  g.sfx('shot', 1, bosses[0] ?? g.player); shootOut(g, s); return r;
}

export const meetingPlay: Play = {
  step(g, dt) {
    const s = live(g); if (s.up) { Object.assign(g.player, s.up); s.up = null; }
    const party = sitters(g);
    // Laying a hand on anybody there ends it.
    if (s.table && meetingNow(g.sim)?.day === s.table.day && party.some(a => a.mode === 'fight' || a.mode === 'down')) { broken(g.sim); shootOut(g, s); }
    if ((s.think -= dt) > 0) return; s.think = 0.4;
    const m = meetingNow(g.sim), t = s.table, p = g.player, off = (q: { x: number; z: number }) => Math.hypot(q.x - p.x, q.z - p.z) > FAR;
    g.crowd.list = g.crowd.list.filter(a => a.kept !== 'bolt' || a.nest !== '' || !off(a));
    if (t) {
      const d = Math.hypot(t.x - p.x, t.z - p.z), over = !m || m.day !== t.day || !tonight(g), gone = !g.interiors.active.get(lotOf(t.place))?.floors.has(placeLevel(g.city, t.place));
      // They stay in their seats until nobody is there to see them go.
      if (gone || d > FAR || (over && d > 14)) { g.walls.remove(s.boxes); s.boxes = []; s.table = null; g.crowd.list = g.crowd.list.filter(a => a.kept !== 'meet'); }
    }
    if (m && !s.table && tonight(g) && dist2(m.x, m.z, p.x, p.z) < NEAR * NEAR && g.interiors.active.get(lotOf(m.place))?.floors.has(placeLevel(g.city, m.place))) arrive(g, s);
    // Whoever works in there has been told to take a walk.
    if (m && s.table) g.crowd.list = g.crowd.list.filter(a => a.place !== m.place || a.kind !== 'resident');
  },
  targets(g, near, out) {
    const t = live(g).table, lead = sitters(g).find(a => a.role === 'boss'); if (!t || !lead || !meetingNow(g.sim)) return;
    const q = along(t, ...HEAD); if (near(q.x, q.z, 2)) out.push({ ...q, y: t.y + 0.6, label: meetingNow(g.sim)!.seated ? 'Back to your chair' : 'Take your seat', act: () => sitDown(g, lead) });
  },
  home(g) { const s = live(g); s.up = null; g.walls.remove(s.boxes); s.boxes = []; s.table = null; g.crowd.list = g.crowd.list.filter(a => a.kept !== 'meet'); },
};
