// Fixes from the 0.10.1 playtest: guards with short patience, muggers who can be caught, guards who use the door,
// runners who do not vanish, and a higher bar for selling a stolen car.
import { describe, expect, it } from 'vitest';
import type { Game, Input } from '../src/game/game';
import { GUARD } from '../src/game/guards';
import { muggerOn, muggerPlay } from '../src/game/mugger';
import { CAR_TRUST } from '../src/sim/data';
import { me } from '../src/sim/needs';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { lotOf, lotPoint } from '../src/world/city';
import { street } from './street';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const scene = (id: string) => { const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go)); setScene(g, go); return g; };
const run = (g: Game, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) g.update(1 / 30, still); };
const hear = (g: Game) => { const said: string[] = []; (g as unknown as { hooks: unknown }).hooks = new Proxy({}, { get: (_, k) => (k === 'toast' ? (t: string) => { said.push(t); } : () => {}) }); return said; };

describe('hanging about a guarded shop', () => {
  it('runs their patience out, and they remember after the player leaves', () => {
    const g = scene('loiter'), said = hear(g), men = () => g.crowd.list.filter(a => a.kind === 'goon' && !a.raider);
    const door = lotPoint(g.city.lots[lotOf(men()[0].home)], -1); Object.assign(g.player, { x: door.x, z: door.z });
    run(g, GUARD.ask + 5); expect(said.some(t => t.startsWith('A lookout'))).toBe(true);
    const at = { x: g.player.x, z: g.player.z };
    g.player.x += 40; run(g, 5); said.length = 0; Object.assign(g.player, at);
    run(g, GUARD.ask - 5); expect(said.some(t => t.startsWith('A lookout') || t.includes('shoves you'))).toBe(true);
    g.sim.state.health = 1e6; for (let i = 0; i < 90 && !men().some(a => a.mode === 'fight'); i++) { Object.assign(g.player, at); run(g, 1); }
    expect(said.some(t => t.includes('had enough'))).toBe(true);
  });
});

describe('a mugger who has been paid', () => {
  it('gives everything back when run down and beaten', () => {
    const g = scene('mugger'); run(g, 0.2);
    const cash = g.sim.state.dirty, worn = { ...me(g.sim).worn };
    let m = muggerOn(g); for (let t = 0; t < 30 && m?.stage !== 'asking'; t++) { run(g, 0.5); m = muggerOn(g); }
    expect(m?.stage).toBe('asking');
    g.target = null; const a = m!.a, out: { label: string; act: () => void }[] = [];
    for (const f of ([muggerPlay])) f.targets?.(g, () => true, out as never);
    out.find(t => t.label.startsWith('Hand it over'))!.act();
    expect(g.sim.state.dirty).toBeLessThan(cash); expect(me(g.sim).worn.chain).toBeUndefined();
    g.crowd.hurt(a, 500, true); run(g, 0.2);
    expect(g.sim.state.dirty).toBe(cash); expect(worn.chain).toBe('diamond'); expect(g.sim.state.bag.j_diamond).toBe(1); expect(g.sim.state.bag.j_iced).toBe(1);
  });
});

describe('selling a stolen car', () => {
  it('takes more trust than selling goods', () => {
    const g = scene('car-sale'), s = g.sim, b = s.state.biz.find(o => ['garage', 'chop'].includes(s.kind(o)) && s.state.people[o.owner]?.rel >= CAR_TRUST)!;
    s.state.people[b.owner].rel = CAR_TRUST - 1; expect(s.canDeal(b)).toBe(true); expect(s.chopCar(b).ok).toBe(false);
    s.state.people[b.owner].rel = CAR_TRUST; expect(s.chopCar(b).ok).toBe(true);
  });
});

describe('guards at a gambling house', () => {
  it('come in through the door when posted while the player watches', () => {
    const g = scene('thieves'), s = g.sim; run(g, 8);
    const lot = Number(Object.keys(s.state.x.gambling.dens)[0]), p = s.state.people.find(q => q.crew === 'idle')!, inside = () => g.crowd.list.filter(a => a.person === p && a.kind === 'guard' && a.nest);
    expect(inside()).toHaveLength(0); s.assign(p, 'guard', lot); run(g, 0.6);
    const a = inside()[0]; expect(a).toBeTruthy(); const from = { x: a.x, z: a.z };
    run(g, 12); expect(Math.hypot(a.x - from.x, a.z - from.z)).toBeGreaterThan(1);
  });
});

describe('a runner heading out', () => {
  it('is still there well past the door while the player watches', () => {
    const g = scene('crew-work'), s = g.sim, p = s.crew().find(q => q.crew === 'runner')!;
    let a, gone = 0, last = 0;
    for (let i = 0; i < 600; i++) {
      run(g, 0.2); const here = g.crowd.list.find(q => q.person === p);
      if (here) { a = here; last = Math.hypot(here.x - g.player.x, here.z - g.player.z); } else if (a) { gone = last; break; }
    }
    expect(gone).toBeGreaterThan(16);
  });
});
