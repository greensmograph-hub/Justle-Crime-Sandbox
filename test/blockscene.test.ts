import { describe, expect, it } from 'vitest';
import { dressBlocks, dressed } from '../src/game/blockScene';
import { CORNERS, type Good } from '../src/sim/corners';
import { sceneOf, stepScene } from '../src/sim/scenes';
import { Sim, type State } from '../src/sim/sim';
import { furnish, own, shop } from '../src/tour/stage';
import { openCorner } from '../src/sim/corners';
import { closures, shutStreets, shuttered } from '../src/sim/rundown';
import { roadsAt } from '../src/world/country';
import { CURB, ROAD_HALF, SIDEWALK, lotFrame } from '../src/world/city';
import { halves, inTheWay, layoutOf, SIZES } from '../src/world/blockScene';
import { put, street } from './street';

const GOODS: Good[] = ['chip', 'vapes', 'weed'], MOOD = { weed: 'relaxed', vapes: 'trendy', chip: 'rough', hooch: 'relaxed' } as const;
const keep = (s: Sim, c: number) => { s.state.influence[c] = s.state.influence[c].map((_, f) => (f === 0 ? 80 : 0)); };
function set(seed: number, good: Good, second?: Good) {
  const s = new Sim(seed), b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')), c = s.lot(b).corner, p = s.state.people.filter(q => q.job === 'street').slice(-1)[0];
  furnish(s, b.lot, 'shelf'); Object.assign(b.store, { weed: 900, vapes: 900, chip: 900, hooch: 900 }); s.assign(p, 'runner', b.lot); keep(s, c); s.state.hour = 12; expect(openCorner(s, c, p, good, second).ok).toBe(true);
  return { s, b, c, p };
}
const days = (s: Sim, c: number, n: number) => { for (let h = 0; h < n * 24; h++) { keep(s, c); s.state.heat.fill(0); s.advance(1); } };
/** A corner made to look like this all the way, without the weeks of selling. */
const looks = (s: Sim, c: number, good: Exclude<Good, 'hooch'>, level = 100) => { s.state.x.corners.moods[c] = { relaxed: 0, trendy: 0, rough: 0, [MOOD[good]]: level }; (s.state.x.corners.scenes ??= {})[c] = { good, level, sold: {} }; };

describe('the look of a block', () => {
  it('builds up a step a day with what sells, and goes when selling stops', () => {
    for (const good of GOODS) {
      const { s, c } = set(4, good), seen: number[] = [];
      for (let d = 0; d < 6; d++) { days(s, c, 1); seen.push(sceneOf(s, c)?.level ?? 0); }
      expect(sceneOf(s, c)!.good).toBe(good === 'hooch' ? 'weed' : good); expect(seen[0]).toBeLessThanOrEqual(20); expect(seen[5]).toBeGreaterThanOrEqual(CORNERS.shows);
      seen.forEach((v, i) => expect(v - (seen[i - 1] ?? 0)).toBeLessThanOrEqual(20));
      delete s.state.x.corners.pitches[c]; const top = sceneOf(s, c)!.level; days(s, c, 2); expect(sceneOf(s, c)?.level ?? 0).toBeLessThan(top); days(s, c, 40); expect(sceneOf(s, c)).toBeNull();
    }
  });
  it('goes by what sells most, and lets the old look go before the new one starts', () => {
    const { s, c } = set(4, 'weed', 'vapes'); days(s, c, 4); const x = sceneOf(s, c)!; expect(x.good).toBe((x.sold.weed ?? 0) >= (x.sold.vapes ?? 0) ? 'weed' : 'vapes');
    looks(s, c, 'chip', 80); s.state.x.corners.scenes![c].sold = { chip: 10 };
    const seen: [string, number][] = [];
    for (let d = 0; d < 6; d++) { const was = sceneOf(s, c); s.state.x.corners.moods[c].trendy += 14; stepScene(s, c, was, { vapes: 7 }, s.state.x.corners.moods[c]); const now = sceneOf(s, c); seen.push([now?.good ?? '-', now?.level ?? 0]); }
    expect(seen[0]).toEqual(['chip', 46]); expect(seen[1]).toEqual(['chip', 12]); expect(seen[2][0]).toBe('vapes'); expect(seen[2][1]).toBeLessThanOrEqual(20); expect(seen[5][1]).toBeGreaterThan(seen[2][1]);
  });
  it('changes no price, sale or mood', () => {
    const a = set(11, 'chip'), b = set(11, 'chip'); for (let d = 0; d < 5; d++) { days(a.s, a.c, 1); days(b.s, b.c, 1); delete b.s.state.x.corners.scenes; }
    expect(b.s.state.dirty).toBe(a.s.state.dirty); expect(b.s.state.x.corners.moods).toEqual(a.s.state.x.corners.moods);
  });
  it('is the same after saving and loading', () => {
    const { s, c } = set(4, 'vapes'); days(s, c, 5); const t = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State);
    expect(sceneOf(t, c)).toEqual(sceneOf(s, c)); expect(layoutOf(t.city, c, 'vapes')).toEqual(layoutOf(s.city, c, 'vapes'));
  });
  it('gives each product its own things', () => {
    const { s, c } = set(4, 'chip'), kinds = (good: Good) => { const out = layoutOf(s.city, c, good); return { items: new Set(out.items.map(i => i.kind)), spots: new Set(out.spots.map(q => q.kind)), out }; };
    const rough = kinds('chip'), party = kinds('vapes'), market = kinds('weed');
    for (const k of ['wreck', 'tent', 'trash'] as const) expect(rough.items).toContain(k); expect(rough.out.beasts.map(b => b.kind)).toEqual(expect.arrayContaining(['cat', 'dog']));
    for (const k of ['tuner', 'boombox'] as const) expect(party.items).toContain(k); expect(party.spots).toContain('jam'); expect(party.spots).toContain('hang');
    for (const k of ['cds', 'rack', 'oils', 'boombox'] as const) expect(market.items).toContain(k); expect(market.spots).toContain('dogs'); expect(market.spots).toContain('oils');
    expect(market.items).not.toContain('tent'); expect(rough.items).not.toContain('tuner'); expect(market.out.swaps).toHaveLength(0);
  });
  it('never puts anything on a road, in an alley, across a door or driveway, or where people walk', () => {
    const bad: string[] = []; let pieces = 0;
    for (const seed of [4, 7920, 23758]) {
      const s = new Sim(seed), city = s.city;
      for (const corner of city.corners.filter(q => q.adj.length).filter((_, i) => i % 5 === 0)) for (const good of GOODS) for (const o of layoutOf(city, corner.id, good).items) {
        const [hx, hz] = halves(o.kind, o.yaw), why = inTheWay(city, city.lots, o.x, o.z, hx, hz), at = `${seed}/${corner.id} ${good} ${o.kind}`; pieces++;
        if (why) bad.push(`${at}: ${why}`);
        const car = o.kind === 'wreck' || o.kind === 'tuner' || o.kind === 'show' || o.kind === 'truck';
        // Inside its block, or in the parking lane at its edge, clear of the middle of the road and of the crossing.
        const b = city.blocks.find(q => o.x > q.x0 - 2 && o.x < q.x1 + 2 && o.z > q.z0 - 2 && o.z < q.z1 + 2); if (!b) { bad.push(`${at}: road`); continue; }
        const inset = Math.min(o.x - hx - b.x0, b.x1 - o.x - hx, o.z - hz - b.z0, b.z1 - o.z - hz);
        if (inset < (car ? -2.1 : 0)) bad.push(`${at}: road ${inset.toFixed(2)}`);
        // On the pavement of a built block the middle of it is left to walk on.
        if (SIZES[o.kind][2] && !car && b.kind === 'built' && inset >= 0 && inset < SIDEWALK) { const reach = inset + Math.min(hx, hz) * 2; if (!(reach <= 1.1 || inset >= 1.9)) bad.push(`${at}: walk ${inset.toFixed(2)}`); }
        if (car && inset < 0 && Math.min(Math.abs(o.x - corner.x), Math.abs(o.z - corner.z)) < ROAD_HALF && Math.max(Math.abs(o.x - corner.x), Math.abs(o.z - corner.z)) < ROAD_HALF + 2) bad.push(`${at}: crossing`);
      }
    }
    expect(pieces).toBeGreaterThan(300); expect(bad.slice(0, 20)).toEqual([]);
  });
  it('appears and goes only out of sight, and is solid only while it is there', () => {
    const { s, c } = set(4, 'weed'), city = s.city, q = city.corners[c], g = street(4, s); Object.assign(g, { drone: { on: false } });
    const gl = g as unknown as { hooks: { toast: () => void }; sfx: () => void }; gl.hooks = { toast: () => {} }; gl.sfx = () => {};
    // Far away, and then walking in with the corner behind: it all goes up.
    looks(s, c, 'chip'); put(g, q.x, CURB, q.z + 30); g.player.yaw = Math.PI; dressBlocks(g);
    const behind = dressed(g).items.length; expect(behind).toBeGreaterThan(0); expect(dressed(g).items.every(o => !((o.z - g.player.z) > 0 && Math.hypot(o.x - g.player.x, o.z - g.player.z) < 70 && (o.z - g.player.z) / Math.hypot(o.x - g.player.x, o.z - g.player.z) > 0.25))).toBe(true);
    dressBlocks(g, true); const all = dressed(g).items; expect(all.length).toBeGreaterThanOrEqual(behind);
    const solid = all.find(o => SIZES[o.kind][2])!, probe = { x: solid.x, z: solid.z }; expect(g.walls.resolve(probe, 0.3, CURB)).toBe(true);
    // Selling stops while the player looks at it: it stays until they turn away.
    delete s.state.x.corners.scenes![c]; delete s.state.x.corners.moods[c]; put(g, solid.x, CURB, solid.z + 8); g.player.yaw = 0; dressBlocks(g); expect(dressed(g).items).toContainEqual(expect.objectContaining({ x: solid.x, z: solid.z }));
    put(g, solid.x + 400, CURB, solid.z); dressBlocks(g); expect(dressed(g).items).toHaveLength(0); const again = { x: solid.x, z: solid.z }; g.walls.resolve(again, 0.3, CURB); expect(Math.hypot(again.x - probe.x, again.z - probe.z)).toBeGreaterThan(0);
  });
  it('gates shops and closes streets on a Brick block, leaves every corner reachable, and undoes it all', () => {
    let gates = 0, streets = 0;
    for (const seed of [4, 7920, 23758]) {
      const s = new Sim(seed), city = s.city, all = (s.state.x.corners.scenes ??= {});
      const reached = () => { const seen = new Set([0]), todo = [0]; while (todo.length) for (const b of roadsAt(city.corners[todo.pop()!])) if (!seen.has(b)) { seen.add(b); todo.push(b); } return seen.size; };
      const before = reached();
      for (const c of city.corners) if (c.adj.length) all[c.id] = { good: 'chip', level: 100, sold: {} };
      const list = closures(s); shutStreets(city, list); streets += list.length; expect(reached()).toBe(before);
      for (const [a, b] of list) { expect(roadsAt(city.corners[a])).not.toContain(b); expect(roadsAt(city.corners[b])).not.toContain(a); }
      for (const b of s.state.biz) if (shuttered(s, b)) { gates++; expect(b.status).toBe('free'); expect(s.isClosed(b)).toBe(true); }
      const met = s.state.biz.find(b => shuttered(s, b))!; s.state.people[met.owner].met = true; expect(shuttered(s, met)).toBe(false);
      for (const k of Object.keys(all)) delete all[+k];
      shutStreets(city, closures(s)); expect(s.state.biz.some(b => shuttered(s, b))).toBe(false); expect(city.corners.every(c => !c.shut)).toBe(true);
    }
    expect(gates).toBeGreaterThan(20); expect(streets).toBeGreaterThan(5);
  });
  it('leaves the front of the player\'s own places alone', () => {
    const { s, c, b } = set(4, 'chip'), g = street(4, s); Object.assign(g, { drone: { on: false } }); looks(s, c, 'chip'); looks(s, c, 'weed'); dressBlocks(g, true);
    const f = lotFrame(s.lot(b)); for (const o of dressed(g).items) { const [ox, oz] = f.at(0, 0), u = (o.x - ox) * f.rx + (o.z - oz) * f.rz, v = (o.x - ox) * f.nx + (o.z - oz) * f.nz; expect(u > 0 && u < f.w && v < 0 && v > -3).toBe(false); }
  });
});
