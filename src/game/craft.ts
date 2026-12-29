import { CRAFT, TASK, canWork, drawWater, rackWater, trimmed, watered, wetness, workByHand, yieldOf, type Task } from '../sim/craft';
import { FURN, ITEMS, type Item } from '../sim/data';
import { shovelOut } from '../sim/arms';
import { dexterity, tire } from '../sim/needs';
import { GROW, feed, fillTapWater, replantSpent, sprayable, sprayedToday, stageOf, tapWaterPlant } from '../sim/grow';
import { pestsAt } from '../sim/pests';
import { dist2 } from '../core/rng';
import { lotFrame } from '../world/city';
import type { Furn } from '../sim/sim';
import { CraftView } from '../ui/craft';
import { collected, faucetFill, puff, puffAt } from './juice';
import { Mist, Trim, VERB, newJob, titleOf, type Job } from './craftRules';
import type { Play } from './features';
import type { Game } from './game';

/** Starts a job by hand. Walking away from it costs nothing: the batch just stays ordinary. */
function start(g: Game, f: Furn, task: Task, after: (score: number, job: Job) => void) {
  if (g.mini) return;
  const job = newJob(task, dexterity(g.sim), f.kind);
  g.startMini(new CraftView(job, task, f.kind, titleOf(task, f.kind), (n, v) => g.sfx(n, v)), o => { if (o === 'won' && g.sim.state.furn.includes(f)) after(job.score, job); });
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
  if (!g.sim.carrying('water') && !g.sim.carrying('tapwater') && !rackWater(g.sim, f.lot)) { g.say({ ok: false, text: 'You need water. Buy bottles or fill empties at an apartment sink.' }); return; }
  start(g, f, 'water', score => {
    const kind = drawWater(g.sim, f.lot, true);
    if (!kind) return;
    if (kind === 'tap') {
      f.wet = Math.max(wetness(f), GROW.tapSoak * (0.65 + 0.35 * score));
      tapWaterPlant(f);
      puffAt(g, f, 'water', 0.42, 'pour', 1.2);
      const hrs = Math.max(1, Math.round(f.wet * (f.crop ? GROW.soak : CRAFT.soak)));
      g.hooks.toast(`${word(score)}. Tap water drains fast (~${hrs}h) and is harsh on the crop.`, 'info');
    } else {
      f.wet = Math.max(wetness(f), 0.5 + 0.5 * score);
      puffAt(g, f, 'water', 0.42, 'pour', 1.2);
      const hrs = Math.max(1, Math.round(f.wet * (f.crop ? GROW.soak : CRAFT.soak)));
      g.hooks.toast(`${word(score)}. The soil will stay wet for about ${hrs} hours.`, 'good');
    }
  });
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
  targets(g, _near, out) {
    if (g.driving || g.riding) return;
    const p = g.player, { sim } = g, room = g.roomAt(p.x, p.z, p.y);
    // Sinks in bathrooms, kitchens, or utility rooms: only trigger when standing right at the sink (1.6 m) and looking at it.
    const sink = g.interiors.sinks().find(s => Math.abs(s.y - p.y) < 1.5 && dist2(s.x, s.z, p.x, p.z) < 1.6 ** 2 && (s.kind === 'utility' || sim.bizAt(s.lot)?.faction === 0));
    if (sink) {
      const empties = sim.carrying('empties');
      const kindLabel = sink.kind === 'bath' ? 'Bathroom sink' : sink.kind === 'kitchen' ? 'Kitchen sink' : 'Utility sink';
      out.push({
        x: sink.x, y: sink.y + 0.85, z: sink.z, reach: 1.65,
        label: empties > 0 ? `Fill ${empties} empty ${empties === 1 ? 'bottle' : 'bottles'} with tap water` : `${kindLabel} · bring empty bottles for tap water`,
        act: () => { const r = fillTapWater(sim, sink.lot); faucetFill(g, { x: sink.x, y: sink.y + 0.9, z: sink.z }, r.ok); g.say(r); },
      });
      return;
    }
    // Fallback utility tap for basement boiler/laundry/staff rooms that have no basin mesh: anchored to a fixed wall corner within 1.5 m.
    if (room && (room.kind === 'boiler' || room.kind === 'laundry' || room.kind === 'staff')) {
      const rInfo = g.interiors.room(room.building, p.x, p.y, p.z);
      if (rInfo) {
        const [sx, sz] = lotFrame(g.city.lots[room.building]).at(rInfo.room.u0 + 0.45, rInfo.room.v0 + 0.45);
        if (dist2(sx, sz, p.x, p.z) < 1.55 ** 2) {
          const empties = sim.carrying('empties');
          out.push({
            x: sx, y: p.y + 0.85, z: sz, reach: 1.6,
            label: empties > 0 ? `Fill ${empties} empty ${empties === 1 ? 'bottle' : 'bottles'} with tap water` : 'Utility sink · bring empty bottles for tap water',
            act: () => { const r = fillTapWater(sim, room.lot); faucetFill(g, { x: sx, y: p.y + 0.9, z: sz }, r.ok); g.say(r); },
          });
          return;
        }
      }
    }
    // Outdoors on a park/field/wood block with a shovel equipped: dig rough yard dirt into your hands (costs energy).
    if (!room && shovelOut(sim, g.weapon)) {
      const onGrass = g.city.blocks.some(b => (b.kind === 'park' || b.kind === 'field' || b.kind === 'wood') && p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1);
      if (onGrass) {
        const at = g.ahead(1.1);
        out.push({
          x: at.x, y: p.y + 0.2, z: at.z, reach: 2.4,
          label: 'Dig yard dirt with shovel (rough soil)',
          act: () => {
            tire(sim, 8);
            sim.state.hand = { item: 'yarddirt', furn: null, n: 2 };
            puff(g, { x: at.x, y: p.y + 0.15, z: at.z }, 'soil');
            g.sfx('drop', 0.75, { x: at.x, y: p.y + 0.2, z: at.z });
            g.body.kick(0.015);
            g.hooks.toast('Dug up 2 yard dirt (lower yield & higher mold risk than potting soil).', 'info');
          },
        });
      }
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
  const extraTakes: Item[] = plant ? ['yarddirt', 'tapwater'] : [];
  const allTakes = [...takes, ...extraTakes];
  const room = allTakes.some(k => {
    const slot = k === 'yarddirt' ? 'soil' : k === 'tapwater' ? 'water' : k;
    return sim.carrying(k) > 0 && (f.load[slot] ?? 0) < (recipe.needs[slot] ?? recipe.needs[keys[0]]!) * 3;
  });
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
  if (held && allTakes.includes(held) && room) return { ...load, label: `Load ${name} · ${f.left > 0 ? left : f.done ? 'Ready' : 'Empty'}` };
  if (f.done && plant) return {
    label: `Trim and harvest · ${Object.values(yieldOf(f)).reduce((n, a) => n + a, 0)} ready`,
    act: () => start(g, f, 'trim', (s, j) => {
      const extra = trimmed(f, s), nicks = j instanceof Trim ? j.nicks : 0;
      const gotSeeds = Math.min(3, Math.floor(nicks / 2), sim.pocketRoom('seeds'));
      if (gotSeeds > 0) sim.state.bag.seeds += gotSeeds;
      empty(g, f, s);
      if (extra || gotSeeds) {
        const parts = [...(extra ? [`+${extra} ${ITEMS.weed.name.toLowerCase()}`] : []), ...(gotSeeds ? [`+${gotSeeds} ${gotSeeds === 1 ? 'seed packet' : 'seed packets'} from clipped buds`] : [])];
        g.hooks.toast(`${word(s)}. Trimming gave ${parts.join(' and ')}.`, 'good');
      }
    }),
    alt: { label: 'Pull it up as it is', act: () => empty(g, f, 0) },
  };
  // Replant directly into depleted soil already in the planter (costs no soil, needs seeds + water/tapwater).
  if (plant && f.spentSoil && !f.done && f.left <= 0 && sim.carrying('seeds') > 0 && (sim.carrying('water') > 0 || sim.carrying('tapwater') > 0) && !sim.carrying('soil') && !sim.carrying('yarddirt')) {
    return {
      label: 'Replant in depleted soil · lower yield',
      act: () => { if (g.say(replantSpent(sim, f))) { puffAt(g, f, 'soil', 0.4, 'drop', 0.6); if (canWork(f)) work(g, f); } },
      alt,
    };
  }
  // Loading from your pockets plants by hand too.
  if (plant && room && !f.done && f.left <= 0) return { ...load, label: `Load ${name} · ${keys.filter(k => (f.load[k] ?? 0) < recipe.needs[k]!).map(k => ITEMS[k].name.toLowerCase()).join(', ')} needed` };
  if (f.done || f.left <= 0) return null;
  // Dry soil comes before anything else. A pump or a crew sees to it while the racks have water.
  const hasWater = sim.carrying('water') || sim.carrying('tapwater') || rackWater(sim, f.lot);
  if (plant && !(watered(sim, f) && rackWater(sim, f.lot)) && wetness(f) < CRAFT.thirsty) return { label: `Water the plants · ${hasWater ? left : 'You need water'}`, act: () => water(g, f), alt };
  if (canWork(f)) return { label: `${VERB[f.kind]} · ${left}`, act: () => work(g, f), alt };
  // A growing plant always says how it is doing.
  if (plant) return { label: left, act: () => { g.hooks.toast(left); }, alt };
  return null;
}
