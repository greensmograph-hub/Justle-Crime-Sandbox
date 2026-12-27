import { describe, expect, it } from 'vitest';
import { NOTICES, markRead, note, unread, when } from '../src/sim/notices';
import { Sim, type State } from '../src/sim/sim';
import { folderSub } from '../src/ui/worldpage';
import { isOpen, unlock } from '../src/sim/unlocks';
import type { Game } from '../src/game/game';

describe('the log of popup messages', () => {
  it('keeps the newest first, folds a repeat from the same day and drops the oldest', () => {
    const s = new Sim(4).state;
    note(s, 'Radio off', 'info'); note(s, 'The job is done', 'good'); note(s, 'Radio off', 'info');
    expect(s.notices!.map(q => [q.text, q.n])).toEqual([['Radio off', 2], ['The job is done', 1]]);
    s.day++; note(s, 'Radio off', 'info'); expect(s.notices).toHaveLength(3);
    for (let i = 0; i < NOTICES.keep + 5; i++) note(s, `message ${i}`, 'bad');
    expect(s.notices).toHaveLength(NOTICES.keep); expect(s.notices![0].text).toBe(`message ${NOTICES.keep + 4}`);
  });
  it('counts what has not been read, and stays with the save without touching the headlines', () => {
    const sim = new Sim(4), news = [...sim.state.news];
    note(sim.state, 'Somebody broke into your home', 'bad'); note(sim.state, 'Paid $200', 'good');
    expect(unread(sim.state)).toBe(2); expect(folderSub({ sim } as Game, 'News').text).toBe('2 new');
    const again = new Sim(JSON.parse(JSON.stringify(sim.snapshot())) as State);
    expect(again.state.notices).toHaveLength(2); expect(again.state.news).toEqual(news);
    markRead(again.state); expect(unread(again.state)).toBe(0);
  });
  it('opens the News page once there is a message to read', () => {
    const sim = new Sim(4); sim.state.x.unlocks.all = false; sim.state.news = []; unlock(sim); expect(isOpen(sim, 'News')).toBe(false);
    note(sim.state, 'Hello', 'info'); unlock(sim); expect(isOpen(sim, 'News')).toBe(true);
  });
  it('tells the time of day', () => { expect(when({ day: 3, hour: 14.25, text: '', tone: 'info', n: 1 })).toBe('Day 3 · 2:15 PM'); });
});
