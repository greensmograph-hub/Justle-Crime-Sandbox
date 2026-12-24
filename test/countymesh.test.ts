import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Colliders } from '../src/game/physics';
import { buildCity, visitCounty } from '../src/render/cityMesh';
import { Glass } from '../src/render/glass';
import { Sim } from '../src/sim/sim';

/** A canvas that swallows whatever is drawn on it, for the shop signs. */
const blank = (): unknown => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' ? 10 : blank()), set: () => true, apply: () => blank() });

describe("the county's meshes", () => {
  it('are built on the first visit, with its walls there from the start', () => {
    const doc = globalThis as { document?: unknown }, had = doc.document; doc.document = { createElement: () => blank() };
    const s = new Sim(7), city = s.city, walls = new Colliders(); let boxes = 0; const add = walls.add.bind(walls); walls.add = (...a) => { boxes++; return add(...a); };
    const mat = new THREE.MeshBasicMaterial(), group = buildCity(city, mat, walls, new Glass(3000)); doc.document = had;
    // Signs and numbers go by the whole list of buildings and are made at load, in materials of their own.
    const out = () => group.children.filter(m => { if (!(m instanceof THREE.Mesh) || m.material !== mat) return false; m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.min.x > city.country!.west - 120; }).length, before = boxes;
    expect(out()).toBe(0); expect(before).toBeGreaterThan(0);
    const made = visitCounty(group);
    expect(made.length).toBeGreaterThan(30); expect(out()).toBeGreaterThan(30); expect(boxes).toBe(before);
    expect(visitCounty(group)).toEqual([]);
  });
});
