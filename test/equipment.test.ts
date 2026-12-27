import { expect, it } from 'vitest';
import { drawBreakable, SIZE } from '../src/render/breakables';
import { MeshBuilder } from '../src/render/mesh';
import { Shape } from '../src/render/shape';
import { equipmentOf } from '../src/sim/shopfit';
import type { BizKind } from '../src/world/city';

const shops: BizKind[] = ['corner', 'garden', 'print', 'bar', 'diner', 'laundry', 'garage', 'chop', 'gym', 'barber', 'tattoo', 'cycles', 'gallery', 'jewelry', 'pawn', 'phones', 'video', 'streetwear', 'records', 'checks', 'gas', 'liquor'];

it('keeps each new model inside its fixture and adds only the six cracks when hit', () => {
  for (const biz of shops) equipmentOf(biz).forEach(({ kind, name }, slot) => {
    if (kind === 'screen' || kind === 'jukebox' || name === 'repair stand') return;
    const { w, d, h } = SIZE[kind];
    let count = 0;
    for (const stage of [0, 1]) {
      const m = new MeshBuilder();
      drawBreakable(new Shape(m, 0, 0, 0), kind, stage, 27, biz, slot);
      const g = m.build();
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      expect(Math.min(min.x, min.y, min.z), name).toBeGreaterThanOrEqual(-0.0001);
      expect(Math.max(max.x - w, max.y - h, max.z - d), name).toBeLessThan(0.0001);
      const triangles = g.index!.count / 3;
      if (!stage) count = triangles;
      else expect(triangles, name).toBe(count + 12);
      g.dispose();
    }
  });
});
