/**
 * Flat paint that can be partly see-through: grime being wiped off a floor, and the damp the mop leaves. Lit by the same
 * light as everything else, with an alpha at every corner, which the world's own material has not got.
 */
import * as THREE from 'three';
import { LIGHT } from './light';
import { uniforms } from './psx';
import { layer, type Layer } from './textures';

export type V3 = [number, number, number];

export function grimeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uSense: { value: 0 }, uPulse: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
      in vec4 aColor; in vec2 aData; // texture layer and glow
      uniform vec2 uGrid;
      out vec2 vUv; out vec4 vCol; out float vGlow; out float vDist; flat out float vLayer; out vec3 vWorld;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0); vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vCol = aColor; vUv = uv; vLayer = aData.x; vGlow = aData.y; vDist = length(mv.xyz);
        vec4 p = projectionMatrix * mv; if (p.w > 0.0) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; gl_Position = p;
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uTex; uniform float uFogFar, uSense, uPulse; ${LIGHT}
      in vec2 vUv; in vec4 vCol; in float vGlow; in float vDist; flat in float vLayer; in vec3 vWorld;
      out vec4 frag;
      void main() {
        vec4 t = texture(uTex, vec3(vUv.x, -vUv.y, vLayer));
        float a = t.a * vCol.a; if (a < 0.02) discard;
        vec3 c = t.rgb * vCol.rgb * lightAt(vWorld, facing(vWorld), vGlow);
        // What has been missed lights up.
        float show = uSense * (0.65 + 0.35 * sin(uPulse * 7.0));
        c = mix(c, vec3(0.35, 1.0, 0.85), show); a = mix(a, min(1.0, a * 2.2 + 0.15), show);
        float f = clamp(vDist / uFogFar, 0.0, 1.0);
        frag = vec4(mix(c, uFog, f * f), a);
      }`,
  });
}

const grow = <T extends Float32Array | Uint32Array>(a: T, need: number): T => {
  if (need <= a.length) return a;
  const b = new (a.constructor as new (n: number) => T)(Math.max(need, a.length * 2)); b.set(a as never); return b;
};

/** Quads with a colour and an alpha at each corner. */
export class GrimeMesh {
  readonly geometry = new THREE.BufferGeometry();
  // Kept from one drawing to the next, so wiping does not allocate them afresh each time.
  private pos = new Float32Array(3072); private uv = new Float32Array(2048); private col = new Float32Array(4096); private dat = new Float32Array(2048); private idx = new Uint32Array(2048);
  private n = 0;
  get triangles() { return this.n / 2; }
  clear() { this.n = 0; }
  quad(p: V3[], uv: [number, number][], tex: Layer, color: number, alpha: number[], glow: number) {
    const n = this.n, l = layer(tex), r = ((color >> 16) & 255) / 255, g = ((color >> 8) & 255) / 255, b = (color & 255) / 255, q = n / 4;
    this.pos = grow(this.pos, (n + 4) * 3); this.uv = grow(this.uv, (n + 4) * 2); this.col = grow(this.col, (n + 4) * 4); this.dat = grow(this.dat, (n + 4) * 2); this.idx = grow(this.idx, (q + 1) * 6);
    for (let i = 0; i < 4; i++) {
      const v = n + i;
      this.pos[v * 3] = p[i][0]; this.pos[v * 3 + 1] = p[i][1]; this.pos[v * 3 + 2] = p[i][2];
      this.uv[v * 2] = uv[i][0]; this.uv[v * 2 + 1] = uv[i][1];
      this.col[v * 4] = r; this.col[v * 4 + 1] = g; this.col[v * 4 + 2] = b; this.col[v * 4 + 3] = alpha[i];
      this.dat[v * 2] = l; this.dat[v * 2 + 1] = glow;
    }
    const at = q * 6;
    this.idx[at] = n; this.idx[at + 1] = n + 1; this.idx[at + 2] = n + 2; this.idx[at + 3] = n; this.idx[at + 4] = n + 2; this.idx[at + 5] = n + 3;
    this.n += 4;
  }
  /** A new geometry of what has been drawn. The old one is let go. */
  build(old: THREE.BufferGeometry): THREE.BufferGeometry {
    old.dispose();
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4));
    g.setAttribute('aData', new THREE.BufferAttribute(this.dat.slice(0, n * 2), 2));
    g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, (n / 4) * 6), 1));
    return g;
  }
}
