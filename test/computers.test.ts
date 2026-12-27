/** Each computer's own slots, sitting down at one, break-ins and anti-virus. */
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { SLOTS_PER_COMPUTER, type FurnKind } from '../src/sim/data';
import { HACK, addAntivirus, avLevel, breakIn, cutAntivirus, hackRisk, installed, unprotected } from '../src/sim/hacking';
import { lacking, slotsUsed, wiring } from '../src/sim/hardware';
import { Sim, onStill, type Furn, type State } from '../src/sim/sim';
import { computerView, type App } from '../src/ui/computer';
import { street } from './street';

const put = (s: Sim, kind: FurnKind, n = 1): Furn[] => Array.from({ length: n }, () => { const f: Furn = { id: s.state.nextId++, kind, lot: s.home().lot, u: 0, v: 0, rot: 0, load: {}, left: 0, done: 0 }; s.state.furn.push(f); return f; });
const at = { x: 0, y: 0, z: 0 };
/** A game without the computer everyone starts with, for counting slots and risk on the ones a test puts down. */
const bareSim = (seed: number) => { const s = new Sim(seed); s.state.furn = s.state.furn.filter(f => f.kind !== 'computer'); return s; };

describe('computer slots', () => {
  it('are each computer\'s own, so a bigger operation needs more computers', () => {
    const s = bareSim(3), [a] = put(s, 'computer'), rigs = put(s, 'rig', 3), [wall] = put(s, 'phonewall');
    expect(slotsUsed(s, a.id)).toBe(9); expect(wiring(s).on.has(wall.id)).toBe(false); expect(lacking(s, wall)).toContain('another computer');
    const [b] = put(s, 'computer'); expect(wiring(s).host.get(wall.id)).toBe(b.id); expect(rigs.every(f => wiring(s).host.get(f.id) === a.id)).toBe(true);
    expect(slotsUsed(s, a.id)).toBeLessThanOrEqual(SLOTS_PER_COMPUTER); expect(slotsUsed(s, b.id)).toBe(4);
  });
  it('count render nodes too, beside the rack and drives', () => {
    const s = bareSim(3); put(s, 'netrack', 2); put(s, 'drives', 2); put(s, 'node', 5); expect(wiring(s).on.size).toBe(0);
    put(s, 'computer'); expect(wiring(s).on.size).toBe(4); put(s, 'computer'); expect(wiring(s).on.size).toBe(5);
  });
});

describe('break-ins', () => {
  const loaded = () => { const s = bareSim(9); s.state.online.coins = 10; s.state.online.clicks = 500; return s; };
  it('take some of one thing through one computer', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 30; seed++) {
      const s = loaded(), [pc] = put(s, 'computer'), g = { id: 1, client: 'x', frames: 400, left: 100, pay: 1, days: 2, due: 999, taken: true }; s.state.online.gigs = [g];
      expect(breakIn(s, pc, new Rng(seed))).toContain('Hackers'); const o = s.state.online;
      const lost = [o.coins < 10, o.clicks < 500, g.left > 100]; expect(lost.filter(Boolean)).toHaveLength(1); seen.add(String(lost.indexOf(true)));
      expect(o.coins).toBeGreaterThanOrEqual(5); expect(o.clicks).toBeGreaterThanOrEqual(250); expect(g.left).toBeLessThanOrEqual(400);
    }
    expect(seen.size).toBe(3);
  });
  it('take nothing when there is nothing', () => {
    const s = bareSim(9), [pc] = put(s, 'computer'); expect(breakIn(s, pc, new Rng(1))).toBeNull(); expect(s.state.x.hacking.log).toHaveLength(0);
  });
  const bare = (s: Sim, pc: Furn) => hackRisk(s, pc);
  it('happen over time, each computer rolling its own, and less often with anti-virus', () => {
    const hits = (n: number, subs = 0) => { const s = loaded(); s.state.bank = 1e6; put(s, 'computer', n).forEach(f => { f.subs = subs || undefined; }); let k = 0; for (let d = 0; d < 120; d++) { s.state.online.coins = 10; s.state.x.hacking.log = []; s.advance(24); k += s.state.x.hacking.log.length; } return k; };
    const one = hits(1), five = hits(5); expect(one).toBeGreaterThan(0); expect(five).toBeGreaterThan(one * 2); expect(hits(5, 3)).toBeLessThan(five / 2);
  });
  it('are likelier the more the machines on a computer make, and never impossible', () => {
    const s = bareSim(9), [a, b] = put(s, 'computer', 2); expect(bare(s, a)).toBeCloseTo(HACK.base);
    put(s, 'rig', 4); expect(bare(s, a)).toBeCloseTo(0.05 + 4 * 90 / 50 / 100); expect(bare(s, b)).toBeCloseTo(HACK.base);
    put(s, 'phonewall', 3); expect(bare(s, b)).toBe(HACK.most);
    a.av = true; a.subs = 9; expect(avLevel(a)).toBe(3); expect(bare(s, a)).toBeGreaterThanOrEqual(HACK.floor);
  });
  it('are less likely with crew on cyber security at the place, two at most', () => {
    const s = bareSim(9), [pc] = put(s, 'computer'), free = bare(s, pc), who = s.state.people.filter(p => p.job === 'street').slice(0, 3);
    const risks = who.map(p => { s.assign(p, 'hacker', s.home().lot); return bare(s, pc); });
    expect(risks[0]).toBeCloseTo(free * 0.65); expect(risks[1]).toBeCloseTo(free * 0.65 ** 2); expect(risks[2]).toBeCloseTo(risks[1]);
  });
  it('are held back by anti-virus levels that cost money every day', () => {
    const s = bareSim(9), [a, b] = put(s, 'computer', 2); s.state.bank = 15; s.state.dirty = 100;
    for (let i = 0; i < 3; i++) expect(addAntivirus(s, a.id).ok).toBe(true);
    expect(addAntivirus(s, a.id).ok).toBe(false); expect([s.state.bank, s.state.dirty]).toEqual([0, 85]); expect(unprotected(s).map(f => f.id)).toEqual([b.id]);
    s.advance(24); expect(s.state.dirty).toBe(47); // levels, and the light over the plant at home
    expect(cutAntivirus(s, a.id).ok).toBe(true); expect(avLevel(a)).toBe(2); expect(cutAntivirus(s, b.id).ok).toBe(false);
    s.state.dirty = 5; s.state.bank = 0; s.advance(24); expect(avLevel(a)).toBe(0);
  });
  it('honor a licence bought outright in an older save as a free first level', () => {
    const s = bareSim(9), [pc] = put(s, 'computer'); pc.av = true; s.state.bank = 100;
    expect(avLevel(pc)).toBe(1); s.advance(48); expect(s.state.bank).toBe(100); expect(avLevel(pc)).toBe(1);
  });
  it('leaves the anti-virus on a computer that is boxed, carried and put down again', () => {
    const s = bareSim(9), [pc] = put(s, 'computer'); pc.av = true; pc.subs = 2;
    expect(s.unplace(pc.id).ok).toBe(true); const c = s.drop(at)!; expect(c.av).toBe(true); expect(s.pickUp(c.id).ok).toBe(true);
    const back = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State); expect(back.state.hand!.av).toBe(true); expect(back.state.hand!.subs).toBe(2);
  });
  it('fills in an older save', () => {
    const s = new Sim(3), old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x as unknown as Record<string, unknown>).hacking;
    expect(new Sim(old).state.x.hacking.log).toEqual([]);
  });
});

describe('the desktop', () => {
  it('draws every app, and clears the alert once it is read', () => {
    const g = street(0), s = g.sim, [pc] = put(s, 'computer'); put(s, 'rig'); put(s, 'phonewall'); put(s, 'node'); s.state.online.coins = 3; breakIn(s, pc, new Rng(2));
    for (const app of ['coin', 'clicks', 'gigs', 'machines', 'board', 'virus'] as App[]) { const v = computerView(g, pc.id, { app }); expect(v.skin).toBe('pc'); expect(v.tabs).toHaveLength(7); expect(v.rows.length).toBeGreaterThan(1); }
    const v = computerView(g, pc.id, { app: 'virus' }), okay = v.rows.find(r => 'label' in r && r.label === 'OK') as { run: () => void }; okay.run(); expect(s.state.x.hacking.unseen[pc.id]).toBeUndefined();
    expect(computerView(g, -1, { app: 'coin' }).title).toBe('No signal');
  });
});

describe('the vent hood', () => {
  it('can stand over a still, and only one of them', () => {
    const s = new Sim(9), lot = s.home().lot; let spot: [number, number] | null = null;
    for (let u = 0.6; u < 8 && !spot; u += 0.2) for (let v = 0.6; v < 8 && !spot; v += 0.2) if (s.fits(lot, 'still', u, v, 0)) spot = [u, v];
    const [still] = put(s, 'still'); [still.u, still.v] = spot!;
    expect(s.fits(lot, 'vent', still.u, still.v, 0)).toBe(true); expect(s.fits(lot, 'oven', still.u, still.v, 0)).toBe(false);
    s.state.hand = { item: null, furn: 'vent', n: 1 }; expect(s.place(lot, still.u, still.v, 0).ok).toBe(true);
    const vent = s.state.furn.at(-1)!; expect(onStill(s.state.furn, vent)).toBe(true); expect(s.fits(lot, 'vent', still.u, still.v, 0)).toBe(false);
    expect(s.unplace(vent.id).ok).toBe(true); expect(s.state.furn.map(f => f.kind)).toContain('still');
  });
});

describe('supplies on the racks', () => {
  it('go from the pockets all at once or a few at a time, and food stays', () => {
    const s = new Sim(9), b = s.home(), [rack] = put(s, 'shelf');
    Object.assign(s.state.bag, { dtgink: 6, seeds: 3, snacks: 2, picks: 0 });
    expect(s.storeFromPocket(b, 'dtgink', 1).ok).toBe(true); expect([b.store.dtgink, s.state.bag.dtgink]).toEqual([1, 5]);
    s.load(rack); expect([b.store.dtgink, b.store.seeds, b.store.snacks, s.state.bag.snacks]).toEqual([6, 3, 0, 2]);
    expect(s.pocketFromStore(b, 'dtgink', 1).ok).toBe(true); expect(s.state.bag.dtgink).toBe(1);
    s.state.bag.seeds = 21; expect(s.pocketFromStore(b, 'dtgink', 1).text).toBe('Your pockets are full: 24 of 24 things.');
  });
});

describe('the computer at home', () => {
  const pcs = (s: Sim) => s.state.furn.filter(f => f.kind === 'computer');
  it('is there in a new game and is given to a save that has none', () => {
    const s = new Sim(9); expect(pcs(s).map(f => f.lot)).toEqual([s.city.home]);
    const old = JSON.parse(JSON.stringify(s.snapshot())) as State; old.furn = old.furn.filter(f => f.kind !== 'computer');
    expect(pcs(new Sim(old))).toHaveLength(1); expect(pcs(new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State))).toHaveLength(1);
  });
  it('keeps the coin and anti-virus programs off until there is a use for them', () => {
    const s = new Sim(9), [pc] = pcs(s); s.advance(24 * 30);
    expect([installed(s, 'coin'), installed(s, 'virus'), s.state.x.hacking.log.length, unprotected(s).length]).toEqual([false, false, 0, 0]);
    put(s, 'rig'); s.advance(1); expect([installed(s, 'coin'), installed(s, 'virus'), unprotected(s).map(f => f.id)]).toEqual([true, true, [pc.id]]);
    s.state.furn = s.state.furn.filter(f => f.kind !== 'rig'); expect(installed(s, 'coin')).toBe(true);
  });
  it('keeps Clicks and Contracts off until their machine is bought, or the work is already there', () => {
    const s = new Sim(9), both = () => [installed(s, 'clicks'), installed(s, 'gigs')]; s.advance(48); expect(both()).toEqual([false, false]);
    s.state.online.clicks = 40; s.state.online.rep = 1; expect(both()).toEqual([true, true]);
    s.state.online.clicks = 0; s.state.online.rep = 0; s.advance(1); expect(both()).toEqual([false, false]);
    put(s, 'phonewall'); put(s, 'node'); s.advance(1); s.state.furn = s.state.furn.filter(f => f.kind === 'computer'); expect(both()).toEqual([true, true]);
  });
});
