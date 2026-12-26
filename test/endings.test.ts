import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { addWay, closeEndings, endRun, endingsOpen, openEndings, passOn, pastBosses, recordRun, runOver } from '../src/sim/endings';
import { WAYS_OUT, windowOpen } from '../src/sim/war';
import { afterTheWar } from '../src/tour/afterwar';
import { sentence, span } from '../src/sim/prison';
import { wayRows } from '../src/ui/endings';
import type { Action, Row } from '../src/ui/panel';
import type { Game } from '../src/game/game';

const after = () => { const s = new Sim(7, { rivals: 1 }); afterTheWar(s); return s; };

describe('ways out', () => {
  it('are open in the days after the war, and in any endgame that says so', () => {
    const s = new Sim(7); expect(endingsOpen(s)).toBe(false);
    openEndings(s, 'Another endgame', 5); expect(endingsOpen(s)).toBe(true); s.advance(6); expect(endingsOpen(s)).toBe(false);
    const w = after(); expect(windowOpen(w)).toBe(true); expect(endingsOpen(w)).toBe(true); closeEndings(w); expect(endingsOpen(w)).toBe(false); expect(windowOpen(w)).toBe(false);
  });
  it('are only listed once each', () => { const way = { label: 'A test way', note: '', take: () => ({ ok: true, text: '' }) }, n = WAYS_OUT.length; addWay(way); addWay(way); expect(WAYS_OUT.length).toBe(n + 1); WAYS_OUT.pop(); });
});

describe('the record of a run', () => {
  it('says what there was, who went and who stayed', () => {
    const s = after(), [first, second] = s.crew(), r = recordRun(s, { way: 'test', title: 'Gone', text: 'You left', took: [first.id] });
    expect(r.days).toBe(12); expect(r.money.made).toBe(46000); expect(r.money.by).toEqual([{ from: 'Weed', n: 27000 }, { from: 'Other sales and jobs', n: 19000 }]);
    expect(r.war?.outcome).toBe('won'); expect(r.with).toEqual([s.name(first)]); expect(r.behind).toEqual([s.name(second)]); expect(r.places.some(p => p.how === 'home' || p.how === 'owned')).toBe(true); expect(r.raised.length).toBe(1);
  });
  it('ends the game, and is kept in the save', () => {
    const s = after(); endRun(s, recordRun(s, { way: 'test', title: 'Gone', text: 'You left' }));
    expect(runOver(s)?.title).toBe('Gone'); expect(endingsOpen(s)).toBe(false);
    const back = new Sim(JSON.parse(JSON.stringify(s.state)), s.options); expect(runOver(back)?.title).toBe('Gone');
  });
  it('can pass the game on instead', () => { const s = after(); passOn(s, recordRun(s, { way: 'handover', title: 'Passed on', text: 'Somebody else runs it' })); expect(runOver(s)).toBeNull(); expect(pastBosses(s)).toHaveLength(1); });
});

describe('a plea', () => {
  it('is on offer after the war, and serving it closes the other ways out', () => {
    const s = after(), way = WAYS_OUT.find(w => w.label === 'Take a plea')!; expect(way.off!(s)).toBeNull();
    way.take(s); expect(s.state.stats['ending:prison']).toBe(1); expect(endingsOpen(s)).toBe(false); expect(runOver(s)).toBeNull();
  });
  it('is not served by one tap: the warning names the years, and a second yes serves them', () => {
    const s = after(), g = { sim: s, wanted: false, crowd: { list: [] } } as unknown as Game;
    const find = (rows: Row[], label: string) => rows.find((r): r is Action => 'label' in r && r.label === label);
    find(wayRows(g), 'Take a plea')!.run();
    expect(s.state.x.prison.terms).toBe(0); expect(s.state.stats['ending:prison']).toBeUndefined();
    const warned = wayRows(g), text = warned.map(r => ('p' in r ? r.p : '')).join(' ');
    expect(text).toContain(`You would serve ${span(sentence(s, true))} in federal prison.`); expect(s.state.x.prison.terms).toBe(0);
    find(warned, 'Yes: Take a plea')!.run();
    expect(s.state.x.prison.terms).toBe(1); expect(s.state.stats['ending:prison']).toBe(1);
  });
});
