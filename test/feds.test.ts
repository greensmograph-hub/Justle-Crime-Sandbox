import { describe, expect, it } from 'vitest';
import { fedsPlay, isAgent, officeOpened } from '../src/game/feds';
import { FEDS } from '../src/sim/data';
import { accuse, burnFile, conductSearch, evidence, evidenceAt, feds, fieldOffice, payLawyer, stageOf } from '../src/sim/feds';
import { denAt } from '../src/sim/gambling';
import { Sim } from '../src/sim/sim';
import { lotOf, lotPoint } from '../src/world/city';
import { unitOf } from '../src/world/interior';
import { put, street } from './street';

const at = (file: number) => { const s = new Sim(23), f = s.state.x.feds; f.file = file; f.known = true; f.told = stageOf(s); return s; };
const days = (s: Sim, n: number) => { for (let i = 0; i < n; i++) { s.state.day++; feds.day(s); } };
describe('the federal case', () => {
  it('leaves a small operation alone', () => { const s = new Sim(23); days(s, 40); expect(s.state.x.feds.file).toBe(0); expect(s.state.x.feds.known).toBe(false); });
  it('grows with big crimes, step by step, and tells the player', () => {
    const s = new Sim(23), seen: number[] = []; for (let i = 0; i < 4; i++) { evidence(s, 'robbery', `Job ${i}`); seen.push(stageOf(s)); } expect(seen).toEqual([1, 2, 3, 4]); expect(s.state.x.feds.indicted).toBe(true); expect(s.feed.length).toBeGreaterThanOrEqual(4); expect(s.depositCap()).toBe(500);
  });
  it('fades when the player lies low', () => { const s = at(60); s.state.dirty = 0; s.state.x.feds.last = -99; days(s, 25); expect(stageOf(s)).toBeLessThan(2); });
  it('comes quickly for Brick and Sparkle, and not for weed', () => {
    const sold = (k: 'weed' | 'brick' | 'sparkle') => { const s = new Sim(23), b = s.state.biz.find(x => x.owner >= 0 && s.state.people[x.owner].rel === 20)!; for (let i = 0; i < 6; i++) { s.state.bag[k] = 8; b.demand[k] = 8; expect(s.sell(b, k).ok).toBe(true); } return s.state.x.feds; };
    expect(sold('weed').file).toBeLessThan(1); expect(sold('weed').known).toBe(false);
    for (const [k, least] of [['brick', 10], ['sparkle', 5]] as const) { const f = sold(k); expect(f.file).toBeGreaterThan(least); expect(f.known).toBe(true); expect(f.proof).toHaveLength(1); }
  });
  it('ends in warrants when nothing changes, and warns before one is used', () => {
    const s = at(95); let warned = 0; for (let i = 0; i < 40 && !warned; i++) { s.state.x.feds.file = 95; s.state.day++; feds.day(s); if (s.state.x.feds.search) warned = s.state.x.feds.search.eta; } expect(warned).toBe(FEDS.notice); feds.flow(s, FEDS.notice + 1); expect(s.state.x.feds.search).toBeNull(); expect(s.state.x.feds.searched.n).toBe(1);
  });
  it('seizes what it finds, and is set back by an empty room', () => {
    const s = at(80), home = s.bizAt(s.city.home)!; home.store.weed = 12; expect(evidenceAt(s, home).goods).toBe(12); s.state.x.feds.search = { lot: home.lot, eta: 0 }; conductSearch(s); expect(home.store.weed).toBe(0); const after = s.state.x.feds.file; expect(after).toBeGreaterThan(80);
    s.state.x.feds.search = { lot: home.lot, eta: 0 }; conductSearch(s); expect(s.state.x.feds.file).toBe(after - FEDS.clean);
  });
  it('takes tables and the bank from an open gambling house, and nothing from a closed one', () => {
    const s = at(80), home = s.bizAt(s.city.home)!, lot = home.lot; home.store = { ...home.store, weed: 0 }; s.state.furn = [{ id: 9001, kind: 'roulette', lot, u: 3, v: 3, rot: 0, load: {}, left: 0, done: 0 }]; s.state.crates = [];
    const den = denAt(s, lot); den.bank = 2000; den.open = false; expect(evidenceAt(s, home).machines).toHaveLength(0);
    den.open = true; s.state.x.feds.search = { lot, eta: 0 }; conductSearch(s); expect(s.state.furn).toHaveLength(0); expect(den.bank).toBe(0); expect(den.shutUntil).toBeGreaterThan(s.now());
  });
  it('can be fought: the informant, the lawyer and the file itself', () => {
    const s = at(60), f = s.state.x.feds, [a, b] = s.state.people; f.rat = a.id; f.hint = true; expect(accuse(s, b).ok).toBe(false); expect(f.rat).toBe(a.id); expect(accuse(s, a).ok).toBe(true); expect(f.rat).toBe(-1); expect(f.file).toBe(60 - FEDS.caught);
    expect(payLawyer(s).ok).toBe(false); s.state.bank = 9000; expect(payLawyer(s).ok).toBe(true); expect(payLawyer(s).ok).toBe(false);
    f.indicted = true; f.file = 100; s.state.hand = { item: 'file', furn: null, n: 1 }; expect(burnFile(s).ok).toBe(true); expect(f.indicted).toBe(false); expect(f.file).toBe(100 - FEDS.file.off); expect(s.state.hand).toBeNull(); expect(f.stolen).toBeGreaterThan(s.state.day);
  });
  it('costs more when they catch the player, and then starts over lower', () => { const s = at(100); s.state.x.feds.indicted = true; s.state.bank = 10000; expect(s.busted()).toContain('federal charges'); expect(s.state.bank).toBe(7000); expect(s.state.x.feds.indicted).toBe(false); expect(s.state.x.feds.file).toBeLessThanOrEqual(FEDS.after + 1); });
  it('has an office downtown in every city that is never for sale', () => { for (let i = 1; i <= 25; i++) { const s = new Sim(i), id = fieldOffice(s); expect(unitOf(s.city, id)?.kind, `seed ${i}`).toBe('office'); s.state.bank = 1e6; expect(s.buyFlat(id).ok).toBe(false); } });
});
describe('agents in the street', () => {
  const g = street(23), f = g.sim.state.x.feds, home = g.city.home;
  it('sit outside the place they watch, and photograph what is carried past them', () => {
    f.file = 30; f.known = true; f.watch = home; const q = lotPoint(g.city.lots[home], -1.5); put(g, q.x, 0.15, q.z); fedsPlay.step!(g, 0.6); const two = g.crowd.list.filter(isAgent); expect(two).toHaveLength(2);
    Object.assign(g.player, { x: two[0].x + 1.5, z: two[0].z }); g.walls.resolve(g.player, 0.35, 0.15); g.sim.state.hand = { item: 'weed', furn: null, n: 10 }; const was = f.file; for (let i = 0; i < 20; i++) fedsPlay.step!(g, 0.1); expect(f.file).toBe(was + FEDS.photo); for (let i = 0; i < 20; i++) fedsPlay.step!(g, 0.1); expect(f.file).toBe(was + FEDS.photo); g.sim.state.hand = null;
  });
  it('come for a player with a warrant', () => { f.indicted = true; f.watch = -1; for (let i = 0; i < 90; i++) fedsPlay.step!(g, 0.5); expect(g.wanted).toBe(2); expect(g.crowd.list.filter(a => isAgent(a) && a.mode === 'fight').length).toBe(3); f.indicted = false; g.wanted = 0; });
  it('keep one file in the office, on the floor where it can be reached', () => {
    const id = fieldOffice(g.sim), p = lotPoint(g.city.lots[lotOf(id)], 5); put(g, p.x, 0.15, p.z); officeOpened(g); officeOpened(g); expect(g.sim.state.crates.filter(c => c.item === 'file')).toHaveLength(1);
  });
});
