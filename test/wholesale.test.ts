import { describe, expect, it } from 'vitest';
import { isLocked } from '../src/game/locks';
import { wholesalePlay } from '../src/game/wholesale';
import { wholesaleScreen } from '../src/ui/wholesale';
import { BIZ, ITEMS, TRUST_TO_DEAL, type Item } from '../src/sim/data';
import { is } from '../src/sim/persona';
import { isHideout } from '../src/sim/rivals';
import { Sim, type Biz, type Person, type State } from '../src/sim/sim';
import { HOUSES, WHOLESALE, askWord, buyCrate, canAsk, comeClean, holdUp, keeperOf, shutTo, soldTo, stanceOf, supplierOf, voucherOf, wholesaleAt, wholesalePrice, type Stance } from '../src/sim/wholesale';
import { lotFrame, lotOf } from '../src/world/city';
import { mainRoom, placeY, unitOf } from '../src/world/interior';
import { put, street } from './street';

const SEEDS = Array.from({ length: 20 }, (_, i) => i * 7919 + 1), HERE = { x: 0, y: 0, z: 0 };
const maker = (s: Sim) => s.state.biz.find(b => s.uses(b).length && b.faction === -1 && !s.state.biz.some(o => o !== b && o.owner === b.owner))!;
/** A shopkeeper of the wanted temper who has put in a word, from whichever city has one. */
function vouched(fits: (p: Person) => boolean) {
  for (let seed = 7; seed < 500; seed++) {
    const s = new Sim(seed), b = maker(s), p = b && s.state.people[b.owner]; if (!p || !fits(p)) continue;
    p.rel = TRUST_TO_DEAL + 40; p.links = []; expect(askWord(s, p, b).ok).toBe(true); s.state.dirty = 1e5; return { s, b, p };
  }
  throw new Error('nobody like that');
}
const takes = (stance: Stance) => (p: Person) => stanceOf(p) === stance && !is(p, 'grudge');
const sold = (s: Sim, b: Biz) => soldTo(s, b, 500);

describe('wholesalers', () => {
  it('leave the Order page working in a new game, where some shops have nobody behind the counter', () => {
    const s = new Sim(4);
    expect(() => wholesaleScreen.page!.Order!({ sim: s, city: s.city } as never, {} as never)).not.toThrow();
  });
  it('carry everything the shops that make things use', () => {
    for (const spec of Object.values(BIZ)) for (const k of spec.uses ?? []) expect(supplierOf(k as Item), k).toBeGreaterThanOrEqual(0);
  });
  it('have a room and a person of their own in every city', () => {
    for (const seed of SEEDS) {
      const s = new Sim(seed), x = s.state.x.wholesale;
      expect(x.rooms[0], `${seed}`).not.toBe(x.rooms[1]);
      HOUSES.forEach((_, i) => { const place = x.rooms[i]; expect(['warehouse', 'office'], `${seed}`).toContain(unitOf(s.city, place)!.kind); expect(wholesaleAt(s, place)).toBe(i); expect(isHideout(s, place)).toBe(true); expect(keeperOf(s, i).lot).toBe(lotOf(place)); expect(s.bizAt(place)).toBeUndefined(); });
    }
  }, 60000);
  it('keep their places in a save, and are added to an older one', () => {
    const s = new Sim(7); keeperOf(s, 0); const old = JSON.parse(JSON.stringify(s.snapshot())) as State;
    expect(new Sim(JSON.parse(JSON.stringify(old))).state.x.wholesale).toEqual(s.state.x.wholesale);
    const ids = old.x.wholesale.who; old.people = old.people.filter(p => !ids.includes(p.id)); for (const p of old.people) p.links = p.links.filter(l => !ids.includes(l.id)); delete (old.x as Partial<State['x']>).wholesale;
    expect(new Sim(old).state.x.wholesale.rooms).toEqual(s.state.x.wholesale.rooms);
  });
  it('sell only to a shop owner or on a good word', () => {
    const s = new Sim(7); s.state.dirty = 1e5; const k = HOUSES[0].goods[0];
    expect(shutTo(s)).toMatch(/Trade only/); expect(buyCrate(s, 0, k, HERE).ok).toBe(false);
    const b = maker(s), p = s.state.people[b.owner]; expect(canAsk(s, p, b)).toBe(false); p.rel = TRUST_TO_DEAL; expect(canAsk(s, p, b)).toBe(true); askWord(s, p, b);
    expect(shutTo(s)).toBe(''); expect(wholesalePrice(s, 0, k)).toBeLessThan(ITEMS[k].price);
    for (let i = 0; i < WHOLESALE.crates; i++) expect(buyCrate(s, 0, k, HERE).ok).toBe(true);
    expect(buyCrate(s, 0, k, HERE).ok).toBe(false); expect(s.state.dirty).toBe(1e5 - WHOLESALE.crates * ITEMS[k].crate * wholesalePrice(s, 0, k));
  });
  it('a loyal owner minds being cut out, and will not agree to it', () => {
    const { s, b, p } = vouched(takes('loyal')); const rel = p.rel;
    sold(s, b); expect(p.rel).toBeLessThan(rel - 10); const after = p.rel; sold(s, b); expect(p.rel).toBe(after); expect(voucherOf(s)).toBe(p);
    const told = vouched(takes('loyal')); comeClean(told.s); expect(told.s.state.x.wholesale.deal).toBe('refused'); sold(told.s, told.b); expect(voucherOf(told.s)).toBeUndefined(); expect(shutTo(told.s)).toMatch(/Not you/);
  });
  it('a greedy one takes a share and a generous one does not care, if told first', () => {
    const a = vouched(takes('share')), rel = a.p.rel; comeClean(a.s); sold(a.s, a.b); expect(a.s.state.dirty).toBe(1e5 - 100); expect(a.p.rel).toBe(rel);
    const c = vouched(takes('free')); comeClean(c.s); const was = c.p.rel; sold(c.s, c.b); expect(c.s.state.dirty).toBe(1e5); expect(c.p.rel).toBe(was);
    const hidden = vouched(takes('share')), before = hidden.p.rel; sold(hidden.s, hidden.b); expect(hidden.p.rel).toBeLessThan(before); expect(hidden.s.state.dirty).toBe(1e5 - 100);
  });
  it('a grudge gets the player shut out', () => {
    const { s, b } = vouched(p => is(p, 'grudge')); sold(s, b); expect(voucherOf(s)).toBeUndefined(); expect(shutTo(s)).toMatch(/Not you/);
  });
  it('stop delivering after a hold-up, and shops pay more meanwhile', () => {
    const s = new Sim(7), b = maker(s), k = s.uses(b)[0], i = supplierOf(k);
    expect(holdUp(s, i, HERE).ok).toBe(false);
    s.state.weapons.bat = true; const usual = s.price(b, k);
    expect(holdUp(s, i, HERE).ok).toBe(true); expect(holdUp(s, i, HERE).ok).toBe(false); expect(s.price(b, k)).toBeGreaterThan(usual); expect(shutTo(s)).toMatch(/Not you/);
  });
  it('are run by somebody who is there indoors, with the door open at night', () => {
    for (const seed of [19, 20, 21, 22]) HOUSES.forEach((_, i) => {
      const g = street(seed), place = g.sim.state.x.wholesale.rooms[i], r = mainRoom(g.city, place), [x, z] = lotFrame(g.city.lots[lotOf(place)]).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2);
      put(g, x, placeY(g.city, place), z); wholesalePlay.step!(g, 1);
      const there = g.crowd.list.filter(o => o.person === keeperOf(g.sim, i)); expect(there.length, `${seed} ${i}`).toBe(1); expect(there[0].place).toBe(place);
      g.sim.state.hour = 3; expect([...g.doors.all.values()].filter(d => d.lock?.kind === 'unit' && d.lock.place === place).some(d => isLocked(g, d))).toBe(false);
    });
  }, 60000);
});
