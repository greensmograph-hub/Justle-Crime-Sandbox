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
  { top: 'courtJersey', topColor: 0x2c48a3, print: 'number', word: '64', trim: white, bottomColor: 0x7996b6, hat: 'durag', hatColor: 0x253b8c, neckwear: 'rope', ink: 1 },
  // Claret 37
  { top: 'layeredJersey', topColor: 0xae2033, print: 'number', word: '37', trim: 0xffce51, under: white, hat: 'headband', hatColor: white, hairKind: 'fade', bottomColor: 0x536889, shoe: 'boot', shoes: wheat, neckwear: 'chain' },
  // Ice shell
  { top: 'windbreaker', topColor: 0xe4eeef, print: 'panels', trim: 0x84a5bf, bottom: 'wideTrack', bottomColor: 0xd6dfe2, hat: 'cap', hatColor: 0x25413d, turn: .1 },
  // Long white
  { top: 'tallTee', topColor: white, bottomColor: 0x50769b, hairKind: 'buzz', shades: 1, neckwear: 'pendant', earrings: 1 },
  // Double denim
  { top: 'denimJacket', topColor: 0x365d8e, bottomColor: 0x2c4d78, hairKind: 'fade', neckwear: 'chain', shoe: 'boot', shoes: wheat },
  // Newsprint
  { top: 'widePolo', print: 'stripes', topColor: white, trim: 0x545760, bottomColor: ink, hat: 'cap', hatColor: ink, turn: 1, neckwear: 'rope', neckColor: silver },
  // Cutoff blue
  { top: 'cutoff', topColor: 0x83a5bf, under: ink, bottom: 'jeans', bottomColor: 0x1f2d41, hairKind: 'buzz', ink: 1, shoes: 0x48332a, shoe: 'boot' },
  // Brick bucket
  { top: 'boxTee', topColor: 0xf1e8d3, bottomColor: 0x191f2c, hat: 'bucket', hatColor: 0xa23a29, neckwear: 'rope', shoes: wheat, shoe: 'boot' },
  // Wheat 56
  { top: 'courtJersey', print: 'number', word: '56', topColor: white, trim: 0x9b612b, bottom: 'wideCargo', bottomColor: 0xad7b47, hairKind: 'curls', hair: 0x38281d, neckwear: 'chain', shoes: ink },
  // Blacktop
  { top: 'tallTee', topColor: 0x19191e, bottom: 'shorts', bottomColor: 0x30323d, hairKind: 'spikes', dye: 0xdcb875, neckwear: 'chain', neckColor: silver, shoes: 0x26262b },
  // Night shift
  { top: 'puffer', topColor: 0x232f36, trim: 0x64798b, print: 'yoke', bottom: 'wideCargo', bottomColor: 0x676747, hat: 'watchcap', hatColor: 0x953126, hairKind: 'buzz', shoes: wheat, shoe: 'boot' },
] satisfies Partial<Look>[];

export const STREETWEAR = outfits.map(outfit => ({ ...base, ...outfit }));
