import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { furnish } from '../src/tour/stage';
import { dayAt, stations } from '../src/ui/stations';
import { aim, freshHub } from '../src/ui/hub';
import { entries } from '../src/ui/jobs';

const game = (s: Sim) => ({ sim: s, city: s.city, player: { x: 0, y: 0, z: 0 }, waypoint: null, roomAt: () => null }) as never;
const floor = (s: Sim) => stations(game(s), {} as never, s.bizAt(s.city.home)!, { crewCard: () => {}, computer: () => {} });

describe('new phone', () => {
  it('lays a place out as stations, the worst first', () => {
    const s = new Sim(4); s.state.furn = s.state.furn.filter(f => f.kind !== 'computer'); for (const k of ['planter', 'planter', 'shelf', 'computer'] as const) furnish(s, s.city.home, k);
    const list = floor(s), rank = { bad: 0, bank: 1, you: 2, cash: 3 };
    expect(list.map(x => x.name)).toEqual(expect.arrayContaining(['Planter ×3', 'Computer', 'Storage', 'Security']));
    expect(list.map(x => rank[x.tone])).toEqual(list.map(x => rank[x.tone]).sort());
    expect(list.every(x => x.facts.length <= 6 && x.acts.length <= 3)).toBe(true);
    expect(list.find(x => x.id === 'm-planter')!.status).toBe('Low potting soil');
  });
  it('only points the way to a computer you are not sitting at', () => {
    const s = new Sim(4); s.state.furn = s.state.furn.filter(f => f.kind !== 'computer'); furnish(s, s.city.home, 'computer');
    expect(floor(s).find(x => x.id.startsWith('pc-'))!.acts[0].label).toBe('Mark on map');
  });
  it('counts a day against a place and lists only jobs on offer', () => {
    const s = new Sim(4), m = dayAt(game(s), s.bizAt(s.city.home)!);
    expect(m.net).toBe(m.income - m.spent); expect(entries(game(s)).every(j => j.id.startsWith('p'))).toBe(true);
  });
  it('finds where each classic page went', () => {
    const st = freshHub();
    aim(st, 'Empire'); expect(st.section).toBe('Empire');
    aim(st, 'Online'); expect([st.section, st.sub.World]).toEqual(['World', 'Online']);
    aim(st, 'Bag'); expect([st.section, st.sub.Me]).toEqual(['Me', 'Bag']);
    aim(st, 'Scores'); expect(st.section).toBe('Jobs');
  });
});
