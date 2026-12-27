// Streetwear study. Only used when imported from tools/people/preview/.
// Run (await import('./eraStreet.ts')).street() in the preview console.
import { CUT, WIDTH, LEG, type Look, type Cut } from '../../../src/render/peopleWear';
import { lookFor, wear } from '../../../src/render/peopleLooks';
import type { Model } from './preview';

const white = 0xf7f4e9, ink = 0x171822, blue = 0x355175, gold = 0xefbb57, silver = 0xd0d6dd, wheat = 0xc38942;
type Study = [name: string, seed: number, clothes: Partial<Look>];
export const studies: Study[] = [
  ['Midnight rugby', 71, { top: 'polo', print: 'hoops', topColor: 0x192137, trim: 0x586fb7, bottomColor: 0x202337, hairKind: 'cornrows', neckwear: 'chain' }],
  ['Olive field jacket', 52, { top: 'flannel', topColor: 0x787643, under: 0xffefd1, bottomColor: 0x39434a, bottom: 'work', hairKind: 'cornrows', shoes: wheat, shoe: 'boot', neckwear: 'pendant' }],
  ['Paint splash', 37, { top: 'hoodie', print: 'camo', topColor: white, trim: 0x3285b3, hat: 'hood', hatColor: 0x316381, bottomColor: ink, shoes: 0xe2a243 }],
  ['Mist crew', 22, { top: 'sweater', topColor: 0xaec1c1, bottomColor: 0x284761, bottom: 'jeans', hat: 'watchcap', hatColor: ink, shoes: 0xc3cace, neckwear: 'chain', neckColor: silver }],
  ['Woodland', 86, { top: 'hoodie', print: 'camo', topColor: 0xb4a375, trim: 0x48422d, hat: 'watchcap', hatColor: ink, bottomColor: 0x222127, bottom: 'cargo', shoes: wheat, shoe: 'boot' }],
  ['Cobalt 64', 15, { top: 'scrubs', topColor: 0x2c48a3, print: 'number', word: '64', trim: white, bottomColor: 0x7996b6, hat: 'durag', hatColor: 0x253b8c, neckwear: 'rope', ink: 1 }],
  ['Claret 37', 68, { top: 'vest', topColor: 0xae2033, print: 'number', word: '37', trim: 0xffce51, under: white, hat: 'headband', hatColor: white, hairKind: 'fade', bottomColor: 0x536889, shoe: 'boot', shoes: wheat, neckwear: 'chain' }],
  ['Ice shell', 40, { top: 'windbreaker', topColor: 0xe4eeef, print: 'panels', trim: 0x84a5bf, bottom: 'trackpants', bottomColor: 0xd6dfe2, hat: 'cap', hatColor: 0x25413d, turn: .1 }],
  ['Long white', 39, { top: 'tee', topColor: white, bottomColor: 0x50769b, hairKind: 'buzz', shades: 1, neckwear: 'pendant', earrings: 1 }],
  ['Double denim', 74, { top: 'denim', topColor: 0x365d8e, bottomColor: 0x2c4d78, hairKind: 'fade', neckwear: 'chain', shoe: 'boot', shoes: wheat }],
  ['Newsprint', 30, { top: 'camp', print: 'stripes', topColor: white, trim: 0x545760, bottomColor: ink, hat: 'cap', hatColor: ink, turn: 1, neckwear: 'rope', neckColor: silver }],
  ['Cutoff blue', 19, { top: 'cutoff', topColor: 0x83a5bf, under: ink, bottom: 'jeans', bottomColor: 0x1f2d41, hairKind: 'buzz', ink: 1, shoes: 0x48332a, shoe: 'boot' }],
  ['Brick bucket', 32, { top: 'long', topColor: 0xf1e8d3, bottomColor: 0x191f2c, hat: 'bucket', hatColor: 0xa23a29, neckwear: 'rope', shoes: wheat, shoe: 'boot' }],
  ['Wheat 56', 7, { top: 'scrubs', print: 'number', word: '56', topColor: white, trim: 0x9b612b, bottom: 'cargo', bottomColor: 0xad7b47, hairKind: 'curls', hair: 0x38281d, neckwear: 'chain', shoes: ink }],
  ['Blacktop', 13, { top: 'tee', topColor: 0x19191e, bottom: 'shorts', bottomColor: 0x30323d, hairKind: 'spikes', dye: 0xdcb875, neckwear: 'chain', neckColor: silver, shoes: 0x26262b }],
  ['Night shift', 64, { top: 'puffer', topColor: 0x232f36, trim: 0x64798b, print: 'yoke', bottom: 'cargo', bottomColor: 0x676747, hat: 'watchcap', hatColor: 0x953126, hairKind: 'buzz', shoes: wheat, shoe: 'boot' }],
];

const cuts: Partial<Record<Look['top'], Partial<Cut>>> = {
  polo: { sleeve: .99, ease: .019, belly: .026, hem: .81, flare: .024 },
  tee: { sleeve: .48, ease: .021, belly: .028, hem: .755, flare: .033 },
  long: { sleeve: .4, ease: .014, belly: .022, hem: .815, flare: .025 },
  camp: { sleeve: .475, open: 'closed', ease: .02, hem: .805, flare: .027, close: 'placket' },
  flannel: { ease: .023, hem: .8, pockets: 'flaps' },
  denim: { ease: .023, hem: .84, flare: .023 },
  hoodie: { ease: .026, belly: .03, hem: .815 },
  sweater: { ease: .026, belly: .033, hem: .82 },
  vest: { ...CUT.jersey, sleeve: .42, neck: 1.4, open: 'closed', fold: undefined, sleeves: 'under' },
  // Use a spare preview slot for a higher jersey back. The standard jersey has a fixed low scoop.
  scrubs: { ...CUT.jersey, neck: 1.37, sleeve: .017, hem: .77, flare: .03 },
};
export function street(view = 'front', lod = 0) {
  const legs = { ...LEG }, saved = { ...CUT }, widths = { ...WIDTH };
  try {
    // Scope the proposed cuts to one synchronous sheet. Keep all mesh indices.
    for (const [key, cut] of Object.entries(cuts)) {
      const top = key as Look['top'];
      Object.assign(CUT, { [top]: { ...CUT[top], ...cut } });
    }
    LEG.baggy = [.014, .034, .032, .086, 'denim'];
    WIDTH.baggy = [.116, .093];
    WIDTH.cargo = [.11, .089];
    WIDTH.trackpants = [.104, .081];
    const models: Model[] = studies.map(([, seed, clothes], i) => {
      const adult = lookFor({ seed, kind: 'civ', first: 'Leon' });
      const look = wear(adult, { top: 'tee', topColor: white, trim: white, under: white, print: 'plain', word: '', legPrint: 'plain',
        bottom: 'baggy', bottomColor: blue, shoe: 'hightop', shoes: white, neckwear: 'none', neckColor: gold,
        hairKind: 'short', hat: 'none', hatColor: ink, turn: 0, shades: 0, bag: 'none', watch: 1, earrings: 0,
        mouth: 'none', prop: 'none', mask: 0, gloves: 0, dye: 0, ink: 0, tall: 1, ...clothes });
      const angle = i % 2 ? -.24 : .24;
      const model: Model = { look, seed: (i+.6)/16, t: i*.23, yaw: angle, pose: { gaze: 1, look: -angle*.6, lookUp: .18 } };
      if (view === 'back') model.yaw = Math.PI - angle;
      if (view === 'walk') Object.assign(model, { yaw: .84, clip: 'walk', t: .17 });
      if (view === 'sit') Object.assign(model, { yaw: -.67, pose: { sit: 1, seat: .46 } });
      if (view === 'fight') Object.assign(model, { yaw: .93, clip: 'punch', t: .27, pose: { fist: 1 } });
      return model;
    });
    return (window as Window & { sheet?: (models: Model[], settings: Record<string, number | boolean>) => unknown }).sheet!(models, { w: 1440, h: 2400, cols: 4, tiles: true, high: 2.16, aim: .92, lod });
  } finally {
    Object.assign(CUT, saved);
    Object.assign(WIDTH, widths);
    Object.assign(LEG, legs);
  }
}
