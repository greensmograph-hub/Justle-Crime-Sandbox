import * as THREE from 'three';
import { HAZE } from './light';
import { uniforms } from './psx';

/** The sky, drawn last and only where nothing stands in front of it: haze at the horizon, drifting cloud, the sun, and stars at night. */
export function sky(): THREE.Mesh {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 1, 3, -1, 1, -1, 3, 1], 3));
  const clock = { value: 0 }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uClock: clock }, depthWrite: false, depthFunc: THREE.LessEqualDepth,
    vertexShader: 'out vec3 vDir; void main() { vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0); vDir = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(position.xy, 0.999999, 1.0); }',
    fragmentShader: /* glsl */ `uniform float uNight, uClock, uCloud; in vec3 vDir; out vec4 frag; ${HAZE}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
      void main() {
        vec3 d = normalize(vDir), c = haze(d);
        if (d.y > 0.02) {
          vec2 p = d.xz / (d.y + 0.16) * 1.5 + uClock * 0.006; float n = noise(p) * 0.55 + noise(p * 2.3 + 7.0) * 0.3 + noise(p * 5.1) * 0.15, cloud = smoothstep(0.42 - 0.46 * uCloud, 0.78 - 0.36 * uCloud, n) * smoothstep(0.10, 0.42, d.y);
          vec2 q = d.xz / (d.y + 0.35) * 90.0; c += vec3(0.75, 0.8, 0.9) * step(0.9965, hash(floor(q))) * smoothstep(0.6, 1.0, uNight) * smoothstep(0.12, 0.4, d.y) * (1.0 - cloud);
          c = mix(c, uFog * (0.75 - 0.2 * uCloud * n) + uSunCol * 0.32, cloud * (0.62 - 0.3 * uNight + 0.2 * uCloud));
          float s = dot(d, uSun); c += uSunCol * (smoothstep(0.9985, 0.9992, s) * 1.6 + pow(max(0.0, s), 90.0) * 0.5) * (1.0 - cloud * 0.7);
        }
        c *= 1.0 - 0.8 * smoothstep(-0.25, -0.5, d.y); // looking down there is only ground, so a hairline gap under a door must not shine
        frag = vec4(c, 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 0.5; m.onBeforeRender = () => { clock.value = performance.now() / 1000; };
  return m;
}
