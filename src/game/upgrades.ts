import { ITEMS, type Item } from '../sim/data';
import { dexterity, tire } from '../sim/needs';
import { cantHelp, count, deliver, hoursLeft, lendHand, siteAt, workName } from '../sim/upgrades';
import { NailView } from '../ui/upgrades';
import { Job } from './craftRules';
import type { Play } from './features';
import type { Game } from './game';

/** Energy that a round of hammering takes. */
const EFFORT = 6;
/** Drives five nails. A weight swings past the head of the nail: strike as it crosses. The better the blow, the deeper the nail, and each nail swings faster. */
export class Nail extends Job {
  static readonly NAILS = 5; static readonly BLOWS = 14;
  /** How deep each nail is, 0 to 1. */ readonly depth: number[] = Array(Nail.NAILS).fill(0); at = 0; time = 0; blows = 0; good = 0; /** How well the last blow landed, and when. */ last = 0; struck = -9; readonly half: number; private phase: number;
  constructor(hand = 1, random: () => number = Math.random) { super(hand, random); this.half = 0.1 * (0.5 + hand / 2); this.phase = random() * 6.28; }
  /** Where the swing is, -1 to 1, with the nail at 0. */
  get swing() { return Math.sin(this.phase); }
  protected tap(down: boolean) {
    if (!down || this.time - this.struck < 0.22) return;
    const hit = Math.max(0, Math.min(1, 1.5 - Math.abs(this.swing) / this.half / 2)); this.blows++; this.good += hit; this.last = hit; this.struck = this.time; this.sounds.push(hit > 0.3 ? 'hit' : 'slip');
    this.depth[this.at] = Math.min(1, this.depth[this.at] + hit * 0.55);
    if (this.depth[this.at] > 0.95) { this.at++; this.sounds.push('pin'); }
    if (this.at >= Nail.NAILS || this.blows >= Nail.BLOWS) { const driven = this.depth.reduce((a, d) => a + d, 0) / Nail.NAILS; this.at = Math.min(this.at, Nail.NAILS - 1); this.finish(driven * Math.min(1, 0.35 + (0.75 * this.good) / this.blows)); }
  }
  protected run(dt: number) { this.time += dt; this.phase += dt * (3 + this.at * 0.45); if (this.time > 40) this.finish(0); }
}

function hammer(g: Game, lot: number) {
  if (g.mini) return; const why = cantHelp(g.sim, lot); if (why) { g.hooks.toast(why, 'bad'); return; }
  const job = new Nail(dexterity(g.sim));
  g.startMini(new NailView(job, workName(g.sim, siteAt(g.sim, lot)!.work!), (n, v) => g.sfx(n, v)), o => { if (o !== 'won') return; tire(g.sim, EFFORT); g.say(lendHand(g.sim, lot, job.score)); });
}

/** Building materials, upgrades, and goods that shops make on the side. */
export const upgradesPlay: Play = {
  furn(g, f) {
    if (f.kind !== 'workbench') return null;
    const { sim } = g, w = siteAt(sim, f.lot)?.work, plans = { label: 'Look at the plans', act: () => g.hooks.rack(f) }; if (!w) return plans;
    const mine = (Object.keys(w.need) as Item[]).filter(k => sim.carrying(k) > 0);
    if (mine.length) return { label: `Hand over the ${mine.map(k => ITEMS[k].name.toLowerCase()).join(' and ')}`, act: () => { if (g.say(deliver(sim, f.lot))) g.sfx('drop'); }, alt: plans };
    if (!cantHelp(sim, f.lot)) return { label: `Work on it yourself · ${hoursLeft(sim, f.lot)}h left`, act: () => hammer(g, f.lot), alt: plans };
    return { label: `Look at the plans · ${count(w.need) ? 'waiting for materials' : `${hoursLeft(sim, f.lot)}h left`}`, act: plans.act };
  },
};
