/** The screen at the end of a goal or of a story: how it went, what was done on the way, and where to go next. */
import { endLine, offered } from '../game/scenarios';
import type { Game } from '../game/game';
import { runRecord } from '../sim/record';
import type { Sim } from '../sim/sim';
import type { Action, Panel, View } from './panel';
import type { Tone } from './tone';

export interface Finale { title: string; line: string; /** How the story ends, a paragraph each. */ story?: string[]; tone?: Tone; buttons: Action[]; /** What shutting it does, as its button says. */ close?: string; /** It can't be shut: there is no game behind it. */ stay?: boolean }
/** For any ending. The figures are the player's whole game so far. */
export function finaleView(sim: Sim, f: Finale): View {
  const record = runRecord(sim);
  return { title: f.title, tone: f.tone ?? 'cash', skin: 'finale', stay: f.stay, close: f.close ?? 'Keep playing', rows: [{ total: f.line, tone: f.tone ?? 'cash' }, ...(f.story ?? []).map(p => ({ p })), { h: 'What you did', tone: 'goal' }, { pairs: record }, { row: f.buttons }] };
}
export function showScenarioEnd(g: Game, panel: Panel, mainMenu: () => void) {
  const sim = g.sim, run = sim.state.x.scenario, s = offered(run.id);
  run.show = false;
  if (!s) return;
  const line = endLine(sim), lost = !!run.lost;
  g.sfx(lost ? 'deny' : 'mail');
  panel.root(() => finaleView(sim, { title: lost ? `${s.name}: it is over` : `${s.name} complete`, line: `${line[0].toUpperCase()}${line.slice(1)}`, tone: lost ? 'bad' : 'cash', buttons: [{ label: 'Main menu', note: 'Your game is saved', run: mainMenu }] }));
}
