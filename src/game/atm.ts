/** Cash machines on foot: using one, breaking it open with a crowbar, drilling it, and the alarm. */
import { OUTWARD, type Atm } from '../world/atms';
import { CURB } from '../world/city';
import { BREAKING, stageOf } from '../sim/breaking';
import { emptyAtm, outOfOrder, takeText, tripAlarm } from '../sim/atm';
import { inSlot } from '../sim/arms';
import { HEIST } from '../sim/data';
import { dexterity } from '../sim/needs';
import { BankWork } from '../ui/bankwork';
import { DrillWork } from './bankwork';
import { ring } from './breaking';
import type { Play } from './features';
import type { Game } from './game';
import { puff } from './juice';

const crowbarOut = (g: Game) => g.weapon === 1 && !g.sim.state.hand && inSlot(g.sim, 1) === 'crowbar';
const front = (a: Atm, by: number) => ({ x: a.x + OUTWARD[a.face][0] * by, z: a.z + OUTWARD[a.face][1] * by });

/** What the machines have to say since last looked: the alarm, and what came out. */
function news(g: Game) {
  const list = g.sim.state.x.atm.news; if (!list.length) return;
  for (const q of list.splice(0)) {
    const a = g.city.atms!.find(o => o.lot === q.lot)!, at = { ...front(a, 0.5), y: CURB + 1 };
    if (q.kind === 'open') { g.sfx('cash'); puff(g, at, 'spark'); g.hooks.toast(takeText(q.take, q.dyed), q.dyed ? 'info' : 'good'); g.hooks.save(); }
    else if (q.kind === 'jammed') g.hooks.toast('Your jammer swallowed the machine\u2019s alarm', 'good');
    else { g.hooks.toast('The machine tripped a silent alarm', 'bad'); ring(g, at); }
  }
}
export function drillAtm(g: Game, a: Atm) {
  const { sim } = g, at = { ...front(a, 0.3), y: CURB + 1 };
  tripAlarm(sim, a.lot);
  g.startMini(new BankWork(new DrillWork(false, dexterity(sim)), 'Cash machine', n => g.sfx(n)), o => {
    if (o === 'quit') return;
    if (o === 'lost') { g.hooks.toast('The bit snapped. Fit a new one and go again', 'bad'); g.commit(4); return; }
    emptyAtm(sim, a.lot, 'drill');
    g.commit(BREAKING.crime, undefined, () => ring(g, at));
    if (Math.random() < HEIST.heard) ring(g, at);
  });
}

export const atmPlay: Play = {
  step: news,
  targets(g, near, out) {
    if (g.driving) return;
    for (const a of g.city.atms ?? []) {
      const p = front(a, 0.25); if (!near(p.x, p.z, 1.8) || Math.abs(g.player.y - CURB) > 1) continue;
      const at = { x: p.x, y: CURB + 1.15, z: p.z };
      if (outOfOrder(g.sim, a.lot)) out.push({ ...at, label: 'Cash machine: out of order', act: () => g.sfx('deny') });
      else if (g.sim.state.hand?.item === 'drill') out.push({ ...at, label: 'Drill the cash machine (loud, no dye)', act: () => drillAtm(g, a) });
      else out.push({ ...at, label: 'Use the cash machine', act: () => g.hooks.atm?.() });
    }
  },
  /** Only a crowbar gets into one, so nothing else can hit it. */
  breakables(g) {
    if (!crowbarOut(g)) return [];
    return (g.city.atms ?? []).filter(a => Math.hypot(a.x - g.player.x, a.z - g.player.z) < 6 && !outOfOrder(g.sim, a.lot) && stageOf(g.sim, 'atm', a.lot, 0) < 2)
      .map(a => ({ site: 'atm', id: a.lot, i: 0, x0: a.x - 0.36, x1: a.x + 0.36, y0: CURB, y1: CURB + 1.75, z0: a.z - 0.36, z1: a.z + 0.36 }));
  },
};
