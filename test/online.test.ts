import { describe, expect, it } from 'vitest';
import { crewBars } from '../src/sim/rivals';
import { BIZ, FURN, ONLINE, TRADE_PACE, type FurnKind } from '../src/sim/data';
import { buryNews, buyCoins, cooling, hypeShop, sellClicks, sellCoins, takeGig } from '../src/sim/online';
import { Sim, type Biz, type Furn } from '../src/sim/sim';
import { generateCity, type BizKind } from '../src/world/city';

const NEW: BizKind[] = ['streetwear', 'jewelry', 'chop', 'miner', 'clicks', 'render'];
const own = (s: Sim, kind: BizKind): Biz => { const b = s.state.biz.find(x => s.kind(x) === kind)!; b.status = 'owned'; b.faction = 0; return b; };
const put = (s: Sim, b: Biz, kind: FurnKind, n = 1): Furn[] => Array.from({ length: n }, () => { const f: Furn = { id: s.state.nextId++, kind, lot: b.lot, u: 0, v: 0, rot: 0, load: {}, left: 0, done: 0 }; s.state.furn.push(f); return f; });

describe('newer businesses', () => {
  it('has at least one of each in every city', () => {
    for (let i = 0; i < 40; i++) { const c = generateCity(i * 7919 + 1); for (const k of NEW) expect(c.lots.some(l => l.biz === k), `${i} ${k}`).toBe(true); }
  });
  it('each runs its own trade faster', () => {
    const s = new Sim(3);
    for (const k of NEW) expect(BIZ[k].works).toBeDefined();
    const [press] = put(s, own(s, 'streetwear'), 'press'); s.state.bag.tees = 10; s.state.bag.dtgink = 1; s.load(press);
    expect(press.left).toBeCloseTo(FURN.press.recipe!.hours / TRADE_PACE);
  });
  it('strips stolen cars on your own lift and pays cash at other people\'s shops', () => {
    const s = new Sim(4), b = own(s, 'chop'), [lift] = put(s, b, 'lift'), cash = s.state.dirty;
    for (let i = 0; i < 4; i++) expect(s.chopCar(b).ok).toBe(true);
    expect(s.state.dirty).toBe(cash);
    expect(s.freeLift(b)).toBeUndefined();
    s.advance(4.1); expect(lift.done).toBe(1);
    s.collect(lift, { x: 0, y: 0, z: 0 }); expect(s.carrying('carparts')).toBe(9);
    const other = s.state.biz.find(x => s.kind(x) === 'garage' && x.faction === -1 && !crewBars(s, x))!; s.state.people[other.owner].rel = 25;
    const before = s.state.dirty; expect(s.chopCar(other).ok).toBe(true); expect(s.state.dirty).toBeGreaterThan(before); expect(s.chopCar(other).ok).toBe(false);
  });
  it('mines coin on paid power, slower when the room overheats', () => {
    const run = (n: number, coolers = 0, bank = 1000) => { const s = new Sim(5); s.state.bank = bank; if (!bank) s.state.dirty = 0; const b = s.home(); put(s, b, 'computer', 2); put(s, b, 'rig', n); put(s, b, 'cooler', coolers); s.advance(12); return s; };
    expect(run(2).state.online.coins).toBeCloseTo(2 * ONLINE.coinsPerDay / 2);
    expect(run(2).state.bank).toBeCloseTo(1000 - 16);
    expect(run(8).state.online.coins).toBeCloseTo(run(4).state.online.coins);
    expect(run(8, 1).state.online.coins).toBeCloseTo(run(4).state.online.coins * 2);
    const broke = run(2, 0, 0); expect(broke.state.online.coins).toBe(0); expect(broke.state.online.dark).toBe(true); expect(broke.state.dirty).toBe(0);
    const s = run(4), bank = s.state.bank; expect(sellCoins(s, 1e9).ok).toBe(true); expect(s.state.bank).toBeGreaterThan(bank); expect(s.state.online.coins).toBe(0);
  });
  it('only sells coin for cash at a mine you own, up to a limit', () => {
    const s = new Sim(6); s.state.dirty = 5000; expect(buyCoins(s, 100).ok).toBe(false);
    own(s, 'miner'); expect(buyCoins(s, 9999).ok).toBe(true); expect(s.state.dirty).toBe(5000 - ONLINE.kioskCap); expect(buyCoins(s, 1).ok).toBe(false);
  });
  it('turns SIM cards into clicks to sell, hype a shop or bury news', () => {
    const s = new Sim(7), b = own(s, 'clicks'), [wall] = put(s, b, 'phonewall'); put(s, b, 'computer'); s.state.bag.sims = 12; s.load(wall); s.advance(13);
    expect(s.state.online.clicks).toBe(90); expect(wall.done).toBe(0);
    const foot = s.footfall(b); expect(hypeShop(s, b).ok).toBe(true); expect(s.footfall(b)).toBeCloseTo(foot * ONLINE.hypeBoost); expect(hypeShop(s, b).ok).toBe(false);
    s.state.online.clicks = 1000; s.state.heat[0] = 50; expect(buryNews(s, 0).ok).toBe(true); expect(s.state.heat[0]).toBe(25);
    const cash = s.state.dirty, n = s.state.online.clicks; sellClicks(s, 200); const first = s.state.dirty - cash; sellClicks(s, 200); expect(s.state.dirty - cash - first).toBeLessThan(first); expect(s.state.online.clicks).toBe(n - 400);
  });
  it('pays for renders on time and remembers late ones', () => {
    const s = new Sim(8); s.state.bank = 1000; s.advance(24); const g = s.state.online.gigs[0]; expect(takeGig(s, g.id).ok).toBe(false);
    put(s, s.home(), 'computer').forEach(f => { f.av = true; }); put(s, s.home(), 'netrack'); put(s, s.home(), 'drives', 2); put(s, s.home(), 'node', 4); const bank = s.state.bank; expect(takeGig(s, g.id).ok).toBe(true); s.advance(24 * g.days - 1);
    expect(s.state.online.rep).toBe(1); expect(s.state.bank).toBeGreaterThan(bank + g.pay - 200); expect(cooling(s, s.home().lot).pace).toBe(1);
    const late = s.state.online.gigs.find(x => !x.taken)!; takeGig(s, late.id); s.state.furn = s.state.furn.filter(f => f.kind !== 'node'); s.advance(24 * 6);
    expect(s.state.online.rep).toBe(0); expect(s.state.online.gigs.every(x => !x.taken)).toBe(true);
  });
});
