// Run (await import('./eraStreet.ts')).street() in the people preview console.
import { lookFor, wear } from '../../../src/render/peopleLooks';
import { STREETWEAR } from '../../../src/render/streetwear';
import type { Model } from './preview';

const seeds = [71, 52, 37, 22, 86, 15, 68, 40, 39, 74, 30, 19, 32, 7, 13, 64];

export function street(view = 'front', lod = 0) {
  const models: Model[] = STREETWEAR.map((clothes, i) => {
    const adult = lookFor({ seed: seeds[i], kind: 'civ', first: 'Leon' });
    const look = wear(adult, { hairKind: 'short', prop: 'none', tall: 1, ...clothes });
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
