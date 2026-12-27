import { describe, expect, it } from 'vitest';
import { isWaiting, meetingPoint, schemesPlay } from '../src/game/schemes';
import { CREW, POSTS, POST_KEYS, arrest, away, captainFor, learn, memberOf, promote, wound, type Post } from '../src/sim/crew';
import { ITEMS } from '../src/sim/data';
import { phase } from '../src/sim/politics';
import { officerOf, paidOff } from '../src/sim/precinct';
import { atPeace, outfitOf, shopsOf } from '../src/sim/rivals';
import { SCHEMES, SCHEMES_AT, SCHEME_KEYS, blocked, callOff, cant, choose, ideas, oddsOf, refund, runOf, start, stepOf, targets, type SchemeId } from '../src/sim/schemes';
import { Sim, type Gang, type Person, type State } from '../src/sim/sim';
import { schemesScreen } from '../src/ui/schemes';
import type { Panel } from '../src/ui/panel';
import { put, street } from './street';

const copy = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State;
/** A captain for a post, with the past it takes. */
function captain(s: Sim, post: Post): Person {
  const p = s.state.people.filter(q => q.job === 'street' && !q.crew)[POST_KEYS.indexOf(post)]; p.crew = 'idle'; p.post = s.city.home; while (memberOf(s, p).level < CREW.captain) learn(s, p, 10);
  const [deed, n] = POSTS[post].needs[0]; for (let i = 0; i < n; i++) learn(s, p, 0, deed); expect(promote(s, p, post).ok).toBe(true); return p;
}
function boss(id: SchemeId, seed = 11) { const s = new Sim(seed); s.state.dirty = 50000; s.home().store.jars = 60; const p = captain(s, SCHEMES[id].post); return { s, p }; }
/** Nothing goes wrong, or everything does. */
const luck = (s: Sim, good: boolean) => { s.rng.chance = p => (p >= 1 ? true : p <= 0 ? false : good); };
/** Gives the first answer that is allowed at every step, or the one picked for each. */
function play(s: Sim, picks: number[] = []) {
  for (let i = 0; runOf(s) && i < 12; i++) { const r = runOf(s)!; if (r.asks) { const all = stepOf(r).choices, n = picks[r.step] ?? all.findIndex(c => !cant(s, c)); expect(choose(s, n).ok).toBe(true); } s.advance(Math.max(1, runOf(s)!.until - s.now()) + 1); }
}
const begin = (s: Sim, id: SchemeId, i = 0) => { const t = targets(s, id)[i]; expect(t, id).toBeTruthy(); const r = start(s, id, t.id); expect(r.ok, r.text).toBe(true); return t; };

describe('schemes', () => {
  it('every captain knows at least one, and every step can be answered with little money', () => {
    expect(new Set(SCHEME_KEYS.map(k => SCHEMES[k].post)).size).toBe(POST_KEYS.length);
    for (const k of SCHEME_KEYS) for (const q of SCHEMES[k].steps) {
      expect(q.choices.length).toBeGreaterThan(1); expect(q.choices.some(c => !c.goods && (c.cost ?? 0) <= 250), `${k}: ${q.ask}`).toBe(true);
      for (const c of q.choices) if (c.odds !== undefined) expect(c.bad?.length, c.label).toBeGreaterThan(0);
    }
  });
  it('has somewhere to go in every city', () => { for (const seed of [1, 23, 7920, 4]) { const s = new Sim(seed); for (const k of SCHEME_KEYS) { const t = targets(s, k); expect(t.length, `${k} in ${seed}`).toBeGreaterThan(0); expect(targets(s, k)).toEqual(t); expect(new Set(t.map(q => q.id)).size).toBe(t.length); } } });
  it('needs the right captain, one at a time, and takes them away from their work', () => {
    const s = new Sim(11); s.state.dirty = 50000; expect(blocked(s, 'tip')).toContain('Needs'); expect(start(s, 'tip', 1).ok).toBe(false);
    const p = captain(s, 'veteran'); captain(s, 'closer'); expect(ideas(s)).toEqual(['suburbs', 'tip']); const pay = s.wage(p); begin(s, 'tip');
    expect(away(s, p)).toBe(true); expect(captainFor(s, 'veteran')).toBeUndefined(); expect(s.wage(p)).toBe(pay); expect(blocked(s, 'suburbs')).toBe('One scheme at a time');
    const cash = s.state.dirty; expect(callOff(s).ok).toBe(true); expect(s.state.dirty - cash).toBe(refund({ id: 'tip' } as never));
    expect(away(s, p)).toBe(false); expect(blocked(s, 'tip')).toContain('Not for another'); expect(blocked(s, 'suburbs')).toBeNull();
  });
  it('waits for the player, and cannot be called off halfway through a step', () => {
    const { s } = boss('tip'); luck(s, true); begin(s, 'tip'); s.advance(60); expect(runOf(s)?.asks).toBe(true); expect(runOf(s)?.step).toBe(0);
    choose(s, 0); expect(callOff(s).ok).toBe(false); expect(choose(s, 0).ok).toBe(false); s.advance(7); expect(runOf(s)).toMatchObject({ asks: true, step: 1 });
  });
  it('gets better odds from levels, fitting skills, preparation and showing up', () => {
    const { s, p } = boss('dirt'); begin(s, 'dirt'); const r = runOf(s)!, c = stepOf(r).choices[0], n = oddsOf(s, r, { ...c, odds: 0.5 }, false);
    expect(oddsOf(s, r, { ...c, odds: 0.5 }, true) - n).toBeCloseTo(0.1); r.edge = 0.05; expect(oddsOf(s, r, { ...c, odds: 0.5 }, false) - n).toBeCloseTo(0.05); r.edge = 0;
    s.state.x.crew.members[p.id].skills.careful = 2; expect(oddsOf(s, r, { ...c, odds: 0.5 }, false) - n).toBeCloseTo(0.1); expect(oddsOf(s, r, { ...c, odds: 5 }, true)).toBe(SCHEMES_AT.odds[1]);
  });

  it('a deed: the place is yours', () => { for (const seed of [11, 23]) { const { s } = boss('deeds', seed); luck(s, true); const t = begin(s, 'deeds'); play(s); expect(s.bizAt(t.id)).toMatchObject({ status: 'owned', faction: 0 }); expect(s.state.x.schemes.past[0].won).toBe(true); } });
  it('the suburbs: goods leave the racks and come back as money', () => {
    const { s } = boss('suburbs'); luck(s, true); begin(s, 'suburbs'); choose(s, 1); s.advance(17); const jars = s.home().store.jars, cash = s.state.dirty; choose(s, 1); const sent = jars - s.home().store.jars; expect(sent * ITEMS.jars.price).toBeGreaterThanOrEqual(1200);
    s.advance(5); choose(s, 1); s.advance(5); expect(runOf(s)).toBeNull(); expect(s.state.stats.earned).toBeCloseTo(sent * ITEMS.jars.price * SCHEMES_AT.suburbs, -2); expect(s.state.dirty).toBeGreaterThan(cash);
  });
  it('the suburbs: without goods there is still a commission', () => { const { s } = boss('suburbs'); luck(s, true); s.home().store.jars = 0; begin(s, 'suburbs'); choose(s, 1); s.advance(17); expect(cant(s, stepOf(runOf(s)!).choices[0])).toBeTruthy(); choose(s, 3); s.advance(7); expect(runOf(s)).toBeNull(); expect(s.state.stats.earned).toBe(SCHEMES_AT.commission); });
  it('the payroll truck: marked bundles outside home, and agents hear of it', () => {
    const { s } = boss('payroll'); luck(s, true); const file = s.state.x.feds.file; begin(s, 'payroll'); play(s, [0, 1, 0]); const n = s.state.crates.filter(c => c.item === 'loot').reduce((a, c) => a + c.n, 0);
    expect(n).toBeGreaterThanOrEqual(Math.floor(SCHEMES_AT.payroll[0] * 1.3)); expect(s.state.x.heist.marked).toBeGreaterThan(s.now()); expect(s.state.x.feds.file).toBeGreaterThan(file);
  });
  it('an outpost: a front far from home whose owner likes you', () => { const { s } = boss('outpost'); luck(s, true); const t = begin(s, 'outpost'), b = s.bizAt(t.id)!; play(s); expect(b).toMatchObject({ status: 'front', faction: 0 }); expect(s.state.people[b.owner].rel).toBeGreaterThan(5); expect(s.state.x.fronts.fronts[b.lot]).toBeTruthy(); });
  it('the detective: a precinct that costs nothing for a while, or money once', () => {
    const { s } = boss('dirt'); luck(s, true); const t = begin(s, 'dirt'); play(s); expect(paidOff(s, t.id)).toBe(true); expect(officerOf(s, t.id).until - s.now()).toBeGreaterThan(24 * 16);
    const b = boss('dirt').s; luck(b, true); const u = begin(b, 'dirt'); play(b, [1, 1, 1]); expect(paidOff(b, u.id)).toBe(false); expect(b.state.stats.earned).toBe(SCHEMES_AT.papers);
  });
  it('the councillor: influence, only between elections', () => {
    const { s } = boss('seat'); luck(s, true); expect(phase(s)).toBe('council'); const t = begin(s, 'seat'); play(s); expect(s.state.x.politics.influence).toBeGreaterThan(6); expect(s.state.x.politics.wards[t.id].loyal).toBe(true);
    const late = boss('seat').s; begin(late, 'seat'); const cash = late.state.dirty; late.advance(24 * 8); expect(phase(late)).toBe('nominate'); expect(runOf(late)).toBeNull(); expect(late.state.stats.schemes).toBeUndefined(); expect(late.state.dirty).toBeLessThan(cash); expect(blocked(late, 'seat')).toBeTruthy();
    const eve = boss('seat').s; eve.advance(24 * 6); expect(blocked(eve, 'seat')).toContain('Too close');
  });
  it('the warehouse: goods on the racks, and what is left over outside', () => {
    const { s } = boss('inside'); luck(s, true); s.home().store.jars = 0; const t = begin(s, 'inside'), k = ITEMS[Object.keys(ITEMS).find(q => ITEMS[q as keyof typeof ITEMS].name === t.label) as keyof typeof ITEMS], key = Object.keys(ITEMS).find(q => ITEMS[q as keyof typeof ITEMS] === k) as keyof typeof ITEMS;
    play(s, [0, 1, 0]); const got = s.home().store[key] + s.state.crates.filter(c => c.item === key).reduce((a, c) => a + c.n, 0); expect(got * k.price).toBeGreaterThan(500); expect(s.storeRoom(s.home())).toBeGreaterThanOrEqual(0);
  });
  it('a raid: shops shut, people in cells, and a gang that finds out if it goes wrong', () => {
    const { s } = boss('tip'); luck(s, true); const g = begin(s, 'tip').id as Gang; play(s); expect(shopsOf(s, g).filter(b => b.closedUntil > s.now()).length).toBeGreaterThan(0); expect(outfitOf(s, g).members.some(m => m.cell > s.now())).toBe(true);
    const b = boss('tip').s, h = targets(b, 'tip')[0].id as Gang; outfitOf(b, h).treaties.push({ kind: 'peace', against: 0, until: b.now() + 900 }); luck(b, true); begin(b, 'tip'); choose(b, 0); b.advance(7); luck(b, false); b.rng.pick = a => a[0]; choose(b, 0); b.advance(7);
    expect(runOf(b)).toBeNull(); expect(atPeace(b, h)).toBe(false); expect(outfitOf(b, h).war).toBeGreaterThan(0);
  });

  it('goes wrong in the ways it says: again, jail, or a hospital bed', () => {
    const { s, p } = boss('payroll'); luck(s, false); s.rng.pick = a => a[0]; begin(s, 'payroll'); const cash = s.state.dirty; choose(s, 0); s.advance(9); expect(runOf(s)).toMatchObject({ asks: true, step: 0 }); expect(s.state.dirty).toBeLessThan(cash);
    choose(s, 2); s.advance(7); choose(s, 1); s.advance(5); expect(runOf(s)).toBeNull(); expect(memberOf(s, p).health).toBeLessThan(65); expect(s.state.x.schemes.past[0].won).toBe(false);
    const t = boss('deeds'); luck(t.s, true); begin(t.s, 'deeds'); choose(t.s, 0); t.s.advance(15); luck(t.s, false); t.s.rng.pick = a => a[0]; choose(t.s, 1); t.s.advance(13); expect(memberOf(t.s, t.p).jail).toBeGreaterThan(0);
  });
  it('ends when the captain is arrested, killed or let go', () => {
    for (const how of [(s: Sim, p: Person) => arrest(s, p), (s: Sim, p: Person) => { for (let i = 0; i < 99 && p.crew; i++) wound(s, p, 100, 'in a test'); }, (s: Sim, p: Person) => s.dismiss(p)]) { const { s, p } = boss('tip'); begin(s, 'tip'); how(s, p); s.advance(1.1); expect(runOf(s)).toBeNull(); s.advance(30); }
  });
  it('gives the start money back in part when somebody else got there first', () => { const { s } = boss('outpost'); const t = begin(s, 'outpost'); s.bizAt(t.id)!.faction = 1; s.bizAt(t.id)!.status = 'gang'; const cash = s.state.dirty; expect(choose(s, 0).ok).toBe(false); expect(runOf(s)).toBeNull(); expect(s.state.dirty).toBe(cash + refund({ id: 'outpost' } as never)); });
  it('is saved halfway through', () => { const { s } = boss('inside'); begin(s, 'inside'); choose(s, 0); s.advance(3); const back = new Sim(copy(s)); back.advance(30); s.advance(30); expect(JSON.stringify(back.snapshot())).toBe(JSON.stringify(s.snapshot())); });

  it('puts the captain in the street, where talking adds to the odds', () => {
    const g = street(11), s = g.sim; s.state.dirty = 9000;
    for (const id of ['tip', 'outpost', 'payroll'] as SchemeId[]) {
      const p = captain(s, SCHEMES[id].post); begin(s, id); const q = meetingPoint(g)!; put(g, q.x + 3, 0.15, q.z + 3); schemesPlay.step!(g, 1);
      const a = g.crowd.list.find(x => x.person === p)!; expect(a, id).toBeTruthy(); expect(Math.hypot(a.x - q.x, a.z - q.z), id).toBeLessThan(1.5); expect(isWaiting(g, a)).toBe(true);
      const view = schemesScreen.meet!(g, a)!, first = view.rows.find(r => 'run' in r) as { run: () => { ok: boolean } }; expect(first.run().ok).toBe(true); expect(runOf(s)).toMatchObject({ asks: false, face: true });
      schemesPlay.step!(g, 1); put(g, q.x + 30, 0.15, q.z); schemesPlay.step!(g, 1); schemesPlay.step!(g, 1); expect(g.crowd.list.some(x => x.person === p)).toBe(false); s.state.x.schemes.run = null;
    }
  });
  it('shows on the phone only once there is a captain', () => {
    const g = street(11), panel = { view: null, open() {}, close() {} } as unknown as Panel, rows = () => schemesScreen.page!.Empire!(g, panel); expect(rows()).toEqual([]);
    captain(g.sim, 'mouthpiece'); g.sim.state.dirty = 5000; expect(JSON.stringify(rows())).toContain(SCHEMES.dirt.name); expect(schemesScreen.hud!(g)).toEqual([]); begin(g.sim, 'dirt'); expect(schemesScreen.hud!(g)).toHaveLength(1); expect(JSON.stringify(rows())).toContain('% chance');
  });
});
