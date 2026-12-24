import { describe, expect, it } from 'vitest';
import { BIZ, type Item } from '../src/sim/data';
import { FEATURES, type Bend, type Feature } from '../src/sim/features';
import { PAIRS, QUIRKS, is, notice, quirksOf, seenOf, type Quirk } from '../src/sim/persona';
import { Sim, type Person } from '../src/sim/sim';

const s = new Sim(23), who = (q: Quirk, not: Quirk[] = [], job?: Person['job']) => s.state.people.find(p => is(p, q) && !not.some(n => is(p, n)) && (!job || p.job === job))!;
describe('personalities', () => {
  it('gives everybody two traits from different pairs, the same ones every time', () => {
    const again = new Sim(23), count: Record<string, number> = {};
    for (const p of s.state.people) { const q = quirksOf(p); expect(quirksOf(again.state.people[p.id])).toEqual(q); expect(PAIRS.findIndex(x => x.includes(q[0]))).not.toBe(PAIRS.findIndex(x => x.includes(q[1]))); for (const k of q) count[k] = (count[k] ?? 0) + 1; }
    const fair = (s.state.people.length * 2) / 14; for (const k in QUIRKS) { expect(count[k], k).toBeGreaterThan(fair * 0.4); expect(count[k], k).toBeLessThan(fair * 1.8); }
  });
  it('leaves the city as a whole in balance', () => {
    for (const what of ['price', 'cost', 'wage', 'heat', 'fight', 'gain', 'loss', 'work', 'scare'] as Bend[]) { const n = s.state.people.reduce((t, p) => t + s.bend(what, p), 0) / s.state.people.length; expect(n, what).toBeGreaterThan(0.94); expect(n, what).toBeLessThan(1.06); }
  });
  it('is read by talking, on different days, and the save remembers', () => {
    const t = new Sim(5), p = t.state.people[3]; expect(seenOf(t, p)).toHaveLength(0); expect(t.chat(p).text).toContain(QUIRKS[quirksOf(p)[0]].seems); t.chat(p); expect(seenOf(t, p)).toHaveLength(1);
    t.state.day++; t.chat(p); expect(seenOf(t, p)).toEqual(quirksOf(p)); expect(notice(t, p)).toBe(null); expect(seenOf(new Sim(JSON.parse(JSON.stringify(t.snapshot()))), p)).toHaveLength(2);
  });
  it('changes wages, prices, trust, threats and heat', () => {
    expect(s.wage(who('greedy', ['grafter', 'idler', 'timid']))).toBeGreaterThan(s.wage(who('generous', ['grafter', 'idler', 'timid'])));
    const shop = (q: Quirk) => s.state.biz.find(b => b.faction === -1 && b.status === 'free' && Object.keys(BIZ[s.kind(b)].buys).length && is(s.state.people[b.owner], q))!;
    for (const [q, up] of [['greedy', false], ['generous', true]] as const) { const b = shop(q), item = Object.keys(BIZ[s.kind(b)].buys)[0] as Item, was = s.price(b, item); b.faction = 0; const plain = s.price(b, item); b.faction = -1; if (plain > 12) expect(was > plain, q).toBe(up); }
    expect(s.trustFor('deal', who('crooked'))).toBeLessThan(s.trustFor('deal', who('upright')));
    const heat = (p: Person) => { s.state.heat[0] = 0; s.crime(0, 10, p); return s.state.heat[0]; }; expect(heat(who('discreet', ['hothead', 'calm']))).toBeLessThan(heat(who('loudmouth', ['hothead', 'calm'])));
  });
  it('makes upright owners refuse to pay protection, and brave ones hold out for trust', () => {
    const corner = (p: Person) => { const b = s.bizAt(p.lot)!; s.state.influence[s.lot(b).corner] = [20, 0, 0, 0, 0]; return b; }, a = who('upright', [], 'owner'), c = who('brave', ['upright'], 'owner');
    s.state.x.rivals.crews = []; a.rel = 50; expect(s.askProtection(corner(a)).ok).toBe(false); c.rel = s.trustFor('protect', c) - 1; expect(s.askProtection(corner(c)).ok).toBe(false); c.rel++; expect(s.askProtection(corner(c)).ok).toBe(true);
  });
});
describe('the shared hooks', () => {
  it('let a feature hold crew back, move turf and refuse', () => {
    const t = new Sim(9), hook = FEATURES.schemes as Feature<object>, was = { ...hook }, p = t.state.people[2]; p.crew = 'runner'; p.post = t.city.home; let hours = 0;
    try {
      hook.shift = () => { hours++; return true; }; hook.turf = (_, target) => { target[0][0] += 100; }; hook.refuses = (_, ask) => (ask === 'hire' ? 'Not today.' : null); hook.ready = q => { q.state.stats.woke = 1; }; hook.crewRoom = () => 3; const cap = t.crewCap(); hook.crewRoom = undefined; expect(cap).toBe(t.crewCap() + 3); expect(new Sim(9).state.stats.woke).toBe(1);
      t.state.dirty = 5000; t.advance(25); expect(hours).toBeGreaterThan(20); expect(t.control(0)).toBe(0); expect(t.recruit(t.state.people.find(q => q.job === 'street' && !q.crew)!).text).toBe('Not today.');
    } finally { for (const k of ['shift', 'turf', 'refuses', 'ready', 'crewRoom'] as const) { delete hook[k]; if (k in was) Object.assign(hook, { [k]: was[k] }); } }
  });
});
