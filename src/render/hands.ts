import * as THREE from 'three';
import { ArmsMesh, HANDLE_AT, bend, blendArm, clipLength, curl, inLine, newArm, playClip, wrap, type Arm, type Clip } from './arms';
import type { Stance, Walker } from '../game/walker';
import type { WeaponId } from '../sim/arms';
import type { Held } from '../sim/sim';
import { ballistic } from '../game/ballistics';
import { lookFor } from './peopleLooks';
import { MUZZLES, cargoShape, watchShape, weaponShape } from './held';
import { piece, type Self } from '../sim/needs';
import { MeshBuilder } from './mesh';
import { headShape, poleShape, sprayerShape } from './tools';
import type { Tool } from '../game/dirt';

/** Where a hand is, in front of the eyes, and how it is turned: tipped up, swung to the left, rolled to the left. */
type Pose = [x: number, y: number, z: number, pitch: number, yaw: number, roll: number];
const add = (a: Pose, x: number, y: number, z: number, p = 0, w = 0, r = 0): Pose => [a[0] + x, a[1] + y, a[2] + z, a[3] + p, a[4] + w, a[5] + r];
const mix = (a: Pose, b: Pose, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Pose;
/** Moves through keyed poses, easing between each pair. */
function track(keys: [number, Pose][], t: number): Pose {
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const [a, p] = keys[i - 1], [b, q] = keys[i], k = (t - a) / (b - a); return mix(p, q, k * k * (3 - 2 * k)); }
  return keys[keys.length - 1][1];
}
const PALM = [0.002, -0.036, -0.09] as const;
/** Where the end of a mop or broom is carried while it is not at work and the eyes are about level: the socket of its head, and which way the head's top faces. */
const CARRIED = new THREE.Vector3(-0.13, -0.35, -1.45), SHOWN = new THREE.Vector3(0.3, 0.72, 0.62).normalize();
const flip = ([x, y, z, p, w, r]: Pose): Pose => [-x, y, z, p, -w, -r];

const GUARD: Pose = [0.2, -0.24, -0.34, 0.5, 0.28, -0.75], CARRY: Pose = [0.262, -0.25, -0.5, 0.02, -0.03, -1.42], AIM: Pose = [0.13, -0.205, -0.46, 0.02, 0.03, -Math.PI / 2], BAT: Pose = [0.27, -0.28, -0.42, 0.3, 0.22, -1.6];
/** Seconds that using each weapon takes. A punch joins the clip as the fist starts forward and is played faster than it was made. */
const LENGTH = [0.42, 0.52, 0.3], JAB_FROM = 0.33, JAB_SPEED = 1.6, CALM = 5, SKIN = 0xb4815e;

/** How far ahead of the grip the left hand holds a long gun. */
const FORE: Partial<Record<WeaponId, number>> = { shotgun: 0.2, smg: 0.13, rifle: 0.24, carbine: 0.22 };
const TURN = new THREE.Euler(0, 0, 0, 'YXZ'), LEAN = new THREE.Quaternion(), OFF = new THREE.Vector3(), AXIS = new THREE.Vector3(), UP = new THREE.Vector3(), SIDE = new THREE.Vector3(), BASIS = new THREE.Matrix4();
/** The pack's grip was made for a thin knife. Ours has to go round a handle. */
const slack = newArm();
function loosen(out: Arm, side: number) { playClip(slack, 'relax', side); out.fingers.forEach((q, i) => q.slerp(slack.fingers[i], 0.2)); }
/** An arm for one of our own poses, with its fingers taken from a clip. The clips that open a hand each move only one. */
function hold(out: Arm, [x, y, z, p, w, r]: Pose, side: number, fingers: Clip, t = 0) { if (fingers === 'open' && side) curl(out, 'push', 1, 0.4); else curl(out, fingers, side, t); if (fingers === 'grip') loosen(out, side); out.wrist.set(x, y, z); out.turn.setFromEuler(TURN.set(p, w, r)); return bend(out, side); }

/** Puts a hand round a handle at `at`, which runs along `up`, with the forearm carrying straight on toward where `elbow` says. */
const AX = new THREE.Vector3(), AY = new THREE.Vector3(), AZ = new THREE.Vector3(), HANDLE = new THREE.Matrix4(), PALMED = new THREE.Vector3();
const ELBOWS = [new THREE.Vector3(0.55, -0.55, 0.6), new THREE.Vector3(-0.75, -0.55, 0.35)];
export function gripOn(out: Arm, side: number, at: THREE.Vector3, up: THREE.Vector3) {
  wrap(out, side);
  // Both thumbs point up the handle, and the hand rolls round it until the forearm runs on in a line.
  AX.copy(up).multiplyScalar(side ? 1 : -1); AZ.copy(ELBOWS[side]).addScaledVector(AX, -AZ.copy(ELBOWS[side]).dot(AX)).normalize(); AY.crossVectors(AZ, AX);
  out.turn.setFromRotationMatrix(HANDLE.makeBasis(AX, AY, AZ));
  out.wrist.copy(at).sub(PALMED.set(side ? -HANDLE_AT[0] : HANDLE_AT[0], HANDLE_AT[1], HANDLE_AT[2]).applyQuaternion(out.turn));
  return inLine(out, AZ);
}

/** What the player sees of themself: arms, and whatever is in them. */
export class HandsView {
  readonly group = new THREE.Group();
  private arms = new ArmsMesh(SKIN); private palm = new THREE.Group(); private tool: THREE.Mesh; private cargo: THREE.Mesh; private watch: THREE.Mesh; private worn = '';
  private shown = ''; private want = ''; private weapon = 0; private id: WeaponId | null = null; private held: Held | null = null;
  /** 1 when the hands are up, 0 when they are out of sight to change what they hold. */
  private raise = 0; private hit = 9; private turn = 1; private touch = 9; private push = false; private calm = 0;
  private ads = 0;
  /** A mop or broom out: the pole, and the end that does the work. */
  private pole: THREE.Mesh; private head: THREE.Mesh; private job: Tool | null = null; private dirty = -1;
  /** 1 while the head is carried up in view, 0 while it is on what it cleans, and below 0 for a tool just taken out. */
  private lift = -1;
  private tip = new THREE.Vector3(); private face = new THREE.Vector3(); private socket = new THREE.Vector3(); private grip = new THREE.Vector3(); private along = new THREE.Vector3(); private low = new THREE.Vector3(); private inverse = new THREE.Quaternion();
  private sway = { x: 0, y: 0, yaw: 0, pitch: 0 }; private clock = 0; private stowed = 0;
  /** Where the arms are, where they are going, and where they are drawn once the stride and sway are added. */
  private now = [newArm(), newArm()]; private next = [newArm(), newArm()]; private drawn = [newArm(), newArm()]; private aside = newArm();
  constructor(mat: THREE.Material) {
    // Hands keep the nearest sliver of depth to themselves, so they never sink into a wall.
    const front = (m: THREE.Mesh) => { m.frustumCulled = false; m.onBeforeRender = r => { (r.getContext() as WebGL2RenderingContext).depthRange(0, 0.05); }; m.onAfterRender = r => { (r.getContext() as WebGL2RenderingContext).depthRange(0, 1); }; return m; };
    this.tool = front(new THREE.Mesh(new THREE.BufferGeometry(), mat)); this.cargo = front(new THREE.Mesh(new THREE.BufferGeometry(), mat));
    this.watch = front(new THREE.Mesh(new THREE.BufferGeometry(), mat)); this.watch.visible = false;
    this.pole = front(new THREE.Mesh(new THREE.BufferGeometry(), mat)); this.head = front(new THREE.Mesh(new THREE.BufferGeometry(), mat)); this.pole.visible = this.head.visible = false;
    this.group.add(front(this.arms.mesh), this.palm, this.cargo, this.watch, this.pole, this.head); this.palm.add(this.tool);
    // A weapon sits in the palm: its handle lies across the hand, its barrel along it.
    this.tool.position.set(...PALM); this.tool.rotation.set(0, 0, Math.PI / 2, 'YXZ');
  }
  /** The player may have handed over to somebody with a different skin. `null` is whoever started the game. */
  private whose: number | null = null;
  person(look: { seed: number; first: string } | null) {
    const seed = look?.seed ?? null; if (seed === this.whose) return; this.whose = seed;
    this.arms.tint(look ? lookFor({ seed: look.seed, kind: 'civ', first: look.first }).skin : SKIN);
  }
  /** Puts on what the player wears: long sleeves for everything but a tee, and the watch. */
  dress({ worn: { top, watch } }: Self) {
    const key = `${top} ${watch}`; if (key === this.worn) return; this.worn = key;
    this.arms.sleeve(top && top !== 'tee' && top !== 'knockoff' ? piece(top).color : null); this.watch.geometry.dispose(); this.watch.visible = !!watch;
    const m = new MeshBuilder(); if (watch) watchShape(m, piece(watch).color, watch === 'iced'); this.watch.geometry = m.build();
  }
  /** The end of the barrel in the world, as drawn, so that what leaves it can start there. False with no gun to be seen. */
  muzzle(out: THREE.Vector3): boolean {
    const at = this.id && MUZZLES[this.id]; if (!at || !this.group.visible || !this.tool.visible || this.shown !== `w${this.id}`) return false;
    this.tool.updateWorldMatrix(true, false); this.tool.localToWorld(out.set(...at)); return true;
  }
  strike() { this.hit = 0; this.calm = 0; this.turn = this.weapon === 0 ? 1 - this.turn : 0; }
  /** The free hand goes out: flat against a door, or closing round whatever it is. */
  reach(push = false) { this.touch = 0; this.push = push; }
  private swap() {
    this.shown = this.want; this.hit = 9; this.calm = 0;
    const tool = new MeshBuilder(), cargo = new MeshBuilder(), pole = new MeshBuilder(), kind = this.shown[0] === 't' ? this.job?.kind : undefined;
    if (this.held) cargoShape(cargo, this.held); else if (kind === 'sprayer') sprayerShape(tool); else if (kind) poleShape(pole, kind); else weaponShape(tool, this.id);
    for (const [m, b] of [[this.tool, tool], [this.cargo, cargo], [this.pole, pole]] as const) { m.geometry.dispose(); m.visible = b.triangles > 0; m.geometry = b.build(); }
    this.head.visible = !!kind && kind !== 'sprayer'; this.dirty = -1; this.lift = -1;
  }

  /**
   * A mop or broom from the hands to where it is working, or the sprayer held out ahead. The floor in front is out of sight
   * to eyes that look straight on, so until it is put to work the head is held up where it can be seen.
   */
  private clean(tool: Tool, camera: THREE.Camera, dt: number) {
    const [right, left] = this.next;
    this.inverse.copy(camera.quaternion).invert();
    const tip = camera.worldToLocal(this.tip.set(tool.tip.x, tool.tip.y, tool.tip.z));
    if (tool.kind === 'sprayer') {
      const shake = tool.working ? Math.sin(this.clock * 70) * 0.004 : 0, far = Math.max(0.3, -tip.z);
      hold(right, [0.15, -0.19 + shake, -0.45 - shake, Math.atan2(tip.y + 0.19, far) * 0.6, -Math.atan2(tip.x - 0.15, far) * 0.6, -Math.PI / 2], 0, 'grip');
      hold(left, flip(GUARD), 1, 'guard');
      return;
    }
    const soiled = Math.floor(tool.grime * 4);
    if (soiled !== this.dirty) { this.dirty = soiled; const m = new MeshBuilder(); headShape(m, tool.kind, soiled / 4); this.head.geometry.dispose(); this.head.geometry = m.build(); }
    const face = this.face.set(...tool.normal).applyQuaternion(this.inverse), socket = this.socket.copy(tip).addScaledVector(face, 0.11);
    // Looking down it goes back to the floor, and on a wall it stays on the wall.
    const level = Math.max(0, Math.min(1, (AY.set(0, 0, -1).applyQuaternion(camera.quaternion).y + 0.45) / 0.25)), want = tool.working || tool.normal[1] < 0.5 ? 0 : level;
    this.lift = this.lift < 0 ? want : this.lift + (want - this.lift) * (1 - Math.exp(-14 * dt));
    const floored = tool.normal[1] > 0.5 ? level * (1 - this.lift) : 0;
    socket.lerp(CARRIED, this.lift); face.lerp(SHOWN, this.lift).normalize(); tip.copy(socket).addScaledVector(face, -0.11);
    // The hands stay to the right and follow the head a little way, coming up as it goes out of sight below so both stay in view.
    // Mopping with the eyes level, the hands come up a little so that more of the handle is in view.
    const grip = this.grip.set(0.2 + Math.max(-0.07, Math.min(0.07, tip.x * 0.15)), -0.25 + 0.1 * floored + Math.max(0, Math.min(0.07, -(tip.y + 0.6) * 0.09)), -0.52 - 0.08 * floored);
    const up = this.along.copy(grip).sub(socket).normalize();
    gripOn(right, 0, grip, up);
    gripOn(left, 1, this.low.copy(grip).addScaledVector(up, -Math.min(0.22, grip.distanceTo(socket) * 0.26)), up);
    this.pole.quaternion.setFromUnitVectors(AY.set(0, 1, 0), up); this.pole.scale.set(1, grip.distanceTo(socket) + 0.1, 1);
    // The head lies on the surface with its front away from the player.
    AY.copy(face); AZ.copy(up).addScaledVector(AY, -up.dot(AY)).normalize(); AX.crossVectors(AY, AZ);
    this.head.quaternion.setFromRotationMatrix(HANDLE.makeBasis(AX, AY, AZ));
  }

  update(dt: number, held: Held | null, weapon: number, id: WeaponId | null, p: Stance, body: Walker, hidden: boolean, ads = 0, /** The bar of a hand truck, as up from the eyes and ahead of them (ahead is negative), to put both hands on. */ bar: { y: number; z: number } | null = null, /** A cleaning tool out, and the camera that sees where it is working. */ job: Tool | null = null, camera: THREE.Camera | null = null) {
    this.ads = this.weapon === 2 ? ads : 0;
    this.group.visible = !hidden; this.clock += dt; this.hit += dt; this.touch += dt; this.calm += dt;
    this.job = job; this.want = held ? `h${held.item ?? held.furn}` : bar ? 'bar' : job ? `t${job.kind}` : `w${id ?? ''}`; this.held = held; const k = (r: number) => 1 - Math.exp(-r * dt);
    if (hidden) { this.raise = 0; return; }
    if (this.want !== this.shown) { this.raise = this.shown ? Math.max(0, this.raise - dt * 8) : 0; if (!this.raise) { this.weapon = weapon; this.id = bar && !held ? null : id; this.swap(); } } else this.raise = Math.min(1, this.raise + dt * 5);

    // The hands trail a little behind the eyes.
    const s = this.sway, turn = Math.atan2(Math.sin(p.yaw - s.yaw), Math.cos(p.yaw - s.yaw)), nod = p.pitch - s.pitch; s.yaw = p.yaw; s.pitch = p.pitch;
    if (dt > 0) { s.x += (Math.max(-1, Math.min(1, turn / dt / 6)) - s.x) * k(9); s.y += (Math.max(-1, Math.min(1, nod / dt / 6)) - s.y) * k(9); }

    const full = !!this.held && this.shown[0] === 'h', w = this.weapon, /** Something for cleaning is in the hands, out or on its way away. */ tooled = !full && this.shown[0] === 't', cleaning = tooled && !!job && !!camera && this.shown === `t${job.kind}`, two = tooled && this.head.visible, run = full || tooled ? 0 : Math.min(1, body.rush), busy = !full && this.hit < LENGTH[w], gait = Math.min(1.5, body.gait), climb = body.climb, { next, aside } = this;
    this.stowed += ((busy || climb ? 0 : run) - this.stowed) * k(busy ? 30 : 9);
    if (full) for (const i of [0, 1]) hold(next[i], i ? flip(CARRY) : CARRY, i, 'open'); else if (cleaning) this.clean(job!, camera!, dt); else if (!tooled) this.armed(w);
    let speed = busy || cleaning ? 60 : 24;
    // Both hands stay on the bar wherever the eyes turn.
    const push = !full && !!bar && this.shown === 'bar';
    if (push) { const cs = Math.cos(p.pitch), sn = Math.sin(p.pitch), y = bar.y * cs + bar.z * sn, z = bar.z * cs - bar.y * sn; for (const i of [0, 1]) { const grip: Pose = [0.17, y + 0.035, z + 0.085, -0.25 - p.pitch, 0.06, 0.05]; hold(next[i], i ? flip(grip) : grip, i, 'grip'); } speed = 60; }
    // Sprinting: arms pump, one with each foot. A gun points at the ground and a bat rides on the shoulder.
    if (this.stowed > 0.01 && !full && !push) {
      const f = Math.cos(p.bob), pump = (q: number): Pose => [0.24, -0.25 + q * 0.07, -0.33 - q * 0.12, 0.35 + q * 0.5, 0.25, -1.2];
      const swing = body.slide > 0 ? [add(GUARD, 0.06, 0.05, 0.02), flip(add(GUARD, 0.1, -0.1, 0.1))] : [pump(f), flip(pump(-f))];
      if (w === 2) swing[0] = [0.2, -0.25 + f * 0.02, -0.36, -0.55, 0.75, -1.35]; if (w === 1) swing[0] = [0.27, -0.27 + f * 0.03, -0.34, 0.9, 0.1, -1.2];
      for (const i of [0, 1]) blendArm(next[i], hold(aside, swing[i], i, w && !i ? 'grip' : 'guard'), this.stowed);
    }
    if (climb && !full && !tooled) {
      // Both palms land on the ledge, then push it down past the hips.
      const press = Math.max(0, (climb.t - 0.3) / 0.7), up = Math.min(1, climb.t / 0.2), palm: Pose = [0.2, -0.13 - press * 0.42, -0.42 + press * 0.12, 0.25 + press * 0.5, 0.2, 0.05]; speed = 40;
      blendArm(next[1], hold(aside, flip(palm), 1, 'open'), up); if (!w) blendArm(next[0], hold(aside, palm, 0, 'open'), up); else { next[0].wrist.y -= 0.12 * up; next[0].elbow.y -= 0.12 * up; }
    }
    // Reaching out to use something with the left hand.
    const reach: Clip = this.push ? 'push' : 'grab', span = clipLength(reach) / 1.5, touching = this.touch < span && !busy && !full && !climb && !push && !(tooled && job?.working);
    if (touching) blendArm(next[1], playClip(aside, reach, 1, this.touch * 1.5), Math.min(1, this.touch / 0.08, (span - this.touch) / 0.12));

    // The wrist tips a bat forward, most of all as it lands.
    const cock = w === 1 ? 0.3 + (busy ? 0.75 * Math.sin(Math.min(1, this.hit / 0.32) * Math.PI) : 0) : 0; this.tool.rotation.y += (-cock - this.tool.rotation.y) * k(40);

    const still = push ? 0 : 1 - 0.9 * this.ads, down = 1 - this.raise * this.raise * (3 - 2 * this.raise), air = body.grounded || climb ? 0 : Math.max(-1, Math.min(1, p.vy / 6)), breath = Math.sin(this.clock * 1.7) * 0.0025;
    const x = (Math.sin(p.bob) * 0.011 * gait - s.x * 0.035) * still, y = ((1 + Math.cos(p.bob * 2)) * -0.008 * gait + breath + body.dip * 0.35 - air * 0.025 - s.y * 0.03) * still - down * 0.42;
    LEAN.setFromEuler(TURN.set((body.dip * 0.6 - s.y * 0.07) * still - down * 0.5, s.x * 0.09 * still, s.x * 0.05 * still));
    this.now.forEach((a, i) => {
      // Hands on a handle go exactly where it goes: no lag, sway or stride of their own, only down and up to change.
      if (tooled) { blendArm(a, next[i], touching && i ? 1 - Math.exp(-40 * dt) : 1); const d = this.drawn[i]; blendArm(d, a, 1); d.wrist.y -= down * 0.42; d.elbow.y -= down * 0.42; return; }
      blendArm(a, next[i], k(speed)); const d = this.drawn[i]; blendArm(d, a, 1); d.elbow.sub(a.wrist).applyQuaternion(LEAN).add(a.wrist); d.turn.premultiply(LEAN); OFF.set(x, y, 0); d.wrist.add(OFF); d.elbow.add(OFF);
    });
    if (two) { this.pole.position.set(this.socket.x, this.socket.y - down * 0.42, this.socket.z); this.head.position.set(this.tip.x, this.tip.y - down * 0.42, this.tip.z); }
    this.arms.shown[1] = two || full || push || (!tooled && w !== 1) || this.stowed > 0.05 || !!climb || touching; this.arms.pose(this.drawn);
    const l = this.drawn[1]; this.watch.scale.setScalar(this.arms.shown[1] ? 1 : 0); AXIS.subVectors(l.elbow, l.wrist).normalize(); this.watch.position.copy(l.wrist).addScaledVector(AXIS, 0.004);
    // Along the forearm, with its face on the back of the wrist.
    UP.set(0, 1, 0).applyQuaternion(l.turn).addScaledVector(AXIS, -UP.dot(AXIS)).normalize(); SIDE.crossVectors(UP, AXIS); this.watch.quaternion.setFromRotationMatrix(BASIS.makeBasis(SIDE, UP, AXIS));
    this.palm.position.copy(this.drawn[0].wrist); this.palm.quaternion.copy(this.drawn[0].turn);
    if (full) { const [r, l] = this.now.map(a => a.wrist); this.cargo.position.set((r.x + l.x) / 2 + x, (r.y + l.y) / 2 - 0.285 + y, (r.z + l.z) / 2 - 0.14); this.cargo.rotation.set(body.dip * 0.5 - s.y * 0.05, s.x * 0.06, Math.sin(p.bob) * 0.008 * gait); }
  }

  /** Sets both hands with a weapon ready, or partway through using it. */
  private armed(w: number) {
    const t = this.hit, [right, left] = this.next;
    if (w === 0) {
      // Fists come up for a fight and drop again when nothing has happened for a while.
      const calm = Math.min(1, Math.max(0, (this.calm - CALM) / 0.5)), jab = t < LENGTH[0], clip: Clip = jab ? (this.turn ? 'jabL' : 'jabR') : 'guard';
      for (const i of [0, 1]) { playClip(this.next[i], clip, i, jab ? JAB_FROM + t * JAB_SPEED : this.clock, !jab); if (calm) blendArm(this.next[i], playClip(this.aside, 'relax', i, this.clock, true), calm); }
      return;
    }
    if (w === 1) { hold(right, t < LENGTH[1] ? track([[0, BAT], [0.05, [0.36, -0.14, -0.36, 0.45, 0.1, -1.95]], [0.16, [0.1, -0.2, -0.5, 0.15, 0.35, -0.5]], [0.27, [-0.14, -0.3, -0.42, 0.2, 0.75, 0.1]], [LENGTH[1], BAT]], t) : BAT, 0, 'grip'); hold(left, flip(GUARD), 1, 'guard'); return; }
    const back = t < LENGTH[2] ? Math.exp(-t * 13) * Math.min(1, t * 60) : 0;
    // Down the sights the gun comes to the middle, with the top of its sights on the line of the eye.
    const sighted: Pose = [PALM[1] * -1, PALM[0] - ballistic(this.id).sight, -0.5, 0, 0, -Math.PI / 2];
    const gun = mix(add(AIM, 0, back * 0.035, back * 0.085, back * 0.42), add(sighted, 0, back * 0.008, back * 0.05, back * 0.12), this.ads);
    hold(right, gun, 0, 'grip');
    // The other hand holds a long gun by its fore-end, and cups the grip of a short one from below.
    if (this.id && FORE[this.id]) { hold(left, [gun[0] - 0.045, gun[1] + 0.012 - back * 0.02, gun[2] - FORE[this.id]!, gun[3] + 0.1, -0.3, 1.15], 1, 'grab', 0.4); return; }
    hold(left, [gun[0] - 0.062, gun[1] - 0.045 - back * 0.01, gun[2] - 0.012, gun[3] + 0.18, -0.42, 1.05], 1, 'grab', 0.4);
  }
}
