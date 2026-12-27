import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { answer } from '../src/sim/answers';
import { opening, pick, remarks, yours, type Moment } from '../src/sim/banter';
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
