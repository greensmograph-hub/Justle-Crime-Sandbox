import { describe, expect, it } from 'vitest';
import { payHandler } from '../src/sim/airport';
import { payDues } from '../src/sim/county';
import { buyer as hallBuyer } from '../src/sim/hall';
import { ownersByPersona } from '../src/sim/owners';
import {
  countyChat,
  countyGift,
  countyIntel,
  countyReferOwner,
  countyRepOf,
  hallChat,
  hallGift,
  hallIntel,
  handlerChat,
  handlerFee,
  handlerGift,
  handlerIntel,
  socialweb,
  storageChat,
  storageGift,
  storageIntel,
  webOf,
  wholesaleChat,
  wholesaleGift,
  wholesaleIntel,
} from '../src/sim/socialweb';
import { keeperOf as storageKeeper } from '../src/sim/storage';
import { keeperOf as wholesaleKeeper } from '../src/sim/wholesale';
import { Sim } from '../src/sim/sim';

describe('0.91.4 specialist social depth, network buffs & cross-web ripple debuffs', () => {
  it('adds social trust, gifts, and signature intel to Storage Keeper, Wholesalers & Hall Steward', () => {
    const s = new Sim(11);
    s.state.dirty = 2000;

    // 1. Storage Keeper: earn trust organically toward auction hints
    const sk = storageKeeper(s);
    const skBefore = sk.rel;
    expect(storageChat(s).ok).toBe(true);
    expect(storageGift(s).ok).toBe(true);
    expect(sk.rel).toBeGreaterThan(skBefore);
    sk.rel = 15;
    expect(storageIntel(s).ok).toBe(true);

    // 2. Wholesaler Keeper: chat, gift, intel, and Preferred Account (-8% crate cost at 14+ trust)
    const wk = wholesaleKeeper(s, 0);
    expect(wholesaleChat(s, 0).ok).toBe(true);
    expect(wholesaleGift(s, 0).ok).toBe(true);
    wk.rel = 15;
    expect(wholesaleIntel(s, 0).ok).toBe(true);
    expect(socialweb.bend!(s, 'cost', wk)).toBeCloseTo(0.92);

    // 3. Longshoremen's Hall Steward: requires vouch, then chat/gift/intel + Union Standing buff
    expect(hallChat(s).ok).toBe(false);
    s.state.x.hall.vouched = true;
    const hb = hallBuyer(s);
    expect(hallChat(s).ok).toBe(true);
    expect(hallGift(s).ok).toBe(true);
    hb.rel = 18;
    expect(hallIntel(s).ok).toBe(true);
    expect(socialweb.bend!(s, 'price', hb)).toBeCloseTo(1.06);
    expect(socialweb.bend!(s, 'cost', hb)).toBeCloseTo(0.9);
  });

  it('adds social progression, intel, and referrals to County Outfits & Airport Baggage Handler', () => {
    const s = new Sim(11);
    s.state.dirty = 2000;

    // County Bootlegging Family -> standing, intel, and velvet-rope Old Money referral
    expect(payDues(s, 'family').ok).toBe(true);
    expect(countyChat(s, 'family').ok).toBe(true);
    expect(countyGift(s, 'family').ok).toBe(true);
    expect(countyRepOf(s, 'family')).toBe(10);
    expect(countyIntel(s, 'family').ok).toBe(true);
    webOf(s).countyRep.family = 18;
    expect(countyReferOwner(s, 'family').ok).toBe(true);
    expect(ownersByPersona(s, 'old_money')[0].vouched).toBe(true);

    // Airport Baggage Handler -> Cleared Ramp fee reduction ($80 -> $40 at 15+ -> $0 at 25+)
    expect(handlerFee(s)).toBe(80);
    expect(handlerChat(s).ok).toBe(true);
    expect(handlerGift(s).ok).toBe(true);
    expect(handlerIntel(s).ok).toBe(true);
    webOf(s).handlerTrust = 16;
    expect(handlerFee(s)).toBe(40);
    webOf(s).handlerTrust = 26;
    expect(handlerFee(s)).toBe(0);
    const cashBefore = s.state.dirty;
    expect(payHandler(s).ok).toBe(true);
    expect(s.state.dirty).toBe(cashBefore);
  });

  it('applies passive network buffs (Block Watch, Old Money Credit, Contractor Rep) & ripple debuffs', () => {
    const s = new Sim(11);

    // Contractor Rep (+10% trust gain at 5+ jobs)
    s.state.stats.jobs = 5;
    const civ = s.state.people.find(p => !p.crew)!;
    expect(socialweb.bend!(s, 'gain', civ)).toBeCloseTo(1.1);

    // Old Money Credit (+25% deposit cap at 20+ met trust)
    const om = ownersByPersona(s, 'old_money')[0];
    s.state.people[om.who].met = true;
    s.state.people[om.who].rel = 22;
    expect(socialweb.bend!(s, 'deposit', undefined)).toBeCloseTo(1.25);

    // Block Watch (-4 overnight heat cooling in Block Steward's district while clean)
    const st = ownersByPersona(s, 'neighborhood')[0];
    s.state.people[st.who].met = true;
    s.state.people[st.who].rel = 22;
    s.state.heat[st.district] = 15;
    socialweb.day!(s);
    expect(s.state.heat[st.district]).toBe(11);

    // Ripple Debuff: Supper Club Gossip (missed Glint Salt debt hurts Old Money trust)
    const omBefore = s.state.people[om.who].rel;
    s.state.x.cartel.sparkle.debt = { amount: 1000, by: s.now() - 10, missed: 1 };
    socialweb.day!(s);
    expect(s.state.people[om.who].rel).toBeLessThan(omBefore);
  });
});
