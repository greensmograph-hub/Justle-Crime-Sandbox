import { dist2 } from '../core/rng';
import { gradeOf, GRADES, type Grade } from './lockpick';
import type { Door } from '../render/doors';
import { HEIST } from '../sim/data';
import { fieldOffice } from '../sim/feds';
import { CASHBOX, SAFE, crackSafe, openSafeOf, takeBar, bankBiz, banksOf, begin, boxCount, boxesOf, cashboxCount, cutAlarm, drawerFull, emptyBox, emptyDrawer, endHeist, goldIn, guardDown, hasGuard, heistClock, isFull, jobBank, learn, openStrongroom, ring } from '../sim/heist';
import { confront, talking } from './guard';
import { keep } from '../sim/street';
import { lairAt } from '../sim/rivals';
import { dexterity } from '../sim/needs';
import { securityOf } from '../sim/burglary';
import { money, type Result } from '../sim/sim';
import { BankWork } from '../ui/bankwork';
import { CURB, SIDEWALK, lotFrame, lotOf, lotPoint, onLot, outwardYaw, type Lot } from '../world/city';
import { ALARM, BOX_D, BOX_W, TRAY, casherSafe, cashboxes, levelAt, planOf, strongroom, tellerDrawers, unitOf } from '../world/interior';
import { AlarmWork, DrillWork, SafeWork } from './bankwork';
import type { Play } from './features';
import type { Game, Near, Target } from './game';
import type { Car } from './traffic';
import { listening } from './gear';
import { TUNE } from '../sim/tune';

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
  if (k.kind !== 'unit' && g.city.lots[lotOf(k.place)].biz !== 'bank') {
    // Businesses that keep cameras and alarms fit better locks, and the front gets its night lock after hours.
    const t = securityOf(g.city, k.place), b = g.sim.bizAt(k.place);
    if (k.kind === 'stock') return [GRADES.plain, GRADES.good, GRADES.good, GRADES.heavy][t];
    if (b && b.status !== 'shut') return [GRADES.good, GRADES.good, GRADES.heavy, GRADES.high][t];
  }
  return gradeOf(k, k.kind === 'unit' ? unitOf(g.city, k.place)!.kind : '');
}
/** The bank behind a lock, or null for anybody else's. */
const bankOf = (g: Game, place: number): Lot | null => banksOf(g.city).find(l => l.id === place) ?? null;
/** The banks' own doors: the strongroom, and the front outside office hours. */
export const bankLocked = (g: Game, d: Door) => {
  const k = d.lock!, l = bankOf(g, k.place), h = g.sim.state.x.heist; if (!l) return null;
  if (k.kind === 'vault') return !(h.open && h.at === l.id);
  if (k.kind !== 'shop') return null;
  // Nobody is ever locked in.
  const p = g.player; if (!g.sim.isClosed(g.sim.bizAt(l.id)!)) return false;
  const r = g.roomAt(p.x, p.z, p.y); return !(r?.lot === l.id && r.kind === 'shop');
};
/** What happens once the lock game on one of a bank's doors is over. False for any other door. */
export function bankDoor(g: Game, d: Door, won: boolean): boolean {
  const k = d.lock!, l = bankOf(g, k.place), h = g.sim.state.x.heist; if (!l || k.kind === 'stock') return false;
  if (won) {
    if (k.kind === 'vault') { openStrongroom(g.sim, l); layGold(g, l); } else g.unlocked.add(k.id);
    g.doors.set(d, true, g.player); g.sfx('latch'); g.commit(9);
    if (h.cut && h.at === l.id) g.hooks.toast(k.kind === 'vault' ? 'The strongroom is open, and nobody knows' : 'You are in, and the bell stayed quiet', 'good');
  } else g.commit(4);
  if (!(h.cut && h.at === l.id)) alarm(g, l); return true;
}
export function alarm(g: Game, l = jobBank(g.sim)!) { if (!ring(g.sim, l)) return; g.sfx('horn'); g.sfx('siren'); g.hooks.toast(`The alarm is ringing. Police in ${Math.round(g.sim.state.x.heist.police!)} seconds`, 'bad'); }
/** The gold is out on its tray, if this strongroom has any. */
export function layGold(g: Game, l: Lot) {
  const h = g.sim.state.x.heist, n = goldIn(g.sim, l); if (!n || h.bars) return;
  h.bars = h.tray = n;
}

/** The bank the player is at. */
const nearest = (g: Game) => { const p = g.player, at = (l: Lot) => { const q = lotPoint(l, 2); return dist2(p.x, p.z, q.x, q.z); }; return banksOf(g.city).reduce((a, b) => (at(b) < at(a) ? b : a)); };
/** Walk up to the counter with a weapon out. */
export function rob(g: Game): Result {
  const { sim } = g, l = nearest(g), b = bankBiz(sim, l), h = sim.state.x.heist; if (!b || sim.isClosed(b)) return { ok: false, text: 'There is nobody here to rob.' };
  if (!g.weapon) return { ok: false, text: 'Have a bat or a pistol in your hand first.' };
  if (h.at === l.id && (h.open || h.stormed)) return { ok: false, text: 'They already have their hands up.' };
  const [lo, hi] = HEIST.drawers, take = Math.round(sim.rng.int(lo, hi) * (l.branch ? HEIST.branch : 1));
  openStrongroom(sim, l); layGold(g, l); sim.state.dirty += take; h.loose += take; sim.bump('earned', take); if (!h.cut) alarm(g, l);
  sim.feel(sim.state.people[b.owner], -40, 'You robbed the bank'); setOn(g, l);
  const p = g.player; for (const a of g.crowd.list) if (a.mode !== 'down' && a.kind !== 'cop' && a.kind !== 'goon' && a.kind !== 'guard' && a.kind !== 'security' && !a.person?.crew && dist2(a.x, a.z, p.x, p.z) < 196) { a.mode = 'flee'; a.hold = 9; }
  return { ok: true, text: `${money(take)} handed over, and the strongroom downstairs is unlocked. There is more in the drawers behind the counter.` };
}

// ---------- the guard ----------
export const guardOf = (g: Game, l: Lot) => g.crowd.list.find(a => a.kind === 'security' && a.lot === l.id);
/** Sets a bank's guard on the player, if there is one and they are still standing. */
export function setOn(g: Game, l: Lot) { const a = guardOf(g, l); if (a && a.mode !== 'down' && a.mode !== 'fight') { a.mode = 'fight'; a.arms = 'pistol'; a.via = null; a.hold = 1.2; g.hooks.toast('The guard is drawing on you', 'bad'); } }
/** How long somebody has had a weapon out in front of a guard. */
const bared = new WeakMap<Game, number>();
function guards(g: Game, dt: number) {
  const { sim } = g, p = g.player;
  for (const l of banksOf(g.city)) {
    const q = lotPoint(l, 0); if (dist2(q.x, q.z, p.x, p.z) > 48 * 48) continue;
    const b = bankBiz(sim, l), a = guardOf(g, l); if (!b || sim.isClosed(b)) continue;
    if (!a) {
      if (!hasGuard(sim, l)) continue;
      const f = lotFrame(l), [x, z] = f.at(f.w - 1.1, 1.5), n = g.crowd.make('security', x, z, null, l.id); n.y = CURB; n.yaw = outwardYaw(l); n.arms = 'pistol';
      continue;
    }
    if (a.mode === 'down') { guardDown(sim, l); continue; }
    const r = g.roomAt(p.x, p.z, p.y), inside = r?.building === l.id && r.kind === 'shop';
    confront(g, l, a, dt, inside);
    if (inside && g.weapon && a.mode !== 'fight') { const t = (bared.get(g) ?? 0) + dt; bared.set(g, t); if (t > 0.9) { bared.set(g, 0); setOn(g, l); alarm(g, l); } }
  }
}

// ---------- drawers and safes ----------
/** Somebody at work saw a hand in the drawer. */
function noticed(g: Game, l: Lot) {
  const { sim } = g, b = sim.bizAt(l.id)!;
  if (l.biz === 'bank') { setOn(g, l); alarm(g, l); g.commit(9); return; }
  sim.feel(sim.state.people[b.owner], -30, 'You robbed their drawers'); g.hooks.toast('The cashier saw you and is yelling for the police', 'bad'); g.commit(12); g.setWanted(1);
}
/** Takes the cash out of a drawer. By day, at a counter with somebody behind it, that is a risk. */
function drawer(g: Game, l: Lot, id: number) {
  const { sim } = g, b = sim.bizAt(l.id)!, h = sim.state.x.heist; if (!drawerFull(sim, l, id)) { g.sfx('deny'); return; }
  const robbing = h.at === l.id && (h.police !== null || h.stormed || h.open), talk = talking(g), watched = talk?.lot === l.id && !g.body.crouched;
  const seen = !sim.isClosed(b) && !robbing && id < CASHBOX && !(talk?.lot === l.id && talk.calm > 0) && (watched || !(g.body.crouched && sim.rng.chance(HEIST.sneak)));
  const got = emptyDrawer(sim, l, id)!;
  if (l.biz === 'bank') { begin(sim, l); h.loose += got.cash; } else { sim.crime(sim.district(l.id), 4); sim.bump('tills'); }
  sim.state.dirty += got.cash; sim.bump('earned', got.cash);
  const extra = got.keepsake ? ` ${keep(sim, { kind: got.keepsake, cash: 0 }, null).text}` : '';
  g.sfx('latch'); g.sfx('cash'); burst(g, l, id, got.cash); g.hooks.toast(`${money(got.cash)} from the drawer.${extra}`, 'good');
  if (seen) noticed(g, l);
}
/** Where a drawer's mouth is, for what comes flying out of it. */
function mouth(g: Game, l: Lot, id: number) {
  const f = lotFrame(l);
  if (id >= SAFE) { const s = casherSafe(l), [x, z] = f.at(s.u, s.v - 0.36); return { x, y: CURB + 0.55, z }; }
  if (id >= CASHBOX) { const r = strongroom(g.city, l.id)!, q = cashboxes(r)[id - CASHBOX], [x, z] = f.at(r.u0 + q.u - 0.22, r.v0 + q.v); return { x, y: planOf(g.city, l.id).levels.find(v => v.n === -1)!.y + q.y, z }; }
  const q = tellerDrawers(l)[id], [x, z] = f.at(q.u, q.v + 0.2); return { x, y: CURB + 0.86, z };
}
/** Bills sucked out of it and into the player's hands. The picture takes them from this list. */
export function burst(g: Game, l: Lot, id: number, cash: number) {
  g.bursts.push({ ...mouth(g, l, id), n: Math.round(Math.min(28, 8 + cash / 40)), wait: 0.18 });
  if (g.bursts.length > 6) g.bursts.shift();
}
/** Somebody at the counter saw the safe being worked. */
const caughtAtSafe = (g: Game, l: Lot, quiet: boolean) => !g.sim.isClosed(g.sim.bizAt(l.id)!) && !(quiet && g.body.crouched && g.sim.rng.chance(HEIST.sneak));
/** A check casher's safe, by ear: quiet and fiddly. Or with a core drill: quick, and heard. */
export function crack(g: Game, l: Lot, drill: boolean) {
  const { sim } = g, skill = dexterity(sim), work = drill ? new DrillWork(false, skill) : new SafeWork(skill);
  g.startMini(new BankWork(work, 'The safe', n => g.sfx(n)), o => {
    if (o === 'quit') return;
    if (o === 'lost') g.hooks.toast(drill ? 'The bit snapped. Fit a new one and go again' : 'The wheels lock up. Start over', 'bad');
    let seen = caughtAtSafe(g, l, !drill);
    if (o === 'won' && crackSafe(sim, l)) { g.sfx('latch'); g.sfx('cash'); g.hooks.toast('The safe swings open', 'good'); }
    else if (o === 'lost') { g.commit(4); if (!drill) seen = seen && sim.rng.chance(0.5); }
    if (seen) noticed(g, l);
    else if (drill && sim.isClosed(sim.bizAt(l.id)!) && sim.rng.chance(HEIST.heard)) { g.hooks.toast('Somebody heard the drill and called it in', 'bad'); g.setWanted(1); }
  });
}
/** Drawers behind the counters, and check cashers' safes. */
function counters(g: Game, near: Near, out: Target[]) {
  const { sim } = g, p = g.player; if (levelAt(p.y) !== 0) return;
  const l = g.city.lots.find(o => (o.biz === 'bank' || o.biz === 'checks') && onLot(o, p.x, p.z)); if (!l) return;
  const b = sim.bizAt(l.id); if (!b || b.faction === 0 || b.status === 'shut') return;
  const f = lotFrame(l), [ox, oz] = f.at(0, 0), v = (p.x - ox) * f.nx + (p.z - oz) * f.nz;
  tellerDrawers(l).forEach((q, i) => {
    // Only from the staff side.
    const [x, z] = f.at(q.u, q.v + 0.1); if (v < q.v + 0.1 || !near(x, z, 1.6)) return;
    out.push({ x, y: CURB + 0.83, z, label: drawerFull(sim, l, i) ? 'Empty the cash drawer' : 'This drawer is empty', act: () => drawer(g, l, i) });
  });
  if (l.biz !== 'checks') return;
  const s = casherSafe(l), [x, z] = f.at(s.u, s.v - 0.3); if (!near(x, z, 1.7) || v <= q0(l)) return;
  const at = { x, y: CURB + 0.55, z }, drill = sim.state.hand?.item === 'drill';
  if (openSafeOf(sim, l)) out.push({ ...at, label: 'Look in the safe', act: () => g.hooks.safe(l.id) });
  else if (!drawerFull(sim, l, SAFE)) out.push({ ...at, label: 'The safe is empty', act: () => g.sfx('deny') });
  else if (drill) out.push({ ...at, label: 'Drill the safe (quick, loud)', act: () => crack(g, l, true), alt: { label: 'Work the dial (quiet)', act: () => crack(g, l, false) } });
  else out.push({ ...at, label: 'Crack the safe by ear', act: () => crack(g, l, false) });
}
/** How far back the counter is, so that the safe can't be worked from the shop floor. */
const q0 = (l: Lot) => tellerDrawers(l)[0].v;

/** The police pull up outside. They know where you are only if you are still there. */
function storm(g: Game) {
  const l = jobBank(g.sim)!, f = lotFrame(l), p = g.player, q = lotPoint(l, 0), cars: Car[] = sent.get(g) ?? [], yaw = outwardYaw(l) + Math.PI / 2;
  for (const u of [f.w / 2 - 3.2, f.w / 2 + 3.2]) { const [x, z] = f.at(u, -SIDEWALK - 1.4), c = g.traffic.park(x, z, yaw, 'police'); if (c) cars.push(c); }
  sent.set(g, cars);
  for (let i = 0; i < 4; i++) { const [x, z] = f.at(f.w / 2 + (i - 1.5) * 1.5, -1.8), s = { x, z }; g.walls.resolve(s, 0.35, 0.15); const a = g.crowd.make('cop', s.x, s.z, null); a.mode = 'fight'; a.yaw = outwardYaw(l) + Math.PI; }
  g.setWanted(onLot(l, p.x, p.z) || dist2(p.x, p.z, q.x, q.z) < 25 * 25 ? 3 : 1);
}

/** Bank heists: getting ready on the spot, the job itself and the getaway. */
export const heistPlay: Play = {
  step(g, dt) {
    const { sim } = g, h = sim.state.x.heist, l = jobBank(sim), p = g.player; if (!l) return;
    guards(g, dt);
    const cars = sent.get(g); if (cars && !h.live && dist2(cars[0]?.x ?? 1e9, cars[0]?.z ?? 1e9, p.x, p.z) > 100 * 100) { g.traffic.cars = g.traffic.cars.filter(c => !cars.includes(c) || c === g.driving || c === g.lastCar); sent.delete(g); }
    if (!h.live) return;
    const now = heistClock(sim, dt); if (now === 'police') storm(g); else if (now === 'checked') { g.sfx('siren'); g.hooks.toast('The guard firm noticed the dead line. Police are on their way', 'bad'); }
    const q = lotPoint(l, 0); if (g.wanted || dist2(p.x, p.z, q.x, q.z) < AWAY * AWAY) return;
    const text = endHeist(sim, true); if (text) { g.hooks.toast(text, 'good'); g.sfx('done'); g.hooks.save(); }
  },
  targets(g, near, out) {
    counters(g, near, out);
    const p = g.player, l = banksOf(g.city).find(o => onLot(o, p.x, p.z)); if (!l || levelAt(p.y) !== -1) return;
    const { sim } = g, h = sim.state.x.heist, here = !h.live || h.at === l.id, f = lotFrame(l), level = planOf(g.city, l.id).levels.find(v => v.n === -1)!;
    const cab = level.rooms.find(r => r.kind === 'electrical')!, [ax, az] = f.at(cab.u0 + ALARM.u + ALARM.w / 2, cab.v0 + 0.15);
    if (near(ax, az, 2.2)) {
      const study = h.cased.includes('alarm') ? undefined : { label: 'Study the wiring', act: () => { g.say(learn(sim, 'alarm')); } };
      if (!here || (!h.cut && h.police === null && !h.stormed)) out.push({ x: ax, y: level.y + 1.4, z: az, label: 'Cut the alarm', act: () => wire(g, l), alt: study });
      else if (h.cut) out.push({ x: ax, y: level.y + 1.4, z: az, label: 'The line is dead', act: () => g.sfx('tick') });
    }
    if (!h.open || h.at !== l.id) return;
    const r = strongroom(g.city, l.id)!, drill = sim.state.hand?.item === 'drill';
    const [tx, tz] = f.at((r.u0 + r.u1) / 2 + TRAY.du, r.v0 + TRAY.v);
    if (h.tray > 0 && near(tx, tz, 1.9)) out.push({ x: tx, y: level.y + TRAY.y + 0.05, z: tz, label: `Take a gold bar (${h.tray} on the tray)`, act: () => { if (g.say(takeBar(sim))) g.sfx('drop', 0.6); } });
    boxesOf(sim, l).forEach((u, i) => {
      const [x, z] = f.at(r.u0 + u + BOX_W / 2, r.v0 + BOX_D); if (h.drilled.includes(i) || !near(x, z, 1.9)) return; // what came out of it is on the floor
      const empty = !isFull(sim);
      out.push({ x, y: level.y + 1.2, z, label: empty ? 'This box is empty' : drill ? `Drill box ${i + 1}` : 'Hold a core drill to open this box', act: () => { if (empty || !drill) g.sfx('deny'); else bore(g, i); } });
    });
    cashboxes(r).slice(0, cashboxCount(sim, l)).forEach((q, i) => {
      const [x, z] = f.at(r.u0 + q.u, r.v0 + q.v); if (!near(x, z, 1.8) || !drawerFull(sim, l, CASHBOX + i)) return;
      out.push({ x, y: level.y + q.y, z, label: 'Open the cashbox drawer', act: () => drawer(g, l, CASHBOX + i) });
    });
  },
};
function wire(g: Game, l: Lot) {
  const { sim } = g, h = sim.state.x.heist;
  g.startMini(new BankWork(new AlarmWork(dexterity(sim) * (h.cased.includes('alarm') ? 1.2 : 1)), 'Bank alarm', n => g.sfx(n)), o => {
    if (o === 'won') { cutAlarm(sim, l); g.hooks.toast(h.cased.includes('rounds') ? `The line is dead. The guards look in about ${Math.round(h.line!)} seconds from now` : 'The line is dead. Sooner or later somebody will notice', 'good'); } else if (o === 'lost') alarm(g, l);
  });
}
function bore(g: Game, i: number) {
  const { sim } = g, h = sim.state.x.heist, l = jobBank(sim)!, r = strongroom(g.city, l.id)!;
  g.startMini(new BankWork(new DrillWork(h.cased.includes('vault'), dexterity(sim)), `Box ${i + 1} of ${boxCount(sim)}`, n => g.sfx(n)), o => {
    if (o === 'lost') { g.hooks.toast('The bit snapped. Fit a new one and go again', 'bad'); g.commit(4); if (!h.cut) alarm(g); }
    if (o !== 'won') return;
    const n = emptyBox(sim, i); if (!n) return;
    const [x, z] = lotFrame(l).at(r.u0 + boxesOf(sim, l)[i] + BOX_W / 2, r.v0 + BOX_D + 0.4), s = sim.state;
    s.crates.push({ id: s.nextId++, item: 'loot', furn: null, n, x, y: planOf(g.city, l.id).levels.find(v => v.n === -1)!.y + 0.05, z });
    g.sfx('cash'); g.hooks.toast(`${money(n * 100)} in new bills. Put the drill down and carry it out`, 'good');
  });
}
/** How long the police keep looking before they drop a star, in seconds. */
export const patience = (g: Game) => (g.sim.state.x.heist.manhunt > g.sim.now() ? HEIST.patience : 14) * (listening(g) ? TUNE.shake : 1);
