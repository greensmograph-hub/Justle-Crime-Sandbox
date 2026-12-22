import { CRAFT, TASK, canWork, trimmed, watered, wetness, workByHand, type Task } from '../sim/craft';
import { FURN, ITEMS, type Item } from '../sim/data';
import { dexterity } from '../sim/needs';
import type { Furn } from '../sim/sim';
import { CraftView } from '../ui/craft';
import { VERB, newJob, titleOf } from './craftRules';
import type { Play } from './features';
import type { Game } from './game';

/** Starts a job by hand. Walking away from it costs nothing: the batch just stays ordinary. */
function start(g: Game, f: Furn, task: Task, after: (score: number) => void) {
  if (g.mini) return;
  const job = newJob(task, dexterity(g.sim));
  g.startMini(new CraftView(job, task, f.kind, titleOf(task, f.kind), (n, v) => g.sfx(n, v)), o => { if (o === 'won' && g.sim.state.furn.includes(f)) after(job.score); });
}
const word = (score: number) => (score > 0.85 ? 'Perfect' : score > 0.6 ? 'Good work' : score > 0.3 ? 'Good enough' : 'Sloppy');
const work = (g: Game, f: Furn) => { const task = TASK[f.kind]!; start(g, f, task, score => { workByHand(f, score); g.hooks.toast(`${word(score)}. ${score > 0.3 ? 'This batch will come out bigger.' : 'This batch will be nothing special.'}`, score > 0.3 ? 'good' : 'info'); }); };
const water = (g: Game, f: Furn) => start(g, f, 'water', score => { f.wet = Math.max(wetness(f), 0.5 + 0.5 * score); g.hooks.toast(`${word(score)}. The soil will stay wet for about ${Math.max(1, Math.round(f.wet * CRAFT.soak))} hours.`, 'good'); });
const empty = (g: Game, f: Furn, score: number) => { if (g.say(g.sim.collect(f, g.ahead(0.7), score))) g.sfx('cash'); };

/** Growing and making goods by hand. */
export const craftPlay: Play = {
  furn(g, f) {
    const recipe = FURN[f.kind].recipe, task = TASK[f.kind]; if (!recipe || !task) return null;
    const { sim } = g, held = sim.state.hand?.item, keys = Object.keys(recipe.needs) as Item[], name = FURN[f.kind].name.toLowerCase(), plant = f.kind === 'planter';
    const room = keys.some(k => sim.carrying(k) > 0 && (f.load[k] ?? 0) < recipe.needs[k]! * 3), left = `${recipe.verb}, ${Math.ceil(f.left)}h left`;
    // Loading a planter goes straight on to planting it.
    const load = { label: `Load ${name}`, act: () => { const idle = f.left <= 0; if (g.say(sim.load(f)) && plant && idle && canWork(f)) work(g, f); } }, alt = room ? load : undefined;
    if (held && keys.includes(held) && room) return { ...load, label: `Load ${name} · ${f.left > 0 ? left : f.done ? 'Ready' : 'Empty'}` };
    if (f.done && plant) return { label: `Trim and harvest · ${f.done * recipe.out.weed!} ready`, act: () => start(g, f, 'trim', s => { const extra = trimmed(f, s); empty(g, f, s); if (extra) g.hooks.toast(`${word(s)}. Trimming added ${extra} ${ITEMS.weed.name.toLowerCase()}.`, 'good'); }), alt: { label: 'Pull it up as it is', act: () => empty(g, f, 0) } };
    if (f.done || f.left <= 0) return null;
    if (canWork(f)) return { label: `${VERB[f.kind]} · ${left}`, act: () => work(g, f), alt };
    if (plant && !watered(sim, f.lot) && wetness(f) < 0.75) return { label: `Water the plants · ${wetness(f) < CRAFT.thirsty ? 'The soil is dry' : left}`, act: () => water(g, f), alt };
    return null;
  },
};
