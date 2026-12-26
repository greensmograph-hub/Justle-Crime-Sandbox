import { describe, it, expect } from 'vitest';
import { storyOf, ticks, folderName, folderSub } from '../src/ui/worldpage';
import { openEndings } from '../src/sim/endings';
import { Sim } from '../src/sim/sim';
import type { Game } from '../src/game/game';

describe('the World pages of the phone', () => {
  it('lights eight ticks in step with the number, and at least one for anything above none', () => {
    expect([ticks(0, 100), ticks(1, 100), ticks(50, 100), ticks(100, 100), ticks(130, 100), ticks(-4, 100)]).toEqual([0, 1, 4, 8, 8, 0]);
  });
  it('sorts headlines by what they are about, and claims no more than the story says', () => {
    expect(storyOf('Day 3: The Vipers moved in on Canal Deli').cat).toBe('gang');
    expect(storyOf('Day 3: Thieves took a painting from The Gates Bar').cat).not.toBe('gang');
    expect(storyOf('Day 4: Police raided Lucky Spin').fact).toEqual({ k: 'Raids', v: 'Police moved', level: 'bad' });
    expect(storyOf('Day 5: Federal agents searched Home and left with nothing').fact.level).toBe('cash');
    expect(storyOf('Day 6: The council votes: Night patrols passes').fact.v).toBe('Law changed');
    expect(storyOf("Day 7: Rosa's Market went out of business").cat).toBe('market');
    expect(storyOf('Day 8: Somebody is somebody in this town now').cat).toBe('town');
  });
  it('names the city folder as the design does', () => { expect([folderName('City'), folderName('News')]).toEqual(['City & Laws', 'News']); });
  it('says the ways out are open on the Rivals folder, only once something has opened them', () => {
    const sim = new Sim(7), g = { sim } as Game;
    expect(folderSub(g, 'Rivals').text).not.toBe('Ways out open');
    openEndings(sim, 'A test', 48); expect(folderSub(g, 'Rivals')).toEqual({ text: 'Ways out open', level: 'cash' });
  });
});
