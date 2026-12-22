/** Each computer's own slots, sitting down at one, break-ins and anti-virus. */
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { SLOTS_PER_COMPUTER, type FurnKind } from '../src/sim/data';
import { HACK, breakIn, installAntivirus, unprotected } from '../src/sim/hacking';
import { lacking, slotsUsed, wiring } from '../src/sim/hardware';
import { Sim, type Furn, type State } from '../src/sim/sim';
import { computerView, type App } from '../src/ui/computer';
import { street } from './street';

const put = (s: Sim, kind: FurnKind, n = 1): Furn[] => Array.from({ length: n }, () => { const f: Furn = { id: s.state.nextId++, kind, lot: s.home().lot, u: 0, v: 0, rot: 0, load: {}, left: 0, done: 0 }; s.state.furn.push(f); return f; });
const at = { x: 0, y: 0, z: 0 };

describe('computer slots', () => {
  it('are each computer\'s own, so a bigger operation needs more computers', () => {
    const s = new Sim(3), [a] = put(s, 'computer'), rigs = put(s, 'rig', 3), [wall] = put(s, 'phonewall');
    expect(slotsUsed(s, a.id)).toBe(9); expect(wiring(s).on.has(wall.id)).toBe(false); expect(lacking(s, wall)).toContain('another computer');
    const [b] = put(s, 'computer'); expect(wiring(s).host.get(wall.id)).toBe(b.id); expect(rigs.every(f => wiring(s).host.get(f.id) === a.id)).toBe(true);
    expect(slotsUsed(s, a.id)).toBeLessThanOrEqual(SLOTS_PER_COMPUTER); expect(slotsUsed(s, b.id)).toBe(4);
  });
  it('count render nodes too, beside the rack and drives', () => {
    const s = new Sim(3); put(s, 'netrack', 2); put(s, 'drives', 2); put(s, 'node', 5); expect(wiring(s).on.size).toBe(0);
    put(s, 'computer'); expect(wiring(s).on.size).toBe(4); put(s, 'computer'); expect(wiring(s).on.size).toBe(5);
  });
});

describe('break-ins', () => {
  const loaded = () => { const s = new Sim(9); s.state.online.coins = 10; s.state.online.clicks = 500; return s; };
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
    const s = new Sim(9), [pc] = put(s, 'computer'); expect(breakIn(s, pc, new Rng(1))).toBeNull(); expect(s.state.x.hacking.log).toHaveLength(0);
  });
  it('happen to unprotected computers over time, each rolling its own', () => {
    const hits = (n: number, av = false) => { const s = loaded(); put(s, 'computer', n).forEach(f => { if (av) f.av = true; }); let k = 0; for (let d = 0; d < 60; d++) { s.state.online.coins = 10; s.state.x.hacking.log = []; s.advance(24); k += s.state.x.hacking.log.length; } return k; };
    const one = hits(1), five = hits(5); expect(one).toBeGreaterThan(0); expect(five).toBeGreaterThan(one * 2); expect(hits(5, true)).toBe(0);
  });
  it('are stopped by anti-virus, bought for one computer at a time', () => {
    const s = new Sim(9), [a, b] = put(s, 'computer', 2); s.state.bank = 100; s.state.dirty = 100;
    expect(installAntivirus(s, a.id).ok).toBe(true); expect(s.state.bank).toBe(0); expect(s.state.dirty).toBe(200 - HACK.antivirus);
    expect(unprotected(s).map(f => f.id)).toEqual([b.id]); expect(installAntivirus(s, a.id).ok).toBe(false); expect(installAntivirus(s, b.id).ok).toBe(false);
  });
  it('leaves the anti-virus on a computer that is boxed, carried and put down again', () => {
    const s = new Sim(9), [pc] = put(s, 'computer'); pc.av = true;
    expect(s.unplace(pc.id).ok).toBe(true); const c = s.drop(at)!; expect(c.av).toBe(true); expect(s.pickUp(c.id).ok).toBe(true);
    const back = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State); expect(back.state.hand!.av).toBe(true);
  });
  it('fills in an older save', () => {
    const s = new Sim(3), old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x as unknown as Record<string, unknown>).hacking;
    expect(new Sim(old).state.x.hacking.log).toEqual([]);
  });
});

describe('the desktop', () => {
  it('draws every app, and clears the alert once it is read', () => {
    const g = street(0), s = g.sim, [pc] = put(s, 'computer'); put(s, 'rig'); s.state.online.coins = 3; breakIn(s, pc, new Rng(2));
    for (const app of ['coin', 'clicks', 'gigs', 'machines', 'virus'] as App[]) { const v = computerView(g, pc.id, { app }); expect(v.skin).toBe('pc'); expect(v.tabs).toHaveLength(5); expect(v.rows.length).toBeGreaterThan(1); }
    const v = computerView(g, pc.id, { app: 'virus' }), okay = v.rows.find(r => 'label' in r && r.label === 'OK') as { run: () => void }; okay.run(); expect(s.state.x.hacking.unseen[pc.id]).toBeUndefined();
    expect(computerView(g, -1, { app: 'coin' }).title).toBe('No signal');
  });
});
