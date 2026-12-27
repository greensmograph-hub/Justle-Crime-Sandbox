import { clamp } from '../core/rng';
import { STEP, type Colliders } from './physics';

/** Where the player is and looks. `bob` counts strides, half a turn for each footstep, and `lag` smooths the view over stairs. */
export interface Stance { x: number; y: number; z: number; yaw: number; pitch: number; vy: number; bob: number; lag: number }
export interface Steer { x: number; z: number; run: boolean; jump: boolean; crouch: boolean }
/** What the body moves through, and who hears about it. */
export interface Footing {
  walls: Colliders; /** Carrying something in both arms. */ laden: boolean; /** Walking speed against the usual, held back while aiming. */ pace?: number; /** 1 is too tired to slide, 2 too worn out to sprint or climb. */ tired?: 0 | 1 | 2; /** Sprint speed, against the usual. */ fleet?: number;
  ground(x: number, z: number): number; push?(p: Stance): void; foot?(volume: number): void; hurt?(damage: number): void;
  /** Where the water is, and its level. */ water?(x: number, z: number): boolean; sea?: number; splash?(): void;
  /** The body did something that takes energy. */ effort?(what: Effort): void; /** The body was asked for something it is too tired for. */ refuse?(what: 'slide' | 'sprint' | 'climb'): void;
}

export type Effort = 'slide' | 'climb' | 'jump';
const RADIUS = 0.35, TALL = 1.7, LOW = 1.15, EYE = 1.6, EYE_LOW = 1.02, EYE_SLIDE = 0.72;
const WALK = 4, SPRINT = 6.6, TIRED = 5.6, CROUCH = 2, SLIDE = 8.2, SLIDE_TIME = 0.8;
/** Jumps leave fast and fall faster, which reads as weight. */
const JUMP = 5.2, RISE = 15, FALL = 19, TERMINAL = 40, SAFE = 13;
/** Seconds of grace: jumping just after an edge, and pressing jump just before landing. */
const COYOTE = 0.1, BUFFER = 0.13;
/** Ledges that can be climbed, measured from the feet. */
const LEDGE_MIN = STEP + 0.01, LEDGE_MAX = 1.5;
/** Treading water: feet this far under the surface keeps the eyes just clear of it. */
const DRAUGHT = 1.25, SWIM = 1.8, STROKE = 2.7, BANK_REACH = 1.5;
const ease = (k: number, dt: number) => 1 - Math.exp(-k * dt), smooth = (t: number) => t * t * (3 - 2 * t);

/** The player's body on foot: weight, footing and the feelings the camera and hands are drawn from. No rendering, so it can be tested. */
export class Walker {
  vx = 0; vz = 0; grounded = true; crouched = false; swimming = false;
  /** Seconds of slide left, and the climb in progress. */
  slide = 0; climb: { t: number; time: number; x: number; y: number; z: number; tx: number; ty: number; tz: number } | null = null;
  /** For the view: eye height, stride size, sprint feel, lean, landing dip, nod, recoil, and the underside overhead. */
  eye = EYE; gait = 0; rush = 0; lean = 0; dip = 0; nod = 0; recoil = 0; roof = Infinity;
  private dipV = 0; private sinceGround = 0; private wantJump = 0; private jumpHeld = false; private crouchHeld = false; private rest = 0; private at = { x: NaN, y: 0, z: 0 };

  get speed() { return Math.hypot(this.vx, this.vz); }
  kick(n: number) { this.recoil = Math.min(0.09, this.recoil + n); }

  step(p: Stance, i: Steer, dt: number, f: Footing) {
    // Lifts, cars and hospital beds move the player without walking. Nothing carries over from before.
    if (!(Math.hypot(p.x - this.at.x, p.y - this.at.y, p.z - this.at.z) < 0.5)) { this.vx = this.vz = this.slide = 0; this.climb = null; p.lag = 0; }
    const pressed = i.jump && !this.jumpHeld, ducked = i.crouch && !this.crouchHeld; this.jumpHeld = i.jump; this.crouchHeld = i.crouch;
    this.wantJump = pressed ? BUFFER : Math.max(0, this.wantJump - dt); this.rest = Math.max(0, this.rest - dt);
    const wet = !this.climb && !!f.water?.(p.x, p.z) && p.y <= (f.sea ?? 0) + 0.02;
    if (wet && !this.swimming) f.splash?.();
    this.swimming = wet;
    if (this.climb) this.climbStep(p, dt); else if (wet) this.swim(p, i, dt, f); else this.move(p, i, dt, f, ducked);
    this.feel(p, i, dt, f);
    this.at.x = p.x; this.at.y = p.y; this.at.z = p.z;
  }

  private move(p: Stance, i: Steer, dt: number, f: Footing, ducked: boolean) {
    const { walls } = f, len = Math.hypot(i.x, i.z), ix = len ? i.x / len : 0, iz = len ? i.z / len : 0, cs = Math.cos(p.yaw), sn = Math.sin(p.yaw);
    const tired = f.tired ?? 0, eager = i.run && iz < -0.5 && !this.crouched, sprint = eager && tired < 2; if (eager && !sprint) f.refuse?.('sprint');
    if (ducked && this.grounded && this.speed > 5 && !f.laden && !this.rest) if (tired) f.refuse?.('slide'); else { f.effort?.('slide'); const k = SLIDE / this.speed; this.vx *= k; this.vz *= k; this.slide = SLIDE_TIME; this.rest = SLIDE_TIME + 0.45; f.foot?.(1); }
    // Stand up again only where there is room to.
    if (i.crouch || this.slide > 0) this.crouched = true; else if (this.crouched && walls.ceiling(p.x, p.z, RADIUS - 0.02, p.y + LOW - 0.1) >= p.y + TALL) this.crouched = false;
    if (this.slide > 0) {
      this.slide = Math.max(0, this.slide - dt); const k = Math.exp(-dt * 1.3); this.vx *= k; this.vz *= k;
      if (this.speed < 2.6 || !this.grounded) this.slide = 0;
    } else {
      // Backing up and sidestepping are slower than walking ahead.
      const top = (sprint ? (tired ? TIRED : SPRINT) * (f.fleet ?? 1) : this.crouched ? CROUCH : WALK) * (iz > 0.5 ? 0.78 : Math.abs(ix) > 0.8 ? 0.9 : 1) * (f.laden ? 0.82 : 1) * (f.pace ?? 1), tx = (cs * ix + sn * iz) * top, tz = (-sn * ix + cs * iz) * top;
      const grip = this.grounded ? (len ? (sprint && this.speed > WALK * 0.8 ? 6 : 12) : 14) : len ? 2.2 : 0.2, k = ease(grip, dt);
      this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k; if (!len && this.speed < 0.05) this.vx = this.vz = 0;
    }
    const x = p.x, z = p.z, tall = this.crouched ? LOW : TALL; p.x += this.vx * dt; p.z += this.vz * dt;
    if (walls.resolve(p, RADIUS, p.y, STEP, tall) && dt > 0) {
      // Slide along walls, and lose only the speed that went into them.
      const ax = (p.x - x) / dt, az = (p.z - z) / dt, a = Math.hypot(ax, az), k = a > this.speed ? this.speed / a : 1; this.vx = ax * k; this.vz = az * k;
    }
    f.push?.(p);

    const floor = walls.top(p.x, p.z, p.y, f.ground(p.x, p.z), STEP), was = p.y, onto = p.vy <= 0 && p.vy > -2.5 && p.y - floor < STEP * 0.8;
    if (onto) { p.y = floor; p.vy = 0; p.lag = clamp(p.lag + was - floor, -0.34, 0.34); this.grounded = true; this.sinceGround = 0; } else { this.grounded = false; this.sinceGround += dt; }
    // Holding jump in the air catches a ledge on the way up or down.
    if ((this.wantJump > 0 || (this.jumpHeld && !this.grounded && p.vy > -6)) && !f.laden && len && iz < 0.1) { if (tired > 1) { if (this.wantJump > 0 && this.findLedge(p, walls, true)) f.refuse?.('climb'); } else if (this.findLedge(p, walls)) { f.effort?.('climb'); return; } }
    if (this.wantJump > 0) {
      if (this.sinceGround < COYOTE && p.vy <= 0 && walls.ceiling(p.x, p.z, RADIUS - 0.02, p.y + LOW - 0.1) >= p.y + TALL) {
        p.vy = JUMP * (f.laden ? 0.85 : 1); this.grounded = false; this.sinceGround = COYOTE; this.wantJump = 0; this.slide = 0; this.dipV -= 0.35; f.foot?.(0.7); f.effort?.('jump');
      }
    }
    if (this.grounded) return;
    // Letting go early makes a shorter hop.
    p.vy = Math.max(-TERMINAL, p.vy - (p.vy > 0 ? (this.jumpHeld ? RISE : RISE * 2) : FALL) * dt); p.y += p.vy * dt;
    if (p.vy > 0) { const over = walls.ceiling(p.x, p.z, RADIUS - 0.02, was + tall - 0.2); if (p.y + tall > over) { p.y = Math.max(was, over - tall); p.vy = 0; } }
    else if (p.y <= floor) {
      const hit = -p.vy; p.y = floor; p.vy = 0; this.grounded = true; this.sinceGround = 0; this.dipV -= Math.min(2.2, hit * 0.2);
      if (hit > 2) f.foot?.(Math.min(1.5, 0.6 + hit * 0.1));
      if (hit > SAFE) f.hurt?.((hit - SAFE + 0.6) * 10);
    }
  }

  /** In the water: slow, no jumping, and out only by hauling up a bank. */
  private swim(p: Stance, i: Steer, dt: number, f: Footing) {
    const len = Math.hypot(i.x, i.z), ix = len ? i.x / len : 0, iz = len ? i.z / len : 0, cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), water = f.water!;
    const top = i.run && (f.tired ?? 0) < 2 ? STROKE : SWIM, k = ease(3.5, dt);
    this.vx += ((cs * ix + sn * iz) * top - this.vx) * k; this.vz += ((-sn * ix + cs * iz) * top - this.vz) * k; this.slide = 0; this.crouched = false; this.grounded = true;
    const x = p.x, z = p.z; p.x += this.vx * dt; p.z += this.vz * dt;
    // Land, and whatever is built out over the water, stops a swimmer.
    if (!water(p.x, p.z)) { if (water(p.x, z)) { p.z = z; this.vz = 0; } else if (water(x, p.z)) { p.x = x; this.vx = 0; } else { p.x = x; p.z = z; this.vx = this.vz = 0; } }
    // Sink to treading depth, however hard the fall was.
    const float = (f.sea ?? 0) - DRAUGHT;
    p.vy = 0; p.y += (float - p.y) * ease(5, dt);
    if (this.wantJump > 0) this.haulOut(p, f);
  }

  /** The nearest dry footing within arm's reach, looking ahead first. */
  private haulOut(p: Stance, f: Footing) {
    for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const dx = -Math.sin(p.yaw + turn), dz = -Math.cos(p.yaw + turn);
      for (let d = 0.3; d <= BANK_REACH; d += 0.15) {
        if (f.water!(p.x + dx * d, p.z + dz * d)) continue;
        const x = p.x + dx * (d + 0.6), z = p.z + dz * (d + 0.6), y = f.ground(x, z), q = { x, z }; f.walls.resolve(q, RADIUS, y, STEP, LOW);
        // Nor through a fence that stands higher than a bank wall, such as the cage on a bridge.
        if (f.water!(x, z) || Math.hypot(q.x - x, q.z - z) > 0.25 || !f.walls.clear(p.x, p.z, x, z, 0.8, 'gate')) break;
        this.climb = { t: 0, time: 1, x: p.x, y: p.y, z: p.z, tx: q.x, ty: y, tz: q.z };
        this.wantJump = 0; this.swimming = this.grounded = false; f.effort?.('climb'); return;
      }
    }
  }

  /** Something in front that is too high to step on but low enough to pull up onto, with room to be there. */
  private findLedge(p: Stance, walls: Colliders, look = false): boolean {
    const dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw);
    for (const d of [RADIUS + 0.1, RADIUS + 0.3]) {
      const x = p.x + dx * d, z = p.z + dz * d, y = walls.top(x, z, p.y, -99, LEDGE_MAX), h = y - p.y;
      if (h < LEDGE_MIN) continue;
      const q = { x: x + dx * 0.12, z: z + dz * 0.12 }, ox = q.x, oz = q.z; walls.resolve(q, RADIUS, y, STEP, LOW);
      if (Math.hypot(q.x - ox, q.z - oz) > 0.25 || walls.top(q.x, q.z, y, -99, 0.05) < y - 0.05 || walls.ceiling(q.x, q.z, RADIUS - 0.02, y + STEP) < y + LOW || walls.ceiling(p.x, p.z, RADIUS - 0.02, p.y + LOW) < y + LOW) continue;
      if (look) return true;
      this.climb = { t: 0, time: (0.26 + h * 0.24) * (this.speed > 5 ? 0.75 : 1), x: p.x, y: p.y, z: p.z, tx: q.x, ty: y, tz: q.z };
      this.wantJump = 0; this.slide = 0; this.grounded = false; p.vy = 0; return true;
    }
    return false;
  }
  private climbStep(p: Stance, dt: number) {
    const c = this.climb!; c.t = Math.min(1, c.t + dt / c.time);
    // Up first, then over.
    const up = smooth(Math.min(1, c.t / 0.75)), over = smooth(clamp((c.t - 0.4) / 0.6, 0, 1));
    p.x = c.x + (c.tx - c.x) * over; p.z = c.z + (c.tz - c.z) * over; p.y = c.y + (c.ty - c.y) * up; p.vy = 0;
    if (c.t < 1) return;
    const dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz) || 1; this.vx = (dx / d) * 2; this.vz = (dz / d) * 2; this.climb = null; this.dipV -= 0.5; this.crouched = true; // stands up next frame if it can
  }

  private feel(p: Stance, i: Steer, dt: number, f: Footing) {
    const v = this.speed, afoot = this.grounded && !this.slide, side = this.vx * Math.cos(p.yaw) - this.vz * Math.sin(p.yaw);
    p.lag *= Math.exp(-dt * 14);
    const low = this.slide > 0 ? EYE_SLIDE : this.crouched && !this.climb ? EYE_LOW : EYE; this.eye += (low - this.eye) * ease(this.slide > 0 ? 14 : 11, dt);
    this.gait += ((afoot ? Math.min(1.6, v / WALK) : 0) - this.gait) * ease(9, dt);
    this.rush += ((this.slide > 0 ? 1.3 : i.run ? clamp((v - WALK) / (SPRINT - WALK), 0, 1) : 0) - this.rush) * ease(7, dt);
    this.lean += ((this.slide > 0 ? 0.045 : -side * 0.0032) - this.lean) * ease(8, dt);
    this.nod += ((this.climb ? -0.12 * Math.sin(this.climb.t * Math.PI) : this.grounded ? 0 : clamp(p.vy * 0.004, -0.04, 0.02)) - this.nod) * ease(10, dt);
    this.recoil *= Math.exp(-dt * 11);
    // The knees: a spring that landings push down. Small steps keep it steady at low frame rates.
    for (let left = dt; left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.dipV += (-190 * this.dip - 20 * this.dipV) * h; this.dip = clamp(this.dip + this.dipV * h, -0.28, 0.05); }
    this.roof = f.walls.ceiling(p.x, p.z, 0.12, p.y + 0.6);
    if (afoot && v > 0.4) {
      // Longer strides at speed rather than a blur of short ones.
      const from = Math.floor(p.bob / Math.PI); p.bob += (Math.PI * v * dt) / (this.crouched ? 1.05 : 0.8 + v * 0.21);
      if (Math.floor(p.bob / Math.PI) !== from) f.foot?.(this.crouched ? 0.3 : clamp(v / 5, 0.5, 1.25));
    }
  }
}
