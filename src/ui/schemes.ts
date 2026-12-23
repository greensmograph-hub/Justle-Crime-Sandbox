import type { Game } from '../game/game';
import { isWaiting, meetingPoint } from '../game/schemes';
import { CREW, captainFor, memberOf, scheming } from '../sim/crew';
import { FATES, SCHEMES, SCHEMES_AT, aim, blocked, callOff, cant, captainOf, choose, ideas, oddsOf, refund, runOf, start, stepOf, targets, type Choice, type SchemeId } from '../sim/schemes';
import { money, type Person } from '../sim/sim';
import type { Screen } from './features';
import type { Action, Panel, Row, View } from './panel';

const hours = (n: number) => `${Math.max(1, Math.ceil(n))}h`;
/** Takes the player back to the phone page they came from. */
const back = (panel: Panel, to: (() => View) | null): Row => ({ label: 'Back', run: () => { if (to) panel.open(to); else panel.close(); } });

/** One answer to the captain, with everything that hangs on it. */
function answer(g: Game, c: Choice, i: number, face: boolean): Action {
  const { sim } = g, r = runOf(sim)!, n = oddsOf(sim, r, c, face), no = cant(sim, c), price = [c.cost ? money(c.cost) : '', c.goods ? `goods worth ${money(c.goods)}` : ''].filter(Boolean).join(' and ') || 'Free';
  const after = [c.edge ? 'makes the rest easier' : '', c.heat ? 'brings police heat' : ''].filter(Boolean).join(', ');
  return { label: c.label, tone: c.odds === undefined || n >= 0.85 ? 'cash' : n >= 0.7 ? 'goal' : 'bad', off: !!no, run: () => choose(sim, i, face),
    note: `${c.note}. ${price} · ${c.hours}h · ${c.odds === undefined ? 'nothing can go wrong' : `${Math.round(n * 100)}% chance. If it goes wrong, ${c.bad!.map(f => FATES[f]).join(' or ')}`}${after ? ` · ${after}` : ''}${no ? ` · ${no}` : ''}` };
}
/** The scheme that is under way: what the captain wants to know, or how long until they call. */
function running(g: Game, face: boolean): Row[] {
  const { sim } = g, r = runOf(sim)!, p = captainOf(sim, r), at = meetingPoint(g), rows: Row[] = [{ p: `${sim.name(p)} is running it. What it’s about: ${aim(sim, r)}. ${money(r.spent)} spent so far.` }];
  const steps = SCHEMES[r.id].steps.length, took = r.asks ? 0 : stepOf(r).choices[r.choice].hours, left = Math.max(0, r.until - sim.now());
  // How far along the whole job is, then the step being worked on.
  rows.push({ meters: [{ label: 'Scheme', n: r.step + (took ? 1 - Math.min(1, left / took) : 0), of: steps, value: `step ${r.step + 1} of ${steps}`, tone: 'goal' }, ...(took ? [{ label: 'This step', n: took - left, of: took, value: `${hours(left)} left`, tone: 'you' as const }] : [])] });
  if (!r.asks) return [...rows, { p: `"${stepOf(r).choices[r.choice].label}." You'll hear from them in about ${hours(r.until - sim.now())}.` }];
  rows.push({ p: `"${r.says ? `${r.says} ` : ''}${stepOf(r).ask}"` }, ...stepOf(r).choices.map((c, i) => answer(g, c, i, face)));
  if (face) rows.push({ p: `Talking it through in person adds ${SCHEMES_AT.face}% to the odds.` });
  else if (at) rows.push({ label: `Talk it through with ${p.first} in person`, note: `Outside ${sim.lotName(at.lot)} · adds ${SCHEMES_AT.face}% to the odds`, run: () => { g.waypoint = { x: at.x, z: at.z, label: `${p.first}, outside ${sim.lotName(at.lot)}` }; return 'Marked on your map. They will wait.'; } });
  return [...rows, { label: 'Call it off', note: `${money(refund(r))} back. Nothing else comes of it`, run: () => callOff(sim) }];
}
const title = (g: Game) => { const r = runOf(g.sim)!; return { h: SCHEMES[r.id].name, tone: 'goal' as const, n: `${r.step + 1} / ${SCHEMES[r.id].steps.length}` }; };

/** A scheme that has not started: what it is, who would run it, and what to go after. */
function offer(g: Game, id: SchemeId, home: Row): View {
  const { sim } = g, S = SCHEMES[id], r = runOf(sim); if (r?.id === id) return { title: S.name, sub: aim(sim, r), rows: [title(g), ...running(g, false), { h: '' }, home] };
  const why = blocked(sim, id), p = captainFor(sim, S.post), all = why ? [] : targets(sim, id), least = S.steps.reduce((n, s) => n + Math.min(...s.choices.map(c => c.hours)), 0), most = S.steps.reduce((n, s) => n + Math.max(...s.choices.map(c => c.hours)), 0);
  return { title: S.name, sub: `You have ${money(sim.state.dirty)} cash`, rows: [{ p: `${S.note}.` }, { p: `${money(S.start)} to begin, and more along the way. ${S.steps.length} steps, about ${least} to ${most} hours of work. Until it is over ${p ? p.first : 'your captain'} does nothing else, and their help for the rest of your crew stops.` },
    { h: S.target, tone: 'goal' }, ...(why ? [{ p: `${why}.` }] : all.map(t => ({ label: t.label, note: t.note, off: sim.state.dirty < S.start, run: () => start(sim, id, t.id) }))), { h: '' }, home] };
}
const line = (g: Game, id: SchemeId, panel: Panel): Row => { const why = blocked(g.sim, id), S = SCHEMES[id]; return { label: S.name, note: `${why ?? `${money(S.start)} to begin`} · ${S.note}`, off: !!why, run: () => { const from = panel.view; panel.open(() => offer(g, id, back(panel, from))); } }; };

/** Long jobs that captains run, with choices along the way. */
export const schemesScreen: Screen = {
  meet: (g, a) => { if (!isWaiting(g, a)) return null; const r = runOf(g.sim)!; return { title: g.sim.name(a.person!), tone: 'you', sub: `${SCHEMES[r.id].name} · You have ${money(g.sim.state.dirty)} cash`, rows: [title(g), ...running(g, r.asks)] }; },
  page: {
    Empire(g, panel) {
      const { sim } = g, { run, past } = sim.state.x.schemes, all = ideas(sim); if (!run && !all.length && !past.length) return [];
      const rows: Row[] = run ? [title(g), ...running(g, false)] : [{ h: 'Schemes', tone: 'goal' }, { tip: all.length ? 'Long jobs your captains can run for you, one at a time.' : 'Long jobs for captains. You have none right now.' }, ...all.map(id => line(g, id, panel))];
      return past.length ? [...rows, { h: 'How it went', tone: 'plain' }, ...past.slice(0, 4).map(q => ({ mem: [`Day ${q.day}`, `${SCHEMES[q.id].name}. ${q.text}`] as [string, string] }))] : rows;
    },
  },
  crew(g, p: Person, panel) {
    const { sim } = g, post = memberOf(sim, p).captain; if (scheming(sim, p)) return [title(g), ...running(g, false)];
    if (!post) return memberOf(sim, p).level >= CREW.captain ? [{ p: 'Every captain also knows a scheme or two: long jobs they can run for you.' }] : [];
    return [{ h: 'Schemes', tone: 'goal' }, ...ideas(sim).filter(id => SCHEMES[id].post === post).map(id => line(g, id, panel))];
  },
  hud(g) { const r = runOf(g.sim); return r?.asks ? [{ text: `${captainOf(g.sim, r).first} needs an answer: ${SCHEMES[r.id].name}`, tone: 'goal' }] : []; },
};
