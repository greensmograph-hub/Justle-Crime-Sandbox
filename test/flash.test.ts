import { describe, expect, it } from 'vitest';
import { FLASH, LEVELS, dressDown, dressUp, escort, fits, flash, frisk, level, nerve, sendBack, standsOut, takeAlong } from '../src/sim/flash';
import { muggerOdds } from '../src/sim/mugger';
import { flashPlay } from '../src/game/flash';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { pass, street } from './street';
import { me } from '../src/sim/needs';
import { Sim } from '../src/sim/sim';
import { lotPoint, outwardYaw } from '../src/world/city';

const dress = (s: Sim) => Object.assign(me(s).worn, { top: 'suit', shoes: 'loafers', chain: 'diamond', watch: 'iced' });
const hire = (s: Sim) => { const p = s.state.people.find(q => q.job === 'street' && !q.crew)!, b = s.state.biz.find(q => q.lot < 1000 && q.owner >= 0)!; s.signOver(b, 'owned'); p.rel = 50; s.assign(p, 'guard', b.lot); return { p, b }; };

describe('flash', () => {
  it('starts at nothing, and a haircut is not showing off', () => {
    const s = new Sim(5); expect(flash(s)).toBe(0); me(s).cut = 99; expect(flash(s)).toBe(0); expect(level(s)).toBe(LEVELS[0]);
    expect(s.trustFor('hire', s.state.people[0])).toBe(s.trustFor('hire', s.state.people[0]));
  });
  it('counts clothes, jewelry and the car, and opens things up', () => {
    const s = new Sim(5), p = s.state.people[1], hireAt = s.trustFor('hire', p);
    dress(s); expect(flash(s)).toBeGreaterThanOrEqual(70); expect(level(s).name).toBe('Loud'); expect(s.trustFor('hire', p)).toBe(hireAt - 8);
    me(s).worn = { top: 'tee', shoes: 'worn' }; me(s).car = 50; expect(flash(s)).toBe(50);
  });
  it('passes downtown and stands out on a rough block', () => {
    const s = new Sim(5), of = (k: string) => s.city.districts.findIndex(d => d.kind === k); s.state.hour = 14; me(s).car = 40;
    expect(standsOut(s, of('downtown'))).toBe(0); expect(standsOut(s, of('projects'))).toBe(40 - FLASH.fits.projects);
    const day = fits(s, of('downtown')); s.state.hour = 23; expect(fits(s, of('downtown'))).toBeGreaterThan(day);
  });
  it('dresses down and back again', () => {
    const s = new Sim(5); me(s).worn = { top: 'tee', shoes: 'worn' }; me(s).closet = []; expect(dressDown(s).ok).toBe(false);
    Object.assign(me(s).worn, { chain: 'gold', watch: 'steel' }); const was = flash(s);
    expect(dressDown(s).ok).toBe(true); expect(flash(s)).toBe(0); expect(s.state.bag.j_gold).toBe(1); expect(dressUp(s).ok).toBe(true); expect(flash(s)).toBe(was);
  });
  it('lets a guard walk along, which leaves the post and puts robbers off', () => {
    const s = new Sim(5), { p, b } = hire(s), corner = s.city.corners.find(c => s.control(c.id) !== 0)!.id; dress(s);
    const odds = muggerOdds(s, corner), posted = s.guards(b).length; expect(takeAlong(s, p).ok).toBe(true); expect(escort(s)).toBe(p);
    expect(s.guards(b).length).toBeLessThanOrEqual(posted); expect(s.guards(b)).not.toContain(p); expect(nerve(s)).toBeLessThan(1); expect(muggerOdds(s, corner)).toBeLessThan(odds);
    sendBack(s); expect(escort(s)).toBeNull(); expect(muggerOdds(s, corner)).toBeCloseTo(odds);
  });
  it('lets police take what you are holding', () => {
    const s = new Sim(5); s.state.bag.weed = 5; s.state.dirty = 100; expect(frisk(s, 0)).toContain('keep'); expect(s.state.bag.weed).toBe(0);
    s.state.dirty = 1000; frisk(s, 0); expect(s.state.dirty).toBe(1000 - 1000 * FLASH.cut);
    s.state.dirty = 100; expect(frisk(s, 0)).toContain('Move along');
  });
});

describe('a guard walking with the player', () => {
  it('keeps up on foot, rides along out of sight, and steps out again', () => {
    const go = CHECKS.find(c => c.id === 'flash')!.go!, g = street(0, tourSim(go)); setScene(g, go);
    const p = g.sim.crew().find(q => q.crew === 'guard')!, l = g.sim.lot(g.sim.bizAt(p.post)!);
    const at = lotPoint(l, -1.1), a = g.crowd.make('guard', at.x, at.z, p, p.post);
    Object.assign(g.player, { x: lotPoint(l, -2.6).x, z: lotPoint(l, -2.6).z });
    expect(g.targets().some(t => t.alt?.label === 'Walk with me')).toBe(true);
    flashPlay.person!(g, a)!.act(); expect(escort(g.sim)).toBe(p); expect(a.kept).toBe('escort');
    const walk = (n: number) => { for (let i = 0; i < n; i++) { flashPlay.step!(g, 1 / 30); pass(g); } };
    const far = lotPoint(l, -3.5), y = outwardYaw(l); Object.assign(g.player, { x: far.x + Math.cos(y) * 9, z: far.z - Math.sin(y) * 9 }); walk(300);
    const near = () => g.crowd.list.find(q => q.kept === 'escort')!, gap = () => Math.hypot(near().x - g.player.x, near().z - g.player.z);
    expect(gap()).toBeLessThan(3.5);
    g.driving = g.traffic.cars[0]; walk(1); expect(near()).toBeUndefined();
    g.driving = null; walk(30); expect(gap()).toBeLessThan(7);
    flashPlay.person!(g, near())!.act(); expect(escort(g.sim)).toBeNull(); expect(near()).toBeUndefined();
  });
});
