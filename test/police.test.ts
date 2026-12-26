import { describe, expect, it } from 'vitest';
import { Rng, wrapAngle } from '../src/core/rng';
import { SIDEWALK, houseOf, lotFrame, onLot } from '../src/world/city';
import { planOf } from '../src/world/interior';
import { officer, pass, put, street } from './street';

const g = street(7920), p = g.player, DT = 1 / 30;
let cuffed = 0; g.cuff = () => { cuffed++; };
/** Runs until something happens. Returns the seconds it took, or null if it never did. */
function until(limit: number, done: () => boolean, each = () => {}) { for (let t = 0; t < limit; t += DT) { each(); pass(g, DT); if (done()) return t; } return null; }
const start = (x: number, y: number, z: number) => { put(g, x, y, z); g.wanted = 0; g.setWanted(1); cuffed = 0; };
/** Somewhere to stand in a random room on a floor picked by its number. */
function inside(r: Rng, floor: (n: number, floors: number) => boolean) {
  for (;;) {
    const l = r.pick(g.city.lots), levels = planOf(g.city, l.id).levels.filter(v => floor(v.n, l.floors)); if (!levels.length) continue;
    const v = r.pick(levels), m = r.pick(v.rooms.filter(q => q.kind !== 'stairs' && q.kind !== 'hut')), f = lotFrame(l), mid = f.at((m.u0 + m.u1) / 2, (m.v0 + m.v1) / 2); put(g, mid[0], v.y, mid[1]);
    for (let t = 0; t < 40; t++) { const [x, z] = f.at(m.u0 + 0.4 + r.next() * (m.u1 - m.u0 - 0.8), m.v0 + 0.4 + r.next() * (m.v1 - m.v0 - 0.8)); if (onLot(l, x, z) && !g.walls.resolve({ x, z }, 0.35, v.y, 0.45)) return { x, y: v.y, z, what: `${m.kind} on floor ${v.n} of lot ${l.id}` }; }
  }
}

describe('officers after a wanted player', () => {
  it('reach them on every kind of floor, through doors, round furniture and up stairs', () => {
    const r = new Rng(5), lost: string[] = []; let tries = 0;
    for (const floor of [(n: number) => n === 0, (n: number) => n < 0, (n: number, top: number) => n > 0 && n < top]) for (let i = 0; i < 25; i++) {
      const s = inside(r, floor); start(s.x, s.y, s.z); officer(g, 25 + r.next() * 20); tries++;
      if (until(60, () => cuffed > 0) === null) lost.push(`${s.what} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
    }
    expect(lost.length / tries, lost.join('\n')).toBeLessThan(0.05);
  });
  it('go on in from a doorstep, not stop on it', () => {
    start(90.4, 0.15, -199.4); officer(g, 30);
    expect(until(60, () => cuffed > 0)).not.toBeNull();
  });
  it('take the stairs on the right side of a duplex, even from upstairs next door', () => {
    const l = g.city.lots.find(q => houseOf(q) === 'duplex')!, up = planOf(g.city, l.id).levels.find(v => v.n === 1)!, f = lotFrame(l);
    const [a, b] = up.rooms.filter(r => r.kind === 'bedroom').map(r => { const [x, z] = f.at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); return { x, z }; });
    for (const here of [a, b]) { start(here.x, up.y, here.z); officer(g, 30); expect(until(60, () => cuffed > 0)).not.toBeNull(); }
    start(b.x, up.y, b.z); const cop = officer(g, 30); Object.assign(cop, { x: a.x, z: a.z, y: up.y, floor: up.y });
    expect(until(60, () => cuffed > 0)).not.toBeNull();
  });
  it('turn round for somebody who steps out behind them', () => {
    const b = g.city.blocks.find(q => q.x1 - q.x0 > 40)!, z = b.z0 + SIDEWALK / 2, x = b.x0 + 14; put(g, x, 0.15, z); g.wanted = 0; g.setWanted(1); cuffed = 0;
    const a = officer(g, 30); Object.assign(a, { x: x + 5, z, yaw: -Math.PI / 2, mode: 'fight', via: { x: x + 25, z, t: 6 } });
    let far = 0; expect(until(4, () => cuffed > 0, () => { far = Math.max(far, Math.hypot(a.x - p.x, a.z - p.z)); })).not.toBeNull(); expect(far).toBeLessThan(7);
  });
  it('do not arrest through a wall', () => {
    const l = g.city.lots.find(q => !q.biz && !q.slant && planOf(g.city, q.id).levels.some(v => v.n === 0 && v.rooms.some(r => r.v0 < 0.5 && r.kind !== 'lobby' && r.kind !== 'passage')))!, room = planOf(g.city, l.id).levels.find(v => v.n === 0)!.rooms.find(r => r.v0 < 0.5 && r.kind !== 'lobby' && r.kind !== 'passage')!, f = lotFrame(l), [x, z] = f.at(room.u0 + 0.5, 0.8), [ox, oz] = f.at(room.u0 + 0.5, -0.4);
    start(x, 0.15, z); const a = officer(g, 30); Object.assign(a, { x: ox, z: oz, mode: 'fight' }); pass(g, DT); pass(g, DT); expect(Math.hypot(a.x - x, a.z - z)).toBeLessThan(1.7); expect(cuffed).toBe(0);
  });
  it('search the last place they saw somebody, and go back to the pavement when it is over', () => {
    const s = inside(new Rng(8), (n, top) => n === 1 && top > 1); start(s.x, s.y, s.z); const a = officer(g, 25);
    expect(until(60, () => cuffed > 0)).not.toBeNull();
    // Gone, too far away to be seen or heard.
    until(3, () => false); const seen = { x: p.x, z: p.z }; p.x += 70; p.y = 0.15; until(5, () => false); p.x += 60; Object.assign((g.crowd as unknown as { known: object }).known, { ...seen, y: s.y, at: -9, cleared: false });
    expect(until(30, () => g.crowd.searching)).not.toBeNull(); expect(a.sees).toBe(false);
    g.wanted = 0; expect(until(90, () => a.mode === 'walk' && !a.back)).not.toBeNull(); expect(a.floor).toBeNull(); expect(g.city.lots.some(l => onLot(l, a.x, a.z))).toBe(false);
  });
});
describe('people the player walks past', () => {
  const b = g.city.blocks.find(q => q.x1 - q.x0 > 40)!, z = b.z0 + SIDEWALK / 2;
  it('keep facing the way they were, unless they are spoken to', () => {
    put(g, b.x0 + 16, 0.15, z); g.wanted = 0; const a = g.crowd.make('resident', b.x0 + 14, z, null); a.yaw = 1;
    for (let t = 0; t < 6; t += DT) { p.x = a.x + Math.cos(t) * 1.6; p.z = a.z + Math.sin(t) * 1.6; pass(g, DT); expect(Math.abs(wrapAngle(a.yaw - 1))).toBeLessThan(0.01); }
    a.greet = 2.5; until(1, () => false); const to = Math.atan2(-(p.x - a.x), -(p.z - a.z)); expect(Math.abs(wrapAngle(a.yaw - to))).toBeLessThan(0.1);
    until(5, () => false); expect(Math.abs(wrapAngle(a.yaw - 1))).toBeLessThan(0.05);
  });
  it('step round somebody standing in their way without stopping', () => {
    put(g, b.x0 + 18, 0.15, z); const a = g.crowd.make('civ', b.x0 + 8, z, null); Object.assign(a, { mode: 'walk', block: b.id, corner: 1, tx: b.x0 + 28, tz: z, speed: 1.4 });
    let close = 9, x = a.x, slow = 0; const t = until(20, () => a.x > b.x0 + 27, () => { close = Math.min(close, Math.hypot(a.x - p.x, a.z - p.z)); if (a.x - x < 0.2 * 1.4 * DT) slow++; x = a.x; });
    expect(t).not.toBeNull(); expect(t!).toBeLessThan(16.5); expect(close).toBeGreaterThan(0.45); expect(slow * DT).toBeLessThan(1);
  });
});
