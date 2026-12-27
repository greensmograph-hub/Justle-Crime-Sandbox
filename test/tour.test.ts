import { powerShort } from '../src/sim/power';
import { describe, expect, it } from 'vitest';
import type { Game, Input } from '../src/game/game';
import { CHECKS } from '../src/tour/checks';
import { report, tally } from '../src/tour/report';
import { setScene, tourSim } from '../src/tour/run';
import { loadMarks, REAL_SAVE, saveMarks, saveSlot, TOUR_MARKS, TOUR_SAVE } from '../src/tour/store';
import { scenes } from '../src/game/life';
import { street } from './street';
import { wiring } from '../src/sim/hardware';
import { Sim } from '../src/sim/sim';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const scene = (id: string) => { const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go), id.startsWith('city-')); setScene(g, go); return g; };
const run = (g: Game, seconds: number, i: Partial<Input> = {}) => { for (let t = 0; t < seconds; t += 1 / 30) g.update(1 / 30, { ...still, ...i }); };

describe('test tour', () => {
  it('has one of each check, each with something to do and to expect', () => {
    expect(new Set(CHECKS.map(c => c.id)).size).toBe(CHECKS.length);
    for (const c of CHECKS) { expect(c.todo.length, c.id).toBeGreaterThan(20); expect(c.expect.length, c.id).toBeGreaterThan(20); }
  });
  it.each(CHECKS.filter(c => c.go).map(c => [c.id, c] as const))('sets up %s and runs it', (_, c) => {
    const g = street(0, tourSim(c.go!), c.id.startsWith('city-')); setScene(g, c.go!);
    const p = g.player; expect([p.x, p.y, p.z, p.yaw, p.pitch].every(Number.isFinite)).toBe(true);
    run(g, 0.5);
    // It survives a save and a load, which "Resume the tour game" relies on.
    new Sim(JSON.parse(JSON.stringify(g.snapshot())));
  });
  const prompts: [string, RegExp, boolean?][] = [
    ['city-trades', /^Talk to/], ['city-cart', /^Buy something to eat/], ['city-cat', /^Pet the cat/],
    ['heist-quiet', /^Cut the alarm/], ['cashboxes', /^Open the cashbox/], ['teller-drawers', /^Empty the cash drawer/], ['check-cashing', /^(Empty the cash drawer|Pick up)/], ['heist-loud', /^Talk to/], ['cars', /^(Break into|Hot-wire)/], ['locks', /^Try/], ['lock-picks', /^Talk to/], ['mugging', /Stick them up|Shake/, true], ['pickpocket', /Pick their pocket|Reach into/, true],
    ['growing', /^Load planter/], ['handwork', /^Load still/], ['deliveries', /^Talk to/], ['trust', /^Talk to/], ['fronts', /^Talk to/], ['crew', /^Talk to/], ['energy', /^Talk to/], ['sleep-time', /^Sleep$/], ['clothes', /^Talk to/], ['jewelry', /^Talk to/], ['hours', /^Try the front door/], ['owned-things', /^Take /],
    ['gambling', /^Run the house/], ['debts', /^Run the house/], ['takings', /^Pick up/], ['thieves', /^Run the house/], ['washing', /^Talk to/], ['straight', /^Talk to/], ['car-sale', /^Talk to/], ['bridges', /^(Drive|Shut|Open)/], ['storage-auction', /^Look in and bid/], ['storage-breakin', /^Try Unit/, false], ['computer', /^Use the computer /], ['hacking', /something is wrong/],
  ];
  it.each(prompts)('%s shows its prompt', (id, label, second) => {
    const g = scene(id);
    if (id === 'bridges') { expect(g.targets().some(t => label.test(t.label))).toBe(true); return; }
    g['aim'](); const t = g.target!;
    expect(second ? [t?.label, t?.alt?.label].join() : t?.label).toMatch(label);
  });
  it('finds the real thing for each part of the livelier city', () => {
    const lot = (id: string) => { const g = scene(id), w = g.waypoint!; return { g, w, l: g.city.lots.filter(q => q.x0 - 2 < w.x && q.x1 + 2 > w.x && q.z0 - 2 < w.z && q.z1 + 2 > w.z) }; };
    expect(lot('city-towers').l.some(l => l.floors > 19)).toBe(true); expect(lot('city-suburbs').l.some(l => l.yard)).toBe(true);
    for (const [id, name] of [['city-gas', 'canopy'], ['city-garage', 'garage'], ['city-theater', 'theater'], ['city-capitol', 'capitol'], ['city-resort', 'ferris']]) { const { g, w } = lot(id), m = g.city.landmarks.find(q => q.kind === name); expect(m?.name, id).toBe(w.label); expect(Math.hypot(g.player.x - m!.x, g.player.z - m!.z), id).toBeLessThan(60); }
    for (const id of ['city-busker', 'city-chess']) expect(scenes(scene(id)).some(s => `city-${s.kind}` === id), id).toBe(true);
  });
  it('leaves too little power for the lift in the power check', () => {
    const g = scene('power'), b = g.sim.owned().find(x => g.sim.furnIn(x.lot).some(f => f.kind === 'press'))!;
    expect(powerShort(g.sim, b.lot, 'lift')).toBe(true);
  });
  it('has a wall to climb in the climbing check, and holding sprint and jump gets over it', () => {
    const g = scene('parkour'), y = g.player.y; let top = y;
    for (let t = 0; t < 3; t += 1 / 30) { g.update(1 / 30, { ...still, z: -1, run: true, jump: t > 0.2 }); top = Math.max(top, g.player.y); }
    expect(top - y).toBeGreaterThan(0.6);
  });
  it('stops you at the water', () => {
    const g = scene('edges'), wet = () => g.city.water.some(s => g.player.x > s.x0 && g.player.x < s.x1 && g.player.z > s.z0 && g.player.z < s.z1);
    run(g, 4, { z: -1, run: true }); expect(wet()).toBe(false);
  });
  it('lets you walk across the bridge', () => {
    const g = scene('bridges'), { x, z } = g.player;
    run(g, 8, { z: -1 }); expect(Math.hypot(g.player.x - x, g.player.z - z)).toBeGreaterThan(20);
  });
  it('brings the raiders, and the watching agents', () => {
    const raid = scene('raid'); run(raid, 14); expect(raid.sim.state.raid?.active).toBe(true); expect(raid.crowd.list.filter(a => a.raider).length).toBeGreaterThan(1);
    const feds = scene('feds'); run(feds, 1.5); expect(feds.crowd.list.filter(a => a.role === 'agent').length).toBe(2);
  });
  it('arrests you if you stand still', () => {
    const g = scene('arrest'), before = g.sim.state.dirty; run(g, 15); expect(g.sim.state.dirty).toBeLessThan(before); expect(g.sim.state.bag.weed).toBe(0);
  });
  it('sends you to federal prison from the check, and you come out', () => {
    const g = scene('prison'), day = g.sim.state.day;
    run(g, 15); expect(g.sim.state.x.prison.served).toBe(4); expect(g.sim.state.day).toBeGreaterThan(day + 40); expect(g.sim.state.x.prison.unread).toBe(false);
  });
  it('opens a gambling house that evening', () => {
    const g = scene('gambling'), lot = +Object.keys(g.sim.state.x.gambling.dens)[0]; g.sim.advance(2); expect(g.sim.state.x.gambling.dens[lot].crowd).toBeGreaterThan(0);
  });
  it('sends the mugger, and wires up the online machines', () => {
    const m = scene('mugger'); run(m, 8); expect(m.crowd.list.some(a => a.role === 'mugger')).toBe(true);
    const o = scene('online'); expect(wiring(o.sim).short.size).toBe(0); expect(o.sim.state.furn.filter(f => ['rig', 'phonewall', 'node'].includes(f.kind))).toHaveLength(3);
  });
  it('has lookouts to fight', () => {
    expect(scene('fighting').crowd.list.filter(a => a.kind === 'goon').length).toBe(2);
  });
});

describe('tour saves', () => {
  const memory = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
  it('never uses the key the real game is saved under', () => {
    expect(saveSlot(false)).toBe(REAL_SAVE); expect(REAL_SAVE).toBe('justle-save-4'); expect(saveSlot(true)).toBe(TOUR_SAVE); expect([TOUR_SAVE, TOUR_MARKS]).not.toContain(REAL_SAVE);
  });
  it('keeps marks and notes, and reports the broken ones first', () => {
    const box = memory(), m = loadMarks(box); m.notes[CHECKS[0].id] = { mark: 'works' }; m.notes[CHECKS[1].id] = { mark: 'broken', note: 'the sea flickers' }; saveMarks(box, m);
    const again = loadMarks(box); expect(tally(CHECKS, again, '1.0.0')).toEqual({ works: 0, broken: 0, retest: 2, left: CHECKS.length - 2 });
    for (const n of Object.values(again.notes)) n.v = '1.0.0';
    expect(tally(CHECKS, again, '1.0.0')).toEqual({ works: 1, broken: 1, retest: 0, left: CHECKS.length - 2 });
    const text = report(CHECKS, again, '1.0.0'); expect(text.indexOf('BROKEN')).toBeLessThan(text.indexOf('WORKS')); expect(text).toContain('the sea flickers');
    const later = report(CHECKS, again, '1.1.0'); expect(later).toContain('NEEDS RETEST (2)'); expect(later).toContain('(marked broken on 1.0.0)'); expect(later).toContain('the sea flickers'); expect(later).not.toContain('\nBROKEN');
    box.setItem(TOUR_MARKS, 'junk'); expect(loadMarks(box)).toEqual({ notes: {}, current: '', runs: {} });
  });
});
