import { describe, expect, it, vi } from 'vitest';
import { Drag } from '../src/game/race';
import { atMeet, entryOf, keepPrize, mineHere, racerKey, racesPlay, startRace } from '../src/game/races';
import { specWith } from '../src/game/carPhysics';
import { STRIP, Driver, Runner, machine, runRace, timeOf, winner } from '../src/sim/dragrace';
import { GANGS, type Gang } from '../src/sim/data';
import { me } from '../src/sim/needs';
import { backed, bossOfCrew, back, riseOf, stageUp } from '../src/sim/rise';
import { RACING, agree, arrive, askAbout, chanceOf, checkCar, coverLoss, debtTo, forCars, isBike, looksWrong, markedBy, meetNow, oddsOn, openBook, payDebt, payRate, placeBet, plan, racerOf, refusesRace, room, runNext, afterRace, settle, spotsIn, squareUp, takeDrive, takePrize, wouldAsk, type Entry, type Outcome } from '../src/sim/racing';
import { Sim } from '../src/sim/sim';
import { tieOf } from '../src/sim/chain';
import { seeGang } from '../src/sim/unlocks';
import { blockAt } from '../src/world/city';
import { CHECKS, raceNight } from '../src/tour/checks';
import { SCENARIOS } from '../src/tour/scenarios';
import { setScene, tourSim } from '../src/tour/run';
import { RaceView } from '../src/ui/race';
import { racesScreen } from '../src/ui/races';
import type { View } from '../src/ui/panel';
import { street } from './street';

const dice = (n: number) => { let a = n; return { next: () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; } }; };
const car = (kind: Parameters<typeof specWith>[0], engine = 0) => machine(specWith(kind, { parts: { engine } }));
const rate = (a: Parameters<typeof runRace>[0], b: Parameters<typeof runRace>[0], n = 60) => { const d = dice(5); let w = 0; for (let i = 0; i < n; i++) w += 1 - runRace(a, b, d).won; return w / n; };
const mine: Entry = { kind: 'coupe', color: 0, damage: 0, bought: true }, end = (won: boolean, o: Partial<Outcome> = {}): Outcome => ({ won, foul: false, blown: false, hands: 0.8, by: 'by a nose', ...o });
/** A city with a meet going on, and the player there. */
const night = (seed = 7, ok?: (s: Sim) => boolean) => { const s = new Sim(seed); s.state.dirty = 2000; raceNight(s, { kind: 'coupe' }, () => !s.state.x.racing.meet!.trouble && (!ok || ok(s))); const m = meetNow(s)!; m.seen = true; return { s, m, x: s.state.x.racing }; };
const cars = (s: Sim) => meetNow(s)!.who.map(id => racerOf(s, id)).filter(r => !isBike(r.kind));
const trusted = (s: Sim, g: Gang = 1) => { for (const q of GANGS) seeGang(s, q); tieOf(s, g).face = 80; s.state.hostility[g] = 0; };
const driving = (fix = false) => { const s = new Sim(7); s.state.dirty = 2000; trusted(s); raceNight(s, { kind: 'coupe' }, () => { if (s.state.x.racing.meet!.trouble) return false; arrive(s); const d = s.state.x.racing.meet!.drive; return !!d?.gang && !!d.fix === fix; }); return { s, m: meetNow(s)!, x: s.state.x.racing }; };

describe('a race', () => {
  it('takes about fifteen seconds in any car', () => { for (const k of ['vintage', 'hatch', 'sedan', 'coupe', 'sportbike'] as const) { const t = timeOf(car(k), 0.6); expect(t, k).toBeGreaterThan(12.5); expect(t, k).toBeLessThan(18); } });
  it('lets hands beat a somewhat better car, and a better car beat equal hands', () => {
    expect(rate({ car: car('coupe'), skill: 0.85 }, { car: car('coupe'), skill: 0.4 })).toBeGreaterThan(0.85); expect(rate({ car: car('sedan', 1), skill: 0.6 }, { car: car('sedan'), skill: 0.6 })).toBeGreaterThan(0.6); expect(rate({ car: car('coupe'), skill: 0.1 }, { car: car('sedan'), skill: 0.95 })).toBeLessThan(0.35);
  });
  it('rewards the green bands, and loses to a jumped start or an engine that goes', () => {
    const r = new Runner(car('coupe')); r.revs = STRIP.hold; r.clutch(true); expect(r.news).toContain('launch'); expect(r.marks).toEqual([1]);
    const hot = new Runner(car('coupe')); hot.revs = 0.95; hot.clutch(true); expect(hot.spin).toBeGreaterThan(0); const cold = new Runner(car('coupe')); cold.revs = 0.3; cold.clutch(true); expect(cold.news).toContain('bog');
    const early = new Runner(car('coupe')); early.clutch(false); expect(early.foul).toBe(true); expect(winner(early, r)).toBe(1); expect(winner(r, early)).toBe(0);
    for (let i = 0; i < 1500 && !r.blown; i++) r.step(1 / 60, i / 60); expect(r.blown).toBe(true); // never changed up
    const tired = new Runner(car('coupe'), 0.5); expect(tired.band[1] - tired.band[0]).toBeCloseTo(STRIP.slack);
  });
  it('runs the same at any frame rate', () => { const at = (dt: number) => { const r = new Runner(car('sedan')), d = new Driver(r, 0.7, dice(3)); let t = -1.2; for (; t < 40 && !r.over; t += dt) { d.step(dt, t); r.step(dt, t); } return r.finish; }; expect(Math.abs(at(1 / 120) - at(1 / 30))).toBeLessThan(0.35); });
  it('plays in its window from the first lamp to the end, with smoke, fire and noise', () => {
    const lane = { car: car('coupe', 1), skill: 0.5 }, d = new Drag([{ name: 'You', lane, kind: 'coupe', color: 0, look: 1 }, { name: 'Rico', lane, kind: 'sedan', color: 0, look: 2 }], true, dice(9).next); let flames = 0; const heard = new Set<string>(), lamps = new Set<number>();
    for (let i = 0; i < 3000 && !d.done; i++) { const r = d.runs[0]; lamps.add(d.lamps); if (!r.out) { d.gas(r.revs < STRIP.hold); if (d.t > 0.1) d.clutch(); } else if (r.revs >= r.band[0] + 0.03) d.clutch(); if (r.gear === 2) d.boost(); d.step(1 / 60); for (const [s] of d.sounds.splice(0)) heard.add(s); flames += d.puffs.filter(q => q.kind === 'flame').length; expect(d.puffs.length).toBeLessThanOrEqual(90); }
    expect(d.done).toBe(true); expect(d.won).toBe(0); expect([...lamps].sort()).toEqual([0, 1, 2, 3, 4]); expect(flames).toBeGreaterThan(0); for (const s of ['screech', 'shift', 'whoosh', 'cheer']) expect(heard, s).toContain(s); expect(d.hands()).toBeGreaterThan(0.8); expect(d.by).toMatch(/^by /);
  });
});

describe('a meet', () => {
  it('has room for the cars, and people on the pavement, in every city', () => { for (const seed of [1, 7, 42, 99]) { const s = new Sim(seed), all = spotsIn(s.city); expect(all.length, `${seed}`).toBeGreaterThan(2); for (const q of all) { expect(q.slots.length).toBeGreaterThan(4); expect(q.stand.length).toBeGreaterThan(11); expect(q.stand.filter(k => blockAt(s.city, k.x, k.z)).length / q.stand.length).toBeGreaterThan(0.9); } } });
  it('comes most nights, moves about, and never brings two kinds of trouble', () => {
    const s = new Sim(7), at: number[] = []; let nights = 0; for (let d = 0; d < 20; d++) { s.state.hour = 11.5; s.advance(12); const m = s.state.x.racing.meet; if (m && m.from > s.now() - 5) { nights++; at.push(m.spot); expect(m.who.length).toBeGreaterThan(5); } s.advance(12); s.state.health = 100; }
    expect(nights).toBeGreaterThanOrEqual(10); expect(nights).toBeLessThan(20); expect(new Set(at).size).toBeGreaterThan(3); for (let i = 1; i < at.length; i++) expect(at[i]).not.toBe(at[i - 1]);
  });
  it('is heard about from somebody who knows, for a price at first', () => { const { s, x } = night(); x.heard = false; const was = s.state.dirty; expect(askAbout(s, { rel: 0 }).ok).toBe(true); expect(was - s.state.dirty).toBe(RACING.tip); expect(x.heard).toBe(true); x.heard = false; expect(askAbout(s, { rel: 9 }).ok).toBe(true); expect(was - s.state.dirty).toBe(RACING.tip); });
  it('keeps motorcycles to motorcycles', () => { const { s, m } = night(); const bike = m.who.map(id => racerOf(s, id)).find(r => isBike(r.kind))!; expect(refusesRace(s, m, mine, bike)).toMatch(/motorcycles/); expect(refusesRace(s, m, { ...mine, kind: 'roadster' }, bike)).toBeNull(); expect(refusesRace(s, m, null, bike)).not.toBeNull(); });
  it('takes nothing from the random numbers of the rest of the city', () => { const a = new Sim(7), b = new Sim(7), before = JSON.stringify(a.rng); plan(a, true); arrive(a); expect(JSON.stringify(a.rng)).toBe(before); expect(b.state.people.length).toBe(a.state.people.length); });
});

describe('stakes', () => {
  it('pays better against a better car, and moves the bet both ways', () => {
    const { s, m } = night(), r = cars(s)[0]; expect(payRate(s, { ...mine, kind: 'vintage' }, r)).toBeGreaterThan(payRate(s, { ...mine, tune: { parts: { engine: 3 } } }, r));
    s.state.dirty = 1000; expect(agree(s, mine, r, 'cash', 50).ok).toBe(true); expect(s.state.dirty).toBe(950); const pays = s.state.x.racing.on!.pays; const o = settle(s, end(true)); expect(o.good).toBe(true); expect(s.state.dirty).toBe(1000 + pays); expect(m.won).toBe(pays); expect(refusesRace(s, m, mine, r)).toMatch(/tonight/);
    const q = cars(s)[1], had = s.state.dirty; agree(s, mine, q, 'cash', 50); settle(s, end(false)); expect(s.state.dirty).toBe(had - 50);
  });
  it('stops paying at the limit for a night, however it is won', () => {
    const { s, m, x } = night(); x.name = 100; m.won = RACING.cap - 30; const was = s.state.dirty; agree(s, mine, cars(s)[0], 'cash', 500); settle(s, end(true)); expect(s.state.dirty - was).toBeLessThanOrEqual(30); expect(room(m)).toBe(0);
    expect(agree(s, mine, cars(s)[1], 'cash', 50).ok).toBe(false); expect('ok' in placeBet(s, cars(s)[1].id, 50, 2)).toBe(true); expect(openBook(s).ok).toBe(false); expect(agree(s, mine, cars(s)[1], 'respect').ok).toBe(true);
  });
  it('never takes a car without a clear warning first', () => {
    const { s, x } = night(7, q => cars(q).some(r => forCars(q, r))), r = cars(s).find(q => forCars(s, q))!; expect(agree(s, mine, r, 'car').ok).toBe(false); expect(x.on).toBeNull(); expect(me(s).ride).not.toBeNull(); expect(agree(s, { ...mine, bought: false }, r, 'car', 0, true).ok).toBe(false);
    expect(agree(s, mine, r, 'car', 0, true).ok).toBe(true); expect(settle(s, end(false)).gone).toBe(true); expect(me(s).ride).toBeNull(); expect(forCars(s, r)).toBe(false);
  });
  it('gives a car that was won, to keep or to sell', () => {
    for (const keep of [true, false]) { const { s, x } = night(7, q => cars(q).some(r => forCars(q, r))), r = cars(s).find(q => forCars(s, q))!, kind = r.kind, was = s.state.dirty; agree(s, mine, r, 'car', 0, true); const o = settle(s, end(true)); expect(o.prize).toBe(r); expect(x.prize).toBe(r.id); takePrize(s, r, keep); expect(me(s).ride!.kind).toBe(keep ? kind : 'coupe'); expect(s.state.dirty).toBeGreaterThan(was); expect(s.state.dirty - was).toBeLessThanOrEqual(RACING.most); expect(takePrize(s, r, false).ok).toBe(false); }
  });
  it('leaves the house a share of bets on others, and pays the right ones', () => {
    const { s, m } = night(); s.state.x.racing.name = 40; const a = racerOf(s, m.next.a), b = racerOf(s, m.next.b), p = chanceOf(s, a, b); if (p > 0.1 && p < 0.88) expect(p * oddsOn(p)).toBeLessThan(1); expect(oddsOn(0.5)).toBeLessThan(2);
    const was = s.state.dirty, bet = placeBet(s, a.id, 100, 1.8); if ('ok' in bet) throw new Error(bet.text); expect(s.state.dirty).toBe(was - 100); afterRace(s, a.id, b.id, 0, bet); expect(s.state.dirty).toBe(was + 80); const n = placeBet(s, a.id, 100, 1.8); if ('ok' in n) throw new Error(n.text); afterRace(s, a.id, b.id, 1, n); expect(s.state.dirty).toBe(was - 20);
  });
  it('lets somebody who is known take the bets, at a profit in the long run', () => {
    let sum = 0; for (let i = 0; i < 12; i++) { const { s, m, x } = night(i + 1); expect(openBook(s).ok).toBe(false); x.name = 60; x.seed = i * 104729 + 5; expect(openBook(s).ok).toBe(true); expect('ok' in placeBet(s, m.next.a, 50, 2)).toBe(true); for (let k = 0; k < 8 && m.book; k++) runNext(s); sum += m.took; } expect(sum / 12).toBeGreaterThan(20); expect(sum / 12).toBeLessThan(500);
  });
});

describe('driving for a gang', () => {
  it('only asks somebody they trust, who is not at odds with them or counted as another\'s', () => { const s = new Sim(7); expect(wouldAsk(s, 1)).toBe(false); trusted(s); expect(wouldAsk(s, 1)).toBe(true); s.state.hostility[1] = 50; expect(wouldAsk(s, 1)).toBe(false); s.state.hostility[1] = 0; for (let i = 0; i < RACING.marked; i++) s.state.x.racing.drives.push({ gang: 2, day: s.state.day }); expect(markedBy(s)).toBe(2); expect(wouldAsk(s, 1)).toBe(false); expect(forCars(s, racerOf(s, 9))).toBe(false); });
  it('builds trust and pays a share when it is won', () => { const { s, m } = driving(), g = m.drive!.gang as Gang, bet = m.drive!.bet, was = s.state.dirty, face = tieOf(s, g).face; expect(takeDrive(s).ok).toBe(true); expect(s.state.dirty).toBe(was); expect(settle(s, end(true)).good).toBe(true); expect(s.state.dirty - was).toBe(Math.round(bet * RACING.share)); expect(tieOf(s, g).face).toBeGreaterThan(face); expect(debtTo(s, g)).toBe(0); expect(takeDrive(s).ok).toBe(false); });
  it('leaves a debt when it is lost, a bigger one with a ruined engine, and it can be paid at once', () => {
    const owe = (o: Partial<Outcome>) => { const { s, m } = driving(), g = m.drive!.gang as Gang; takeDrive(s); settle(s, end(false, o)); return { s, g, n: debtTo(s, g) }; }, a = owe({}), b = owe({ blown: true }); expect(a.n).toBeGreaterThan(0); expect(b.n - a.n).toBeCloseTo(RACING.engine, -1); expect(wouldAsk(a.s, a.g)).toBe(false); expect(payDebt(a.s, a.g).ok).toBe(true); expect(debtTo(a.s, a.g)).toBe(0); expect(wouldAsk(a.s, a.g)).toBe(true);
  });
  it('pays for a thrown race, and sometimes it comes out', () => {
    let out = 0; for (let i = 0; i < 12; i++) { const { s, m, x } = driving(true), g = m.drive!.gang as Gang; x.seed += i * 977; m.drive!.fix!.yes = true; const was = s.state.dirty, cash = m.drive!.fix!.cash; takeDrive(s); settle(s, end(false, { hands: 0.1 })); expect(s.state.dirty - was).toBe(cash); if (!x.thrown.length) continue; out++; const word = s.state.x.rivals.word, mad = s.state.hostility[g]; s.advance(40); expect(s.state.x.rivals.word).toBeLessThan(word); expect(s.state.hostility[g]).toBeGreaterThan(mad); }
    expect(out).toBeGreaterThan(2); expect(out).toBeLessThan(12);
  });
  it('is asked by crews the player backs too, who remember a loss that is not covered', () => {
    const go = (pay: boolean) => { const s = new Sim(7), c = s.state.x.rivals.crews.find(q => !q.hustle)!; bossOfCrew(s, c).rel = 20; s.state.dirty = 5000; back(s, c); const r = riseOf(s, c)!; stageUp(s, c, r); r.loyalty = 70; raceNight(s, { kind: 'coupe' }, () => { if (s.state.x.racing.meet!.trouble) return false; arrive(s); return s.state.x.racing.meet!.drive?.crew === c.corner; }); expect(backed(s)).toHaveLength(1); takeDrive(s); settle(s, end(false)); const love = r.loyalty; expect(s.state.x.racing.cover).not.toBeNull(); if (pay) expect(coverLoss(s).ok).toBe(true); s.state.x.racing.cover && (s.state.x.racing.cover.until = s.now()); s.advance(1.1); expect(s.state.x.racing.cover).toBeNull(); return r.loyalty - love; };
    expect(go(true)).toBeGreaterThan(0); expect(go(false)).toBeLessThan(-5);
  });
});

describe('trouble', () => {
  const trouble = (is: 'sabotage' | 'sore' | 'raid') => { const { s, m, x } = night(); m.trouble = { is, who: cars(s)[0].id, at: s.now() + 1, done: false, told: false }; return { s, m, x }; };
  it('gets at the player\'s car once they have raced, unless they look first', () => {
    const { s, m, x } = trouble('sabotage'); expect(looksWrong(s)).toBe(false); agree(s, mine, cars(s)[0], 'respect'); expect(x.on!.hurt).toBe(false); settle(s, end(true)); expect(looksWrong(s)).toBe(true); expect(checkCar(s).text).toMatch(/fuel line/); agree(s, mine, cars(s)[1], 'respect'); expect(x.on!.hurt).toBe(false); expect(m.trouble!.done).toBe(true);
    const t = trouble('sabotage'); agree(t.s, mine, cars(t.s)[0], 'respect'); settle(t.s, end(true)); agree(t.s, mine, cars(t.s)[1], 'respect'); expect(t.x.on!.hurt).toBe(true);
  });
  it('leaves a sore loser owing, to be squared up or let go', () => { for (const beat of [true, false]) { const { s, m } = trouble('sore'), was = s.state.dirty; agree(s, mine, cars(s)[0], 'cash', 100); const o = settle(s, end(true)); expect(o.sore).toBe(cars(s)[0].id); expect(s.state.dirty).toBe(was); const owed = m.sore!.cash; squareUp(s, beat); expect(s.state.dirty - was).toBe(beat ? owed : 0); expect(m.sore).toBeNull(); } });
  it('ends the night early when police come, wherever the player is', () => { const { s } = trouble('raid'); s.advance(3); expect(meetNow(s)).toBeNull(); });
});

describe('saves', () => {
  it('loads a save from before there was racing', () => { const s = new Sim(7), old = JSON.parse(JSON.stringify(s.snapshot())); delete old.x.racing; const n = new Sim(old); expect(n.state.x.racing.racers.length).toBeGreaterThan(8); expect(n.state.x.racing.known).toBe(false); n.advance(30); });
  it('counts a race left in the middle as lost', () => { const { s } = night(), r = cars(s)[0]; agree(s, mine, r, 'cash', 100); const n = new Sim(JSON.parse(JSON.stringify(s.snapshot()))); expect(n.state.x.racing.on).toBeNull(); expect(racerOf(n, r.id).lost).toBe(1); expect(n.state.dirty).toBe(s.state.dirty); });
});

/** A page that swallows what is put on it. */
const blank = (): unknown => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : blank()), set: () => true, apply: () => blank() });
describe('in the street', () => {
  const jump = (id: string) => { const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go)); setScene(g, go); return g; };
  const rows = (v: View | null | undefined) => v!.rows.flatMap(r => ('label' in r && 'run' in r ? [r] : []));
  it('stands ready in every check, with the player\'s car among the others', () => {
    for (const [id, key] of [['race', null], ['race-slip', null], ['race-gang', 'racejob']] as const) { const g = jump(id); expect(atMeet(g), id).not.toBeNull(); expect(mineHere(g)?.bought, id).toBe(true); const near = g.crowd.list.filter(a => a.kept?.startsWith('race')).sort((a, b) => Math.hypot(a.x - g.player.x, a.z - g.player.z) - Math.hypot(b.x - g.player.x, b.z - g.player.z))[0]; if (key) expect(g.crowd.list.some(a => a.kept === key && Math.hypot(a.x - g.player.x, a.z - g.player.z) < 2.6)).toBe(true); expect(g.traffic.cars.filter(c => c.tune && !c.bought).length).toBeGreaterThan(3); expect(near && rows(racesScreen.meet!(g, near)).length, id).toBeGreaterThan(0); }
    const g = street(0, tourSim(SCENARIOS.find(q => q.id === 'race')!.start)); setScene(g, SCENARIOS.find(q => q.id === 'race')!.start); expect(rows(racesScreen.meet!(g, g.crowd.list.find(a => a.kept === 'racehost')!)).length).toBeGreaterThan(3);
  });
  it('warns before a race for a car, and only then puts it up', () => {
    const g = jump('race-slip'), a = g.crowd.list.find(q => q.kept?.startsWith('race') && Math.hypot(q.x - g.player.x, q.z - g.player.z) < 3 && rows(racesScreen.meet!(g, q)).some(r => r.label === 'Car against car'))!, view = () => racesScreen.meet!(g, a)!;
    rows(view()).find(r => r.label === 'Car against car')!.run(); expect(g.sim.state.x.racing.on).toBeNull(); expect(JSON.stringify(view().rows)).toMatch(/only car you own.*gone for good/); rows(view()).find(r => r.label === 'Keep my car')!.run(); expect(rows(view()).some(r => r.label === 'Car against car')).toBe(true); expect(me(g.sim).ride).not.toBeNull();
  });
  it('drives a race in a window with the clock standing still, and swaps or takes the car after it', () => {
    for (const won of [true, false]) {
      const g = jump('race-slip'), r = cars(g.sim).find(q => forCars(g.sim, q) && g.crowd.list.some(a => a.kept === racerKey(q.id)))!; agree(g.sim, entryOf(mineHere(g, false))!, r, 'car', 0, true); vi.stubGlobal('document', { createElement: () => blank() }); startRace(g); vi.unstubAllGlobals(); const v = g.mini!.game as RaceView; expect(v).toBeInstanceOf(RaceView); expect(v.still).toBe(true); v.mount(blank() as HTMLElement);
      const now = g.sim.now(); g.update(0.05, { x: 0, z: 0, run: false, aim: false, jump: false, brake: false, up: 0, crouch: false }); expect(g.sim.now()).toBe(now); v.race.won = won ? 0 : 1; g.endMini(won ? 'won' : 'lost');
      if (won) { keepPrize(g, r, true); expect(g.traffic.bought()!.kind).toBe(r.kind); expect(g.traffic.cars.filter(c => c.bought)).toHaveLength(1); } else { expect(g.traffic.bought()).toBeUndefined(); expect(g.lastCar).toBeNull(); }
    }
  });
  it('scatters when police come, and packs up when the night is over', () => {
    const g = jump('race'), m = meetNow(g.sim)!; m.trouble = { is: 'raid', who: 0, at: g.sim.now() - 0.1, done: false, told: false }; for (let i = 0; i < 4; i++) racesPlay.step!(g, 0.3); const ours = () => g.crowd.list.filter(a => a.kept?.startsWith('race')); expect(ours().every(a => a.mode === 'flee')).toBe(true); expect(meetNow(g.sim)).toBeNull();
    g.player.x += 300; for (let i = 0; i < 6; i++) racesPlay.step!(g, 0.6); expect(ours()).toHaveLength(0); expect(g.traffic.cars.some(c => c.tune && !c.bought)).toBe(false);
  });
});

describe('the noise of a race', () => {
  const play = (skill: number) => {
    const lane = { car: car('coupe', 1), skill }, d = new Drag([{ name: 'Rico', lane, kind: 'coupe', color: 0, look: 1 }, { name: 'Vee', lane, kind: 'coupe', color: 0, look: 2 }], false, dice(5).next), heard: [number, string][] = [], roar: number[] = [];
    let puffs = 0; for (let i = 0; i < 4000 && !d.done; i++) { d.step(1 / 60); for (const [s] of d.sounds.splice(0)) heard.push([d.t, s]); roar.push(d.roar); puffs = Math.max(puffs, d.puffs.length); }
    return { d, heard, roar, puffs };
  };
  it('builds from a hush at the lights to a roar at the start and the finish, with horns', () => {
    const { d, heard, roar, puffs } = play(0.8);
    expect(roar[30]).toBeLessThan(0.5); expect(Math.max(...roar)).toBeGreaterThan(0.95);
    expect(heard.filter(([t, s]) => s === 'cheer' && t >= 0 && t < 0.2)).toHaveLength(1);
    expect(heard.filter(([, s]) => s === 'horn').length).toBeGreaterThanOrEqual(4);
    expect(heard.filter(([, s]) => s === 'cheer').length).toBeGreaterThanOrEqual(3);
    expect(d.won).not.toBeNull(); expect(puffs).toBeGreaterThan(10);
  });
  it('calls a close finish a photo finish', () => {
    const lane = { car: car('coupe', 1), skill: 0.8 }, same = new Drag([{ name: 'A', lane, kind: 'coupe', color: 0, look: 1 }, { name: 'B', lane, kind: 'coupe', color: 0, look: 2 }], false, () => 0.5);
    for (let i = 0; i < 4000 && same.won === null; i++) same.step(1 / 60); expect(same.photo).toBe(true);
  });
});

it('does not call a jumped start a photo finish', () => {
  const lane = { car: car('coupe', 1), skill: 0 }, d = new Drag([{ name: 'You', lane, kind: 'coupe', color: 0, look: 1 }, { name: 'B', lane, kind: 'coupe', color: 0, look: 2 }], true, () => 0.5);
  d.gas(true); d.clutch(); for (let i = 0; i < 600 && d.won === null; i++) d.step(1 / 60); expect(d.won).toBe(1); expect(d.photo).toBe(false);
});
