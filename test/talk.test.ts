import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { answer } from '../src/sim/answers';
import { keyOf, opening, pick, remarks, tell, yours, type Moment } from '../src/sim/banter';
import { buyBuilding, flats, forSale, landOf } from '../src/sim/landlord';
import { recall, SAID } from '../src/sim/said';
import { Convo, choices, groups, type Talk } from '../src/ui/talk';
import type { Row } from '../src/ui/panel';

const moment = (seed = 1): Moment => {
  const sim = new Sim(seed), p = sim.state.people.find(q => q.job === 'owner')!;
  return { sim, p, kind: 'owner', district: 0 };
};
const rows = (run = () => {}): Row[] => [{ h: 'Talk' }, { label: 'Catch up', run }, { h: 'Business' }, { label: 'Empty the register', tone: 'bad', run }, { label: 'Buy the business', run }, { h: 'What they remember' }, { p: 'x' }, { h: 'Who they know' }, { p: 'y' }];

describe('what people say', () => {
  it('opens with a hello and something on their mind', () => {
    const m = moment(), lines = opening(m, () => 0.3);
    expect(lines.length).toBe(2); expect(lines[0].hello).toBe(true); expect(lines[1].hello).toBeUndefined();
  });
  it('puts what is happening to them first', () => {
    const m = moment(); m.sim.bizAt(m.p!.lot)!.till = 0; m.wanted = true;
    expect(pick(remarks(m), new Set(), () => 0.3)!.rank).toBe(3);
  });
  it('has you say something for a button', () => {
    expect(yours('Stop and talk')).toMatch(/minute/);
    expect(yours('Crate of 4 potting soil')).toBe('Let me get a crate of 4 potting soil.');
    expect(yours('Hand them a pistol · $5')).toBe('Hand them a pistol.');
  });
});

describe('somebody met every day', () => {
  it('does not say the same thing twice running', () => {
    const m = moment(); let last: string[] = [];
    for (let day = 1; day <= 30; day++) {
      m.sim.state.day = day; const now = opening(m).map(keyOf);
      for (const line of now) expect(last).not.toContain(line);
      last = now;
    }
    expect(recall(m.sim, m.p!.id).length).toBe(SAID);
  });
  it('goes round again, oldest first, once there is nothing else', () => {
    const m = moment(), list = [{ text: 'a', rank: 3 as const }, { text: 'b', rank: 0 as const }];
    expect([1, 2, 3, 4].map(() => tell(m, new Set(), () => 0.3, list)!.text)).toEqual(['a', 'b', 'a', 'b']);
  });
  it('counts the same news in other words as said', () => {
    const list = [{ text: 'You catch the news? Fire.', rank: 1 as const, key: 'Fire' }, { text: 'Channel 9 says: Fire.', rank: 1 as const, key: 'Fire' }, { text: 'Slow day.', rank: 0 as const }];
    expect(pick(list, new Set(), () => 0.9, ['Fire'])!.text).toBe('Slow day.');
  });
  it('owns up to giving the same answer again', () => {
    const m = moment();
    expect(answer(m, 'Guard', '', true)).toBe('Nobody gets past me.');
    expect(answer(m, 'Guard', '', true)).toMatch(/.+ Nobody gets past me\.$/);
  });
});

describe('what is going on around town', () => {
  const lines = (m: Moment) => remarks(m).map(r => r.text).join(' | ');
  it('has tenants talk about the flat and the rent', () => {
    const m = moment(3); m.sim.state.bank = 1e6; expect(buyBuilding(m.sim, forSale(m.sim)[0]).ok).toBe(true);
    const who = m.sim.state.people.find(q => q.job === 'street')!, flat = landOf(m.sim).flats[flats(m.sim)[0]];
    flat.tenant = { who: who.id, kind: 'late', rent: 80, owed: 80, since: 1 }; m.p = who; m.kind = 'street';
    expect(lines(m)).toMatch(/rent/);
    flat.damaged = true; expect(lines(m)).toMatch(/fix|broken/);
  });
  it('talks about the vote, a party, a race and a war when there is one', () => {
    const m = moment(), s = m.sim.state; m.kind = 'street';
    s.day = 13; expect(lines(m)).toMatch(/Election|voting|Candidates|Polls/);
    s.x.missions.party = { kind: 'dinner', place: 0, host: m.p!.id, at: s.day * 24 + 19, cost: 80, guests: [], going: true, inside: false, met: [], talks: 0, taught: false };
    expect(lines(m)).toMatch(/Still coming|counting on you/);
    s.x.racing.name = 100; s.x.racing.meet = { spot: 0, from: m.sim.now() + 1, until: m.sim.now() + 6 } as never; s.x.racing.heard = false;
    m.p!.rel = 20; s.x.war.now = {} as never;
    expect(lines(m)).toMatch(/shooting|war|shots|Customers/);
  });
  it('says nothing about them when there is nothing going on', () => {
    const m = moment(); expect(lines(m)).not.toMatch(/landlord|Election|my party|warrant|war\b/);
  });
});

describe('the pillow stuffer', () => {
  it('talks about pillows and not the bus, and thanks you for the weed', () => {
    const m = moment(); m.kind = 'street'; m.voice = 'pillow';
    const lines = remarks(m).filter(r => !r.hello).map(r => r.text).join(' | ');
    expect(lines).toMatch(/pillow/); expect(lines).not.toMatch(/bus|Rent went up|game last night/);
    expect(answer(m, 'Hand over 4 dry weed', '', true, () => 0)).toMatch(/crackle/);
  });
});

describe('the conversation window', () => {
  it('puts each heading on a tab, and what is known on one', () => {
    expect(groups(rows()).map(g => g.name)).toEqual(['Talk', 'Business', 'Known']);
  });
  it('keeps threats off the numbered replies unless one asks to be there', () => {
    expect(choices(groups(rows())).map(a => a.label)).toEqual(['Catch up', 'Buy the business']);
    expect(choices(groups([{ label: 'Open fire', tone: 'bad', choice: true, run: () => {} }])).length).toBe(1);
  });
  it('writes down both sides, and nothing for a button that only turns a page', () => {
    const m = moment(), talk: Talk = { key: 'k', who: [{ id: 'them', name: 'Sal' }], role: '', moment: () => m }, c = new Convo(talk, []);
    c.press({ label: 'Next page', run: () => {} }, () => {});
    expect(c.log.length).toBe(0);
    const chat = () => m.sim.chat(m.p!); c.press({ label: 'Catch up', run: chat }, chat);
    expect(c.log[0].by).toBe('you'); expect(c.log[1].by).toBe('them'); expect(c.log[1].result?.text).toMatch(/Trust/);
  });
  it('lets a button speak for several people', () => {
    const talk: Talk = { key: 'k', who: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], role: '' }, c = new Convo(talk, []);
    const call = () => { c.add({ by: 'a', text: 'Aye.' }, { by: 'b', text: 'No.' }); };
    c.press({ label: 'Call the vote', say: 'Vote.', run: call }, call);
    expect(c.log.map(l => l.by)).toEqual(['you', 'a', 'b']);
  });
});

describe('answers', () => {
  it('answer the button, and give the reason out loud when it is a no', () => {
    const m = moment(), at = () => 0;
    expect(answer(m, 'Crate of 4 potting soil', '4 potting soil for $60.', true, at)).toMatch(/knees/);
    expect(answer(m, 'Stop and talk', 'You already caught up today.', false, at)).toMatch(/already today/);
    expect(answer(m, 'Come work for me', 'They want more trust.', false, at)).toMatch(/like that yet/);
    for (const l of ['Guard', 'Deposit $100', 'Send a doctor · $40', 'Something nobody wrote']) expect(answer(m, l, '', true, at)).not.toMatch(/Okay, then/);
  });
});
