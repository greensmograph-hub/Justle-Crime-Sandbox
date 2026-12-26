import * as THREE from 'three';
import { LIGHT, daylight, lightUniforms } from './light';
import { buildTextureArray } from './textures';

/** Shared look: vertices snap to the low-resolution grid, each face is lit flat, colour is dithered to 15 bits. */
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
  /** Two boxes cut out of the built city, each x0, z0, x1, z1, and how high each goes: a garage with its door. Nothing while the height is 0. */
  uHole: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uHoleY: { value: new THREE.Vector2(-1e4, -1e4) },
  ...lightUniforms,
};
const SNAP = /* glsl */ `
  vec4 snapped(vec4 p) { if (p.w > 0.0) { p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; } return p; }`;

export function worldMaterial(side: THREE.Side = THREE.FrontSide, /** Drawn whole where the city has a hole cut in it. */ whole = false): THREE.ShaderMaterial {
  uniforms.uTex.value ??= buildTextureArray();
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: whole ? { ...uniforms, uHoleY: { value: new THREE.Vector2(-1e4, -1e4) } } : uniforms, vertexColors: true, side,
    vertexShader: /* glsl */ `
      in vec3 aData; // texture layer, glow, how much the instance colour applies
      uniform vec2 uGrid;
      out vec2 vUv; out vec3 vCol; out float vGlow; out float vDist; flat out float vLayer; flat out float vCut; out vec2 vGround; out vec3 vWorld;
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
        vec4 mv = modelViewMatrix * p; vWorld = (modelMatrix * p).xyz;
        vDist = length(mv.xyz); vUv = uv; vLayer = aData.x; vCut = aData.z; vGround = position.xz; vGlow = aData.y / 255.0;
        gl_Position = snapped(projectionMatrix * mv);
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uTex; uniform float uFogFar; uniform vec4 uShaft, uHole[2]; uniform vec2 uHoleY; ${LIGHT}
      in vec2 vUv; in vec3 vCol; in float vGlow; in float vDist; flat in float vLayer; flat in float vCut; in vec2 vGround; in vec3 vWorld;
      out vec4 frag;
      void main() {
        // A single test for almost every pixel of every frame: nothing is that low while no hole is cut.
        if (vWorld.y < uHoleY.x && ((all(greaterThan(vWorld.xz, uHole[0].xy)) && all(lessThan(vWorld.xz, uHole[0].zw))) || (vWorld.y < uHoleY.y && all(greaterThan(vWorld.xz, uHole[1].xy)) && all(lessThan(vWorld.xz, uHole[1].zw))))) discard;
        if (vCut > 1.5 && vCut < 3.5) { vec4 r = vCut > 2.5 ? uShaft : uLot; if (all(greaterThan(vGround, r.xy)) && all(lessThan(vGround, r.zw)) && dot(vGround, uSlant.xy) < uSlant.z) discard; }
        vec4 t = texture(uTex, vec3(vUv.x, -vUv.y, vLayer));
        if (vCut > 3.5) { // leaves or wire, with nothing between them
          vec2 d = mod(floor(gl_FragCoord.xy), 2.0); if (t.a < (vCut > 4.5 ? 0.15 + 0.2 * d.x + 0.4 * abs(d.x - d.y) : 0.5)) discard; t.a = 1.0;
        }
        vec3 n = vCut > 3.5 ? vec3(0.0, 0.8, 0.0) : facing(vWorld), light = lightAt(vWorld, n, vGlow); // leaves catch the sun from any side
        vec3 c = t.rgb * vCol * light;
        if (t.a < 0.6) {
          vec2 cell = floor(vUv);
          float lit = step(0.52, fract(sin(dot(cell, vec2(12.9898, 78.233)) + floor(vCol.g * 24.0 + 0.5) * 3.7) * 43758.5453));
          c = mix(t.rgb * (light + 0.12), vec3(1.0, 0.78, 0.42), lit * uNight);
        }
        float f = clamp(vDist / uFogFar, 0.0, 1.0);
        frag = vec4(mix(c, haze((vWorld - cameraPosition) / vDist), f * f), 1.0);
      }`,
  });
}

/** Light that hangs in the air or lies on the pavement, drawn additively in one call: a halo round every street lamp (kind 0) and the spill from lit shop windows (kind 1). */
export function glowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `in float aKind; uniform float uNight; flat out float vKind; out vec2 vUv; out float vDist; out vec3 vCol;
      void main() {
        vec4 mv; if (uNight < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        if (aKind < 0.5) { mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xyz *= 1.0 - 0.4 / max(1.0, length(mv.xyz)); mv.xy += position.xz * 2.6; } else mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vKind = aKind; vUv = uv; vCol = instanceColor; vDist = length(mv.xyz); gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `uniform float uNight, uFogFar; flat in float vKind; in vec2 vUv; in float vDist; in vec3 vCol; out vec4 frag;
      void main() {
        float a; if (vKind < 0.5) { a = max(0.0, 1.0 - length(vUv - 0.5) * 2.0); a = a * a * 0.5; } else a = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x) * vUv.y * vUv.y * 0.6;
        frag = vec4(vCol * a * uNight * max(0.0, 1.0 - vDist / uFogFar), 1.0);
      }`,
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
      glslVersion: THREE.GLSL3, depthTest: false, uniforms: { uMap: { value: this.target.texture }, uSize: { value: new THREE.Vector2() }, uDust: { value: 0 } },
      vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `uniform sampler2D uMap; uniform vec2 uSize; uniform float uDust; in vec2 vUv; out vec4 frag;
        const float B[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
        void main(){ ivec2 p = ivec2(vUv * uSize); vec3 c = texelFetch(uMap, p, 0).rgb;
          c = mix(c, c * vec3(0.94, 0.82, 0.64) + vec3(0.09, 0.065, 0.035), uDust * 0.75); // a film of brown dust
          c += (B[(p.x & 3) + (p.y & 3) * 4] / 16.0 - 0.47) / 31.0;
          frag = vec4(floor(clamp(c, 0.0, 1.0) * 31.0 + 0.5) / 31.0, 1.0); }`,
    }));
    this.quad.frustumCulled = false; this.post.add(this.quad);
  }
  /** How brown with dust the air is, 0 to 1. */
  set dust(v: number) { (this.quad.material as THREE.ShaderMaterial).uniforms.uDust.value = v; }
  resize(w: number, h: number, camera: THREE.PerspectiveCamera) {
    this.gl.setPixelRatio(1);
    // The canvas stays small; the browser scales it up with hard pixels.
    const H = Math.min(this.lines, h), W = Math.max(1, Math.round((H * w) / h));
    this.gl.setSize(W, H, false); this.target.setSize(W, H);
    uniforms.uGrid.value.set(W / 2, H / 2);
    ((this.quad.material as THREE.ShaderMaterial).uniforms.uSize.value as THREE.Vector2).set(W, H);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  /** Builds the shaders for part of a scene in the background, as they will be needed when drawn. Resolves once they are ready. */
  prepare(part: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene) {
    const was = this.gl.getRenderTarget(); this.gl.setRenderTarget(this.target);
    const done = this.gl.compileAsync(part, camera, scene); this.gl.setRenderTarget(was); return done;
  }
  /** `before` can draw into textures of its own first. */
  render(scene: THREE.Scene, camera: THREE.Camera, before?: () => void) {
    this.gl.info.reset(); before?.();
    this.gl.setRenderTarget(this.target); this.gl.setClearColor(uniforms.uFog.value, 1); this.gl.clear(); this.gl.render(scene, camera);
    this.gl.setRenderTarget(null); this.gl.render(this.post, this.cam);
  }
}

export function setTimeOfDay(h: number) { uniforms.uNight.value = daylight(h, uniforms.uFog.value, uniforms.uAmbient.value); }
