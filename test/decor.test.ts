import { describe, expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { THEMES, decorPlaces, redecorate, themeOf, themePrice } from '../src/sim/decor';
import { Sim } from '../src/sim/sim';
import { lotOf } from '../src/world/city';
import { planOf } from '../src/world/interior';

const start = () => { const sim = new Sim(7); return { sim, c: sim.city }; };

describe('wall and floor themes', () => {
  it('charges once for each look in a place, and can always go back', () => {
    const { sim } = start(), shop = sim.state.biz.find(b => b.faction === -1)!;
    expect(redecorate(sim, shop.lot, 'brick').ok).toBe(false);
    shop.faction = 0; shop.status = 'owned'; expect(decorPlaces(sim)).toContain(shop.lot);
    const price = themePrice(sim, shop.lot); sim.state.dirty = price * 2;
    expect(redecorate(sim, shop.lot, 'brick').ok).toBe(true); expect(sim.state.dirty).toBe(price);
    expect(redecorate(sim, shop.lot, null).ok).toBe(true); expect(redecorate(sim, shop.lot, 'brick').ok).toBe(true); expect(sim.state.dirty).toBe(price);
    expect(redecorate(sim, shop.lot, 'marble').ok).toBe(true); expect(sim.state.dirty).toBe(0);
    expect(redecorate(sim, shop.lot, 'fresh').ok).toBe(false); expect(sim.state.x.decor.on[shop.lot]).toBe('marble');
  });
  it('redraws the rooms of a place without moving anything', () => {
    const { c } = start(), home = c.home, level = planOf(c, lotOf(home)).levels.find(l => l.rooms.some(r => r.place === home))!;
    const build = (id?: string) => buildLevel(c, planOf(c, lotOf(home)), level, p => p === home, p => (p === home ? themeOf(id) : undefined));
    const plain = build(), themed = build('parlour');
    expect(themed.solids).toEqual(plain.solids); expect(themed.triangles).toBe(plain.triangles);
    expect(themed.geometry.getAttribute('aData').array).not.toEqual(plain.geometry.getAttribute('aData').array);
  });
  it('has a look for each name and a name for each look', () => expect(new Set(THEMES.map(t => t.id)).size).toBe(THEMES.length));
});
