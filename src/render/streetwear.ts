import type { Look } from './peopleWear';

const white = 0xf7f4e9, ink = 0x171822, blue = 0x355175, gold = 0xefbb57, silver = 0xd0d6dd, wheat = 0xc38942;

// Keep each outfit together, including its trim, shoes and accessories.
// Faces, build, height and carried items still come from the person.
const base = {
  topColor: white, trim: white, under: white, print: 'plain', word: '', legPrint: 'plain',
  bottom: 'wideJeans', bottomColor: blue, shoe: 'hightop', shoes: white, neckwear: 'none', neckColor: gold,
  hat: 'none', hatColor: ink, turn: 0, shades: 0, bag: 'none', watch: 1, earrings: 0,
  mouth: 'none', mask: 0, gloves: 0, dye: 0, ink: 0,
} satisfies Partial<Look>;

const outfits = [
  // Midnight rugby
  { top: 'rugby', print: 'hoops', topColor: 0x192137, trim: 0x586fb7, bottomColor: 0x202337, hairKind: 'cornrows', neckwear: 'chain' },
  // Olive field jacket
  { top: 'fieldJacket', topColor: 0x787643, under: 0xffefd1, bottomColor: 0x39434a, bottom: 'work', hairKind: 'cornrows', shoes: wheat, shoe: 'boot', neckwear: 'pendant' },
  // Paint splash
  { top: 'looseHoodie', print: 'camo', topColor: white, trim: 0x3285b3, hat: 'hood', hatColor: 0x316381, bottomColor: ink, shoes: 0xe2a243 },
  // Mist crew
  { top: 'crewneck', topColor: 0xaec1c1, bottomColor: 0x284761, bottom: 'jeans', hat: 'watchcap', hatColor: ink, shoes: 0xc3cace, neckwear: 'chain', neckColor: silver },
  // Woodland
  { top: 'looseHoodie', print: 'camo', topColor: 0xb4a375, trim: 0x48422d, hat: 'watchcap', hatColor: ink, bottomColor: 0x222127, bottom: 'wideCargo', shoes: wheat, shoe: 'boot' },
  // Cobalt 64
  { top: 'courtJersey', topColor: 0x2c48a3, print: 'number', word: '64', trim: white, bottomColor: 0x7996b6, hat: 'durag', hatColor: 0x253b8c, neckwear: 'chain', ink: 1 },
  // Claret 37
  { top: 'layeredJersey', topColor: 0xae2033, print: 'number', word: '37', trim: 0xffce51, under: white, hat: 'headband', hatColor: white, hairKind: 'fade', bottomColor: 0x536889, shoe: 'boot', shoes: wheat, neckwear: 'chain' },
  // Ice shell
  { top: 'windbreaker', topColor: 0xe4eeef, print: 'panels', trim: 0x84a5bf, bottom: 'wideTrack', bottomColor: 0xd6dfe2, hat: 'cap', hatColor: 0x25413d, turn: .1 },
  // Long white
  { top: 'tallTee', topColor: white, bottomColor: 0x50769b, hairKind: 'buzz', shades: 1, neckwear: 'pendant', earrings: 1 },
  // Double denim
  { top: 'denimJacket', topColor: 0x365d8e, bottomColor: 0x2c4d78, hairKind: 'fade', neckwear: 'chain', shoe: 'boot', shoes: wheat },
  // Newsprint
  { top: 'widePolo', print: 'stripes', topColor: white, trim: 0x545760, bottomColor: ink, hat: 'cap', hatColor: ink, turn: 1, neckwear: 'chain', neckColor: silver },
  // Cutoff blue
  { top: 'cutoff', topColor: 0x83a5bf, under: ink, bottom: 'jeans', bottomColor: 0x1f2d41, hairKind: 'buzz', ink: 1, shoes: 0x48332a, shoe: 'boot' },
  // Brick bucket
  { top: 'boxTee', topColor: 0xf1e8d3, bottomColor: 0x191f2c, hat: 'bucket', hatColor: 0xa23a29, neckwear: 'chain', shoes: wheat, shoe: 'boot' },
  // Wheat 56
  { top: 'courtJersey', print: 'number', word: '56', topColor: white, trim: 0x9b612b, bottom: 'wideCargo', bottomColor: 0xad7b47, hairKind: 'curls', hair: 0x38281d, neckwear: 'chain', shoes: ink },
  // Blacktop
  { top: 'tallTee', topColor: 0x19191e, bottom: 'shorts', bottomColor: 0x30323d, hairKind: 'spikes', dye: 0xdcb875, neckwear: 'chain', neckColor: silver, shoes: 0x26262b },
  // Night shift
  { top: 'puffer', topColor: 0x232f36, trim: 0x64798b, print: 'yoke', bottom: 'wideCargo', bottomColor: 0x676747, hat: 'watchcap', hatColor: 0x953126, hairKind: 'buzz', shoes: wheat, shoe: 'boot' },
] satisfies Partial<Look>[];


const berry = 0x862744, red = 0xc52833;
// Women's outfits. They start from the men's base with earrings and everyday jeans.
const womenOutfits = [
  // Tangerine
  { earrings: 2, top: 'denim', topColor: 0xee5829, bottom: 'wideCargo', bottomColor: 0x294470, hairKind: 'curls', neckwear: 'pendant', watch: 0 },
  // Indigo swing
  { earrings: 2, top: 'tank', topColor: 0x312351, bottom: 'wideJeans', bottomColor: 0x7775a1, hairKind: 'bob', shoes: 0xf4c7da, neckwear: 'chain', watch: 0 },
  // Melon stripe
  { earrings: 2, top: 'crop', print: 'hoops', topColor: 0xf48878, trim: 0xffd8af, bottom: 'flares', bottomColor: 0x617da0, hairKind: 'bun', shades: 2, watch: 1 },
  // Sky blue
  { earrings: 2, top: 'crop', topColor: 0xa5d9ec, print: 'graphic', trim: 0xe66452, bottom: 'jeans', bottomColor: 0x325070, hairKind: 'tail', hair: 0x764326, bag: 'tote', bagColor: 0x953765, watch: 0 },
  // Plum knit
  { earrings: 2, top: 'long', print: 'graphic', trim: 0x71558c, bottom: 'skirt', bottomColor: 0x403451, hat: 'watchcap', hatColor: 0x655489, hairKind: 'shoulder', shoe: 'heelboot', shoes: ink, watch: 0 },
  // Merlot 18
  { earrings: 2, top: 'courtJersey', topColor: berry, print: 'number', word: '18', trim: 0xddd6df, bottom: 'skirt', bottomColor: ink, hat: 'beret', hairKind: 'tail', shoe: 'boot', shoes: ink, watch: 0 },
  // Black cherry
  { earrings: 2, top: 'crop', topColor: ink, print: 'yoke', trim: 0x592139, bottom: 'flares', bottomColor: 0x242439, hairKind: 'tail', neckwear: 'chain', bag: 'fanny', bagColor: 0xc6b69c, watch: 0 },
  // Bucket red
  { earrings: 2, top: 'crop', topColor: 0x22272a, hat: 'bucket', hatColor: red, bottom: 'leggings', bottomColor: red, hairKind: 'bob', neckwear: 'pendant', shoes: ink, watch: 0 },
  // Vinyl stripe
  { earrings: 2, top: 'widePolo', topColor: 0x252229, print: 'stripes', trim: 0x9c2936, bottom: 'shorts', bottomColor: ink, hairKind: 'puffs', hair: 0x322118, neckwear: 'chain', watch: 0 },
  // Red line
  { earrings: 2, top: 'tank', topColor: red, bottom: 'wideCargo', bottomColor: 0x323634, hairKind: 'bun', neckwear: 'chain', shoe: 'combat', shoes: ink, watch: 0 },
  // Cherry wash
  { earrings: 2, top: 'crop', topColor: 0xc22032, bottom: 'flares', bottomColor: 0x608ec4, hairKind: 'braids', shades: 1, shoe: 'boot', shoes: 0xbb7740, watch: 0 },
  // Sunset check
  { earrings: 2, top: 'flannel', topColor: 0xd8463d, print: 'plaid', trim: 0x3b2542, under: 0xf8a085, bottom: 'mini', bottomColor: ink, hairKind: 'topknot', shoe: 'heelboot', shoes: ink, watch: 0 },
  // Lagoon
  { earrings: 2, top: 'crop', topColor: 0x15888b, print: 'number', word: '62', bottom: 'mini', bottomColor: 0x17161d, hairKind: 'pixie', shoe: 'combat', shoes: ink, watch: 0 },
  // Apricot plaid
  { earrings: 2, top: 'blouse', topColor: 0xed9458, bottom: 'longskirt', bottomColor: 0x9c4228, legPrint: 'plaid', trim: 0xf6b65e, hairKind: 'spikes', neckwear: 'pendant', shoe: 'boot', shoes: 0x7b3821, watch: 0 },
  // Cayenne
  { earrings: 2, top: 'tank', topColor: 0xb32b25, bottom: 'wideJeans', bottomColor: 0x625d56, hairKind: 'cornrows', bag: 'fanny', bagColor: 0xed822e, shoe: 'boot', shoes: 0xa06135, watch: 1 },
  // Pink crush
  { earrings: 2, top: 'crop', topColor: 0xb02d74, trim: 0xf792b8, print: 'yoke', hat: 'cap', hatColor: 0xe13f91, turn: .48, hairKind: 'braids', bottom: 'baggy', bottomColor: 0x253148, neckwear: 'chain', watch: 0 },
] satisfies Partial<Look>[];

// Three more colour sets for each outfit, in the order above. Recolours only: the pieces stay as they are.
const menColors: readonly Partial<Look>[][] = [
  [{ topColor: 0x5c1f2c, bottomColor: 0x26262b, trim: 0xd8ceb4 }, { topColor: 0x1f4a36, bottomColor: 0x2c3a55, trim: 0xe4e0d6 }, { topColor: 0x2a2a30, bottomColor: 0x56687f, trim: 0x9a2a28 }],
  [{ topColor: 0x6a4a30, bottomColor: 0x2c3a55, under: 0xe4e0d6 }, { topColor: 0x26262b, bottomColor: 0x56687f, under: 0x8a8c90 }, { topColor: 0x2c446a, bottomColor: 0x4a4038, under: 0xf1e8d3 }],
  [{ topColor: 0xe4e0d6, bottomColor: 0x2c3a55, trim: 0x9a2a28, hatColor: 0x7d2b28 }, { topColor: 0xd8d2c2, bottomColor: 0x26262b, trim: 0x4a6a3a, hatColor: 0x3b5238 }, { topColor: 0xc9c5b8, bottomColor: 0x3c4f6e, trim: 0x3a3c42, hatColor: 0x3a3c42 }],
  [{ topColor: 0x8a2a34, bottomColor: 0x2c3a55 }, { topColor: 0x3c3a38, bottomColor: 0x56687f }, { topColor: 0xc8a86a, bottomColor: 0x26262b }],
  [{ topColor: 0x8a8e94, bottomColor: 0x1c1b1d, trim: 0x26262b }, { topColor: 0x7a94a8, bottomColor: 0x2c2c32, trim: 0x1f2a44 }, { topColor: 0x9a5a3a, bottomColor: 0x26262b, trim: 0x2a1a14 }],
  [{ topColor: 0x1f6a4a, bottomColor: 0x56687f, hatColor: 0x1f5a3c }, { topColor: 0x26262b, bottomColor: 0x7996b6, trim: 0xc52833, hatColor: 0x1c1b1d }, { topColor: 0xe4e0d6, bottomColor: 0x2c3a55, trim: 0x2c48a3, hatColor: 0xe4e0d6 }],
  [{ topColor: 0x1f3a70, bottomColor: 0x2c3a55, trim: 0xc9c5b8 }, { topColor: 0x1f5a3c, bottomColor: 0x56687f, trim: 0xe4e0d6 }, { topColor: 0x26262b, bottomColor: 0x3c4f6e, trim: 0xc52833 }],
  [{ topColor: 0x2a2c32, bottomColor: 0x26262b, trim: 0x8a8c90, hatColor: 0x1c1b1d }, { topColor: 0x25406a, bottomColor: 0x1f2a44, trim: 0xd6dfe2, hatColor: 0x1f2a44 }, { topColor: 0x6a1f2a, bottomColor: 0x3a1a20, trim: 0xd8ceb4, hatColor: 0x5c1f2c }],
  [{ topColor: 0x9aa8b8, bottomColor: 0x2c3a55 }, { topColor: 0xb32b25, bottomColor: 0x3c4f6e }, { topColor: 0x4a6a4a, bottomColor: 0x26262b }],
  [{ topColor: 0x26262b, bottomColor: 0x232326 }, { topColor: 0x56687f, bottomColor: 0x56687f }, { topColor: 0x8a6a42, bottomColor: 0x6a4a30 }],
  [{ topColor: 0xe4e0d6, bottomColor: 0x2c3a55, trim: 0x8a2430, hatColor: 0x8a2430 }, { topColor: 0x26262b, bottomColor: 0x56687f, trim: 0x8a8c90, hatColor: 0x3a3c42 }, { topColor: 0x2f4a7a, bottomColor: 0x26262b, trim: 0xf1e8d3, hatColor: 0x1f2a44 }],
  [{ topColor: 0x26262b, bottomColor: 0x2c3a55, under: 0xe4e0d6 }, { topColor: 0x6a6e74, bottomColor: 0x26262b, under: 0x7d2b28 }, { topColor: 0x3c4f6e, bottomColor: 0x4a4038, under: 0x1c1b1d }],
  [{ topColor: 0x8fa8c0, bottomColor: 0x2c3a55, hatColor: 0x2c425f }, { topColor: 0xc9c5b8, bottomColor: 0x3b3a36, hatColor: 0x54555c }, { topColor: 0x7d2b28, bottomColor: 0x26262b, hatColor: 0x26262b }],
  [{ topColor: 0x26262b, bottomColor: 0x3a3c42, trim: 0x8a8c90 }, { topColor: 0xe4e0d6, bottomColor: 0x2c3a55, trim: 0x25406a }, { topColor: 0xd8ceb4, bottomColor: 0x3b5238, trim: 0x3b5238 }],
  [{ topColor: 0xe4e0d6, bottomColor: 0x2c3a55 }, { topColor: 0x7d2b28, bottomColor: 0x26262b }, { topColor: 0x3c4f6e, bottomColor: 0x4a4038 }],
  [{ topColor: 0x5c2a2a, bottomColor: 0x26262b, trim: 0xb0663a }, { topColor: 0x2c3446, bottomColor: 0x3c4f6e, trim: 0x9aa8b8, hatColor: 0x26262b }, { topColor: 0x6a4a30, bottomColor: 0x26262b, trim: 0xc8a86a, hatColor: 0x3a2416 }],
];
const womenColors: readonly Partial<Look>[][] = [
  [{ topColor: 0x2a8a8a, bottomColor: 0x26262b }, { topColor: 0xd8a83c, bottomColor: 0x2c3a55 }, { topColor: 0xb02d74, bottomColor: 0x3c4f6e }],
  [{ topColor: 0x6a1f34, bottomColor: 0x56687f, shoes: 0xf7f4eb }, { topColor: 0x1f5a5a, bottomColor: 0x26262b, shoes: 0xc9e0d8 }, { topColor: 0x1c1920, bottomColor: 0x6a7c94, shoes: 0xc52833 }],
  [{ topColor: 0x8ac0b0, bottomColor: 0x415878, trim: 0xf7f4eb }, { topColor: 0xb090d0, bottomColor: 0x2c3a55, trim: 0xf0d8f0 }, { topColor: 0xe8c050, bottomColor: 0x26262b, trim: 0xf7f4eb }],
  [{ topColor: 0xf4b8c8, bottomColor: 0x325070, trim: 0x862744 }, { topColor: 0xf7f4eb, bottomColor: 0x56687f, trim: 0x2a8a8a }, { topColor: 0xc8e8b0, bottomColor: 0x2c3a55, trim: 0x3b5238 }],
  [{ topColor: 0xf7f4eb, bottomColor: 0x26262b, trim: 0x862744, hatColor: 0x862744 }, { topColor: 0x1f5a5a, bottomColor: 0x1c1b1d, trim: 0xc9e0d8, hatColor: 0x2a6a6a }, { topColor: 0x26262b, bottomColor: 0x6a1f34, trim: 0xd8a8b8, hatColor: 0x1c1b1d }],
  [{ topColor: 0x1f3a70, bottomColor: 0x1c1920, trim: 0xd8d8e0 }, { topColor: 0x1f5a3c, bottomColor: 0x26262b, trim: 0xe4e0d6 }, { topColor: 0x26262b, bottomColor: 0x6a1f34, trim: 0xc52833 }],
  [{ topColor: 0x1c1920, bottomColor: 0x242439, trim: 0x1f5a5a }, { topColor: 0x2c3446, bottomColor: 0x26262b, trim: 0x8a8c90 }, { topColor: 0x6a1f34, bottomColor: 0x1c1920, trim: 0xe4b0c0 }],
  [{ topColor: 0x26262b, bottomColor: 0x2c48a3, hatColor: 0x2c48a3 }, { topColor: 0xf7f4eb, bottomColor: 0x1c1920, hatColor: 0xf7f4eb }, { topColor: 0x26262b, bottomColor: 0x2a6a6a, hatColor: 0x2a6a6a }],
  [{ topColor: 0x252229, bottomColor: 0x1c1920, trim: 0x2c48a3 }, { topColor: 0xf7f4eb, bottomColor: 0x26262b, trim: 0x26262b }, { topColor: 0x252229, bottomColor: 0x2c3a55, trim: 0xb8945c }],
  [{ topColor: 0x1c1920, bottomColor: 0x4a5136 }, { topColor: 0xf7f4eb, bottomColor: 0x2c3a55 }, { topColor: 0x2a6a6a, bottomColor: 0x26262b }],
  [{ topColor: 0x26262b, bottomColor: 0x6a7c94 }, { topColor: 0xf7f4eb, bottomColor: 0x415878 }, { topColor: 0x7a3a8a, bottomColor: 0x2c3a55 }],
  [{ topColor: 0x2a6a6a, bottomColor: 0x1c1920, trim: 0x1c1920, under: 0xa8d8c8 }, { topColor: 0x34548a, bottomColor: 0x26262b, trim: 0x1f2a44, under: 0xc4d0e8 }, { topColor: 0x8a5a9a, bottomColor: 0x1c1920, trim: 0x3a2050, under: 0xe8c8e8 }],
  [{ topColor: 0xb02d74, bottomColor: 0x17161d }, { topColor: 0xe4e0d6, bottomColor: 0x2c2c32 }, { topColor: 0x5a3a8a, bottomColor: 0x1c1920 }],
  [{ topColor: 0xe4e0d6, bottomColor: 0x6a4a30, trim: 0xc8a86a }, { topColor: 0x7a94a8, bottomColor: 0x25406a, trim: 0xa8c0d8 }, { topColor: 0xd8a0a8, bottomColor: 0x6a1f34, trim: 0xf0c8c8 }],
  [{ topColor: 0x1c1920, bottomColor: 0x4a5136 }, { topColor: 0xf7f4eb, bottomColor: 0x3c4f6e }, { topColor: 0x2c48a3, bottomColor: 0x26262b }],
  [{ topColor: 0x2a8a8a, bottomColor: 0x253148, trim: 0x90d0d0, hatColor: 0x2a9a9a }, { topColor: 0x5a3a8a, bottomColor: 0x26262b, trim: 0xc0a0e0, hatColor: 0x7a4aaa }, { topColor: 0x1c1920, bottomColor: 0x3c4f6e, trim: 0xc9c5b8, hatColor: 0xc9c5b8 }],
];

/** Each outfit in its four colour sets, the first being the one it was drawn in. */
const dyed = (list: readonly Partial<Look>[], colors: readonly Partial<Look>[][]) => list.map((outfit, i) => [{}, ...colors[i]].map(set => ({ ...base, ...outfit, ...set })));
export const STREETWEAR = dyed(outfits, menColors), STREETWEAR_WOMEN = dyed(womenOutfits, womenColors);
