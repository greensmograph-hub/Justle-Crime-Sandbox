import { collect } from '../src/sim/stash';
import { describe, expect, it } from 'vitest';
import { missionsPlay } from '../src/game/missions';
import { isLocked } from '../src/game/locks';
import { servicePoint } from '../src/game/missions';
import type { Target } from '../src/game/game';
import { BIZ, FURN, ITEMS, ITEM_KEYS, type Item } from '../src/sim/data';
import { askEvents, askGear, askShop, askTables, askTrade, askUnit, askWorker, askable, goodWord, mutual } from '../src/sim/favors';
import { HOTEL, hotelPrice, quitHotel, signHotel, supply, tastesOf } from '../src/sim/hotels';
import { BIG, bigFrom, bigPlace, bigText, claimBig, dropOff, giveBig, guardEnd, handCar, offerFrom, rewardText, rewardsOf, takeBig, tipped, type Big, type BigKind } from '../src/sim/missions';
import { PARTY, accept, isGuest, join, mingle, partyAt, partyOn, planParty, thankHost } from '../src/sim/parties';
import { Sim, type Person } from '../src/sim/sim';
import { PACE, SKILL_KEYS, knows, learnSkill, skill, skillPace } from '../src/sim/skills';
import { FADE, fadeAll, fading, memoryText, remember } from '../src/sim/trust';
import { quirksOf } from '../src/sim/persona';
import { lotOf, lotPoint } from '../src/world/city';
import { hotelsOf, serviceRoom } from '../src/world/hotels';
import { placeY } from '../src/world/interior';
import { put, street } from './street';

const owners = (s: Sim) => s.state.biz.filter(b => b.owner >= 0 && b.faction === -1 && b.status === 'free' && s.kind(b) !== 'bank').map(b => s.state.people[b.owner]);
const plain = (s: Sim) => owners(s).find(p => !quirksOf(p).some(q => ['loyal', 'grudge', 'forgiving'].includes(q)))!;
const until = (s: Sim, at: number) => { while (s.now() < at) s.advance(Math.min(1, at - s.now() + 0.001)); };
/** Looks through people and days until somebody asks for this kind of job, and takes it. */
function big(s: Sim, kind: BigKind): { j: Big; p: Person } {
  for (let d = 0; d < 40; d++, s.state.day++) for (const p of owners(s)) { p.rel = 30; const o = offerFrom(s, p); if (typeof o !== 'string' && o.kind === kind) { expect(takeBig(s, p).ok).toBe(true); return { j: bigFrom(s, p)!, p }; } }
  throw new Error(`nobody asks for ${kind}`);
}

describe('memories', () => {
  it('merge when the same thing happens again, and hold the trust they gave', () => {
    const s = new Sim(3), p = plain(s); p.rel = 0; p.memory = []; for (let i = 0; i < 4; i++) remember(s, p, 3, `You brought ${i} jars`); expect(p.memory).toHaveLength(1); expect(p.memory[0].held).toBe(12); expect(p.rel).toBe(12); expect(memoryText(s, p, p.memory[0])).toContain('4 times');
  });
  it('fade after a while, and take their trust with them, good and bad alike', () => {
    const s = new Sim(3), p = plain(s); p.rel = 0; p.memory = []; remember(s, p, 6, 'Nice'); remember(s, p, -4, 'Rude'); fadeAll(s); expect(p.rel).toBe(2);
    s.state.day += FADE.most + 1; expect(fading(s, p, p.memory[0])).toBe(true); for (let i = 0; i < 10; i++) fadeAll(s); expect(p.rel).toBe(0); expect(p.memory).toHaveLength(0);
  });
  it('stay with the crew and with fronts, and old saves keep the trust they had', () => {
    const s = new Sim(4), p = plain(s); p.rel = 0; p.memory = [{ day: 0, delta: 9, text: 'From an old save' }]; p.rel = 9; s.state.day += 60; fadeAll(s); expect(p.rel).toBe(9);
    remember(s, p, 6, 'New'); s.bizAt(p.lot)!.faction = 0; s.state.day += 60; fadeAll(s); expect(p.rel).toBe(15);
  });
});

describe('favors', () => {
  const owed = (seed: number) => { const s = new Sim(seed), p = owners(s)[5]; p.favors = 3; p.rel = 30; return { s, p }; };
  it('find buyers and sellers, and cost one each', () => {
    const { s, p } = owed(6), sell = askable(s, p, 'sell')[0], buy = askable(s, p, 'buy')[0], a = askTrade(s, p, buy, 'buy'), b = askTrade(s, p, sell, 'sell');
    expect(a.ok && b.ok).toBe(true); expect(s.bizAt(a.lot!)!.demand[buy]).toBeGreaterThan(1); expect(s.bizAt(b.lot!)!.stock[sell]).toBeGreaterThan(1); expect(p.favors).toBe(1);
  });
  it('find somebody who will join right away', () => { const { s, p } = owed(7), r = askWorker(s, p), q = s.state.people.find(x => x.lot === r.lot && x.job === 'street' && x.memory.some(m => m.text.includes(p.first)))!; expect(r.ok).toBe(true); s.state.dirty = 5000; expect(s.recruit(q).ok).toBe(true); });
  it('make places cheaper for a few days', () => {
    const { s, p } = owed(8), r = askUnit(s, p), now = s.unitCost(r.lot!); expect(tipped(s, r.lot!)).toBe(true); s.state.x.missions.tips = {}; expect(now / s.unitCost(r.lot!)).toBeCloseTo(BIG.tip, 1);
    const q = askShop(s, p), b = s.bizAt(q.lot!)!, low = s.buyValue(b), need = s.trustFor('sellup', s.state.people[b.owner]); s.advance(BIG.tipHours + 24); expect(tipped(s, q.lot!)).toBe(false); expect(s.trustFor('sellup', s.state.people[b.owner])).toBe(need + BIG.tipTrust); expect(low).toBeGreaterThan(0);
  });
  it('get an invitation, a good word, a weapon and a spot for tables', () => {
    const { s, p } = owed(9); expect(askEvents(s, p).ok).toBe(true); expect(s.state.x.missions.party!.going).toBe(true); expect(askEvents(s, p).ok).toBe(false); expect(p.favors).toBe(2);
    for (const l of p.links) s.state.people[l.id].met = true; const q = mutual(s, p)[0]; if (q) { const was = q.rel; expect(goodWord(s, p, q).ok).toBe(true); expect(q.rel).toBeGreaterThan(was); }
    p.favors = 3; expect(askGear(s, p, 'pistol').ok).toBe(true); expect(s.state.weapons.pistol).toBe(true); expect(p.favors).toBe(1); expect(askTables(s, p).ok).toBe(false); p.favors = 2; expect(askTables(s, p).ok).toBe(true); expect(p.favors).toBe(0); expect(askUnit(s, p).ok).toBe(false);
  });
});

describe('bigger jobs', () => {
  it('need trust, stay the same when asked twice, and are limited', () => {
    const s = new Sim(10), p = owners(s)[2]; p.rel = 0; expect(offerFrom(s, p)).toContain('trust'); p.rel = 20; expect(offerFrom(s, p)).toEqual(offerFrom(s, p));
    for (const q of owners(s)) { q.rel = 20; takeBig(s, q); } expect(s.state.x.missions.jobs).toHaveLength(BIG.most);
  });
  it('goods, a crate at a time, then a choice of thanks', () => {
    const s = new Sim(11), { j, p } = big(s, 'stock'); s.state.bag[j.item] = 3; expect(giveBig(s, j).ok).toBe(true); expect(j.got).toBe(3); s.state.bag[j.item] = 99; giveBig(s, j); expect(s.state.bag[j.item]).toBe(99 - j.n + 3); expect(j.ready).toBe(true);
    const r = rewardsOf(s, j), cash = r.find(x => x.kind === 'cash')!, was = s.state.dirty; expect(r.length).toBeGreaterThan(1); expect(claimBig(s, j, cash).ok).toBe(true); expect(s.state.dirty).toBeGreaterThan(was); expect(claimBig(s, j, cash).ok).toBe(false); expect(offerFrom(s, p)).toContain('Ask again');
  });
  it('parcels against the clock, which police can take', () => {
    const s = new Sim(12), { j } = big(s, 'run'); expect(s.carrying('parcel')).toBe(0); collect(s, j); expect(s.carrying('parcel')).toBe(j.n); expect(bigPlace(s, j)).toBe(j.stops[0]); for (const l of [...j.stops]) expect(dropOff(s, j, l).ok).toBe(true); expect(j.ready).toBe(true); expect(s.carrying('parcel')).toBe(0);
    const t = new Sim(12), late = big(t, 'run'), rel = late.p.rel; until(t, late.j.due + 1.5); expect(t.state.x.missions.jobs).toHaveLength(0); expect(t.carrying('parcel')).toBe(0); expect(late.p.rel).toBeLessThan(rel);
    const u = new Sim(12); collect(u, big(u, 'run').j); u.busted(); expect(u.state.x.missions.jobs).toHaveLength(0); expect(u.carrying('parcel')).toBe(0);
  });
  it('a loan, a car, and a corner', () => {
    const s = new Sim(13), m = big(s, 'money'); s.state.dirty = m.j.n; expect(giveBig(s, m.j).ok).toBe(true); expect(s.state.dirty).toBe(0); expect(rewardsOf(s, m.j).every(r => r.kind !== 'cash')).toBe(true);
    const c = big(s, 'car'); expect(handCar(s, c.j, 'tank').ok).toBe(false); expect(handCar(s, c.j, c.j.car).ok).toBe(true); expect(c.j.ready).toBe(true);
    const t = big(s, 'turf'), corner = s.lot(s.bizAt(t.p.lot)!).corner; expect(t.j.ready).toBe(false); s.state.influence[corner] = [100, 0, 0]; for (const b of s.state.biz) if (s.lot(b).corner === corner && b !== s.bizAt(t.p.lot)) { b.faction = 0; b.status = 'owned'; } s.advance(1.1); expect(s.control(corner) === 0 ? t.j.ready : true).toBe(true);
  });
  it('a shop to guard, lost if nobody comes, and guards nearby help', () => {
    const s = new Sim(14), { j, p } = big(s, 'guard'), b = s.bizAt(p.lot)!; until(s, j.due + BIG.siege + 1.1); expect(s.state.x.missions.jobs).toHaveLength(0); expect(s.isClosed(b)).toBe(true);
    const t = new Sim(14), g = big(t, 'guard'); guardEnd(t, g.j, true); expect(g.j.ready).toBe(true);
  });
  it('every kind of thanks works', () => {
    const s = new Sim(15), p = owners(s)[3], units = s.state.biz.length; for (const r of [{ kind: 'favors', n: 2 }, { kind: 'skill', skill: 'still' }, { kind: 'car' }, { kind: 'unit' }, { kind: 'gun' }] as Big['rewards']) {
      const j: Big = { id: 1, kind: 'money', giver: p.id, due: 0, rewards: [r], ready: true, item: 'parcel', n: 1, got: 0, stops: [], car: '' }; s.state.x.missions.jobs.push(j); expect(rewardText(s, r, j).join()).not.toContain('undefined'); expect(bigText(s, j)).toContain(p.first); expect(claimBig(s, j, r).ok, r.kind).toBe(true);
    }
    expect(p.favors).toBe(2); expect(knows(s, 'still')).toBe(true); expect(s.state.weapons.pistol).toBe(true); expect(s.state.biz.length).toBe(units + 1); expect(s.state.x.gambling.cars).toHaveLength(1);
  });
});

describe('skills', () => {
  it('speed machines up and never lock any', () => {
    const s = new Sim(16); for (const k in FURN) expect(skillPace(s, k as keyof typeof FURN)).toBe(1); for (const id of SKILL_KEYS) learnSkill(s, id, s.state.people[0]); expect(skillPace(s, 'still')).toBe(PACE); expect(s.bend('job')).toBeCloseTo(1.15, 2);
    for (const k in FURN) if (FURN[k as keyof typeof FURN].recipe) expect(skillPace(s, k as keyof typeof FURN), k).toBeGreaterThanOrEqual(1);
  });
  it('can all be learned from somebody', () => { for (const id of SKILL_KEYS) { expect(skill(id).from.length).toBeGreaterThan(0); for (const f of skill(id).from) expect(f in BIZ || ['dinner', 'lunch', 'poker', 'opening'].includes(f), f).toBe(true); } });
});

describe('an evening out', () => {
  const invited = (seed: number) => { const s = new Sim(seed); s.state.dirty = 2000; expect(planParty(s, s.rng)).toBe(true); accept(s); return { s, q: s.state.x.missions.party! }; };
  it('costs money at the door, and people make time for the player', () => {
    const { s, q } = invited(17); expect(join(s).ok).toBe(false); until(s, q.at + 0.1); expect(partyOn(s)).toBe(true); const cash = s.state.dirty; expect(isGuest(s, s.state.people[q.guests[0]])).toBe(false); expect(join(s).ok).toBe(true); expect(s.state.dirty).toBe(cash - q.cost);
    expect(thankHost(s).ok).toBe(false); let n = 0; for (const i of q.guests) { const was = s.state.people[i].rel; if (mingle(s, s.state.people[i]).ok) { n++; expect(s.state.people[i].rel).toBeGreaterThan(was); } } expect(n).toBe(Math.min(q.guests.length, n + q.talks)); expect(n).toBeGreaterThanOrEqual(PARTY.talks);
    expect(thankHost(s).ok).toBe(true); expect(Object.keys(s.state.x.missions.skills)).toHaveLength(1); until(s, q.at + PARTY.hours + 1.1); expect(s.state.x.missions.party).toBeNull();
  });
  it('is remembered if the player said yes and stayed away', () => { const { s, q } = invited(18), h = s.state.people[q.host]; until(s, q.at + PARTY.hours + 1.1); expect(h.memory.some(m => m.text === 'You never turned up')).toBe(true); });
});

describe('hotels', () => {
  it('two in every city, each with a service room and a manager', () => {
    for (const seed of [1, 2, 3, 7920]) { const s = new Sim(seed), list = hotelsOf(s.city); expect(list).toHaveLength(2); for (const h of list) { expect(serviceRoom(s.city, h.lot)).toBeDefined(); expect(s.lotName(h.lot)).toBe(h.name); } expect(s.state.x.missions.hotels.map(h => h.lot)).toEqual(list.map(h => h.lot)); }
  });
  it('order again every three days, more each time, and give up after two misses', () => {
    const s = new Sim(19), h = s.state.x.missions.hotels[0], p = s.state.people[h.who], k = tastesOf(s, h)[0]; expect(signHotel(s, h, k).ok).toBe(false); p.rel = 20; expect(signHotel(s, h, k).ok).toBe(true); const d = h.deal!, n = d.n, cash = s.state.dirty, price = hotelPrice(s, h, k); expect(price).toBeGreaterThan(ITEMS[k].price);
    s.state.bag[k] = n + 5; expect(supply(s, h).ok).toBe(true); expect(s.state.dirty).toBe(cash + Math.round(n * price)); expect(s.carrying(k)).toBe(5); expect(supply(s, h).ok).toBe(false);
    until(s, d.due + 0.1); s.advance(1.1); expect(d.got).toBe(0); expect(d.n).toBeGreaterThanOrEqual(n); s.advance(HOTEL.every * 2 + 2); expect(h.deal).toBeNull(); p.rel = 20; signHotel(s, h, k); expect(quitHotel(s, h).ok).toBe(true);
  });
  it('can be supplied by runners', () => {
    const s = new Sim(20), h = s.state.x.missions.hotels[0], k = tastesOf(s, h)[0], r = s.state.people.find(p => p.job === 'street' && !p.crew && !s.state.x.missions.hotels.some(q => q.who === p.id))!; s.state.people[h.who].rel = 20; signHotel(s, h, k); h.deal!.runners = true; r.crew = 'runner'; r.post = s.city.home; s.bizAt(s.city.home)!.store[k] = 20; s.state.dirty = 1000; s.advance(3); expect(h.deal!.got).toBeGreaterThan(3); expect(s.bizAt(s.city.home)!.store[k]).toBeLessThanOrEqual(20 - h.deal!.got);
  });
});

it('old saves gain hotels, and everything here survives saving', () => {
  const s = new Sim(21), old = JSON.parse(JSON.stringify(s.snapshot())); delete old.x.missions; old.people = old.people.slice(0, -2); for (const p of old.people) p.links = p.links.filter((l: { id: number }) => l.id < old.people.length);
  const t = new Sim(old); expect(t.state.x.missions.hotels).toHaveLength(2); t.advance(30); expect(new Sim(JSON.parse(JSON.stringify(t.snapshot()))).state.x.missions).toEqual(t.state.x.missions); expect(ITEM_KEYS.includes('parcel' as Item)).toBe(true);
});

describe('at street level', () => {
  const run = (g: ReturnType<typeof street>, n = 3) => { for (let i = 0; i < n; i++) missionsPlay.step!(g, 0.5); };
  it('fills the room for a party, unlocks a flat, and clears it afterwards', () => {
    for (const seed of [7920, 5, 31]) {
      const g = street(seed), s = g.sim; planParty(s, s.rng); accept(s); const q = s.state.x.missions.party!, lot = lotOf(q.place), o = lotPoint(g.city.lots[lot], q.place < 1000 ? 4 : 3), y = placeY(g.city, q.place); s.state.day = Math.floor(q.at / 24); s.state.hour = (q.at % 24) + 0.5;
      put(g, o.x, y, o.z); run(g); const ids = [q.host, ...q.guests], came = () => g.crowd.list.filter(a => a.person && a.kind === 'resident' && ids.includes(a.person.id)), there = came(); expect(there.length).toBeGreaterThanOrEqual(4); expect(new Set(there.map(a => a.person)).size).toBe(there.length); for (const a of there) { expect(a.y).toBeCloseTo(y, 1); expect(g.walls.resolve({ x: a.x, z: a.z }, 0.25, a.y)).toBe(false);; }
      if (q.place > 999) for (const d of g.doors.all.values()) if (d.lock?.id === q.place) expect(isLocked(g, d)).toBe(false);
      expect(partyAt(s, q.place)).toBe(q); s.state.hour += PARTY.hours; Object.assign(g.player, { x: 0, z: 0, y: 0 }); run(g); expect(came()).toHaveLength(0);
    }
  });
  it('puts the manager in the lobby once, and takes orders at the service door', () => {
    const g = street(7920), s = g.sim, h = s.state.x.missions.hotels[0], p = s.state.people[h.who], q = servicePoint(g, h.lot); put(g, q.x, 0.15, q.z); run(g); expect(g.crowd.list.filter(a => a.person === p)).toHaveLength(1);
    const near = (x: number, z: number, r: number) => (x - g.player.x) ** 2 + (z - g.player.z) ** 2 < r * r, find = () => { const out: Target[] = []; missionsPlay.targets!(g, near, out); return out; }; expect(find()).toHaveLength(0);
    p.rel = 20; const k = tastesOf(s, h)[0]; signHotel(s, h, k); s.state.bag[k] = 5; const t = find(); expect(t).toHaveLength(1); t[0].act(); expect(h.deal!.got).toBe(5); expect(g.walls.resolve({ x: q.x, z: q.z }, 0.2, 0.15)).toBe(false);
  });
  it('sends a crew for a guarded shop, and leaves it to the player how it ends', () => {
    for (const win of [true, false]) {
      const g = street(7920), s = g.sim, { j, p } = big(s, 'guard'), o = lotPoint(g.city.lots[p.lot], -1); put(g, o.x, 0.15, o.z); run(g); expect(g.crowd.list.some(a => a.raider)).toBe(false);
      s.state.day = Math.floor(j.due / 24); s.state.hour = 20.1; run(g); const crew = g.crowd.list.filter(a => a.raider); expect(crew).toHaveLength(3); expect(j.ready).toBe(false);
      if (win) for (const a of crew) a.mode = 'down'; else g.player.x += 200; run(g); expect(j.ready).toBe(win); expect(s.state.x.missions.jobs.includes(j)).toBe(win); expect(g.crowd.list.some(a => a.raider && a.mode !== 'down')).toBe(false);
    }
  });
});
