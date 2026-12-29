import * as THREE from 'three';
import { BODY, BONES, FACE, FIXED, HIGH, LODS, VERTS, WIDE, bone, dress, type Look } from './peopleBody';
import { grip } from './peopleGrip';
import { lookFor, riderLook, wear, type Who } from './peopleLooks';
import { paint } from './peoplePaint';
import type { Room, Scene } from './wardrobe';
import { length, solve, travel, type Clip, type Pose, type Reach } from './peopleMotion';
import { ROW, peopleMaterial, shadowMaterial } from './peopleShader';
import type { Item } from '../sim/data';

/** What the renderer needs to know about a person. The extras decide how they dress and carry themselves. */
export interface Body {
  x: number; y: number; z: number; yaw: number; look: number; walk: number; /** Above 1 while striking or shooting. */ swing: number; /** 0 standing, 1 on the floor. */ down: number;
  kind?: string; role?: string; /** Their first name, for people who aren't in the simulation. */ first?: string; gang?: number; person?: { first: string } | null; mode?: string; hp?: number; armed?: boolean; /** Lit by the lamps of the room they are in. */ indoors?: boolean; /** Height of the seat they are sitting on, or 0 when on their feet. */ seat?: number; /** Riding a motorcycle, leaning this far with it. */ astride?: number; /** On a bicycle: how far round its pedals are. */ pedal?: number; /** Pitched forward about the hips this far: thrown off one. */ tumble?: number; /** Seconds left of being spoken to. */ greet?: number; /** Seconds left of nodding at a deal. */ nod?: number; /** Clothes that somebody chose for themself. */ wears?: Partial<Look>; /** Where and when they were first met, which decides how they dress. */ at?: Scene; /** The room they were put in. */ here?: { room?: Room }; /** Busy with their hands at something in front of them. */ working?: boolean; /** A weapon in their right hand. */ holds?: 'bat' | 'pistol'; /** Goods in a crate they are carrying in both arms, or a plain cardboard box. */ carries?: Load;
  /** At work with a tool in their hands. */ trade?: Trade;
  /** What a feature has them do with their body: how they stand, optional layered upper-body clip, both hands held out in front, hands in the air from 0 to 1, or a call. */ pose?: { clip?: Clip; upper?: Clip; upperWeight?: number; aim?: boolean; raise?: number; phone?: boolean };
}
export type Load = Item | 'carton';
/** Somebody at work with a tool. The game sets it every frame and src/render/trades.ts draws what is in their hands. */
export interface Trade {
  /** The captured movement of the arms and back, and the moment of it. */ clip: Clip; t: number; low: boolean;
  /** Where the right and left hand have to be, from between their feet: x to their right, y up, -z ahead. */ reach: [Reach | null, Reach | null];
  /** How far down the eyes go to the work, in radians. */ look: number;
}
/** The middle of each closed hand of somebody at a trade, this frame, in the world, and the way a handle runs through it. */
export interface Grip { body: Body; right: [number, number, number]; left: [number, number, number]; rightAxis: [number, number, number]; leftAxis: [number, number, number] }
/** A crate in somebody's arms, where their hands are this frame. */
export interface Carried { item: Load; furn: null; x: number; y: number; z: number; yaw: number; size: number }
const HANDS = [bone('handL'), bone('handR')], HIPS_BONE = bone('hips'), HEAD_BONE = bone('head');
/** A crate in the arms is a little smaller than one set down. */
const HELD = 0.8;
/** From the wrists up to the top of an upturned palm. */
const PALM = 0.018;
export const MAX = 72;
/** Triangles for each level of detail. Nearest first; the counts keep a crowd inside the budget. */
export const DETAIL = LODS.map(l => l.length / 3), NEAR = { metres: 11, most: 18 }, MIDDLE = { metres: 34, most: 40 };

/** How much nearer somebody with a place counts than somebody without, on the distance squared. */
const HOLD = 0.8;
/** Passers-by take one short look at most, and not all of them do. Then they mind their own business for a while. */
const GLANCE = 1.1, GLANCE_REST = 14, CURIOUS = 0.4;
interface Slot {
  index: number; d2: number;
  body: Body | null; ready: boolean; used: number; key: string; who: Look; points: Float32Array; tall: number; legs: number; pose: Pose; seed: number;
  x: number; z: number; yaw: number; yawRate: number; speed: number; fresh: boolean; swing: number; act: number; stagger: number; hp: number; stand: Clip; stride: Clip; talkClip: Clip; habit?: Clip; /** The upper-body clip last asked for, so that a one-off plays once each time it is asked. */ asked?: Clip; /** What was last in their arms, kept while they lower them. */ load?: Load; /** How far the hands are on a tool, and where it had them. */ hold?: number; /** Their shape with open hands, kept while their hands are closed on something else, and what they are closed on. */ open?: Float32Array; held?: string; reach?: [Reach | null, Reach | null]; call: boolean; blink: number; idle: number; /** Seconds left of a look at the player, and below zero the time since. */ glance: number; footLock: Float32Array;
}
const damp = (a: number, b: number, k: number) => a + (b - a) * k, wrap = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2, hash = (n: number) => { const x = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };

/** Takes where the legs walk about. Standing, only the arms and head play them, over planted feet. */
const ARMS_ONLY: ReadonlySet<Clip> = new Set<Clip>(['talk3', 'argue']);

/** Every person on screen in four draw calls: one for each level of detail, and their shadows. */
export class PeopleView {
  readonly group = new THREE.Group(); triangles = 0;
  /** The crates in the arms of the people in view. */
  readonly carried: Carried[] = [];
  /** The hands of the people in view who are working with a tool. */
  readonly grips: Grip[] = [];
  private shape = new THREE.DataArrayTexture(new Float32Array(WIDE * HIGH * 4 * MAX), WIDE, HIGH, MAX); private pose = new THREE.DataTexture(new Float32Array(ROW * MAX * 4), ROW, MAX, THREE.RGBAFormat, THREE.FloatType);
  private lods: { geo: THREE.InstancedBufferGeometry; slots: THREE.InstancedBufferAttribute; mesh: THREE.Mesh }[]; private shade: THREE.InstancedMesh; private M = new THREE.Matrix4();
  private slots: Slot[] = []; private at = new Map<Body, Slot>(); private frame = 0; private ranked: Body[] = []; private rank = new Map<Body, number>(); private view = new THREE.Frustum(); private PV = new THREE.Matrix4(); private ball = new THREE.Sphere(new THREE.Vector3(), 1.3);
  constructor() {
    const face = new THREE.DataTexture(FACE.map(), FACE.size, FACE.size); face.magFilter = THREE.LinearFilter; face.minFilter = THREE.LinearMipmapLinearFilter; face.generateMipmaps = true; face.needsUpdate = true;
    this.shape.type = THREE.FloatType; this.shape.needsUpdate = true; this.pose.needsUpdate = true;
    const mat = peopleMaterial(this.shape, this.pose, face), attr = (a: Float32Array | Uint8Array, n: number, unit = false) => new THREE.BufferAttribute(a, n, unit), shared = { aRef: attr(FIXED.ref, 3), aInfo: attr(FIXED.info, 3), aBone: attr(FIXED.bones, 4), aWeight: attr(FIXED.weights, 4, true) };
    this.lods = LODS.map(index => {
      const geo = new THREE.InstancedBufferGeometry(), slots = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); slots.setUsage(THREE.DynamicDrawUsage);
      for (const [k, a] of Object.entries(shared)) geo.setAttribute(k, a);
      geo.setAttribute('aSlot', slots); geo.setIndex(new THREE.BufferAttribute(index, 1)); geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; this.group.add(mesh); return { geo, slots, mesh };
    });
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMaterial(), MAX); this.shade.frustumCulled = false; this.shade.count = 0; this.shade.renderOrder = 1; this.group.add(this.shade);
  }
  private claim(b: Body): Slot | null {
    let s = this.at.get(b); if (s) return s;
    // Failing an empty one, the place of somebody who has just been passed over for someone nearer.
    s = this.slots.find(q => q.used < this.frame - 1);
    if (!s && this.slots.length >= MAX) s = this.slots.find(q => q.used < this.frame);
    if (!s) { if (this.slots.length >= MAX) return null; this.slots.push(s = { index: this.slots.length, d2: 0, points: new Float32Array(), legs: 1, footLock: new Float32Array(13), pose: { a: { clip: 'idle', t: 0 }, b: { clip: 'idle', t: 0 }, mix: 0 } } as unknown as Slot); }
    if (s.body) this.at.delete(s.body);
    this.at.set(b, s); const h = hash(b.look); s.footLock.fill(0);
    Object.assign(s, { body: b, ready: false, key: '', seed: h, x: b.x, z: b.z, yaw: b.yaw, yawRate: 0, speed: 0, legs: 1, fresh: true, load: undefined, swing: 0, act: 0, stagger: 0, hp: b.hp ?? 0, blink: h * 4, idle: h * 6, call: false, glance: -GLANCE_REST * h, stand: 'idle', stride: 'walk', talkClip: 'talk', habit: undefined, asked: undefined, hold: 0, reach: undefined });
    s.pose = { a: { clip: 'idle', t: h * 5 }, b: { clip: 'idle', t: 0 }, mix: 0, upper: { a: { clip: 'idle', t: h * 5 }, b: { clip: 'idle', t: 0 }, mix: 1, weight: 0 }, phone: 0, aim: 0, aimPitch: 0, fist: 0, look: 0, lookUp: 0, gaze: 0.5, hurt: 0, seed: h, sit: b.seat ? 1 : 0, seat: b.seat ?? 0, busy: 0, yield: 0, tend: 0, time: 0, carry: 0, footLock: s.footLock };
    return s;
  }
  /** Works out a person's body and clothes, once, when they first come into view. */
  private outfit(s: Slot, b: Body, renderer: THREE.WebGLRenderer | null) {
    const who: Who = { seed: b.look, kind: b.kind ?? 'civ', role: b.role, gang: b.gang, first: b.person?.first ?? b.first, at: { ...b.at, room: b.here?.room } }, k = s.who = riderLook(wear(lookFor(who), b.wears), b.astride, b.pedal), slot = s.index, n = WIDE * HIGH * 4, h = s.seed;
    if (b.holds) k.prop = b.holds; if (b.seat && (k.bag === 'backpack' || k.bag === 'sling' || k.bag === 'tote')) k.bag = 'none'; // put down beside them
    s.open = undefined; s.held = '';
    const r = dress(k, (this.shape.image.data as unknown as Float32Array).subarray(slot * n, slot * n + VERTS * 4)); s.points = r.points; s.tall = r.tall; s.legs = r.points[HIPS_BONE * 3 + 1] / 0.884; s.ready = true;
    this.shape.addLayerUpdate(slot); this.shape.needsUpdate = true; void renderer;
    const old = (k.shape.old ?? 0) > 0.28, tough = b.kind === 'goon' || b.kind === 'guard' || b.kind === 'security';
    const walks: Clip[] = k.female
      ? tough ? ['walkBrisk', 'walk'] : old ? ['stroll', 'walkCasual'] : ['stroll', 'walkCasual', 'walkBrisk', 'stroll']
      : tough ? ['swagger', 'walk', 'walkBrisk'] : old ? ['walk', 'walkCasual', 'stroll'] : ['walk', 'walkBrisk', 'swagger', 'walkCasual'];
    const idles: Clip[] = tough ? ['idleTough', 'idleTough', 'fidget'] : b.kind === 'cop' ? ['idleTough', 'idle', 'wait'] : k.female ? ['idleLady', 'idle', 'wait'] : ['idle', 'wait', 'fidget'];
    const talks: Clip[] = ['talk', 'talk2', 'talk3'];
    s.stride = walks[Math.floor(h * 97) % walks.length];
    s.stand = b.role === 'dancer' ? 'dance' : idles[Math.floor(h * 131) % idles.length];
    s.talkClip = talks[Math.floor(h * 173) % talks.length];
    const social = b.role === 'guest' && (b.here?.room === 'club' || b.at?.trade === 'bar' || b.at?.trade === 'diner');
    s.habit = social ? (h > 0.4 ? 'drink' : s.talkClip) : undefined;
    s.call = (b.kind === 'civ' || b.role === 'worker') && hash(b.look + 0.7) < 0.12;
    if (b.kind === 'resident' && b.role === 'guest' && hash(b.look + 0.3) < 0.45) s.stand = s.talkClip;
    // Colours and cuts never change, so they are written once, after the bones.
    paint(k, h, this.pose.image.data as Float32Array, (slot * ROW + BONES * 3) * 4, r.points);
  }
  /** Shapes their hands round whatever they hold, when that changes. */
  private clasp(s: Slot, near: boolean) {
    const p = s.pose; if (!p.reach && !s.held) return;
    const holds = [0, 1].map(side => { const r = near ? p.reach?.[side] : null; return r?.d && r.w > 0.01 && p.grip ? { r: (r.r ?? 0.016) / s.tall, slant: Math.round(p.grip[12 + side] * 50) / 50, k: Math.round(r.w * 40) / 40 } : null; });
    const key = holds.some(h => h) ? JSON.stringify(holds) : '';
    if (key === (s.held ?? '')) return;
    const n = WIDE * HIGH * 4, shape = (this.shape.image.data as unknown as Float32Array).subarray(s.index * n, s.index * n + VERTS * 4);
    grip(shape, (s.open ??= shape.slice()), s.points, holds); s.held = key;
    this.shape.addLayerUpdate(s.index); this.shape.needsUpdate = true;
  }
  /** Chooses what a person's body is doing from how they are moving and what they are up to. */
  private animate(s: Slot, b: Body, dt: number, eye: THREE.Vector3) {
    const p = s.pose, dx = b.x - s.x, dz = b.z - s.z, gone = Math.hypot(dx, dz), moved = gone >= 0.0005 && gone < 2 ? gone : 0, step = dt > 0 && gone < 2 ? moved / dt : 0; s.x = b.x; s.z = b.z;
    // Capped and smoothed, so that somebody who is snapped round in one frame doesn't shuffle their feet for it.
    s.yawRate = dt > 0 && !s.fresh ? damp(s.yawRate, Math.max(-3, Math.min(3, wrap(b.yaw - s.yaw) / dt)), 1 - Math.exp(-dt * 8)) : 0; s.yaw = b.yaw;
    if (s.fresh || gone >= 2) s.footLock.fill(0);
    s.footLock[12] = Math.min(dt, 0.05);
    s.speed = s.fresh ? step : damp(s.speed, step, 1 - Math.exp(-dt * 10)); if (gone < 2) s.idle += dt;
    const alive = b.down ? 0 : 1;
    if (b.hp !== undefined && b.hp < s.hp && alive) { p.hurt = 1; if (!b.down && s.act <= 0) s.stagger = length('stagger') / 1.4; }
    if (b.hp !== undefined) s.hp = b.hp; p.hurt = Math.max(0, p.hurt - dt * 3.2); s.stagger = Math.max(0, s.stagger - dt);
    const movedFwd = -(dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)), backing = step > 0.25 && movedFwd < -0.25 * moved;
    const fighting = b.mode === 'fight' && !b.armed && b.kind !== 'cop'; let clip: Clip;
    if (b.down > 0) clip = 'fall'; else if (b.swing > 1 && s.swing <= b.swing - 0.2 && !b.armed) { clip = 'punch'; s.act = length('punch') / 1.7; s.stagger = 0; }
    else if (s.act > 0) clip = 'punch';
    else if (s.stagger > 0 && !b.seat && s.speed <= 0.25) clip = 'stagger';
    else if (s.speed > 2.4) clip = 'run'; else if (s.speed > 0.25) clip = backing ? 'stepBack' : s.stride; else if (fighting) clip = 'box'; else if (b.mode === 'flee') clip = 'scared'; else if (Math.abs(s.yawRate) > 0.45 && !b.seat && !b.working && !b.pose?.clip && s.stand !== 'dance') clip = 'turnSpot'; else clip = b.pose?.clip ?? s.stand;
    const gesture = ARMS_ONLY.has(clip) ? clip : undefined; if (gesture) clip = 'idle';
    // At a trade the legs hold one moment of standing or squatting, so the feet cannot slide and the knees cannot jump.
    const trade = alive && s.speed <= 0.25 && (b.mode === 'stand' || b.mode === undefined) ? b.trade : undefined; if (trade) clip = trade.low ? 'crouchTend' : 'idle';
    const rides = b.astride !== undefined; if (rides) { clip = 'idle'; s.speed = 0; p.astride = 1; } else p.astride = 0; p.pedal = rides ? b.pedal : undefined;
    if (b.swing > 1 && b.armed && s.swing <= b.swing - 0.2) s.act = 0.12;
    s.swing = b.swing; s.act = Math.max(0, s.act - dt);
    if (clip !== p.b.clip || s.fresh) {
      // Strides keep in step with each other; everything else starts from its own beginning. Mutate in place to avoid allocations.
      const from = p.mix > 0.5 ? p.b : p.a, fromClip = from.clip, fromT = from.t, fromOnce = from.once, gait = (c: Clip) => travel(c) > 0, isOnce = clip === 'fall' || clip === 'punch' || clip === 'stagger', t = gait(clip) && gait(fromClip) ? (fromT / length(fromClip)) * length(clip) : isOnce ? 0 : s.idle * 0.9 + s.seed * 7;
      p.a.clip = fromClip; p.a.t = fromT; p.a.once = fromOnce;
      p.b.clip = clip; p.b.t = s.fresh ? (b.down >= 1 ? 9 : s.idle) : t; p.b.once = isOnce;
      p.mix = s.fresh ? 1 : 0;
    }
    p.mix = Math.min(1, p.mix + dt / (clip === 'punch' ? 0.07 : clip === 'fall' || clip === 'stagger' ? 0.12 : 0.24));
    if (trade) { p.a.t = p.b.t = 0.3; }
    const scaleLen = s.tall * s.legs;
    for (let di = 0; di < 2; di++) { const dr = di ? p.b : p.a, l = travel(dr.clip); if (!trade) dr.t += l ? (moved / (l * scaleLen)) * length(dr.clip) : dt * (dr.clip === 'punch' ? 1.7 : dr.clip === 'fall' ? 1.25 : dr.clip === 'stagger' ? 1.4 : dr.clip === 'dance' ? 1.15 : 1); }
    if (p.mix >= 1) { p.a.clip = p.b.clip; p.a.t = p.b.t; p.a.once = p.b.once; }
    const k = 1 - Math.exp(-dt * 9), toX = eye.x - b.x, toZ = eye.z - b.z, far = Math.hypot(toX, toZ), up = eye.y - b.y - 1.58 * s.tall, off = wrap(Math.atan2(-toX, -toZ) - b.yaw), watch = b.mode === 'fight' || b.mode === 'held' || !!b.greet || b.kind === 'cop' || b.kind === 'goon' || b.kind === 'clerk', near = alive && Math.abs(up) < 1.5 && far < (b.mode === 'fight' ? 20 : b.greet ? 6 : watch ? 4.5 : 2.6) && Math.abs(off) < (watch ? 1.7 : 1.1) && b.role !== 'dancer';
    s.glance -= dt; if (near && !watch && s.glance < -GLANCE_REST && hash(b.look + 0.9) < CURIOUS) s.glance = GLANCE;
    const notice = !rides && near && (watch || s.glance > 0);
    p.gaze = damp(p.gaze, notice ? 0.92 : clip === 'fall' || rides ? 0 : 0.55, k); p.look = damp(p.look, notice ? Math.max(-1.05, Math.min(1.05, off)) : 0, k * 0.6); p.lookUp = damp(p.lookUp, notice ? Math.max(-0.4, Math.min(0.4, Math.atan2(up, far))) : 0, k * 0.6);
    // Two quick dips of the head.
    p.nod = b.nod ? Math.max(0, Math.sin(b.nod * 15.7)) * 0.32 : 0;
    p.aim = damp(p.aim, (b.armed || (b.pose?.aim && s.speed < 0.25)) && alive ? 1 : 0, k); p.aimPitch = damp(p.aimPitch, notice ? Math.atan2(up + 0.1, far) : 0, k) + (b.armed && s.act > 0 ? 0.05 : 0); p.phone = damp(p.phone, (b.pose ? b.pose.phone : s.call) && alive && b.mode !== 'flee' && b.mode !== 'fight' && b.mode !== 'held' && s.speed < 2.4 ? 1 : 0, k * 0.5); p.fist = damp(p.fist, fighting || clip === 'punch' || b.holds === 'bat' ? 1 : 0, k);
    p.yield = damp(p.yield, b.mode === 'held' ? 1 : b.mode === 'stand' ? b.pose?.raise ?? 0 : 0, k);
    p.tend = damp(p.tend, b.working && !b.trade && alive && s.speed < 0.25 ? 1 : 0, k * 0.6);
    if (trade && !b.greet) { p.gaze = damp(p.gaze, 0.85, k); p.look = damp(p.look, 0, k); p.lookUp = damp(p.lookUp, -trade.look, k); }
    // The hands ease onto the work and off it again.
    const was = s.hold ?? 0, hold = (s.hold = damp(was, trade ? 1 : 0, k * 0.6)); if (trade) s.reach = trade.reach;
    p.reach = hold > 0.01 && s.reach ? (s.reach.map(r => r && { ...r, w: r.w * hold }) as [Reach | null, Reach | null]) : undefined; p.time += dt; if (b.working) p.phone = 0; if (p.reach) p.grip ??= new Float32Array(14);
    // Running for it, fighting, hands up or at work on something, the arms are wanted elsewhere.
    const laden = !!b.carries && alive > 0 && !b.working && !b.seat && b.mode !== 'flee' && b.mode !== 'fight' && b.mode !== 'held';
    s.load = b.carries ?? s.load; p.carry = damp(p.carry, laden ? 1 : 0, k); if (laden) p.phone = 0;
    if (rides) p.phone = 0;
    if (b.seat) p.seat = b.seat; p.sit = damp(p.sit, b.seat && alive ? 1 : 0, k * 0.7); p.busy = rides || b.role === 'worker' ? 1 : (b.pose?.clip ?? s.stand).startsWith('talk') ? 0.35 : 0;
    // Layered upper-body clip: plays smoothly across the spine while standing, walking, or seated, unless hands are busy with an overlay.
    const u = p.upper!;
    const upperBlocked = !alive || rides || !!b.holds || !!b.armed || b.mode === 'fight' || b.mode === 'held' || b.mode === 'flee' || s.act > 0 || s.stagger > 0 || p.aim > 0.05 || p.carry > 0.05 || p.tend > 0.05 || p.yield > 0.05 || p.phone > 0.05;
    let wantUpper: Clip | undefined = upperBlocked ? undefined : b.pose?.upper;
    if (!upperBlocked && trade) wantUpper = trade.clip;
    if (!upperBlocked && !wantUpper) {
      if (b.greet && b.greet > 0) wantUpper = b.greet > 2.2 && s.seed > 0.5 ? 'wave' : s.talkClip;
      else if (s.habit && s.speed < 2.2 && b.role !== 'dancer' && b.role !== 'worker') {
        const cycle = (s.idle + s.seed * 17) % 9;
        if (cycle < 3.4) wantUpper = s.habit;
      }
    }
    if (!upperBlocked) wantUpper ??= gesture;
    const once = wantUpper === 'wave' || wantUpper === 'shrug' || wantUpper === 'point' || wantUpper === 'drink' || wantUpper === 'handOver';
    if (wantUpper && wantUpper !== u.b.clip) { u.a.clip = u.b.clip; u.a.t = u.b.t; u.a.once = u.b.once; u.b.clip = wantUpper; u.b.t = once ? 0 : s.idle * 0.9 + s.seed * 7; u.b.once = once; u.mix = u.weight < 0.05 ? 1 : 0; }
    else if (once && wantUpper !== s.asked) u.b.t = 0; // asked again
    s.asked = wantUpper;
    u.mix = Math.min(1, u.mix + dt / 0.24); u.a.t += dt; u.b.t += dt;
    if (u.mix >= 1) { u.a.clip = u.b.clip; u.a.t = u.b.t; u.a.once = u.b.once; }
    // A one-off lets go of the body when it has played through.
    // The wave's take ends with both arms going up, so it is let go of early.
    const shown = wantUpper && !(once && u.b.t >= length(wantUpper) - (wantUpper === 'wave' ? 0.5 : 0));
    if (trade && wantUpper === trade.clip) u.a.t = u.b.t = trade.t;
    u.weight = damp(u.weight, shown ? (trade ? 1 : b.pose?.upper ? (b.pose.upperWeight ?? 1) : 0.9) : 0, k * (shown ? 0.7 : 0.8));
    s.blink -= dt; if (s.blink < -0.13) s.blink = 1.5 + hash(s.idle) * 4.5; s.fresh = false;
  }
  /** There is room to draw MAX people. With more about, it goes to the nearest, wherever they come in the list. */
  private nearest(list: Body[], eye: THREE.Vector3) {
    if (list.length <= MAX) return list;
    const { ranked, rank } = this; rank.clear(); ranked.length = 0;
    // Somebody who already has a place counts as a little nearer, so two people about as far off don't swap back and forth.
    for (const b of list) { rank.set(b, ((b.x - eye.x) ** 2 + (b.y - eye.y) ** 2 + (b.z - eye.z) ** 2) * (this.at.has(b) ? HOLD : 1)); ranked.push(b); }
    ranked.sort((a, b) => rank.get(a)! - rank.get(b)!); ranked.length = MAX;
    return ranked;
  }
  /** How tall somebody who has been drawn is, against the common build. */
  tallOf(b: Body) { return this.at.get(b)?.tall ?? 1; }
  /** Where their head is, from between their feet, as they were last posed. Short legs, a lean or a stoop all move it. */
  headOf(b: Body) {
    const s = this.at.get(b); if (!s) return { x: 0, y: 1.5, z: 0 };
    const d = this.pose.image.data as Float32Array, o = s.index * ROW * 4 + HEAD_BONE * 12, j = HEAD_BONE * 3;
    const row = (r: number) => d[o + r] * s.points[j] + d[o + r + 1] * s.points[j + 1] + d[o + r + 2] * s.points[j + 2] + d[o + r + 3];
    return { x: row(0) - b.x, y: row(4) - b.y, z: row(8) - b.z };
  }
  update(everyone: Body[], camera: THREE.Camera, dt: number) {
    this.frame++; const eye = camera.position, d = this.pose.image.data as Float32Array, near: Slot[] = []; let fresh = 0;
    this.view.setFromProjectionMatrix(this.PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const list = this.nearest(everyone, eye);
    for (const b of list) { const s = this.at.get(b); if (s) s.used = this.frame; }
    for (const b of list) {
      const s = this.claim(b); if (!s) continue; s.used = this.frame;
      // A room full of people is dressed over a few frames, so opening a door never stutters.
      // Somebody who has drawn a weapon is dressed again, with it in their hand.
      if (!s.ready || (b.holds && s.who.prop !== b.holds)) { if (fresh++ >= 5 && !s.ready) continue; this.outfit(s, b, null); }
      this.animate(s, b, dt, eye);
      this.ball.center.set(b.x, b.y + 0.9, b.z); if (this.view.intersectsSphere(this.ball)) { s.d2 = (b.x - eye.x) ** 2 + (b.z - eye.z) ** 2 + (b.y - eye.y) ** 2; near.push(s); }
    }
    near.sort((a, b) => a.d2 - b.d2);
    const count = [0, 0, 0]; this.triangles = 0; let shades = 0; this.carried.length = 0; this.grips.length = 0;
    for (const s of near) {
      const b = s.body!, slot = s.index, at = slot * ROW * 4, r = Math.sqrt(s.d2), l = r < NEAR.metres && count[0] < NEAR.most ? 0 : r < MIDDLE.metres && count[1] < MIDDLE.most ? 1 : 2;
      solve(s.pose, s.points, s.tall, b.x, b.y, b.z, b.yaw, d, at, l as 0 | 1 | 2); if (b.astride) tip(d, at, b, Math.sin(b.yaw), Math.cos(b.yaw), b.astride, 0); if (b.tumble) tip(d, at, b, Math.cos(b.yaw), -Math.sin(b.yaw), -b.tumble, 0.9);
      this.clasp(s, l < 2);
      const x = at + (BONES * 3 + 9) * 4; d[at + (BONES * 3 + 1) * 4 + 3] = b.indoors ? 0.88 : 0; d[x + 2] = s.who.prop === 'bat' ? (b.holds === 'bat' && !b.down ? 2 : 0) : s.who.prop === 'pistol' ? (b.armed ? 1 : 0) : s.pose.phone > 0.4 ? 1 : 0; d[x + 3] = s.blink < 0 || b.down > 0.9 ? 1 : 0;
      if (s.load && s.pose.carry > 0.5) this.carried.push(this.inArms(s, b, d, at));
      if (b.trade && s.hold! > 0.3 && l < 2) { const g = s.pose.grip!, v = (i: number): [number, number, number] => [g[i], g[i + 1], g[i + 2]]; this.grips.push({ body: b, right: v(0), left: v(6), rightAxis: v(3), leftAxis: v(9) }); }
      this.lods[l].slots.setX(count[l]++, slot); this.triangles += DETAIL[l];
      if (r < 40 && b.astride === undefined && !b.tumble) { const lie = b.down, hx = d[at + 3 + 0] + d[at] * 0 + d[at + 1] * 0.9, hz = d[at + 11] + d[at + 9] * 0.9, w = 0.95 + lie * 0.5; this.shade.setMatrixAt(shades++, this.M.makeScale(w, 1, w).setPosition(hx, b.y + 0.02, hz)); }
    }
    this.lods.forEach((l, i) => { l.geo.instanceCount = count[i]; l.mesh.visible = count[i] > 0; if (count[i] > 0) l.slots.needsUpdate = true; });
    this.shade.count = shades; this.shade.visible = shades > 0;
    if (shades > 0) this.shade.instanceMatrix.needsUpdate = true;
    if (near.length > 0) this.pose.needsUpdate = true;
  }
  /** Between the two hands, standing on their palms. */
  private inArms(s: Slot, b: Body, d: Float32Array, at: number): Carried {
    let x = 0, y = 0, z = 0;
    for (const h of HANDS) { const o = at + h * 12, jx = s.points[h * 3], jy = s.points[h * 3 + 1], jz = s.points[h * 3 + 2]; x += (d[o] * jx + d[o + 1] * jy + d[o + 2] * jz + d[o + 3]) / 2; y += (d[o + 4] * jx + d[o + 5] * jy + d[o + 6] * jz + d[o + 7]) / 2; z += (d[o + 8] * jx + d[o + 9] * jy + d[o + 10] * jz + d[o + 11]) / 2; }
    return { item: s.load!, furn: null, x: x - Math.sin(b.yaw) * 0.08, y: y + PALM * s.tall, z: z - Math.cos(b.yaw) * 0.08, yaw: b.yaw, size: HELD };
  }
  /** Lets the next city start with nobody in it. */
  dispose() { this.shape.dispose(); this.pose.dispose(); }
}
/** Turns a whole figure by `angle` about the level line (ax, az) that runs `up` metres over its feet. */
function tip(d: Float32Array, at: number, b: Body, ax: number, az: number, angle: number, up: number) {
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  const R = [t * ax * ax + c, -s * az, t * ax * az, s * az, c, -s * ax, t * ax * az, s * ax, t * az * az + c], p = [b.x, b.y + up, b.z], col = [0, 0, 0];
  for (let bone = 0; bone < BONES; bone++) {
    const o = at + bone * 12;
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 3; i++) col[i] = d[o + i * 4 + j] - (j === 3 ? p[i] : 0);
      for (let i = 0; i < 3; i++) d[o + i * 4 + j] = R[i * 3] * col[0] + R[i * 3 + 1] * col[1] + R[i * 3 + 2] * col[2] + (j === 3 ? p[i] : 0);
    }
  }
}
void BODY;
