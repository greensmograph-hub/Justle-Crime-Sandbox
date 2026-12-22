import * as THREE from 'three';
import { buildTextureArray } from './textures';

/** Shared look: vertices snap to the low-resolution grid, light is baked per vertex, colour is dithered to 15 bits. */
export const uniforms = {
  uTex: { value: null as THREE.Texture | null },
  uGrid: { value: new THREE.Vector2(160, 120) },
  uAmbient: { value: new THREE.Color(1, 1, 1) },
  uFog: { value: new THREE.Color(0.5, 0.5, 0.5) },
  uFogFar: { value: 150 },
  uNight: { value: 0 },
  /** x0, z0, x1, z1 of the building the player is in, and of its stairwell. Ground and roof are cut away there. */
  uLot: { value: new THREE.Vector4(0, 0, -1, -1) }, uShaft: { value: new THREE.Vector4(0, 0, -1, -1) },
  /** The slanted wall of a corner building: x, z and distance. Ground on the far side of it stays. */
  uSlant: { value: new THREE.Vector3(0, 0, 1) },
};
const SNAP = /* glsl */ `
  vec4 snapped(vec4 p) { if (p.w > 0.0) { p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; } return p; }`;

export function worldMaterial(side: THREE.Side = THREE.FrontSide): THREE.ShaderMaterial {
  uniforms.uTex.value ??= buildTextureArray();
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, vertexColors: true, side,
    vertexShader: /* glsl */ `
      in vec3 aData; // texture layer, glow, how much the instance colour applies
      uniform vec2 uGrid;
      out vec2 vUv; out vec3 vCol; out float vGlow; out float vDist; flat out float vLayer; flat out float vCut; out vec2 vGround;
      ${SNAP}
      void main() {
        vec4 p = vec4(position, 1.0);
        vCol = color;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vCol *= mix(vec3(1.0), instanceColor, aData.z);
        #endif
        vec4 mv = modelViewMatrix * p;
        vDist = length(mv.xyz); vUv = uv; vLayer = aData.x; vCut = aData.z; vGround = position.xz; vGlow = aData.y / 255.0;
        gl_Position = snapped(projectionMatrix * mv);
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uTex; uniform vec3 uAmbient; uniform vec3 uFog; uniform float uFogFar; uniform float uNight; uniform vec4 uLot; uniform vec4 uShaft; uniform vec3 uSlant;
      in vec2 vUv; in vec3 vCol; in float vGlow; in float vDist; flat in float vLayer; flat in float vCut; in vec2 vGround;
      out vec4 frag;
      void main() {
        if (vCut > 1.5 && vCut < 3.5) { vec4 r = vCut > 2.5 ? uShaft : uLot; if (all(greaterThan(vGround, r.xy)) && all(lessThan(vGround, r.zw)) && dot(vGround, uSlant.xy) < uSlant.z) discard; }
        vec4 t = texture(uTex, vec3(vUv.x, -vUv.y, vLayer));
        if (vCut > 3.5) { // leaves or wire, with nothing between them
          vec2 d = mod(floor(gl_FragCoord.xy), 2.0); if (t.a < (vCut > 4.5 ? 0.15 + 0.2 * d.x + 0.4 * abs(d.x - d.y) : 0.5)) discard; t.a = 1.0;
        }
        vec3 light = max(uAmbient, vec3(1.0, 0.93, 0.78) * vGlow);
        vec3 c = t.rgb * vCol * light;
        if (t.a < 0.6) {
          vec2 cell = floor(vUv);
          float lit = step(0.52, fract(sin(dot(cell, vec2(12.9898, 78.233)) + floor(vCol.g * 24.0 + 0.5) * 3.7) * 43758.5453));
          c = mix(t.rgb * (light + 0.12), vec3(1.0, 0.78, 0.42), lit * uNight);
        }
        float f = clamp(vDist / uFogFar, 0.0, 1.0);
        frag = vec4(mix(c, uFog, f * f), 1.0);
      }`,
  });
}

/** Pools of light under street lamps, drawn additively in one call. */
export function glowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `uniform vec2 uGrid; out vec2 vUv; out float vDist; ${SNAP}
      void main() { vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vUv = uv; vDist = length(mv.xyz); gl_Position = snapped(projectionMatrix * mv); }`,
    fragmentShader: /* glsl */ `uniform float uNight; uniform float uFogFar; in vec2 vUv; in float vDist; out vec4 frag;
      void main() { float a = max(0.0, 1.0 - length(vUv - 0.5) * 2.0); frag = vec4(vec3(1.0, 0.72, 0.36) * a * 0.55 * uNight * max(0.0, 1.0 - vDist / uFogFar), 1.0); }`,
  });
}

export class PsxRenderer {
  readonly gl: THREE.WebGLRenderer;
  readonly target: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh; private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private post = new THREE.Scene();
  lines = 540;
  constructor(canvas: HTMLCanvasElement) {
    THREE.ColorManagement.enabled = false;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.gl.info.autoReset = false;
    this.target = new THREE.WebGLRenderTarget(320, 240, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, uniforms: { uMap: { value: this.target.texture }, uSize: { value: new THREE.Vector2() } },
      vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `uniform sampler2D uMap; uniform vec2 uSize; in vec2 vUv; out vec4 frag;
        const float B[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
        void main(){ ivec2 p = ivec2(vUv * uSize); vec3 c = texelFetch(uMap, p, 0).rgb;
          c += (B[(p.x & 3) + (p.y & 3) * 4] / 16.0 - 0.47) / 31.0;
          frag = vec4(floor(clamp(c, 0.0, 1.0) * 31.0 + 0.5) / 31.0, 1.0); }`,
    }));
    this.quad.frustumCulled = false; this.post.add(this.quad);
  }
  resize(w: number, h: number, camera: THREE.PerspectiveCamera) {
    this.gl.setPixelRatio(1);
    // The canvas stays small; the browser scales it up with hard pixels.
    const H = Math.min(this.lines, h), W = Math.max(1, Math.round((H * w) / h));
    this.gl.setSize(W, H, false); this.target.setSize(W, H);
    uniforms.uGrid.value.set(W / 2, H / 2);
    ((this.quad.material as THREE.ShaderMaterial).uniforms.uSize.value as THREE.Vector2).set(W, H);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  render(scene: THREE.Scene, camera: THREE.Camera) {
    this.gl.info.reset();
    this.gl.setRenderTarget(this.target); this.gl.setClearColor(uniforms.uFog.value, 1); this.gl.clear(); this.gl.render(scene, camera);
    this.gl.setRenderTarget(null); this.gl.render(this.post, this.cam);
  }
}

const KEYS: [number, number, number][] = [ // hour, sky and fog colour, ambient colour
  [0, 0x0d1018, 0x3a4258], [5, 0x141722, 0x424a60], [6.5, 0x8a6a5c, 0xa8917f], [9, 0xa3a79f, 0xf2ece0], [16, 0xaaa694, 0xfff2dc], [18.5, 0xa65f3c, 0xc98f68], [20.5, 0x1d1a28, 0x4c4a62], [24, 0x0d1018, 0x3a4258],
];
const a = new THREE.Color(), b = new THREE.Color();
export function setTimeOfDay(h: number) {
  let i = 0; while (KEYS[i + 1][0] < h && i < KEYS.length - 2) i++;
  const t = (h - KEYS[i][0]) / (KEYS[i + 1][0] - KEYS[i][0]);
  uniforms.uFog.value.copy(a.setHex(KEYS[i][1])).lerp(b.setHex(KEYS[i + 1][1]), t);
  uniforms.uAmbient.value.copy(a.setHex(KEYS[i][2])).lerp(b.setHex(KEYS[i + 1][2]), t);
  uniforms.uNight.value = h < 6 || h > 19.5 ? 1 : h < 7.5 ? 1 - (h - 6) / 1.5 : h > 18 ? (h - 18) / 1.5 : 0;
}
