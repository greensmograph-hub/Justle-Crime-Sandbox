import { describe, expect, it } from 'vitest';
import { clubsPlay } from '../src/game/clubs';
import { CLUB_PLACES, club } from '../src/render/club';
import { MeshBuilder } from '../src/render/mesh';
import { Shape } from '../src/render/shape';
import { capacity, clubLots, clubPrice, draw, emptyTill, expand, hallAt, inStock, missing, music, respectOf, searchRisk, titleOf, whyQuiet } from '../src/sim/clubs';
import { CLUB, CLUB_KEYS, CLUB_SIZES, FURN, ITEMS, type FurnKind, type Item, type Venue } from '../src/sim/data';
import { denAt, pull } from '../src/sim/gambling';
import { Sim, type Furn, type Person } from '../src/sim/sim';
import { lotFrame, lotOf } from '../src/world/city';
import { cellarClub, mainRoom, placeY, unitOf } from '../src/world/interior';
import { pass, put as stand, street } from './street';

const piece = (s: Sim, lot: number, kind: FurnKind, u = 0, v = 0): Furn => { const f: Furn = { id: s.state.nextId++, kind, lot, u, v, rot: 0, load: {}, left: 0, done: 0 }; s.state.furn.push(f); return f; };
/** A club at home with these pieces besides its bar, and this on the racks. */
function place(seed: number, kinds: FurnKind[] = [], stock: Partial<Record<Item, number>> = { hooch: 40 }) {
  const s = new Sim(seed), lot = s.city.home, b = s.bizAt(lot)!; piece(s, lot, 'clubbar'); kinds.forEach(k => piece(s, lot, k)); Object.assign(b.store, stock); return { s, lot, b, h: hallAt(s, lot) };
}
const crew = (s: Sim, lot: number, as: 'manager' | 'guard', i = 0): Person => { const p = s.state.people.filter(q => q.job === 'street' && !q.crew)[i]; p.crew = as; p.post = lot; return p; };
/** Plays on until this hour comes round. */
const until = (s: Sim, hour: number) => { s.advance(((hour - s.state.hour + 24) % 24 || 24) + 0.01); };

describe('a club', () => {
  it('opens at night wherever a club bar stands with something to sell', () => {
    const { s, lot, h } = place(11, [], {}); expect(clubLots(s)).toEqual([lot]); expect(whyQuiet(s, lot)).toBe('Nothing to sell');
    s.bizAt(lot)!.store.burners = 5; expect(inStock(s, lot)).toEqual([]); s.bizAt(lot)!.store.hooch = 30; expect(whyQuiet(s, lot)).toContain('Opens');
    until(s, 23); expect(whyQuiet(s, lot)).toBeNull(); expect(h.crowd).toBeGreaterThan(0); h.open = false; expect(whyQuiet(s, lot)).toBe('Closed by you');
  });
  it('sells what is on its racks for about twice the street price, and counts every dollar', () => {
    const { s, lot, b, h } = place(12, ['booth', 'jukebox']); expect(clubPrice(s, lot, 'hooch') / (ITEMS.hooch.price * (s.state.market[s.district(lot)].hooch ?? 1))).toBeCloseTo(2, 1);
    crew(s, lot, 'guard'); until(s, 19); const each = () => clubPrice(s, lot, 'hooch'); let sum = 0, last = b.store.hooch; expect(h.till).toBe(0);
    for (let i = 0; i < 8; i++) { s.advance(1); const sold = last - b.store.hooch; sum += sold * each(); last = b.store.hooch; }
    expect(40 - last).toBeGreaterThan(3); expect(Math.abs(h.till - sum)).toBeLessThan(sum * 0.15);
    const cash = s.state.dirty, till = Math.floor(h.till); expect(emptyTill(s, lot).ok).toBe(true); expect(s.state.dirty).toBe(cash + till); expect(emptyTill(s, lot).ok).toBe(false);
  });
  it('loses its name when it runs dry', () => { const { s, h } = place(13, ['booth'], { hooch: 1 }); h.name = 60; until(s, 3); expect(h.dry).toBe(true); expect(h.name).toBeLessThan(60); });
  it('holds more with furniture, but only so many without a manager', () => {
    const { s, lot, h } = place(14); expect(capacity(s, lot)).toBe(9); h.size = 3; piece(s, lot, 'dancefloor'); piece(s, lot, 'dancefloor'); expect(capacity(s, lot)).toBe(CLUB.alone); crew(s, lot, 'manager'); expect(capacity(s, lot)).toBe(33);
  });
  it('draws a crowd with music, a good name and low prices, and splits it with another club next door', () => {
    const { s, lot, h } = place(15), base = draw(s, lot); expect(base).toBeGreaterThan(0); piece(s, lot, 'decks'); expect(music(s, lot)).toBe(0.2); expect(draw(s, lot)).toBeGreaterThan(base);
    const was = draw(s, lot); h.name = 90; expect(draw(s, lot)).toBeGreaterThan(was); const fair = draw(s, lot); h.price = 'steep'; expect(draw(s, lot)).toBeLessThan(fair); h.price = 'cheap'; expect(draw(s, lot)).toBeGreaterThan(fair);
    const now = draw(s, lot), b = s.state.biz.find(x => x.lot !== lot && s.lot(x).corner === s.lot(s.home()).corner) ?? s.state.biz.find(x => s.city.corners[s.lot(s.home()).corner].adj.includes(s.lot(x).corner))!; b.faction = 0; b.status = 'owned'; piece(s, b.lot, 'clubbar'); expect(draw(s, lot)).toBeLessThan(now);
  });
  it('has its racks filled and its till sent over by a manager', () => {
    const { s, lot, b, h } = place(16, ['booth'], {}), other = s.state.biz.find(x => x.lot !== lot && x.faction === -1 && x.lot < 1000)!; other.faction = 0; other.status = 'owned'; other.store.hooch = 60; crew(s, lot, 'manager'); crew(s, lot, 'guard', 1); h.float = 0;
    s.state.heat.fill(0); s.advance(4); expect(b.store.hooch).toBeGreaterThan(9); expect(b.store.hooch).toBeLessThanOrEqual(CLUB.par); expect(b.store.hooch + other.store.hooch).toBeLessThanOrEqual(60);
    until(s, 5); expect(h.till).toBeLessThan(1); expect(h.made).toBeGreaterThan(0);
  });
  it('is not robbed of its money when the bar is boxed up', () => { const { s, lot, h } = place(17); h.till = 200; const cash = s.state.dirty; s.state.furn = []; s.advance(1); expect(s.state.dirty).toBeGreaterThanOrEqual(cash + 200); expect(hallAt(s, lot).till).toBe(0); });
});

describe('growing a club', () => {
  it('takes furniture, cash and time', () => {
    const { s, lot, h } = place(20); s.state.dirty = 20000; expect(expand(s, lot).ok).toBe(false); expect(missing(s, lot, 1, null).join()).toContain('booth');
    piece(s, lot, 'booth'); piece(s, lot, 'jukebox'); expect(missing(s, lot, 1, null)).toEqual([]); expect(expand(s, lot).ok).toBe(true); expect(s.state.dirty).toBe(20000 - CLUB_SIZES[1].cost); expect(expand(s, lot).ok).toBe(false); expect(h.size).toBe(0);
    s.advance(25); expect(h.size).toBe(1); expect(titleOf(h)).toBe('Lounge'); h.size = 2; expect(expand(s, lot).ok).toBe(false);
  });
  it('ends in one of three big venues', () => {
    for (const [v, kinds] of [['dance', ['dancefloor', 'decks', 'booth', 'booth']], ['live', ['stage', 'booth', 'booth', 'booth']], ['supper', ['booth', 'booth', 'booth', 'booth', 'jukebox']]] as [Venue, FurnKind[]][]) {
      const { s, lot, h } = place(21, kinds); h.size = 2; s.state.dirty = 9000; expect(expand(s, lot, v), v).toMatchObject({ ok: true }); s.advance(73); expect([h.size, h.venue]).toEqual([3, v]);
    }
  });
  it('earns respect on the corners around it after a busy night', () => {
    const run = (busy: number) => { const { s, lot, h } = place(22), at = s.lot(s.home()).corner; h.size = 3; h.open = false; for (let i = 0; i < 12; i++) { s.advance(24); h.busy = busy; } return { own: s.state.influence[at][0], beside: s.state.influence[s.city.corners[at].adj[0]][0], r: respectOf(s, lot) }; };
    const quiet = run(0), full = run(1); expect(full.r).toEqual([6, 3, 2]); expect(full.own).toBeGreaterThan(quiet.own + 3); expect(full.beside).toBeGreaterThan(quiet.beside + 1);
  });
});

describe('police at a club', () => {
  const raid = (open: boolean) => { const { s, lot, b, h } = place(30); h.till = 300; h.open = open; s.state.hour = 12; s.state.x.clubs.raid = { lot, eta: 0.5 }; s.advance(0.6); return { s, lot, b, h }; };
  it('take the till and the goods, unless the doors are closed', () => {
    const hit = raid(true); expect(hit.h.till).toBe(0); expect(hit.b.store.hooch).toBe(0); expect(whyQuiet(hit.s, hit.lot)).toBe('Shut down'); expect(hit.s.state.x.clubs.raided).toBe(hit.lot);
    const safe = raid(false); expect(safe.h.till).toBe(300); expect(safe.b.store.hooch).toBe(40);
  });
  it('come only where there is heat, and rarely where the precinct is paid', () => {
    const { s, lot } = place(31), d = s.district(lot); s.state.heat[d] = 20; expect(searchRisk(s, lot)).toBe(0); s.state.heat[d] = 90; const risk = searchRisk(s, lot); expect(risk).toBeGreaterThan(0.1); s.state.bribedUntil[d] = s.now() + 50; expect(searchRisk(s, lot)).toBeLessThan(risk / 2);
  });
});

describe('where clubs fit in', () => {
  it('sends some of its crowd to the tables', () => { const { s, lot, h } = place(40, ['slots']); denAt(s, lot).bank = 2000; const base = pull(s, lot); h.crowd = 12; expect(pull(s, lot)).toBeCloseTo(base + 12 * CLUB.gamblers); });
  it('can be a cellar club the player buys', () => {
    let found = 0; for (const seed of [1, 2, 3, 7920]) {
      const s = new Sim(seed), l = s.city.lots.find(x => !x.nightspot && unitOf(s.city, cellarClub(x.id))); if (!l) continue; found++; const lot = cellarClub(l.id); expect(lotOf(lot)).toBe(l.id); expect(placeY(s.city, lot)).toBeLessThan(0);
      s.state.bank = 10000; expect(s.buyFlat(lot)).toMatchObject({ ok: true }); expect(s.bizAt(lot)!.faction).toBe(0); let put = false; for (let v = 0.5; v < 40 && !put; v += 0.5) for (let u = 0.5; u < 40 && !put; u += 0.5) put = s.fits(lot, 'clubbar', u, v, 0); expect(put, `bar fits in ${seed}`).toBe(true);
      s.advance(24);
    } expect(found).toBeGreaterThan(0);
  });
  it('loads games saved before there were clubs', () => { const s = new Sim(41), old = JSON.parse(JSON.stringify(s.state)); delete old.x.clubs; const t = new Sim(old); expect(t.state.x.clubs.halls).toEqual({}); t.advance(30); });
});

describe('in the room', () => {
  it('keeps every piece within its size and under 1,300 triangles', () => {
    for (const k of CLUB_KEYS) for (const stock of [0, 9]) {
      const m = new MeshBuilder(); club(new Shape(m, 0, 0, 0), k, stock); const g = m.build(); expect(g.index!.count / 3, k).toBeLessThan(1300); g.computeBoundingBox(); const b = g.boundingBox!, q = FURN[k];
      expect(b.min.x, k).toBeGreaterThan(-0.1); expect(b.max.x, k).toBeLessThan(q.w + 0.1); expect(b.max.z - b.min.z, k).toBeLessThan(q.d + 0.2);
      for (const p of [...CLUB_PLACES[k].guests, ...CLUB_PLACES[k].staff]) { expect(p.x).toBeGreaterThan(0.1); expect(p.x).toBeLessThan(q.w - 0.1); expect(p.z).toBeGreaterThan(0.1); expect(p.z).toBeLessThan(q.d - 0.1); }
    }
  });
  it('lets people walk and dance on the dance floor, and stay there', () => {
    const g = street(7920), s = g.sim, lot = s.city.home, r = mainRoom(s.city, lot), u = (r.u0 + r.u1) / 2, f = lotFrame(s.city.lots[lotOf(lot)]); s.state.furn = [];
    piece(s, lot, 'clubbar', u, 1.5); piece(s, lot, 'dancefloor', u, 4.5); g.syncRooms(true); expect(g.walls.extra.length).toBe(1);
    s.bizAt(lot)!.store.hooch = 40; const h = hallAt(s, lot); s.state.day = 2; s.state.hour = 22.5; const [x, z] = f.at(u, 7.2); stand(g, x, placeY(s.city, lot), z); s.advance(1); h.crowd = 8; clubsPlay.step!(g, 0.5);
    const dancing = () => g.crowd.list.filter(a => a.role === 'dancer'), was = dancing(); expect(was.length).toBeGreaterThan(1); for (let i = 0; i < 30; i++) { pass(g); clubsPlay.step!(g, 0.1); } expect(dancing()).toEqual(was);
  });
  it('shows the crowd the simulation counted, and brings the police in on the player', () => {
    const g = street(7920), s = g.sim, lot = s.city.home, r = mainRoom(s.city, lot), f = lotFrame(s.city.lots[lotOf(lot)]); s.state.furn = [];
    piece(s, lot, 'clubbar', (r.u0 + r.u1) / 2, 3); s.bizAt(lot)!.store.hooch = 40; s.state.day = 2; s.state.hour = 22.5; const [x, z] = f.at((r.u0 + r.u1) / 2, 6); stand(g, x, placeY(s.city, lot), z); s.advance(1); clubsPlay.step!(g, 0.5);
    const n = (k: string) => g.crowd.list.filter(a => a.role === k).length, h = hallAt(s, lot); expect(h.crowd).toBeGreaterThan(0); expect(n('guest')).toBe(Math.min(4, h.crowd)); expect(n('staff')).toBe(1);
    s.state.x.clubs.raided = lot; clubsPlay.step!(g, 0.5); expect(g.wanted).toBe(2); expect(s.state.x.clubs.raided).toBe(-1);
  });
});

describe('packing up a club bar', () => {
  it('sets the stock down in crates so the bar can be boxed, losing nothing', () => {
    const { s, lot, b } = place(31, [], { hooch: 40 }); s.state.furn = s.state.furn.filter(f => f.lot !== lot || f.kind === 'clubbar');
    const bar = s.state.furn.find(f => f.kind === 'clubbar' && f.lot === lot)!, at = { x: 0, y: 1, z: 0 };
    s.state.hand = null; expect(s.unplace(bar.id).text).toContain('Take the stock out');
    expect(s.crateStock(b, at).ok).toBe(true); expect(b.store.hooch).toBe(0);
    expect(s.state.crates.reduce((n, c) => n + (c.item === 'hooch' ? c.n : 0), 0)).toBe(40);
    expect(s.state.hand).toBeNull(); expect(s.unplace(bar.id).ok).toBe(true); expect(s.crateStock(b, at).ok).toBe(false);
  });
});
