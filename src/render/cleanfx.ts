/**
 * What the tools leave behind them: the damp shine a mop leaves, which dries away, and the sprayer's clouds rolling out
 * and hanging in the air. Two fixed pools, one draw call each. Grime itself is render/dirt.ts, bits thrown up are
 * render/juice.ts.
 */
import * as THREE from 'three';
import type { Game } from '../game/game';
import { CLOUD, STREAK, cloudAt, cloudSize, cloudsOf, streaksOf } from '../game/dirt';
import { GrimeMesh, grimeMaterial, type V3 } from './grime';

const CLOUDS = 40, SPECKS = 5;

export class CleanView {
  readonly group = new THREE.Group();
  private wet: THREE.Mesh; private damp = new GrimeMesh(); private gas: THREE.Points; private drawn = 0;

  constructor() {
    this.wet = new THREE.Mesh(this.damp.geometry, grimeMaterial());
    this.wet.frustumCulled = false; this.wet.visible = false; this.wet.renderOrder = 2;
    const g = new THREE.BufferGeometry(), n = CLOUDS * SPECKS;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aFade', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
    this.gas = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uScale: { value: 400 } },
      vertexShader: 'attribute float aSize; attribute float aFade; uniform float uScale; varying float vFade; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(uScale * 0.7, aSize * uScale / max(0.2, -mv.z)); vFade = aFade * smoothstep(0.15, 0.7, -mv.z); }',
      fragmentShader: 'varying float vFade; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.2, 1.0, d)) * vFade; if (a < 0.01) discard; gl_FragColor = vec4(0.74, 0.86, 0.5, a); }',
    }));
    this.gas.frustumCulled = false; this.gas.visible = false;
    this.group.add(this.wet, this.gas);
  }

  update(g: Game, height: number) {
    this.streaks(g);
    this.clouds(g, height);
  }

  private streaks(g: Game) {
    const list = streaksOf(g);
    if (!list.length && !this.drawn) return;
    this.drawn = list.length;
    this.damp.clear();
    for (const s of list) {
      const k = 1 - s.t / STREAK, c = Math.cos(s.turn), q = Math.sin(s.turn), [nx, ny, nz] = s.n;
      // Two edges lying on the surface: across the way the player was facing, and along it or up a wall.
      const a: V3 = ny > 0.5 ? [c * 0.34, 0, -q * 0.34] : [-nz * 0.34, 0, nx * 0.34], b: V3 = ny > 0.5 ? [-q * 0.17, 0, -c * 0.17] : [0, 0.17, 0];
      const at = (i: number, j: number): V3 => [s.x + a[0] * i + b[0] * j + nx * 0.012, s.y + a[1] * i + b[1] * j + ny * 0.012, s.z + a[2] * i + b[2] * j + nz * 0.012];
      // Four quarters round a middle, so the edges fade to nothing.
      for (const [i, j] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const p = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], alpha = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => (x === 0 && y === 0 ? 0.3 * k : 0));
        this.damp.quad(p, [[0, 0], [1, 0], [1, 1], [0, 1]], 'white', 0xbfe4ff, alpha, 0.9);
      }
    }
    this.wet.geometry = this.damp.build(this.wet.geometry);
    this.wet.visible = list.length > 0;
  }

  private clouds(g: Game, height: number) {
    const list = cloudsOf(g);
    this.gas.visible = list.length > 0;
    if (!list.length) return;
    const geo = this.gas.geometry, pos = geo.getAttribute('position') as THREE.BufferAttribute, size = geo.getAttribute('aSize') as THREE.BufferAttribute, fade = geo.getAttribute('aFade') as THREE.BufferAttribute;
    (this.gas.material as THREE.ShaderMaterial).uniforms.uScale.value = height;
    let n = 0;
    for (let i = 0; i < list.length && i < CLOUDS; i++) {
      const c = list[i], [x, y, z] = cloudAt(c), r = cloudSize(c), k = c.t / CLOUD.life;
      for (let j = 0; j < SPECKS; j++, n++) {
        const s = j * 2.4 + c.x1 * 7 + c.z1 * 3, roll = s + c.t * (j % 2 ? 1.1 : -0.9);
        pos.setXYZ(n, x + Math.cos(roll) * r * 0.45, y + Math.sin(s * 1.7 + c.t * 1.3) * r * 0.22 + c.t * 0.05, z + Math.sin(roll) * r * 0.45);
        size.setX(n, r * (0.7 + (j % 3) * 0.22));
        fade.setX(n, 0.27 * Math.min(1, c.t * 12) * (1 - k * k));
      }
    }
    geo.setDrawRange(0, n);
    pos.needsUpdate = size.needsUpdate = fade.needsUpdate = true;
  }
}
