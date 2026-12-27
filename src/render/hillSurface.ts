import { Rng } from '../core/rng';
import type { Strip } from '../world/city';
import type { CityBuilder } from './cityKit';

type Style = 'rolling' | 'ridges' | 'warped';
const style: Style = 'warped';
const smooth = (u: number) => u * u * (3 - 2 * u);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function hash(x: number, z: number) {
  let n = Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x5f356495);
  n = Math.imul(n ^ n >>> 16, 0x7feb352d);
  n = Math.imul(n ^ n >>> 15, 0x846ca68b);
  return (n ^ n >>> 16) / 2147483648;
}

function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j);
  return mix(mix(hash(i,j), hash(i+1,j), u), mix(hash(i,j+1), hash(i+1,j+1), u), v);
}

// Evaluate only when building the mesh. All slopes use the same world-space field.
function relief(mode: Style, x: number, z: number) {
  if (mode === 'warped') {
    const dx = 19 * noise(x/29, z/29), dz = 19 * noise(x/29+31, z/29-17);
    x += dx; z += dz;
  }
  const a = noise(x/24,z/24), b = noise((x+z)/18,(z-x)/18), c = noise(x/7,z/7);
  if (mode === 'ridges') return 1 - 2.6 * Math.abs(.75*a + .34*b + .18*c);
  return (a + .53*b + .24*c) * (mode === 'rolling' ? .79 : .94);
}

// Include both edges of the house pad as grid lines so no triangle cuts across it.
function axis(lo: number, hi: number, pad: number) {
  const stops = pad ? [lo,lo+pad,hi-pad,hi] : [lo,hi];
  const out = [lo];
  for (let i=1; i<stops.length; i++) {
    const a = stops[i-1], b = stops[i], n = Math.max(pad ? 2 : 3, Math.ceil((b-a)/5.4));
    for (let j=1; j<=n; j++) out.push(mix(a,b,j/n));
  }
  return out;
}

export function surface(m: CityBuilder, seed: number, s: Strip, h: number, pad = 0) {
  const rng = new Rng(seed ^ 0x57e8221);
  const ox = rng.range(-5000,5000), oz = rng.range(-5000,5000);
  const xs = axis(s.x0,s.x1,pad), zs = axis(s.z0,s.z1,pad);
  const nx = xs.length-1, nz = zs.length-1;
  const heights = xs.map((x,i) => zs.map((z,j) => {
    if (!i || !j || i === nx || j === nz) return 0;
    const n = relief(style,x+ox,z+oz);
    if (pad) {
      const u = Math.min(1, Math.min(x-s.x0,s.x1-x,z-s.z0,s.z1-z)/pad);
      return h * Math.min(1,Math.max(.04,u + 1.24*n*u*(1-u)));
    }
    const u = 2*i/nx-1, v = 2*j/nz-1;
    const dome = Math.pow((1-u*u)*(1-v*v),.83);
    return h * Math.max(.08,Math.min(1,dome*(.79+.33*n)+.23*n*(1-dome)));
  }));
  const ids = xs.map((x,i) => zs.map((z,j) => {
    const l = Math.max(0,i-1), r = Math.min(nx,i+1), t = Math.max(0,j-1), b = Math.min(nz,j+1);
    const dx = (heights[r][j]-heights[l][j])/(xs[r]-xs[l]);
    const dz = (heights[i][b]-heights[i][t])/(zs[b]-zs[t]);
    const slope = Math.hypot(dx,dz);
    m.pen({tex:'grass',color:slope > .98 ? 0xb8a785 : slope > .62 ? 0xc8bf90 : 0xdbe2b4});
    return m.vert(x,heights[i][j],z,x/5,-z/5,Math.min(1.1,(.95+.27*dx+.16*dz)/Math.hypot(1,.65*slope)));
  }));
  // Keep the diagonal connected to the interior at all four corners.
  const flip = (i: number,j: number) => i === 0 && j === 0 || i === nx-1 && j === nz-1;
  for (let i=0;i<nx;i++) for (let j=0;j<nz;j++) {
    const a=ids[i][j], b=ids[i][j+1], c=ids[i+1][j+1], d=ids[i+1][j];
    if (flip(i,j)) { m.tri(a,b,c); m.tri(a,c,d); }
    else { m.tri(a,b,d); m.tri(d,b,c); }
  }
  // Barycentric interpolation on the actual faces, including the pad boundary.
  return (x: number,z: number) => {
    const i = Math.max(0,xs.findIndex(a=>a>=x)-1), j = Math.max(0,zs.findIndex(a=>a>=z)-1);
    const u=(x-xs[i])/(xs[i+1]-xs[i]), v=(z-zs[j])/(zs[j+1]-zs[j]);
    const a=heights[i][j], b=heights[i][j+1], c=heights[i+1][j+1], d=heights[i+1][j];
    if (flip(i,j)) return u<v ? a*(1-v)+b*(v-u)+c*u : a*(1-u)+d*(u-v)+c*v;
    return u+v<1 ? a*(1-u-v)+b*v+d*u : c*(u+v-1)+b*(1-u)+d*(1-v);
  };
}
