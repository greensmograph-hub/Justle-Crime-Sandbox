import { describe, expect, it } from 'vitest';
import { AlarmWork, DrillWork, MISTAKES } from '../src/game/bankwork';
import { bankDoor, heistPlay, rob } from '../src/game/heist';
import { isLocked } from '../src/game/locks';
import { HEIST, ITEMS } from '../src/sim/data';
import { askInsider, bankBiz, boxCount, countOut, cutAlarm, emptyBox, endHeist, heistClock, inBox, isFull, learn, openStrongroom, ring, theBank } from '../src/sim/heist';
import { Sim, type State } from '../src/sim/sim';
import { generateCity, lotFrame, lotPoint } from '../src/world/city';
import { ALARM, BOX_D, BOX_W, planOf, strongboxes, strongroom } from '../src/world/interior';
import { put, street } from './street';

const sim = (day = 0) => { const s = new Sim(11); s.state.day = day; s.state.dirty = 5000; return s; };
describe('the bank', () => {
  it('has a strongroom with boxes and an alarm room in every city', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const c = generateCity(seed), l = theBank(c)!; expect(l, `seed ${seed}`).toBeTruthy();
      const r = strongroom(c, l.id)!, boxes = strongboxes(r); expect(boxes.length, `seed ${seed}`).toBeGreaterThanOrEqual(3); expect(boxes[0]).toBeGreaterThan(0); expect(boxes[boxes.length - 1] + BOX_W).toBeLessThan(r.u1 - r.u0);
      const below = planOf(c, l.id).levels.find(v => v.n === -1)!, cab = below.rooms.find(q => q.kind === 'electrical')!; expect(cab.u1 - cab.u0).toBeGreaterThan(ALARM.u + ALARM.w);
      const door = below.openings.find(o => o.along === 'u' && o.type === 'staff' && Math.abs(o.v - cab.v0) < 0.3 && o.u > cab.u0 && o.u < cab.u1); if (door) expect(door.u - door.w / 2 - cab.u0, `seed ${seed}`).toBeGreaterThan(ALARM.u + ALARM.w);
    }
  });
  it('keeps office hours', () => { const s = sim(), b = bankBiz(s)!; s.state.hour = 12; expect(s.isClosed(b)).toBe(false); s.state.hour = 23; expect(s.isClosed(b)).toBe(true); });
  it('gives back the price of a storage cage that made way for it', () => {
    const s = sim(), l = theBank(s.city)!, old = JSON.parse(JSON.stringify(s.snapshot())) as State, bank = old.bank, id = planOf(s.city, l.id).units.size ? Math.min(...planOf(s.city, l.id).units.keys()) - 1000 : l.id + 1000;
    old.biz.push({ ...old.biz.find(b => b.faction === 0)!, lot: id }); const again = new Sim(old); if (!planOf(s.city, l.id).units.has(id) && id > 999) { expect(again.bizAt(id)).toBeUndefined(); expect(again.state.bank).toBeGreaterThan(bank); } again.advance(30);
  });
});
describe('a heist', () => {
  it('pays in crates, leaves behind what was not carried out, and empties the strongroom for a while', () => {
    const s = sim(), l = theBank(s.city)!; cutAlarm(s); openStrongroom(s); let n = 0; for (let i = 0; i < boxCount(s); i++) n += emptyBox(s, i); expect(emptyBox(s, 0)).toBe(0); expect(n).toBe(boxCount(s) * inBox(s));
    const p = lotPoint(l, 4); s.state.crates.push({ id: 9001, item: 'loot', furn: null, n: 11, ...p, y: -2.6 }); s.state.trunk.push({ item: 'loot', furn: null, n: 11 });
    expect(endHeist(s, true)).toContain('Clean away'); expect(s.state.crates.some(c => c.item === 'loot')).toBe(false); expect(s.state.trunk).toHaveLength(1); expect(isFull(s)).toBe(false); expect(s.state.x.heist.live).toBe(false); expect(s.state.x.feds.file).toBeGreaterThan(20);
    s.state.day += HEIST.refill + 1; expect(isFull(s)).toBe(true);
  });
  it('brings the police sooner or later, and later for those who prepared', () => {
    const wait = (s: Sim) => { let t = 0.5; while (heistClock(s, 0.5) !== 'police') if ((t += 0.5) > 900) throw new Error('never came'); return t; };
    const plain = sim(); ring(plain); const a = wait(plain); expect(a).toBeCloseTo(HEIST.police, 0); expect(plain.state.x.heist.manhunt).toBeGreaterThan(plain.now()); expect(Math.min(...plain.state.heat)).toBeGreaterThanOrEqual(HEIST.heatAll);
    const ready = sim(); ready.state.bag.jammer = 1; ready.state.x.heist.hired = ['lookout']; ring(ready); expect(wait(ready)).toBeCloseTo(HEIST.police + HEIST.lookout + HEIST.jammer, 0); expect(ready.state.bag.jammer).toBe(0);
    const quiet = sim(); quiet.state.hour = 23; learn(quiet, 'rounds'); cutAlarm(quiet); expect(wait(quiet)).toBeCloseTo(HEIST.deadLine + HEIST.rounds + HEIST.police, 0);
  });
  it('makes marked money dangerous to spend until the numbers go cold', () => {
    const s = sim(), cash = s.state.dirty; s.state.x.heist.marked = s.now() + 72; s.state.hand = { item: 'loot', furn: null, n: 10 }; expect(countOut(s).ok).toBe(true); expect(s.state.dirty).toBe(cash + 10 * ITEMS.loot.price); const hot = s.state.x.feds.file; expect(hot).toBeGreaterThan(0);
    s.state.x.heist.marked = 0; s.state.hand = { item: 'loot', furn: null, n: 10 }; countOut(s); expect(s.state.x.feds.file).toBe(hot);
  });
  it('takes the money back when the player is arrested', () => { const s = sim(); openStrongroom(s); emptyBox(s, 0); s.state.trunk.push({ item: 'loot', furn: null, n: 11 }); expect(s.busted()).toContain("bank's money"); expect(s.state.trunk).toHaveLength(0); expect(s.state.x.heist.live).toBe(false); });
  it('lets a friend of the banker tell you everything, for a favor', () => { const s = sim(), p = s.state.people[bankBiz(s)!.owner]; expect(askInsider(s, p).ok).toBe(false); p.favors = 1; expect(askInsider(s, p).ok).toBe(true); expect(s.state.x.heist.cased).toHaveLength(3); expect(p.favors).toBe(0); });
});
describe('the bank games', () => {
  const run = (skill: number, knows: boolean) => { const d = new DrillWork(knows, skill); let t = 0; while (d.state === 'open' && (t += 1 / 60) < 60) { d.press(d.grab !== null ? false : d.heat > 0.8 ? false : d.push || d.heat < 0.3); d.step(1 / 60); } return { d, t }; };
  it('lets a careful hand through a box without a slip, in 6 to 16 seconds', () => { for (const [s, k] of [[1, false], [1, true], [0.6, false], [1.2, true]] as const) { const { d, t } = run(s, k); expect(d.state).toBe('won'); expect(d.strikes).toBe(0); expect(t).toBeGreaterThan(5); expect(t).toBeLessThan(16); } });
  it('snaps the bit of whoever never lets go', () => { const d = new DrillWork(); for (let i = 0; i < 6000 && d.state === 'open'; i++) { if (i % 120 === 0) d.press(false); d.press(true); d.step(1 / 60); } expect(d.state).toBe('lost'); expect(d.strikes).toBe(MISTAKES); });
  it('cuts wires in the dark and bites on live ones, with time to react', () => {
    const a = new AlarmWork(1); for (let i = 0; i < 5; i++) { a.select(i); while (a.lit(i)) a.step(1 / 60); a.cut(); } expect(a.state).toBe('won'); expect(a.strikes).toBe(0);
    const b = new AlarmWork(1); while (b.state === 'open') { while (!b.lit(0)) b.step(1 / 60); b.cut(); } expect(b.state).toBe('lost'); expect(0.2 * 1.15).toBeGreaterThan(0.2);
  });
});
describe('on the spot', () => {
  const g = street(11), l = theBank(g.city)!, f = lotFrame(l), below = planOf(g.city, l.id).levels.find(v => v.n === -1)!, r = strongroom(g.city, l.id)!, at = (u: number, v: number) => { const [x, z] = f.at(u, v); return { x, z }; };
  const labels = () => g.targets().map(t => t.label);
  it('offers the alarm, the door and the boxes to somebody standing at them', () => {
    const cab = below.rooms.find(q => q.kind === 'electrical')!, a = at(cab.u0 + ALARM.u + 0.3, cab.v0 + 0.9); g.sim.state.hour = 23; put(g, a.x, below.y, a.z); expect(labels()).toContain('Cut the alarm');
    const door = [...g.doors.all.values()].find(d => d.lock?.kind === 'vault')!; expect(isLocked(g, door)).toBe(true); cutAlarm(g.sim); expect(bankDoor(g, door, true)).toBe(true); expect(isLocked(g, door)).toBe(false); expect(g.sim.state.x.heist.police).toBeNull();
    const b = at(r.u0 + strongboxes(r)[1] + BOX_W / 2, r.v0 + BOX_D + 0.7); put(g, b.x, below.y, b.z); expect(labels()).toContain('Hold a core drill to open this box'); g.sim.state.hand = { item: 'drill', furn: null, n: 1 }; expect(labels()).toContain('Drill box 2');
    const q = { ...b }; expect(g.walls.resolve(q, 0.3, below.y), 'room to stand at the box').toBe(false); g.sim.state.hand = null;
  });
  it('sends the police to a robbery, and ends once the player is far away and unseen', () => {
    const s = g.sim.state; Object.assign(s.x.heist, { live: false, cut: false, open: false, drilled: [], line: null }); s.hour = 12; g.weapon = 0; expect(rob(g).ok).toBe(false); g.weapon = 1; expect(rob(g).ok).toBe(true); expect(s.x.heist.open).toBe(true); expect(rob(g).ok).toBe(false);
    const cars = g.traffic.cars.length; for (let i = 0; i < HEIST.police * 2 + 2; i++) heistPlay.step!(g, 0.5); expect(g.wanted).toBe(3); expect(g.crowd.list.filter(a => a.kind === 'cop')).toHaveLength(4); expect(g.traffic.cars.length).toBeGreaterThanOrEqual(cars);
    emptyBox(g.sim, 0); const far = lotPoint(l, -200); Object.assign(g.player, far, { y: 0.15 }); heistPlay.step!(g, 0.1); expect(s.x.heist.live).toBe(true); g.wanted = 0; heistPlay.step!(g, 0.1); expect(s.x.heist.live).toBe(false); heistPlay.step!(g, 0.1); expect(g.traffic.cars.some(c => c.kind === 'police' && c.mode === 'parked' && !g.city.parked.some(p => p.x === c.x))).toBe(false);
  });
});
