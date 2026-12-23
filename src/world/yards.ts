import { Rng } from '../core/rng';
import { SIDEWALK, type Block, type District, type FenceKind, type Lot, type Prop, type Strip } from './city';

/** How far one panel of each reaches along a run, in metres. */
const REACH: Record<FenceKind, number> = { rails: 2, picket: 2.16, chain: 2.68, slabs: 2.95, brick: 4, gate: 0, shutgate: 0 };

/**
 * Fences, walls and bushes, added once the rest of the city stands. It draws from its own random numbers, so everything
 * else about a city stays as it was. People and cars out for a walk or a drive don't look where they are going, so
 * nothing here goes on a pavement or a road, and every run is short, with gaps to walk through.
 */
export function yards(seed: number, blocks: Block[], districts: District[], lots: Lot[], props: readonly Prop[], cars: readonly { x: number; z: number }[], blocked: (x: number, z: number, g: number) => boolean): Prop[] {
  const rng = new Rng(seed ^ 0x3c6ef372), out: Prop[] = [];
  for (const b of blocks) {
    if (b.kind === 'dock' || b.kind === 'water' || b.kind === 'hill' || b.cut || b.yard || districts[b.district].kind === 'suburb') continue;
    const near = (p: { x: number; z: number }) => p.x > b.x0 - 3 && p.x < b.x1 + 3 && p.z > b.z0 - 3 && p.z < b.z1 + 3;
    const area = districts[b.district].kind, here = props.filter(near), parked = cars.filter(near), mine = lots.filter(l => l.block === b.id);
    const inside: Strip = { x0: b.x0 + SIDEWALK + 0.3, x1: b.x1 - SIDEWALK - 0.3, z0: b.z0 + SIDEWALK + 0.3, z1: b.z1 - SIDEWALK - 0.3 };
    /** Whether a panel this long fits here, with room to pass between it and anything else. */
    const fits = (x: number, z: number, along: boolean, long: number) => {
      const w = along ? long / 2 : 0.15, d = along ? 0.15 : long / 2, clear = (px: number, pz: number, g: number) => Math.abs(px - x) > w + g || Math.abs(pz - z) > d + g;
      return !blocked(x, z, long / 2) && here.every(p => clear(p.x, p.z, p.kind === 'container' ? 5 : 0.9)) && parked.every(c => clear(c.x, c.z, 2.9))
        && mine.every(l => x + w < l.x0 - 2.1 || x - w > l.x1 + 2.1 || z + d < l.z0 - 2.1 || z - d > l.z1 + 2.1);
    };
    /** Panels end to end from one point to another, leaving out any that don't fit. */
    const run = (kind: FenceKind, along: boolean, at: number, from: number, to: number) => {
      const long = REACH[kind], n = Math.floor((to - from) / long), start = (from + to - n * long) / 2;
      for (let i = 0; i < n; i++) { const t = start + (i + 0.5) * long, x = along ? t : at, z = along ? at : t; if (fits(x, z, along, long)) out.push({ kind: 'fence', fence: kind, x, z, s: 1, face: along ? 1 : 3, tint: rng.next() }); }
    };
    if (b.kind === 'park') {
      const kind = area === 'rowhouse' || area === 'oldtown' ? 'picket' : 'rails';
      for (const [along, at, a, c] of [[true, inside.z0, inside.x0, inside.x1], [true, inside.z1, inside.x0, inside.x1], [false, inside.x0, inside.z0, inside.z1], [false, inside.x1, inside.z0, inside.z1]] as const) {
        if (rng.chance(0.3)) continue; // open on this side
        const gate = (a + c) / 2 + rng.range(-3, 3); run(kind, along, at, a + 2.5, gate - 2); run(kind, along, at, gate + 2, c - 2.5);
      }
    } else if (b.kind === 'lot') {
      const mid = (b.z0 + b.z1) / 2; for (const x of [inside.x0, inside.x1]) { run('chain', false, x, inside.z0 + 1, mid - 2.5); run('chain', false, x, mid + 2.5, inside.z1 - 1); }
    } else {
      const kind: FenceKind = area === 'industrial' || area === 'projects' ? 'slabs' : 'brick';
      for (let want = rng.int(1, 2), tries = 14; want > 0 && tries > 0; tries--) {
        const along = rng.chance(0.5), long = REACH[kind] * rng.int(1, 2), x = rng.range(inside.x0 + 12, inside.x1 - 12), z = rng.range(inside.z0 + 10, inside.z1 - 10), n = out.length;
        if (!fits(x, z, along, long)) continue; const m = along ? x : z; run(kind, along, along ? z : x, m - long / 2 - 0.01, m + long / 2 + 0.01);
        if (out.length > n) { here.push(...out.slice(n)); want--; }
      }
    }
    // Bushes give way, so they only need to keep clear of what they would hide.
    const fences = out.filter(near);
    for (let n = b.kind === 'park' ? 14 : 0; n > 0; n--) {
      const x = rng.range(inside.x0 + 1, inside.x1 - 1), z = rng.range(inside.z0 + 1, inside.z1 - 1);
      if (blocked(x, z, 0.5) || [...here, ...fences].some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < 2.2)) continue;
      out.push({ kind: 'bush', x, z, s: rng.range(0.8, 1.3), tint: rng.next() });
    }
  }
  return out;
}

/**
 * Picket fences round the back yards of the houses in the suburbs: down both sides from the house and across the
 * middle of the block, with a way in left beside the house and one panel open at the back.
 */
export function backGardens(seed: number, blocks: Block[], districts: District[], lots: Lot[], props: readonly Prop[], blocked: (x: number, z: number, g: number) => boolean): Prop[] {
  const rng = new Rng(seed ^ 0x1b873593), out: Prop[] = [], long = REACH.picket;
  for (const l of lots) {
    const b = blocks[l.block]; if (!l.yard || districts[b.district].kind !== 'suburb') continue;
    const mid = (b.z0 + b.z1) / 2, away = l.face ? -1 : 1, back = l.face ? l.z0 : l.z1, deep = (mid - back) * away, open = rng.int(0, Math.floor((l.x1 - l.x0) / long) - 1);
    if (deep < long + 1) continue;
    const put = (x: number, z: number, along: boolean) => {
      const there = (p: Prop) => (p.x - x) ** 2 + (p.z - z) ** 2 < 1.4;
      if (!blocked(x, z, long / 2) && !out.some(there) && !props.some(there)) out.push({ kind: 'fence', fence: 'picket', x, z, s: 1, face: along ? 1 : 3, tint: 0.5 });
    };
    // Sides start a panel's width clear of the house, which is the way round from the drive.
    for (const x of [l.x0, l.x1]) for (let n = Math.floor((deep - 1.2) / long), i = 0; i < n; i++) put(x, mid - away * (i + 0.5) * long, false);
    for (let n = Math.floor((l.x1 - l.x0) / long), i = 0; i < n; i++) if (i !== open) put(l.x0 + (l.x1 - l.x0 - n * long) / 2 + (i + 0.5) * long, mid, true);
  }
  return out;
}
