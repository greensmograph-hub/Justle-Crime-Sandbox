import { describe, expect, it } from 'vitest';
import { Repair, STAGES } from '../src/game/handyRules';
import { brokerOf } from '../src/sim/brokers';
import {
  OWNER_PERSONAS,
  buyTool,
  completeFixJob,
  hasTool,
  ownerChat,
  ownerGate,
  ownerGift,
  ownerReferralFor,
  ownerTodayLot,
  owners,
  ownersByPersona,
  ownersOf,
  personaOf,
  referToOwner,
  repairGearMods,
  sendRepairCrew,
  takeOwnerWork,
  useOwnerBridge,
} from '../src/sim/owners';
import { wards } from '../src/sim/politics';
import { Sim } from '../src/sim/sim';
import { contact as smuggleContact } from '../src/sim/smuggling';

describe('property owners, repair mini-games & cross-networking web', () => {
  it('creates all 4 property owner archetypes linked directly to their tenant shopkeepers', () => {
    const s = new Sim(11);
    const list = ownersOf(s).list;
    expect(list.length).toBeGreaterThanOrEqual(4);
    const personas = new Set(list.map(o => personaOf(o)));
    expect(personas.has('old_money')).toBe(true);
    expect(personas.has('developer')).toBe(true);
    expect(personas.has('neighborhood')).toBe(true);
    expect(personas.has('slumlord')).toBe(true);

    const steward = ownersByPersona(s, 'neighborhood')[0];
    const p = s.state.people[steward.who];
    expect(p).toBeDefined();
    expect(steward.lots.length).toBeGreaterThanOrEqual(2);
    const linkedTenants = steward.lots.filter(lot => {
      const b = s.bizAt(lot);
      return b && b.owner >= 0 && p.links.some(l => l.id === b.owner && l.good);
    });
    expect(linkedTenants.length).toBeGreaterThan(0);

    const day1 = ownerTodayLot(s, steward);
    s.state.day++;
    const day2 = ownerTodayLot(s, steward);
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

  it('offers modest-pay high-trust fixer-upper jobs and rewards Shark Developer crew dispatch', () => {
    const s = new Sim(11);
    const dev = ownersByPersona(s, 'developer')[0], p = s.state.people[dev.who];
    expect(takeOwnerWork(s, dev).ok).toBe(true);
    const j = s.jobFrom(p)!;
    expect(['fix', 'pest']).toContain(j.kind);
    expect(j.pay).toBeLessThanOrEqual(130);

    j.kind = 'fix'; j.fault = 'ac'; j.sev = 2; j.pay = 75;
    const crew = s.state.people.find(q => q.job === 'street' && !q.crew && q.id !== p.id)!;
    crew.crew = 'operator'; crew.post = s.city.home;
    expect(sendRepairCrew(s, crew, j.id).ok).toBe(true);

    const cashBefore = s.state.dirty, relBefore = p.rel;
    let ticks = 0;
    while (owners.shift(s, crew) && ticks < 10) ticks++;
    expect(s.state.dirty).toBeGreaterThan(cashBefore);
    // Shark Developer grants +4 base + 3 crew dispatch scale bonus (scaled by persona gain bend)
    expect(p.rel).toBeGreaterThanOrEqual(relBefore + 5);
    expect(p.memory.some(m => /dispatched a crew/i.test(m.text))).toBe(true);
    expect(s.jobFrom(p)).toBeUndefined();

    // Direct hand completion also boosts tenant trust.
    const steward = ownersByPersona(s, 'neighborhood')[0];
    const sp = s.state.people[steward.who];
    const shopLot = steward.lots.find(l => (s.bizAt(l)?.owner ?? -1) >= 0)!;
    s.state.jobs.push({ id: 500, giver: sp.id, kind: 'fix', target: shopLot, item: 'parcel', n: 0, fault: 'sign', sev: 3, pay: 95, due: s.now() + 24, done: false });
    const b = s.bizAt(shopLot)!;
    const tenantBefore = s.state.people[b.owner].rel;
    expect(completeFixJob(s, s.state.jobs[s.state.jobs.length - 1], 1).ok).toBe(true);
    expect(s.state.people[b.owner].rel).toBeGreaterThanOrEqual(tenantBefore + 2);
  });

  it('enforces Block Steward anti-flash, clean-wrap, and grassroots-only politics principles', () => {
    const s = new Sim(11);
    const steward = ownersByPersona(s, 'neighborhood')[0], p = s.state.people[steward.who];
    p.rel = 25;

    // High flash blocks Block Steward
    s.state.x.needs.car = 45;
    expect(ownerGate(s, steward)).toMatch(/flash/i);
    expect(ownerChat(s, steward).ok).toBe(false);
    s.state.x.needs.car = 0;

    // High district heat blocks Block Steward
    s.state.heat[steward.district] = 30;
    expect(ownerGate(s, steward)).toMatch(/heat/i);
    s.state.heat[steward.district] = 0;

    // Dirty Fed file blocks Block Steward
    s.state.x.feds.file = 25;
    expect(ownerGate(s, steward)).toMatch(/federal/i);
    s.state.x.feds.file = 0;

    // Grassroots-only politics: refuses crooked/connected candidates, backs folksy/green
    const w = wards(s)[steward.district];
    w.field = [
      { first: 'Vic', last: 'Slick', look: 1, style: 'crooked' },
      { first: 'Mae', last: 'Good', look: 2, style: 'folksy' },
    ];
    w.polls = [50, 50];
    w.back = 0;
    expect(useOwnerBridge(s, steward, 'politics').ok).toBe(false);
    w.back = 1;
    expect(useOwnerBridge(s, steward, 'politics').ok).toBe(true);
    expect(w.polls[1]).toBeGreaterThan(50);

    // Refuses broker & counterfeit bridges
    s.state.day += 2;
    expect(useOwnerBridge(s, steward, 'broker').ok).toBe(false);
    expect(useOwnerBridge(s, steward, 'counterfeit').ok).toBe(false);
  });

  it('wires Slumlord counterfeiting & Shark Developer docks/hacker bridges + Old Money velvet rope ladder', () => {
    const s = new Sim(11);
    const slumlord = ownersByPersona(s, 'slumlord')[0];
    const dev = ownersByPersona(s, 'developer')[0];
    const oldMoney = ownersByPersona(s, 'old_money')[0];

    // 1. Cut-Rate Slumlord -> Wholesale counterfeiting chain + paperjam Forgers
    s.state.people[slumlord.who].rel = 25;
    const cf = useOwnerBridge(s, slumlord, 'counterfeit');
    expect(cf.ok).toBe(true);
    expect(s.state.x.wholesale.voucher).toBe(slumlord.who);
    s.state.day += 2;
    expect(useOwnerBridge(s, slumlord, 'hustle').ok).toBe(true);

    // 2. Shark Developer -> Longshoremen's Hall vouch + Black-Hat Hacker Broker
    s.state.people[dev.who].rel = 25;
    const docks = useOwnerBridge(s, dev, 'docks');
    expect(docks.ok).toBe(true);
    expect(s.state.x.hall.vouched).toBe(true);
    s.state.day += 2;
    const hack = useOwnerBridge(s, dev, 'hustle');
    expect(hack.ok).toBe(true);
    expect(s.state.x.brokers.hacker.known).toBe(true);

    // 3. Old Money is locked behind the velvet rope until vouched or self-made
    expect(ownerGate(s, oldMoney)).toMatch(/introduction/i);
    expect(ownerChat(s, oldMoney).ok).toBe(false);

    // Shark Developer introduces player to Old Money (requires $5k clean bank)
    s.state.day += 2;
    s.state.bank = 6000;
    const intro = useOwnerBridge(s, dev, 'old_money_intro');
    expect(intro.ok).toBe(true);
    expect(oldMoney.vouched).toBe(true);
    expect(ownerGate(s, oldMoney)).toBeNull();

    // Old Money unlocks Tier 3 Broker & grants direct Council Influence
    s.state.people[oldMoney.who].rel = 25;
    s.state.day += 2;
    expect(useOwnerBridge(s, oldMoney, 'broker').ok).toBe(true);
    expect(brokerOf(s, 3)?.known).toBe(true);
    s.state.day += 2;
    const infBefore = s.state.x.politics.influence;
    expect(useOwnerBridge(s, oldMoney, 'politics').ok).toBe(true);
    expect(s.state.x.politics.influence).toBe(infBefore + 4);

    // 4. Inbound referral from Dockmaster -> Shark Developer
    const dock = smuggleContact(s, 'sea');
    const refSpec = ownerReferralFor(s, dock);
    expect(refSpec).not.toBeNull();
    dock.rel = 15;
    expect(referToOwner(s, dock).ok).toBe(true);

    // Tailored chat and gift work with personality flavor
    s.state.dirty = 500;
    s.state.day += 1;
    expect(ownerChat(s, slumlord).ok).toBe(true);
    expect(ownerGift(s, slumlord).ok).toBe(true);
    expect(OWNER_PERSONAS[personaOf(slumlord)].label).toBe('Cut-rate slumlord');
  });
});
