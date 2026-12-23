import { describe, expect, it } from 'vitest';
import { ART, buyPiece, galleryAt, galleryLots, guestsOf, myGalleries, offer, offers, upkeepOf } from '../src/sim/art';
import { PARTIES, planParty } from '../src/sim/parties';
import { Sim } from '../src/sim/sim';
import { Rng } from '../src/core/rng';
import { planOf } from '../src/world/interior';

const owned = (seed = 7) => {
  const s = new Sim(seed), lot = galleryLots(s)[0], b = s.bizAt(lot)!;
  s.signOver(b, 'owned'); s.state.dirty = 40000; return { s, lot, b };
};
const nights = (s: Sim, n: number) => { for (let i = 0; i < n; i++) { s.state.day++; for (const f of [galleryDay]) f(s); } };
import { art } from '../src/sim/art';
const galleryDay = (s: Sim) => art.day(s);

describe('art galleries', () => {
  it('has galleries in every city, over shops nobody had anything to do with', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = new Sim(seed), lots = galleryLots(s);
      expect(lots.length, `seed ${seed}`).toBeGreaterThan(0);
      for (const l of lots) { expect(s.kind(s.bizAt(l)!)).toBe('gallery'); expect(s.city.lots[l].was).toBeTruthy(); expect(planOf(s.city, l)).toBeTruthy(); }
    }
  });
  it('keeps the rooms as they were built', () => {
    const s = new Sim(7), lot = galleryLots(s)[0], rooms = JSON.stringify(planOf(s.city, lot).levels.map(l => l.rooms));
    const t = new Sim(7), l = t.city.lots[lot]; expect(l.biz).toBe('gallery');
    expect(JSON.stringify(planOf(t.city, lot).levels.map(q => q.rooms))).toBe(rooms);
  });
  it('gives a save from before them its galleries, and keeps them over a reload', () => {
    const s = new Sim(7), old = JSON.parse(JSON.stringify(s.snapshot())); delete old.x.art;
    const loaded = new Sim(old); expect(galleryLots(loaded).length).toBeGreaterThan(0);
    const again = new Sim(JSON.parse(JSON.stringify(loaded.snapshot())));
    expect(galleryLots(again)).toEqual(galleryLots(loaded)); expect(again.lotName(galleryLots(again)[0])).toContain('Gallery');
  });
  it('sells pieces only to an owner with the cash and the wall space', () => {
    const s = new Sim(7), lot = galleryLots(s)[0]; s.state.dirty = 40000;
    expect(buyPiece(s, lot, offers(s)[0].key, false).ok).toBe(false);
    const q = owned(); q.s.state.dirty = 10; expect(buyPiece(q.s, q.lot, offers(q.s)[0].key, false).ok).toBe(false);
  });
  it('turns dirty cash into clean money when a collector buys', () => {
    const { s, lot } = owned(), o = offers(s)[0]; expect(buyPiece(s, lot, o.key, false).ok).toBe(true);
    expect(s.state.dirty).toBe(40000 - o.price); expect(offers(s).some(q => q.key === o.key)).toBe(false);
    const p = galleryAt(s, lot).pieces[0]; p.fake = false; offer(s, lot, p.id); ART.theft = 0;
    const before = s.state.bank; nights(s, 30); ART.theft = 0.05;
    expect(galleryAt(s, lot).pieces.length).toBe(0); expect(s.state.bank - before).toBeGreaterThan(o.price * 0.4);
  });
  it('has an appraiser turn down a forgery', () => {
    const { s, lot } = owned();
    for (let day = 1; day < 400; day += 7) {
      s.state.day = day; const o = offers(s).find(q => q.fake); if (!o) continue;
      expect(buyPiece(s, lot, o.key, true).ok).toBe(false); expect(galleryAt(s, lot).pieces.length).toBe(0); expect(s.state.dirty).toBeLessThan(40000); return;
    }
    throw new Error('no forgery offered in a year');
  });
  it('draws guests who pay at the door, more with a bar, and charges upkeep', () => {
    const { s, lot } = owned(); expect(guestsOf(s, lot)).toBe(0); buyPiece(s, lot, offers(s)[1].key, false);
    const plain = guestsOf(s, lot), bill = upkeepOf(s, lot); expect(plain).toBeGreaterThan(0);
    s.state.furn.push({ id: s.state.nextId++, kind: 'housebar', lot, u: 2, v: 3, rot: 0, load: {}, left: 0, done: 0 });
    expect(guestsOf(s, lot)).toBeGreaterThan(plain); expect(upkeepOf(s, lot)).toBe(bill + ART.barWage);
    nights(s, 1); expect(galleryAt(s, lot).made).toBeGreaterThan(0); expect(myGalleries(s)).toContain(lot);
  });
  it('loses pictures to thieves', () => {
    const { s, lot } = owned(); buyPiece(s, lot, offers(s)[0].key, false); ART.theft = 1; nights(s, 1); ART.theft = 0.05;
    expect(galleryAt(s, lot).pieces.length).toBe(0);
  });
  it('invites the player to openings at city galleries', () => {
    let seen = false;
    for (let i = 0; i < 40 && !seen; i++) {
      const s = new Sim(7); planParty(s, new Rng(i)); const p = s.state.x.missions.party;
      if (p?.kind === 'opening') { seen = true; expect(galleryLots(s)).toContain(p.place); expect(PARTIES.opening.hour).toBe(19); }
    }
    expect(seen).toBe(true);
  });
});
