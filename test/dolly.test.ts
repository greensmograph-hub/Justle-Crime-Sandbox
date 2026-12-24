import { describe, expect, it } from 'vitest';
import type { Game, Input } from '../src/game/game';
import { bringAlong, grab, letGo, standOne } from '../src/game/dolly';
import { DOLLY, add, board, buyDolly, foldAway, loadOf, paceOf, pushed } from '../src/sim/dolly';
import { PORCH } from '../src/sim/porch';
import { Sim, type Held } from '../src/sim/sim';
import { CURB, lotFrame, lotPoint, streetShop } from '../src/world/city';
import { planOf } from '../src/world/interior';
import { put, street } from './street';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const run = (g: Game, seconds: number, i: Partial<Input> = {}, each?: () => void) => { for (let t = 0; t < seconds; t += 1 / 30) { g.update(1 / 30, { ...still, ...i }); each?.(); } };
const soil = (n = 4): Held => ({ item: 'soil', furn: null, n });
const garden = (s: Sim) => { const b = s.state.biz.find(q => q.lot < 1000 && s.kind(q) === 'garden')!; b.stock.soil = 8; return b; };
const reload = (s: Sim) => new Sim(JSON.parse(JSON.stringify(s.snapshot())));
/** Outside home, pushing one with this many crates. */
function pushing(n: number, seed = 3) {
  const g = street(seed), q = lotPoint(g.city.lots[g.city.home], -1.4); put(g, q.x, CURB, q.z); g.sim.state.hand = null;
  const t = standOne(g, q.x, q.z, CURB, 0); for (let i = 0; i < n; i++) board(g.sim, t, soil(i + 1)); grab(g, t); return { g, t };
}

describe('the rules of a hand truck', () => {
  it('is cheap, and takes what is bought next, four crates of it', () => {
    const s = new Sim(3), at = { x: 5, y: 0.15, z: 5 }, b = garden(s), loose = () => s.state.crates.filter(c => c.on === undefined && c.item === 'soil').length, before = loose(); s.state.dirty = 5000; s.state.hand = soil();
    expect(buyDolly(s, at).ok).toBe(true); expect(DOLLY.price).toBeLessThan(100);
    const t = pushed(s)!; expect(loadOf(s, t)).toHaveLength(1); expect(s.state.hand).toBeNull();
    for (let i = 0; i < 4; i++) { b.stock.soil = 8; expect(s.buyGoods(b, 'soil', 4, at).ok).toBe(true); }
    expect(loadOf(s, t)).toHaveLength(4); expect(s.state.hand).toBeNull(); expect(loose()).toBe(before + 1);
    // Parked close by it still takes the shopping; with it out of reach things go to the hands.
    const u = add(s, { x: 6, y: 0.15, z: 5 }); delete t.by; b.stock.soil = 8; s.buyGoods(b, 'soil', 4, at); expect(loadOf(s, u)).toHaveLength(1);
    b.stock.soil = 8; s.buyGoods(b, 'soil', 4, { x: 60, y: 0.15, z: 5 }); expect(s.state.hand?.item).toBe('soil');
  });
  it('counts its load as at hand, and gives it up from the top', () => {
    const s = new Sim(3), t = add(s, { x: 0, y: 0, z: 0 }); s.state.bag.weed = 2; for (const n of [5, 6]) board(s, t, { item: 'weed', furn: null, n });
    expect(s.carrying('weed')).toBe(2); t.by = 'you'; expect(s.carrying('weed')).toBe(13);
    s.spend('weed', 8); expect(loadOf(s, t).map(c => c.n)).toEqual([3]); expect(s.state.bag.weed).toBe(2); s.spend('weed', 4); expect(loadOf(s, t)).toHaveLength(0); expect(s.state.bag.weed).toBe(1);
  });
  it('gives furniture two spaces', () => {
    const s = new Sim(3), t = add(s, { x: 0, y: 0, z: 0 }), lamp: Held = { item: null, furn: 'lamp', n: 1 };
    expect([lamp, soil(), lamp, soil(), soil()].map(c => board(s, t, c))).toEqual([true, true, false, true, false]);
  });
  it('fits a trunk only when empty, and rolls when it comes out again', () => {
    const s = new Sim(3), t = add(s, { x: 0, y: 0, z: 0 }); t.by = 'you'; board(s, t, soil());
    expect(foldAway(s).ok).toBe(false); s.spend('soil', 4 + s.state.bag.soil); expect(foldAway(s).ok).toBe(true);
    expect(s.state.x.dolly.list).toHaveLength(0); expect(s.state.trunk).toHaveLength(1);
    s.state.trunk.push(soil()); expect(s.fromTrunk(0).ok).toBe(true); expect(pushed(s)).toBeTruthy(); expect(s.state.hand).toBeNull();
    s.fromTrunk(0); expect(loadOf(s, pushed(s)!)).toHaveLength(1);
    // Slower than walking either way, and a trunk holds twice as much.
    expect(paceOf(s, pushed(s)!)).toBeLessThan(1); expect(DOLLY.holds).toBeLessThanOrEqual(4);
  });
  it('loses its load to the police when it is in hand, and what is lawful stays under easier terms', () => {
    const s = new Sim(3), t = add(s, { x: 0, y: 0, z: 0 }); t.by = 'you'; board(s, t, { item: 'weed', furn: null, n: 6 }); board(s, t, soil()); s.busted();
    expect(loadOf(s, t).some(c => c.item === 'weed')).toBe(false);
  });
  it('is saved with its load, parked or not, and older saves load without one', () => {
    const s = new Sim(3), t = add(s, { x: 7, y: 0.15, z: 9 }, 1); board(s, t, soil()); board(s, t, { item: null, furn: 'lamp', n: 1 });
    const u = reload(s), v = u.state.x.dolly.list[0]; expect(v).toEqual(t); expect(loadOf(u, v).map(c => c.item ?? c.furn)).toEqual(['soil', 'lamp']);
    const old = JSON.parse(JSON.stringify(new Sim(4).snapshot())); delete old.x.dolly; delete old.bag.handtruck; old.crates.push({ id: 9999, item: 'soil', furn: null, n: 1, x: 0, y: 0, z: 0, on: 77 });
    const w = new Sim(old); expect(w.state.x.dolly.list).toEqual([]); expect(w.state.bag.handtruck).toBe(0); expect(w.state.crates.find(c => c.id === 9999)!.on).toBeUndefined();
  });
  it('is stolen from in the street, a crate at a time after a warning, but not indoors, close by or unloaded', () => {
    const set = (out: number) => { const s = new Sim(3), l = s.city.lots[s.city.home], q = lotPoint(l, out), t = add(s, { ...q, y: CURB }); for (let i = 0; i < 4; i++) board(s, t, soil()); s.state.at = null; return { s, t }; };
    const sleep = (s: Sim, h: number) => { for (let i = 0; i < h; i++) s.advance(1); };
    const a = set(-3); sleep(a.s, PORCH.safe - 1); expect(loadOf(a.s, a.t)).toHaveLength(4); sleep(a.s, 24 * 10);
    expect(loadOf(a.s, a.t).length).toBeLessThan(4); expect(a.s.state.x.dolly.list).toHaveLength(1); expect(a.s.feed.some(m => m.text.includes('still standing outside'))).toBe(true);
    const b = set(2); sleep(b.s, 24 * 10); expect(loadOf(b.s, b.t)).toHaveLength(4);
    const c = set(-3); c.s.state.at = { x: c.t.x, y: 0, z: c.t.z, yaw: 0 }; sleep(c.s, 24 * 10); expect(loadOf(c.s, c.t)).toHaveLength(4);
  });
});

describe('pushing it', () => {
  /** Metres a second along the street, on a long straight pavement. */
  const speed = (n: number | null) => {
    const { g, t } = pushing(n ?? 0); if (n === null) { letGo(g); } let best = 0;
    for (let i = 0; i < 8; i++) { put(g, ...(Object.values(lotPoint(g.city.lots[g.city.home], -1.4)) as [number, number]).flatMap((v, k) => (k ? [CURB, v] : [v])) as [number, number, number]); if (n !== null) { t.by = 'you'; bringAlong(g); } g.player.yaw = (i * Math.PI) / 4; run(g, 0.8, { z: -1, run: n !== null }); best = Math.max(best, g.body.speed); }
    return best;
  };
  it('is slower than walking free, and slower still when full', () => {
    const free = speed(null), empty = speed(0), full = speed(4); expect(free).toBeCloseTo(4, 0); expect(empty).toBeLessThan(free * 0.95); expect(full).toBeLessThan(empty * 0.8); expect(full).toBeGreaterThan(2);
  });
  it('keeps it ahead of the player, and lets go at once where it stands', () => {
    const { g, t } = pushing(2); run(g, 1, { z: -1 }); const p = g.player, d = Math.hypot(t.x - p.x, t.z - p.z); expect(d).toBeGreaterThan(0.6); expect(d).toBeLessThan(1.1);
    for (const c of loadOf(g.sim, t)) expect(Math.hypot(c.x - t.x, c.z - t.z)).toBe(0);
    g.sim.state.weapons.pistol = true; g.sim.state.weapons.ammo = 5; g.weapon = 2; g.attack(); expect(g.sim.state.weapons.ammo).toBe(5); expect(pushed(g.sim)).toBeUndefined(); g.cool = 0; g.attack(); expect(g.sim.state.weapons.ammo).toBe(4);
    const at = { x: t.x, z: t.z }; run(g, 1, { z: 1 }); expect({ x: t.x, z: t.z }).toEqual(at); expect(loadOf(g.sim, t)).toHaveLength(2);
  });
  it('is loaded, unloaded and taken up again with E', () => {
    const { g, t } = pushing(1); letGo(g); const p = g.player, find = (re: RegExp) => g.targets().find(q => re.test(q.label));
    expect(find(/^Push the hand truck/)).toBeTruthy(); Object.assign(p, { x: t.x - Math.sin(t.yaw) * 1.2, z: t.z - Math.cos(t.yaw) * 1.2 }); find(/^Pick up/)!.act(); expect(g.sim.state.hand?.item).toBe('soil'); expect(loadOf(g.sim, t)).toHaveLength(0);
    find(/^Load it/)!.act(); expect(g.sim.state.hand).toBeNull(); expect(loadOf(g.sim, t)).toHaveLength(1);
    g.sim.state.crates.push({ id: 5000, item: 'seeds', furn: null, n: 3, x: p.x, y: CURB, z: p.z }); find(/^Push/) ? find(/^Push/)!.act() : grab(g, t); find(/^Load 3/)!.act(); expect(loadOf(g.sim, t).map(c => c.item)).toEqual(['soil', 'seeds']);
  });
  it('stays behind when the player gets in a car or is moved, and comes along in the lift', () => {
    const { g, t } = pushing(2), x = t.x; g.player.x += 30; run(g, 0.1); expect(pushed(g.sim)).toBeUndefined(); expect(Math.abs(t.x - x)).toBeLessThan(0.01);
    const l = g.city.lots.find(q => planOf(g.city, q.id).lift && q.floors > 3 && !q.mark)!, q = lotPoint(l, 1.6); put(g, q.x, CURB, q.z); t.by = 'you'; bringAlong(g); run(g, 0.2); g.ride(l.id, 2); run(g, 0.3);
    expect(pushed(g.sim)).toBe(t); expect(Math.abs(t.y - g.player.y)).toBeLessThan(0.3); expect(t.y).toBeGreaterThan(4); expect(Math.hypot(t.x - g.player.x, t.z - g.player.z)).toBeLessThan(1.2);
  });
  it('goes through shop doors, in and out again', () => {
    const { g, t } = pushing(4), shops = g.city.lots.filter(l => streetShop(l) && !l.slant && ['garden', 'corner', 'laundry'].includes(l.biz!)).slice(0, 6);
    for (const l of shops) {
      const door = [...g.doors.all.values()].find(d => d.lot === l.id && d.o.type === 'shop')!, f = lotFrame(l), [ox, oz] = f.at(door.o.u, -2.2), b = g.sim.bizAt(l.id)!; b.faction = 0; b.status = 'owned';
      put(g, ox, CURB, oz); g.player.yaw = Math.atan2(-f.nx, -f.nz); t.by = 'you'; bringAlong(g); run(g, 2, { z: -1 });
      const inward = (g.player.x - ox) * f.nx + (g.player.z - oz) * f.nz; expect(inward, l.name).toBeGreaterThan(2.9); g.player.yaw += Math.PI; run(g, 2.4, { z: -1 });
      expect((g.player.x - ox) * f.nx + (g.player.z - oz) * f.nz, l.name).toBeLessThan(1.6); expect(pushed(g.sim)).toBe(t);
    }
  });
  it('climbs and comes down every kind of stair, slower than on the flat, without being lost', () => {
    const { g, t } = pushing(4); let climbed = 0;
    for (const l of g.city.lots.filter(q => q.floors > 1 && !q.mark && planOf(g.city, q.id).levels[0].rooms.some(r => r.kind === 'stairs')).filter((_, i) => i % 25 === 0).slice(0, 8)) {
      const plan = planOf(g.city, l.id), lv = plan.levels.find(v => v.n === 0)!, s = lv.rooms.find(r => r.kind === 'stairs')!, f = lotFrame(l), mid = (s.u0 + s.u1) / 2;
      let ok = false;
      for (const u of [s.u0 + (s.u1 - s.u0) * 0.25, s.u0 + (s.u1 - s.u0) * 0.75]) {
        const [x, z] = f.at(u, s.v0 + 0.5); put(g, x, lv.y, z); g.player.yaw = Math.atan2(-f.nx, -f.nz); t.by = 'you'; bringAlong(g); const y = g.player.y; let slow = 9;
        run(g, 5, { z: -1 }, () => { if (g.player.y > y + 0.5) slow = Math.min(slow, g.body.speed); }); if (Math.abs(g.player.y - y) < 1) continue;
        ok = true; expect(slow).toBeLessThan(2); expect(Math.abs(t.y - g.player.y), `${l.id} at ${u - mid}`).toBeLessThan(1); const top = g.player.y; g.player.yaw += Math.PI; run(g, 6, { z: -1 }); expect(Math.abs(g.player.y - top)).toBeGreaterThan(1); expect(pushed(g.sim)).toBe(t); break;
      }
      if (ok) climbed++;
    }
    expect(climbed).toBeGreaterThan(5);
  });
  it('never holds the player: they can always back off or turn away from a wall', () => {
    const { g, t } = pushing(4, 5); let n = 0;
    for (const l of g.city.lots.filter((_, i) => i % 17 === 0).slice(0, 12)) for (const yaw of [0, 0.7, 1.6, 2.5, 3.6, 5]) {
      const q = lotPoint(l, -1.2); put(g, q.x, CURB, q.z); g.player.yaw = yaw; t.by = 'you'; bringAlong(g); run(g, 1.5, { z: -1 }); const a = { ...g.player }; run(g, 0.7, { z: 1 }); const back = Math.hypot(g.player.x - a.x, g.player.z - a.z);
      put(g, a.x, a.y, a.z); g.player.yaw = yaw; letGo(g); run(g, 0.7, { z: 1 }); const free = Math.hypot(g.player.x - a.x, g.player.z - a.z);
      if (free > 1) { expect(back, `${l.id} ${yaw}`).toBeGreaterThan(0.5); n++; }
    }
    expect(n).toBeGreaterThan(30);
  });
});
