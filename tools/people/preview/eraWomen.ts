// Preview only. In tools/people/preview/ run (await import('./eraWomen.ts')).street().
import { lookFor, wear } from '../../../src/render/peopleLooks';
import type { Look } from '../../../src/render/peopleWear';
import type { Model } from './preview';

const white = 0xf7f4eb, ink = 0x1c1920, berry = 0x862744, red = 0xc52833, gold = 0xe7b753;
const base = {
  topColor: white, bottom: 'jeans', bottomColor: 0x415878, print: 'plain', trim: white, under: white,
  shoe: 'hightop', shoes: white, legPrint: 'plain', hat: 'none', hatColor: ink, turn: 0,
  neckwear: 'none', neckColor: gold, bag: 'none', ink: 0, earrings: 2, shades: 0, mask: 0,
  watch: 0, prop: 'none', gloves: 0, dye: 0, mouth: 'none', word: '', tall: 1,
} satisfies Partial<Look>;
export const studies: [string, number, Partial<Look>][] = [
  ['Tangerine', 71, { top: 'denim', topColor: 0xee5829, bottom: 'wideCargo', bottomColor: 0x294470, hairKind: 'curls', neckwear: 'pendant' }],
  ['Indigo swing', 52, { top: 'tank', topColor: 0x312351, bottom: 'wideJeans', bottomColor: 0x7775a1, hairKind: 'bob', shoes: 0xf4c7da, neckwear: 'chain' }],
  ['Melon stripe', 30, { top: 'crop', print: 'hoops', topColor: 0xf48878, trim: 0xffd8af, bottom: 'flares', bottomColor: 0x617da0, hairKind: 'bun', shades: 2, watch: 1 }],
  ['Sky blue', 58, { top: 'crop', topColor: 0xa5d9ec, print: 'graphic', trim: 0xe66452, bottom: 'jeans', bottomColor: 0x325070, hairKind: 'tail', hair: 0x764326, bag: 'tote', bagColor: 0x953765 }],
  ['Plum knit', 37, { top: 'long', print: 'graphic', trim: 0x71558c, bottom: 'skirt', bottomColor: 0x403451, hat: 'watchcap', hatColor: 0x655489, hairKind: 'shoulder', shoe: 'heelboot', shoes: ink }],
  ['Merlot 18', 86, { top: 'courtJersey', topColor: berry, print: 'number', word: '18', trim: 0xddd6df, bottom: 'skirt', bottomColor: ink, hat: 'beret', hairKind: 'tail', shoe: 'boot', shoes: ink }],
  ['Black cherry', 41, { top: 'crop', topColor: ink, print: 'yoke', trim: 0x592139, bottom: 'flares', bottomColor: 0x242439, hairKind: 'tail', neckwear: 'chain', bag: 'fanny', bagColor: 0xc6b69c }],
  ['Bucket red', 15, { top: 'crop', topColor: 0x22272a, hat: 'bucket', hatColor: red, bottom: 'leggings', bottomColor: red, hairKind: 'bob', neckwear: 'pendant', shoes: ink }],
  ['Vinyl stripe', 17, { top: 'widePolo', topColor: 0x252229, print: 'stripes', trim: 0x9c2936, bottom: 'shorts', bottomColor: ink, hairKind: 'puffs', hair: 0x322118, neckwear: 'rope' }],
  ['Red line', 19, { top: 'tank', topColor: red, bottom: 'wideCargo', bottomColor: 0x323634, hairKind: 'bun', neckwear: 'rope', shoe: 'combat', shoes: ink }],
  ['Cherry wash', 25, { top: 'crop', topColor: 0xc22032, bottom: 'flares', bottomColor: 0x608ec4, hairKind: 'braids', shades: 1, shoe: 'boot', shoes: 0xbb7740 }],
  ['Sunset check', 55, { top: 'flannel', topColor: 0xd8463d, print: 'plaid', trim: 0x3b2542, under: 0xf8a085, bottom: 'mini', bottomColor: ink, hairKind: 'topknot', shoe: 'heelboot', shoes: ink }],
  ['Lagoon', 74, { top: 'crop', topColor: 0x15888b, print: 'number', word: '62', bottom: 'mini', bottomColor: 0x17161d, hairKind: 'pixie', shoe: 'combat', shoes: ink }],
  ['Apricot plaid', 68, { top: 'blouse', topColor: 0xed9458, bottom: 'longskirt', bottomColor: 0x9c4228, legPrint: 'plaid', trim: 0xf6b65e, hairKind: 'spikes', neckwear: 'pendant', shoe: 'boot', shoes: 0x7b3821 }],
  ['Cayenne', 64, { top: 'tank', topColor: 0xb32b25, bottom: 'wideJeans', bottomColor: 0x625d56, hairKind: 'cornrows', bag: 'fanny', bagColor: 0xed822e, watch: 1, shoe: 'boot', shoes: 0xa06135 }],
  ['Pink crush', 32, { top: 'crop', topColor: 0xb02d74, trim: 0xf792b8, print: 'yoke', hat: 'cap', hatColor: 0xe13f91, turn: .48, hairKind: 'braids', bottom: 'baggy', bottomColor: 0x253148, neckwear: 'chain' }],
];

export function street(view = 'front', lod = 0) {
  const models: Model[] = studies.map(([, seed, outfit], i) => {
    const adult = lookFor({ seed, kind: 'civ', first: 'Rosa' });
    const look = wear(adult, { ...base, ...outfit });
    const angle = i % 2 ? -.24 : .24;
    const model: Model = { look, seed: (i+.6)/16, t: i*.23, yaw: angle, pose: { gaze: 1, look: -angle*.6, lookUp: .18 } };
    if (view === 'back') model.yaw = Math.PI - angle;
    if (view === 'walk') Object.assign(model, { yaw: .84, clip: 'walk', t: .17 });
    if (view === 'sit') Object.assign(model, { yaw: -.67, pose: { sit: 1, seat: .46 } });
    if (view === 'fight') Object.assign(model, { yaw: .93, clip: 'punch', t: .27, pose: { fist: 1 } });
    return model;
  });
  return (window as Window & { sheet?: (models: Model[], settings: Record<string, number | boolean>) => unknown }).sheet!(models, { w: 1440, h: 2400, cols: 4, tiles: true, high: 2.16, aim: .92, lod });
}
