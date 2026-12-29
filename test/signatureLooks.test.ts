import { expect, it } from 'vitest';
import { standAt } from '../src/game/politics';
import { detectivePlay } from '../src/game/detective';
import { lookFor } from '../src/render/peopleLooks';
import type { Signature } from '../src/render/signatureLooks';
import { MOTIVE_KEYS, sleuths } from '../src/sim/detective';
import { filesOf, isBoss, principleOf, PRINCIPLE_KEYS } from '../src/sim/nemesis';
import { street } from './street';

const styles: Signature[] = [
  ...MOTIVE_KEYS.map(code => ({ rank: 'detective' as const, code })),
  ...PRINCIPLE_KEYS.flatMap(code => ([{ rank: 'boss' as const, code }, { rank: 'underboss' as const, code }])),
];

it('gives each motive and rank three cuts in three stable palettes without changing the face', () => {
  for (const signature of styles) {
    const outfits = new Set<string>(), cop = signature.rank === 'detective';
    for (let seed = 1; seed <= 100; seed++) {
      const who = { seed, kind: cop ? 'cop' : 'goon', gang: cop ? 0 : 1, first: seed % 2 ? 'Nadia' : 'Leon',
        role: cop ? 'gumshoe' : signature.rank === 'boss' ? 'boss' : '' };
      const input = { ...who, at: { signature } };
      const k = lookFor(input);
      expect(k.face).toEqual(lookFor(who).face);
      expect(k).toEqual(lookFor(input));
      expect(k.prop).toBe('pistol');
      const badge = { take: undefined, crusader: 'belt', climber: 'chain', crew: 'chain' } as const;
      expect(k.badge).toBe(signature.rank === 'detective' ? badge[signature.code] : undefined);
      if (cop) expect(k.bag).toBe('holster');
      else expect(k.hat).toBe('watchcap');
      outfits.add(k.top + ':' + k.topColor);
    }
    expect(outfits.size, signature.rank + ' ' + signature.code).toBe(9);
  }
});

it('uses the individual detective, boss and right hand files at spawn, including older saves', () => {
  const g = street(5), d = sleuths(g.sim)[0];
  d.visit = { lot: g.city.home, until: g.sim.now() + 1, why: 'hello' };
  const home = standAt(g.city.lots[g.city.home], -1);
  g.player.x = home.x; g.player.z = home.z;
  detectivePlay.step!(g, 1);
  expect(g.crowd.list.find(a => a.role === 'gumshoe' && a.look === d.look)?.at?.signature).toEqual({ rank: 'detective', code: d.motive });
  const files = filesOf(g.sim, 1);
  const chief = files.find(f => isBoss(g.sim, f))!, right = files.find(f => f.job === 'right')!;
  chief.principle = 'hustler';
  delete right.principle;
  const spawn = (who: number, boss: boolean) => g.crowd.name(g.crowd.goon(0, 0, 1, -1), who, null, boss).at?.signature;
  expect(spawn(chief.who, true)).toEqual({ rank: 'boss', code: 'hustler' });
  expect(spawn(right.who, false)).toEqual({ rank: 'underboss', code: principleOf(g.sim, { ...right }) });
  expect(right.principle).toBeUndefined();
  expect(spawn(files.find(f => f !== chief && f !== right)!.who, false)).toBeUndefined();
});

it('shows the fallback detective shield without affecting uniformed police or civilian lanyards', () => {
  for (const role of ['detective', 'gumshoe']) {
    const k = lookFor({ seed: 73, kind: 'cop', role });
    expect(k.badge).toBe('chain');
    expect(k.neckwear).not.toBe('lanyard');
  }
  for (const kind of ['cop', 'civ']) expect(lookFor({ seed: 73, kind }).badge).toBeUndefined();
});
