import { describe, expect, it } from 'vitest';
import { FOOD_TRUCKS, addFoodTruckPanels, foodTruckStyle, type FoodTruckAtlas } from '../src/render/foodTrucks';
import { PAINTS } from '../src/sim/tune';
import { Panels, type Cell, type Sheet } from '../src/render/signkit';
import * as THREE from 'three';

describe('food trucks', () => {
  it('defines at least 5 distinct made-up adult food trucks', () => {
    expect(FOOD_TRUCKS.length).toBeGreaterThanOrEqual(5);
    expect(new Set(FOOD_TRUCKS.map(t => t.id)).size).toBe(FOOD_TRUCKS.length);
    expect(new Set(FOOD_TRUCKS.map(t => t.name)).size).toBe(FOOD_TRUCKS.length);
    expect(new Set(FOOD_TRUCKS.map(t => t.emblem)).size).toBe(FOOD_TRUCKS.length);
    expect(new Set(FOOD_TRUCKS.map(t => t.paint)).size).toBe(FOOD_TRUCKS.length);
    for (const t of FOOD_TRUCKS) {
      expect(t.paint).toBeGreaterThanOrEqual(0);
      expect(t.paint).toBeLessThan(PAINTS.length);
      expect(t.menu.length).toBe(4);
      for (const [item, price] of t.menu) {
        expect(item.length).toBeGreaterThan(2);
        expect(price).toMatch(/^\$\d+$/);
      }
      expect(`${t.name} ${t.short} ${t.tagline}`).not.toMatch(/mcdonald|burger king|wendy|kfc|taco bell|starbucks|dunkin|subway|panda express|school|kid|child|teen/i);
    }
  });

  it('picks the same truck style deterministically from tint', () => {
    const tints = [0.001, 0.123, 0.25, 0.417, 0.684, 0.899, 0.999];
    for (const tint of tints) {
      const a = foodTruckStyle(tint);
      const b = foodTruckStyle(tint);
      expect(a).toBe(b);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(FOOD_TRUCKS.length);
    }
    const seen = new Set(Array.from({ length: 60 }, (_, i) => foodTruckStyle(i / 60)));
    expect(seen.size).toBe(FOOD_TRUCKS.length);
  });

  it('emits finite outward-facing panels covering front, both sides, rear, awning, menu and lit hatch', () => {
    const cell: Cell = { x: 2, y: 2, w: 64, h: 32, draw: null };
    const panels = new Panels();
    const fakeAtlas = {
      trucks: FOOD_TRUCKS.map(() => ({
        street: cell, serve: cell, rear: cell, brow: cell, awning: cell,
        valance: cell, menu: cell, roof: cell, hatch: cell, counter: cell, counterEdge: cell,
      })),
    } as unknown as FoodTruckAtlas;
    const fakeSheet = { uv: () => [0, 0, 1, 1] as [number, number, number, number] } as unknown as Sheet;
    addFoodTruckPanels(panels, fakeAtlas, 10, 0, -5, Math.PI * 0.5, 0.25);
    expect(panels.count).toBe(17);
    const mesh = panels.build(fakeSheet, new THREE.MeshBasicMaterial());
    const pos = mesh.geometry.attributes.position.array as Float32Array;
    const lit = mesh.geometry.attributes.aLit.array as Float32Array;
    expect(Array.from(pos).every(Number.isFinite)).toBe(true);
    expect(Math.max(...Array.from(lit))).toBeGreaterThanOrEqual(0.95);
    expect(Math.min(...Array.from(lit))).toBeGreaterThanOrEqual(0.45);
    mesh.geometry.dispose();
  });
});
