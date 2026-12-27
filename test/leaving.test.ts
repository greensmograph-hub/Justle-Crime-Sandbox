import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { endingsOpen, runOver } from '../src/sim/endings';
import { LEAVE, ROUTES, callOff, carried, caught, depart, invite, nextShare, orderPapers, papersPrice, payPassage, pick, planOf, routesOpen, setOut } from '../src/sim/leaving';
import { SLIP, Slip, onRound, sees, type Route } from '../src/sim/slip';
import { Sim } from '../src/sim/sim';
import { WAYS_OUT } from '../src/sim/war';
import { afterTheWar } from '../src/tour/afterwar';

const after = (opts: { airport?: boolean; country?: boolean } = {}) => { const s = new Sim(7, { rivals: 1, ...opts }); afterTheWar(s); s.state.dirty = 20000; return s; };
/** Paid for, with papers in hand. */
function ready(s: Sim, route: 'ship' | 'jet' | 'ticket' = 'ship') { expect(pick(s, route).ok).toBe(true); expect(payPassage(s).ok).toBe(true); expect(orderPapers(s).ok).toBe(true); s.advance(LEAVE.papers); return s; }

describe('leaving the country', () => {
  it('is offered after the war, as a list of steps', () => {
    const s = after(), way = WAYS_OUT.find(w => w.label === 'Leave the country')!;
    expect(way.choices!(s).map(c => c.label)).toEqual(Object.values(ROUTES).map(r => r.name));
    way.choices!(s)[2].take(s); expect(s.state.x.leaving.route).toBe('ship'); expect(way.choices!(s).some(c => c.label === 'Set out' && c.off)).toBe(true);
  });
  it('still has a ship where there is no airfield', () => { const s = after({ airport: false }); expect(routesOpen(s)).toEqual(['ship']); expect(pick(s, 'jet').ok).toBe(false); });
  it('needs the passage, the papers and the time they take', () => {
    const s = after(); pick(s, 'ship'); expect(setOut(s).ok).toBe(false); payPassage(s); expect(setOut(s).ok).toBe(false);
    const price = papersPrice(s), cash = s.state.dirty; orderPapers(s); expect(s.state.dirty).toBe(cash - price); expect(setOut(s).ok).toBe(false);
    s.advance(LEAVE.papers); expect(setOut(s).ok).toBe(true); expect(planOf(s)?.out).toBe(true);
  });
  it('has only so many seats, and only so much room for cash', () => {
    const s = after(); pick(s, 'ticket'); const [a, b] = s.crew(); expect(s.state.x.leaving.party).toEqual([]); expect(invite(s, a.id).ok).toBe(true); expect(invite(s, b.id).ok).toBe(false); invite(s, a.id); expect(invite(s, b.id).ok).toBe(true);
    expect(carried(s)).toBe(ROUTES.ticket.carry); callOff(s); pick(s, 'ship'); expect(carried(s)).toBe(20000); nextShare(s); expect(carried(s)).toBe(10000);
  });
  it('ends the game with who went and who stayed', () => {
    const s = ready(after()), [a, b] = s.crew(); invite(s, a.id); setOut(s); const cash = s.state.dirty, bank = s.state.bank;
    expect(depart(s).ok).toBe(true);
    const run = runOver(s)!; expect(run.way).toBe('abroad'); expect(run.with).toEqual([s.name(a)]); expect(run.behind).toContain(s.name(b)); expect(run.money.carried).toBe(cash); expect(run.money.stranded).toBe(Math.round(bank)); expect(run.war?.outcome).toBe('won'); expect(endingsOpen(s)).toBe(false); expect(depart(s).ok).toBe(false);
  });
  it('can be stopped at the last moment, and tried again with the same papers', () => {
    const s = ready(after()); setOut(s); caught(s); expect(runOver(s)).toBeNull(); expect(setOut(s).ok).toBe(false); payPassage(s); expect(setOut(s).ok).toBe(true);
  });
  it('can still be finished after the four days, once set out', () => {
    const s = ready(after()); s.advance(24 * 4 - LEAVE.papers - 2); expect(setOut(s).ok).toBe(true); s.advance(5); expect(endingsOpen(s)).toBe(true); s.advance(LEAVE.road); expect(endingsOpen(s)).toBe(false); expect(s.state.x.leaving.out).toBe(false);
  });
  it('loads in a save from before it', () => { const s = after(), old = JSON.parse(JSON.stringify(s.state)); delete old.x.leaving; delete old.x.endings; const back = new Sim(old, s.options); expect(back.state.x.leaving.route).toBeNull(); expect(back.state.x.endings.over).toBeNull(); });
});

describe('the last stretch', () => {
  const run = (s: Slip, steer: () => { x: number; z: number }, seconds = 90) => { for (let i = 0; i < seconds * 30; i++) { const r = s.step(1 / 30, { ...steer(), hurry: false }); if (r) return r; } return null; };
  it('cannot be walked straight through', () => {
    for (const route of ['ship', 'jet', 'ticket'] as const) {
      const lost = [1, 2, 3, 4, 5, 6, 7, 8].filter(seed => { const s = new Slip(new Rng(seed), route, 1); return run(s, () => ({ x: Math.sign(Math.round((s.yard.goal.x - s.x) * 4)), z: -1 }), 20) !== 'won'; });
      expect(lost.length).toBeGreaterThanOrEqual(5);
    }
  });
  it('can be got across unseen, however hard the night', () => {
    for (const route of ['ship', 'jet', 'ticket'] as const) for (const hard of [1, 1.6]) for (const seed of [1, 4, 9]) expect(unseenWay(route, hard, seed), `${route} ${hard} ${seed}`).toBe(true);
  });
  it('hides you behind cover, and turns heads with a bottle', () => {
    const boxes = [{ x0: -1, x1: 1, z0: -3, z1: -2, h: 2, is: 'crates' as const }], agent = { x: 0, z: -6, yaw: Math.PI };
    expect(sees(boxes, agent, 0, -1, 8)).toBe(false); expect(sees([], agent, 0, -1, 8)).toBe(true); expect(sees([], { ...agent, yaw: 0 }, 0, -1, 8)).toBe(false);
    const s = new Slip(new Rng(2), 'ship', 1); expect(s.toss()).toBe(true); expect(s.toss()).toBe(false); run(s, () => ({ x: 0, z: 0 }), 1); expect(s.cues).toContain('smash'); expect(s.agents.some(a => a.hold > 0)).toBe(true);
  });
  it('gives a bigger file and more company one more agent to get past', () => { expect(new Slip(new Rng(1), 'ship', 1).agents.length).toBe(3); expect(new Slip(new Rng(1), 'ship', 1.3).agents.length).toBe(4); });
});

/** Looks for a way over on a half-metre grid that no agent's round ever sees. */
function unseenWay(route: Route, hard: number, seed: number): boolean {
  const s = new Slip(new Rng(seed), route, hard), G = 0.5, dt = G / SLIP.walk;
  const free = (x: number, z: number) => Math.abs(x) <= SLIP.wide - 0.35 && z <= -0.35 && z >= -SLIP.long + 0.35 && !s.yard.boxes.some(b => x > b.x0 - 0.35 && x < b.x1 + 0.35 && z > b.z0 - 0.35 && z < b.z1 + 0.35);
  let front: [number, number][] = [[0, -2]];
  for (let k = 1; k < 900 && front.length; k++) {
    const at = s.agents.map(a => onRound(a.round, a.t + k * dt)), next = new Map<string, [number, number]>();
    for (const [i, j] of front) for (const [di, dj] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, key = `${a},${b}`; if (next.has(key)) continue; const x = a * G, z = b * G;
      if (!free(x, z) || at.some(q => sees(s.yard.boxes, q, x, z, s.range + 0.3))) continue;
      if (Math.hypot(x - s.yard.goal.x, z - s.yard.goal.z) < SLIP.there) return true;
      next.set(key, [a, b]);
    }
    front = [...next.values()];
  }
  return false;
}
