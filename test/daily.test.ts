/** What a new player can do about money, meals, jewelry, cars and keeping it legal. */
import { crewBars } from '../src/sim/rivals';
import { describe, expect, it } from 'vitest';
import { CHOP_PAY, FURN, ITEMS, carWorth, type FurnKind } from '../src/sim/data';
import { idleRooms, wiring } from '../src/sim/hardware';
import { MUGGER, muggerOdds, robbed } from '../src/sim/mugger';
import { DISH_KEYS, TAKEOUT, eatTakeout, takeAway, takeout, buyPiece, charm, dexterity, fedOn, fleet, hitPower, me, meal, style, toughness, wear } from '../src/sim/needs';
import { Sim, type Biz, type Furn, type State } from '../src/sim/sim';
import { isStraight } from '../src/sim/straight';
import { keep, pawnQuote, sellJewelry } from '../src/sim/street';
import { muggerOn, sendMugger } from '../src/game/mugger';
import { joltCargo } from '../src/game/cargo';
import { put as put2raw, street } from './street';
import type { Game } from '../src/game/game';
const put2 = (g: Game, x: number, z: number) => put2raw(g, x, 0.15, z);

const put = (s: Sim, lot: number, kind: FurnKind, n = 1): Furn[] => Array.from({ length: n }, () => { const f: Furn = { id: s.state.nextId++, kind, lot, u: 0, v: 0, rot: 0, load: {}, left: 0, done: 0 }; s.state.furn.push(f); return f; });
const shop = (s: Sim, ...kinds: string[]): Biz => { const b = s.state.biz.find(x => kinds.includes(s.kind(x)) && x.faction === -1 && !crewBars(s, x))!; b.dealDay = 0; return b; };
const reload = (s: State) => new Sim(JSON.parse(JSON.stringify(s)) as State);

describe('online hardware', () => {
  it('leaves machines idle until what they hang off is in the same room', () => {
    const s = new Sim(3), home = s.home().lot; s.state.bank = 5000; s.state.furn = s.state.furn.filter(f => f.kind !== 'computer');
    const rigs = put(s, home, 'rig', 5); expect(wiring(s).on.size).toBe(0); expect(idleRooms(s)[0]).toContain('needs a computer in the room (5 idle)');
    s.advance(12); expect(s.state.online.coins).toBe(0); expect(s.state.bank).toBe(5000);
    put(s, home, 'computer'); expect(rigs.filter(f => wiring(s).on.has(f.id))).toHaveLength(4);
    s.advance(12); expect(s.state.online.coins).toBeGreaterThan(0);
  });
  it('wants both a server rack and drives for render nodes', () => {
    const s = new Sim(3), home = s.home().lot; put(s, home, 'computer'); put(s, home, 'node', 4); put(s, home, 'netrack'); expect(wiring(s).on.size).toBe(0);
    put(s, home, 'drives'); expect(wiring(s).on.size).toBe(3);
  });
  it('lets a save from before keep earning with what it had, and asks for hardware only for new machines', () => {
    const s = new Sim(3), home = s.home().lot; put(s, home, 'rig', 2); put(s, home, 'phonewall'); s.state.orders.push({ furn: 'node', lot: home, eta: 9 });
    const old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x as unknown as Record<string, unknown>).hardware;
    const back = new Sim(old); back.state.furn = back.state.furn.filter(f => f.kind !== 'computer'); expect(back.state.x.hardware.builtIn).toEqual({ rig: 2, phonewall: 1, node: 1, burner: 0 }); expect(wiring(back).on.size).toBe(3);
    const [more] = put(back, home, 'rig'); expect(wiring(back).on.has(more.id)).toBe(false);
    expect(reload(back.snapshot()).state.x.hardware.builtIn.rig).toBe(2);
  });
});

describe('meals', () => {
  it('give one boost at a time, which wears off', () => {
    const s = new Sim(5), b = shop(s, 'diner'); s.state.dirty = 500; s.state.health = 40; me(s).energy = 60;
    const base = { dex: dexterity(s), charm: charm(s) };
    for (const id of DISH_KEYS) {
      expect(meal(s, b, id).ok, id).toBe(true); expect(fedOn(s)!.id).toBe(id);
      expect([hitPower(s) > 1, dexterity(s) > base.dex, fleet(s) > 1, toughness(s) < 1, charm(s) > base.charm].filter(Boolean)).toHaveLength(1);
    }
    s.advance(7); expect(fedOn(s)).toBeNull(); expect(charm(s)).toBe(base.charm);
  });
});

describe('food to go', () => {
  it('is paid for at once and does nothing until eaten', () => {
    const s = new Sim(5), b = shop(s, 'diner'); s.state.dirty = 500; s.state.health = 40; me(s).energy = 40;
    expect(takeAway(s, b, 'steak', 'Carne asada plate').ok).toBe(true); expect(s.state.dirty).toBe(472); expect(s.state.health).toBe(40); expect(fedOn(s)).toBeNull();
    const back = reload(s.snapshot()); expect(takeout(back)).toEqual([{ dish: 'steak', name: 'Carne asada plate' }]);
    expect(eatTakeout(back, 0).ok).toBe(true); expect(fedOn(back)!.id).toBe('steak'); expect(back.state.health).toBe(90); expect(me(back).energy).toBeGreaterThan(40);
    expect(takeout(back)).toEqual([]); expect(eatTakeout(back, 0).ok).toBe(false);
  });
  it('only carries so much', () => {
    const s = new Sim(5), b = shop(s, 'diner'); s.state.dirty = 500;
    for (let i = 0; i < TAKEOUT; i++) expect(takeAway(s, b, 'pie').ok).toBe(true);
    const cash = s.state.dirty; expect(takeAway(s, b, 'pie').ok).toBe(false); expect(s.state.dirty).toBe(cash);
  });
});

describe('jewelry', () => {
  it('goes to the pocket when taken off, without filling it, and can be stored', () => {
    const s = new Sim(5), b = shop(s, 'jewelry'); s.state.dirty = 5000; const used = s.pocketUsed();
    expect(buyPiece(s, b, 'gold').ok).toBe(true); const up = style(s);
    expect(wear(s, 'gold').ok).toBe(true); expect(s.state.bag.j_gold).toBe(1); expect(style(s)).toBeLessThan(up); expect(s.pocketUsed()).toBe(used);
    const home = s.home(), [rack] = put(s, home.lot, 'shelf'); s.load(rack); expect(home.store.j_gold).toBe(1); expect(s.state.bag.j_gold).toBe(0);
    expect(wear(s, 'gold').ok).toBe(false);
  });
  it('turns found pieces into things that can be worn or sold', () => {
    const s = new Sim(5), b = shop(s, 'pawn'); keep(s, { kind: 'necklace', cash: 0 }, null); keep(s, { kind: 'ring', cash: 0 }, null);
    expect(s.state.bag.j_necklace).toBe(1); expect(s.state.x.street.loot).toHaveLength(0); expect(pawnQuote(s, b).n).toBe(0);
    expect(wear(s, 'necklace').ok).toBe(true); const cash = s.state.dirty; expect(sellJewelry(s, b, 'j_ring').ok).toBe(true); expect(s.state.dirty).toBe(cash + ITEMS.j_ring.price);
  });
  it('moves an older save\'s closet and finds into the pockets', () => {
    const s = new Sim(5); me(s).closet.push('silver', 'hoodie'); s.state.x.street.loot.push({ kind: 'watch', from: -1 }, { kind: 'phone', from: -1 });
    const back = reload(s.snapshot()); expect(back.state.bag.j_silver).toBe(1); expect(back.state.bag.j_watch).toBe(1);
    expect(me(back).closet).toEqual(['hoodie']); expect(back.state.x.street.loot.map(l => l.kind)).toEqual(['phone']);
  });
});

describe('muggers', () => {
  it('only pick on somebody well dressed and away from their own corners', () => {
    const s = new Sim(5), corner = s.city.corners.find(c => s.control(c.id) !== 0)!.id;
    expect(muggerOdds(s, corner)).toBe(0);
    Object.assign(me(s).worn, { top: 'suit', shoes: 'loafers', chain: 'diamond' }); const odds = muggerOdds(s, corner); expect(odds).toBeGreaterThan(0);
    const was = s.state.influence[corner]; s.state.influence[corner] = [9, 0, 0]; expect(muggerOdds(s, corner)).toBe(0); s.state.influence[corner] = was;
    me(s).jumped = s.now(); expect(muggerOdds(s, corner)).toBe(0); s.advance(MUGGER.rest + 1); expect(muggerOdds(s, corner)).toBeGreaterThan(0);
  });
  it('take what is worn and half the cash', () => {
    const s = new Sim(5); Object.assign(me(s).worn, { chain: 'gold', watch: 'steel' }); s.state.dirty = 400;
    expect(robbed(s)).toBe('They took your gold chain, your steel watch, $200.'); expect(me(s).worn.chain).toBeUndefined(); expect(s.state.dirty).toBe(200);
  });
  it('walk up in the street, ask, and swing if they are not paid', () => {
    const g = street(1), s = g.sim; let a = null;
    const b = g.city.blocks[g.city.lots[g.city.home].block]; put2(g, (b.x0 + b.x1) / 2, b.z0 + 1.5);
    for (let i = 0; i < 16 && !a; i++) { g.player.yaw = (i / 16) * Math.PI * 2; a = sendMugger(g); }
    expect(a).not.toBeNull(); const hp = s.state.health;
    for (let i = 0; i < 600 && muggerOn(g)?.stage !== 'asking'; i++) g.update(1 / 30, { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false });
    expect(muggerOn(g)?.stage).toBe('asking');
    for (let i = 0; i < 600 && s.state.health === hp; i++) g.update(1 / 30, { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false });
    expect(s.state.health).toBeLessThan(hp); expect(g.wanted).toBe(0);
  });
});

describe('cars and keeping it legal', () => {
  it('pays less for a dented car or one seen being taken, and nothing while wanted', () => {
    expect(carWorth({})).toBe(1); expect(carWorth({ damage: 1 })).toBeCloseTo(0.3); expect(carWorth({ seen: true })).toBeCloseTo(0.6);
    const s = new Sim(4), b = shop(s, 'garage'); s.state.people[b.owner].rel = 60; s.state.x.rivals.crews = []; // no crew to say who deals there
    expect(s.chopCar(b, { wanted: 1 }).ok).toBe(false); const cash = s.state.dirty;
    expect(s.chopCar(b, { damage: 1, seen: true }).ok).toBe(true); expect(s.state.dirty - cash).toBeLessThanOrEqual(Math.round(CHOP_PAY[1] * 0.18));
  });
  it('throws a crate out of a battered trunk, and destroys the load of a wreck', () => {
    const g = street(1), s = g.sim, c = g.traffic.cars.find(q => q.mode === 'parked')!; g.lastCar = c;
    s.state.trunk = [{ item: 'weed', furn: null, n: 5 }, { item: 'soil', furn: null, n: 2 }]; const loose = s.state.crates.length;
    c.damage = 0.4; joltCargo(g, c, 12); expect(s.state.trunk).toHaveLength(2);
    c.damage = 0.7; joltCargo(g, c, 8); expect(s.state.trunk).toHaveLength(1); expect(s.state.crates).toHaveLength(loose + 1);
    c.damage = 1; joltCargo(g, c, 8); expect(s.state.trunk).toHaveLength(0); expect(s.state.crates).toHaveLength(loose + 1);
  });
  it('has shopkeepers who will not buy, however much they trust the player', () => {
    let seen = 0, all = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = new Sim(seed);
      for (const b of s.state.biz) { if (b.owner < 0 || b.faction !== -1 || crewBars(s, b)) continue; all++; if (!isStraight(s, b)) continue; seen++;
        expect(['chop', 'pawn', 'checks', 'bar']).not.toContain(s.kind(b)); s.state.people[b.owner].rel = 50; expect(s.canDeal(b)).toBe(false); expect(s.makeFront(b).ok).toBe(false);
        b.dealDay = 2; expect(s.canDeal(b)).toBe(true); b.dealDay = -1; }
    }
    expect(seen / all).toBeGreaterThan(0.05); expect(seen / all).toBeLessThan(0.3);
    expect(FURN.computer.cost).toBeGreaterThan(0);
  });
});
