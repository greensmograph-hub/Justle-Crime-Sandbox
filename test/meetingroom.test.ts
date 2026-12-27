import { describe, expect, it } from 'vitest';
import { LONG, PLACES, longTableOf, meetingPlay, openFire, sitDown } from '../src/game/meeting';
import { GANGS } from '../src/sim/data';
import { call, halls, meetingNow } from '../src/sim/meeting';
import { bossOf, outfitOf } from '../src/sim/rivals';
import { back, bossOfCrew, riseOf, stageUp } from '../src/sim/rise';
import { begin } from '../src/sim/war';
import { Sim } from '../src/sim/sim';
import { Rng } from '../src/core/rng';
import { lotFrame, lotOf } from '../src/world/city';
import { placeY, roomsOf } from '../src/world/interior';
import type { Game } from '../src/game/game';
import { pass, put, street } from './street';

const tick = (g: Game, n = 3) => { for (let i = 0; i < n; i++) { meetingPlay.step!(g, 0.5); pass(g); } };
/** A meeting tonight in one of the city's rooms, with the player standing in it. */
function night(seed: number, pick = 0) {
  const s = new Sim(seed), c = s.state.x.rivals.crews.find(q => !q.hustle)!; bossOfCrew(s, c).rel = 20; s.state.dirty = 90000; back(s, c); const r = riseOf(s, c)!; stageUp(s, c, r); stageUp(s, c, r); r.loyalty = 90; r.shape.muscle = 45; r.care = 8;
  begin(s, 'test'); call(s, 'truce', 0, 'test', new Rng(pick + 1)); const m = meetingNow(s)!; m.day = s.state.day; m.trap = 0; s.state.hour = 21;
  const g = street(seed, s), room = roomsOf(g.city, m.place)[0], [x, z] = lotFrame(g.city.lots[lotOf(m.place)]).at(room.u0 + 0.6, room.v0 + 0.6);
  put(g, x, placeY(g.city, m.place), z); tick(g); return { s, g };
}
const boss = (g: Game) => g.crowd.list.find(a => a.kept === 'meet' && a.role === 'boss')!;

describe('the bosses’ meeting in the room', () => {
  it('fits a long table in most of the big rooms, and moves on from one that is too full', () => {
    let tried = 0, laid = 0;
    for (const seed of [3, 7]) for (const h of halls(new Sim(seed)).slice(0, 12)) {
      const { s, g } = night(seed); Object.assign(meetingNow(s)!, h); g.crowd.list = []; const room = roomsOf(g.city, h.place)[0], [x, z] = lotFrame(g.city.lots[lotOf(h.place)]).at(room.u0 + 0.6, room.v0 + 0.6);
      meetingPlay.home!(g); put(g, x, placeY(g.city, h.place), z); tick(g, 1); tried++; if (longTableOf(g)) laid++; else expect(meetingNow(s)!.place).not.toBe(h.place);
    }
    expect(laid / tried).toBeGreaterThan(0.75);
  });
  it('seats every boss with a guard, and the player’s people behind their chair', () => {
    const { s, g } = night(7); expect(longTableOf(g)).not.toBeNull(); const party = g.crowd.list.filter(a => a.kept === 'meet');
    expect(party.filter(a => a.role === 'boss')).toHaveLength(GANGS.length); expect(party.filter(a => a.kind === 'guard').length).toBeGreaterThan(0);
    for (const G of GANGS) expect(party.some(a => a.person?.id === bossOf(outfitOf(s, G))!.who)).toBe(true); expect(PLACES).toHaveLength(GANGS.length); expect(LONG.w).toBeGreaterThan(3);
    sitDown(g, boss(g)); expect(meetingNow(s)!.seated).toBe(true);
    for (let i = 0; i < 20; i++) { meetingPlay.step!(g, 0.1); pass(g); } expect(boss(g).seat).toBeGreaterThan(0); expect(meetingNow(s)).not.toBeNull();
  });
  it('turns into a shootout when it is a trap', () => {
    const { s, g } = night(7); meetingNow(s)!.trap = 2; sitDown(g, boss(g)); expect(meetingNow(s)).toBeNull(); expect(g.crowd.list.filter(a => a.kind === 'goon' && a.mode === 'fight').length).toBeGreaterThan(2);
  });
  it('ends in blood when somebody is hit', () => {
    const { s, g } = night(7); g.crowd.hurt(boss(g), 10, true); boss(g).mode = 'fight'; tick(g, 1); expect(meetingNow(s)).toBeNull(); for (const G of GANGS) expect(outfitOf(s, G).war).toBeGreaterThan(0);
  });
  it('lets the player’s people open fire', () => {
    const { s, g } = night(7), bosses = GANGS.map(G => bossOf(outfitOf(s, G))!.who); sitDown(g, boss(g)); expect(openFire(g).ok).toBe(true);
    expect(g.crowd.list.filter(a => a.role === 'boss' && a.mode === 'down')).toHaveLength(GANGS.length); for (const G of GANGS) expect(bossOf(outfitOf(s, G))?.who).not.toBe(bosses[G - 1]);
  });
});
