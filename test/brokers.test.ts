import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { BROKER_CONF, HACKER_CONF, brokerName, brokerOf, brokerPlace, brokerReady, brokers, buyAtmBypass, buyBossSecret, buyCityHeat, buyCyberShield, buyDigitalScrub, buyDistrictHeat, buyFedLeak, buyForeclosure, buyRivalRacks, foreclosureOf, hackerOf, hackerReady, killBroker, knowsFeds, knowsPolls, payBuyIn, payHackerBuyIn, vouchTier2, vouchTier3 } from '../src/sim/brokers';
import { tripAlarm } from '../src/sim/atm';
import { hackRisk } from '../src/sim/hacking';
import { GANGS } from '../src/sim/data';
import { gangFedFile } from '../src/sim/feds';
import { secretOf } from '../src/sim/leverage';
import { me } from '../src/sim/needs';
import { outfitOf } from '../src/sim/rivals';
import { knowsHeat } from '../src/sim/unlocks';

describe('3-tier information brokers', () => {
  it('spawns 3 tiers with distinct hours, cooldowns, retainers, and Flash gate on Tier 3', () => {
    const sim = new Sim(11);
    const t1 = brokerOf(sim, 1)!, t2 = brokerOf(sim, 2)!, t3 = brokerOf(sim, 3)!;
    expect(t1).toBeTruthy(); expect(t2).toBeTruthy(); expect(t3).toBeTruthy();
    expect(t1.paid).toBe(true); expect(t2.paid).toBe(false); expect(t3.paid).toBe(false);

    // Tier 1 daytime diner vs nighttime bar vs off-hours
    sim.state.hour = 11; expect(brokerPlace(sim, t1)).toBe(t1.lot);
    sim.state.hour = 16; expect(brokerPlace(sim, t1)).toBe(-1);
    sim.state.hour = 22; expect(brokerPlace(sim, t1)).toBe(t1.nightLot >= 0 ? t1.nightLot : -1);

    // Tier 1 deal triggers 2-day cooldown and reveals district heat
    sim.state.dirty = 5000;
    const homeD = sim.district(sim.owned()[0].lot);
    t1.known = true;
    const r1 = buyDistrictHeat(sim, homeD);
    expect(r1.ok).toBe(true);
    expect(brokerReady(sim, t1)).toContain('2 days');
    expect(buyDistrictHeat(sim, homeD).ok).toBe(false);

    // Advance past cooldown, do 2nd deal, unlock Tier 2
    sim.state.day += BROKER_CONF[1].cooldown;
    expect(buyDistrictHeat(sim, homeD).ok).toBe(true);
    sim.state.day += BROKER_CONF[1].cooldown;
    expect(vouchTier2(sim).ok).toBe(true);
    expect(t2.known).toBe(true);

    // Tier 2 requires $1,500 cash retainer, then sells rival racks & foreclosure discount
    expect(brokerReady(sim, t2)).toContain('retainer');
    expect(payBuyIn(sim, 2).ok).toBe(true);
    const racks = buyRivalRacks(sim);
    expect(racks.ok).toBe(true);
    expect(GANGS.some(g => outfitOf(sim, g).found)).toBe(true);
    expect(brokerReady(sim, t2)).toContain('4 days');

    sim.state.day += BROKER_CONF[2].cooldown;
    const fore = buyForeclosure(sim, false);
    expect(fore.ok).toBe(true);
    const discLot = Number(Object.keys(sim.state.x.brokers.deals)[0]);
    expect(foreclosureOf(sim, discLot)?.off).toBe(0.25);

    sim.state.day += BROKER_CONF[2].cooldown;
    expect(vouchTier3(sim).ok).toBe(true);
    expect(t3.known).toBe(true);

    // Tier 3 requires Flash >= 45 and $10,000 bank money
    me(sim).car = 0;
    expect(payBuyIn(sim, 3).ok).toBe(false);
    me(sim).car = 55;
    sim.state.bank = 2000;
    expect(payBuyIn(sim, 3).ok).toBe(false);
    sim.state.bank = 15000;
    expect(payBuyIn(sim, 3).ok).toBe(true);
    expect(sim.state.bank).toBe(5000);
  });

  it('enforces fog of war on feds and ward polls until Tier 2/3 intel is bought', () => {
    const sim = new Sim(13);
    const t2 = brokerOf(sim, 2)!, t3 = brokerOf(sim, 3)!;
    const homeD = sim.district(sim.owned()[0].lot);
    const remoteD = sim.city.districts.find(d => d.id !== homeD && !sim.owned().some(b => sim.district(b.lot) === d.id))!;

    expect(knowsFeds(sim)).toBe(false);
    expect(knowsPolls(sim, remoteD.id)).toBe(false);

    // Tier 2 citywide heat reveals all districts
    t2.known = true; t2.paid = true; sim.state.dirty = 20000;
    expect(buyCityHeat(sim).ok).toBe(true);
    expect(knowsHeat(sim, remoteD.id, homeD)).toBe(true);

    // Tier 3 federal leak reveals player + rival gang federal files
    t3.known = true; t3.paid = true; me(sim).car = 60;
    sim.state.x.feds.gangFiles = { [GANGS[0]]: 62 };
    expect(gangFedFile(sim, GANGS[0])).toBe(62);
    const leak = buyFedLeak(sim);
    expect(leak.ok).toBe(true);
    expect(leak.text).toContain(sim.factionName(GANGS[0]));
    expect(knowsFeds(sim)).toBe(true);

    // Tier 3 boss secret works after 5-day cooldown
    sim.state.day += BROKER_CONF[3].cooldown;
    const sec = buyBossSecret(sim);
    expect(sec.ok).toBe(true);
    expect(GANGS.some(g => !!secretOf(sim, g))).toBe(true);
  });

  it('enforces 15/30/60-day resets, sours other brokers, and replaces killed brokers cleanly', () => {
    const sim = new Sim(17);
    const t1 = brokerOf(sim, 1)!, t2 = brokerOf(sim, 2)!, t3 = brokerOf(sim, 3)!;
    const oldT3Name = brokerName(t3);
    t3.known = true; t3.paid = true; t3.deals = 3;
    const startDay = sim.state.day;

    const msg = killBroker(sim, 3);
    expect(msg).toContain('60 days');
    expect(t3.deadUntil).toBe(startDay + 60);
    expect(t3.paid).toBe(false);
    expect(t3.deals).toBe(0);
    expect(brokerPlace(sim, t3)).toBe(-1);
    expect(t1.sourUntil).toBe(startDay + 7);
    expect(t2.sourUntil).toBe(startDay + 7);
    expect(sim.state.x.feds.file).toBeGreaterThanOrEqual(18);

    // Check Tier 1 and Tier 2 reset baselines
    expect(BROKER_CONF[1].resetDays).toBe(15);
    expect(BROKER_CONF[2].resetDays).toBe(30);
    expect(BROKER_CONF[3].resetDays).toBe(60);

    // After 60 days, a fresh Tier 3 broker replaces them
    sim.state.day = startDay + 60;
    brokers.day!(sim);
    expect(t3.deadUntil).toBeUndefined();
    expect(brokerName(t3)).not.toBe(oldT3Name);
    expect(t3.known).toBe(false);
    expect(t3.paid).toBe(false);
  });

  it('supports the 4th computer-only black-hat hacker broker paid in crypto coins', () => {
    const sim = new Sim(21);
    const h = hackerOf(sim);
    expect(h.handle.length).toBeGreaterThan(0);
    expect(h.paid).toBe(false);

    sim.state.online.coins = 5;
    expect(payHackerBuyIn(sim).ok).toBe(false);
    sim.state.online.coins = 40;
    expect(payHackerBuyIn(sim).ok).toBe(true);
    expect(sim.state.online.coins).toBe(40 - HACKER_CONF.buyIn);

    // ATM bypass jams alarm without needing a signal jammer and sets 3-day cooldown
    expect(buyAtmBypass(sim).ok).toBe(true);
    expect(hackerReady(sim)).toContain('3 days');
    const atmLot = sim.city.atms?.[0]?.lot ?? sim.owned()[0].lot;
    expect(tripAlarm(sim, atmLot)).toBe('jammed');

    // Zero-day cyber shield drops hack risk to 0% for 5 days
    sim.state.day += HACKER_CONF.cooldown;
    expect(buyCyberShield(sim).ok).toBe(true);
    const pc = sim.state.furn.find(f => f.kind === 'computer');
    if (pc) expect(hackRisk(sim, pc)).toBe(0);

    // Digital scrub lowers federal file
    sim.state.day += HACKER_CONF.cooldown;
    sim.state.x.feds.file = 40;
    expect(buyDigitalScrub(sim).ok).toBe(true);
    expect(sim.state.x.feds.file).toBe(32);
  });
});
