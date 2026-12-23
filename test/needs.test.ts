import { describe, expect, it } from 'vitest';
import { LockRules, shaky, GRADES } from '../src/game/lockpick';
import { carFromGarage } from '../src/game/needs';
import { Colliders } from '../src/game/physics';
import { SlimJim, WireUp } from '../src/game/theft';
import { Walker, type Steer } from '../src/game/walker';
import { ARRESTS, ENERGY, PIECE_KEYS, RANKS, athletic, buyPiece, charm, coffee, dexterity, fatigue, me, meet, piece, rank, ridePrice, sleepOff, soil, style, wash, wear, wearGoods, type ArrestLevel } from '../src/sim/needs';
import { Sim, type State } from '../src/sim/sim';
import { street } from './street';

const shop = (s: Sim, kind: string) => s.state.biz.find(b => s.kind(b) === kind)!;

describe('energy', () => {
  it('lasts a day awake and comes back with sleep', () => {
    const s = new Sim(3); s.advance(15); expect(fatigue(s)).toBe(0); s.advance(12); expect(fatigue(s)).toBe(1); s.advance(12); expect(fatigue(s)).toBe(2);
    expect(athletic(s)).toMatchObject({ sprint: false, climb: false }); expect(dexterity(s)).toBeLessThan(0.75); sleepOff(s); expect(dexterity(s)).toBe(1);
  });
  it('gets less out of every coffee until the next sleep', () => {
    const s = new Sim(3), b = shop(s, 'diner'), got: number[] = []; s.state.dirty = 100; me(s).energy = 5;
    for (let i = 0; i < 4; i++) { const was = me(s).energy; expect(coffee(s, b).ok).toBe(true); got.push(me(s).energy - was); }
    expect(got[0]).toBe(ENERGY.coffee); for (let i = 1; i < 4; i++) expect(got[i]).toBeLessThan(got[i - 1]); expect(s.state.dirty).toBe(80);
  });
  it('takes away slides first, then sprints and climbs, and never walking or jumping', () => {
    const run = (tired: 0 | 1 | 2, wall = false) => {
      const walls = new Colliders(), p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vy: 0, bob: 0, lag: 0 }, body = new Walker(), refused = new Set<string>(); if (wall) walls.add(-3, -4, 3, -1, 0, 1.3); let top = 0, slid = false, high = 0;
      const go = (i: Partial<Steer>, t: number) => { for (let n = 0; n < t * 60; n++) { body.step(p, { x: 0, z: -1, run: false, jump: false, crouch: false, ...i }, 1 / 60, { walls, laden: false, tired, ground: () => 0, refuse: w => refused.add(w) }); top = Math.max(top, body.speed); slid ||= body.slide > 0; high = Math.max(high, p.y); } };
      if (wall) { go({}, 0.6); go({ jump: true }, 0.8); go({}, 0.4); } else { go({ run: true }, 1.5); go({ run: true, crouch: true }, 0.2); } return { top, slid, refused, y: p.y, high };
    };
    expect(run(0)).toMatchObject({ slid: true }); expect(run(0, true).y).toBeCloseTo(1.3);
    const t = run(1); expect(t.slid).toBe(false); expect(t.top).toBeGreaterThan(5.2); expect(t.top).toBeLessThan(5.8); expect([...t.refused]).toEqual(['slide']); expect(run(1, true).y).toBeCloseTo(1.3);
    const w = run(2); expect(w.top).toBeCloseTo(4, 1); expect(w.refused.has('sprint')).toBe(true); const c = run(2, true); expect(c.y).toBe(0); expect(c.high).toBeGreaterThan(0.5); expect(c.refused.has('climb')).toBe(true);
  });
  it('makes games of dexterity harder but not hopeless', () => {
    expect(shaky(GRADES.plain, 1)).toEqual(GRADES.plain); expect(shaky(GRADES.vault, 0.6).slack).toBeCloseTo(0.03);
    expect(new SlimJim(0.5, () => 0.3, 0.6).tight).toBeCloseTo(new SlimJim(0.5, () => 0.3).tight * 0.6); const z = new WireUp(1, () => 0.3, 0.6).zone; expect(z[1] - z[0]).toBeCloseTo(0.066);
    // A careful player at 60 frames a second can still open the hardest lock worn out.
    const r = new LockRules(shaky(GRADES.vault, 0.6), () => 0.5); for (let t = 0; r.state === 'open' && t < 4000; t++) { if (!r.push) { r.select(r.binding); if (r.pins[r.at].rise === 0) r.press(true); } else if (r.pins[r.at].rise >= r.pins[r.at].line - 0.01) r.press(false); r.step(1 / 60); } expect(r.state).toBe('won');
  });
});

describe('style', () => {
  it('starts ordinary, drops with dirt and climbs with clothes, jewelry and a car', () => {
    const s = new Sim(4), streetwear = shop(s, 'streetwear'); expect(rank(s).name).toBe('Ordinary'); expect(charm(s)).toBe(1);
    soil(s, 0.5); expect(rank(s).name).toBe('Scruffy'); expect(charm(s)).toBeLessThan(1); s.state.dirty = 20000; wash(s, shop(s, 'laundry')); expect(style(s)).toBe(18);
    expect(buyPiece(s, streetwear, 'suit').ok).toBe(true); expect(buyPiece(s, streetwear, 'gold').ok).toBe(false); expect(style(s)).toBe(42); expect(me(s).closet).toEqual(['tee']);
    buyPiece(s, streetwear, 'loafers'); for (const id of ['diamond', 'iced'] as const) buyPiece(s, shop(s, 'jewelry'), id); expect(rank(s).name).toBe('Legend'); wear(s, 'iced'); me(s).car = 25; expect(style(s)).toBe(100);
  });
  it('lets the player wear their own knockoffs', () => {
    const s = new Sim(4); expect(wearGoods(s, 'knockoff').ok).toBe(false); s.state.bag.knockoffs = 3; expect(wearGoods(s, 'knockoff').ok).toBe(true); expect(s.state.bag.knockoffs).toBe(2); expect(style(s)).toBe(22);
  });
  it('sways people both ways, and keeps trust in whole points', () => {
    const total = (clean: number, worn: Partial<ReturnType<typeof me>['worn']>, d: number) => { const s = new Sim(5); me(s).clean = clean; Object.assign(me(s).worn, worn); let n = 0; for (let i = 0; i < 4000; i++) { const p = s.state.people[i % 40]; p.rel = 0; s.feel(p, d, 'x', false); expect(Number.isInteger(p.rel)).toBe(true); n += p.rel; } return n / 4000; };
    const best = { top: 'suit', shoes: 'loafers', chain: 'diamond', watch: 'iced' } as const;
    expect(total(1, {}, 2)).toBeCloseTo(2, 1); expect(total(1, best, 2)).toBeCloseTo(2.9, 0); expect(total(0.3, {}, 2)).toBeCloseTo(1.6, 0); expect(total(1, best, -10)).toBeCloseTo(-7, 0); expect(total(0.3, {}, -10)).toBeLessThan(-11); expect(total(0.3, {}, -10)).toBeGreaterThan(-13.5);
  });
  it('makes a first impression once', () => {
    const s = new Sim(5), p = s.state.people.find(q => !q.met)!; Object.assign(me(s).worn, { top: 'suit', shoes: 'loafers', chain: 'gold' }); meet(s, p); expect(p.rel).toBe(4); meet(s, p); expect(p.rel).toBe(4);
    expect(RANKS.every(r => r.hello < 8)).toBe(true); // looks alone never earn enough trust to deal
  });
  it('sells every piece somewhere, or lets the player make it', () => { for (const id of PIECE_KEYS) expect(piece(id).at.length > 0 || !!piece(id).from || ['tee', 'worn', 'necklace', 'oldwatch'].includes(id), id).toBe(true); });
  it('sells a car, parks it at a kerb and keeps it through a save', () => {
    const g = street(1), s = g.sim, f = g.city.lots.find(l => l.biz === 'garage')!; Object.assign(g.player, { x: f.x0, z: f.z0 }); s.state.bank = 3000; expect(carFromGarage(g, 'coupe').ok).toBe(false); s.state.bank = 20000;
    const n = g.traffic.cars.length; expect(carFromGarage(g, 'coupe').ok).toBe(true); expect(g.traffic.cars.length).toBe(n); expect(g.traffic.bought()?.kind).toBe('coupe'); expect(s.state.bank).toBe(15400); expect(ridePrice(s, 'limo')).toBe(6500);
    const saved = JSON.parse(JSON.stringify(g.snapshot())) as State, r = me(new Sim(saved)).ride!; expect(r).toMatchObject({ kind: 'coupe', x: g.traffic.bought()!.x }); expect(saved.car).toBeNull();
    expect(carFromGarage(g, 'limo').ok).toBe(true); expect(g.traffic.cars.filter(c => c.bought).map(c => c.kind)).toEqual(['limo']);
  });
});

describe('arrests', () => {
  const caught = (level: ArrestLevel) => { const s = new Sim(6); me(s).arrest = level; Object.assign(s.state, { dirty: 1000, bank: 500, weapons: { bat: true, pistol: true, ammo: 9 } }); s.state.bag.weed = 5; s.state.bag.snacks = 3; s.state.hand = { item: 'soil', furn: null, n: 2 }; const h = s.now(), text = s.busted(); return { s: s.state, hours: s.now() - h, text }; };
  it('costs what the player chose', () => {
    const e = caught('easy'), m = caught('medium'), h = caught('hard');
    expect(e.s).toMatchObject({ dirty: 900, bank: 500, weapons: { pistol: true } }); expect(e.s.bag.weed).toBe(5); expect(e.s.hand).not.toBeNull();
    expect(m.s).toMatchObject({ dirty: 700, bank: 500, weapons: { pistol: true } }); expect(m.s.bag.weed).toBe(0); expect(m.s.bag.snacks).toBe(3); expect(m.s.hand).not.toBeNull();
    expect(h.s).toMatchObject({ dirty: 0, bank: 500, weapons: { pistol: false, ammo: 0 }, hand: null }); expect(h.s.bag.snacks).toBe(0); expect(h.text).toContain('everything');
    for (const [r, k] of [[e, 'easy'], [m, 'medium'], [h, 'hard']] as const) expect(r.hours).toBeCloseTo(ARRESTS[k].hours);
  });
  it('gives a save from before all this the medium rules and a rested player', () => { const old = JSON.parse(JSON.stringify(new Sim(7).snapshot())) as State; delete (old as Partial<State>).x; const s = new Sim(old); expect(me(s)).toMatchObject({ arrest: 'medium', energy: 100 }); });
});
