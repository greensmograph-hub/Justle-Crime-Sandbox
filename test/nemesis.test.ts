import { describe, expect, it } from 'vitest';
import { GANGS, NEMESIS } from '../src/sim/data';
import { FACTS, askAbout, boardName, buyNames, buyOut, dig, fileOf, filesOf, finish, form, fullName, haunt, heir, isBoss, known, learn, livesOn, markFile, onBoard, spot, working, type File } from '../src/sim/nemesis';
import { bossOf, die, fell, memberBy, outfitOf, whereIs } from '../src/sim/rivals';
import { Sim, type Gang, type State } from '../src/sim/sim';
import { nemesisPlay } from '../src/game/nemesis';
import { rivalsPlay } from '../src/game/rivals';
import { lotPoint } from '../src/world/city';
import { pass, put, street } from './street';

const copy = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State;
const soldier = (s: Sim, g: Gang) => filesOf(s, g).find(f => !isBoss(s, f))!;
/** Puts somebody down in the street until they live through it. */
function survive(s: Sim, f: File) { const q = memberBy(s, f.who)!; for (let i = 0; i < 200 && !f.hurt; i++) livesOn(s, q.o, q.m); expect(f.hurt).toBe(true); }

describe('people in rival gangs', () => {
  it('each have a file, and the jobs are taken from the start', () => {
    for (const seed of [1, 23, 7920]) { const s = new Sim(seed); for (const g of GANGS) { const o = outfitOf(s, g); expect(filesOf(s, g).map(f => f.who).sort()).toEqual(o.members.map(m => m.who).sort()); expect(working(s, g, 'right')).toBeTruthy(); expect(working(s, g, 'enforcer')).toBeTruthy(); expect(fileOf(s, bossOf(o)!.who)!.job).toBeNull(); } }
  });
  it('are the same after loading, and turn up in a save from before them', () => {
    const s = new Sim(1); s.advance(24 * 12); const again = new Sim(copy(s)); expect(JSON.stringify(again.snapshot())).toBe(JSON.stringify(s.snapshot()));
    const old = copy(s) as unknown as { x: Record<string, unknown> }; delete old.x.nemesis; const back = new Sim(old as unknown as State); for (const g of GANGS) expect(filesOf(back, g)).toHaveLength(outfitOf(back, g).members.length);
  });
  it('stay in step with the gangs for forty days', () => {
    for (const seed of [1, 23]) { const s = new Sim(seed); s.advance(24 * 40); for (const g of GANGS) { const alive = outfitOf(s, g).members.map(m => m.who).sort(); expect(filesOf(s, g).map(f => f.who).sort()).toEqual(alive); const jobs = filesOf(s, g).map(f => f.job).filter(Boolean); expect(new Set(jobs).size).toBe(jobs.length); } }
  });
});
describe('the murder board', () => {
  it('shows nobody until their gang is known, and then only the boss', () => {
    const s = new Sim(1), all = s.state.x.nemesis.files; expect(all.some(f => onBoard(s, f))).toBe(false);
    s.state.x.unlocks.gangs.push(1); const up = all.filter(f => onBoard(s, f)); expect(up).toHaveLength(1); expect(isBoss(s, up[0])).toBe(true); expect(boardName(s, up[0])).toBe(s.name(s.state.people[up[0].who])); expect(known(s, up[0], 'weak')).toBe(false);
  });
  it('fills in: a face, a name, and then the rest', () => {
    const s = new Sim(1), f = soldier(s, 1), m = memberBy(s, f.who)!.m; expect(spot(s, f.who, m.post)).toBe(true); expect(spot(s, f.who, m.post)).toBe(false); expect(onBoard(s, f)).toBe(true); expect(boardName(s, f)).toBe('Name unknown'); expect(haunt(s, f) === null).toBe(m.post < 0);
    expect(learn(s, f, 'name')).toContain(s.name(s.state.people[f.who])); expect(learn(s, f, 'name')).toBeNull(); const got = dig(s, 1, 500); expect(got.length).toBeGreaterThan(10); expect(filesOf(s, 1).every(q => FACTS.every(k => known(s, q, k)))).toBe(true); expect(dig(s, 1, 1)).toHaveLength(0);
  });
  it('costs a favor, or money, and takes nothing when there is nothing to tell', () => {
    const s = new Sim(1), p = s.state.people[s.state.biz.find(b => b.owner >= 0)!.owner], c = s.state.x.rivals.crews[0]; expect(askAbout(s, p, 1).ok).toBe(false); p.favors = 2; expect(askAbout(s, p, 1).ok).toBe(true); expect(p.favors).toBe(1);
    s.state.dirty = 1000; expect(buyNames(s, c, 1).ok).toBe(true); expect(s.state.dirty).toBe(1000 - NEMESIS.names); dig(s, 1, 500); expect(buyNames(s, c, 1).ok).toBe(false); expect(askAbout(s, p, 1).ok).toBe(false); expect(s.state.dirty).toBe(1000 - NEMESIS.names);
    const f = soldier(s, 2); s.state.dirty = 5000; f.weak = 'coward'; expect(buyOut(s, f).ok).toBe(false); f.weak = 'greedy'; expect(buyOut(s, f).ok).toBe(true); expect(s.state.dirty).toBeLessThan(5000);
  });
  it('hears from friends near their turf as days go by', () => {
    const s = new Sim(1); s.state.x.unlocks.gangs.push(1); for (const b of s.state.biz) if (b.owner >= 0) s.state.people[b.owner].rel = 60; const n = () => s.state.x.nemesis.files.filter(f => f.gang === 1).reduce((a, f) => a + f.know.length, 0), was = n(); for (let i = 0; i < 12; i++) { for (const b of s.state.biz) if (b.owner >= 0) s.state.people[b.owner].rel = 60; s.advance(24); } expect(n()).toBeGreaterThan(was + 3);
  });
  it('keeps only the last few dead', () => { const s = new Sim(1); s.state.x.unlocks.all = true; const o = outfitOf(s, 1); for (const m of [...o.members]) die(s, o, m, true); expect(s.state.x.nemesis.files.filter(f => f.gang === 1)).toHaveLength(NEMESIS.crossed); });
});
describe('going after them', () => {
  it('costs the gang what they did', () => {
    const s = new Sim(1), o = outfitOf(s, 1), right = working(s, 1, 'right')!; expect(heir(s, o)).toBe(right); die(s, o, right, true); expect(working(s, 1, 'right')).toBeNull(); const boss = bossOf(o)!; die(s, o, boss, true); expect(bossOf(o)).toBeTruthy(); expect(o.war).toBe(0);
    const q = new Sim(1), p = outfitOf(q, 1), next = working(q, 1, 'right')!; die(q, p, bossOf(p)!, true); expect(bossOf(p)).toBe(next); expect(p.war).toBeGreaterThan(0);
    const t = new Sim(1), money = filesOf(t, 1).find(f => !isBoss(t, f))!; for (const f of filesOf(t, 1)) if (f.job === 'money') f.job = null; money.job = 'money'; t.state.gangCash[1] = 1000; const m = memberBy(t, money.who)!; die(t, m.o, m.m, true); expect(t.state.gangCash[1]).toBe(1000 * NEMESIS.savings);
  });
  it('some come back with a scar, a name and a grudge, unless you make sure', () => {
    const s = new Sim(1), f = soldier(s, 1), m = memberBy(s, f.who)!; survive(s, f); expect(whereIs(s, m.o, m.m)).toBe('cell'); const level = f.level; s.advance(NEMESIS.hospital + 1); expect(f.hurt).toBe(false); expect(f.scars).toBe(1); expect(f.level).toBeGreaterThanOrEqual(level); expect(f.grudge).toBeGreaterThan(80); expect(fullName(s, f)).toContain(`"${f.alias}"`);
    survive(s, f); expect(finish(s, f.who)).toBe(true); expect(f.dead).toBeGreaterThan(0); expect(memberBy(s, f.who)).toBeNull();
    f.scars = 2; const g = soldier(s, 2); g.scars = 2; const q = memberBy(s, g.who)!; for (let i = 0; i < 50; i++) expect(livesOn(s, q.o, q.m)).toBe(false);
  });
  it('nobody lives through a fight in their own safehouse, and a boss never does', () => { for (let seed = 1; seed < 6; seed++) { const s = new Sim(seed), o = outfitOf(s, 1); expect(fell(s, bossOf(o)!.who, true)).toBe(false); expect(fell(s, o.members[1].who)).toBe(false); } });
  it('whoever puts you down makes a name for themselves', () => {
    const s = new Sim(1), f = soldier(s, 1), level = f.level; s.state.x.nemesis.foe = { gang: 1, who: f.who }; expect(s.downed()).toContain(fullName(s, f)); expect(f.wins).toBe(1); expect(f.level).toBe(Math.min(5, level + 1)); expect(s.state.x.nemesis.foe).toBeNull();
    s.state.x.nemesis.foe = { gang: 2, who: -1 }; s.downed(); expect(filesOf(s, 2).some(q => q.wins === 1 && known(s, q, 'name'))).toBe(true);
  });
  it('marking somebody points a paid hit at them', () => { const s = new Sim(1), f = soldier(s, 1); expect(markFile(s, f).ok).toBe(true); expect(s.state.x.nemesis.mark).toBe(f.who); const q = memberBy(s, f.who)!; die(s, q.o, q.m, false); expect(s.state.x.nemesis.mark).toBe(-1); });
  it('drinking and bad knees show in a fight', () => { const s = new Sim(1), f = soldier(s, 1); f.strong = 'tough'; f.weak = 'drinker'; f.level = 1; s.state.hour = 12; const day = form(s, f); s.state.hour = 22; expect(form(s, f).hp).toBeLessThan(day.hp); f.weak = 'knee'; expect(form(s, f).pace).toBeLessThan(1); });
});
describe('in the street', () => {
  const g = street(7920), { sim } = g, tick = (n: number) => { for (let i = 0; i < n; i++) { nemesisPlay.step!(g, 0.3); pass(g); } };
  it('a look from close by puts a face on the board', () => {
    sim.state.hour = 13; sim.state.hostility.fill(0); const f = filesOf(sim, 1).find(q => memberBy(sim, q.who)!.m.post >= 0 && !isBoss(sim, q))!, m = memberBy(sim, f.who)!.m, q = lotPoint(g.city.lots[m.post % 1000], -4); put(g, q.x, 0.15, q.z);
    const a = g.crowd.goon(q.x + 2, q.z, 1, m.post); a.home = m.post; g.crowd.name(a, f.who, m.gun, false); f.strong = 'guarded'; tick(1); expect(f.seen).toBe(false); tick(6); expect(f.seen).toBe(true); expect(known(sim, f, 'post')).toBe(true); expect(g.crowd.list.some(b => b.kept === `with${f.who}`)).toBe(true);
    f.weak = 'coward'; a.mode = 'fight'; a.hp = 5; tick(1); expect(a.mode).toBe('flee');
  });
  it('somebody with a score to settle finds the player, and can be finished off', () => {
    const h = lotPoint(g.city.lots[g.city.home], -2); put(g, h.x, 0.15, h.z); g.wanted = 0; const f = soldier(sim, 2); sim.state.x.nemesis.due = f.who; tick(2); const a = g.crowd.list.find(q => q.person?.id === f.who)!; expect(a.mode).toBe('fight'); expect(sim.state.x.nemesis.due).toBe(-1); expect(sim.state.x.nemesis.foe).not.toBeNull();
    f.scars = 0; const roll = sim.rng.chance.bind(sim.rng); sim.rng.chance = () => true; g.crowd.hurt(a, 999, true); sim.rng.chance = roll; expect(a.mode).toBe('down'); expect(f.hurt).toBe(true); Object.assign(g.player, { x: a.x + 1, z: a.z, y: a.y });
    const out: Parameters<NonNullable<typeof rivalsPlay.targets>>[2] = []; rivalsPlay.targets!(g, (x, z, r) => Math.hypot(x - g.player.x, z - g.player.z) < r, out); const t = out.find(q => q.alt)!; t.alt!.act(); expect(f.dead).toBeGreaterThan(0);
  });
});
