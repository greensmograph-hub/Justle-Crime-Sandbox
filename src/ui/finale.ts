/** The screen at the end of a goal or of a story: how it went, what was done on the way, and where to go next. */
import { endLine, runName } from '../game/scenarios';
import { nextScene, plotOf, type Scene } from '../sim/plot';
import { scenarioDefOf } from '../sim/scenarioRegistry';
import type { Game } from '../game/game';
import { runRecord } from '../sim/record';
import { runOver } from '../sim/endings';
import type { Sim } from '../sim/sim';
import type { Action, Panel, View } from './panel';
import type { Tone } from './tone';

export interface Finale { title: string; line: string; /** How the story ends, a paragraph each. */ story?: string[]; tone?: Tone; buttons: Action[]; /** What shutting it does, as its button says. */ close?: string }
/** For any ending. The figures are the player's whole game so far. */
export function finaleView(sim: Sim, f: Finale): View {
  const record = runRecord(sim);
  return { title: f.title, tone: f.tone ?? 'cash', skin: 'finale', close: f.close ?? 'Keep playing', rows: [{ total: f.line, tone: f.tone ?? 'cash' }, ...(f.story ?? []).map(p => ({ p })), { h: 'What you did', tone: 'goal' }, { pairs: record }, { row: f.buttons }] };
}
export function showScenarioEnd(g: Game, panel: Panel, mainMenu: () => void) {
  const sim = g.sim, run = sim.state.x.scenario, s = scenarioDefOf(run.id, run.length);
  run.show = false;
  if (!s) return;
  const line = endLine(sim), lost = !!run.lost;
  g.sfx(lost ? 'deny' : 'mail');
  const name = runName(sim), story = run.told ? plotOf(sim)?.closing(sim) : undefined;
  panel.root(() => finaleView(sim, { story, title: lost ? `${name}: it is over` : `${name} complete`, line: `${line[0].toUpperCase()}${line.slice(1)}`, tone: lost ? 'bad' : 'cash', buttons: [{ label: 'Main menu', note: 'Your game is saved', run: mainMenu }] }));
}
/** A call or a scene from the story. */
export function showScene(g: Game, panel: Panel, scene: Scene) {
  g.sfx('mail');
  panel.root(() => ({ title: scene.from, tone: 'goal', close: 'Carry on', rows: [{ p: scene.text }] }));
}
/** Tells the next part of the story, if its moment has come and the player has a moment for it. */
export function tellStory(g: Game, show: (f: () => void) => void, panel: Panel) {
  if (g.wanted || g.driving || g.riding || g.drone.on) return;
  const scene = nextScene(g.sim);
  if (scene) show(() => showScene(g, panel, scene));
}
/** A game that has ended for good. Shutting it goes to the title screen, as does the first button. */
export function showRunEnd(g: Game, panel: Panel, title: () => void, back?: () => void) {
  const sim = g.sim, end = runOver(sim)!;
  g.sfx('done');
  panel.root(() => finaleView(sim, { title: end.title, line: end.text, tone: 'goal', close: 'Title screen', buttons: [{ label: 'Back to the title screen', main: true, note: 'Your game is saved', run: title }, ...(back ? [{ label: 'Go back to before you left', note: 'The game as it was as you set out', run: back }] : [])] }));
}
