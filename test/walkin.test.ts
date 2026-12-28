import { describe, expect, it, vi } from 'vitest';
import type { Game } from '../src/game/game';
import { WALKED_IN, WALKIN, walkinPlay } from '../src/game/walkin';
import { bubbles } from '../src/game/chatter';
import { fieldOffice } from '../src/sim/feds';
import { isHideout } from '../src/sim/rivals';
import { Sim } from '../src/sim/sim';
import { lotFrame, lotOf } from '../src/world/city';
import { placeY, roomsOf, planOf, placeLevel } from '../src/world/interior';
import { tenantOf } from '../src/world/tenants';
import { street } from './street';

/** The player and one worker, both in a room of a firm's office. */
function office() {
  const g: Game = street(0, new Sim(7)), sim = g.sim;
  const unit = sim.city.lots.flatMap(l => [...planOf(sim.city, l.id).units.values()]).find(u => u.kind === 'office' && tenantOf(sim.city, u.place) && !sim.bizAt(u.place) && !isHideout(sim, u.place) && u.place !== fieldOffice(sim))!;
  const l = sim.city.lots[lotOf(unit.place)], room = roomsOf(sim.city, unit.place)[0], y = placeY(sim.city, unit.place);
  const [x, z] = lotFrame(l).at((room.u0 + room.u1) / 2, (room.v0 + room.v1) / 2);
  Object.assign(g.player, { x, y, z });
  const who = sim.state.people.find(p => p.job === 'street' && !p.crew)!; who.rel = 0;
  const a = g.crowd.make('resident', x, z, who, l.id); Object.assign(a, { y, nest: `${l.id}:${placeLevel(sim.city, unit.place)}`, place: unit.place, mode: 'stand' });
  g.crowd.list = [a];
  const stay = (s: number) => { for (let t = 0; t < s; t += 0.25) walkinPlay.step!(g, 0.25); };
  const out = () => { g.player.x = 9999; stay(0.25); g.player.x = x; };
  return { g, sim, a, who, stay, out, unit };
}

describe('walking into an office uninvited', () => {
  it('gets a word and costs trust after a moment, once a day, with no police', () => {
    const { g, sim, a, who, stay, out } = office(), said = vi.fn(); Object.assign(g, { hooks: { ...g.hooks, toast: said } });
    stay(WALKIN.grace - 0.5); expect(who.rel).toBe(0);
    stay(1);
    expect(who.rel).toBeLessThan(0); expect(who.memory[0].text).toBe(WALKED_IN); expect(bubbles(g).get(a)).toBeTruthy(); expect(said).toHaveBeenCalledOnce(); expect(g.wanted).toBe(0);
    const was = who.rel;
    stay(5); out(); stay(5); expect(who.rel).toBe(was); expect(said).toHaveBeenCalledOnce();
    sim.state.day++; out(); stay(5); expect(who.rel).toBeLessThan(was);
  });
  it('costs nothing for a quick step in and out', () => {
    const { who, stay, out } = office();
    for (let i = 0; i < 5; i++) { stay(1); out(); }
    expect(who.rel).toBe(0);
  });
  it('costs nothing for a friend, or somebody doing a job for one of them', () => {
    const friend = office(); friend.who.rel = 20; friend.stay(5); expect(friend.who.rel).toBe(20);
    const job = office(); job.sim.state.jobs.push({ id: 1, giver: job.who.id, kind: 'fetch', target: job.sim.city.home, item: 'weed', n: 1, pay: 10, due: 99, done: false }); job.stay(5); expect(job.who.rel).toBe(0);
  });
  it('is nothing to do with the player\'s own rooms', () => {
    const { sim, who, stay, unit } = office(); sim.addShop({ ...sim.state.biz[0], lot: unit.place, faction: 0 });
    stay(5); expect(who.rel).toBe(0);
  });
});
