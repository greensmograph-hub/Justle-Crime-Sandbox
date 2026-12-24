import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RADIO_STATIONS } from '../src/audio';
import { AdvertView, SPARE } from '../src/render/adverts';
import { SIGN, bladeAt, panesOf, signs } from '../src/render/signs';
import { CHECKS } from '../src/tour/checks';
import { NOTICE, liveAds } from '../src/sim/adverts';
import { nameOf, wards } from '../src/sim/politics';
import { Sim, type State } from '../src/sim/sim';
import { STATIONS, displaysOf, filmsOf, openSide, productsOf } from '../src/world/ads';
import { addressOf } from '../src/world/address';
import { BRANDS } from '../src/world/brands';
import { brandingOf, contrast, firmLook, namedOnly } from '../src/world/branding';
import { generateCity, lotFrame, streetShop, type City } from '../src/world/city';
import { baysOf, signSpan } from '../src/world/facade';
import { shopDoor } from '../src/world/fixtures';
import { ART, MARKS } from '../src/world/logos';
import { ownSign } from '../src/world/tenants';
import { LONGEST, nameShops } from '../src/world/shopnames';

const make = (seed: number, size = 7) => nameShops(generateCity(seed, size, 'classic', true, true, 'metro', null, true));
const CITIES = [3, 7, 7920].map(s => make(s)), shopsOf = (c: City) => c.lots.filter(l => l.biz && l.biz !== 'home');
/** A canvas that takes note of what is written on it, for reading the signs back. */
function canvas(texts: string[]) {
  const g: unknown = new Proxy({}, { get: (_, k) => (k === 'fillText' ? (t: string) => texts.push(t) : k === 'measureText' ? (t: string) => ({ width: t.length * 6 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  return { width: 0, height: 0, getContext: () => g };
}
function painted<T>(make: () => T): { made: T; texts: string[]; after(f: () => void): string[] } {
  const doc = globalThis as { document?: unknown }, had = doc.document, texts: string[] = []; doc.document = { createElement: () => canvas(texts) }; const made = make(); doc.document = had;
  return { made, texts: [...texts], after: f => { texts.length = 0; f(); return [...texts]; } };
}
const letters = (s: string) => s.toUpperCase().replace(/\s/g, '');

describe('names of shops', () => {
  it('are the same every time, never repeat in a city by accident, and fit on a sign', () => {
    for (const c of CITIES) {
      expect(make(c.seed).lots.map(l => l.name)).toEqual(c.lots.map(l => l.name));
      const own = shopsOf(c).filter(l => !l.brand && l.biz !== 'bank' && l.biz !== 'checks'), names = own.map(l => l.name); expect(names.length - new Set(names).size).toBeLessThan(3); for (const n of names) expect(n.length, n).toBeLessThanOrEqual(LONGEST + 6);
    }
  });
  it('differ from one city to the next, and come in many styles', () => {
    const [a, b] = CITIES.map(c => shopsOf(c).filter(l => !l.brand).map(l => l.name)); expect(a.filter(n => b.includes(n)).length).toBeLessThan(a.length / 3);
  });
  it('change only in new games', () => {
    const names = (c: City) => shopsOf(c).map(l => l.name), now = new Sim(12, { country: false }), old = JSON.parse(JSON.stringify(now.snapshot())) as State; expect(names(new Sim(old).city)).toEqual(names(now.city));
    delete old.options!.branded; const plain = new Sim(old), before = generateCity(12, old.options!.size, old.options!.map, true, true, undefined, undefined, true); const rest = (c: City) => names({ ...c, lots: c.lots.filter(l => !plain.city.lots[l.id].was) }); // old saves get galleries too
    expect(rest(plain.city)).toEqual(rest(before)); expect(rest(plain.city)).not.toEqual(rest(now.city));
  });
});

describe('branding', () => {
  it('can be read, and is worked out the same way every time', () => {
    for (const c of CITIES) { const again = make(c.seed); namedOnly(again); for (const l of [...shopsOf(c), ...namedOnly(c)]) { const b = brandingOf(c, l); expect(contrast(b.board, b.ink), l.name).toBeGreaterThanOrEqual(3); expect(brandingOf(again, again.lots[l.id])).toEqual(b); if (l.biz) expect(b.name).toBe(l.name); if (l.biz) expect(b.slogan.length, l.name).toBeGreaterThan(3); } }
  });
  it('is shared by every branch of a chain and every office of a firm', () => {
    for (const c of CITIES) for (const id of Object.keys(BRANDS)) { const looks = c.lots.filter(l => l.brand === id).map(l => { const { board, ink, accent, lettering, logo, slogan, form } = brandingOf(c, l); return JSON.stringify([board, ink, accent, lettering, logo, slogan, form]); }); expect(new Set(looks).size).toBeLessThan(2); }
    expect(firmLook('Bell Holdings')).toEqual(firmLook('Bell Holdings'));
  });
  it('looks different from shop to shop', () => {
    for (const c of CITIES) { const own = shopsOf(c).filter(l => !l.brand), looks = new Set(own.map(l => { const b = brandingOf(c, l); return [b.board, b.lettering, b.form, b.logo, b.frame].join(); })); expect(looks.size).toBeGreaterThan(own.length * 0.75); expect(new Set(own.map(l => brandingOf(c, l).form)).size).toBe(5); }
  });
  it('draws its logos on a full grid', () => { for (const [k, a] of Object.entries({ ...ART, ...MARKS })) { const rows = (Array.isArray(a) ? a : String(a).trim().split(/[\s/|]+/)) as string[]; expect(new Set(rows.map(r => r.length)).size, k).toBe(1); } });
});

describe('signs', () => {
  it('say the whole name of the shop they hang over', () => {
    const c = CITIES[1], said = painted(() => signs(c, () => undefined)).texts, all = letters(said.join('\n').replace(/\n/g, ' '));
    for (const l of shopsOf(c).filter(l => ownSign(c, l))) { const b = brandingOf(c, l); expect(all.includes(letters(b.main)) && (!b.sub || all.includes(letters(b.sub))), l.name).toBe(true); }
  });
  it('hang above the doors and windows of the shop, and stick out clear of the ones upstairs', () => {
    expect(SIGN.y0).toBeGreaterThan(2.9);
    for (const c of CITIES) for (const l of shopsOf(c)) {
      const f = lotFrame(l), [a, b] = signSpan(l); expect(a, l.name).toBeGreaterThanOrEqual(-0.01); expect(b).toBeLessThanOrEqual(f.w + 0.01);
      if (streetShop(l)) { const d = shopDoor(l); for (const [p, q] of panesOf(l)) expect(q <= d.u - d.w / 2 + 0.01 || p >= d.u + d.w / 2 - 0.01, l.name).toBe(true); }
      const u = bladeAt(c, l), n = baysOf(l); if (u !== null) { const bay = f.w / n, off = Math.abs(u / bay - Math.round(u / bay)) * bay; expect(off, l.name).toBeLessThan(0.36); }
    }
  });
  it('stay few enough to draw, with sound corners', () => {
    const { made } = painted(() => signs(CITIES[1], () => undefined)); expect(made.length).toBeLessThan(45); let n = 0;
    for (const m of made) { const at = m.geometry.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < at.count * 3; i++) if (!Number.isFinite(at.array[i])) throw new Error('bad corner'); n += m.geometry.index!.count / 3; } expect(n).toBeLessThan(9000);
    expect(new Set(made.map(m => m.material)).size).toBe(1);
  });
});

describe('adverts', () => {
  it('know the radio stations by the names the car radio uses', () => expect(STATIONS.map(s => s.name)).toEqual([...RADIO_STATIONS]));
  it('hang on walls that face open ground, clear of each other', () => {
    for (const c of CITIES) {
      const { hung, scrawls, ghosts } = displaysOf(c), flat = [...hung.filter(h => h.where === 'poster'), ...scrawls, ...ghosts]; expect(hung.length).toBeGreaterThan(40); expect(ghosts.length).toBeGreaterThan(2);
      for (let i = 0; i < flat.length; i++) for (let j = i + 1; j < flat.length; j++) {
        const a = flat[i], b = flat[j]; if (Math.abs(a.nx - b.nx) + Math.abs(a.nz - b.nz) > 0.01 || Math.abs((a.x - b.x) * a.nx + (a.z - b.z) * a.nz) > 0.1) continue;
        const s = (b.x - a.x) * a.rx + (b.z - a.z) * a.rz; expect(s < a.w && s + b.w > 0 && b.y < a.y + a.h && b.y + b.h > a.y, `${a.x},${a.z}`).toBe(false);
      }
    }
  });
  it('tie in with the city: real shops at their real addresses, and products every shop could stock', () => {
    for (const c of CITIES) {
      const own = productsOf(c); expect(own).toHaveLength(20); expect(new Set(own.map(p => p.name)).size).toBe(20); expect(filmsOf(c).length).toBeGreaterThan(3);
      for (const { ad } of displaysOf(c).hung) { if (ad.kind === 'shop') { const l = c.lots[ad.lot!]; expect([ad.head, ad.foot]).toEqual([l.name, addressOf(c, l.id).text]); expect(ad.look.logo).toBe(brandingOf(c, l).logo); } if (ad.kind === 'product') expect(own.some(p => p.name === ad.head)).toBe(true); }
    }
    expect(productsOf(CITIES[0]).map(p => p.name)).not.toEqual(productsOf(CITIES[1]).map(p => p.name));
  });
  it('agree on which walls are open', () => { const c = CITIES[0]; for (const l of c.lots.slice(0, 80)) for (const e of [0, 1] as const) expect(openSide(c, l, e)).toBe(openSide(c, l, e)); });
});

describe('adverts that follow the game', () => {
  const view = (s: Sim) => ({ hung: displaysOf(s.city).hung, live: () => liveAds(s, displaysOf(s.city).hung) });
  it('show the candidates of each ward while they run, thank them after, and go back to normal', () => {
    const s = new Sim(23), { hung, live } = view(s); s.state.day = 3; expect([...live().ads().values()].filter(a => a.kind === 'vote')).toHaveLength(0);
    s.state.day = 11; const quiet = live().key, up = live().ads(); expect(up.size).toBeGreaterThan(5);
    for (const [i, ad] of up) if (ad.kind === 'vote') { const w = wards(s)[hung[i].district]; expect(w.field.map(nameOf)).toContain(ad.head); expect(ad.foot).toContain('day 14'); }
    expect(live().key).toBe(quiet); s.state.day = 16; s.state.x.politics.counted = 0; const after = live(); expect(after.key).not.toBe(quiet); expect([...after.ads().values()].some(a => a.line === 'Thank you, neighbors')).toBe(true);
    s.state.day = 20; expect([...live().ads().values()].filter(a => a.kind === 'vote')).toHaveLength(0);
  });
  it('ask for tips where it is hot, without flapping, and take down a shop that closed', () => {
    const s = new Sim(23), { hung, live } = view(s); s.state.day = 6; const d = hung.find(h => h.where === 'board')!.district; s.state.heat[d] = NOTICE.on; const on = live(); expect([...on.ads().values()].some(a => a.key === 'n:tip')).toBe(true);
    s.state.heat[d] = NOTICE.on - 5; expect(live().key).toBe(on.key); s.state.heat[d] = 0; expect(live().key).not.toBe(on.key);
    const i = hung.findIndex(h => h.ad.kind === 'shop'), b = s.bizAt(hung[i].ad.lot!)!; b.status = 'shut'; expect(live().ads().get(i)?.key).toBe('let');
  });
  it('advertise what the player owns and tell of new laws', () => {
    const s = new Sim(23), { live } = view(s), b = s.state.biz.find(q => q.lot < 1000 && s.kind(q) === 'diner')!; s.state.day = 6; s.signOver(b, 'owned'); s.state.x.laws.passed.weed = 5; const ads = [...live().ads().values()]; expect(ads.some(a => a.head === s.lotName(b.lot) && a.key.startsWith('m:'))).toBe(true); expect(ads.some(a => a.key === 'n:weed')).toBe(true);
  });
  it('paint only when something changes, and never run out of room in an election', () => {
    for (const size of [5, 9]) { const s = new Sim(31, { size }); s.state.day = 2; const { made, after } = painted(() => new AdvertView(s.city)); after(() => made.update(s)); expect(after(() => made.update(s))).toEqual([]);
      s.state.day = 11; const said = after(() => made.update(s)); expect(said.length).toBeGreaterThan(10); expect(after(() => made.update(s))).toEqual([]);
      const now = liveAds(s, displaysOf(s.city).hung).ads(), kinds = { wide: new Set<string>(), tall: new Set<string>() }; for (const [i, a] of now) kinds[displaysOf(s.city).hung[i].where === 'board' ? 'wide' : 'tall'].add(a.key); expect(kinds.wide.size, `${size} wide`).toBeLessThanOrEqual(SPARE.wide); expect(kinds.tall.size, `${size} tall`).toBeLessThanOrEqual(SPARE.tall); }
  });
  it('have checks in the test tour', () => { const own = CHECKS.filter(c => c.group === 'New 17: signs and adverts'); expect(own.length).toBeGreaterThan(5); });
});
