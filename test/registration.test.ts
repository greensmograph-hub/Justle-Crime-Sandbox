import { describe, expect, it } from 'vitest';
import { buy, stock } from '../src/sim/carlots';
import { DEAL, buyIn, costOf, dropOffs, of as lotOf_, priced, putUp, sellCar, step as buildLot, site, takeOut } from '../src/sim/dealing';
import { STORE } from '../src/sim/carstore';
import { me } from '../src/sim/needs';
import { REG, STOLEN, ask, collectPapers, contactAt, impoundRide, jobAt, knows, noPapers, of, papersFee, register, registration, release, releaseCost, skillOf, startPapers, unregistered } from '../src/sim/registration';
import { Sim, type Biz, type State } from '../src/sim/sim';
import { getBack, offStreet, registrationPlay, station } from '../src/game/registration';
import { carLotsOf } from '../src/world/carlots';
import { garagesOf } from '../src/world/garage';
import { lotPoint, lotOf } from '../src/world/city';
import { registrationScreen } from '../src/ui/registration';
import { officer, put, street } from './street';

const AT = { x: 0, z: 0, yaw: 0 };
const rich = (seed = 7) => { const s = new Sim(seed); s.state.dirty = s.state.bank = 200000; s.state.hour = 13; Object.assign(me(s).worn, { top: 'suit', shoes: 'loafers', chain: 'diamond', watch: 'iced' }); return s; };
const shops = (s: Sim) => s.state.biz.filter(b => contactAt(s, b));
const person = (s: Sim, b: Biz) => s.state.people[b.owner];
/** A contact of this skill who trusts the player and is known to them. */
function contact(s: Sim, skill: 1 | 2) { const b = shops(s).find(q => skillOf(s, person(s, q)) === skill)!; person(s, b).rel = REG.trust; of(s).known.push(b.owner); return b; }
const car = (kind = 'sedan') => ({ kind, color: 1, damage: 0.1, hot: { since: 0 } });

/** The game with the player's unregistered car at a kerb, well away from them. */
function parked() {
  const g = street(7), s = g.sim; s.state.hour = 9; s.state.dirty = 5000;
  me(s).ride = { kind: 'sedan', color: 0, damage: 0, x: 0, z: 0, yaw: 0, reg: { none: true } };
  const spot = g.traffic.kerb('sedan')!, c = g.traffic.bring(me(s).ride!, spot); g.lastCar = c;
  put(g, c.x + 200, 0.15, c.z + 200);
  const at = (hours: number) => { s.state.hour = 9 + hours; registrationPlay.step!(g, 2); };
  return { g, s, c, at };
}

describe('which cars come registered', () => {
  it('registers the used lot and the dealership, not the junk lot', () => {
    for (const [lot, l] of carLotsOf(rich().city).entries()) { const s = rich(), o = stock(s, { lot })[0]; expect(buy(s, o, false, AT).ok).toBe(true); expect(!!me(s).ride!.reg?.none).toBe(l.tier === 0); }
  });
  it('keeps that through storage and the player\u2019s own lot', () => {
    const s = rich(); lotOf_(s).name = 100; buildLot(s);
    me(s).ride = { kind: 'sedan', color: 0, damage: 0.2, paid: 800, x: 0, z: 0, yaw: 0, reg: { none: true } };
    putUp(s); const u = lotOf_(s).cars[0]; expect(u.reg?.none).toBe(true); takeOut(s, u.id); expect(me(s).ride!.reg?.none).toBe(true);
    expect(dropOffs(s).length).toBeGreaterThan(0); buyIn(s, dropOffs(s)[0].key); expect(lotOf_(s).cars.at(-1)!.reg?.none).toBe(true);
  });
  it('counts cars in an old save as registered', () => {
    const s = rich(); me(s).ride = { kind: 'sedan', color: 0, damage: 0, x: 0, z: 0, yaw: 0 };
    delete (s.state.x as Partial<typeof s.state.x>).registration;
    const old = new Sim(structuredClone(s.snapshot()) as State); expect(of(old).pound).toEqual([]); expect(unregistered(old)).toEqual([]);
  });
  it('registers at City Hall for $100, a motorcycle for $60', () => {
    const s = rich();
    for (const [kind, fee] of [['sedan', 100], ['roadster', 60]] as const) { me(s).ride = { kind, color: 0, damage: 0, x: 0, z: 0, yaw: 0, reg: { none: true } }; const cash = s.state.dirty; expect(register(s, 'ride').ok).toBe(true); expect(cash - s.state.dirty).toBe(fee); }
    expect(register(s, 'ride').ok).toBe(false); expect(STOLEN).toMatch(/never/);
  });
});

describe('towing', () => {
  it('warns at three hours, waits six, then tows it when an officer sees it', () => {
    const { g, s, c, at } = parked(); at(0); at(2.9); expect(me(s).ride!.reg!.left!.told).toBeUndefined();
    at(3.1); expect(me(s).ride!.reg!.left!.told).toBe(true);
    const cop = officer(g, 150); Object.assign(cop, { x: c.x + 3, z: c.z, y: c.y }); g.walls.clear = () => true;
    at(5.9); expect(g.traffic.cars).toContain(c);
    at(6.1); expect(g.traffic.cars).not.toContain(c); expect(of(s).pound.length).toBe(1); expect(me(s).ride).toBeNull();
  });
  it('tows it in the end with nobody looking, and leaves a registered one', () => {
    const { s, at } = parked(); at(0); for (let h = 1; h < 80 && me(s).ride; h++) at(h); expect(me(s).ride).toBeNull();
    const r = parked(); delete me(r.s).ride!.reg; for (let h = 0; h < 80; h++) r.at(h); expect(me(r.s).ride).not.toBeNull();
  });
  it('leaves it alone off the street', () => {
    const { g, s } = parked(), city = g.city;
    const l = carLotsOf(city)[0], deck = garagesOf(city)[0];
    expect(offStreet(g, { x: (l.x0 + l.x1) / 2, z: (l.z0 + l.z1) / 2, y: 0 })).toBe(true);
    if (deck) expect(offStreet(g, { x: deck.x, z: deck.z, y: 0 })).toBe(true);
    for (const kind of ['garage', 'chop']) { const b = s.state.biz.find(q => s.kind(q) === kind)!; b.faction = 0; b.status = 'owned'; const p = lotPoint(city.lots[lotOf(b.lot)], 0); expect(offStreet(g, { ...p, y: 0 }), kind).toBe(true); }
  });
  it('gives it back for the fee and registration within three days, without what was illegal', () => {
    const s = rich(); me(s).ride = { kind: 'sedan', color: 0, damage: 0, x: 0, z: 0, yaw: 0, reg: { none: true } };
    const q = impoundRide(s, [{ item: 'weed', furn: null, n: 1 }, { item: 'snacks', furn: null, n: 1 }]);
    expect(q.trunk.map(h => h.item)).toEqual(['snacks']); expect(releaseCost(q)).toBe(REG.release + REG.car);
    const cash = s.state.dirty; expect(release(s, q.id, AT).ok).toBe(true); expect(cash - s.state.dirty).toBe(250);
    expect(me(s).ride!.reg).toBeUndefined(); expect(s.state.trunk.length).toBe(1);
  });
  it('never sells one while there is nowhere to keep the car the player has now', () => {
    const s = rich(); me(s).ride = { kind: 'sedan', color: 0, damage: 0, x: 0, z: 0, yaw: 0, reg: { none: true } };
    const q = impoundRide(s, []); me(s).ride = { kind: 'hatch', color: 0, damage: 0, x: 0, z: 0, yaw: 0 };
    expect(release(s, q.id, AT).text).toMatch(/nowhere to keep/);
    const pass = (days: number) => { for (let h = 0; h < days * 24; h++) { s.state.hour = (s.state.hour + 1) % 24; if (s.state.hour === 0) s.state.day++; registration.hour(s); } };
    pass(10); expect(of(s).pound.length).toBe(1);
    // With the other car gone the three days run again.
    me(s).ride = null; pass(REG.days - 1); expect(of(s).pound.length).toBe(1); pass(2); expect(of(s).pound).toEqual([]);
  });
  it('asks for the driver as well before it moves the other car', () => {
    const s = rich(), q = (me(s).ride = { kind: 'sedan', color: 0, damage: 0, x: 0, z: 0, yaw: 0, reg: { none: true } }, impoundRide(s, []));
    const garage = s.state.biz.find(b => s.kind(b) === 'garage' && b.lot < 1000)!; garage.faction = 0; garage.status = 'owned';
    me(s).ride = { kind: 'hatch', color: 0, damage: 0, x: 0, z: 0, yaw: 0 };
    s.state.dirty = releaseCost(q) + STORE.drive - 10; expect(release(s, q.id, AT).ok).toBe(false); expect(s.state.dirty).toBeGreaterThan(0);
    s.state.dirty += 10; expect(release(s, q.id, AT).ok).toBe(true); expect(s.state.dirty).toBe(0);
  });
  it('is brought out at the station, and sold off after three days', () => {
    const { g, s, at } = parked(); impoundRide(s, []); g.traffic.cars = g.traffic.cars.filter(c => !c.bought); at(0);
    expect(station(s)).toBeDefined(); expect(getBack(g, of(s).pound[0].id).ok).toBe(true); expect(g.traffic.bought()).toBeDefined();
    impoundRide(s, []); s.state.day += REG.days + 1; registration.hour(s); expect(of(s).pound).toEqual([]);
  });
});

describe('new papers', () => {
  it('finds only some owners able, and at least one who can do anything', () => {
    for (const seed of [1, 7, 21]) { const s = rich(seed), skill = shops(s).map(b => skillOf(s, person(s, b))); expect(skill).toContain(2); expect(skill).toContain(0); }
  });
  it('is learned by asking, or from somebody who knows', () => {
    const s = rich(), b = shops(s).find(q => !skillOf(s, person(s, q)))!; person(s, b).rel = 10;
    expect(ask(s, b).ok).toBe(true); expect(of(s).known.length).toBe(1);
    expect(knows(s, s.state.people[of(s).known[0]])).toBe(true);
  });
  it('wants trust, and an expert for a fine car', () => {
    const s = rich(), b = contact(s, 1); expect(noPapers(s, b, car())).toBe(''); expect(noPapers(s, b, car('limo'))).toMatch(/artist/);
    person(s, b).rel = REG.trust - 1; expect(noPapers(s, b, car())).toMatch(/well enough/);
    expect(noPapers(s, contact(s, 2), car('limo'))).toBe(''); expect(noPapers(s, contact(s, 2), car('police'))).not.toBe('');
  });
  it('costs 30%, takes a day, and hands back a registered car with no record', () => {
    const s = rich(), b = contact(s, 2), cash = s.state.dirty;
    expect(papersFee('hatch', 0.5)).toBe(REG.least); expect(papersFee('limo', 0)).toBe(2640);
    expect(startPapers(s, b, car('coupe')).ok).toBe(true); expect(cash - s.state.dirty).toBe(papersFee('coupe', 0.1));
    expect(collectPapers(s, b.lot, AT).ok).toBe(false); s.state.day++;
    expect(collectPapers(s, b.lot, AT).ok).toBe(true); expect(jobAt(s, b.lot)).toBeUndefined();
    expect(me(s).ride!.reg).toEqual({ fake: { by: b.owner } }); expect(unregistered(s)).toEqual([]);
  });
  it('can be spotted on a weaker job, which costs trust', () => {
    const { g, s, c } = parked(), b = contact(s, 1); me(s).ride!.reg = { fake: { by: b.owner, weak: true } };
    const cop = officer(g, 150); Object.assign(cop, { x: c.x + 3, z: c.z, y: c.y }); g.walls.clear = () => true;
    for (let h = 0; h < 400 && me(s).ride; h++) { s.state.day = 2 + Math.floor(h / 24); s.state.hour = h % 24; registrationPlay.step!(g, 2); }
    expect(me(s).ride).toBeNull(); expect(c.bought).toBe(false); expect(c.hot).toBeDefined(); expect(person(s, b).rel).toBeLessThan(REG.trust);
  });
  it('takes the car in at the door', () => {
    const { g, s } = parked(); me(s).ride = null; g.traffic.cars = g.traffic.cars.filter(q => !q.bought);
    const b = contact(s, 2), p = lotPoint(g.city.lots[lotOf(b.lot)], 0), c = g.traffic.leave(p.x, p.z, 0, 'sedan'); c.hot = { since: 0 }; c.stolen = true; g.lastCar = c; s.state.dirty = 9000;
    const rows = () => registrationScreen.shop!(g, b, person(s, b), {} as never).flatMap(r => ('label' in r ? [r] : []));
    of(s).known = []; expect(rows().map(r => r.label)).toEqual(['Ask about papers for a car']);
    rows()[0].run!(); expect(rows()[0].label).toMatch(/^New papers for it/);
    rows()[0].run!(); expect(g.traffic.cars).not.toContain(c); expect(rows()[0].off).toBe(true);
    s.state.day++; rows()[0].run!(); expect(g.traffic.bought()?.kind).toBe('sedan'); expect(me(s).ride!.reg?.fake).toBeDefined();
  });
  /** A stolen car given new papers, ready to sell. */
  const repapered = (s: Sim, kind = 'coupe', damage = 0) => { const b = contact(s, 2); expect(startPapers(s, b, { ...car(kind), damage }).ok).toBe(true); s.state.day++; expect(collectPapers(s, b.lot, AT).ok).toBe(true); };
  /** What one beater clears on average with every job done, best buyer first, over the junk lots. */
  const beaterFlip = () => {
    const gains: number[] = [];
    for (const seed of [1, 7, 21, 33]) for (const o of stock(rich(seed), { lot: site(rich(seed)) })) {
      const s = rich(seed); if (!buy(s, o, false, AT).ok) continue;
      const ride = me(s).ride!; ride.damage = 0; if (ride.rough) ride.rough.todo = 0;
      const cost = costOf(ride), before = s.state.dirty; sellCar(s, 'private', false); gains.push(s.state.dirty - before - cost);
    }
    return gains.reduce((a, b) => a + b, 0) / gains.length;
  };
  it('never pays more on new papers than a beater does, whatever the car', () => {
    const beater = beaterFlip(); console.log('beater flip average', Math.round(beater));
    expect(REG.margin).toBeLessThanOrEqual(beater);
    for (const kind of ['hatch', 'coupe', 'gt', 'limo']) for (const damage of [0, 0.5]) for (const to of ['lot', 'private'] as const) {
      const s = rich(), before = s.state.dirty; repapered(s, kind, damage);
      me(s).ride!.damage = 0; sellCar(s, to, false); expect(s.state.dirty - before, `${kind} ${to}`).toBeLessThanOrEqual(REG.margin);
    }
    const s = rich(); lotOf_(s).name = 100; for (let i = 0; i < 3; i++) buildLot(s);
    repapered(s, 'limo'); const paid = me(s).ride!.paid!; putUp(s);
    const u = lotOf_(s).cars[0]; for (u.price = 0; u.price < DEAL.prices.length; u.price++) expect(priced(s, u)).toBeLessThanOrEqual(paid + REG.margin);
  });
  it('shares the day\u2019s two sales and its limit with beaters', () => {
    const flip = (s: Sim, what: 'beater' | 'papers', to: 'lot' | 'private') => {
      if (what === 'papers') { const day = s.state.day; repapered(s); s.state.day = day; }
      else me(s).ride = { kind: 'sedan', color: 0, damage: 0, paid: 600, bad: 0.5, rough: { rust: 0, odd: -1, caps: false, todo: 0, was: 0.5 }, x: 0, z: 0, yaw: 0 };
      const cost = costOf(me(s).ride!), before = s.state.dirty, r = sellCar(s, to, false); return r.ok ? s.state.dirty - before - cost : null;
    };
    const day = (a: 'beater' | 'papers', b: 'beater' | 'papers') => {
      const s = rich(), first = flip(s, a, 'private')!, second = flip(s, b, 'lot')!;
      expect(flip(s, 'papers', 'private')).toBeNull(); me(s).ride = null; expect(flip(s, 'beater', 'lot')).toBeNull();
      expect(first + second).toBeLessThanOrEqual(DEAL.day); return first + second;
    };
    const beaters = day('beater', 'beater'), both = day('beater', 'papers'), other = day('papers', 'beater'), stolen = day('papers', 'papers');
    expect(Math.max(both, other)).toBeLessThanOrEqual(beaters); expect(stolen).toBeLessThanOrEqual(Math.min(both, other));
  });
});
