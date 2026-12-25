import type { Game } from '../game/game';
import { FEDS } from '../sim/data';
import { money, type Sim } from '../sim/sim';
import { the } from '../sim/rivals';
import { called } from '../sim/rise';
import { WAR, WAYS_OUT, aftermath, barred, begin, buyGuns, buyOff, buyoffPrice, enemies, forces, odds, parley, payChest, pickTarget, sendMen, warNow, windowOpen, daysLeft, warrantComing, type By } from '../sim/war';
import { lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Row } from './panel';
import { sideTone } from './tone';

/** The war for the city on the phone, at the top of the Rivals page. The rules are in src/sim/war.ts. */
const asked = new WeakMap<Game, { corner: number; by: By } | null>();
const cap = (s: string) => s[0].toUpperCase() + s.slice(1), near5 = (n: number) => `${Math.round(n * 20) * 5}%`;
const going = (n: number) => (n >= WAR.edge ? 'Going your way' : n <= -WAR.edge ? 'Going badly' : 'In the balance');
const inDays = (sim: Sim) => `${daysLeft(sim)} ${daysLeft(sim) === 1 ? 'day' : 'days'}`;
/** Where the window stands: whether the warrant is coming, and what would stop it. */
function standing(sim: Sim) {
  const f = sim.state.x.feds; if (f.indicted) return `There is a warrant for you already. A lawyer can still get it thrown out.`;
  return warrantComing(sim) ? `You are at the top of the federal list. In ${inDays(sim)} there is a warrant, unless you get the file under ${WAR.warrant}. It is at ${Math.round(f.file)}.` : `The file is down to ${Math.round(f.file)}. As it stands they cannot get a warrant signed. They ask in ${inDays(sim)}.`;
}

/** Offering it, with a warning to say yes to. */
function offer(g: Game): Row[] {
  const { sim } = g, f = forces(sim)[0]; if (!f || aftermath(sim)) return [];
  const { c } = f, who = called(sim, c), sure = asked.get(g);
  if (sure?.corner === c.corner) {
    return [{ h: 'No going back', tone: 'bad' }, { p: `${sure.by === 'you' ? 'You start it under your own name. The reward is bigger, and the federal agents have you from the first hour.' : `${cap(who)} start it and run it their own way. You are less exposed for ${WAR.exposed} days, win less, and they may turn on you.`}` },
      { p: `Gangs pick sides and territory changes hands. Shops shut at ${WAR.shut - 12} PM and police fill the streets. It lasts up to ${WAR.days} days. Win, lose or settle, you then go to the top of the federal list with ${WAR.window} days to act.` },
      { label: 'Yes, start the war', main: true, tone: 'bad', note: 'There is no calling it off', run: () => { asked.set(g, null); return begin(sim, c, sure.by); } },
      { label: 'Not yet', run: () => { asked.set(g, null); } }];
  }
  const why = barred(sim, c, 'you'), shy = barred(sim, c, 'crew');
  return [{ h: 'The war for the city', tone: 'bad' }, { p: why ? `${cap(who)} are not ready. ${why}` : `${cap(who)} are strong enough to take on every gang in town.` },
    ...(why ? [] : [{ label: 'Start it yourself', note: 'Bigger reward. The feds have your name right away', run: () => { asked.set(g, { corner: c.corner, by: 'you' as const }); } },
      { label: 'Advise them to start it', note: shy ?? 'Less exposure at first. They make their own choices', off: !!shy, run: () => { asked.set(g, { corner: c.corner, by: 'crew' as const }); } }])];
}
function running(g: Game): Row[] {
  const { sim } = g, w = warNow(sim)!, c = sim.state.x.rivals.crews.find(q => q.corner === w.crew)!, f = w.flash, day = sim.state.day - w.since + 1, cash = sim.state.dirty;
  const rows: Row[] = [{ h: 'The war for the city', tone: 'bad', n: `day ${day} of ${WAR.days}` },
    { meters: [{ label: going(w.score), n: Math.max(0, w.score + WAR.win), of: WAR.win * 2, value: `${Math.round(w.score)}`, tone: w.score >= WAR.edge ? 'cash' : w.score <= -WAR.edge ? 'bad' : 'goal' }] },
    { p: `${cap(called(sim, c))} ${w.by === 'you' ? 'follow your lead' : 'run it'}. The next fight goes your way about ${near5(odds(sim))} of the time.${w.by === 'crew' && !w.named ? ' Your name is not out yet.' : ''}` }];
  if (w.ask) rows.push({ label: `Give them ${money(WAR.chest)} for the war`, main: true, off: cash < WAR.chest, note: `They asked. ${Math.max(1, Math.ceil(w.ask.until - sim.now()))}h left`, run: () => payChest(sim) });
  if (f && !f.done) rows.push({ label: `Fight at ${sim.city.corners[f.corner].name}`, main: true, note: `${the(sim, f.gang)} are there today. Clear them out yourself`, run: () => { g.waypoint = { ...lotPoint(g.city.lots[f.lot], 0), label: 'Flashpoint' }; return 'Marked on your map.'; } });
  rows.push({ label: `Buy them guns, ${money(WAR.crate)}`, note: `${w.crates} of ${WAR.crates} crates. Better odds`, off: cash < WAR.crate || w.crates >= WAR.crates, run: () => buyGuns(sim) },
    { label: 'Send guards', note: w.helped === sim.state.day ? 'They went today' : 'Up to two, for the next fight', off: w.helped === sim.state.day, run: () => sendMen(sim) });
  for (const o of enemies(sim)) {
    const G = o.gang, price = buyoffPrice(sim, G), t = sim.state.x.rivals.talk;
    rows.push({ h: `Against you: ${sim.factionName(G)}`, tone: sideTone(G), n: `${o.members.length} people` },
      ...(w.by === 'you' ? [{ label: 'Go for them next', on: w.target === G, run: () => pickTarget(sim, G) }] : []),
      { label: `Buy them off, ${money(price)}`, note: 'They make peace and pull out', off: cash < price, run: () => buyOff(sim, G) },
      t?.gang === G ? { p: 'Their boss is coming to the table. Agree no attacks, and they are out of it.' } : { label: 'Broker a peace', note: 'A sit-down with their boss. Agree no attacks', off: !!t, run: () => parley(sim, G) });
  }
  const allies = Object.entries(w.sides).filter(([, s]) => s === 'with').map(([k]) => sim.factionName(+k as 1)), out = Object.entries(w.sides).filter(([, s]) => s === 'out').map(([k]) => sim.factionName(+k as 1));
  if (allies.length) rows.push({ p: `On your side: ${allies.join(', ')}.` });
  if (out.length) rows.push({ p: `Staying out: ${out.join(', ')}.` });
  rows.push({ h: 'What happened' }, ...w.log.map(p => ({ p })), { tip: `Putting their people down, taking their shops and emptying a safehouse count too. After ${WAR.days} days it ends however it stands.` });
  return rows;
}
function after(g: Game): Row[] {
  const { sim } = g, a = aftermath(sim)!;
  return [{ h: 'After the war', tone: a.outcome === 'lost' ? 'bad' : 'cash', n: a.outcome }, { p: `${a.text}.` },
    ...(windowOpen(sim) ? [{ p: standing(sim) },
      ...WAYS_OUT.map(way => { const off = way.off?.(sim); return { label: way.label, note: off ?? way.note, off: !!off, run: () => way.take(sim) }; }),
      { tip: `A lawyer on the Feds page takes ${FEDS.lawyer.off} off, and burning their file takes ${FEDS.file.off}. New crimes put it back.` }] : [])];
}
export const warRows = (g: Game): Row[] => (warNow(g.sim) ? running(g) : aftermath(g.sim) ? after(g) : offer(g));
export const warScreen: Screen = {
  hud(g) {
    const w = warNow(g.sim); if (w) return [{ text: `War for the city, day ${g.sim.state.day - w.since + 1}: ${going(w.score).toLowerCase()}`, tone: 'bad' }];
    if (!windowOpen(g.sim) || g.sim.state.x.feds.indicted) return [];
    return [warrantComing(g.sim) ? { text: `Federal warrant in ${inDays(g.sim)}`, tone: 'bad' } : { text: `Warrant held off, ${inDays(g.sim)} to go`, tone: 'cash' }];
  },
};
