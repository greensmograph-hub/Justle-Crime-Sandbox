import type { Strip } from '../world/city';
import type { CityBuilder } from './cityKit';
import { Rng } from '../core/rng';
import { relief, turf } from './hillSurface';
import { boulder } from './boulder';
import { crown } from './street';
import { PLANTS } from '../assets/trees';
import { Shape } from './shape';

// Preview switch for the two road cuts.
const shrubs = PLANTS.filter(p => p.grows === 'bush');
const rock = typeof location !== 'undefined' && new URLSearchParams(location.search).get('edge') === 'rock';
type Batch = { full: CityBuilder; lite: CityBuilder };
export type Pad = { bounds: Strip; inset: number; h: number };
const smooth = (t: number) => t * t * (3 - 2 * t);
const dist = (x: number, z: number, s: Strip) =>
  Math.max(0, s.x0 - x, x - s.x1) ** 2 + Math.max(0, s.z0 - z, z - s.z1) ** 2;

// A common grid through the exact boundaries of the union and every house pad.
// Add a short first step for the steep toe of the bank.
function axis(parts: Strip[], pads: Strip[], a: 'x0' | 'z0', b: 'x1' | 'z1') {
  const cuts = new Set(parts.flatMap(s => [s[a], s[b]]));
  const marks = [...new Set([...cuts, ...pads.flatMap(s => [s[a], s[b]])])].sort((x,y) => x-y);
  const values = [marks[0]];
  for (let n = 1; n < marks.length; n++) {
    const l = marks[n-1], r = marks[n];
    const u = cuts.has(l) && r-l > 3 ? l + 1 : l, v = cuts.has(r) && r-l > 3 ? r - 1 : r;
    if (u > l) values.push(u);
    const steps = Math.ceil((v-u)/5.5);
    for (let j = 1; j < steps; j++) values.push(u + (v-u)*j/steps);
    if (v < r) values.push(v);
    values.push(r);
  }
  return values;
}

export function townGrade(seed: number, parts: Strip[], houses: Pad[], batch: (s: Strip) => Batch) {
  const pads = houses.map(({bounds: s, inset: d, h}) => ({
    x0:s.x0+d, x1:s.x1-d, z0:s.z0+d, z1:s.z1-d, h, d
  }));
  const xs = axis(parts, pads, 'x0','x1'), zs = axis(parts, pads, 'z0','z1'), stride = zs.length;
  const cells = new Set<number>(), rim: Strip[] = [];
  for (const s of parts) {
    for (let i = xs.indexOf(s.x0); xs[i] < s.x1; i++)
      for (let j = zs.indexOf(s.z0); zs[j] < s.z1; j++) cells.add(i*stride+j);
  }
  for (const k of cells) {
    const i = Math.floor(k/stride), j = k%stride;
    const x0 = xs[i], x1 = xs[i+1], z0 = zs[j], z1 = zs[j+1];
    if (!cells.has(k-1)) rim.push({x0,x1,z0,z1:z0});
    if (!cells.has(k+1)) rim.push({x0,x1,z0:z1,z1});
    if (!cells.has(k-stride)) rim.push({x0,x1:x0,z0,z1});
    if (!cells.has(k+stride)) rim.push({x0:x1,x1,z0,z1});
  }
  const rng = new Rng(seed ^ 0x57e8221), ox = rng.range(-5000,5000), oz = rng.range(-5000,5000);
  const heights = new Float32Array(xs.length*stride), depths = heights.slice();
  for (const k of cells) {
    if (!cells.has(k-1) || !cells.has(k-stride) || !cells.has(k-stride-1)) continue;
    const x = xs[Math.floor(k/stride)], z = zs[k%stride];
    let d = Infinity;
    for (const s of rim) d = Math.min(d, dist(x,z,s));
    d = depths[k] = Math.sqrt(d);
    const broad = relief(ox+x*.35,oz+z*.35), detail = relief(ox+x*1.7,oz+z*1.7);
    const toe = rock ? .87 + .47*detail : .47 + .32*detail;
    const grade = Math.min(1,d/(46 + 7*detail));
    let y = Math.min(1,d) * toe + grade*(2-grade)*(18 + 7*broad);
    for (const p of pads) {
      const blend = smooth(Math.min(1, Math.sqrt(dist(x,z,p))/(p.d-1)));
      y = p.h + (y-p.h)*blend;
    }
    heights[k] = Math.min(26,y);
  }
  const y = (k:number) => heights[k] || 0;
  const flip = (k:number) => y(k)+y(k+stride+1) > y(k+1)+y(k+stride);
  const indices = new Map<CityBuilder, Map<number,number>>();
  function vertex(m:CityBuilder, k:number) {
    let ids = indices.get(m);
    if (!ids) indices.set(m, ids = new Map());
    const old = ids.get(k);
    if (old !== undefined) return old;
    const i = Math.floor(k/stride), j = k%stride, x = xs[i], z = zs[j];
    const dx = (y(k+stride)-y(k-stride))/((xs[i+1]??x)-(xs[i-1]??x));
    const dz = (y(k+1)-y(k-1))/((zs[j+1]??z)-(zs[j-1]??z));
    const slope = Math.hypot(dx,dz);
    const exposure = relief(ox+x,oz+z);
    m.pen({tex:'grass', color:turf(slope,exposure,y(k)/4,0xffffff)});
    const id = m.vert(x,y(k),z,x/5,-z/5,Math.max(.46,Math.min(1.1,(.98+.27*dx+.16*dz)/Math.hypot(1,.65*slope))));
    ids.set(k,id);
    return id;
  }
  for (const k of cells) {
    const i = Math.floor(k/stride), j = k%stride, x = xs[i], z = zs[j];
    const {full,lite} = batch({x0:x,x1:xs[i+1],z0:z,z1:zs[j+1]});

    const r =
      depths[k]>4 && depths[k]<20 && rng.chance(.026) && pads.every(p=>dist(x,z,p)>9) ? rng.range(1,2.6) : 0;
    for (const m of [full,lite]) {
      const a=vertex(m,k), b=vertex(m,k+1), c=vertex(m,k+stride+1), d=vertex(m,k+stride);
      if (flip(k)) { m.tri(a,b,c); m.tri(a,c,d); }
      else { m.tri(a,b,d); m.tri(d,b,c); }
      if (r) boulder(m,x,y(k),z,r,seed^k);
    }
  }
  function sample(x:number,z:number) {
    const i=xs.findIndex(v=>v>x)-1, j=zs.findIndex(v=>v>z)-1, k=i*stride+j;
    if (i<0 || j<0 || !cells.has(k)) return 0;
    const u=(x-xs[i])/(xs[i+1]-xs[i]), v=(z-zs[j])/(zs[j+1]-zs[j]);
    const a=y(k), b=y(k+1), c=y(k+stride+1), d=y(k+stride);
    if (flip(k)) return u<v ? a*(1-v)+b*(v-u)+c*u : a*(1-u)+d*(u-v)+c*v;
    return u+v<1 ? a*(1-u-v)+b*v+d*u : c*(u+v-1)+b*(1-u)+d*(1-v);
  }

  // Bury clusters along the downhill side of each exposed cut.
  for (const s of rim) {
    const x = (s.x0+s.x1)/2, z = (s.z0+s.z1)/2;
    const span = s.x1-s.x0 + s.z1-s.z0;
    if (span < 1.5 || Math.min(x-xs[0], xs.at(-1)!-x, z-zs[0], zs.at(-1)!-z) < .1) continue;
    const dx = s.x0 === s.x1 ? (sample(x+.4,z)>0 ? 1 : -1) : 0;
    const dz = dx ? 0 : (sample(x,z+.4)>0 ? 1 : -1);
    const {full,lite} = batch(s);
    const cluster = relief(ox+x*1.5,oz+z*1.5);
    for (let a = -span/2+.65; a<span/2; a+=rng.range(1.1,2)) {
      const stone = rock && rng.chance(.8+cluster*.52);
      if (!stone && rng.chance(.4+cluster*.4)) continue;
      const r = stone ? rng.range(.68,1.48) : rng.range(.55,1.24);
      const d = r + rng.range(0,.26);
      const px=x+dx*d+dz*a, pz=z+dz*d+dx*a;
      const h=sample(px,pz);
      if (!h) continue;
      const plant=rng.pick(shrubs), id=rng.int(0,65535);
      for (const m of [full,lite]) {
        if (stone) boulder(m,px,h*.93,pz,r,id);
        else crown(new Shape(m,px,h*.56,pz,1,0,0,1,0),plant,r,-.23,r*.88/plant.half,m===full?3:2);
      }
    }
  }
  return sample;
}

// Local +z looks down the approaching road.
export function roadEnd(m:CityBuilder, x:number,z:number,dx:number,dz:number) {
  const s = new Shape(m,x,0,z,dz,-dx,dx,dz,0);
  if (rock) {
    for (let n=-3; n<=3; n++) {
      const r = 1.36+.45*Math.sin(n*4+1);
      boulder(m,x-dx*r+n*dz*1.3,1.58,z-dz*r-n*dx*1.3,r,715+n);
    }
    return;
  }
  const steel = s.tex('steel',0xbec3bc), post = s.tex('panel',0x695847);
  for (let n=-4;n<=4;n+=2) s.box(n-.09,0,-.32,n+.09,1.03,-.14,post);
  s.box(-4.3,.6,-.15,4.3,.96,-.04,steel);
  s.box(-.06,.92,-.21,.06,2.28,-.11,steel);
  s.box(-.52,1.5,-.12,.52,2.28,-.05,s.tex('panel',0xffbf21));
  const ink=s.tex('panel',0x241f16);
  s.face(-.07,1.62,.07,2.1,0,ink);
  s.face(-.36,2.08,.36,2.18,0,ink);
}
