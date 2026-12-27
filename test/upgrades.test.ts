import { describe, expect, it } from 'vitest';
import { Nail } from '../src/game/upgrades';
import { BIZ, BUILD, FURN, ITEMS, MATERIALS, SIDE, UPGRADES, UPGRADE_KEYS, type FurnKind, type UpgradeId } from '../src/sim/data';
import { evidenceAt } from '../src/sim/feds';
import { SKILL_KEYS, learnSkill, skill } from '../src/sim/skills';
import { batchDone, batchStarted, betterBy, blocked, builtSoFar, callOff, cantHelp, count, deliver, hiddenGoods, hoursLeft, improve, improvement, lendHand, plansFor, quiet, rackWaiting, sideOf, sideRound, site, siteAt, skillFor, slots, startUpgrade, takeWaiting, tearOut } from '../src/sim/upgrades';
import { Sim, type Biz, type Furn, type State } from '../src/sim/sim';

const seeds = [3, 11, 42], at = { x: 0, y: 1, z: 0 };
const start = (seed = 11) => { const s = new Sim(seed); s.state.dirty = 50_000; return { s, home: s.state.biz.find(b => b.lot === s.city.home)! }; };
let made = 90_000;
const put = (s: Sim, lot: number, kind: FurnKind, more: Partial<Furn> = {}) => { const f: Furn = { id: made++, kind, lot, u: 2, v: 2, rot: 0, load: {}, left: 0, done: 0, ...more }; s.state.furn.push(f); return f; };
const own = (s: Sim, kind?: string) => { const b = s.state.biz.find(q => q.owner >= 0 && q.faction === -1 && s.kind(q) !== 'bank' && s.kind(q) !== 'home' && (!kind || s.kind(q) === kind))!; b.faction = 0; b.status = 'owned'; return b; };
const have = (s: Sim, b: Biz, ...ids: UpgradeId[]) => { site(s, b.lot).has.push(...ids); };
const build = (s: Sim, b: Biz, id: UpgradeId) => { expect(startUpgrade(s, b, id).ok, id).toBe(true); for (const k of MATERIALS) b.store[k] += 40; deliver(s, b.lot); s.advance(UPGRADES[id].hours + 0.5); expect(siteAt(s, b.lot)!.has).toContain(id); };

describe('building materials', () => {
  it('are for sale in every city, legal, and too big for a pocket', () => {
    for (const seed of seeds) { const s = new Sim(seed); for (const k of MATERIALS) { expect(ITEMS[k].illegal).toBe(false); expect(ITEMS[k].pocket).toBe(false); expect(s.state.biz.some(b => BIZ[s.kind(b)].sells.includes(k) && (b.stock[k] ?? 0) > 0), `${k} in ${seed}`).toBe(true); } }
  });
  it('are delivered from the hands, then the work takes its hours', () => {
    const { s, home } = start(); expect(startUpgrade(s, home, 'racks').ok).toBe(true); expect(s.state.dirty).toBe(50_000 - UPGRADES.racks.cost); expect(deliver(s, home.lot).ok).toBe(false); expect(builtSoFar(s, home.lot)).toBe(1);
    s.advance(24); expect(siteAt(s, home.lot)!.has).toEqual([]);
    s.state.hand = { item: 'lumber', furn: null, n: 15 }; expect(deliver(s, home.lot).ok).toBe(true); expect(s.carrying('lumber')).toBe(3); s.state.hand = { item: 'pipes', furn: null, n: 4 }; deliver(s, home.lot); expect(s.state.hand).toBeNull();
    expect(hoursLeft(s, home.lot)).toBe(8); s.advance(7); expect(siteAt(s, home.lot)!.has).toEqual([]); s.advance(1.5); expect(siteAt(s, home.lot)!.has).toEqual(['racks']); expect(siteAt(s, home.lot)!.work).toBeNull(); expect(builtSoFar(s, home.lot)).toBe(0);
  });
  it('come off the racks by themselves', () => {
    const { s, home } = start(); startUpgrade(s, home, 'racks'); home.store.lumber = 20; home.store.pipes = 9; s.advance(1.2); expect(home.store.lumber).toBe(8); expect(home.store.pipes).toBe(5); s.advance(10); expect(siteAt(s, home.lot)!.has).toEqual(['racks']);
  });
});

describe('upgrades', () => {
  it('need cash, a place of your own, room, and one job at a time', () => {
    const { s, home } = start(), n = slots(s, home.lot), all = plansFor(s, home).filter(k => k !== 'depot'); expect(n).toBeGreaterThan(1); expect(all).not.toContain('refit');
    startUpgrade(s, home, all[0]); expect(blocked(s, home, all[1])).toMatch(/One job/); callOff(s, home.lot); have(s, home, ...all.slice(0, n)); expect(blocked(s, home, all[n])).toMatch(/No room/); expect(blocked(s, home, 'depot')).toMatch(/other upgrades/);
    expect(tearOut(s, home, all[0]).ok).toBe(true); expect(blocked(s, home, all[n])).toBeNull(); s.state.dirty = 5; expect(blocked(s, home, all[n])).toMatch(/cash/); expect(blocked(s, s.state.biz.find(b => b.faction === -1)!, 'racks')).toMatch(/own/);
  });
  it('can each be built in a shop', () => { for (const id of UPGRADE_KEYS) { const { s } = start(), b = own(s, 'garage'); build(s, b, id); } });
  it('give back the materials when called off, but not the cash', () => {
    const { s, home } = start(); startUpgrade(s, home, 'racks'); s.state.hand = { item: 'lumber', furn: null, n: 10 }; deliver(s, home.lot); const cash = s.state.dirty; expect(callOff(s, home.lot).ok).toBe(true); expect(s.state.dirty).toBe(cash); expect(takeWaiting(s, home.lot, 'lumber', at).ok).toBe(true); expect(s.carrying('lumber')).toBe(10); expect(count(site(s, home.lot).waiting)).toBe(0);
  });
  it('make racks hold more, and will not come out from under a full one', () => {
    const { s, home } = start(); put(s, home.lot, 'shelf'); const empty = s.storeRoom(home); expect(empty).toBeGreaterThan(0); have(s, home, 'racks'); expect(s.storeRoom(home)).toBe(Math.floor(empty * BUILD.racks)); home.store.weed = empty + 1; expect(tearOut(s, home, 'racks').ok).toBe(false); expect(site(s, home.lot).has).toEqual(['racks']);
  });
  it('speed machines up, and make batches bigger without losing the odd halves', () => {
    const run = (...ids: UpgradeId[]) => { const { s, home } = start(); have(s, home, ...ids); const f = put(s, home.lot, 'still', { left: 10 }); s.advance(2); return 10 - f.left; }; expect(run('wiring') / run()).toBeCloseTo(BUILD.pace, 2);
    const { s, home } = start(), f = put(s, home.lot, 'laminator'), out = count(FURN.laminator.recipe!.out); have(s, home, 'line'); for (let i = 0; i < 40; i++) batchDone(s, f); expect((f.extra ?? 0) + (f.part ?? 0)).toBeCloseTo(40 * out * BUILD.more, 5); expect(betterBy(s, put(s, home.lot, 'still', { better: true }))).toBeCloseTo(1.35);
  });
  it('save a tenth of the supplies', () => {
    const { s, home } = start(), f = put(s, home.lot, 'mashbarrel'), need = FURN.mashbarrel.recipe!.needs.sugar!; have(s, home, 'filters'); for (let i = 0; i < 20; i++) batchStarted(s, f); expect(f.load.sugar).toBe(Math.floor(20 * need * BUILD.saves + 1e-9));
  });
  it('keep the best goods out of sight of agents and raiders', () => {
    const { s } = start(), b = own(s); b.store.weed = 30; b.store.gold = 25; b.store.snacks = 50; expect(evidenceAt(s, b).goods).toBe(55); have(s, b, 'hidden'); expect(hiddenGoods(s, b)).toEqual({ gold: 25, weed: 15 }); expect(evidenceAt(s, b).goods).toBe(15);
    s.state.raid = { biz: b.lot, gang: 1, eta: 0, active: false } as State['raid']; s.resolveRaid(false); expect([b.store.gold, b.store.weed, b.store.snacks]).toEqual([25, 15, 0]);
  });
  it('make walls quiet and shops pay and launder more', () => {
    const { s } = start(), b = own(s), wash = s.washRoom(b); expect(quiet(s, b.lot)).toBe(1); have(s, b, 'walls', 'refit', 'office'); expect(quiet(s, b.lot)).toBe(BUILD.quiet); expect(s.bend('income', undefined, b.lot)).toBeCloseTo(BUILD.refit); expect(s.washRoom(b)).toBeCloseTo(wash * BUILD.office); expect(s.bend('income', undefined, s.city.home)).toBeCloseTo(1);
  });
  it('turn a place into a depot with no machines', () => {
    const { s, home } = start(); s.state.furn = s.state.furn.filter(f => f.lot !== home.lot); const f = put(s, home.lot, 'still'); expect(blocked(s, home, 'depot')).toMatch(/machines/); s.state.furn = s.state.furn.filter(q => q !== f); put(s, home.lot, 'shelf', { u: 0.6, v: 0.4 }); const room = s.storeRoom(home); build(s, home, 'depot'); expect(s.storeRoom(home) + count(home.store)).toBe(room * BUILD.depot);
    let free = 0; for (let u = 1; u < 8; u += 0.5) for (let v = 1; v < 8; v += 0.5) { expect(s.fits(home.lot, 'still', u, v, 0)).toBe(false); if (s.fits(home.lot, 'shelf', u, v, 0)) free++; } expect(free).toBeGreaterThan(0); expect(blocked(s, home, 'racks')).toMatch(/depot/);
  });
});

describe('improved machines', () => {
  it('need the skill, which every machine that makes something has', () => {
    for (const k of Object.keys(FURN) as FurnKind[]) if (FURN[k].recipe || FURN[k].runs) expect(skillFor(k), k).not.toBeNull();
    const { s, home } = start(), f = put(s, home.lot, 'still'); expect(improve(s, f).text).toMatch(/know/); learnSkill(s, 'still', s.state.people[0]); expect(improve(s, f).ok).toBe(true); expect(s.unplace(f.id).ok).toBe(false);
    for (const k of MATERIALS) home.store[k] = 40; deliver(s, home.lot); s.advance(BUILD.hours + 0.5); expect(f.better).toBe(true); expect(improve(s, f).ok).toBe(false); expect(count(improvement('still').needs)).toBeGreaterThan(0);
  });
  it('stay improved when boxed up and moved', () => {
    const { s, home } = start(); s.state.furn = s.state.furn.filter(f => f.lot !== home.lot); const f = put(s, home.lot, 'still', { better: true }); expect(s.unplace(f.id).ok).toBe(true); expect(s.drop(at)!).toBeDefined(); const c = s.state.crates.at(-1)!; expect(c.better).toBe(true); s.pickUp(c.id);
    let done = false; for (let u = 1; u < 8 && !done; u += 0.5) for (let v = 1; v < 8 && !done; v += 0.5) done = s.place(home.lot, u, v, 0).ok; expect(done).toBe(true); expect(s.state.furn.at(-1)!.better).toBe(true);
  });
  it('that are lost while being rebuilt end the job', () => {
    const { s, home } = start(), f = put(s, home.lot, 'still'); learnSkill(s, 'still', s.state.people[0]); improve(s, f); for (const k of MATERIALS) home.store[k] = 40; deliver(s, home.lot); s.state.furn = s.state.furn.filter(q => q !== f); s.advance(1); expect(site(s, home.lot).work).toBeNull(); expect(site(s, home.lot).waiting).toEqual(improvement('still').needs);
  });
  it('name only skills that exist', () => { for (const id of SKILL_KEYS) expect(skill(id).from.length).toBeGreaterThan(0); });
});

describe('side goods', () => {
  it('come only from shops of your own, the same line every time, and stop when nobody clears them', () => {
    const { s } = start(), b = own(s, 'garage'), other = s.state.biz.find(q => q.faction === -1 && SIDE[s.kind(q)])!, l = sideOf(s, b)!; expect(sideOf(new Sim(11), b)).toEqual(l);
    s.advance(24 * (l.days + 1.1)); expect(site(s, b.lot).waiting).toEqual(sideRound(s, b)); s.advance(24 * l.days * 4); expect(count(site(s, b.lot).waiting)).toBe(count(l.goods) * BUILD.waits); expect(siteAt(s, other.lot)).toBeUndefined();
    const k = Object.keys(l.goods)[0] as 'pipes'; while (site(s, b.lot).waiting[k]) { expect(takeWaiting(s, b.lot, k, at).ok).toBe(true); s.state.hand = null; } expect(site(s, b.lot).rounds).toBe(0); b.closedUntil = 0; for (let h = 0; h < 24 * l.days; h++) { s.state.raid = null; s.advance(1); } expect(count(site(s, b.lot).waiting)).toBe(count(l.goods));
  });
  it('go onto a rack with room, but never fill it', () => {
    const { s } = start(), b = own(s, 'garage'), n = count(sideOf(s, b)!.goods); put(s, b.lot, 'shelf'); for (let d = 0; d < 25; d++) { s.state.hostility.fill(0); s.state.raid = null; s.advance(24); } const on = count(b.store); expect(on).toBeGreaterThanOrEqual(n); expect(on).toBeLessThanOrEqual(n * (BUILD.waits + 1)); expect(s.storeRoom(b)).toBeGreaterThan(0); expect(rackWaiting(s, b).ok).toBe(true); expect(count(site(s, b.lot).waiting)).toBe(0);
  });
  it('grow with the stockroom', () => { const { s } = start(), b = own(s, 'garage'), n = count(sideRound(s, b)); have(s, b, 'stock'); expect(count(sideRound(s, b))).toBeGreaterThan(n); });
});

describe('saves', () => {
  it('from before upgrades still load, and new ones carry the work', () => {
    const { s } = start(), old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x as Partial<State['x']>).upgrades; for (const b of old.biz) for (const k of MATERIALS) { delete (b.store as Partial<typeof b.store>)[k]; delete b.stock[k]; }
    const t = new Sim(old); t.advance(60); expect(t.state.x.upgrades.sites).toBeDefined(); expect(t.state.biz.some(b => (b.stock.lumber ?? 0) > 0)).toBe(true); expect(t.state.biz.every(b => b.store.lumber === 0 || b.faction === 0)).toBe(true);
    const home = t.state.biz.find(b => b.lot === t.city.home)!; t.state.dirty = 9000; startUpgrade(t, home, 'racks'); const u = new Sim(JSON.parse(JSON.stringify(t.snapshot()))); expect(siteAt(u, home.lot)!.work!.need).toEqual(UPGRADES.racks.needs);
  });
});

describe('hammering', () => {
  const DT = 1 / 60, rand = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const careful = (j: Nail) => { for (let t = 0; !j.done && t < 60; t += DT) { j.press(Math.abs(j.swing) < j.half * 0.8); j.step(DT); } return j.score; };
  const mash = (j: Nail) => { for (let t = 0, i = 0; !j.done && t < 60; t += DT) { j.press(i++ % 16 < 4); j.step(DT); } return j.score; };
  it('rewards timing, and mashing hardly helps', () => { for (let i = 1; i < 12; i++) { expect(careful(new Nail(1, rand(i * 99)))).toBeGreaterThan(0.85); expect(mash(new Nail(1, rand(i * 99)))).toBeLessThan(0.55); expect(careful(new Nail(0.6, rand(i * 77)))).toBeGreaterThan(0.7); } });
  it('ends by itself, and saves hours a few times for each job', () => {
    const j = new Nail(1, rand(5)); for (let t = 0; t < 45; t += DT) j.step(DT); expect(j.done).toBe(true); expect(j.score).toBe(0);
    const { s, home } = start(); startUpgrade(s, home, 'racks'); expect(cantHelp(s, home.lot)).toMatch(/needs/); for (const k of MATERIALS) home.store[k] = 40; deliver(s, home.lot);
    expect(lendHand(s, home.lot, 1).ok).toBe(true); expect(hoursLeft(s, home.lot)).toBe(7); expect(lendHand(s, home.lot, 1).ok).toBe(false); s.advance(BUILD.rest + 0.1); expect(lendHand(s, home.lot, 1).ok).toBe(true); s.advance(BUILD.rest + 0.1); if (siteAt(s, home.lot)!.work) { lendHand(s, home.lot, 1); s.advance(0.5); } expect(siteAt(s, home.lot)!.has).toEqual(['racks']);
  });
});
