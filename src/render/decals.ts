import * as THREE from 'three';
import { Rng } from '../core/rng';
import { MARKS, type Heap, type Mark, type MarkKind } from '../world/litter';
import { LIGHT } from './light';
import type { MeshBuilder } from './mesh';
import * as M from './models';
import { uniforms } from './psx';
import { Shape } from './shape';

/** The sheet has one square picture for each kind of mark, this many pixels wide, in rows of six. */
const CELL = 128, COLS = 6, ROWS = Math.ceil(MARKS.length / COLS);
/** Marks fade out between these distances, in metres, and are looked up afresh after the player has moved `STEP`. */
const FULL = 38, GONE = 56, STEP = 6, MAX = 2200;

type Ctx = CanvasRenderingContext2D;
/** Draws one picture in a square 100 units wide, clear of its edges. */
function draw(kind: MarkKind, g: Ctx, r: Rng) {
  const N = (a: number, b: number) => r.range(a, b), dot = (x: number, y: number, s: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); };
  const line = (pts: number[], c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };
  const crack = (x: number, y: number, a: number, n: number, w: number) => { const p = [x, y]; for (let i = 0; i < n; i++) { a += N(-0.7, 0.7); x += Math.cos(a) * N(4, 9); y += Math.sin(a) * N(4, 9); if (x < 5 || x > 95 || y < 5 || y > 95) break; p.push(x, y); if (w > 0.8 && r.chance(0.3)) crack(x, y, a + r.pick([-1, 1]) * N(0.6, 1.3), n >> 1, w * 0.6); } if (p.length > 2) { line(p.map(v => v + 0.7), 'rgba(255,255,255,.16)', w); line(p, 'rgba(12,12,14,.78)', w); } };
  const blot = (x: number, y: number, s: number, c: string, rough = 0.25, squash = 1) => { g.fillStyle = c; g.beginPath(); const a = N(0, 6), b = N(0, 6); for (let i = 0; i <= 28; i++) { const t = (i / 28) * Math.PI * 2, q = s * (1 + rough * (Math.sin(t * 3 + a) * 0.5 + Math.sin(t * 5 + b) * 0.35 + Math.sin(t * 2 + b) * 0.4)); g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q * squash); } g.fill(); };
  const soft = (x: number, y: number, s: number, c: string) => { const k = g.createRadialGradient(x, y, 0, x, y, s); k.addColorStop(0, c); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - s, y - s, s * 2, s * 2); };
  const turned = (x: number, y: number, a: number, f: () => void) => { g.save(); g.translate(x, y); g.rotate(a); f(); g.restore(); };
  const rect = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  /** A sheet of paper with its shadow, a crease and some print. */
  const sheet = (x: number, y: number, w: number, h: number, c: string, print: string | null) => turned(x, y, N(0, 6.3), () => { rect(-w / 2 + 1.2, -h / 2 + 1.6, w, h, 'rgba(0,0,0,.38)'); rect(-w / 2, -h / 2, w, h, c); if (print) { rect(-w / 2 + 2, -h / 2 + 2, w - 4, h * 0.16, print); for (let i = 0; i < 5; i++) for (const s of [0, 1]) rect(-w / 2 + 2 + (s * w) / 2, -h / 2 + h * 0.28 + i * h * 0.13, w / 2 - 4, h * 0.05, 'rgba(50,50,54,.55)'); } line([-w / 2, h * 0.05, w / 2, -h * 0.04], 'rgba(0,0,0,.22)', 0.8); });
  switch (kind) {
    case 'crack': crack(8, 50, 0, 18, 1.7); break;
    case 'web': for (let i = 0; i < 6; i++) crack(50, 50, i * 1.05 + N(-0.3, 0.3), 9, 1.5); for (const q of [16, 29]) { const p: number[] = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * 6.283, s = q * N(0.8, 1.2); p.push(50 + Math.cos(a) * s, 50 + Math.sin(a) * s); } line(p, 'rgba(14,14,16,.55)', 1); } break;
    case 'pothole': blot(50, 50, 34, 'rgba(120,118,112,.5)'); blot(50, 50, 29, 'rgba(24,23,22,.94)'); blot(52, 54, 22, 'rgba(58,54,48,.9)'); for (let i = 0; i < 60; i++) dot(50 + N(-22, 22), 52 + N(-20, 20), N(0.6, 2), r.chance(0.5) ? 'rgba(130,124,112,.8)' : 'rgba(16,16,16,.7)'); for (let i = 0; i < 26; i++) dot(50 + N(-42, 42), 50 + N(-40, 40), N(0.5, 1.4), 'rgba(110,106,98,.8)'); break;
    case 'patch': turned(50, 50, 0.03, () => { rect(-42, -40, 84, 80, 'rgba(30,30,33,.72)'); g.strokeStyle = 'rgba(8,8,10,.85)'; g.lineWidth = 2.4; g.strokeRect(-42, -40, 84, 80); }); for (let i = 0; i < 180; i++) dot(N(9, 91), N(11, 89), 0.6, r.chance(0.5) ? 'rgba(150,150,150,.3)' : 'rgba(0,0,0,.4)'); break;
    case 'oil': soft(50, 50, 46, 'rgba(10,9,8,.55)'); blot(48, 50, 26, 'rgba(10,9,8,.72)', 0.35); blot(56, 46, 14, 'rgba(6,6,8,.8)', 0.3); blot(44, 54, 9, 'rgba(70,60,110,.22)', 0.4); blot(47, 53, 6, 'rgba(60,120,100,.22)', 0.4); for (let i = 0; i < 9; i++) dot(50 + N(-40, 40), 50 + N(-40, 40), N(0.8, 2.6), 'rgba(10,9,8,.7)'); break;
    case 'drips': for (let i = 0; i < 46; i++) dot(50 + N(-1, 1) * N(0, 22), N(6, 94), N(0.8, 5) * r.next() + 0.8, 'rgba(12,11,10,.62)'); break;
    case 'puddle': blot(50, 50, 38, 'rgba(26,28,30,.42)', 0.3, 0.85); blot(50, 50, 33, 'rgba(52,64,76,.8)', 0.3, 0.85); blot(46, 45, 18, 'rgba(128,148,166,.5)', 0.4, 0.6); line([34, 60, 48, 63, 60, 60], 'rgba(200,215,225,.35)', 1.5); break;
    case 'manhole': dot(50, 50, 46, 'rgba(20,20,22,.9)'); dot(50, 50, 42, '#55534f'); for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y < 18) { rect(47 + x * 9, 47 + y * 9, 6, 6, (x + y) & 1 ? '#6d6a64' : '#3b3a38'); } g.strokeStyle = '#75726c'; g.lineWidth = 2; g.beginPath(); g.arc(50, 50, 40, 0, 7); g.stroke(); dot(50, 20, 2.4, '#111'); dot(50, 80, 2.4, '#111'); break;
    case 'drain': rect(2, 4, 96, 92, '#4a4a4a'); rect(6, 10, 88, 80, '#0a0a0b'); for (let i = 0; i < 9; i++) rect(8 + i * 10, 8, 4.5, 84, '#66645f'); rect(6, 46, 88, 7, '#5a5854'); break;
    case 'skid': for (const x of [14, 76]) { const p: number[] = []; for (let i = 0; i <= 10; i++) p.push(x + Math.sin(i * 0.35) * 5, 4 + i * 9.2); line(p, 'rgba(10,10,12,.42)', 9); line(p, 'rgba(8,8,10,.4)', 4); } break;
    case 'newspaper': sheet(42, 46, 50, 38, '#cfc9b8', '#3a3a3c'); sheet(62, 62, 40, 32, '#dcd6c6', '#46464a'); break;
    case 'flyers': for (let i = 0; i < 9; i++) sheet(N(14, 86), N(14, 86), 13, 17, r.pick(['#d8c24a', '#d9d4c6', '#c86a78', '#78a8b8', '#d9d4c6']), i % 2 ? 'rgba(30,30,34,.7)' : null); break;
    case 'cans': for (let i = 0; i < 7; i++) turned(N(14, 86), N(14, 86), N(0, 6.3), () => { const bottle = i % 3 === 0, c = r.pick(['#b03426', '#2f5f9a', '#c8c8c4', '#3e7a48']); rect(-5, 2.2, bottle ? 20 : 12, 6, 'rgba(0,0,0,.35)'); if (bottle) { rect(-6, -3, 13, 6.4, '#4a5c2c'); rect(7, -1.4, 7, 3, '#4a5c2c'); rect(-6, -2, 13, 1.2, 'rgba(220,240,200,.5)'); } else { rect(-6, -3.4, 12, 7, c); rect(-6, -2.2, 12, 1.5, 'rgba(255,255,255,.45)'); rect(-7, -3, 1.4, 6, '#d8d8d6'); rect(5.6, -3, 1.4, 6, '#d8d8d6'); } }); break;
    case 'butts': for (let i = 0; i < 22; i++) turned(N(8, 92), N(8, 92), N(0, 6.3), () => { rect(-3, -0.9, 6, 1.9, '#d8d2c4'); rect(-3, -0.9, 2.2, 1.9, '#b87838'); }); for (let i = 0; i < 10; i++) dot(N(8, 92), N(8, 92), N(1.2, 2.4), 'rgba(48,44,44,.65)'); break;
    case 'glass': for (let i = 0; i < 70; i++) { const a = N(0, 6.3), q = N(0, 1) * N(8, 44), x = 50 + Math.cos(a) * q, y = 50 + Math.sin(a) * q, s = N(1, 4); g.fillStyle = r.pick(['rgba(120,160,120,.85)', 'rgba(190,215,210,.85)', 'rgba(70,110,70,.85)', 'rgba(235,245,240,.9)']); g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y + s * 0.4); g.lineTo(x - s * 0.7, y + s * 0.7); g.fill(); } break;
    case 'cardboard': turned(50, 50, 0.1, () => { rect(-40, -24, 84, 56, 'rgba(0,0,0,.35)'); rect(-42, -28, 84, 56, '#a07e54'); rect(-42, -28, 84, 14, '#8d6d46'); rect(-42, 15, 84, 13, '#b08c60'); line([-42, -14, 42, -14], 'rgba(50,30,12,.7)', 1.4); line([-42, 15, 42, 15], 'rgba(50,30,12,.7)', 1.4); rect(-7, -28, 12, 56, 'rgba(205,184,140,.55)'); rect(18, -6, 15, 11, 'rgba(230,224,208,.8)'); }); blot(34, 60, 10, 'rgba(40,28,16,.3)'); break;
    case 'leaves': for (let i = 0; i < 74; i++) { const a = N(0, 6.3), q = Math.sqrt(r.next()) * 43; turned(50 + Math.cos(a) * q, 50 + Math.sin(a) * q, N(0, 6.3), () => { g.fillStyle = r.pick(['#a8582a', '#8a4a24', '#b88a34', '#6e5a2c', '#96702e', '#5d6a34']); g.beginPath(); g.ellipse(0, 0, N(2.2, 4), N(1.2, 2), 0, 0, 7); g.fill(); }); } break;
    case 'weeds': crack(6, 52, 0, 18, 1.8); for (let i = 0; i < 130; i++) { const x = N(8, 92), y = 52 + N(-10, 10) * r.next(), a = N(0, 6.3), s = N(3, 10); line([x, y, x + Math.cos(a) * s, y + Math.sin(a) * s], r.pick(['rgba(74,98,44,.9)', 'rgba(104,122,60,.85)', 'rgba(52,70,34,.9)', 'rgba(140,130,74,.7)']), 1.2); } break;
    case 'grime': { const k = g.createLinearGradient(0, 100, 0, 6); k.addColorStop(0, 'rgba(18,15,12,.72)'); k.addColorStop(0.35, 'rgba(24,20,15,.4)'); k.addColorStop(1, 'rgba(24,20,15,0)'); for (let i = 0; i < 100; i++) { const e = Math.min(1, Math.min(i, 99 - i) / 14), h = (60 + Math.sin(i * 0.21) * 16 + Math.sin(i * 0.53) * 9) * e; g.globalAlpha = e; g.fillStyle = k; g.fillRect(i, 100 - h, 1.02, h); } g.globalAlpha = 1; for (let i = 0; i < 40; i++) dot(N(8, 92), 100 - N(0, 26) * r.next(), N(0.5, 1.4), 'rgba(50,42,32,.7)'); break; }
    case 'wrappers': for (let i = 0; i < 9; i++) turned(N(14, 86), N(14, 86), N(0, 6.3), () => { const c = r.pick(['#c23a2c', '#d8a830', '#e2ded2', '#3a78a8', '#e2ded2']), cup = i % 4 === 0; rect(-4, -2, cup ? 15 : 11, 8, 'rgba(0,0,0,.3)'); if (cup) { g.fillStyle = '#e8e4da'; g.beginPath(); g.moveTo(-6, -3); g.lineTo(8, -4.6); g.lineTo(8, 4.6); g.lineTo(-6, 3); g.fill(); rect(-1, -3.7, 4, 7.4, c); rect(8, -5, 1.8, 10, '#a8342a'); } else { rect(-5, -3.5, 10, 7, c); rect(-5, -0.8, 10, 1.8, 'rgba(255,255,255,.5)'); line([-5, -3.5, 1, 2, 5, -2], 'rgba(0,0,0,.3)', 0.8); } }); break;
    case 'chalk': { const c = ['rgba(240,236,226,.72)', 'rgba(240,170,190,.72)', 'rgba(160,205,235,.72)']; g.font = '700 9px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; [[50], [50], [28, 72], [50], [28, 72], [50]].reduce((n, row, i) => { for (const x of row) { g.strokeStyle = c[i % 3]; g.lineWidth = 1.8; g.strokeRect(x - (row.length > 1 ? 20 : 20), 84 - i * 15.4, 40, 13.6); g.fillStyle = c[(i + 1) % 3]; g.fillText(String(n++), x, 91.5 - i * 15.4); } return n; }, 1); break; }
    case 'gravel': for (let i = 0; i < 230; i++) { const a = N(0, 6.3), q = r.next() * 44; dot(50 + Math.cos(a) * q, 50 + Math.sin(a) * q, N(0.6, 2), r.pick(['rgba(132,124,110,.9)', 'rgba(90,84,76,.9)', 'rgba(160,152,136,.85)', 'rgba(50,46,42,.8)'])); } break;
    case 'survey': line([50, 92, 50, 22], 'rgba(235,110,40,.8)', 3.4); line([36, 36, 50, 20, 64, 36], 'rgba(235,110,40,.8)', 3.4); g.fillStyle = 'rgba(235,110,40,.8)'; g.font = '700 20px Arial'; g.fillText('G', 66, 66); g.fillText('4', 20, 74); break;
    case 'stain': for (let i = 0; i < 9; i++) soft(50 + N(-18, 18), 50 + N(-18, 18), N(16, 30), `rgba(${r.pick(['30,25,18', '22,22,24', '44,34,20'])},${N(0.12, 0.24)})`); for (let i = 0; i < 4; i++) blot(50 + N(-22, 22), 50 + N(-22, 22), N(4, 11), 'rgba(24,20,16,.2)', 0.5); for (let i = 0; i < 70; i++) dot(50 + N(-40, 40) * r.next(), 50 + N(-40, 40) * r.next(), N(0.3, 1), 'rgba(28,24,20,.6)'); break;
    case 'trash': soft(50, 50, 44, 'rgba(26,22,16,.42)'); for (let i = 0; i < 4; i++) sheet(N(24, 76), N(24, 76), N(12, 24), N(10, 18), r.pick(['#cfc9b8', '#a07e54', '#b8b2a4', '#c4a070']), i % 2 ? 'rgba(50,50,54,.6)' : null); for (let i = 0; i < 26; i++) turned(50 + N(-40, 40) * N(0.4, 1), 50 + N(-40, 40) * N(0.4, 1), N(0, 6.3), () => { const w = N(3, 9), h = N(2, 5); rect(-w / 2 + 0.7, -h / 2 + 1, w, h, 'rgba(0,0,0,.35)'); rect(-w / 2, -h / 2, w, h, r.pick(['#d8d4c8', '#b8342a', '#3a6a94', '#caa23a', '#4a5c2c', '#8a7a62', '#e4e0d6', '#6a665c'])); }); break;
    case 'paint': { const c = r.pick(['rgba(206,204,196,.85)', 'rgba(90,130,160,.85)']); blot(46, 52, 24, c, 0.45); for (let i = 0; i < 22; i++) { const a = N(0, 6.3), q = N(22, 44); dot(48 + Math.cos(a) * q, 51 + Math.sin(a) * q, N(0.7, 3), c); } break; }
  }
}
function picture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = CELL * COLS; cv.height = CELL * ROWS; const g = cv.getContext('2d')!;
  MARKS.forEach((k, i) => { g.save(); g.translate((i % COLS) * CELL, Math.floor(i / COLS) * CELL); g.beginPath(); g.rect(2, 2, CELL - 4, CELL - 4); g.clip(); g.scale(CELL / 100, CELL / 100); draw(k, g, new Rng(500 + i)); g.restore(); });
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.premultiplyAlpha = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
/** Paper and tins come in lighter and darker, and stains in stronger and weaker. */
const STAIN = new Set<MarkKind>(['oil', 'drips', 'puddle', 'skid', 'grime', 'stain', 'patch', 'chalk', 'survey', 'crack', 'web']);

/** Marks on the ground near the player, in one draw call of two triangles each. */
export class Decals {
  readonly mesh: THREE.Mesh; private geo = new THREE.InstancedBufferGeometry(); private at: THREE.InstancedBufferAttribute; private look: THREE.InstancedBufferAttribute; private cells = new Map<string, Mark[]>(); private x = Infinity; private z = Infinity;
  constructor(marks: readonly Mark[]) {
    for (const m of marks) { const k = `${Math.floor(m.x / 20)},${Math.floor(m.z / 20)}`, c = this.cells.get(k); if (c) c.push(m); else this.cells.set(k, [m]); }
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5], 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.look = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.at.setUsage(THREE.DynamicDrawUsage); this.look.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('aAt', this.at); this.geo.setAttribute('aLook', this.look); this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uSheet: { value: picture() } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `in vec4 aAt; in vec4 aLook; uniform vec2 uGrid; out vec2 vUv; out vec3 vWorld; out float vDist; flat out vec2 vTone;
        void main() {
          vec2 q = position.xz * aLook.xy; float c = cos(aAt.w), s = sin(aAt.w); vWorld = vec3(aAt.x + q.x * c + q.y * s, aAt.y + 0.012, aAt.z + q.y * c - q.x * s);
          float cell = floor(aLook.z); vUv = (vec2(mod(cell, ${COLS}.0), floor(cell / ${COLS}.0)) + position.xz + 0.5) / vec2(${COLS}.0, ${ROWS}.0); vTone = vec2(fract(aLook.z) * 0.5 + 0.7, aLook.w);
          vec4 mv = viewMatrix * vec4(vWorld, 1.0); vDist = length(mv.xyz); vec4 p = projectionMatrix * mv; if (p.w > 0.0) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; gl_Position = p;
        }`,
      fragmentShader: /* glsl */ `uniform sampler2D uSheet; uniform float uFogFar; ${LIGHT} in vec2 vUv; in vec3 vWorld; in float vDist; flat in vec2 vTone; out vec4 frag;
        void main() {
          // Nothing lies over a floor the player can see down to.
          if (all(greaterThan(vWorld.xz, uLot.xy)) && all(lessThan(vWorld.xz, uLot.zw)) && dot(vWorld.xz, uSlant.xy) < uSlant.z) discard;
          vec4 t = texture(uSheet, vUv) * vTone.y * smoothstep(${GONE}.0, ${FULL}.0, vDist); if (t.a < 0.01) discard;
          vec3 c = t.rgb * vTone.x * lightAt(vWorld, vec3(0.0, 1.0, 0.0), 0.0); float f = vDist / uFogFar; frag = vec4(mix(c, uFog * t.a, f * f), t.a);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 0.6; this.mesh.name = 'decals';
  }
  /** Picks out the marks round the player again once they have moved a few metres. */
  update(p: { x: number; z: number }) {
    if ((p.x - this.x) ** 2 + (p.z - this.z) ** 2 < STEP * STEP) return; this.x = p.x; this.z = p.z;
    const R = GONE + STEP, i0 = Math.floor((p.x - R) / 20), i1 = Math.floor((p.x + R) / 20), j0 = Math.floor((p.z - R) / 20), j1 = Math.floor((p.z + R) / 20); let n = 0;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const m of this.cells.get(`${i},${j}`) ?? []) {
      if (n >= MAX || (m.x - p.x) ** 2 + (m.z - p.z) ** 2 > R * R) continue;
      this.at.setXYZW(n, m.x, m.y, m.z, m.turn); this.look.setXYZW(n++, m.w, m.d, MARKS.indexOf(m.kind) + Math.min(0.99, m.shade), STAIN.has(m.kind) ? 0.6 + m.shade * 0.4 : 1);
    }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; this.at.needsUpdate = this.look.needsUpdate = true;
  }
  get count() { return this.geo.instanceCount; }
}

/** Bags, boxes, tyres and bottles left against a wall (up to about 300 triangles). They are only drawn for blocks nearby. */
export function heap(m: MeshBuilder, h: Heap, y: number) {
  const r = new Rng(h.seed), c = Math.cos(h.turn), s = Math.sin(h.turn), a = new Shape(m, h.x, y, h.z, c, -s, s, c, 0, true, true), n = r.int(1, 3);
  switch (h.kind) {
    case 'bags': for (let i = 0; i < n; i++) M.bag(a, -0.5 + i * 0.52 + r.range(-0.08, 0.08), r.range(-0.12, 0.12), r.range(0.24, 0.32), r.range(0.42, 0.6), h.seed + i, r.pick([0x24262a, 0x24262a, 0x2c3a30, 0x5a5c60])); break;
    case 'boxes': for (let i = 0; i < n; i++) { const w = r.range(0.36, 0.6), t = r.range(0.24, 0.42), x = -0.6 + i * 0.6; M.carton(a.at(x, 0, -0.2, r.range(-0.2, 0.2)), 0, 0, 0, w, t, w * 0.8, r.pick([0xffffff, 0xe0d0b8, 0xc8b89c]), i === 0); } break;
    case 'tyres': { const rubber = a.flat(0x1e1f21), rim = a.flat(0x0c0c0d); for (let i = 0, up = r.int(1, 3); i < up; i++) { const x = r.range(-0.05, 0.05), q = i * 0.19; a.lathe(x, 0, [[0.19, q + 0.03], [0.27, q], [0.33, q + 0.05], [0.33, q + 0.14], [0.27, q + 0.19], [0.19, q + 0.16]], rubber, 10); a.lathe(x, 0, [[0.19, q + 0.1], [0, q + 0.1]], rim, 10); } break; }
    case 'bottles': for (let i = 0; i < n + 2; i++) a.lathe(-0.5 + i * 0.22 + r.range(-0.05, 0.05), r.range(-0.15, 0.1), [[0.036, 0], [0.036, 0.15], [0.014, 0.2], [0.014, 0.26], [0, 0.26]], a.flat(r.pick([0x3c5028, 0x5a3c1c, 0x90a49c])), 6); break;
  }
}
