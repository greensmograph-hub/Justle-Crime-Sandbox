import { describe, expect, it } from 'vitest';
import { FURN, GAMBLING, HOUSE_LEVELS, GAME_KEYS, GAMES, KNACKS, type GameKind } from '../src/sim/data';
import { ask, asksFor, chanceOf, denAt, denLots, forgive, knackOf, lean, levelOf, lowerHouse, managerOf, raiseHouse, wages, pull, putBank, raidRisk, running, takeBank, tablesIn, throwOut, whyShut, type Gambler } from '../src/sim/gambling';
import { Sim, type Biz, type Furn, type Person } from '../src/sim/sim';
import { PLACES, gaming } from '../src/render/gaming';
import { MeshBuilder } from '../src/render/mesh';
import { Shape } from '../src/render/shape';
import { gamblingPlay } from '../src/game/gambling';
import { spotAt } from '../src/game/seating';
import { lotFrame, lotOf } from '../src/world/city';
import { keptAt } from '../src/sim/cash';
import { mainRoom, placeY } from '../src/world/interior';
import { put as stand, street } from './street';

const table = (s: Sim, lot: number, kind: GameKind, u = 0, v = 0): Furn => { const f: Furn = { id: s.state.nextId++, kind, lot, u, v, rot: 0, load: {}, left: 0, done: 0 }; s.state.furn.push(f); return f; };
/** A house at home with these tables and this much in the bank. */
function house(seed: number, kinds: GameKind[], bank = 5000) { const s = new Sim(seed), lot = s.city.home; kinds.forEach(k => table(s, lot, k)); denAt(s, lot).bank = bank; denAt(s, lot).float = 1e9; return { s, lot, d: denAt(s, lot) }; }
const runner = (s: Sim, lot: number, i = 0): Person => { const p = s.state.people.filter(q => q.job === 'street' && !q.crew)[i]; p.crew = 'manager'; p.post = lot; return p; };
const debtor = (s: Sim, lot: number, job: Person['job'], debt: number, more: Partial<Gambler> = {}): Gambler => {
  const p = s.state.people.find(q => q.job === job && !q.crew && (job === 'street' || (s.bizAt(q.lot)?.faction === -1 && s.kind(s.bizAt(q.lot)!) !== 'bank' && q.rel < 5)))!, r: Gambler = { who: p.id, den: lot, trait: 'careless', debt, tier: 0, up: -debt, purse: 0, here: false, nights: 5, stuck: s.state.day, leaned: false, promise: null, ...more };
  s.state.x.gambling.regulars.push(r); return r;
};
const nights = (s: Sim, n: number, each = () => {}) => { for (let i = 0; i < n; i++) { s.advance(24); s.state.heat.fill(0); each(); } };

describe('a gambling house', () => {
  it('opens at night in any place with a table and money in the bank', () => {
    const { s, lot, d } = house(11, ['cardtable'], 0); expect(denLots(s)).toEqual([lot]);
    expect(whyShut(s, lot)).toBe('No money in the bank'); s.state.dirty = 500; expect(putBank(s, lot, 300).ok).toBe(true); expect([s.state.dirty, d.bank]).toEqual([200, 300]);
    expect(whyShut(s, lot)).toContain('Opens'); s.advance(12); expect(whyShut(s, lot)).toBeNull(); expect(d.crowd).toBeGreaterThan(1);
    expect(s.unplace(tablesIn(s, lot)[0].id).ok).toBe(false); takeBank(s, lot, 1e9); expect(d.bank).toBe(0); expect(s.unplace(tablesIn(s, lot)[0].id).ok).toBe(true);
  });
  it('earns on every kind of table over time, and never loses at cards', () => {
    for (const k of GAME_KEYS) {
      let made = 0, worst = 0; for (let i = 0; i < 16; i++) { const { s, d } = house(100 + i, [k], 60000); let was = d.bank; d.credit = false; nights(s, 25, () => { d.bank += 0; worst = Math.min(worst, d.bank - was); was = d.bank; }); made += d.bank - 60000; }
      const night = made / 400; expect(night, k).toBeGreaterThan(15); expect(night, k).toBeLessThan(500);
      if (k === 'cardtable') expect(worst).toBeGreaterThanOrEqual(-GAMES[k].upkeep); if (k === 'roulette') expect(worst).toBeLessThan(-500);
    }
  }, 120000);
  it('keeps count of every dollar that comes in and goes out', () => {
    const { s, d } = house(12, ['blackjack', 'slots']); d.credit = false; const start = d.bank; s.advance(20);
    const made = Object.values(d.last).reduce((a, b) => a + b, 0); expect(d.bank).toBeCloseTo(start + made - GAMES.blackjack.upkeep - GAMES.slots.upkeep, 3);
  });
  it('shuts and loses its name when it cannot pay a winner', () => {
    for (let i = 0; i < 40; i++) { const { s, lot, d } = house(200 + i, ['roulette', 'roulette'], 60); const name = d.name; s.advance(18); if (d.shutUntil > s.now()) { expect(d.name).toBeLessThan(name); expect(d.bank).toBeLessThan(1); expect(whyShut(s, lot)).toBe('Shut down'); return; } }
    throw new Error('no house ever ran dry');
  });
  it('runs only two tables without a manager, who also moves the money', () => {
    const { s, lot, d } = house(13, ['cardtable', 'slots', 'slots', 'slots']); expect(running(s, lot).length).toBe(GAMBLING.alone);
    const m = runner(s, lot); expect(managerOf(s, lot)).toBe(m); expect(running(s, lot).length).toBe(4); expect(KNACKS[knackOf(m)]).toBeDefined();
    // What is over the float is bagged up as cash in the house, not sent to your pockets.
    d.float = 1000; const cash = s.state.dirty; nights(s, 1); expect(d.bank).toBeCloseTo(1000, 0); expect(keptAt(s, lot)).toBeGreaterThan(3000); expect(s.state.dirty).toBeLessThanOrEqual(cash);
  });
  it('draws more players with comfort and a good name, and fewer when houses sit side by side', () => {
    const { s, lot, d } = house(14, ['slots']), base = pull(s, lot); s.state.furn.push({ ...table(s, lot, 'slots'), id: 9999, kind: 'sofa' }); expect(pull(s, lot)).toBeGreaterThan(base); d.name = 90; expect(pull(s, lot)).toBeGreaterThan(base * 1.5);
    const before = pull(s, lot), b = s.state.biz.filter(x => x.lot !== lot).sort((x, y) => Math.abs(s.lot(x).x0 - s.lot(s.home()).x0) + Math.abs(s.lot(x).z0 - s.lot(s.home()).z0) - Math.abs(s.lot(y).x0 - s.lot(s.home()).x0) - Math.abs(s.lot(y).z0 - s.lot(s.home()).z0))[0]; b.faction = 0; b.status = 'owned'; table(s, b.lot, 'slots'); expect(pull(s, lot)).toBeLessThan(before);
  });
  it('gathers regulars who run up debts', () => {
    let regulars = 0, stuck = 0, owed = 0; for (let i = 0; i < 24; i++) { const { s, lot } = house(300 + i, ['blackjack', 'cardtable'], 20000); runner(s, lot); denAt(s, lot).float = 20000; nights(s, 25); const G = s.state.x.gambling; regulars += G.regulars.length; stuck += G.regulars.filter(r => r.stuck >= 0).length; owed += G.regulars.reduce((n, r) => n + r.debt, 0); for (const r of G.regulars) expect(r.debt).toBeLessThanOrEqual(GAMBLING.credit[r.tier]); }
    expect(regulars).toBeGreaterThan(72); expect(stuck).toBeGreaterThan(12); expect(owed).toBeGreaterThan(8000);
  });
});

describe('a bigger house', () => {
  const big = () => { const h = house(40, ['cardtable', 'slots', 'slots', 'blackjack', 'dicetable'], 20000); h.s.state.dirty = 6000; return h; };
  const bar = (s: Sim, lot: number) => s.state.furn.push({ id: s.state.nextId++, kind: 'housebar', lot, u: 4, v: 4, rot: 0, load: {}, left: 0, done: 0 });
  it('is bought in two steps, each with its own needs', () => {
    const { s, lot } = big(); expect(raiseHouse(s, lot).ok).toBe(false); const m = runner(s, lot);
    expect(raiseHouse(s, lot).ok).toBe(true); expect([levelOf(s, lot), s.state.dirty]).toEqual([1, 4500]);
    expect(raiseHouse(s, lot).text).toContain('house bar'); bar(s, lot); expect(raiseHouse(s, lot).text).toContain('skill'); s.state.x.gambling.days[m.id] = 7;
    expect(raiseHouse(s, lot).ok).toBe(true); expect([levelOf(s, lot), s.state.dirty, wages(s, lot)]).toEqual([2, 500, 95]); expect(raiseHouse(s, lot).ok).toBe(false);
  });
  it('runs a step down when something is missing, and stops its wages when scaled back', () => {
    const { s, lot, d } = big(); const m = runner(s, lot); d.level = 2; expect(levelOf(s, lot)).toBe(1); bar(s, lot); expect(levelOf(s, lot)).toBe(2); m.crew = 'idle'; expect([levelOf(s, lot), wages(s, lot)]).toEqual([0, 15]);
    m.crew = 'manager'; lowerHouse(s, lot); lowerHouse(s, lot); expect([d.level, wages(s, lot)]).toEqual([0, 15]); expect(lowerHouse(s, lot).ok).toBe(false);
  });
  it('draws more people and pays its staff at closing', () => {
    const { s, lot, d } = big(); runner(s, lot); const den = pull(s, lot); d.level = 1; expect(pull(s, lot)).toBeCloseTo(den * HOUSE_LEVELS[1].draw, 5);
    // A float of nothing bags the whole bank up at closing, so the money is counted in both places.
    d.credit = false; d.float = 0; s.state.dirty = 5000; const start = d.bank; s.advance(20); const made = Object.values(d.last).reduce((a, b) => a + b, 0), upkeep = tablesIn(s, lot).reduce((n, f) => n + GAMES[f.kind as GameKind].upkeep, 0);
    expect(d.bank + keptAt(s, lot)).toBeCloseTo(start + made - upkeep - HOUSE_LEVELS[1].wage, 3);
  });
  it('earns back what it costs', () => {
    const run = (level: number) => {
      let n = 0;
      // Ten houses are too few for dice and cards: a change anywhere else in the city deals them other luck.
      for (let i = 0; i < 40; i++) {
        const { s, lot, d } = house(600 + i, ['blackjack', 'slots', 'slots', 'dicetable', 'cardtable'], 20000); runner(s, lot); if (level) { bar(s, lot); d.level = level; }
        // Enough in pocket to pay the manager, and a bank that never has to be topped up.
        for (let day = 0; day < 20; day++) { s.state.dirty = 5000; d.bank = d.float = 20000; nights(s, 1); n += Object.values(d.last).reduce((a, b) => a + b, 0) - wages(s, lot) - tablesIn(s, lot).reduce((u, f) => u + GAMES[f.kind as GameKind].upkeep, 0); }
      }
      return n / 800;
    };
    const den = run(0), casino = run(2); expect(casino).toBeGreaterThan(den + 100); expect((casino - den) * 45).toBeGreaterThan(HOUSE_LEVELS[1].cost + HOUSE_LEVELS[2].cost + FURN.housebar.cost);
  });
});

describe('somebody who owes you', () => {
  it('can settle in more ways the deeper they are in', () => {
    const { s, lot } = house(20, ['slots']), kinds = (debt: number, job: Person['job']) => { s.state.x.gambling.regulars = []; return asksFor(s, debtor(s, lot, job, debt)).map(a => a.kind); };
    expect(kinds(50, 'street')).toEqual(['cash']); expect(kinds(400, 'street')).toContain('goods'); expect(kinds(400, 'street')).not.toContain('crew'); expect(kinds(900, 'street')).toContain('crew');
    expect(kinds(900, 'owner')).toContain('front'); expect(kinds(900, 'owner')).not.toContain('shop'); expect(kinds(2000, 'owner')).toContain('shop');
  });
  it('hands over a business, or leaves town and shuts it', () => {
    let kept = 0, ran = 0;
    for (let i = 0; i < 90; i++) { const { s, lot } = house(400 + i, ['slots']), r = debtor(s, lot, 'owner', 2000), b: Biz = s.bizAt(s.state.people[r.who].lot)!; expect(ask(s, r, 'shop').ok).toBe(true); expect(r.debt).toBe(0); expect(ask(s, r, 'cash').ok).toBe(false); s.advance(24 * 5);
      if (b.faction === 0) { kept++; expect(b.status).toBe('owned'); expect(r.promise).toBeNull(); } else if (!s.state.x.gambling.regulars.includes(r)) ran++; }
    expect(kept).toBeGreaterThan(27); expect(ran).toBeGreaterThan(12);
  });
  it('pays in cash, goods, cars and work', () => {
    const done = new Set<string>();
    for (let i = 0; i < 40 && done.size < 4; i++) for (const k of ['cash', 'goods', 'car', 'crew'] as const) {
      const { s, lot } = house(500 + i, ['slots']), r = debtor(s, lot, 'street', 900), p = s.state.people[r.who], cash = s.state.dirty, crates = s.state.crates.length; denAt(s, lot).open = false; ask(s, r, k); s.advance(24 * 2 + 16); if (!s.state.x.gambling.regulars.includes(r) && !p.crew) continue; done.add(k);
      if (k === 'cash') expect(s.state.dirty).toBeGreaterThan(cash + 400); if (k === 'goods') expect(s.state.crates.length).toBeGreaterThan(crates); if (k === 'car') expect(s.state.x.gambling.cars).toEqual([{ lot, kind: 1 }]); if (k === 'crew') expect(p.crew).toBe('idle');
    }
    expect(done.size).toBe(4);
  });
  it('can be forgiven and lent more, leaned on or thrown out', () => {
    const { s, lot } = house(21, ['slots']), r = debtor(s, lot, 'street', 400), p = s.state.people[r.who]; expect(forgive(s, r).ok).toBe(true); expect([r.debt, r.tier, r.stuck]).toEqual([0, 1, -1]); expect(p.rel).toBeGreaterThan(0);
    r.debt = 900; const rel = p.rel, chance = chanceOf(s, r, 'cash'); expect(lean(s, r).ok).toBe(true); expect(lean(s, r).ok).toBe(false); expect(p.rel).toBeLessThan(rel); expect(chanceOf(s, r, 'cash')).toBeGreaterThan(chance);
    expect(throwOut(s, r).ok).toBe(true); expect(s.state.x.gambling.regulars).toEqual([]); expect(s.state.x.gambling.barred[p.id]).toBeGreaterThan(s.state.day);
  });
});

describe('police raids', () => {
  const raid = (open: boolean) => { const { s, lot, d } = house(30, ['roulette', 'slots']); s.advance(10); s.state.x.gambling.raid = { lot, eta: 1 }; d.open = open; const bank = d.bank; s.advance(1.5); return { s, lot, d, bank }; };
  it('take the bank and the best table, unless the doors are closed', () => {
    const hit = raid(true); expect(hit.d.bank).toBe(0); expect(tablesIn(hit.s, hit.lot).map(f => f.kind)).toEqual(['slots']); expect(whyShut(hit.s, hit.lot)).toBe('Shut down'); expect(hit.s.state.x.gambling.raided).toBe(hit.lot);
    const safe = raid(false); expect(safe.d.bank).toBe(safe.bank); expect(tablesIn(safe.s, safe.lot).length).toBe(2);
  });
  it('come only where there is heat, and rarely where the precinct is paid', () => {
    const { s, lot } = house(31, ['slots']), d = s.district(lot); expect(raidRisk(s, lot)).toBe(0); s.state.heat[d] = 80; const risk = raidRisk(s, lot); expect(risk).toBeGreaterThan(0.1); s.state.bribedUntil[d] = s.now() + 50; expect(raidRisk(s, lot)).toBeLessThan(risk / 2);
  });
});

describe('at the tables', () => {
  it('fits every seat inside its table, in under 1,300 triangles', () => {
    for (const k of GAME_KEYS) {
      const m = new MeshBuilder(); gaming(new Shape(m, 0, 0, 0), k); const n = m.build().index!.count / 3; expect(n, k).toBeLessThan(1300); expect(PLACES[k].players.length, k).toBe(k === 'bookdesk' ? 2 : GAMES[k].seats);
      for (const p of [...PLACES[k].players, ...(PLACES[k].dealer ? [PLACES[k].dealer!] : [])]) { expect(p.x).toBeGreaterThan(0.2); expect(p.x).toBeLessThan(FURN[k].w - 0.2); expect(p.z).toBeGreaterThan(0.2); expect(p.z).toBeLessThan(FURN[k].d - 0.1); }
    }
  });
  it('has everybody already at the tables when the player walks in', () => {
    const g = street(7920), s = g.sim, lot = s.city.home, r = mainRoom(s.city, lot), f = lotFrame(s.city.lots[lotOf(lot)]); s.state.furn = [];
    const t = table(s, lot, 'cardtable', (r.u0 + r.u1) / 2, 3); t.rot = 1; denAt(s, lot).bank = 5000; s.state.day = 2; s.state.hour = 19.5; s.advance(1); const [x, z] = f.at((r.u0 + r.u1) / 2, 5.5), c = f.at(t.u, t.v);
    stand(g, x, placeY(s.city, lot), z); g.player.yaw = Math.atan2(-(c[0] - x), -(c[1] - z)); gamblingPlay.step!(g, 0.5);
    const seated = () => g.crowd.list.filter(a => a.role === 'gambler').length; expect(denAt(s, lot).crowd).toBeGreaterThan(1); expect(seated()).toBe(Math.min(4, denAt(s, lot).crowd));
    // Somebody new does not appear in front of the player.
    g.crowd.list = []; gamblingPlay.step!(g, 0.5); gamblingPlay.step!(g, 0.5); expect(seated()).toBe(0);
  });
  it('seats the people who are playing, sends them home, and brings the police in on the player', () => {
    const g = street(7920), s = g.sim, lot = s.city.home, r = mainRoom(s.city, lot), f = lotFrame(s.city.lots[lotOf(lot)]); s.state.furn = [];
    const t = table(s, lot, 'cardtable', (r.u0 + r.u1) / 2, 3); t.rot = 1; denAt(s, lot).bank = 5000; s.state.day = 2; s.state.hour = 19.5; const [x, z] = f.at((r.u0 + r.u1) / 2, 5.5); stand(g, x, placeY(s.city, lot), z); s.advance(1);
    const who = debtor(s, lot, 'street', 0, { stuck: -1, here: true }).who, play = (n: number) => { for (let i = 0; i < n * 2; i++) gamblingPlay.step!(g, 0.5); }; play(8);
    const at = g.crowd.list.filter(a => a.role === 'gambler'); expect(at.length).toBe(Math.min(4, denAt(s, lot).crowd)); expect(at.length).toBeGreaterThan(1); expect(at.some(a => a.person?.id === who)).toBe(true);
    const c = f.at(t.u, t.v); for (const a of at) { expect(Math.hypot(a.x - c[0], a.z - c[1])).toBeLessThan(1); const d = Math.hypot(a.x - c[0], a.z - c[1]), look = ((c[0] - a.x) * -Math.sin(a.yaw) + (c[1] - a.z) * -Math.cos(a.yaw)) / d; expect(look).toBeGreaterThan(0.95); }
    expect(spotAt(g, t, PLACES.cardtable.players[0]).y).toBe(placeY(s.city, lot));
    s.state.x.gambling.raided = lot; play(1); expect(g.wanted).toBe(2); expect(s.state.x.gambling.raided).toBe(-1);
    denAt(s, lot).open = false; g.player.yaw += Math.PI; g.player.x += 60; play(2); expect(g.crowd.list.some(a => a.role === 'gambler')).toBe(false);
  });
  it('leaves a signed-over car at the kerb until it is driven', () => {
    const g = street(7920), lot = g.city.home, n = g.traffic.cars.length; stand(g, g.player.x, 0.15, g.player.z); g.sim.state.x.gambling.cars.push({ lot, kind: 2 }); gamblingPlay.step!(g, 0.5); gamblingPlay.step!(g, 0.5);
    expect(g.traffic.cars.length).toBe(n + 1); const c = g.traffic.cars[n]; expect(c.open && c.stolen).toBe(true); expect(g.roomAt(c.x, c.z)).toBeNull(); g.lastCar = c; gamblingPlay.step!(g, 0.5); expect(g.sim.state.x.gambling.cars).toEqual([]);
  });
});
