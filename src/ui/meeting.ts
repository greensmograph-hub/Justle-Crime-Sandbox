import type { Game } from '../game/game';
import { fear, vassal } from '../sim/bosses';
import { holdOf, holding, secretOf, secretText } from '../sim/leverage';
import { MEET, back_, bribe, bribePrice, callFavor, callOut, canStrike, carries, forSale, lean, meetingNow, motionText, motions, place, propose, table, tally, threaten, tooProud, voters, vote, walkOut, venue } from '../sim/meeting';
import { money, type Sim } from '../sim/sim';
import { bossOf, outfitOf, person, type Temper } from '../sim/rivals';
import type { Gang } from '../sim/data';
import { knownGang } from '../sim/unlocks';
import type { Actor } from '../game/actors';
import { sideTone } from './tone';
import { quoted, type Spoken, type Talk } from './talk';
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
/** What a boss says to where things stand. */
const stance = (sim: Sim, G: Gang) => { const m = meetingNow(sim)!; return SAYS[outfitOf(sim, G).temper][lean(sim, G) > 0 === (m.motion !== 'you') ? 0 : 1]; };
const spoken = (G: Gang, text: string): Spoken => ({ by: String(G), text: text.replace(/"/g, '') });
/** Those still being listened to. */
const speakers = (sim: Sim) => { const m = meetingNow(sim); return m ? table(sim).filter(G => !vassal(sim, G) && !m.silenced.includes(G)) : []; };
function boss(g: Game, G: Gang, room: boolean, hear: Hear = () => {}): Row[] {
  const { sim } = g, m = meetingNow(sim)!, n = lean(sim, G), rows: Row[] = [{ h: nameOf(sim, G), n: vassal(sim, G) ? 'Yours' : n > 0 ? 'For' : 'Against', tone: (n > 0) === (m.motion !== 'you') ? 'cash' : 'bad' }];
  if (vassal(sim, G)) return rows;
  if (m.silenced.includes(G)) return [...rows, { p: 'Nobody is listening to them.' }];
  if (holding(sim, G)) return [...rows, { p: 'You are holding their secret. They vote your way.' }];
  if (m.pledged.includes(G)) return [...rows, { p: 'You have their vote.' }];
  const h = holdOf(sim, G), price = bribePrice(sim, G), scared = fear(sim, G) >= MEET.scare;
  /** At the table they answer for themselves. */
  const asked = (run: () => Result, yes?: string, no?: string) => () => { const r = run(); // What the rules put in quotes is theirs to say; anything else is something that happens.
    if (room && meetingNow(sim)) hear(...(quoted(r.text) ? [spoken(G, r.text)] : [spoken(G, (r.ok ? yes : no) ?? stance(sim, G)), { by: '', text: r.text }])); return r; };
  if (h.favors) rows.push({ label: 'Call in a favor for their vote', note: `They owe you ${h.favors}`, run: asked(() => callFavor(sim, G), 'A debt is a debt.') });
  if (forSale(sim)) rows.push({ label: `Pay for their vote, ${money(price)}`, note: tooProud(sim, G) ? 'Too proud, as things stand' : 'Cash in hand', off: tooProud(sim, G) || sim.state.dirty < price, run: asked(() => bribe(sim, G), 'For that much, you have it.', 'Put your money away.') });
  rows.push({ label: 'Lean on them', note: scared ? 'They are scared enough to fold' : 'They are not scared of you. This will go badly', run: asked(() => threaten(sim, G), 'All right. All right.', 'You just threatened me at this table?') });
  if (room && !m.backed && forSale(sim)) rows.push({ label: 'Back them in front of the others', note: 'Their vote. Whoever is feuding with them won\'t like it', run: asked(() => back_(sim, G), 'I won\'t forget that.') });
  const secret = secretOf(sim, G);
  if (room && secret) rows.push({ label: 'Call them out', note: `${secretText(sim, G)}. They lose their vote`, run: asked(() => callOut(sim, G), 'That\'s a lie.') });
  // Which boss a button is about only shows on their tab, so none of them become numbered replies.
  return room ? rows.map(r => ('label' in r ? { ...r, choice: false } : r)) : rows;
}
/** How it stands, and what is being put to them. Choosing the motion needs a seat. */
function motionRows(g: Game, hear: Hear = () => {}): Row[] {
  const { sim } = g, m = meetingNow(sim)!, t = tally(sim), for_ = t.yes.length, against = voters(sim).length - for_;
  const rows: Row[] = [{ p: `${motionText(sim, m.motion, m.on)}. As it stands: ${for_} for, ${against} against, ${carries(sim) ? 'so it carries' : 'so it fails'}.` }];
  const others = m.motion === 'you' ? [] : motions(sim).filter(q => q.motion !== m.motion || q.on !== m.on), open = choosing.has(g);
  if (others.length) rows.push({ label: 'Put something else to them', on: open, note: open ? 'Tap to close' : 'Votes you already have are off', run: () => { if (open) choosing.delete(g); else choosing.add(g); } });
  if (open) rows.push(...others.map(q => ({ label: cap(motionText(sim, q.motion, q.on)), run: () => { choosing.delete(g); const r = propose(sim, q.motion, q.on); if (r.ok) hear(...speakers(sim).map(G => spoken(G, stance(sim, G)))); return r; } })));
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
type Hear = (...lines: Spoken[]) => void;
/** The sit-down in the conversation window, with whoever you walked up to speaking first. */
export function tableTalk(g: Game, at: Actor): Talk {
  const { sim } = g, m = meetingNow(sim), all = speakers(sim), first = all.find(G => G === at.gang);
  const who = [...(first ? [first] : []), ...all.filter(G => G !== first)];
  return {
    key: `meeting:${m?.day}:${m?.place}`, role: 'At the table',
    who: who.length ? who.map(G => { const b = bossOf(outfitOf(sim, G)); return { id: String(G), name: b ? sim.name(person(sim, b)) : 'Their boss', tone: sideTone(G) }; }) : [{ id: 'table', name: 'The table' }],
    greet: () => m ? [{ by: '', text: `On the table: ${motionText(sim, m.motion, m.on)}.` }, ...who.map(G => spoken(G, stance(sim, G)))] : [],
    // The game is paused behind the window, so turning to whoever speaks is all the camera has to do.
    speaking: id => { const a = g.crowd.list.find(q => q.kept === 'meet' && q.role === 'boss' && q.gang === Number(id)), p = g.player; if (a) p.yaw = Math.atan2(p.x - a.x, p.z - a.z); },
  };
}
/** At the table. */
export function tableRows(g: Game, shoot: () => Result, leave: () => void, hear: Hear = () => {}): Row[] {
  const { sim } = g; if (!meetingNow(sim)) return [{ p: sim.state.x.meeting.last || 'They are getting up to leave.' }];
  const rows: Row[] = [...motionRows(g, hear),
    { label: 'Call the vote', main: true, choice: true, say: 'Let\'s vote.', note: carries(sim) ? 'It carries' : 'It fails', run: () => { const r = vote(sim); leave(); return r; } },
    { label: 'Walk out', choice: true, say: 'We\'re done here.', note: 'Nothing is agreed, and they take it badly', run: () => { const r = walkOut(sim); leave(); return r; } }];
  if (canStrike(sim)) rows.push({ label: 'Have your people open fire', choice: true, tone: 'bad', say: 'Now.', note: 'Every boss at the table dies. Every gang goes to war with you, and it can\'t be undone', run: () => { leave(); return shoot(); } });
  return [...rows, ...table(sim).flatMap(G => boss(g, G, true, hear))];
}
