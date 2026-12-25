/** The set-up for anything that starts just after the war for the city: it has been won, and the four days are running. */
import { giveWeapon } from '../sim/arms';
import { arrivesKnowing } from '../sim/crew';
import { GANGS } from '../sim/data';
import { pressFile } from '../sim/feds';
import { borders } from '../sim/rivals';
import { back, bossOfCrew, riseOf, stageUp } from '../sim/rise';
import type { Sim } from '../sim/sim';
import { seeCrew } from '../sim/unlocks';
import { WAR } from '../sim/war';
import { own, shops } from './stage';

export function afterTheWar(s: Sim) {
  const all = s.state.x.rivals.crews.filter(c => !c.hustle && c.state === 'here'), c = all.find(q => GANGS.some(f => borders(s, q.corner, f))) ?? all[0], p = bossOfCrew(s, c);
  seeCrew(s, c.corner); p.met = true; p.rel = 20; back(s, c); const r = riseOf(s, c)!; stageUp(s, c, r); stageUp(s, c, r); Object.assign(r, { loyalty: 85, care: 8 }); r.shape.muscle = 45;
  giveWeapon(s, 'bat'); giveWeapon(s, 'pistol', 72);
  for (const q of s.state.people.filter(o => o.job === 'street' && !o.crew && o.lot < 1000).slice(0, 2)) { q.met = true; q.rel = s.trustFor('hire', q) + 12; s.assign(q, 'guard', s.city.home); }
  // One of the two has been around long enough to run it all, so a handover has a good choice and a poor one.
  const [first] = s.crew(); if (first) { first.rel = 40; arrivesKnowing(s, first, 5, 'careful', 2); }
  const shop = shops(s, (b, k) => ['video', 'pawn', 'corner'].includes(k) && b.status === 'free')[0]; if (shop) own(s, shop);
  s.state.day = 12; s.state.hour = 10; s.state.bank += 14000;
  Object.assign(s.state.stats, { earned: 46000, weedCash: 27000, weedSold: 900, cityWars: 1, 'cityWar:won': 1 });
  const feds = s.state.x.feds; feds.hold = 'window';
  s.state.x.war.over = { outcome: 'won', by: 'you', day: s.state.day, due: s.now() + WAR.window * 24, closed: false, text: 'The city is yours. You and your crew won it' };
  pressFile(s, WAR.top, 'The war for the city. You are at the top of their list'); if (!feds.indicted) feds.file = WAR.top;
}
