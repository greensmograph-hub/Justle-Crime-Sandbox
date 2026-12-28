import { describe, expect, it } from 'vitest';
import { postOf, posterable, politicsPlay, posterAt, spots } from '../src/game/politics';
import { BRIBE } from '../src/sim/data';
import { evidenceAt } from '../src/sim/feds';
import { raidRisk } from '../src/sim/gambling';
import { LAW_KEYS, contraband, law, lawOf } from '../src/sim/laws';
import { ELECTION, askSeat, campaign, canAct, changeLaw, cityHall, claimVacant, dayOf, donate, findDirt, foeOf, homeOf, lawBlock, phase, politics, putPoster, rallyAt, running, shakeHand, speakUp, swing, vacant, wards, worth } from '../src/sim/politics';
import { PRECINCT, TEMPERS, callOff, dealCost, dealDays, introduceTo, looksAway, officerDown, officerOf, officers, paidOff, precinct, raidRival, sergeantPost, spareWeapon, strikeDeal, streetPosts, targetsIn } from '../src/sim/precinct';
import { Sim } from '../src/sim/sim';
import { screens } from './views';
import { officer, put, street } from './street';

/** A game on a given day and hour, with the days in between left out. */
const on = (day: number, hour = 9, seed = 23) => { const s = new Sim(seed); s.state.day = day; s.state.hour = hour; s.state.dirty = 50000; return s; };
const trust = (s: Sim, d = 0) => { const o = officerOf(s, d); o.rel = 40; return o; };
/** Goes to the next day, or to a later hour, running only this feature's hooks. */
const morning = (s: Sim) => { s.state.day++; s.state.hour = 7; politics.day(s); };
const at = (s: Sim, hour: number) => { s.state.hour = hour; politics.hour(s); precinct.hour(s); };

describe('sergeants', () => {
  it('names one for every district, the same ones every time', () => { const a = officers(new Sim(5)), b = officers(new Sim(5)); expect(a).toEqual(b); expect(a).toHaveLength(new Sim(5).city.districts.length); for (const o of a) expect(o.knows.length).toBeGreaterThan(0); });
  it('want trust first, then a deal lasts for weeks', () => {
    const s = on(1), o = officerOf(s, 0); expect(strikeDeal(s, 0).ok).toBe(false); trust(s); const cost = dealCost(s, o), had = s.state.dirty; expect(strikeDeal(s, 0).ok).toBe(true); expect(s.state.dirty).toBe(had - cost);
    expect(o.until - s.now()).toBe(TEMPERS[o.temper].days * 24); expect(paidOff(s, 0)).toBe(true); expect(paidOff(s, 1)).toBe(false); expect(strikeDeal(s, 0).ok).toBe(false);
    s.state.day += 13; expect(paidOff(s, 0)).toBe(true); s.state.day += 10; expect(paidOff(s, 0)).toBe(false);
  });
  it('charges more as the player grows', () => { const s = on(1), o = officerOf(s, 0), was = dealCost(s, o); for (const c of s.state.influence.slice(0, 30)) c[0] = 90; expect(dealCost(s, o)).toBeGreaterThan(was); });
  it('is never cut short by a small bribe', () => { const s = on(1); trust(s); strikeDeal(s, 0); const until = s.state.bribedUntil[0]; s.bribe(0); expect(s.state.bribedUntil[0]).toBe(until); });
  it('overlooks small crimes until the ward is up in arms, and leaves gambling alone', () => { const s = on(1); trust(s); strikeDeal(s, 0); s.state.heat[0] = 60; expect(looksAway(s, 0)).toBe(true); const lot = s.city.lots.find(l => s.district(l.id) === 0)!.id; expect(raidRisk(s, lot)).toBe(0); s.state.heat[0] = 80; expect(looksAway(s, 0)).toBe(false); });
  it('does favors', () => {
    const s = on(1), o = trust(s); o.favors = 3; strikeDeal(s, 0); s.state.heat[0] = 60; expect(callOff(s, 0).ok).toBe(true); expect(s.state.heat[0]).toBe(60 - PRECINCT.call); expect(callOff(s, 0).ok).toBe(false); expect(spareWeapon(s, o).ok).toBe(true); expect(s.state.weapons.pistol).toBe(true); expect(o.favors).toBe(1);
  });
  it('raids a rival for two favors', () => {
    const s = on(1), d = s.city.districts.findIndex(q => targetsIn(s, q.id).length), o = trust(s, d); expect(d).toBeGreaterThanOrEqual(0); o.favors = 2; expect(raidRival(s, d).ok).toBe(false); strikeDeal(s, d); o.favors = 2; const n = targetsIn(s, d).length; expect(raidRival(s, d).ok).toBe(true); expect(targetsIn(s, d)).toHaveLength(n - 1); expect(o.favors).toBe(0);
  });
  it('end the deal when an officer goes down', () => { const s = on(1); trust(s); strikeDeal(s, 0); officerDown(s, 0); expect(paidOff(s, 0)).toBe(false); trust(s); expect(strikeDeal(s, 0).ok).toBe(false); s.state.day += PRECINCT.grudge; expect(strikeDeal(s, 0).ok).toBe(true); });
  it('can be met through a shopkeeper', () => { const s = on(1), o = officerOf(s, 0), p = s.state.people[o.knows[0]]; expect(introduceTo(s, p, 0).ok).toBe(false); p.favors = 1; expect(introduceTo(s, p, 0).ok).toBe(true); expect(o.rel).toBe(PRECINCT.vouch); expect(p.favors).toBe(0); });
});

describe('elections', () => {
  it('run on a two week cycle', () => {
    expect([1, 5, 8, 10, 14, 15, 28].map(d => phase(on(d)))).toEqual(['council', 'quiet', 'nominate', 'campaign', 'vote', 'council', 'vote']); expect(dayOf(29)).toBe(1);
    const s = on(8); for (const w of wards(s)) { expect(w.field.length).toBeGreaterThan(1); expect(w.polls.reduce((a, b) => a + b, 0)).toBeCloseTo(100); }
  });
  it('keep the polls at 100', () => { const w = wards(on(8))[0]; for (const n of [5, -9, 60, -200]) { swing(w, 0, n); expect(w.polls.reduce((a, b) => a + b, 0)).toBeCloseTo(100); for (const v of w.polls) expect(v).toBeGreaterThan(0); } });
  it('take one side in each ward', () => { const s = on(8); expect(donate(s, 0, 1, 300).ok).toBe(true); expect(donate(s, 0, 0, 300).ok).toBe(false); expect(donate(s, 1, 0, 300).ok).toBe(true); expect(donate(on(3), 0, 0, 300).ok).toBe(false); });
  it('allow one event a day, paid by the campaign', () => { const s = on(10), w = wards(s)[0]; donate(s, 0, 0, 800); const had = w.budget, was = w.polls[0]; expect(campaign(s, 0, 'flyers').ok).toBe(true); expect(w.budget).toBe(had - 120); expect(w.polls[0]).toBeGreaterThan(was); expect(campaign(s, 0, 'flyers').ok).toBe(false); morning(s); expect(campaign(s, 0, 'flyers').ok).toBe(true); });
  it('are won by working for them, and pay in influence', () => {
    let won = 0; for (let seed = 1; seed <= 12; seed++) {
      const s = on(8, 9, seed); politics.day(s); donate(s, 0, 0, 2000); while (dayOf(s.state.day) < ELECTION.vote) { morning(s); if (canAct(s)) { for (const l of s.city.lots.slice(0, 5)) putPoster(s, 0, l.id); campaign(s, 0, 'cookout'); campaign(s, 0, 'dinner'); campaign(s, 0, 'flyers'); } }
      const w = wards(s)[0], n = worth(s, 0, w.field[0]); at(s, 20); expect(phase(s)).toBe('quiet'); const { influence } = s.state.x.politics, seat = wards(s)[0]; if (influence) { won++; expect(influence).toBe(n); expect(seat.loyal).toBe(true); s.state.heat[0] = 90; expect(askSeat(s, 0).ok).toBe(true); expect(askSeat(s, 0).ok).toBe(false); expect(s.state.heat[0]).toBe(50); }
      at(s, 21); expect(s.state.x.politics.influence).toBe(influence);
    }
    expect(won).toBeGreaterThanOrEqual(6); expect(won).toBeLessThanOrEqual(12);
  });
  it('hold a rally at seven, better with the player there', () => {
    const s = on(10), w = wards(s)[0]; donate(s, 0, 0, 4000); w.budget = 5000; const was = w.polls[0]; expect(campaign(s, 0, 'rally').ok).toBe(true); expect(shakeHand(s, 0).ok).toBe(false); at(s, 18); expect(shakeHand(s, 0).ok).toBe(true); at(s, 20); expect(w.rally).toBe(0); expect(w.polls[0]).toBeGreaterThan(was + 5);
  });
  it('let the player dig up dirt and call in favors', () => {
    const s = on(10), w = wards(s)[0]; donate(s, 0, 0, 300); const foe = foeOf(w), was = w.polls[foe]; expect(homeOf(s, 0, w.field[foe])).toBeGreaterThanOrEqual(0); expect(campaign(s, 0, 'leak').ok).toBe(false); expect(findDirt(s, 0, foe).ok).toBe(true); expect(campaign(s, 0, 'leak').ok).toBe(true); expect(w.polls[foe]).toBeLessThan(was - 4);
    const p = s.state.people.find(q => q.job === 'owner')!; p.favors = 1; expect(speakUp(s, p, 0).ok).toBe(true); p.favors = 1; expect(speakUp(s, p, 0).ok).toBe(false);
  });
  it('carry on without the player, with nothing to show for it', () => { const s = on(1); for (let i = 0; i < 30; i++) { morning(s); at(s, 20); } expect(s.state.x.politics.influence).toBe(0); expect(s.state.x.politics.counted).toBe(1); expect(running(s)).toBe(false); });
});

describe('laws', () => {
  it('change nothing in a new game', () => { const r = law(new Sim(3)); for (const v of Object.values(r)) if (typeof v === 'number') expect(v).toBe(1); expect(r.legal).toEqual([]); });
  it('take influence and a sitting council', () => { const s = on(6); s.state.x.politics.influence = 50; expect(changeLaw(s, 'saletax').ok).toBe(false); s.state.day = 15; const was = s.unitCost(homeOf(s, 0, wards(s)[0].seat)); expect(changeLaw(s, 'saletax').ok).toBe(true); expect(s.state.x.politics.influence).toBe(50 - lawOf('saletax').cost); expect(s.unitCost(homeOf(s, 0, wards(s)[0].seat))).toBeLessThan(was); expect(changeLaw(s, 'saletax').ok).toBe(false); });
  it('reach prices, bribes and heat', () => { const s = on(15), b = s.state.biz.find(q => s.kind(q) === 'garden')!, i = 'soil' in b.stock ? 'soil' : (Object.keys(b.stock)[0] as never), was = s.shelfPrice(b, i as never); s.state.x.politics.influence = 200; for (const id of ['integrity', 'tipline', 'storage', 'relief'] as const) expect(changeLaw(s, id).ok).toBe(true); expect(s.bribeCost()).toBe(Math.round(BRIBE * 0.75)); expect(s.shelfPrice(b, i as never)).toBeLessThan(was); s.crime(0, 10); expect(s.state.heat[0]).toBeCloseTo(8); });
  it('make one kind of goods legal at a time', () => {
    const s = on(15), home = s.bizAt(s.city.home)!; s.state.x.politics.influence = 200; home.store.weed = 20; expect(evidenceAt(s, home).goods).toBe(20); changeLaw(s, 'weed'); expect(contraband(s, 'weed')).toBe(false); expect(evidenceAt(s, home).goods).toBe(0); changeLaw(s, 'spirits'); expect(contraband(s, 'weed')).toBe(true); expect(contraband(s, 'hooch')).toBe(false);
  });
  it('run out at the next nominations if they were temporary', () => { const s = on(15), o = officerOf(s, 0), was = dealDays(s, o); s.state.x.politics.influence = 200; changeLaw(s, 'commission'); changeLaw(s, 'weed'); expect(dealDays(s, o)).toBe(was * 2); expect(strikeDeal(s, 0).ok).toBe(true); s.state.day = 22; wards(s); expect(dealDays(s, o)).toBe(was); expect(contraband(s, 'weed')).toBe(false); });
  it('can hand over an empty property', () => { const s = on(15); s.state.x.politics.influence = 20; changeLaw(s, 'vacant'); const v = vacant(s)[0], bank = s.state.bank; expect(claimVacant(s, v.place).ok).toBe(true); expect(s.bizAt(v.place)!.faction).toBe(0); expect(s.state.bank).toBe(bank); expect(claimVacant(s, vacant(s)[0].place).ok).toBe(false); });
  it('need seats for a mayor', () => { const s = on(15); s.state.x.politics.influence = 200; expect(lawBlock(s, 'mayor')).toContain('seats'); wards(s).forEach((w, i) => { w.loyal = i < 4; }); expect(changeLaw(s, 'mayor').ok).toBe(true); });
  it('all say what they do', () => { for (const id of LAW_KEYS) { const l = lawOf(id); expect(l.note.length).toBeGreaterThan(10); expect(!!l.does || !!l.claim || !!l.grant, id).toBe(true); } });
});

describe('politics in the street', () => {
  const g = street(23), { sim } = g, tick = () => politicsPlay.step!(g, 1), near = (x: number, z: number, r: number) => Math.hypot(x - g.player.x, z - g.player.z) < r;
  const goTo = (lot: { id: number }) => { const l = g.city.lots[lot.id], q = posterable(l) ? posterAt(l) : { x: l.x0, z: l.z0 }; put(g, q.x, 0.15, q.z); g.player.x += l.face === 2 ? -1.5 : l.face === 3 ? 1.5 : 0; g.player.z += l.face === 0 ? -1.5 : l.face === 1 ? 1.5 : 0; tick(); };
  const who = (kind: string) => g.crowd.list.filter(a => postOf(a)?.kind === kind);
  it('keeps each sergeant in a station house, at any hour, and on the street only where there is none', () => {
    for (let i = 1; i <= 12; i++) for (const hour of [3, 12]) {
      const s = new Sim(i); s.state.hour = hour;
      s.city.districts.forEach((_, d) => { const desk = sergeantPost(s, d), at = spots(s, desk.lot.x0, desk.lot.z0, () => true).find(q => q.post.kind === 'sergeant' && q.post.district === d); expect(desk.inside).toBe(true); expect(at?.nest, `seed ${i}`).toBe(`${desk.lot.id}:0`); });
    }
  });
  it('spreads the sergeants who share a station through its rooms', () => {
    for (let i = 1; i <= 12; i++) {
      const s = new Sim(i), posts = s.city.districts.map((_, d) => sergeantPost(s, d)), taken = new Map<string, number>();
      for (const q of posts) { const at = `${q.lot.id}:${q.room}`; expect(q.slot, `seed ${i}`).toBe(taken.get(at) ?? 0); taken.set(at, q.slot + 1); }
      expect(Math.max(...taken.values()), `seed ${i}`).toBeLessThanOrEqual(5);
    }
  });
  it('ignores a small crime in a paid ward, and not a big one', () => { sim.state.hour = 12; const d = g.corner().district; Object.assign(officerOf(sim, d), { until: sim.now() + 99 }); sim.state.heat[d] = 0; officer(g, 5); g.setWanted(1); expect(g.wanted).toBe(0); g.setWanted(2); expect(g.wanted).toBe(2); g.wanted = 0; });
  it('puts candidates out, and voters at a rally', () => {
    sim.state.day = 10; sim.state.hour = 12; sim.state.dirty = 9000; for (let d = 0; d < g.city.districts.length; d++) expect(new Set(streetPosts(sim, d).map(l => l.id)).size).toBe(5);
    donate(sim, 0, 0, 2000); wards(sim)[0].budget = 2000; campaign(sim, 0, 'rally'); sim.state.hour = 19; goTo(rallyAt(sim, 0)); expect(who('crowd').length).toBe(10); expect(who('candidate').some(a => postOf(a)!.i === 0)).toBe(true); const h = wards(sim)[0].hands; who('crowd')[0].use!(); who('crowd')[0].use!(); expect(wards(sim)[0].hands).toBe(h + 1);
  });
  it('offers posters beside doors of a ward the player backs', () => { const l = g.city.lots.find(q => posterable(q) && sim.district(q.id) === 0)!; goTo(l); const out: { label: string; act(): void }[] = []; politicsPlay.targets!(g, near, out as never); const t = out.find(q => q.label.startsWith('Put up a poster'))!; t.act(); expect(wards(sim)[0].posters.length).toBe(1); });
  it('has a clerk at City Hall in every city', () => { for (let i = 1; i <= 12; i++) { const s = new Sim(i), hall = cityHall(s)!; s.state.hour = 12; expect(hall, `seed ${i}`).toBeTruthy(); expect(spots(s, hall.x0, hall.z0, () => true).some(q => q.post.kind === 'clerk')).toBe(true); } });
  it('draws every screen without a hole in it', () => {
    for (const [day, hour] of [[1, 12], [6, 12], [8, 12], [10, 12], [13, 19], [14, 21]]) { sim.state.day = day; sim.state.hour = hour; for (const v of screens(g).all()) expect(JSON.stringify(v)).not.toMatch(/undefined|NaN|\[object/); }
  });
});
