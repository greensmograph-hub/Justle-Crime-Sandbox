import { expect, it } from 'vitest';
import { FURN, type FurnKind } from '../src/sim/data';
import { isTieredTech, type TechTier } from '../src/sim/tiers';
import { Shape } from '../src/render/shape';
import { MeshBuilder } from '../src/render/mesh';
import { furniture } from '../src/render/furniture';

const equipment = (Object.keys(FURN) as FurnKind[]).filter(isTieredTech);

function model(kind: FurnKind, tier?: TechTier, active = false) {
  const mesh = new MeshBuilder();
  const shape = new Shape(mesh, 0, 0, 0);
  shape.lite = active;
  furniture(shape, kind, { tier, growing: active ? 0.6 : 0, done: active ? 1 : 0, ink: 3, bare: active && kind === 'fan', over: active && kind === 'vent' });
  return mesh.build();
}

function same(a: ArrayLike<number>, b: ArrayLike<number>) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

it('keeps untiered saves on the standard model', () => {
  for (const kind of equipment) {
    const old = model(kind), standard = model(kind, 2);
    for (const key of Object.keys(old.attributes)) {
      expect.soft(same(old.attributes[key].array, standard.attributes[key].array), kind + ' ' + key).toBe(true);
    }
  }
});

it('changes the shape between tiers without expanding the placement footprint', () => {
  for (const kind of equipment) {
    const { w, d } = FURN[kind];
    for (const active of [false, true]) {
      const models = ([1, 2, 3] as const).map(tier => model(kind, tier, active));
      for (const g of models) g.computeBoundingBox();
      const { min, max } = models[1].boundingBox!;
      for (const [i, g] of models.entries()) {
        const b = g.boundingBox!, label = kind + ' tier ' + (i + 1);
        expect.soft(b.min.x, label).toBeGreaterThanOrEqual(Math.min(0, min.x) - 1e-5);
        expect.soft(b.min.z, label).toBeGreaterThanOrEqual(Math.min(0, min.z) - 1e-5);
        expect.soft(b.max.x, label).toBeLessThanOrEqual(Math.max(w, max.x) + 1e-5);
        expect.soft(b.max.z, label).toBeLessThanOrEqual(Math.max(d, max.z) + 1e-5);
        if (!active) for (const other of models.slice(0, i)) {
          expect.soft(same(g.attributes.position.array, other.attributes.position.array), label).toBe(false);
        }
      }
    }
  }
});
