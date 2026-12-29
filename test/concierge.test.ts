import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import {
  CONCIERGE,
  conciergeChat,
  conciergeTip,
  conciergesOf,
  finishErrand,
  hasLobbyLookout,
  isDoormanBlind,
  offerErrand,
  stashWithConcierge,
  takeErrand,
  useConciergeBridge,
  withdrawFromConcierge,
} from '../src/sim/concierge';
import { arrivalContact } from '../src/sim/arrivals';
import { collectSimAlerts } from '../src/sim/alerts';
import { sleuths } from '../src/sim/detective';
import { financeOf } from '../src/sim/finance';
import { legalOf } from '../src/sim/legal';
import { me, soil } from '../src/sim/needs';
import { ownersByPersona } from '../src/sim/owners';

describe('concierge and doorman social web', () => {
  it('registers hotel concierges and spawns 4 streetwise tower doormen', () => {
    const sim = new Sim(17);
    const list = conciergesOf(sim);
    const hotels = list.filter(c => c.kind === 'hotel');
    const towers = list.filter(c => c.kind === 'tower');
    expect(hotels.length).toBeGreaterThanOrEqual(1);
    expect(towers).toHaveLength(CONCIERGE.towerCount);
    // All tower doormen exist in sim.state.people and start unmet (fog of war)
    for (const t of towers) {
      const p = sim.state.people[t.who];
      expect(p).toBeTruthy();
      expect(p.met).toBe(false);
    }
  });

  it('supports early-game chat, tips, zero-heat lobby errands, and desk cash safekeeping', () => {
    const sim = new Sim(17);
    sim.state.dirty = 2000;
    const tower = conciergesOf(sim).find(c => c.kind === 'tower')!;
    const p = sim.state.people[tower.who];

    expect(conciergeChat(sim, tower).ok).toBe(true);
    expect(conciergeChat(sim, tower).ok).toBe(false); // once per day
    expect(p.rel).toBeGreaterThan(0);

    const afterChat = p.rel;
    expect(conciergeTip(sim, tower).ok).toBe(true);
    expect(p.rel).toBeGreaterThan(afterChat);

    const offer = offerErrand(sim, tower)!;
    expect(offer).toBeTruthy();
    expect(takeErrand(sim, tower).ok).toBe(true);
    sim.state.bag[offer.item] = (sim.state.bag[offer.item] ?? 0) + offer.n;
    const cashBefore = sim.state.dirty, relBefore = p.rel;
    expect(finishErrand(sim, tower).ok).toBe(true);
    expect(sim.state.dirty).toBe(cashBefore + offer.pay);
    expect(p.rel).toBeGreaterThan(relBefore);

    // Desk cash safekeeping unlocked at 10+ trust
    p.rel = Math.max(p.rel, CONCIERGE.stashTrust);
    expect(stashWithConcierge(sim, tower, 500).ok).toBe(true);
    expect(tower.stashed).toBe(500);
    const beforeW = sim.state.dirty;
    expect(withdrawFromConcierge(sim, tower).ok).toBe(true);
    expect(sim.state.dirty).toBe(beforeW + 500);
    expect(tower.stashed).toBe(0);
  });

  it('connects to deeper social web systems (vacant units, landlords, brokers, airfield, finance/legal, look away & lobby lookout)', () => {
    const sim = new Sim(17);
    sim.state.dirty = 5000;
    const tower = conciergesOf(sim).find(c => c.kind === 'tower')!;
    const hotel = conciergesOf(sim).find(c => c.kind === 'hotel')!;
    const tp = sim.state.people[tower.who], hp = sim.state.people[hotel.who];
    tp.met = true; tp.rel = 16;
    hp.met = true; hp.rel = 16;

    // Tower: vacant unit tip, Shark Developer vouch, Broker/Lawyer word, Look the Other Way
    expect(useConciergeBridge(sim, tower, 'unit_tip').ok).toBe(true);
    expect(useConciergeBridge(sim, tower, 'landlord_word').ok).toBe(true);
    const dev = ownersByPersona(sim, 'developer')[0];
    if (dev) expect(dev.vouched).toBe(true);

    expect(useConciergeBridge(sim, tower, 'broker_word').ok).toBe(true);
    expect(useConciergeBridge(sim, tower, 'look_away').ok).toBe(true);
    expect(isDoormanBlind(sim, tower.lot)).toBe(true);

    // Hotel: Airfield VIP Stone Contact bridge
    const apRes = useConciergeBridge(sim, hotel, 'airfield_tip');
    expect(apRes.ok).toBe(true);
    expect(arrivalContact(sim, 'stone').known).toBe(true);

    // Hotel: Elite intro requires style 14+
    soil(sim, 0.8);
    expect(useConciergeBridge(sim, hotel, 'elite_intro').ok).toBe(false);
    // Boost style >= 14
    me(sim).car = 40;
    const eliteRes = useConciergeBridge(sim, hotel, 'elite_intro');
    expect(eliteRes.ok).toBe(true);
    expect(financeOf(sim).banker?.known || legalOf(sim).white_shoe?.known).toBe(true);

    // Lobby Lookout passive triggers alert when detective lean >= 35
    expect(hasLobbyLookout(sim)).toBe(true);
    const d = sleuths(sim)[0];
    if (d) {
      d.lean = 40;
      const alerts = collectSimAlerts(sim);
      expect(alerts.some(a => a.head.includes('Lobby Lookout'))).toBe(true);
    }
  });
});
