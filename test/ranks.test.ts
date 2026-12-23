import { describe, expect, it } from 'vitest';
import { GANGS } from '../src/sim/data';
import { die, outfitOf } from '../src/sim/rivals';
import { BOARDS, hidden, placeOf, ranking, takings, type Board } from '../src/sim/ranks';
import { Sim, type State } from '../src/sim/sim';
import { rankRows } from '../src/ui/rivals';

const copy = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State, all = Object.keys(BOARDS) as Board[];
const at = (s: Sim, b: Board, side: number) => ranking(s, b).find(p => p.side === side)?.n;
describe('city rankings', () => {
  it('leave out gangs the player has not come across, and ones that are finished', () => {
    const s = new Sim(1); expect(ranking(s, 'money').map(p => p.side)).toEqual([0]); expect(rankRows(s)).toEqual([]); s.state.x.unlocks.gangs.push(2); expect(ranking(s, 'money').map(p => p.side).sort()).toEqual([0, 2]); expect(hidden(s)).toBe(true); expect(JSON.stringify(rankRows(s))).not.toContain(s.factionName(1));
    s.state.x.unlocks.all = true; for (const b of all) expect(ranking(s, b)).toHaveLength(5); expect(hidden(s)).toBe(false); const o = outfitOf(s, 3); for (const m of [...o.members]) die(s, o, m, true); expect(ranking(s, 'people').some(p => p.side === 3)).toBe(false);
  });
  it('put the most first, and count what the player has', () => {
    const s = new Sim(1); s.state.x.unlocks.all = true; for (const b of all) { const n = ranking(s, b).map(p => p.n); expect(n).toEqual([...n].sort((a, c) => c - a)); }
    expect(placeOf(s, 'money')).toBe(5); s.state.bank = 1e6; expect(placeOf(s, 'money')).toBe(1); expect(at(s, 'people', 0)).toBe(1);
  });
  it('count a week of sales, the player\'s at once and the gangs\' day by day', () => {
    const s = new Sim(1); s.state.x.unlocks.all = true; expect(at(s, 'sales', 0)).toBe(0); for (const g of GANGS) expect(at(s, 'sales', g)).toBeGreaterThan(500);
    s.bump('earned', 900); expect(at(s, 'sales', 0)).toBe(900); s.advance(24); const today = at(s, 'sales', 0)!; expect(today).toBeGreaterThanOrEqual(900); s.advance(24 * 8); expect(at(s, 'sales', 0)!).toBeLessThan(today + 1);
    const g = outfitOf(s, 1), was = takings(s, 1); g.war = s.state.day; expect(takings(s, 1)).toBeLessThan(was); for (const g of GANGS) expect(at(s, 'sales', g)).toBeLessThan(takings(s, g) * 16 + 3000);
  });
  it('tell the player when they pass a gang, once', () => {
    const s = new Sim(1); s.state.x.unlocks.all = true; s.advance(24); s.state.bank = 1e6; s.feed.length = 0; s.advance(24); const said = () => s.feed.filter(f => f.text.startsWith('You are worth more')).length; expect(said()).toBe(1); s.advance(24); expect(said()).toBe(1);
  });
  it('survive saving, and start fair in an older save', () => {
    const s = new Sim(1); s.state.stats.earned = 40000; s.advance(50); expect(JSON.stringify(new Sim(copy(s)).snapshot())).toBe(JSON.stringify(s.snapshot())); const old = copy(s) as unknown as { x: Record<string, unknown> }; delete old.x.ranks; const back = new Sim(old as unknown as State); back.state.x.unlocks.all = true; expect(at(back, 'sales', 0)).toBe(0); expect(at(back, 'sales', 1)).toBeGreaterThan(0);
  });
});
