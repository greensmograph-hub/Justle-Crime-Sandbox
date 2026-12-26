import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { entries } from '../src/ui/jobs';

const game = (s: Sim) => ({ sim: s, city: s.city, player: { x: 0, y: 0, z: 0 }, waypoint: null, roomAt: () => null }) as never;
const shop = (s: Sim) => s.state.biz.find(b => b.owner >= 0 && b.lot !== s.city.home)!;
const mine = (s: Sim) => entries(game(s)).filter(e => !e.id.startsWith('p'));

describe('jobs page', () => {
  it('puts the errand nearly out of time first, in red', () => {
    const s = new Sim(4), b = shop(s), base = { giver: b.owner, kind: 'deliver' as const, target: b.lot, item: 'parcel' as const, n: 1, pay: 50, done: false };
    s.state.jobs.push({ ...base, id: 1, due: s.now() + 40 }, { ...base, id: 2, due: s.now() + 2 });
    expect(mine(s).map(e => [e.id, e.level, e.status])).toEqual([['j2', 'bad', 'Expiring soon'], ['j1', 'you', 'In progress']]);
  });
  it('plans a bust up until the player takes it on, and offers the pay when it is done', () => {
    const s = new Sim(4), b = shop(s);
    s.state.x.bust.jobs.push({ id: 3, giver: b.owner, lot: b.lot, why: 0, pay: 200, due: s.now() + 40, done: false });
    expect(mine(s)[0]).toMatchObject({ id: 'b3', stage: 'plan', status: 'Choose how to hit' });
    expect(entries(game(s), new Set(['b3'])).find(e => e.id === 'b3')!.stage).toBe('underway');
    s.state.x.bust.jobs[0].done = true;
    expect(mine(s)[0]).toMatchObject({ stage: 'done', level: 'cash', status: 'Ready to collect' });
  });
});
