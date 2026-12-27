import type { Game } from '../game/game';
import { fear, vassal } from '../sim/bosses';
import { holdOf, holding, secretOf, secretText } from '../sim/leverage';
import { MEET, back_, bribe, bribePrice, callFavor, callOut, canStrike, carries, forSale, lean, meetingNow, motionText, motions, place, propose, table, tally, threaten, tooProud, voters, vote, walkOut, venue } from '../sim/meeting';
import { money, type Sim } from '../sim/sim';
import { bossOf, outfitOf, person, type Temper } from '../sim/rivals';
import type { Gang } from '../sim/data';
import { knownGang } from '../sim/unlocks';
import type { Row } from './panel';
import type { Result } from '../sim/sim';

/** The bosses' meeting: what the phone shows inside the city's page, and what can be said at the table. The rules are in src/sim/meeting.ts. */
const choosing = new WeakSet<Game>();
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const nameOf = (sim: Sim, g: Gang) => { const b = bossOf(outfitOf(sim, g)); return `${b ? sim.name(person(sim, b)) : 'Their boss'}, ${knownGang(sim, g) ? sim.factionName(g) : 'a gang you have not met'}`; };
const SAYS: Record<Temper, [string, string]> = {
  hothead: ['"Fine. But I\'m watching."', '"Not a chance. Sit down yourself."'], greedy: ['"If the money is there, so am I."', '"What\'s in it for me? Nothing."'],
  careful: ['"It keeps things quiet. Yes."', '"Too much can go wrong. No."'], proud: ['"I can respect that."', '"I don\'t answer to people like you."'],
};
function boss(g: Game, G: Gang, room: boolean): Row[] {
  const { sim } = g, m = meetingNow(sim)!, n = lean(sim, G), rows: Row[] = [{ h: nameOf(sim, G), n: vassal(sim, G) ? 'Yours' : n > 0 ? 'For' : 'Against', tone: (n > 0) === (m.motion !== 'you') ? 'cash' : 'bad' }];
  if (vassal(sim, G)) return rows;
  if (m.silenced.includes(G)) return [...rows, { p: 'Nobody is listening to them.' }];
  if (room) rows.push({ p: SAYS[outfitOf(sim, G).temper][n > 0 === (m.motion !== 'you') ? 0 : 1] });
  if (holding(sim, G)) return [...rows, { p: 'You are holding their secret. They vote your way.' }];
  if (m.pledged.includes(G)) return [...rows, { p: 'You have their vote.' }];
  const h = holdOf(sim, G), price = bribePrice(sim, G), scared = fear(sim, G) >= MEET.scare;
  if (h.favors) rows.push({ label: 'Call in a favor for their vote', note: `They owe you ${h.favors}`, run: () => callFavor(sim, G) });
  if (forSale(sim)) rows.push({ label: `Pay for their vote, ${money(price)}`, note: tooProud(sim, G) ? 'Too proud, as things stand' : 'Cash in hand', off: tooProud(sim, G) || sim.state.dirty < price, run: () => bribe(sim, G) });
  rows.push({ label: 'Lean on them', note: scared ? 'They are scared enough to fold' : 'They are not scared of you. This will go badly', run: () => threaten(sim, G) });
  if (room && !m.backed && forSale(sim)) rows.push({ label: 'Back them in front of the others', note: 'Their vote. Whoever is feuding with them won\'t like it', run: () => back_(sim, G) });
  const secret = secretOf(sim, G);
  if (room && secret) rows.push({ label: 'Call them out', note: `${secretText(sim, G)}. They lose their vote`, run: () => callOut(sim, G) });
  return rows;
}
/** How it stands, and what is being put to them. Choosing the motion needs a seat. */
function motionRows(g: Game): Row[] {
  const { sim } = g, m = meetingNow(sim)!, t = tally(sim), for_ = t.yes.length, against = voters(sim).length - for_;
  const rows: Row[] = [{ p: `${motionText(sim, m.motion, m.on)}. As it stands: ${for_} for, ${against} against, ${carries(sim) ? 'so it carries' : 'so it fails'}.` }];
  const others = m.motion === 'you' ? [] : motions(sim).filter(q => q.motion !== m.motion || q.on !== m.on), open = choosing.has(g);
  if (others.length) rows.push({ label: 'Put something else to them', on: open, note: open ? 'Tap to close' : 'Votes you already have are off', run: () => { if (open) choosing.delete(g); else choosing.add(g); } });
  if (open) rows.push(...others.map(q => ({ label: cap(motionText(sim, q.motion, q.on)), run: () => { choosing.delete(g); return propose(sim, q.motion, q.on); } })));
  return rows;
}
/** On the phone: when and where it is, how the votes stand, and the work that can be done beforehand. The rest happens in the room. */
export function meetingRows(g: Game): Row[] {
  const { sim } = g, m = meetingNow(sim), seat = place(sim);
  if (!m) return seat ? [{ h: 'The table', tone: 'you' }, { p: seat === 2 ? 'You head the table.' : 'You have a seat at the table. You choose what is put to it when it next meets.' }] : [];
  const days = m.day - sim.state.day;
  return [{ h: 'The bosses\' meeting', tone: m.motion === 'you' ? 'bad' : 'goal', n: days > 0 ? `in ${days} ${days === 1 ? 'day' : 'days'}` : 'tonight' },
    { p: `${days > 0 ? 'On the night' : 'Tonight'} from ${MEET.from - 12} PM at ${venue(sim)}.` },
    { label: 'Mark it on the map', run: () => { g.waypoint = { x: m.x, z: m.z, label: 'The bosses\' meeting' }; return 'Marked on your map.'; } },
    ...motionRows(g),
    { tip: 'Work on them before the night. A favor, cash, a threat or a secret gets a vote. Half carries it. Heading the table takes every boss, and cash won\'t buy it. If you stay away they vote without you, and what they agree doesn\'t bind you.' },
    ...table(sim).flatMap(G => boss(g, G, false))];
}
/** At the table. */
export function tableRows(g: Game, shoot: () => Result, leave: () => void): Row[] {
  const { sim } = g; if (!meetingNow(sim)) return [{ p: sim.state.x.meeting.last || 'They are getting up to leave.' }];
  const rows: Row[] = [...motionRows(g), ...table(sim).flatMap(G => boss(g, G, true)),
    { label: 'Call the vote', main: true, note: carries(sim) ? 'It carries' : 'It fails', run: () => { const r = vote(sim); leave(); return r; } },
    { label: 'Walk out', note: 'Nothing is agreed, and they take it badly', run: () => { const r = walkOut(sim); leave(); return r; } }];
  if (canStrike(sim)) rows.push({ label: 'Have your people open fire', note: 'Every boss at the table dies. Every gang goes to war with you, and it can\'t be undone', run: () => { leave(); return shoot(); } });
  return rows;
}
