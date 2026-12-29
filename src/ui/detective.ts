/** Talking to a detective, and what the phone and the City Hall clerk say about them. */
import { sleuthIdOf, whereIs } from '../game/detective';
import type { Game } from '../game/game';
import { CASE, MOTIVES, askAbout, canExpose, clean, complain, enemies, expose, handOverSnitch, hitOdds, nameOfSleuth, outbidGang, partners, payOff, recover, refuse, sellWord, sendAfter, setAgainst, setCount, sleuth, sleuths, sore, takeJob, thefts, wanted, type Sleuth } from '../sim/detective';
import { detTalkLine } from '../sim/detectiveflavor';
import type { Gang } from '../sim/data';
import { filesOf } from '../sim/nemesis';
import { knowsGangOps } from '../sim/gangops';
import { outfitOf } from '../sim/rivals';
import { crewsFor, handsFor, wont } from '../sim/scores';
import { money } from '../sim/sim';
import { knownGang } from '../sim/unlocks';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Row, View } from './panel';

const signed = (n: number) => (n > 0 ? '+' : '') + Math.round(n);
const mood = (d: Sleuth) => (d.move?.kind === 'watch' ? 'Watching you' : d.move ? 'Waiting on your answer' : d.stage ? 'Has their eye on you' : 'Not looking your way');
const sides = (g: Game, d: Sleuth) => (d.known ? [...partners(g.sim, d).map(o => `Works with ${nameOfSleuth(o)}`), ...enemies(g.sim, d).map(o => `Against ${nameOfSleuth(o)}`)].join(' · ') : '');

/** What is on the table right now. */
function offer(g: Game, d: Sleuth): Row[] {
  const { sim } = g, m = d.move; if (!m || m.kind === 'watch') return [];
  const hours = Math.max(1, Math.ceil(m.until - sim.now())), head: Row = { h: 'On your case', tone: 'bad', n: `${hours} hours` };
  if (m.kind === 'price') return [head, { label: 'Pay them to look elsewhere', main: true, note: `${money(m.price)} cash`, off: sim.state.dirty < m.price, run: () => payOff(sim, d.id) }, { label: 'Turn them down', note: 'They leave, and it costs more next time', run: () => refuse(sim, d.id) }];
  if (m.kind === 'name') return [head, { p: 'Tell them about a gang, below, or they take you in.' }];
  return [head, { label: 'Take the job', main: true, note: `${money(CASE.job)}, and they forget about you · It may be a setup`, run: () => takeJob(sim, d.id) }, { label: 'Pass', run: () => refuse(sim, d.id) }];
}
function view(g: Game, d: Sleuth): View {
  const { sim } = g, M = MOTIVES[d.motive], ok = clean(sim), lost = thefts(sim).reduce((n, t) => n + t.cash, 0), angry = sore(sim).length, gangs = ([...new Set(sim.state.biz.filter(b => b.faction > 0).map(b => b.faction))] as Gang[]).filter(f => knownGang(sim, f));
  d.met = true; d.visit = null;
  const gangLines: Row[] = [
    ...(d.focusGang ? [{ p: `Currently investigating the ${sim.factionName(d.focusGang)}, taking some heat off you.` }] : []),
    ...(d.known && d.backedBy ? [
      { p: `Word is the ${sim.factionName(d.backedBy)} have ${d.last} on their payroll.` },
      { label: `Outbid the ${sim.factionName(d.backedBy)} ($600)`, note: 'Gets them off the gang\'s payroll and gives you hard proof', off: sim.state.dirty < 600, run: () => outbidGang(sim, d.id) },
    ] : []),
  ];
  const snitchGangs = !M.crooked ? gangs.filter(f => filesOf(sim, f).some(q => q.snitch === 'player')) : [];
  const rows: Row[] = [...offer(g, d), { p: detTalkLine(d.motive, d.known, d.lean) }, { p: d.known ? `${M.label}. ${M.note}.` : 'You do not know what drives them yet. Ask around: a shopkeeper who trusts you will have heard.' }, { p: `${mood(d)}.${sides(g, d) ? ` ${sides(g, d)}.` : ''}` }, ...gangLines,
    { h: 'Police help', tone: 'goal' }, { p: ok ? 'Your name is clean, so they will take your side.' : 'Keep heat low and stay out of trouble for three days, and they will help with thefts and gangs.' },
    { label: 'Report a theft', note: lost ? `${money(lost)} missing` : 'Nothing of yours is missing', off: !ok || !lost, run: () => recover(sim, d.id) },
    { label: 'Complain about a gang', note: angry ? 'They raid one of its shops' : 'No gang is bothering you', off: !ok || !angry, run: () => complain(sim, d.id) },
    ...gangs.map((f): Row => {
      const strongTip = !M.crooked && (outfitOf(sim, f).found || knowsGangOps(sim, f));
      return { label: `Tell them about the ${sim.factionName(f)}`, note: strongTip ? 'You have real intel — they will arrest a key leader' : 'They pay for it, and the gang will not like it', run: () => sellWord(sim, d.id, f) };
    }),
    ...snitchGangs.map((f): Row => ({ label: `Hand over your informant in ${sim.factionName(f)}`, main: true, note: 'Triggers a major sting: arrests their Boss + ops staff and clears heat on you', run: () => handOverSnitch(sim, d.id, f) }))];
  const others = sleuths(sim).filter(o => o !== d);
  if (others.length) rows.push({ h: 'The others', tone: 'net' }, ...others.map((o): Row => ({ label: `Tell them something about ${o.last}`, note: d.known && o.known ? (partners(sim, d).includes(o) ? 'Partners. Money you gave one could split them' : 'Rivals. They can call the other off') : 'You do not know how they stand', run: () => setAgainst(sim, d.id, o.id) })));
  return { title: nameOfSleuth(d), tone: 'bad', sub: `${d.first} ${d.last} · city detective · trust ${signed(d.rel)}`, rows };
}
/** The rows for one on the City page: where they are, and the ways to be rid of them. */
function phoneRows(g: Game, d: Sleuth): Row[] {
  const { sim } = g, lot = whereIs(g, d);
  const gangNote = d.focusGang ? ` · Hunting ${sim.factionName(d.focusGang)}` : d.known && d.backedBy ? ` · Paid by ${sim.factionName(d.backedBy)}` : '';
  const rows: Row[] = [{ label: `${nameOfSleuth(d)}${d.known ? `, ${MOTIVES[d.motive].label.toLowerCase()}` : ''}`, note: `${mood(d)}${gangNote}${sides(g, d) ? ` · ${sides(g, d)}` : ''} · ${lot === null ? 'Off the street until 11 AM' : 'Mark on the map'}`, off: lot === null, run: () => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot!)], -1), label: nameOfSleuth(d) }; return `${nameOfSleuth(d)} is marked on your map.`; } }];
  if (MOTIVES[d.motive].crooked && d.proof.length) rows.push({ label: 'Take it to the papers', note: `${Math.min(CASE.proof, d.proof.length)} of ${CASE.proof} things against ${d.last} · Ends their career, without a shot`, off: !canExpose(d), run: () => expose(sim, d.id) });
  if (d.hit) rows.push({ p: `Your people are on their way to ${d.last}.` });
  else {
    const crews = crewsFor(sim).filter(c => !wont(sim, c)), mine = handsFor(sim).slice(0, 2);
    rows.push(...crews.map((c): Row => ({ label: `Have ${sim.name(sim.state.people[c.boss])}'s crew take ${d.last} out`, tone: 'bad', note: `${money(CASE.hit)} · ${Math.round(hitOdds(0) * 100)}% · Brings every officer in the city`, off: sim.state.dirty < CASE.hit, run: () => sendAfter(sim, d.id, c.corner) })));
    if (mine.length) rows.push({ label: `Send ${mine.map(p => p.first).join(' and ')} after ${d.last}`, tone: 'bad', note: `${Math.round(hitOdds(mine.length) * 100)}% · Brings every officer in the city`, run: () => sendAfter(sim, d.id, -1, mine.map(p => p.id)) });
  }
  return rows;
}
export function detectiveRows(g: Game): Row[] {
  const { sim } = g, x = sim.state.x.detective, n = wanted(sim), met = sleuths(sim).filter(d => d.met || d.visit);
  return [{ h: n > 1 ? 'Detectives' : 'Detective', tone: 'bad' }, ...(met.length ? met.flatMap(d => phoneRows(g, d)) : [{ p: x.due.length ? `Nobody is on the desk. A replacement is due on day ${Math.min(...x.due)}.` : 'Nobody has introduced themselves yet.' } as Row]),
    { p: 'How many work this city:' }, { row: [1, 2, 3].map(k => ({ label: ['One', 'Two', 'Three'][k - 1], on: n === k, run: () => { setCount(sim, k); } })) }];
}

export const detectiveScreen: Screen = {
  meet(g, a) { const id = sleuthIdOf(a), d = id === undefined ? undefined : sleuth(g.sim, id); return d ? view(g, d) : null; },
  shop(g, b, p) {
    const { sim } = g; if (b.faction > 0 || p.rel < CASE.askTrust) return [];
    const dist = sim.district(b.lot), askedToday = (sim.state.x.detective.asked?.[p.id] ?? -1) === sim.state.day;
    const rows: Row[] = sleuths(sim)
      .filter(d => d.met && d.district === dist && (!d.known || (MOTIVES[d.motive].crooked && !d.proof.includes(`word ${p.id}`) && d.proof.filter(q => q.startsWith('word ')).length < CASE.maxRumors)))
      .map(d => ({ label: `What do you hear about ${nameOfSleuth(d)}?`, note: askedToday ? 'Already asked today' : 'Local word on what drives them', off: askedToday, run: () => askAbout(sim, d.id, p) }));
    return rows.length ? [{ h: 'The detective', tone: 'bad' }, ...rows] : [];
  },
};
