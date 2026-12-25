import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { endingsOpen, runOver } from '../src/sim/endings';
import { LEAVE, ROUTES, Walk, callOff, carried, caught, depart, invite, nextShare, orderPapers, papersPrice, payPassage, pick, planOf, routesOpen, setOut } from '../src/sim/leaving';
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
  const play = (walkWhile: (w: Walk) => boolean, hard = 1) => { const w = new Walk(new Rng(3), hard); for (let i = 0; i < 6000; i++) { const r = w.step(1 / 60, walkWhile(w)); if (r) return r; } return null; };
  it('is got through by stopping when they look', () => { expect(play(w => w.look === 'away')).toBe('won'); expect(play(w => w.look === 'away', 1.5)).toBe('won'); });
  it('is lost by walking on regardless, or by never moving', () => { expect(play(() => true)).toBe('lost'); expect(play(() => false)).toBe('lost'); });
});
