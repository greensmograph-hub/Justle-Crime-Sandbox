import { describe, expect, it } from 'vitest';
import { Repair, STAGES } from '../src/game/handyRules';
import {
  BRIDGE_TRUST,
  OWNER_PERSONAS,
  buyTool,
  completeFixJob,
  hasTool,
  ownerChat,
  ownerGift,
  ownerTodayLot,
  owners,
  ownersOf,
  personaOf,
  repairGearMods,
  sendRepairCrew,
  takeOwnerWork,
  useOwnerBridge,
} from '../src/sim/owners';
import { Sim } from '../src/sim/sim';

describe('property owners, repair mini-games & handyman gear', () => {
  it('creates property owners per district linked directly to their tenant shopkeepers', () => {
    const s = new Sim(11);
    const list = ownersOf(s).list;
    expect(list.length).toBeGreaterThanOrEqual(2);
    const first = list[0], p = s.state.people[first.who];
    expect(p).toBeDefined();
    expect(first.lots.length).toBeGreaterThanOrEqual(2);
    // Direct social links to tenants in their holdings.
    const linkedTenants = first.lots.filter(lot => {
      const b = s.bizAt(lot);
      return b && b.owner >= 0 && p.links.some(l => l.id === b.owner && l.good);
    });
    expect(linkedTenants.length).toBeGreaterThan(0);

    // Rotates building lot across days.
    const day1 = ownerTodayLot(s, first);
    s.state.day++;
    const day2 = ownerTodayLot(s, first);
    expect(day2).not.toBe(day1);
  });

  it('supports 3 new repair mini-games (sign, ac, cooler), severity scaling, and tool gear buffs', () => {
    expect(STAGES.sign).toEqual(['pull', 'wires', 'pilot']);
    expect(STAGES.ac).toEqual(['screws', 'crank', 'pressure']);
    expect(STAGES.cooler).toEqual(['wires', 'valves', 'pilot']);

    const easy = new Repair('sign', 42, 1, { severity: 1 });
    const hard = new Repair('sign', 42, 1, { severity: 3 });
    expect(hard.maxSlips).toBeLessThan(easy.maxSlips);

    const s = new Sim(11);
    s.state.dirty = 1000;
    const before = repairGearMods(s, 'sign', 3);
    expect(before.steadyBonus).toBe(0);
    expect(buyTool(s, 'toolbelt').ok).toBe(true);
    expect(buyTool(s, 'multimeter').ok).toBe(true);
    expect(hasTool(s, 'toolbelt')).toBe(true);
    const after = repairGearMods(s, 'sign', 3);
    expect(after.steadyBonus).toBeGreaterThanOrEqual(0.35);
    expect(after.mods.extraSlips).toBe(1);
    expect(after.mods.safeWires).toBe(true);
  });

  it('offers modest-pay high-trust fixer-upper jobs and allows crew dispatch', () => {
    const s = new Sim(11);
    const o = ownersOf(s).list[0], p = s.state.people[o.who];
    expect(takeOwnerWork(s, o).ok).toBe(true);
    const j = s.jobFrom(p)!;
    expect(['fix', 'pest']).toContain(j.kind);
    expect(j.pay).toBeLessThanOrEqual(130);

    // Ensure a fix job can be completed by hand for trust + modest pay, or dispatched to crew.
    j.kind = 'fix'; j.fault = 'ac'; j.sev = 2; j.pay = 75;
    const crew = s.state.people.find(q => q.job === 'street' && !q.crew && q.id !== p.id)!;
    crew.crew = 'operator'; crew.post = s.city.home;
    expect(sendRepairCrew(s, crew, j.id).ok).toBe(true);

    const cashBefore = s.state.dirty, relBefore = p.rel;
    let ticks = 0;
    while (owners.shift(s, crew) && ticks < 10) ticks++;
    expect(s.state.dirty).toBeGreaterThan(cashBefore);
    expect(p.rel).toBeGreaterThan(relBefore);
    expect(s.jobFrom(p)).toBeUndefined();

    // Direct hand completion also boosts tenant trust.
    s.state.jobs.push({ id: 500, giver: p.id, kind: 'fix', target: o.lots[0], item: 'parcel', n: 0, fault: 'sign', sev: 3, pay: 95, due: s.now() + 24, done: false });
    const b = s.bizAt(o.lots[0]);
    const tenantBefore = b && b.owner >= 0 ? s.state.people[b.owner].rel : 0;
    expect(completeFixJob(s, s.state.jobs[s.state.jobs.length - 1], 1).ok).toBe(true);
    if (b && b.owner >= 0) expect(s.state.people[b.owner].rel).toBeGreaterThanOrEqual(tenantBefore + 2);
  });

  it('unlocks all 5 discreet high-tier bridges and respects personality refusals, gifts, and dialogue', () => {
    const s = new Sim(11);
    const o = ownersOf(s).list[0], p = s.state.people[o.who];
    o.persona = 'developer';

    expect(useOwnerBridge(s, o, 'property').ok).toBe(false);
    p.rel = BRIDGE_TRUST.backchannel + 10;

    for (const kind of ['property', 'hotel', 'politics', 'broker', 'backchannel'] as const) {
      s.state.day += 2;
      const r = useOwnerBridge(s, o, kind);
      expect(r.ok, kind).toBe(true);
    }

    // Slumlord refuses hotel intros on principle, while Block Steward refuses broker intros.
    o.persona = 'slumlord';
    s.state.day += 5;
    expect(useOwnerBridge(s, o, 'hotel').ok).toBe(false);

    o.persona = 'neighborhood';
    s.state.day += 5;
    expect(useOwnerBridge(s, o, 'broker').ok).toBe(false);

    // Tailored chat and gift work with personality flavor.
    s.state.dirty = 500;
    s.state.day += 1;
    expect(ownerChat(s, o).ok).toBe(true);
    expect(ownerGift(s, o).ok).toBe(true);
    expect(OWNER_PERSONAS[personaOf(o)].label).toBe('Block steward');
  });
});
