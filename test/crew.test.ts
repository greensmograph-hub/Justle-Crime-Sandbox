import { GRADED } from '../src/sim/grade';
import { describe, expect, it } from 'vitest';
import { crewPlay, seatCrew } from '../src/game/crew';
import { CREW, POSTS, arrest, away, bail, bailCost, callDoctor, captainFor, fought, kinOf, learn, memberOf, missing, nextLevel, plight, promote, supportFamily, teach, wound } from '../src/sim/crew';
import { canPush, errandOf, sendCrew } from '../src/sim/fronts';
import { managerOf } from '../src/sim/gambling';
import { signHotel, tastesOf } from '../src/sim/hotels';
import { helpers } from '../src/sim/missions';
import { is } from '../src/sim/persona';
import { Sim, type Person, type Role } from '../src/sim/sim';
import { lotPoint } from '../src/world/city';
import { pass, put, street } from './street';

const plain = (s: Sim) => s.state.people.filter(p => p.job === 'street' && !p.crew && !is(p, 'grafter') && !is(p, 'idler'));
const hire = (s: Sim, role: Role = 'guard', p = plain(s)[0]): Person => { p.crew = role; p.post = s.city.home; return p; };
const start = (seed = 11) => { const s = new Sim(seed); s.state.dirty = 20000; return s; };
const raise = (s: Sim, p: Person, level: number) => { while (memberOf(s, p).level < level) learn(s, p, 10); };
/** Kills somebody, however lucky they are. */
const kill = (s: Sim, p: Person) => { for (let i = 0; i < 200 && p.job !== 'gone'; i++) wound(s, p, 100, 'in a test'); expect(p.job).toBe('gone'); };

describe('learning', () => {
  it('takes more for every level, and gives a skill to choose each time', () => {
    const s = start(), p = hire(s); expect(nextLevel(1)).toBe(40); expect(nextLevel(3)).toBe(90); learn(s, p, 39); expect(memberOf(s, p).level).toBe(1); learn(s, p, 1); expect(memberOf(s, p)).toMatchObject({ level: 2, points: 1 });
    expect(teach(s, p, 'tough').ok).toBe(true); expect(teach(s, p, 'tough').ok).toBe(false); raise(s, p, CREW.top); learn(s, p, 9999); expect(memberOf(s, p).level).toBe(CREW.top); expect(memberOf(s, p).points).toBe(CREW.top - 2);
    teach(s, p, 'tough'); teach(s, p, 'tough'); expect(teach(s, p, 'tough').ok).toBe(false);
  });
  it('makes skills count', () => {
    const s = start(), p = hire(s, 'runner'), was = { work: s.bend('work', p), fight: s.bend('fight', p), heat: s.bend('heat', p) }; raise(s, p, 5);
    teach(s, p, 'quick'); teach(s, p, 'tough'); teach(s, p, 'careful'); expect(s.bend('work', p)).toBeGreaterThan(was.work); expect(s.bend('fight', p)).toBeGreaterThan(was.fight); expect(s.bend('heat', p)).toBeLessThan(was.heat);
    const pay = s.wage(p); teach(s, p, 'solid'); expect(s.wage(p)).toBeLessThan(pay);
  });
  it('comes from real work: a runner who sells learns', () => {
    const s = start(), p = hire(s, 'runner'); s.home().store.weed = 60; for (const b of s.state.biz) if (b.owner >= 0) s.state.people[b.owner].rel = 40; s.state.heat.fill(0); s.advance(5); expect(memberOf(s, p).deeds.sales).toBeGreaterThan(1); expect(memberOf(s, p).xp).toBeGreaterThan(0);
  });
});
describe('getting hurt', () => {
  it('stops somebody working until they heal, faster with a doctor', () => {
    const s = start(), p = hire(s, 'manager'); expect(managerOf(s, p.post)).toBe(p); wound(s, p, 80, 'in a test'); expect(away(s, p)).toBe(true); expect(managerOf(s, p.post)).toBeUndefined(); expect(plight(s, p)).toContain('hurt');
    const half = s.wage(p); s.advance(3); const slow = memberOf(s, p).health - 20; expect(callDoctor(s, p).ok).toBe(true); s.advance(3); expect(memberOf(s, p).health - 20 - slow).toBeGreaterThan(slow * 2); s.advance(12); expect(away(s, p)).toBe(false); expect(s.wage(p)).toBeGreaterThan(half);
  });
  it('can kill, for good: they leave the city, and their family remembers', () => {
    const s = start(), p = hire(s, 'guard', plain(s).find(q => q.links.some(l => l.good && s.state.people[l.id].family === q.family))), kin = s.state.people[p.links.find(l => s.state.people[l.id].family === p.family)!.id], rel = kin.rel; s.state.x.feds.rat = p.id;
    kill(s, p); expect(kin.rel).toBeLessThan(rel); expect(s.crew()).not.toContain(p); expect(p.links).toHaveLength(0); expect(s.state.people.some(q => q.links.some(l => l.id === p.id))).toBe(false); expect(s.state.x.feds.rat).toBe(-1);
    const l = s.state.x.crew.lost[0], low = kin.rel; expect(kinOf(s, l)).toContain(kin); expect(supportFamily(s, l).ok).toBe(true); expect(supportFamily(s, l).ok).toBe(false); expect(kin.rel).toBeGreaterThan(low);
    s.state.dirty = 1e6; s.advance(24 * 12); expect(l.support).toBe(0); expect(s.recruit(p).ok).toBe(false); const again = new Sim(JSON.parse(JSON.stringify(s.snapshot()))); again.advance(48); expect(again.state.people[p.id].job).toBe('gone'); expect(again.crew()).toHaveLength(0);
  });
  it('makes a lost raid far more dangerous than one that is beaten back', () => {
    let won = 0, lost = 0, dead = 0; const s = start();
    for (const p of plain(s).slice(0, 60)) { hire(s, 'guard', p); fought(s, [p], true, 'home'); won += memberOf(s, p).health; }
    for (const p of plain(s).slice(0, 60)) { hire(s, 'guard', p); fought(s, [p], false, 'home'); if (p.crew) lost += memberOf(s, p).health; else dead++; }
    expect(won / 60).toBeGreaterThan(65); expect(lost / 60).toBeLessThan(55); expect(dead).toBeGreaterThan(0); expect(dead).toBeLessThan(12);
  });
});
describe('jail', () => {
  it('ends with bail or with time, longer for old customers', () => {
    const s = start(), p = hire(s, 'runner'); arrest(s, p); expect(plight(s, p)).toContain('jail'); const first = bailCost(s, p), cash = s.state.dirty; expect(bail(s, p).ok).toBe(true); expect(s.state.dirty).toBe(cash - first); expect(away(s, p)).toBe(false); expect(bail(s, p).ok).toBe(false);
    arrest(s, p); expect(bailCost(s, p)).toBeGreaterThan(first); expect(memberOf(s, p).jail - s.now()).toBe(CREW.term + CREW.again); const rel = p.rel; s.advance(CREW.term + CREW.again + 1); expect(away(s, p)).toBe(false); expect(p.rel).toBeLessThan(rel);
  });
});
describe('people who are hurt or in jail', () => {
  it('stay out of missions, hotel orders and errands until they are back', () => {
    const s = start(20), desk = s.state.x.missions.hotels[0], [a, b] = plain(s).filter(p => !s.state.x.missions.hotels.some(h => h.who === p.id)), guard = hire(s, 'guard', a), runner = hire(s, 'runner', b), item = tastesOf(s, desk)[0];
    expect(helpers(s, s.city.home)).toContain(guard); arrest(s, guard); expect(helpers(s, s.city.home)).not.toContain(guard);
    s.state.people[desk.who].rel = 20; signHotel(s, desk, item); desk.deal!.runners = true; s.home().store[item] = 20; arrest(s, runner); s.state.heat.fill(0); s.advance(2); expect(desk.deal!.got).toBe(0);
    bail(s, runner); const sales = memberOf(s, runner).deeds.sales ?? 0; s.advance(2); expect(desk.deal!.got).toBeGreaterThan(0); expect(memberOf(s, runner).deeds.sales).toBeGreaterThan(sales);
    const shop = s.state.biz.find(q => { if (q.owner < 0) return false; s.state.x.fronts.refused[q.lot] = { day: -1, pushed: 0 }; return canPush(s, q); })!; expect(sendCrew(s, guard, shop).ok).toBe(false); expect(errandOf(s, guard)).toBeUndefined(); bail(s, guard); expect(sendCrew(s, guard, shop).ok).toBe(true);
  });
});
describe('captains', () => {
  it('need the level and the right past, and there is one for each post', () => {
    const s = start(), [a, b] = plain(s); hire(s, 'guard', a); hire(s, 'guard', b); expect(promote(s, a, 'enforcer').ok).toBe(false); raise(s, a, CREW.captain); expect(missing(s, a, 'enforcer')).toContain('0 so far'); expect(promote(s, a, 'enforcer').ok).toBe(false);
    learn(s, a, 1, 'fights'); learn(s, a, 1, 'fights'); const cap = s.crewCap(), fight = s.bend('fight', b); expect(promote(s, a, 'enforcer').ok).toBe(true); expect(s.bend('fight', b)).toBeCloseTo(fight * POSTS.enforcer.all.fight!); expect(s.crewCap()).toBe(cap + 1);
    raise(s, b, CREW.captain); learn(s, b, 1, 'fights'); learn(s, b, 1, 'fights'); expect(promote(s, b, 'enforcer').ok).toBe(false); expect(promote(s, a, 'veteran').ok).toBe(false);
    // Their levels make a guard hit harder too.
    const own = fight * (1 + GRADED.guard!.hit * (CREW.captain - 1));
    arrest(s, a); expect(captainFor(s, 'enforcer')).toBeUndefined(); expect(s.bend('fight', b)).toBeCloseTo(own); bail(s, a); expect(captainFor(s, 'enforcer')).toBe(a); s.dismiss(a); expect(s.bend('fight', b)).toBeCloseTo(own);
  });
});
describe('in the street', () => {
  const g = street(11), s = g.sim, at = lotPoint(g.city.lots[g.city.home], 3), p = hire(s, 'operator');
  it('shows crew at their post, on their feet and out of the way of the furniture', () => {
    put(g, at.x, 0.15, at.z); seatCrew(g); const a = g.crowd.list.find(q => q.person === p)!; expect(a).toBeTruthy(); expect(g.roomAt(a.x, a.z, a.y)?.lot).toBe(g.city.home); const was = { x: a.x, z: a.z }; expect(g.walls.resolve({ x: a.x, z: a.z }, 0.2, a.y)).toBeFalsy();
    for (let i = 0; i < 60; i++) { pass(g); crewPlay.step!(g, 1 / 30); } expect(g.crowd.list.filter(q => q.person === p)).toHaveLength(1); expect(Math.hypot(a.x - was.x, a.z - was.z)).toBeLessThan(0.1);
    arrest(s, p); seatCrew(g); expect(g.crowd.list.some(q => q.person === p)).toBe(false); s.state.dirty = 5000; bail(s, p); seatCrew(g); expect(g.crowd.list.some(q => q.person === p)).toBe(true);
    s.assign(p, 'guard'); seatCrew(g); expect(g.crowd.list.some(q => q.person === p)).toBe(false);
  });
  it('keeps what happens to a guard in a fight', () => {
    const a = g.crowd.make('guard', at.x, at.z, p, g.city.home); a.hp = 90; g.crowd.hurt(a, 20, false); const h = memberOf(s, p).health; expect(h).toBeLessThan(90); expect(a.mode).not.toBe('down');
    for (let i = 0; i < 9 && a.mode !== 'down'; i++) g.crowd.hurt(a, 9, false); expect(a.mode).toBe('down'); expect(away(s, p)).toBe(true); expect(p.job).toBe('street');
  });
});
