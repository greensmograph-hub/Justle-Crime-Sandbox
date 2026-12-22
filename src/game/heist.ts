import { dist2 } from '../core/rng';
import { gradeOf, GRADES, type Grade } from './lockpick';
import type { Door } from '../render/doors';
import { HEIST } from '../sim/data';
import { fieldOffice } from '../sim/feds';
import { bankBiz, boxCount, cutAlarm, emptyBox, endHeist, heistClock, isFull, learn, openStrongroom, ring, theBank } from '../sim/heist';
import { lairAt } from '../sim/rivals';
import { dexterity } from '../sim/needs';
import { money, type Result } from '../sim/sim';
import { BankWork } from '../ui/bankwork';
import { SIDEWALK, lotFrame, lotPoint, onLot, outwardYaw } from '../world/city';
import { ALARM, BOX_D, BOX_W, levelAt, planOf, strongboxes, strongroom, unitOf } from '../world/interior';
import { AlarmWork, DrillWork } from './bankwork';
import type { Play } from './features';
import type { Game } from './game';
import type { Car } from './traffic';

/** How far you have to get before the job counts as done. */
const AWAY = 70;
/** Patrol cars that came to the bank, cleared off the street once nobody is near. */
const sent = new WeakMap<Game, Car[]>();

/** How hard a lock is for this player. A strongroom door is easier once you have studied it. */
export function lockGrade(g: Game, d: Door): Grade {
  const k = d.lock!;
  if (k.kind === 'vault') return g.sim.state.x.heist.cased.includes('vault') ? GRADES.good : GRADES.vault;
  if (k.kind === 'unit' && k.place === fieldOffice(g.sim)) return GRADES.vault;
  if (k.kind === 'unit' && lairAt(g.sim, k.place)) return GRADES.good;
  return gradeOf(k, k.kind === 'unit' ? unitOf(g.city, k.place)!.kind : '');
}
/** The bank's own doors: the strongroom, and the front outside office hours. */
export const bankLocked = (g: Game, d: Door) => {
  const k = d.lock!, l = theBank(g.city); if (!l || k.place !== l.id) return null;
  if (k.kind === 'vault') return !g.sim.state.x.heist.open;
  if (k.kind !== 'shop') return null;
  // Nobody is ever locked in.
  const p = g.player; if (!g.sim.isClosed(g.sim.bizAt(l.id)!)) return false;
  const r = g.roomAt(p.x, p.z, p.y); return !(r?.lot === l.id && r.kind === 'shop');
};
/** What happens once the lock game on one of the bank's doors is over. False for any other door. */
export function bankDoor(g: Game, d: Door, won: boolean): boolean {
  const k = d.lock!, l = theBank(g.city), h = g.sim.state.x.heist; if (!l || k.place !== l.id || k.kind === 'stock') return false;
  if (won) {
    if (k.kind === 'vault') openStrongroom(g.sim); else g.unlocked.add(k.id);
    g.doors.set(d, true, g.player); g.sfx('latch'); g.commit(9);
    if (h.cut) g.hooks.toast(k.kind === 'vault' ? 'The strongroom is open, and nobody knows' : 'You are in, and the bell stayed quiet', 'good');
  } else g.commit(4);
  if (!h.cut) alarm(g); return true;
}
function alarm(g: Game) { if (!ring(g.sim)) return; g.sfx('horn'); g.sfx('siren'); g.hooks.toast(`The alarm is ringing. Police in ${Math.round(g.sim.state.x.heist.police!)} seconds`, 'bad'); }

/** Walk up to the counter with a weapon out. */
export function rob(g: Game): Result {
  const { sim } = g, b = bankBiz(sim), h = sim.state.x.heist; if (!b || sim.isClosed(b)) return { ok: false, text: 'There is nobody here to rob.' };
  if (!g.weapon) return { ok: false, text: 'Have a bat or a pistol in your hand first.' };
  if (h.open || h.police !== null || h.stormed) return { ok: false, text: 'They already have their hands up.' };
  const [lo, hi] = HEIST.drawers, take = sim.rng.int(lo, hi); sim.state.dirty += take; sim.bump('earned', take); openStrongroom(sim); if (!h.cut) alarm(g);
  sim.feel(sim.state.people[b.owner], -40, 'You robbed the bank');
  const p = g.player; for (const a of g.crowd.list) if (a.mode !== 'down' && a.kind !== 'cop' && a.kind !== 'goon' && a.kind !== 'guard' && !a.person?.crew && dist2(a.x, a.z, p.x, p.z) < 196) { a.mode = 'flee'; a.hold = 9; }
  return { ok: true, text: `${money(take)} from the drawers, and the strongroom downstairs is unlocked.` };
}

/** The police pull up outside. They know where you are only if you are still there. */
function storm(g: Game) {
  const l = theBank(g.city)!, f = lotFrame(l), p = g.player, q = lotPoint(l, 0), cars: Car[] = sent.get(g) ?? [], yaw = outwardYaw(l) + Math.PI / 2;
  for (const u of [f.w / 2 - 3.2, f.w / 2 + 3.2]) { const [x, z] = f.at(u, -SIDEWALK - 1.4), c = g.traffic.park(x, z, yaw, 'police'); if (c) cars.push(c); }
  sent.set(g, cars);
  for (let i = 0; i < 4; i++) { const [x, z] = f.at(f.w / 2 + (i - 1.5) * 1.5, -1.8), s = { x, z }; g.walls.resolve(s, 0.35, 0.15); const a = g.crowd.make('cop', s.x, s.z, null); a.mode = 'fight'; a.yaw = outwardYaw(l) + Math.PI; }
  g.setWanted(onLot(l, p.x, p.z) || dist2(p.x, p.z, q.x, q.z) < 25 * 25 ? 3 : 1);
}

/** Bank heists: getting ready on the spot, the job itself and the getaway. */
export const heistPlay: Play = {
  step(g, dt) {
    const { sim } = g, h = sim.state.x.heist, l = theBank(g.city), p = g.player; if (!l) return;
    const cars = sent.get(g); if (cars && !h.live && dist2(cars[0]?.x ?? 1e9, cars[0]?.z ?? 1e9, p.x, p.z) > 100 * 100) { g.traffic.cars = g.traffic.cars.filter(c => !cars.includes(c) || c === g.driving || c === g.lastCar); sent.delete(g); }
    if (!h.live) return;
    const now = heistClock(sim, dt); if (now === 'police') storm(g); else if (now === 'checked') { g.sfx('siren'); g.hooks.toast('The guard firm noticed the dead line. Police are on their way', 'bad'); }
    const q = lotPoint(l, 0); if (g.wanted || dist2(p.x, p.z, q.x, q.z) < AWAY * AWAY) return;
    const text = endHeist(sim, true); if (text) { g.hooks.toast(text, 'good'); g.sfx('done'); g.hooks.save(); }
  },
  targets(g, near, out) {
    const l = theBank(g.city), p = g.player; if (!l || !onLot(l, p.x, p.z) || levelAt(p.y) !== -1) return;
    const { sim } = g, h = sim.state.x.heist, f = lotFrame(l), level = planOf(g.city, l.id).levels.find(v => v.n === -1)!;
    const cab = level.rooms.find(r => r.kind === 'electrical')!, [ax, az] = f.at(cab.u0 + ALARM.u + ALARM.w / 2, cab.v0 + 0.15);
    if (near(ax, az, 2.2)) {
      const study = h.cased.includes('alarm') ? undefined : { label: 'Study the wiring', act: () => { g.say(learn(sim, 'alarm')); } };
      if (!h.cut && h.police === null && !h.stormed) out.push({ x: ax, y: level.y + 1.4, z: az, label: 'Cut the alarm', act: () => wire(g), alt: study });
      else if (h.cut) out.push({ x: ax, y: level.y + 1.4, z: az, label: 'The line is dead', act: () => g.sfx('tick') });
    }
    if (!h.open) return;
    const r = strongroom(g.city, l.id)!, drill = sim.state.hand?.item === 'drill';
    strongboxes(r).forEach((u, i) => {
      const [x, z] = f.at(r.u0 + u + BOX_W / 2, r.v0 + BOX_D); if (h.drilled.includes(i) || !near(x, z, 1.9)) return; // what came out of it is on the floor
      const empty = !isFull(sim);
      out.push({ x, y: level.y + 1.2, z, label: empty ? 'This box is empty' : drill ? `Drill box ${i + 1}` : 'Hold a core drill to open this box', act: () => { if (empty || !drill) g.sfx('deny'); else bore(g, i); } });
    });
  },
};
function wire(g: Game) {
  const { sim } = g, h = sim.state.x.heist;
  g.startMini(new BankWork(new AlarmWork(dexterity(sim) * (h.cased.includes('alarm') ? 1.2 : 1)), 'Bank alarm', n => g.sfx(n)), o => {
    if (o === 'won') { cutAlarm(sim); g.hooks.toast(h.cased.includes('rounds') ? `The line is dead. The guards look in about ${Math.round(h.line!)} seconds from now` : 'The line is dead. Sooner or later somebody will notice', 'good'); } else if (o === 'lost') alarm(g);
  });
}
function bore(g: Game, i: number) {
  const { sim } = g, h = sim.state.x.heist, l = theBank(g.city)!, r = strongroom(g.city, l.id)!;
  g.startMini(new BankWork(new DrillWork(h.cased.includes('vault'), dexterity(sim)), `Box ${i + 1} of ${boxCount(sim)}`, n => g.sfx(n)), o => {
    if (o === 'lost') { g.hooks.toast('The bit snapped. Fit a new one and go again', 'bad'); g.commit(4); if (!h.cut) alarm(g); }
    if (o !== 'won') return;
    const n = emptyBox(sim, i); if (!n) return;
    const [x, z] = lotFrame(l).at(r.u0 + strongboxes(r)[i] + BOX_W / 2, r.v0 + BOX_D + 0.4), s = sim.state;
    s.crates.push({ id: s.nextId++, item: 'loot', furn: null, n, x, y: planOf(g.city, l.id).levels.find(v => v.n === -1)!.y + 0.05, z });
    g.sfx('cash'); g.hooks.toast(`${money(n * 100)} in new bills. Put the drill down and carry it out`, 'good');
  });
}
/** How long the police keep looking before they drop a star, in seconds. */
export const patience = (g: Game) => (g.sim.state.x.heist.manhunt > g.sim.now() ? HEIST.patience : 14);
