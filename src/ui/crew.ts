import type { Game } from '../game/game';
import { CREW, POSTS, POST_KEYS, SKILLS, SKILL_KEYS, bail, bailCost, callDoctor, doctorCost, hoursToFit, memberOf, missing, nextLevel, plight, promote, supportFamily, teach } from '../sim/crew';
import { clockText } from '../sim/schedule';
import { cornerOf } from '../sim/corners';
import { money, type Person, type Sim } from '../sim/sim';
import type { Screen } from './features';
import type { Row } from './panel';
import { bodyOf } from '../sim/wellbeing';
import { fatigueOf } from '../sim/needs';
import { caseRows } from './politics';
import { raiseRows } from './wellbeing';

/** "Level 3" or "Enforcer, level 7". */
export const title = (sim: Sim, p: Person) => { const m = memberOf(sim, p); return m.captain ? `${POSTS[m.captain].label}, level ${m.level}` : `Level ${m.level}`; };
/** What to say about somebody in a list: trouble first, then anything waiting for the player. */
export function standing(sim: Sim, p: Person): string {
  const m = memberOf(sim, p), bad = plight(sim, p); if (bad) return bad;
  const on = clockText(sim, p), corner = cornerOf(sim, p);
  return `${title(sim, p)}, ${corner >= 0 ? `selling on ${sim.city.corners[corner].name}` : `${p.crew} at ${sim.lotName(p.post)}`}${on ? `, ${on}` : ''}${bodyOf(sim, p).waiting ? ' · wants a word' : ['', ' · tired', ' · worn out'][fatigueOf(bodyOf(sim, p).energy)]}${m.points ? ' · ready to learn' : m.level >= CREW.captain && !m.captain ? ' · could be a captain' : ''}`;
}

/** How a crew member's row is coloured: red in jail, orange too hurt to work, yellow hurt but working. The note says which. */
export function troubleTone(sim: Sim, p: Person): { tone?: 'bad' | 'goal' | 'bank'; alert?: boolean } {
  const m = memberOf(sim, p), tone = m.jail ? 'bad' : m.health < CREW.fit ? 'goal' : m.health < 100 ? 'bank' : undefined;
  // Somebody waiting on an answer is marked too, so the row stands out in a long list.
  return tone ? { tone, alert: true } : bodyOf(sim, p).waiting ? { tone: 'bad' } : {};
}
/** `standing`, with a hurt that does not stop them said first. */
export const report = (sim: Sim, p: Person) => { const m = memberOf(sim, p); return `${!m.jail && m.health < 100 && m.health >= CREW.fit ? 'hurt · ' : ''}${standing(sim, p)}`; };

/** Trouble they are in, and the ways out of it. Goes at the top of the card. */
export function troubleRows(g: Game, p: Person): Row[] {
  const { sim } = g, m = memberOf(sim, p), rows: Row[] = [];
  if (m.jail) rows.push({ h: 'In jail', tone: 'bad', n: `${Math.max(1, Math.ceil(m.jail - sim.now()))}h` }, { p: 'No work until they are out, on half pay. Left inside, they will hold it against you, and might talk.' },
    ...(m.captain ? caseRows(g, p) : [{ label: 'Pay the bail', main: true, note: `${money(bailCost(sim, p))} in cash`, off: sim.state.dirty < bailCost(sim, p), run: () => bail(sim, p) }]));
  else if (m.health < 100) {
    const cost = doctorCost(sim, p); rows.push({ h: 'Health', tone: 'bad', n: `${Math.round(m.health)} / 100` }, { p: m.health < CREW.fit ? `Too badly hurt to work, on half pay. Back on their feet in about ${hoursToFit(m)} hours.` : 'Hurt, but working. Another beating could kill them.' },
      m.doctor ? { p: 'A doctor is looking after them.' } : { label: 'Send a doctor', note: `${money(cost)} · heals four times as fast`, off: sim.state.dirty < cost, run: () => callDoctor(sim, p) });
  }
  return [...rows, ...raiseRows(g, p)];
}
/** What they have learned, what comes next, and the posts they could take. */
function growthRows(g: Game, p: Person): Row[] {
  const { sim } = g, m = memberOf(sim, p), top = m.level >= CREW.top, rows: Row[] = [{ h: 'Skills', tone: 'you', n: `level ${m.level}` }];
  rows.push({ p: top ? 'There is nothing left to teach them.' : `${Math.floor(m.xp)} of ${nextLevel(m.level)} experience to level ${m.level + 1}. They learn by working.` });
  if (m.points) rows.push({ p: `${m.points} ${m.points === 1 ? 'skill' : 'skills'} to choose. Steps in the same one add up.` });
  for (const k of SKILL_KEYS) {
    const n = m.skills[k] ?? 0, label = `${SKILLS[k].label} ${n} / ${CREW.steps}`;
    if (m.points && n < CREW.steps) rows.push({ label, note: SKILLS[k].note, run: () => teach(sim, p, k) }); else if (n) rows.push({ p: `${label}. ${SKILLS[k].note}.` });
  }
  if (m.captain) return [...rows, { h: 'Captain', tone: 'goal', n: POSTS[m.captain].label }, { p: `${POSTS[m.captain].note}. It stops while they are hurt or in jail. Your payroll has room for one more.` }];
  rows.push({ h: 'Captain', tone: 'goal' });
  if (m.level < CREW.captain) return [...rows, { p: `At level ${CREW.captain} they can run part of your outfit. Which part depends on the work they have done for you.` }];
  rows.push({ p: `One captain for each post, and it is for good. Captains want ${Math.round(CREW.rank * 100)}% more pay.` });
  for (const k of POST_KEYS) {
    const lack = missing(sim, p, k), other = sim.crew().find(q => memberOf(sim, q).captain === k);
    rows.push({ label: `Make them your ${POSTS[k].label.toLowerCase()}`, note: other ? `${sim.name(other)} has that job` : lack ? `${POSTS[k].note}. ${lack}` : POSTS[k].note, off: !!other || !!lack, run: () => promote(sim, p, k) });
  }
  return rows;
}

/** Crew who learn, get hurt, go to jail and become captains. */
export const crewScreen: Screen = {
  crew: (g, p) => growthRows(g, p),
  page: {
    Empire(g) {
      const { sim } = g, { lost } = sim.state.x.crew; if (!lost.length) return [];
      return [{ h: 'The dead', tone: 'bad', n: lost.length }, ...lost.slice(0, 6).flatMap((l): Row[] => {
        const p = sim.state.people[l.id], line = { p: `${sim.name(p)}, day ${l.day}, killed ${l.how}.${l.support ? ` Their family gets ${money(CREW.support)} a day for ${l.support} more ${l.support === 1 ? 'day' : 'days'}.` : ''}` };
        return l.asked || sim.state.day > l.day + 5 ? [line] : [line, { label: `Look after the ${p.last} family`, note: `${money(CREW.support)} a day for ${CREW.days} days. They won't forget it, or forgive you for stopping`, off: sim.state.dirty < CREW.support, run: () => supportFamily(sim, l) }];
      })];
    },
  },
};
