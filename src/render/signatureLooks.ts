import type { Motive } from '../sim/detective';
import type { Principle } from '../sim/nemesis';
import type { Look, Top } from './peopleWear';
import { choose, wearOf, type Dice } from './wardrobe';

export type Signature = { rank: 'detective'; code: Motive } | { rank: 'boss' | 'underboss'; code: Principle };
type Cut = Pick<Look, 'top' | 'bottom' | 'shoe' | 'neckwear' | 'print' | 'shades'>;
const cut = (top: Top, bottom: Look['bottom'], shoe: Look['shoe'], neckwear: Look['neckwear'], print: Look['print'] = 'plain', shades = 0): Cut =>
  ({ top, bottom, shoe, neckwear, print, shades });
type Three<T> = readonly [T, T, T];
type Palette = readonly [outer: number, shirt: number, trousers: number, accent: number];
type Collection = { colors: Three<Palette>; cuts: Three<Cut> };
const gold = 0xe2b252, silver = 0xb9c6cd, ink = 0x20212a, cream = 0xf2e3c7, wine = 0x842d40;

// A coordinated change of cloth, shirt and trim independent of the cut.
const detectives: Record<Motive, Collection> = {
  take: {
    colors: [[0x141417, 0x383437, 0x1b1b20, 0x3a3532], [0x222530, 0x101116, 0x171822, 0x454658], [0x2e1d24, 0x161418, 0x211e23, 0x553442]],
    cuts: [cut('leather', 'slacks', 'loafer', 'chain', 'plain', 1), cut('camp', 'chinos', 'loafer', 'pendant', 'paisley', 4), cut('blazer', 'jeans', 'boot', 'chain', 'check', 1)],
  },
  crusader: {
    colors: [[0x53604b, cream, 0x363932, 0xb7b498], [0x34475b, 0xcdd9da, ink, 0x92a4b0], [0x907458, 0xe6d9c0, 0x423730, 0xcdb892]],
    cuts: [cut('fieldJacket', 'cargo', 'combat', 'none'), cut('peacoat', 'jeans', 'boot', 'none'), cut('braces', 'slacks', 'dress', 'tie')],
  },
  climber: {
    colors: [[0x24345b, 0xf5f5ec, 0x454955, wine], [0x454655, 0xc5dbea, ink, 0x295780], [0x695750, cream, 0x372f2f, 0x295950]],
    cuts: [cut('suit', 'slacks', 'dress', 'tie', 'pinstripe'), cut('waistcoat', 'slacks', 'dress', 'tie'), cut('blazer', 'chinos', 'dress', 'tie')],
  },
  crew: {
    colors: [[0x274f50, 0xc2c9bd, 0x28313e, 0xaab1af], [0x465479, cream, 0x222734, 0x959fba], [0x734332, 0xeee0ce, 0x38322e, 0xd6ae80]],
    cuts: [cut('bomber', 'jeans', 'hightop', 'none', 'plain', 4), cut('windbreaker', 'cargo', 'boot', 'none', 'panels'), cut('denimJacket', 'chinos', 'sneaker', 'none', 'yoke', 1)],
  },
};

type Leadership = Omit<Collection, 'cuts'> & Record<'boss' | 'underboss', Three<Cut>>;
const leaders: Record<Principle, Leadership> = {
  oldschool: {
    colors: [[0x302931, cream, ink, wine], [0x604336, 0xead3ad, 0x392f29, 0xc79757], [0x202e47, 0xe5e2d9, 0x292933, 0xa1423e]],
    boss: [cut('suit', 'slacks', 'dress', 'tie', 'pinstripe'), cut('coat', 'slacks', 'dress', 'scarf'), cut('peacoat', 'slacks', 'loafer', 'roll')],
    underboss: [cut('waistcoat', 'slacks', 'dress', 'tie', 'pinstripe'), cut('braces', 'slacks', 'dress', 'tie'), cut('leather', 'chinos', 'boot', 'chain')],
  },
  hustler: {
    colors: [[wine, ink, 0x291e25, gold], [0xe2cba1, 0x51312a, 0x47312c, 0xa76b39], [0x58346e, 0x272334, ink, 0xe4b760]],
    boss: [cut('fur', 'slacks', 'loafer', 'rope', 'plain', 1), cut('blazer', 'leathers', 'dress', 'rope', 'snake', 4), cut('duster', 'leathers', 'boot', 'pendant', 'plain', 1)],
    underboss: [cut('track', 'trackpants', 'hightop', 'chain', 'panels', 4), cut('camp', 'jeans', 'loafer', 'pendant', 'paisley'), cut('bomber', 'wideJeans', 'hightop', 'chain', 'yoke', 1)],
  },
  whitecollar: {
    colors: [[0x596270, 0xf9f6ee, 0x222c40, 0x28576b], [0x203d42, 0xd3e7e5, 0x434951, 0x8cadb0], [0xb4a187, 0x292d3a, 0x353136, 0x613546]],
    boss: [cut('suit', 'slacks', 'dress', 'tie'), cut('blazer', 'slacks', 'loafer', 'roll'), cut('coat', 'slacks', 'dress', 'none', 'pinstripe', 3)],
    underboss: [cut('shirt', 'slacks', 'dress', 'tie', 'stripes'), cut('turtle', 'chinos', 'loafer', 'none'), cut('waistcoat', 'slacks', 'dress', 'none')],
  },
  neighborhood: {
    colors: [[0x3f5678, 0xe4ded0, 0x313b4a, 0x96a5b1], [0x986337, 0xf3dfb8, 0x3e322b, 0x463429], [0x395041, 0xd7c8a4, 0x272f2a, 0x98a174]],
    boss: [cut('varsity', 'jeans', 'hightop', 'pendant'), cut('fieldJacket', 'chinos', 'boot', 'chain'), cut('leather', 'jeans', 'boot', 'none')],
    underboss: [cut('flannel', 'cargo', 'boot', 'none', 'plaid'), cut('denimJacket', 'wideJeans', 'boot', 'none'), cut('rugby', 'chinos', 'sneaker', 'none', 'hoops')],
  },
};

export function signatureClothes(style: Signature, gang: number, female: boolean, d: Dice): Partial<Look> {
  const det = style.rank === 'detective';
  const cuts = det ? detectives[style.code].cuts : leaders[style.code][style.rank];
  const colors = det ? detectives[style.code].colors : leaders[style.code].colors;
  const outfit = d.pick(cuts), [topColor, under, bottomColor, trim] = d.pick(colors);
  const metal = style.rank === 'boss' || style.code === 'take' || style.code === 'hustler' ? gold : silver;
  const neckColor = outfit.neckwear === 'tie' || outfit.neckwear === 'scarf' ? trim
    : outfit.neckwear === 'roll' ? under : metal;
  return {
    ...outfit, topColor, under, bottomColor, trim, neckColor, watch: metal, jewel: metal,
    shoes: outfit.shoe === 'hightop' || outfit.shoe === 'sneaker' ? cream : 0x231f20,
    hat: 'none', turn: 0, legPrint: 'plain', word: '', gloves: 0, mouth: 'none', mask: 0,
    badge: !det || style.code === 'take' ? undefined : style.code === 'crusader' ? 'belt' : 'chain',
    bag: det ? 'holster' : 'none', bagColor: 0x281f1c,
    // Keep the crew's identifying piece even when it replaces a tie or chain.
    ...(!det && gang > 0 ? choose(wearOf(gang).mark, female, d) : {}),
  };
}
