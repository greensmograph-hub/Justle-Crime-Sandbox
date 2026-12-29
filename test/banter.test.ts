import { describe, expect, it } from 'vitest';
import { remarks } from '../src/sim/banter';
import { Sim } from '../src/sim/sim';

describe('0.91.9 simulation-aware & job-reaction banter', () => {
  it('reacts to local police heat tiers with district names', () => {
    const s = new Sim(11);
    const p = s.state.people.find(q => q.job === 'street')!;
    const d = s.district(p.lot);

    s.state.heat[d] = 70;
    const hot = remarks({ sim: s, p, kind: 'street', district: d });
    expect(hot.some(r => r.rank === 3 && /lockdown|Sirens/i.test(r.text))).toBe(true);

    s.state.heat[d] = 45;
    const warm = remarks({ sim: s, p, kind: 'street', district: d });
    expect(warm.some(r => r.rank === 2 && /sweeping|Heat is up/i.test(r.text))).toBe(true);

    s.state.heat[d] = 20;
    const light = remarks({ sim: s, p, kind: 'street', district: d });
    expect(light.some(r => r.rank === 1 && /patrol cars|sniff around/i.test(r.text))).toBe(true);
  });

  it('produces tailored reactions to recent jobs done for a ped (repairs, crew dispatch, recon, lock check)', () => {
    const s = new Sim(11);
    const b = s.state.biz.find(q => q.lot < 1000 && q.owner >= 0 && q.faction === -1)!;
    const owner = s.state.people[b.owner];
    const d = s.district(b.lot);

    owner.memory = [{ day: s.state.day, text: 'You fixed up their property', delta: 10, held: 10 }];
    let list = remarks({ sim: s, p: owner, kind: 'owner', district: d });
    expect(list.some(r => r.tag === 'Job done' && /fixed it|worked on it/i.test(r.text))).toBe(true);

    owner.memory = [{ day: s.state.day, text: 'Detailed recon (no cameras, unguarded)', delta: 11, held: 11 }];
    list = remarks({ sim: s, p: owner, kind: 'owner', district: d });
    expect(list.some(r => r.tag === 'Job done' && /recon|sizing that place up/i.test(r.text))).toBe(true);

    owner.memory = [{ day: s.state.day, text: 'Caught you checking their locks', delta: -2, held: -2 }];
    list = remarks({ sim: s, p: owner, kind: 'owner', district: d });
    expect(list.some(r => r.tag === 'Suspicious' && /back door|locks/i.test(r.text))).toBe(true);
  });

  it('reacts to bank heist manhunts, wholesale shortages, and crypto coin jolts', () => {
    const s = new Sim(11);
    const b = s.state.biz.find(q => q.lot < 1000 && q.owner >= 0 && q.faction === -1)!;
    const owner = s.state.people[b.owner];
    const d = s.district(b.lot);

    s.state.x.heist.manhunt = s.now() + 12;
    s.state.x.wholesale.out = [s.state.day + 3, 0];
    s.state.online.coinWas = 100;
    s.state.online.coinPrice = 140;

    const list = remarks({ sim: s, p: owner, kind: 'owner', district: d });
    expect(list.some(r => /strongroom|bank job/i.test(r.text))).toBe(true);
    expect(list.some(r => /Wholesale|wholesaler/i.test(r.text))).toBe(true);
    expect(list.some(r => /Coin spiked|expert on Coin/i.test(r.text))).toBe(true);
  });

  it('adds trade reactions, fog-of-war-safe gang/crew chatter, and personality-tag banter', () => {
    const s = new Sim(11);
    const b = s.state.biz.find(q => q.lot < 1000 && q.owner >= 0 && q.faction === -1)!;
    const owner = s.state.people[b.owner];
    const d = s.district(b.lot);

    // 1. Recent sale & rough liquor complaint
    owner.memory = [{ day: s.state.day, text: 'Sold them goods', delta: 4, held: 4 }];
    let list = remarks({ sim: s, p: owner, kind: 'owner', district: d });
    expect(list.some(r => r.tag === 'Trade' && /batch moved|Regulars keep asking/i.test(r.text))).toBe(true);

    owner.memory = [{ day: s.state.day, text: 'Rough batch of liquor', delta: -5, held: -5 }];
    list = remarks({ sim: s, p: owner, kind: 'owner', district: d });
    expect(list.some(r => r.tag === 'Complaint' && /rough liquor|paint thinner/i.test(r.text))).toBe(true);

    // 2. Fog-of-war-safe gang chatter: unknown gang is NOT named!
    const gangCorner = s.city.corners.find(c => s.control(c.id) > 0)!;
    const g = s.control(gangCorner.id) as 1;
    const gName = s.factionName(g);
    s.state.x.unlocks.gangs = [];
    const hidden = remarks({ sim: s, p: owner, kind: 'owner', district: gangCorner.district, corner: gangCorner.id });
    expect(hidden.some(r => /running muscle|don’t know which outfit/i.test(r.text))).toBe(true);
    expect(hidden.some(r => r.text.includes(gName) && /leaning hard|lookouts/i.test(r.text))).toBe(false);

    // Once gang is known, peds name them
    s.state.x.unlocks.gangs = [g];
    const revealed = remarks({ sim: s, p: owner, kind: 'owner', district: gangCorner.district, corner: gangCorner.id });
    expect(revealed.some(r => r.text.includes(gName))).toBe(true);
  });
});
