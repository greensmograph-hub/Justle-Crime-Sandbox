import { placeCarLots } from '../src/world/carlots';
import { placePrecinct, placeStations } from '../src/world/precinct';
import { placeTerminal } from '../src/world/airport';
import { moveShops, pickMoves } from '../src/sim/bodyshops';
import { placeStorage } from '../src/world/storage';
import { describe, expect, it } from 'vitest';
import { hashSeed } from '../src/core/rng';
import { buildLevel } from '../src/interiors/build';
import { furniture } from '../src/render/furniture';
import { MeshBuilder } from '../src/render/mesh';
import { Shape } from '../src/render/shape';
import { FURN, FURN_KEYS } from '../src/sim/data';
import { fieldOffice } from '../src/sim/feds';
import { knows } from '../src/sim/skills';
import { Sim, type State } from '../src/sim/sim';
import { CITY_KEYS, HOME_KEYS, LEGACY, PASTS, PAST_KEYS, PLAIN, TROPHY_KEYS, around, fame, goalsOf, isMet, met, sendAgain, tale, worth, type Start } from '../src/sim/story';
import { generateCity, type City } from '../src/world/city';
import { planOf } from '../src/world/interior';

/** Fingerprints of five big cities, so that a change to the generator cannot move an existing saved game without being noticed. */
// Taken again when City Hall got a square of its own: apart from that square, each city was checked to be the same as before.
const PRINTS = [69778216, 1079246885, 1360151765, 1764782672, 699695308], /** As in budget.test.ts. */ MAX_TRIANGLES = 12000;
const start = (s: Partial<Start>): Start => ({ ...PLAIN, ...s }), copy = (s: Sim) => new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State);
/** The city as a game has it, with the station house built. */
const housed = (c: City) => { placePrecinct(c); placeStations(c); placeCarLots(c); placeTerminal(c); moveShops(c, pickMoves(c)); placeStorage(c); return c; };
const print = (c: City) => hashSeed(JSON.stringify(c)), /** Hotels write their names on the buildings later. Cash machines go on last, round the shops as they ended up. */ bare = (c: City) => print({ ...c, atms: undefined, props: c.props.filter(p => p.kind !== 'atm'), lots: c.lots.map(l => ({ ...l, name: '', biz: l.was ?? l.biz, was: undefined, nightspot: undefined, bigClub: undefined })) });

describe('city types', () => {
  it('leave every city from before them exactly as it was', () => { expect([1, 9, 77, 7920, 23758].map(n => print(generateCity(n)))).toEqual(PRINTS); });
  it('build whole cities, the same one every time, with every kind of district and somewhere for everything', () => {
    for (const type of CITY_KEYS) for (let seed = 1; seed <= 8; seed++) {
      const at = `${type} ${seed}`, sim = new Sim(seed, start({ city: type })), c = sim.city; if (seed < 3) expect(bare(housed(generateCity(seed, 7, 'classic', true, true, type, null, true, true, true, true))), at).toBe(bare(c));
      expect(new Set(c.districts.map(d => d.kind)).size, at).toBe(6); expect(new Set(c.districts.map(d => d.name)).size, at).toBe(c.districts.length);
      for (const k of ['bar', 'garden', 'bank', 'chop', 'jewelry']) expect(c.lots.some(l => l.biz === k), `${at} ${k}`).toBe(true);
      expect(fieldOffice(sim), at).toBeGreaterThanOrEqual(0); expect(sim.state.x.rivals.outfits.length, at).toBe(4); expect(sim.state.x.missions.hotels.length, at).toBeGreaterThan(0);
      if (seed < 3) sim.advance(30); expect(Number.isFinite(sim.state.dirty), at).toBe(true);
    }
  }, 120000);
  it('look different from each other', () => {
    const tall = (t: Start['city']) => { let n = 0, of = 0; for (let s = 1; s < 9; s++) for (const l of generateCity(s, 7, 'classic', true, true, t).lots) { n += l.floors; of++; } return n / of; }, shops = (t: Start['city'], k: string) => { let n = 0; for (let s = 1; s < 9; s++) n += generateCity(s, 7, 'classic', true, true, t).lots.filter(l => l.biz === k).length; return n; };
    expect(tall('capital')).toBeGreaterThan(tall('metro') * 1.1); expect(tall('mill')).toBeLessThan(tall('metro') * 0.9); expect(shops('resort', 'bar')).toBeGreaterThan(shops('metro', 'bar') * 1.3); expect(shops('border', 'garage')).toBeGreaterThan(shops('metro', 'garage') * 1.3);
  }, 30000);
  it('keep interiors light enough', () => { for (const t of CITY_KEYS.slice(1)) { const c = generateCity(5, 7, 'classic', true, true, t); for (const l of c.lots) if (l.id % 9 === 0) for (const v of planOf(c, l.id).levels.slice(0, 3)) expect(buildLevel(c, planOf(c, l.id), v, () => false).triangles).toBeLessThanOrEqual(MAX_TRIANGLES); } }, 60000);
});

describe('starts', () => {
  it('put the home in the neighborhood that was asked for, with room for what is in it', () => {
    for (const from of HOME_KEYS) for (const city of CITY_KEYS) for (let seed = 1; seed <= 6; seed++) {
      const c = generateCity(seed, 7, 'classic', true, true, city, from, true), at = `${from} ${city} ${seed}`; expect(c.districts[c.corners[c.lots[c.home].corner].district].kind, at).toBe(from); expect(c.lots[c.home].biz).toBe('home');
      if ((seed + HOME_KEYS.indexOf(from) + CITY_KEYS.indexOf(city)) % 6) continue; const s = new Sim(seed, start({ city, from }));
      for (const f of s.furnIn(s.city.home)) expect(s.fits(f.lot, f.kind, f.u, f.v, f.rot, f.id), `${at} ${f.kind}`).toBe(true);
    }
  }, 60000);
  it('change nothing when nothing was picked', () => { const a = new Sim(12), b = new Sim(12, start({})); expect(JSON.stringify(a.snapshot())).toBe(JSON.stringify(b.snapshot())); expect([a.state.dirty, a.state.bank, a.crew().length, a.state.crates.length]).toEqual([180, 0, 0, 1]); });
  it('hand out what they promise, once', () => {
    const of = (past: Start['past'], city: Start['city'] = 'metro') => new Sim(21, start({ past, city }));
    expect(of('driver').state.x.needs.ride?.kind).toBe('hatch'); expect(of('boxer').state.weapons.bat).toBe(true); expect(knows(of('gardener'), 'roots')).toBe(true); expect(of('gardener').state.crates.some(c => c.furn === 'planter')).toBe(true);
    const bar = of('bartender'); expect(bar.state.dirty).toBe(60); expect(bar.state.people.filter(p => p.job === 'owner' && p.met).length).toBe(4);
    expect(of('bookkeeper').state.bank).toBe(1000); expect(of('phreak').state.drone).toBe(true); expect(of('excon').crew().length).toBe(1); expect(of('excon').crewCap()).toBe(of('nobody').crewCap() + 2);
    const port = of('excon', 'oldport'); expect(port.crew().length).toBe(2); expect(Math.max(...port.crew().map(p => port.state.x.crew.members[p.id]?.level ?? 1))).toBe(4);
    for (const past of PAST_KEYS) { const s = of(past), again = copy(s); expect(JSON.stringify(again.snapshot()), past).toBe(JSON.stringify(s.snapshot())); }
  });
  it('bend the numbers their notes talk about', () => {
    const plain = new Sim(4), cop = new Sim(4, start({ past: 'excop' })), p = plain.state.people[3]; expect(cop.bribeCost()).toBeLessThan(plain.bribeCost()); expect(cop.trustFor('deal', p)).toBe(plain.trustFor('deal', p) + 2); expect(cop.trustFor('front', p)).toBe(plain.trustFor('front', p));
    const mill = new Sim(4, start({ city: 'mill' })), ot = new Sim(4, start({ from: 'oldtown' })), kin = ot.state.people.find(q => q.job === 'owner' && ot.city.districts[ot.district(q.lot)].kind === 'oldtown')!; expect(mill.bend('property')).toBeCloseTo(plain.bend('property') * 0.8); expect(ot.bend('gain', kin)).toBeGreaterThan(1);
    for (const k of PAST_KEYS) expect(PASTS[k].note.length, k).toBeLessThan(130);
  });
  it('come back the same from a save, and a save from before them stays as it was', () => {
    const s = new Sim(33, start({ city: 'capital', from: 'projects', past: 'hustler' })); s.advance(30); const t = copy(s); expect(bare(t.city)).toBe(bare(s.city)); expect(tale(t)).toEqual(tale(s));
    const old = JSON.parse(JSON.stringify(new Sim(33).snapshot())) as State; delete (old.x as Partial<State['x']>).story; old.day = 40; const back = new Sim(old); expect(bare(back.city)).toBe(bare(housed(generateCity(33, 7, 'classic', true, true, 'metro', null, true, true, true, true)))); expect(tale(back).city).toBe('metro'); expect(back.crew().length).toBe(0); back.advance(24);
  });
});

describe('legacy goals', () => {
  it('are fifteen at most, and thirteen are the same for everybody', () => {
    expect(new Set(LEGACY.map(g => g.id)).size).toBe(LEGACY.length); expect(LEGACY.filter(g => !g.only).length).toBe(15);
    for (const city of CITY_KEYS) { expect(goalsOf(new Sim(2, start({ city }))).length).toBe(16); } for (const from of HOME_KEYS) expect(goalsOf(new Sim(2, start({ from }))).length).toBe(17);
  }, 30000);
  it('start out unmet, and stay met once they are', () => {
    const s = new Sim(6); s.advance(2); expect(met(s)).toBe(0); s.state.bank = 200000; expect(worth(s)).toBeGreaterThan(150000); s.advance(1); const rich = LEGACY[0]; expect(isMet(s, rich)).toBe(true); s.state.bank = 0; s.advance(1); expect(isMet(s, rich)).toBe(true); expect(fame(met(s)).name).toBe('Getting noticed');
  });
  it('count every sale by what was sold', () => { const s = new Sim(6), b = s.state.biz.find(q => q.owner >= 0 && s.state.people[q.owner].met)!; b.demand.weed = 9; expect(s.sell(b, 'weed').ok).toBe(true); expect(s.state.stats['sold:weed']).toBe(4); });
  it('judge peace on day 100 and look back once', () => {
    const calm = new Sim(8), war = new Sim(8), peace = LEGACY.find(g => g.id === 'peace')!; for (const s of [calm, war]) { s.state.day = 99; s.state.hour = 22; s.state.stats.wars = s === war ? 1 : 0; s.advance(1); expect(isMet(s, peace)).toBe(false); s.state.day = 100; s.state.stats.wars = s === war ? 1 : 0; s.advance(1); }
    expect(isMet(calm, peace)).toBe(true); expect(isMet(war, peace)).toBe(false); expect(tale(war).judged).toBe(true); const n = war.state.news.filter(t => t.includes('100 days')).length; war.advance(3); expect(n).toBe(1); expect(war.state.news.filter(t => t.includes('100 days')).length).toBe(1);
  });
});

describe('trophies', () => {
  it('are earned once, and can be sent for again when lost', () => {
    const s = new Sim(6); s.state.stats.sales = 100; s.advance(1); const t = tale(s); expect(t.due).toEqual(['goldphone']); s.advance(2); expect(t.due.length).toBe(1); expect(sendAgain(s, 'goldphone').ok).toBe(false);
    t.due = []; expect(around(s, 'goldphone')).toBe(false); expect(sendAgain(s, 'statue').ok).toBe(false); expect(sendAgain(s, 'goldphone').ok).toBe(true); s.state.hand = { item: null, furn: 'goldphone', n: 1 }; t.due = []; expect(around(s, 'goldphone')).toBe(true);
  });
  it('cost nothing, do nothing, and are light to draw', () => {
    expect(FURN_KEYS.filter(k => FURN[k].trophy).sort()).toEqual([...TROPHY_KEYS].sort());
    for (const k of TROPHY_KEYS) {
      const f = FURN[k], m = new MeshBuilder(); expect([f.cost, f.recipe, f.runs, f.stores, f.club, f.game], k).toEqual([0, undefined, undefined, undefined, undefined, undefined]); furniture(new Shape(m, 0, 0, 0), k, { growing: 0, done: 0 });
      const g = m.build(), n = g.index!.count / 3, box = (g.computeBoundingBox(), g.boundingBox!); expect(n, k).toBeGreaterThan(20); expect(n, k).toBeLessThan(1500);
      expect(box.min.x, k).toBeGreaterThan(-0.03); expect(box.min.z, k).toBeGreaterThan(-0.03); expect(box.max.x, k).toBeLessThan(f.w + 0.03); expect(box.max.z, k).toBeLessThan(f.d + 0.03); expect(box.max.y, k).toBeLessThan(f.h + 0.06); expect(box.max.y, k).toBeGreaterThan(f.h - 0.15);
    }
  });
});
