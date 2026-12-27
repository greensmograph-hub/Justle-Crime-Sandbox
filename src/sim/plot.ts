/**
 * The story of a scenario, told in short calls and scenes.
 * Plots are driven by scenario JSON files in src/scenarios/ via scenarioRegistry.ts.
 */
import type { Length } from './lengths';
import { applyOneShotEffect, evalCondition, renderText } from './scenarioBlocks';
import { scenarioDefOf } from './scenarioRegistry';
import type { ScenarioFile } from './scenarioTypes';
import type { Sim } from './sim';

type Words = string | ((sim: Sim) => string);
export interface Beat {
  id: string;
  /** Who is calling, or what this is. */ from: Words;
  text: Words;
  /** Its moment has come. Left out, it comes up at once. */ when?(sim: Sim): boolean;
  /** What it changes, as it is heard. */ then?(sim: Sim): void;
}
export interface Plot {
  title: string;
  /** Said before the game is chosen. */ blurb: string;
  beats: Beat[];
  closing(sim: Sim): string[];
  /** What is true of the city from the start. */ setup?(sim: Sim): void;
}

export function closingOf(sim: Sim, def: ScenarioFile): string[] {
  const ctx = { title: def.title, day: sim.state.x.scenario.won || sim.state.x.scenario.lost || sim.state.day, goalWant: sim.state.x.scenario.want };
  const out: string[] = [];
  for (const line of def.closing) {
    if (typeof line === 'string') out.push(renderText(sim, line, ctx));
    else if (!line.when || evalCondition(sim, line.when)) out.push(renderText(sim, line.text, ctx));
  }
  return out;
}

function plotFromDef(def: ScenarioFile): Plot {
  return {
    title: def.title,
    blurb: def.blurb,
    setup: def.cityChanges?.length ? sim => { for (const ef of def.cityChanges!) applyOneShotEffect(sim, ef); } : undefined,
    beats: (def.beats ?? []).map(b => ({
      id: b.id,
      from: sim => renderText(sim, b.from, { title: def.title }),
      text: sim => renderText(sim, b.text, { title: def.title }),
      when: b.when ? sim => evalCondition(sim, b.when!) : undefined,
      then: b.then?.length ? sim => { for (const ef of b.then!) applyOneShotEffect(sim, ef); } : undefined,
    })),
    closing: sim => closingOf(sim, def),
  };
}

/** Compatibility map for Grow house lengths, built directly from the JSON scenario files. */
export const PLOTS: Record<string, Record<Length, Plot>> = {
  weed: {
    get quick() { return plotFromDef(scenarioDefOf('weed', 'quick')!); },
    get medium() { return plotFromDef(scenarioDefOf('weed', 'medium')!); },
    get full() { return plotFromDef(scenarioDefOf('weed', 'full')!); },
  },
};

export const plotOf = (sim: Sim): Plot | undefined => {
  const run = sim.state.x.scenario;
  const def = scenarioDefOf(run.id, run.length);
  return def ? plotFromDef(def) : undefined;
};

export interface Scene { from: string; text: string }

/** The next thing to be told, if its moment has come. Telling it happens once. Games begun before there were stories have none. */
export function nextScene(sim: Sim): Scene | null {
  const run = sim.state.x.scenario;
  const told = run.told;
  if (!told || run.won || run.lost) return null;

  // Event-queued phone calls come through the same channel.
  if (run.queuedScenes?.length) {
    const scene = run.queuedScenes.shift()!;
    sim.report(`${scene.from}: ${scene.text}`);
    return scene;
  }

  const def = scenarioDefOf(run.id, run.length);
  if (!def?.beats?.length) return null;
  const beat = def.beats.find(b => told[b.id] === undefined && (b.when ? evalCondition(sim, b.when) : true));
  if (!beat) return null;

  if (beat.prepare?.length) {
    for (const ef of beat.prepare) applyOneShotEffect(sim, ef);
  }
  told[beat.id] = sim.state.day;
  const scene = {
    from: renderText(sim, beat.from, { title: def.title }),
    text: renderText(sim, beat.text, { title: def.title }),
  };
  if (beat.then?.length) {
    for (const ef of beat.then) applyOneShotEffect(sim, ef);
  }
  sim.report(`${scene.from}: ${scene.text}`);
  return scene;
}
