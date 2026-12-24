import { dexterity, tire } from '../sim/needs';
import { ITEMS, type Item } from '../sim/data';
import { themeOf } from '../sim/decor';
import { cantWork, deliver, jobAt, lookName, painters, hoursLeft, stepOf, workStep } from '../sim/reno';
import { count } from '../sim/upgrades';
import { CraftView } from '../ui/craft';
import { lotFrame, lotOf } from '../world/city';
import { mainRoom, placeY } from '../world/interior';
import { newJob } from './craftRules';
import type { Play } from './features';
import type { Game } from './game';
import { puff } from './juice';

/** Energy a wall takes, and a material that can be lifted off a building site, each once a day. */
const EFFORT = 7, SITE: Item[] = ['lumber', 'bricks', 'paint', 'tile'], REACH = 2.4;

/** Where the ladder and the materials stand: in the corner of the biggest room that has the least of the player's furniture near it, the back ones first. */
export function ladderAt(g: Game, place: number) {
  const r = mainRoom(g.city, place), du = Math.min(1.1, (r.u1 - r.u0) / 2), dv = Math.min(1.1, (r.v1 - r.v0) / 2), furn = g.sim.state.furn.filter(f => f.lot === place);
  const room = ([u, v]: number[]) => Math.min(2, ...furn.map(f => Math.hypot(f.u - u, f.v - v)));
  const [u, v] = [[r.u0 + du, r.v1 - dv], [r.u1 - du, r.v1 - dv], [r.u0 + du, r.v0 + dv], [r.u1 - du, r.v0 + dv]].reduce((a, b) => (room(b) > room(a) ? b : a));
  const [x, z] = lotFrame(g.city.lots[lotOf(place)]).at(u, v);
  return { x, y: placeY(g.city, place), z };
}

function work(g: Game, place: number) {
  if (g.mini) return; const why = cantWork(g.sim, place); if (why) { g.hooks.toast(why, 'bad'); return; }
  const j = jobAt(g.sim, place)!, step = stepOf(j), theme = themeOf(j.theme ?? undefined), task = step >= 4 ? 'lay' : theme?.walls ?? 'roll';
  const tint = `#${((step >= 4 ? theme?.floor : theme?.wall)?.color ?? 0xd8d4cc).toString(16).padStart(6, '0')}`;
  const job = newJob(task, dexterity(g.sim)), at = ladderAt(g, place);
  g.startMini(new CraftView(job, task, 'workbench', `${lookName(j.theme)}: ${step >= 4 ? 'the floor' : `wall ${step + 1} of 4`}`, (n, v) => g.sfx(n, v), tint), o => {
    // The job may have moved on, by the crew, while the player was at it.
    const now = jobAt(g.sim, place); if (o !== 'won' || !now || stepOf(now) !== step) return;
    tire(g.sim, EFFORT); if (!g.say(workStep(g.sim, place, job.score))) return;
    for (const dx of [-0.6, 0, 0.6]) puff(g, { x: at.x + dx, y: at.y + (step >= 4 ? 0.1 : 1.3), z: at.z }, step >= 4 ? 'soil' : 'spark');
    g.sfx(jobAt(g.sim, place) ? 'shut' : 'done', 0.9, at);
  });
}

/** The building site close enough to reach into, and the spot to stand at. */
function siteBy(g: Game) {
  const p = g.player; if (p.y > 3) return null;
  for (const m of g.city.landmarks) {
    if (m.kind !== 'site' || !m.w || !m.d) continue;
    const x0 = m.x - m.w / 2, x1 = m.x + m.w / 2, z0 = m.z - m.d / 2, z1 = m.z + m.d / 2;
    if (p.x < x0 - REACH || p.x > x1 + REACH || p.z < z0 - REACH || p.z > z1 + REACH) continue;
    // Just inside the nearest side.
    const x = Math.min(x1 - 0.3, Math.max(x0 + 0.3, p.x)), z = Math.min(z1 - 0.3, Math.max(z0 + 0.3, p.z));
    return { block: m.block, x, z };
  }
  return null;
}
function lift(g: Game, block: number) {
  const { sim } = g, taken = sim.state.x.reno.lifted;
  if (sim.state.hand) { g.hooks.toast('Your hands are full.', 'bad'); return; }
  if (taken[block] === sim.state.day) { g.hooks.toast('Nothing else here is worth carrying today.'); return; }
  taken[block] = sim.state.day;
  const item = sim.rng.pick(SITE), n = Math.ceil(ITEMS[item].crate / 2);
  sim.give({ item, furn: null, n }, g.ahead(0.7)); g.hooks.reach(false); g.sfx('pickup');
  sim.bump('renoLifted'); const seen = g.commit(4);
  g.hooks.toast(`${n} ${ITEMS[item].name.toLowerCase()} off the site.${seen ? ' Somebody saw you.' : ''}`, seen ? 'bad' : 'good');
}

/** Renovation jobs, and materials to be had off building sites. */
export const renoPlay: Play = {
  targets(g, near, out) {
    const site = siteBy(g);
    if (site) out.push({ x: site.x, y: 0.8, z: site.z, reach: REACH + 0.6, label: 'Lift building materials', act: () => lift(g, site.block) });
    const { sim } = g;
    for (const key in sim.state.x.reno.jobs) {
      const place = Number(key), at = ladderAt(g, place), j = jobAt(sim, place)!;
      if (!near(at.x, at.z, 2.6) || Math.abs(g.player.y - at.y) > 1.5) continue;
      const mine = (Object.keys(j.need) as Item[]).filter(k => sim.carrying(k) > 0), spot = { x: at.x, y: at.y + 1, z: at.z, reach: 2.4 };
      if (mine.length) out.push({ ...spot, label: `Hand over the ${mine.map(k => ITEMS[k].name.toLowerCase()).join(' and ')}`, act: () => { if (g.say(deliver(sim, place))) g.sfx('drop'); } });
      else if (count(j.need)) out.push({ ...spot, label: `${lookName(j.theme)} · waiting for materials`, act: () => { g.say(deliver(sim, place)); } });
      else if (!cantWork(sim, place)) out.push({ ...spot, label: `${stepOf(j) >= 4 ? 'Lay the floor' : `Do wall ${stepOf(j) + 1} of 4`} · ${lookName(j.theme)}`, act: () => work(g, place) });
      else { const h = hoursLeft(sim, place); out.push({ ...spot, label: `${lookName(j.theme)} · ${h ? `${painters(sim, place).length} on it, ${h}h left` : 'setting'}`, act: () => g.hooks.toast(cantWork(sim, place) ?? '') }); }
    }
  },
};

