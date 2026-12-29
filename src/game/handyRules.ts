import { Rng } from '../core/rng';
import type { FaultKind } from '../world/damage';

/**
 * The rules of the six repair games, with no drawing. Every game is a few short stages on a flat board 480 by 270, worked
 * with one cursor and one button. Whatever happens is queued in `events` for src/ui/handy.ts to show and sound.
 */
export const BOARD = { w: 480, h: 270 };
export type Game = 'boards' | 'boiler' | 'fusebox' | 'hinges' | 'flood' | 'patch';
/** All repairable faults: apartment rundown faults plus shop/building machine repairs. */
export type RepairKind = FaultKind | 'sign' | 'ac' | 'cooler';
export const GAME_OF: Record<RepairKind, Game> = {
  windows: 'boards', boiler: 'boiler', fuses: 'fusebox', door: 'hinges', flood: 'flood',
  holes: 'patch', stairs: 'patch', leak: 'patch', vent: 'hinges', storage: 'patch',
  sign: 'fusebox', ac: 'boiler', cooler: 'boiler',
};
export type Stage = 'pry' | 'wipe' | 'valves' | 'pressure' | 'pilot' | 'pull' | 'wires' | 'lift' | 'screws' | 'latch' | 'seek' | 'crank' | 'pump' | 'spread';
export const TITLES: Record<Stage, string> = {
  pry: 'Pry the boards off, nail by nail', wipe: 'Wipe the glass clean', valves: 'Set each valve to its mark', pressure: 'Bring the pressure into the green, and hold it there', pilot: 'Light the pilot',
  pull: 'Pull the blown ones', wires: 'Match the wires', lift: 'Lift it until the hinges line up, and hold', screws: 'Drive each one home', latch: 'Swing it shut: catch the latch',
  seek: 'Find the leak', crank: 'Close the valve', pump: 'Run the pump', spread: 'Fill it in',
};
export const HELP: Record<Stage, string> = {
  pry: 'Hold on a nail to pull. Let go before the glass gives.', wipe: 'Hold and sweep over the grime.', valves: 'Hold on a wheel to turn it. Let go on the mark.', pressure: 'Hold to pump, let go to ease off.', pilot: 'Click when the needle is in the green.',
  pull: 'Click the bad ones. Don’t rush, or it bites.', wires: 'Click a wire, then its match. Don’t rush.', lift: 'Hold to lift, ease off to let it sag.', screws: 'Hold on each. Let go when it sits flush.', latch: 'Click as the edge crosses the frame.',
  seek: 'The drip gets louder as you close in. Click on it.', crank: 'Circle the wheel with the mouse, or tap A and D in turn.', pump: 'Hold to pump. Let the motor cool before it stalls.', spread: 'Hold and sweep until every patch is covered.',
};
export const STAGES: Record<RepairKind, Stage[]> = {
  windows: ['pry', 'wipe'], boiler: ['valves', 'pressure', 'pilot'], fuses: ['pull', 'wires'], door: ['lift', 'screws', 'latch'], flood: ['seek', 'crank', 'pump'],
  holes: ['pull', 'spread'], stairs: ['pull', 'screws'], leak: ['seek', 'spread'], vent: ['lift', 'screws'], storage: ['pull', 'screws'],
  sign: ['pull', 'wires', 'pilot'], ac: ['screws', 'crank', 'pressure'], cooler: ['wires', 'valves', 'pilot'],
};
export const REPAIR_NAMES: Record<RepairKind, string> = {
  windows: 'Boarded windows', boiler: 'Dead boiler', fuses: 'Blown fuse box', door: 'Broken door', flood: 'Flooded basement',
  holes: 'Holes in the walls', stairs: 'Broken stair treads', leak: 'Leaking roof', vent: 'Toppled roof vent', storage: 'Smashed storage cages',
  sign: 'Flickering neon sign', ac: 'Seized AC unit', cooler: 'Broken shop cooler',
};

export interface RepairMods {
  /** Damage severity 1 (light) to 3 (severe). Tightens targets and speeds up needles/heat. */
  severity?: 1 | 2 | 3;
  /** Extra slips allowed from handyman tool gear. */
  extraSlips?: number;
  /** Multiplier on screw/pry/wipe work speed (from impact driver). */
  workSpeed?: number;
  /** Reduces rush-wire shock cooldown (from insulated multimeter). */
  safeWires?: boolean;
}

export interface Item { x: number; y: number; /** 0 to 1 and beyond: how far it has come. */ v: number; done: boolean; want?: boolean; target?: number; color?: number }
export interface Ev { t: 'good' | 'bad' | 'stage' | 'tick' | 'work' | 'won' | 'lost'; x: number; y: number; text?: string; /** What kind of thing it was. */ what?: string }
export const SLIPS = 4;
/** Seconds between two touches of live wires that count as rushing. */
export const RUSH = 0.45;
const R = 30;

export class Repair {
  readonly stages: Stage[]; at = 0; items: Item[] = []; x = BOARD.w / 2; y = BOARD.h / 2; held = false; slips = 0; time = 0; state: 'open' | 'won' | 'lost' = 'open'; combo = 0; events: Ev[] = [];
  /** A needle, gauge or water level, and the band on it. */ v = 0; lo = 0; hi = 0; /** Glass strain, motor heat. */ heat = 0; /** Progress through a held stage. */ done = 0;
  /** A moment between stages. */ pause = 0; /** Time the motor is stalled. */ stall = 0; picked = -1;
  private rng: Rng; private on = -1; private last = -9; private angle: number | null = null; private side = ''; private tick = 0;
  readonly severity: 1 | 2 | 3;
  readonly maxSlips: number;
  private readonly pace: number;
  private readonly workSpeed: number;
  private readonly rushGap: number;

  constructor(readonly kind: RepairKind, seed: number, /** Steadier hands get wider marks. */ readonly steady = 1, mods?: RepairMods) {
    this.rng = new Rng(seed >>> 0);
    this.severity = mods?.severity ?? 1;
    this.pace = this.severity === 3 ? 1.48 : this.severity === 2 ? 1.24 : 1;
    this.maxSlips = (this.severity >= 2 ? 3 : SLIPS) + (mods?.extraSlips ?? 0);
    this.workSpeed = mods?.workSpeed ?? 1;
    this.rushGap = mods?.safeWires ? RUSH * 0.45 : RUSH;
    this.stages = STAGES[kind];
    this.lay();
  }
  get stage() { return this.stages[this.at]; }
  get game() { return GAME_OF[this.kind]; }
  private get wide() {
    const sevCut = this.severity === 3 ? 0.68 : this.severity === 2 ? 0.82 : 1;
    return Math.min(1.35, Math.max(0.52, this.steady * sevCut));
  }
  get score() { return this.state === 'lost' ? 0 : Math.max(0.2, Math.min(1, 1 - this.slips * 0.2 - Math.max(0, this.time - 35) * 0.008)); }
  get stars() { return this.state !== 'won' ? 0 : this.slips === 0 ? 3 : this.slips <= 2 ? 2 : 1; }

  private lay() {
    const r = this.rng, item = (x: number, y: number, more: Partial<Item> = {}): Item => ({ x, y, v: 0, done: false, ...more });
    this.v = 0; this.heat = 0; this.done = 0; this.on = -1; this.picked = -1; this.angle = null; this.side = ''; this.stall = 0; this.items = [];
    switch (this.stage) {
      case 'pry': for (let b = 0; b < 3; b++) for (const x of [132, 348]) this.items.push(item(x + r.int(-8, 8), 66 + b * 66 + r.int(-7, 7))); break;
      case 'wipe': for (let i = 0; i < 15; i++) this.items.push(item(140 + (i % 5) * 50, 75 + Math.floor(i / 5) * 56)); break;
      case 'spread': for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const edge = (i === 0 || i === 5) && (j === 0 || j === 3); if (!edge && r.chance(0.8)) this.items.push(item(140 + i * 40, 75 + j * 40)); } break;
      case 'valves': for (let i = 0; i < 3; i++) this.items.push(item(110 + i * 130, 140, { target: r.range(0.35, 0.85) })); break;
      case 'pressure': this.lo = r.range(0.5, 0.62); this.hi = this.lo + 0.18 * this.wide; break;
      case 'lift': this.lo = r.range(0.55, 0.65); this.hi = this.lo + 0.14 * this.wide; break;
      case 'pilot': case 'latch': this.lo = r.range(0.55, 0.7); this.hi = this.lo + 0.15 * this.wide; break;
      case 'pull': {
        const n = 8, bad = new Set(r.shuffle([...Array(n).keys()]).slice(0, 3 + r.int(0, 1)));
        for (let i = 0; i < n; i++) this.items.push(item(105 + (i % 4) * 90, 95 + Math.floor(i / 4) * 90, { want: bad.has(i) })); break;
      }
      case 'wires': { const to = r.shuffle([0, 1, 2, 3]); for (let i = 0; i < 4; i++) this.items.push(item(120, 62 + i * 50, { color: i })); for (let i = 0; i < 4; i++) this.items.push(item(360, 62 + i * 50, { color: to[i] })); break; }
      case 'screws': for (const [x, y] of [[150, 80], [150, 190], [330, 80], [330, 190]]) this.items.push(item(x, y)); break;
      case 'seek': this.items.push(item(r.int(70, 410), r.pick([80, 140, 200]))); break;
      case 'crank': this.items.push(item(240, 145)); break;
      case 'pump': this.v = 1; break;
    }
  }

  private say(t: Ev['t'], x = this.x, y = this.y, text?: string) { this.events.push({ t, x, y, text, what: this.stage }); }
  private good(x: number, y: number, text?: string) { this.combo++; this.say('good', x, y, text ?? (this.combo > 2 ? `${this.combo} IN A ROW` : undefined)); }
  private slip(x: number, y: number, text: string) {
    this.slips++; this.combo = 0; this.say('bad', x, y, text);
    if (this.slips >= this.maxSlips) { this.state = 'lost'; this.held = false; this.say('lost', BOARD.w / 2, BOARD.h / 2, 'BOTCHED'); }
  }
  /** The thing under the cursor that is still to be done. */
  under(reach = R): number {
    let best = -1, far = reach;
    this.items.forEach((q, i) => { const d = Math.hypot(q.x - this.x, q.y - this.y); if (!q.done && d < far) { far = d; best = i; } });
    return best;
  }
  move(dx: number, dy: number) {
    this.x = Math.max(0, Math.min(BOARD.w, this.x + dx)); this.y = Math.max(0, Math.min(BOARD.h, this.y + dy));
    if (this.stage === 'crank' && this.state === 'open' && !this.pause) {
      const cx = 240, cy = 145; if (Math.hypot(this.x - cx, this.y - cy) < 14) return;
      const a = Math.atan2(this.y - cy, this.x - cx);
      if (this.angle !== null) { let d = a - this.angle; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; this.turn(Math.max(0, d) / (Math.PI * 2 * 2.5)); }
      this.angle = a;
    }
  }
  /** A tap of A or D, for turning a wheel from the keys. */
  tap(side: 'left' | 'right') { if (this.stage === 'crank' && this.state === 'open' && !this.pause && side !== this.side) { this.side = side; this.turn(0.055); } }
  private turn(by: number) {
    const q = this.items[0]; if (!q || q.done || by <= 0) return; const was = Math.floor(q.v * 8); q.v = Math.min(1, q.v + by);
    if (Math.floor(q.v * 8) !== was) this.say('tick', q.x, q.y);
    if (q.v >= 1) { q.done = true; this.good(q.x, q.y, 'SHUT TIGHT'); }
  }

  press(down: boolean) {
    if (down === this.held) return; this.held = down;
    if (this.state !== 'open' || this.pause > 0) return;
    const i = this.under(this.stage === 'valves' ? 46 : R);
    if (!down) { this.release(); return; }
    const q = this.items[i];
    switch (this.stage) {
      case 'pry': case 'screws': case 'valves': this.on = i; break;
      case 'pull': case 'wires': {
        if (!q) return; const rushed = this.time - this.last < this.rushGap; this.last = this.time;
        if (rushed) { this.slip(q.x, q.y, this.kind === 'fuses' || this.kind === 'sign' ? 'ZAP! SLOW DOWN' : 'TOO HASTY'); return; }
        if (this.stage === 'pull') {
          if (q.want) { q.done = true; this.good(q.x, q.y); } else this.slip(q.x, q.y, 'THAT ONE WAS FINE');
        } else if (i < 4) { this.picked = i; this.say('tick', q.x, q.y); }
        else if (this.picked >= 0) {
          const a = this.items[this.picked];
          if (a.color === q.color) { a.done = q.done = true; a.v = i; this.picked = -1; this.good(q.x, q.y); } else this.slip(q.x, q.y, 'WRONG TERMINAL');
        }
        break;
      }
      case 'pilot': case 'latch':
        if (this.v >= this.lo && this.v <= this.hi) { this.done = 1; this.good(240, 135, this.stage === 'pilot' ? 'WHOOMPH!' : 'CLICK!'); } else this.slip(240, 135, this.stage === 'pilot' ? 'NO SPARK' : 'IT BOUNCED');
        break;
      case 'seek': {
        const t = this.items[0]; if (Math.hypot(t.x - this.x, t.y - this.y) < 22 * this.wide) { t.done = true; this.good(t.x, t.y, 'THERE IT IS'); } else this.slip(this.x, this.y, 'DRY HERE');
        break;
      }
    }
  }
  private release() {
    const q = this.items[this.on]; this.on = -1; if (!q || q.done) return;
    if (this.stage === 'screws') {
      if (q.v >= 0.85) { q.done = true; this.good(q.x, q.y, q.v > 0.95 && q.v < 1.08 ? 'FLUSH!' : undefined); }
    } else if (this.stage === 'valves') {
      const off = Math.abs(q.v - q.target!);
      if (off < 0.07 * this.wide) { q.done = true; q.v = q.target!; this.good(q.x, q.y, off < 0.025 ? 'DEAD ON!' : undefined); }
      else if (q.v > q.target!) { this.slip(q.x, q.y, 'PAST THE MARK'); q.v = 0; }
    }
  }

  step(dt: number) {
    if (this.state !== 'open') return;
    if (this.pause > 0) { if ((this.pause -= dt) <= 0) { this.pause = 0; this.at++; this.lay(); this.say('stage', BOARD.w / 2, BOARD.h / 2); } return; }
    this.time += dt; this.tick -= dt; this.stall = Math.max(0, this.stall - dt);
    const q = this.items[this.on], held = this.held;
    const beat = (every: number, x = this.x, y = this.y) => { if (this.tick <= 0) { this.tick = every; this.say('work', x, y); } };
    switch (this.stage) {
      case 'pry':
        // Only while the cursor stays on the nail.
        if (q && held && Math.hypot(q.x - this.x, q.y - this.y) < R * 1.3) {
          q.v += (dt * this.workSpeed) / 1.15; this.heat += (dt * 0.95 * this.pace) / this.wide; beat(0.16, q.x, q.y);
          if (this.heat >= 1) { this.heat = 0.35; q.v = 0; this.on = -1; this.slip(q.x, q.y, 'THE GLASS CRACKED'); }
          else if (q.v >= 1) { q.done = true; this.on = -1; this.good(q.x, q.y, this.heat < 0.45 ? 'CLEAN PULL' : undefined); }
        } else this.heat = Math.max(0, this.heat - dt * 1.5);
        break;
      case 'screws':
        if (q && held) { q.v += (dt * this.workSpeed) / 1.2; beat(0.11, q.x, q.y); if (q.v > 1.22) { q.v = 0; this.on = -1; this.slip(q.x, q.y, 'STRIPPED IT'); } }
        break;
      case 'valves':
        if (q && held) { const was = Math.floor(q.v * 12); q.v += dt * 0.42 * this.pace; if (q.v >= 1) { q.v = 0; } if (Math.floor(q.v * 12) !== was) this.say('tick', q.x, q.y); }
        break;
      case 'pressure': case 'lift':
        this.v = Math.max(0, this.v + dt * (held ? 0.55 * this.pace : -0.42 * this.pace));
        if (held) beat(0.2, 240, 135);
        if (this.v >= this.lo && this.v <= this.hi) this.done = Math.min(1, this.done + dt / 1.6); else this.done = Math.max(0, this.done - dt * 0.5);
        if (this.v >= 0.98) { this.v = 0.4; this.done = 0; this.slip(240, 90, this.stage === 'pressure' ? 'THE RELIEF VALVE BLEW' : 'IT JUMPED THE PIN'); }
        if (this.done >= 1) this.good(240, 135, 'RIGHT THERE');
        break;
      case 'pilot': case 'latch': if (this.done < 1) { const t = (this.time * 0.75 * this.pace) % 2; this.v = t < 1 ? t : 2 - t; } break;
      case 'wipe': case 'spread': {
        if (!held) break;
        let worked = false;
        for (const c of this.items) {
          if (Math.hypot(c.x - this.x, c.y - this.y) > 34) continue;
          if (!c.done) { c.v += dt * 3.2 * this.workSpeed; worked = true; if (c.v >= 1) { c.done = true; this.say('tick', c.x, c.y); } }
        }
        if (worked) beat(0.13);
        break;
      }
      case 'seek': { const t = this.items[0]; this.heat = Math.max(0, 1 - Math.hypot(t.x - this.x, t.y - this.y) / 230); if (!t.done && this.tick <= 0) { this.tick = 0.9 - 0.75 * this.heat; this.say('work', t.x, t.y); } break; }
      case 'pump':
        if (held && !this.stall) {
          this.v = Math.max(0, this.v - dt * 0.14); this.heat += (dt * 0.34 * this.pace) / this.wide; beat(0.22, 390, 200);
          if (this.heat >= 1) { this.stall = 1.6; this.heat = 0.8; this.slip(390, 200, 'THE MOTOR STALLED'); }
        } else this.heat = Math.max(0, this.heat - dt * 0.55);
        break;
    }
    if (this.state === 'open' && this.cleared()) {
      if (this.at === this.stages.length - 1) { this.state = 'won'; this.held = false; this.say('won', BOARD.w / 2, BOARD.h / 2, this.slips ? 'FIXED' : 'FLAWLESS'); }
      else { this.pause = 0.75; this.on = -1; this.say('good', BOARD.w / 2, BOARD.h / 2, 'NEXT'); }
    }
  }
  private cleared(): boolean {
    switch (this.stage) {
      case 'pressure': case 'lift': case 'pilot': case 'latch': return this.done >= 1;
      case 'pump': return this.v <= 0;
      case 'pull': return this.items.every(q => q.done || !q.want);
      default: return this.items.every(q => q.done);
    }
  }
}
