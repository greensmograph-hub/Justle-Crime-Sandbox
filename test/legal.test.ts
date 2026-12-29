import { describe, expect, it } from 'vitest';
import { brokerOf } from '../src/sim/brokers';
import { arrest, inJail } from '../src/sim/crew';
import { sleuths } from '../src/sim/detective';
import { contactOf as financeContact, signRetainer } from '../src/sim/finance';
import {
  bailOutCrew,
  dropLegalRetainer,
  fileFedMotion,
  lawyerBridge,
  lawyerChat,
  lawyerContact,
  lawyerGate,
  lawyerGift,
  lawyerPerson,
  legal,
  legalReferralFor,
  legalRetainerActive,
  referToLawyer,
  signLegalRetainer,
  suppressDetectives,
} from '../src/sim/legal';
import { ownerGate, ownersByPersona } from '../src/sim/owners';
import { Sim } from '../src/sim/sim';

describe('0.91.1 legal specialists: Strip-Mall (entry), White-Shoe (clean) & Mob Defense Attorney (dirty)', () => {
  it('spawns all 3 lawyers hidden behind fog of war until met/triggered, with Strip-Mall approachable immediately', () => {
    const s = new Sim(11);
    const strip = lawyerContact(s, 'strip_mall')!;
    const clean = lawyerContact(s, 'white_shoe')!;
    const mob = lawyerContact(s, 'mob')!;
    expect(strip.known).toBe(false);
    expect(clean.known).toBe(false);
    expect(mob.known).toBe(false);

    expect(lawyerGate(s, 'strip_mall')).toBeNull();
    expect(lawyerGate(s, 'white_shoe')).toMatch(/referral/i);
    expect(lawyerGate(s, 'mob')).toMatch(/introduction/i);

    // First arrest notifies and reveals Strip-Mall lawyer on the People page
    const bustMsg = legal.busted!(s);
    expect(bustMsg).toMatch(/Strip-mall criminal lawyer/i);
    expect(strip.known).toBe(true);

    // Strip-Mall lawyer can refer up the ladder at 14+ trust
    lawyerPerson(s, 'strip_mall')!.rel = 15;
    expect(lawyerBridge(s, 'strip_mall', 'clean').ok).toBe(true);
    expect(clean.known).toBe(true);
    s.state.day += 5;
    expect(lawyerBridge(s, 'strip_mall', 'dirty').ok).toBe(true);
    expect(mob.known).toBe(true);
  });

  it('supports Federal motions, warrant dismissals, crew bailouts, and detective suppression', () => {
    const s = new Sim(11);
    lawyerContact(s, 'white_shoe')!.known = true;
    lawyerContact(s, 'mob')!.known = true;

    // White-Shoe: clean bank only, strong warrant dismissal (-38)
    s.state.x.feds.file = 80;
    s.state.x.feds.indicted = true;
    s.state.bank = 10000;
    expect(fileFedMotion(s, 'white_shoe').ok).toBe(true);
    expect(s.state.x.feds.indicted).toBe(false);
    expect(s.state.x.feds.file).toBe(42);
    // White-Shoe refuses detective suppression
    expect(suppressDetectives(s, 'white_shoe').ok).toBe(false);

    // Mob Defense Attorney: suppresses detectives (-25 lean, wipes thefts) in cash
    s.state.dirty = 5000;
    const det = sleuths(s)[0];
    det.lean = 40;
    s.state.x.detective.thefts.push({ lot: s.city.home, cash: 500, at: s.now() });
    expect(suppressDetectives(s, 'mob').ok).toBe(true);
    expect(det.lean).toBe(15);
    expect(s.state.x.detective.thefts.length).toBe(0);

    // Crew bailout / acquittal
    const m = s.state.people.find(q => q.job === 'street' && !q.crew)!;
    m.crew = 'runner'; m.post = s.city.home;
    arrest(s, m);
    expect(inJail(s, m)).toBe(true);
    expect(bailOutCrew(s, 'mob', m.id).ok).toBe(true);
    expect(inJail(s, m)).toBe(false);
  });

  it('enforces Clean vs Dirty retainer rivalry across lawyers, Private Banker, and Block Stewards', () => {
    const s = new Sim(11);
    lawyerContact(s, 'white_shoe')!.known = true;
    lawyerContact(s, 'mob')!.known = true;
    financeContact(s, 'banker')!.known = true;
    s.state.dirty = 3000;
    s.state.bank = 5000;

    // Mob Consigliere retainer -> -25% fines, -20% bribes, -35% rat odds
    expect(signLegalRetainer(s, 'mob').ok).toBe(true);
    expect(legalRetainerActive(s, 'mob')).toBe(true);
    expect(legal.bend!(s, 'fine', undefined, undefined)).toBeCloseTo(0.75);
    expect(legal.bend!(s, 'bribe', undefined, undefined)).toBeCloseTo(0.8);
    expect(legal.bend!(s, 'rat', undefined, undefined)).toBeCloseTo(0.65);

    // Clashes with White-Shoe, Private Banker, and Block Steward!
    expect(lawyerGate(s, 'white_shoe')).toMatch(/conflict of interest/i);
    expect(signRetainer(s, 'banker').ok).toBe(false);
    const steward = ownersByPersona(s, 'neighborhood')[0];
    expect(ownerGate(s, steward)).toMatch(/consigliere/i);

    // Drop Mob retainer -> White-Shoe Legal Shield works (-30% fines)
    expect(dropLegalRetainer(s, 'mob').ok).toBe(true);
    expect(lawyerGate(s, 'white_shoe')).toBeNull();
    expect(signLegalRetainer(s, 'white_shoe').ok).toBe(true);
    expect(legal.bend!(s, 'fine', undefined, undefined)).toBeCloseTo(0.7);
  });

  it('wires outbound web bridges and inbound referrals from Property Owners', () => {
    const s = new Sim(11);
    // Inbound: Block Steward -> White-Shoe; Slumlord -> Mob
    const steward = ownersByPersona(s, 'neighborhood')[0];
    const sp = s.state.people[steward.who];
    sp.rel = 15;
    expect(legalReferralFor(s, sp)?.role).toBe('white_shoe');
    expect(referToLawyer(s, sp).ok).toBe(true);

    const slumlord = ownersByPersona(s, 'slumlord')[0];
    const slp = s.state.people[slumlord.who];
    slp.rel = 15;
    expect(legalReferralFor(s, slp)?.role).toBe('mob');
    expect(referToLawyer(s, slp).ok).toBe(true);

    // Outbound: White-Shoe -> Old Money velvet rope + Council Influence
    lawyerPerson(s, 'white_shoe')!.rel = 18;
    const infBefore = s.state.x.politics.influence;
    expect(lawyerBridge(s, 'white_shoe').ok).toBe(true);
    expect(ownersByPersona(s, 'old_money')[0].vouched).toBe(true);
    expect(s.state.x.politics.influence).toBe(infBefore + 3);

    // Outbound: Mob -> Crooked Accountant + Tier 2 Broker
    lawyerPerson(s, 'mob')!.rel = 18;
    expect(lawyerBridge(s, 'mob').ok).toBe(true);
    expect(financeContact(s, 'accountant')?.known).toBe(true);
    expect(brokerOf(s, 2)?.known).toBe(true);

    // Social chat & gift
    s.state.dirty = 1000;
    expect(lawyerChat(s, 'strip_mall').ok).toBe(true);
    expect(lawyerGift(s, 'strip_mall').ok).toBe(true);
  });
});
