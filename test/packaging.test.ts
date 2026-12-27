import { describe, expect, it } from 'vitest';
import { ITEMS, ITEM_KEYS, STREET } from '../src/sim/data';
import { PACKS, showOf } from '../src/sim/packaging';
import { supply } from '../src/sim/corners';
import { Sim } from '../src/sim/sim';
import { furnish } from '../src/tour/stage';

const buyer = (s: Sim) => s.state.people.find(p => p.job === 'street' && !p.crew)!;

describe('weed packaging', () => {
  it('names a level for each form, and none for other goods', () => {
    expect((['weed', 'shake', 'baggies', 'jars', 'edibles', 'hooch'] as const).map(showOf)).toEqual(['Low key', 'Low key', 'Noticed', 'Noticed', 'Flashy', '']);
  });
  it('keeps the new item last, and pays more for each step up', () => {
    expect(ITEM_KEYS.indexOf('baggies')).toBe(ITEM_KEYS.indexOf('mash') - 1);
    expect(ITEMS.drybags.price).toBeLessThan(ITEMS.weed.price); expect(STREET.drybags!).toBeLessThan(STREET.weed!); expect(STREET.shake).toBeUndefined();
    expect(ITEMS.baggies.price).toBeGreaterThan(ITEMS.weed.price);
    expect([STREET.weed!, STREET.baggies!, STREET.jars!, STREET.edibles!]).toEqual([17, 24, 27, 30]);
  });
  it('bags weed at the table', () => {
    const s = new Sim(30), f = furnish(s, s.city.home, 'bagger')!;
    s.state.hand = { item: 'weed', furn: null, n: 8 }; s.load(f); s.advance(1.1); expect(s.collect(f, { x: 0, y: 0, z: 0 }).ok).toBe(true);
    expect([s.carrying('baggies'), s.state.stats.weedBagged]).toEqual([8, 8]);
  });
  it('is rarely bought loose in the street, and always bought bagged', () => {
    const tries = (item: 'weed' | 'baggies') => { const s = new Sim(7), p = buyer(s); let n = 0; for (let i = 0; i < 200; i++) { s.state.bag[item] = 3; p.chatDay = 0; p.rel = 0; if (s.sellStreet(p, item).ok) n++; } return n / 200; };
    expect(tries('weed')).toBeGreaterThan(0.08); expect(tries('weed')).toBeLessThan(0.35); expect(tries('baggies')).toBe(1);
  });
  it('sells jars and edibles by hand, edibles drawing more police', () => {
    const heat = (item: 'baggies' | 'jars' | 'edibles') => { const s = new Sim(7), p = buyer(s); s.state.bag[item] = 4; p.rel = 0; p.chatDay = 0; const d = s.district(p.lot), was = s.state.heat[d]; expect(s.sellStreet(p, item).ok).toBe(true); return s.state.heat[d] - was; };
    expect(heat('jars')).toBeCloseTo(heat('baggies')); expect(heat('edibles')).toBeGreaterThan(heat('baggies')); expect(PACKS.edibles.units[0]).toBeGreaterThan(PACKS.baggies.units[0]);
  });
  it('gives a corner seller bags first and loose weed last', () => {
    const s = new Sim(4), home = s.home(), p = s.state.people.find(q => q.job === 'street')!; p.post = home.lot;
    Object.assign(home.store, { weed: 10, jars: 5, baggies: 5 });
    expect(supply(s, p, 'weed').item).toBe('baggies'); home.store.baggies = 0; expect(supply(s, p, 'weed').item).toBe('jars'); home.store.jars = 0; expect(supply(s, p, 'weed').item).toBe('weed');
  });
  it('loads an older save that has never heard of bags', () => {
    const s = new Sim(3), old = JSON.parse(JSON.stringify(s.snapshot()));
    delete old.bag.baggies; for (const b of old.biz) { delete b.store.baggies; delete b.demand.baggies; } for (const m of old.market) delete m.baggies;
    const back = new Sim(old), p = buyer(back); back.state.bag.baggies = 3; p.rel = 0; p.chatDay = 0;
    expect(back.sellStreet(p, 'baggies').ok).toBe(true); expect(Number.isFinite(back.state.dirty)).toBe(true);
    back.advance(48); expect(back.state.biz.some(b => (b.demand.baggies ?? 0) > 0)).toBe(true);
  });
});
