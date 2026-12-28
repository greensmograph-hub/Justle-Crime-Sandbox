import * as THREE from 'three';
import type { Weather } from '../sim/weather';
import { uniforms } from './psx';

/**
 * What the weather looks like. It only turns the lights and the haze that every material already shares, so no big shader
 * changes, and adds one draw of falling rain round the eye.
 */
const DROPS = 2600;
const grey = new THREE.Color(), lit = new THREE.Color();
const wash = (c: THREE.Color, k: number) => { const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; return c.lerp(grey.setRGB(l * 0.97, l, l * 1.05), k); };

export class WeatherLook {
  readonly mesh: THREE.LineSegments;
  private eye = { value: new THREE.Vector3() }; private time = { value: 0 };
  /** Lightning: how bright it still is, seconds to the next strike, and to the thunder of the last one. */
  private flash = 0; private next = 8; private roll = 0;
  constructor() {
    const at = new Float32Array(DROPS * 6), end = new Float32Array(DROPS * 2);
    // Scattered by a fixed rule, so every game has the same rain and nothing draws on Math.random.
    const part = (n: number) => n - Math.floor(n);
    for (let i = 0; i < DROPS; i++) { const p = [part(i * 0.754877), part(i * 0.569840), part(i * 0.362341 + 0.13)]; at.set(p, i * 6); at.set(p, i * 6 + 3); end[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uEye: this.eye, uTime: this.time }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `in float aEnd; uniform vec3 uEye, uSlant; uniform vec4 uLot; uniform float uRoofY, uTime; out float vDist;
        const vec3 BOX = vec3(34.0, 18.0, 34.0);
        void main() {
          vec3 p = position * BOX; p.y -= uTime * (15.0 + 5.0 * position.x);
          vec3 w = uEye + mod(p - uEye + BOX * 0.5, BOX) - BOX * 0.5;
          // Nothing falls under the ground, or inside the building the player is in or beside.
          bool under = w.y < 0.1 || (w.y < uRoofY + 0.3 && all(greaterThan(w.xz, uLot.xy)) && all(lessThan(w.xz, uLot.zw)) && dot(w.xz, uSlant.xy) < uSlant.z);
          vec4 mv = viewMatrix * vec4(w + vec3(0.05, 0.55, 0.02) * aEnd, 1.0); vDist = length(mv.xyz);
          gl_Position = under ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uDay; in float vDist; out vec4 frag;
        void main() { frag = vec4(uDay * vec3(0.62, 0.7, 0.82) + 0.12, 0.38 * max(0.0, 1.0 - vDist / 24.0) * smoothstep(0.4, 1.6, vDist)); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 1;
  }
  /** After the time of day has set the lights. `view` is how far one can see on a clear day. Returns true when thunder is heard. */
  update(w: Weather, view: number, eye: THREE.Vector3, dt: number): boolean {
    const u = uniforms, gloom = Math.max(0, w.cloud - 0.35) / 0.65, dim = 1 - 0.16 * gloom - 0.14 * w.rain;
    u.uCloud.value = gloom;
    wash(u.uFog.value, Math.max(gloom * 0.85, w.fog * 0.7)).multiplyScalar(dim + 0.12 * w.fog);
    u.uZenith.value.lerp(lit.copy(u.uFog.value).multiplyScalar(1 - 0.22 * gloom), Math.max(gloom * 0.8, w.fog * 0.9));
    wash(u.uAmbient.value, gloom * 0.5).multiplyScalar(1 + 0.08 * gloom - 0.16 * w.rain);
    u.uSunCol.value.multiplyScalar(1 - Math.max(gloom * 0.92, w.fog * 0.85));
    u.uDay.value.copy(u.uAmbient.value).lerp(lit.copy(u.uAmbient.value).add(u.uSunCol.value), 0.45);
    u.uFogFar.value = view * (1 - 0.55 * w.fog - 0.22 * w.rain);
    let thunder = false;
    if (this.roll > 0 && (this.roll -= dt) <= 0) thunder = true;
    if (w.rain > 0.7 && (this.next -= dt) <= 0) { this.next = 9 + Math.random() * 22; this.flash = 1; this.roll = 0.5 + Math.random() * 2.5; }
    if (this.flash > 0.01) {
      this.flash *= Math.exp(-7 * dt); const k = this.flash * (0.6 + 0.4 * Math.sin(this.flash * 40));
      for (const c of [u.uFog.value, u.uZenith.value, u.uAmbient.value]) c.addScalar(k * 0.5);
    }
    this.mesh.visible = w.rain > 0.02; this.mesh.geometry.setDrawRange(0, Math.round(DROPS * Math.min(1, w.rain)) * 2);
    this.eye.value.copy(eye); this.time.value = (performance.now() / 1000) % 3600;
    return thunder;
  }
}
