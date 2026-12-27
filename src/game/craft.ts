import { CRAFT, TASK, canWork, drawWater, rackWater, trimmed, watered, wetness, workByHand, yieldOf, type Task } from '../sim/craft';
import { FURN, ITEMS, type Item } from '../sim/data';
import { dexterity } from '../sim/needs';
import { feed, sprayable, sprayedToday, stageOf } from '../sim/grow';
import { pestsAt } from '../sim/pests';
import { dist2 } from '../core/rng';
import type { Furn } from '../sim/sim';
import { CraftView } from '../ui/craft';
import { collected, puffAt } from './juice';
import { Mist, VERB, newJob, titleOf } from './craftRules';
import type { Play } from './features';
import type { Game } from './game';

/** Starts a job by hand. Walking away from it costs nothing: the batch just stays ordinary. */
function start(g: Game, f: Furn, task: Task, after: (score: number) => void) {
  if (g.mini) return;
  const job = newJob(task, dexterity(g.sim), f.kind);
  g.startMini(new CraftView(job, task, f.kind, titleOf(task, f.kind), (n, v) => g.sfx(n, v)), o => { if (o === 'won' && g.sim.state.furn.includes(f)) after(job.score); });
}
const word = (score: number) => (score > 0.85 ? 'Perfect' : score > 0.6 ? 'Good work' : score > 0.3 ? 'Good enough' : 'Sloppy');
/** What leaves the work bench when a job is done by hand. */
function answer(g: Game, f: Furn, task: Task) {
  if (task === 'sow') puffAt(g, f, 'soil', 0.4, 'drop', 0.8);
  else if (f.kind === 'oven') puffAt(g, f, 'steam', 1.05);
  else if (f.kind === 'dryer') puffAt(g, f, 'leaf', 1.1);
  else if (f.kind === 'bagger') puffAt(g, f, 'leaf', 1.05);
  else if (f.kind === 'vaper') puffAt(g, f, 'spark', 1.1);
  else if (f.kind === 'still') { puffAt(g, f, 'splash', 0.45, 'drip'); puffAt(g, f, 'steam', 1.55); }
}
const work = (g: Game, f: Furn) => { const task = TASK[f.kind]!; start(g, f, task, score => { workByHand(f, score); answer(g, f, task); const jar = task === 'jar'; if (jar) g.sim.bump('jarsPoured');
  g.hooks.toast(`${word(score)}. ${jar ? (score > 0.85 ? 'The first jar is out of it.' : 'Some of the first jar got in.') : score > 0.3 ? 'This batch will come out bigger.' : 'This batch will be nothing special.'}`, score > (jar ? 0.6 : 0.3) ? 'good' : jar ? 'bad' : 'info'); }); };
const water = (g: Game, f: Furn) => {
  if (!g.sim.carrying('water') && !rackWater(g.sim, f.lot)) { g.say({ ok: false, text: 'You need water. The garden supply sells it.' }); return; }
  start(g, f, 'water', score => { if (!drawWater(g.sim, f.lot, true)) return; f.wet = Math.max(wetness(f), 0.5 + 0.5 * score); puffAt(g, f, 'water', 0.42, 'pour', 1.2); g.hooks.toast(`${word(score)}. The soil will stay wet for about ${Math.max(1, Math.round(f.wet * CRAFT.soak))} hours.`, 'good'); });
};
/** A can of fertilizer spray to hand: in your pockets or hands, or on the racks of this place. */
const cans = (g: Game, lot: number) => g.sim.carrying('fert') + (g.sim.bizAt(lot)?.store.fert ?? 0);
/** Uses a can on a plant, yours first, and shows what came of it. */
function sprayed(g: Game, f: Furn, cover: number, scorched: boolean) {
  const { sim } = g;
  if (sim.carrying('fert') > 0) sim.spend('fert', 1); else sim.bizAt(f.lot)!.store.fert--;
  const again = sprayedToday(sim, f), out = feed(sim, f, cover, scorched);
  puffAt(g, f, 'mist', 0.95, 'pour'); g.hooks.strike();
  g.hooks.toast(again ? 'Twice in one day burned it. There will be less, and some of it dry.' : out.burned ? `Soaked in one spot: some leaves burned. ${out.hours} hours off.` : `${out.hours} hours off. ${out.hours >= 7 ? 'A good even mist.' : 'The mist was patchy.'}`, out.burned || again ? 'bad' : 'good');
  g.hooks.save();
}
/** Pumping the bottle and misting by hand. Once any has left the nozzle the can is used, however you leave. */
function mist(g: Game, f: Furn) {
  if (g.mini) return;
  const job = newJob('mist', dexterity(g.sim)) as Mist;
  g.startMini(new CraftView(job, 'mist', f.kind, titleOf('mist', f.kind), (n, v) => g.sfx(n, v)), () => { if (job.used && g.sim.state.furn.includes(f) && sprayable(f) && cans(g, f.lot)) sprayed(g, f, job.cover, job.scorched); });
}
const empty = (g: Game, f: Furn, score: number) => { if (g.say(g.sim.collect(f, g.ahead(0.7), score))) { if (f.kind === 'planter') { puffAt(g, f, 'leaf', 0.7, 'snip'); puffAt(g, f, 'soil', 0.4, 'drop', 0.7); } else collected(g, f); } };

/** When each game last let off smoke. */
const smoked = new WeakMap<Game, number>();

/** Growing and making goods by hand. */
export const craftPlay: Play = {
  step(g, dt) {
    const wait = (smoked.get(g) ?? 0) - dt;
    if (wait > 0) { smoked.set(g, wait); return; }
    smoked.set(g, 0.28);
    const p = g.player;
    for (const f of g.sim.state.furn) {
      // A barrel of mash gives a bubble now and then.
      if (f.kind === 'mashbarrel' && f.left > 0 && Math.random() < 0.1) { const at = g.furnPoint(f); if (dist2(at.x, at.z, p.x, p.z) < 100 && Math.abs(at.y - p.y) < 3) puffAt(g, f, 'suds', 1.2); }
      if ((f.kind !== 'oven' && f.kind !== 'still') || f.left <= 0) continue;
      const at = g.furnPoint(f);
      if (dist2(at.x, at.z, p.x, p.z) < 196 && Math.abs(at.y - p.y) < 3) g.traffic.wisp(at.x, at.y + (f.kind === 'still' ? 1.75 : 1.2), at.z);
    }
  },
  // The spray has a key of its own, so that nothing else the planter offers ever starts it.
  furn(g, f) {
    const own = job(g, f); if (!own || f.kind !== 'planter' || !sprayable(f) || !cans(g, f.lot)) return own;
    const yours = g.sim.carrying('fert'), from = yours ? `yours, ${yours} left` : `from the racks, ${cans(g, f.lot)} left`;
    return { ...own, extra: { label: `${sprayedToday(g.sim, f) ? 'Spray again, which burns it' : 'Spray with fertilizer'} · ${from}`, act: () => mist(g, f) } };
  },
};
/** What the planter or machine offers on the usual two keys. */
function job(g: Game, f: Furn) {
  const recipe = FURN[f.kind].recipe, task = TASK[f.kind]; if (!recipe || !task) return null;
  const { sim } = g, held = sim.state.hand?.item, keys = Object.keys(recipe.needs) as Item[], takes = recipe.alt ? [...keys, recipe.alt.take] : keys, name = FURN[f.kind].name.toLowerCase(), plant = f.kind === 'planter';
  const room = takes.some(k => sim.carrying(k) > 0 && (f.load[k] ?? 0) < (recipe.needs[k] ?? recipe.needs[keys[0]]!) * 3);
  const fed = plant && sprayable(f) && sprayedToday(sim, f);
  const ails = plant ? `${f.mold ? ' · Mold' : ''}${f.left > 0 && pestsAt(sim, f.lot) ? ' · Pests' : ''}${sprayable(f) ? (fed ? ' · Sprayed today' : ' · Not sprayed today') : ''}` : '';
  const left = `${plant ? stageOf(1 - f.left / recipe.hours) : recipe.verb}, ${Math.ceil(f.left)}h left${ails}`;
  // Loading a planter goes straight on to planting it.
  const load = { label: `Load ${name}`, act: () => {
    const idle = f.left <= 0; if (!g.say(sim.load(f))) return;
    if (plant) puffAt(g, f, 'soil', 0.4, 'drop', 0.6); else if (f.kind === 'oven') puffAt(g, f, 'spark', 0.9, 'shut', 0.6); else if (f.kind === 'bagger' || f.kind === 'dryer' || f.kind === 'vaper') puffAt(g, f, 'leaf', 1.1, 'drop', 0.5);
    else if (f.kind === 'mashbarrel') puffAt(g, f, 'splash', 1.28, 'pour', 0.9); else if (f.kind === 'still') puffAt(g, f, 'spark', 0.3, 'shut', 0.6); else if (f.kind === 'oakbarrel') puffAt(g, f, 'splash', 1.0, 'pour', 0.8); else if (f.kind === 'bottler') puffAt(g, f, 'shine', 1.1, 'drop', 0.5);
    if (plant && idle && canWork(f)) work(g, f);
  } }, alt = room ? load : undefined;
  if (held && takes.includes(held) && room) return { ...load, label: `Load ${name} · ${f.left > 0 ? left : f.done ? 'Ready' : 'Empty'}` };
  if (f.done && plant) return { label: `Trim and harvest · ${Object.values(yieldOf(f)).reduce((n, a) => n + a, 0)} ready`, act: () => start(g, f, 'trim', s => { const extra = trimmed(f, s); empty(g, f, s); if (extra) g.hooks.toast(`${word(s)}. Trimming added ${extra} ${ITEMS.weed.name.toLowerCase()}.`, 'good'); }), alt: { label: 'Pull it up as it is', act: () => empty(g, f, 0) } };
  // Loading from your pockets plants by hand too.
  if (plant && room && !f.done && f.left <= 0) return { ...load, label: `Load ${name} · ${keys.filter(k => (f.load[k] ?? 0) < recipe.needs[k]!).map(k => ITEMS[k].name.toLowerCase()).join(', ')} needed` };
  if (f.done || f.left <= 0) return null;
  // Dry soil comes before anything else. A pump or a crew sees to it while the racks have water.
  if (plant && !(watered(sim, f) && rackWater(sim, f.lot)) && wetness(f) < CRAFT.thirsty) return { label: `Water the plants · ${sim.carrying('water') || rackWater(sim, f.lot) ? left : 'You need water'}`, act: () => water(g, f), alt };
  if (canWork(f)) return { label: `${VERB[f.kind]} · ${left}`, act: () => work(g, f), alt };
  // A growing plant always says how it is doing.
  if (plant) return { label: left, act: () => { g.hooks.toast(left); }, alt };
  return null;
}
