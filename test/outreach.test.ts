import { describe, expect, it } from 'vitest';
import { GANGS } from '../src/sim/data';
import { OUTREACH, agree, feelerOf, found, listener, lookInto, mate, sendAhead, springTrap, takeAlong, turnDown } from '../src/sim/outreach';
import { outfitOf } from '../src/sim/rivals';
import { Sim, type State } from '../src/sim/sim';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { street } from './street';

/** A player with a guard out front, and a boss of the first gang who wants something. */
function asked(hostility = 20) {
  const s = new Sim(1), p = s.state.people.find(q => !q.crew && q.job === 'street')!; s.state.dirty = 5000; s.assign(p, 'guard', s.city.home); s.state.hostility[1] = hostility;
  outfitOf(s, 1).wants = { kind: 'turf', against: 0, until: s.now() + 72 }; for (let i = 0; i < 30 && !feelerOf(s, 1); i++) { s.state.hostility[1] = hostility; s.advance(1); }
  s.state.hostility[1] = hostility; return { s, p, f: feelerOf(s, 1)! };
}
describe('word from a gang', () => {
  it('reaches the player through one of their own people, and only if there is one', () => {
    const { s, p, f } = asked(); expect(f.by).toBe(p.id); expect(outfitOf(s, 1).wants).toBeNull();
    const alone = new Sim(1); outfitOf(alone, 1).wants = { kind: 'turf', against: 0, until: alone.now() + 72 }; alone.advance(24); expect(listener(alone)).toBeUndefined(); expect(alone.state.x.outreach.feelers).toEqual([]); expect(outfitOf(alone, 1).wants).not.toBeNull();
  });
  it('can be looked into first, and then agreed to', () => {
    const { s, f } = asked(); expect(lookInto(s, 1).ok).toBe(true); expect(lookInto(s, 1).ok).toBe(false); s.advance(OUTREACH.ask + 1); expect(f.known).toBe(true); expect(found(s, f)).toContain('mean to talk');
    expect(agree(s, 1).ok).toBe(true); expect(s.state.x.rivals.talk!.theirs!.kind).toBe('turf'); expect(feelerOf(s, 1)).toBeUndefined(); expect(springTrap(s)).toBe('talk');
  });
  it('may be a setup, which somebody at your shoulder or a present can head off', () => {
    for (const how of ['alone', 'along', 'gift'] as const) {
      const { s, p, f } = asked(OUTREACH.trapAt + 5); f.trap = true; expect(found(s, f)).toContain('setup');
      if (how === 'along') takeAlong(s, 1); if (how === 'gift') expect(sendAhead(s, 1).ok).toBe(true);
      expect(agree(s, 1).ok).toBe(true); if (how === 'along') expect(mate(s)).toBe(p);
      expect(springTrap(s)).toBe(how === 'alone' ? 'ambush' : how === 'along' ? 'deterred' : 'talk'); expect(!!s.state.x.rivals.talk).toBe(how !== 'alone'); expect(springTrap(s)).toBe('talk');
    }
  });
  it('costs something to turn down, or to leave unanswered', () => {
    const a = asked(); expect(turnDown(a.s, 1).ok).toBe(true); expect(a.s.state.hostility[1]).toBe(20 + OUTREACH.snub); expect(feelerOf(a.s, 1)).toBeUndefined();
    const b = asked(); b.s.advance(OUTREACH.wait + 2); expect(feelerOf(b.s, 1)).toBeUndefined();
  });
  it('comes on its own now and then to somebody who holds corners, and survives saving', () => {
    const { s } = asked(); turnDown(s, 1); let seen = 0; s.corners = () => 5;
    for (let d = 0; d < 40; d++) { for (const g of GANGS) s.state.hostility[g] = 20; s.advance(24); seen += s.state.x.outreach.feelers.length; } expect(seen).toBeGreaterThan(0);
    const q = asked(); expect(new Sim(JSON.parse(JSON.stringify(q.s.snapshot())) as State).state.x.outreach).toEqual(q.s.state.x.outreach);
  });
  it('ends in a fight at the table for somebody who walks into it alone, and not with their guard', () => {
    const go = CHECKS.find(c => c.id === 'gang-feeler')!.go!, still = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
    for (const along of [false, true]) {
      const g = street(0, tourSim(go)); setScene(g, go); if (along) takeAlong(g.sim, 1); expect(agree(g.sim, 1).ok).toBe(true);
      const t = g.sim.state.x.rivals.talk!; t.at = g.sim.now(); Object.assign(g.player, { x: t.x + 8, z: t.z });
      for (let i = 0; i < 90 && !g.crowd.list.some(a => a.kept === 'talk'); i++) g.update(1 / 30, still);
      const boss = g.crowd.list.find(a => a.kept === 'talk' && a.role === 'boss')!; expect(boss).toBeDefined(); expect(g.crowd.list.some(a => a.kept === 'talk' && a.kind === 'guard')).toBe(along);
      boss.use!(); g.update(1 / 30, still); expect(g.crowd.list.some(a => a.gang === 1 && a.mode === 'fight')).toBe(!along); expect(!!g.sim.state.x.rivals.talk).toBe(along);
    }
  });
});
