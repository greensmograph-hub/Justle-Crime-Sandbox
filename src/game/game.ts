import { seeDistrict } from '../sim/unlocks';
import { wallSpot } from '../sim/wallfit';
import { putAway, toolOut } from './dirt';
import { sweep } from '../sim/exporter';
import { awaited, homeLotOf, isIn, livesAt, residentsOf } from '../sim/visits';
import { clubHours } from './locks';
import { swingAt, type Hittable } from './breaking';
import { bringAlong, letGo } from './dolly';
import { bagged, inTheOpen, loadOf, pushed, withTop } from '../sim/dolly';
import { rentUnit } from '../sim/lease';
import { collected, type Puff } from './juice';
import type { Ware } from '../sim/burglary';
import { startle } from './animals';
import { floorShut } from './fob';
import { AIM, ballistic, flyRounds, round, type Impact, type Round, type Shot, queue } from './ballistics';
import type { WeaponId } from '../sim/arms';
import { tenantOf } from '../world/tenants';
import { officeAt } from '../sim/council';
import { ROOMS, roomAt } from '../sim/hall';
import { HOUSES, wholesaleAt } from '../sim/wholesale';
import type { Shelf } from './security';
import { PLAYS, type Play } from './features';
import { keepRide } from './needs';
import { impound } from './hotcar';
import { searchCar } from './gear';
import type { Bay } from './tune';
import { specOf, INK_TANK, spoken } from '../sim/data';
import { powerShort } from '../sim/power';
import { hitPower, toughness, ENERGY, arrestTerms, restFor, soil, tire, type RestSpot } from '../sim/needs';
import { isMachine, lacking } from '../sim/hardware';
import { clamp, dist2 } from '../core/rng';
import { isStation, CURB, groundHeight, lotFrame, onLot, lotOf, lotPoint, nearestCornerId, outwardYaw, shopLevel, skeleton, type City, type Civic } from '../world/city';
import { levelAt, placeLevel, placeY, planOf, replan } from '../world/interior';
import { FURN, ITEMS } from '../sim/data';
import { pocketCash, pocketRoom } from '../sim/cash';
import { contraband } from '../sim/laws';
import { looksAway } from '../sim/precinct';
import { WEAPONS, cycle, inSlot } from '../sim/arms';
import { customName } from '../sim/names';
import { onStill, Sim, type Crate, type Furn, type Result , type Person } from '../sim/sim';
import type { Door, Doors } from '../render/doors';
import { CRATE_HALF } from '../render/furniture';
import { DUFFEL_H } from '../render/goods';
import type { Sfx, Surface } from '../audio';
import type { At } from './acoustics';
import { Colliders } from './physics';
import type { Glass } from '../render/glass';
import type { Interiors } from './interiors';
import type { PersonSpot } from '../interiors/kit';
import { Crowd, type Actor } from './actors';
import { flungStep, type Flung } from './thrown';
import { Traffic, type Car } from './traffic';
import { KINDS } from './carPhysics';
import { carTargets, driveStep, leaveCar } from './drive';
import { rideKeys } from './taxi';
import { patience } from './heist';
import { crackBox } from './rivals';
import { doorStep, doorTargets, lockStep } from './locks';
import type { MiniGame, Outcome, Running } from './minigame';
import { walkStep } from './move';
import { hitBag } from './talent';
import { abandonRaid, beside, raidStep, type Convoy } from './raid';
import { Walker } from './walker';

export interface Input { x: number; z: number; run: boolean; jump: boolean; brake: boolean; up: number; crouch: boolean; /** The right button is held. */ aim?: boolean }
export interface Target { x: number; y: number; z: number; label: string; act: () => void; alt?: { label: string; act: () => void }; /** A third thing, on its own key, for what must never happen by accident. */ extra?: { label: string; act: () => void }; reach?: number; /** Something to push rather than take. */ door?: boolean }
/** The police drone: how far off it can pick the player out, how fast it flies, and how long it hunts once it has lost them. */
const DRONE = { sight: 14, speed: 5, gives: 14 };
/** Whether a point is within r metres of the player. */
export type Near = (x: number, z: number, r: number) => boolean;
export interface Hooks {
  /** `at` is where it happens. Left out, it is the player's own doing, or not part of the world at all. */ sfx(n: Sfx, v?: number, on?: Surface, at?: At): void; toast(text: string, tone?: 'info' | 'good' | 'bad'): void; flash(): void; strike(): void; /** The hand goes out to touch something, flat against it for a door. */ reach(door: boolean): void;
  talk(a: Actor): void; rack(f: Furn): void; door(d: Door): void; lift(lot: number): void; trunk(): void; /** One of the crew's cars or vans, by id. */ van(id: number): void; tv(): void; online(): void; computer(f: Furn): void; /** Asks how long to sleep or rest. */ rest(spot: RestSpot): void; shelf(at: Shelf): void; /** How far a search has got, or nothing when there is none. */ search(s: { label: string; k: number } | null): void; /** What was just taken, to pop up on screen. */ found(took: Ware[]): void; /** A check casher's cracked safe. */ safe(lot: number): void; /** At a cash machine in the street. */ atm?(): void; /** A bank guard wants an answer. */ guard(lot: number): void; /** A crew out on a score rings, see scores.ts. */ call?(score: number): void; fade(text: string): void; save(): void; /** Out of federal prison: what became of everything. */ released(): void; /** Keeps the game as it stands under its own key, to come back to after an ending. */ keepCopy?(): void;
  /** Shows a mini game, or takes it away. */ mini(m: MiniGame | null): void; /** In the back of a taxi: where to, or paying. */ taxi(): void; /** Opens the workshop on the car outside this shop. */ workshop(lot: number, says?: string): void; /** Looking over a car that is for sale, by its key. */ carlot(key: string): void; /** The player's own bicycle business at this place, or the bench with one of theirs on it. */ cycles(lot: number, id?: number): void; /** Opens a limited street stand vendor shop. */ vendor?(kind: 'cart' | 'vendor' | 'oils' | 'news' | 'foodline'): void;
}


/** Seconds from the last blow to the ground, and to coming round. */
export const FALL = { hit: 0.75, length: 2.2 };
/** The street-level game: what the player does with their body. Rules and money stay in Sim. */
export class Game {
  readonly city: City; readonly walls = new Colliders(); crowd: Crowd; traffic!: Traffic; doors!: Doors; interiors!: Interiors;
  player = { x: 0, y: 0.15, z: 0, yaw: 0, pitch: 0, vy: 0, bob: 0, /** Camera lag after a step up or down, so stairs feel smooth. */ lag: 0 };
  /** How the player's body moves on foot. */
  readonly body = new Walker();
  driving: Car | null = null; /** The taxi the player is in the back of. */ riding: Car | null = null; lastCar: Car | null = null; /** The player's car while it is being worked on, with the view on it. */ bay: Bay | null = null;
  /** Down the sights: whether the button is held to any purpose, and how far the gun has come up, 0 to 1. */
  aiming = false; ads = 0;
  rounds: Round[] = []; impacts: Impact[] = []; shots: Shot[] = [];
  radio = 1; weapon = 0; cool = 0; wanted = 0; /** Wanted over a small sale only, so no extra officers are sent. Anything else that brings police ends it. */ petty = false; unseen = 0; cuffing = 0; target: Target | null = null;
  ghost: Furn | null = null; ghostOk = false; turn = 0;
  /** Bills on their way out of a drawer, waiting for the picture to draw them. */
  bursts: { x: number; y: number; z: number; n: number; wait: number }[] = [];
  /** Bits thrown up by a job, waiting for the picture to draw them. */
  puffs: Puff[] = [];
  /** Knocked out and on the way down: seconds since, and what to say on coming round. */
  fallen: { t: number; text: string } | null = null;
  /** Off a motorcycle and not yet back on their feet. */ flung: Flung | null = null;
  drone: { x: number; y: number; z: number; yaw: number; pitch: number; power: number; on: boolean } = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, power: 1, on: false };
  police = { on: false, x: 0, y: 9, z: 0, yaw: 0, hp: 30, wait: 0, see: 0, /** Seconds since it last saw the player, and where. */ lost: 0, at: { x: 0, z: 0 } };
  /** The door whose lock is being picked, and the time since anybody looked. */
  lockAt: Door | null = null; lockSeen = 0;
  /** Locks that were picked, by lock id. They lock again once their floor unloads. */
  unlocked = new Set<number>();
  waypoint: { x: number; z: number; label: string } | null = null;
  private flying = new Map<number, { vx: number; vy: number; vz: number }>();
  private furnKey = ''; private home = { x: 0, z: 0, yaw: 0 };

  /** Shop windows, papered over when a business goes. */
  glass: Glass | null = null; private papered = '';
  /** The car load of raiders on its way, at work or leaving. */
  convoy: Convoy | null = null;
  /** Hour a paid officer last looked away. */ private quietAt = -9;
  /** The mini game being played, if any. */
  mini: Running | null = null;

  constructor(readonly sim: Sim, readonly hooks: Hooks) {
    this.city = sim.city; sweep(this.city); this.crowd = new Crowd(this);
    if (sim.state.x.scenario?.homeUnit !== undefined) {
      const oldLot = this.city.lots[this.city.home];
      if (oldLot && oldLot.biz === 'home') { oldLot.biz = null; oldLot.name = ''; replan(this.city, this.city.home); }
    }
    const homeBuilding = sim.state.x.scenario?.homeUnit !== undefined ? lotOf(sim.state.x.scenario.homeUnit) : this.city.home;
    const l = this.city.lots[homeBuilding], p = lotPoint(l, 1.6), yaw = [Math.PI, 0, -Math.PI / 2, Math.PI / 2][l.face];
    this.home = { ...p, yaw };
    Object.assign(this.player, sim.state.at ?? this.home);
  }
  start(doors: Doors, interiors: Interiors) {
    this.doors = doors; this.interiors = interiors; this.traffic = new Traffic(this);
    this.lastCar = this.sim.state.car ? this.traffic.cars[this.traffic.cars.length - 1] : this.traffic.bought() ?? null;
    interiors.update(this.player);
  }
  /** What is underfoot where nothing was built. Inside a loaded building every floor is a solid of its own. */
  /** Rebuilds any loaded floor whose walls have changed, with the game still paused. */
  repaint() { this.interiors.update(this.player); }
  ground(x: number, z: number) { return this.interiors.at(x, z) ? -9 : groundHeight(this.city, x, z); }
  sfx(n: Sfx, v = 1, at?: At) { this.hooks.sfx(n, v, undefined, at); }
  say(r: Result) { this.hooks.toast(r.text, r.ok ? 'good' : 'bad'); this.sfx(r.ok ? 'pickup' : 'deny'); return r.ok; }

  startMini(game: MiniGame, done: (o: Outcome) => void) { this.endMini('quit'); this.mini = { game, done }; this.hooks.mini(game); }
  endMini(o: Outcome) { const m = this.mini; if (!m) return; this.mini = null; this.hooks.mini(null); m.done(o); }

  // ---------- where am I ----------
  corner() { const c = this.city.corners[nearestCornerId(this.city, this.player.x, this.player.z)]; seeDistrict(this.sim, c.district); return c; }
  localHeat() { return this.sim.state.heat[this.corner().district]; }
  /** The room at a point. `lot` is the place id when it belongs to a shop or unit, and -1 in shared halls. */
  roomAt(x: number, z: number, y = CURB) {
    for (const l of this.city.lots) if (onLot(l, x, z)) {
      const r = this.interiors.room(l.id, x, y, z);
      return r && { lot: r.room.place, building: l.id, kind: r.room.kind, u: r.u, v: r.v };
    }
    return null;
  }
  sheltered() { const p = this.player, r = this.roomAt(p.x, p.z, p.y); return !!r && this.sim.bizAt(r.lot)?.faction === 0; }
  ahead(d: number) {
    const p = this.player, r = { x: p.x, z: p.z }, dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw), k = Math.max(0.2, this.walls.ray(p.x, p.y + 0.8, p.z, dx, 0, dz, d + CRATE_HALF) - CRATE_HALF - 0.05);
    return { x: r.x + dx * k, y: p.y + 0.7, z: r.z + dz * k };
  }

  // ---------- trouble ----------
  setWanted(n: number) {
    // A sergeant on the payroll keeps their officers out of small things.
    if (n === 1 && !this.wanted && looksAway(this.sim, this.corner().district)) { if (this.quietAt < this.sim.now() - 0.2) this.hooks.toast('The officers here are paid to look the other way'); this.quietAt = this.sim.now(); return; }
    this.petty = false;
    if (n > this.wanted) { this.wanted = Math.min(3, n); this.sfx('siren'); this.hooks.toast(['', 'Police are looking for you', 'Police are closing in', 'Police are shooting on sight'][this.wanted], 'bad'); } this.seen(); }
  /** Somebody can tell the police where the player is right now. */
  seen() { this.unseen = 0; this.crowd.tip(); }
  /** The ground the police are searching, which the maps draw. Getting clear of it shakes them sooner. */
  searchZone(): { x: number; z: number; r: number } | null { return this.wanted ? { ...this.crowd.lastSeen, r: 20 + 18 * this.wanted } : null; }
  /** A crime at the player's feet. It only brings police if somebody saw it, not counting the victim if one is given. */
  commit(severity: number, victim?: Actor, /** Given when somebody has to ring it in: called instead, if no officer saw it and the player is not already wanted. */ call?: () => void): boolean {
    const p = this.player;
    this.sim.crime(this.corner().district, severity); for (const f of PLAYS) f.crime?.(this, severity);
    const eyes = this.crowd.list.filter(a => a !== victim && a.mode !== 'down' && a.kind !== 'goon' && a.kind !== 'guard' && !a.person?.crew && dist2(a.x, a.z, p.x, p.z) < (a.kind === 'cop' ? 900 : 324) && Math.abs(a.y - p.y) < 2 && this.walls.clear(a.x, a.z, p.x, p.z, p.y));
    if (call && !this.wanted && !eyes.some(a => a.kind === 'cop')) { if (eyes.length) call(); }
    else if (eyes.length) this.setWanted(Math.max(this.wanted, severity >= 14 ? 2 : 1) + (this.wanted && severity >= 10 ? 1 : 0));
    return eyes.length > 0;
  }
  hurtPlayer(n: number) {
    if (this.fallen) return;
    n = Math.round(n * toughness(this.sim));
    const s = this.sim.state; s.health -= n; soil(this.sim, n / 400); this.endMini('quit'); this.sfx('hurt'); this.hooks.flash();
    if (s.health <= 0) this.knockOut();
  }
  /** Down they go. The clinic comes once they have hit the ground. */
  private knockOut() {
    letGo(this);
    const text = this.sim.downed(); this.rounds = []; this.shots = []; this.impacts = []; leaveCar(this); this.flung = null; this.drone.on = false; this.wanted = 0; this.cuffing = 0; this.target = null; this.ghost = null;
    this.fallen = { t: 0, text }; this.sfx('punch');
  }
  private fallStep(dt: number) {
    const f = this.fallen!, was = f.t; f.t += dt;
    if (was < FALL.hit && f.t >= FALL.hit) this.sfx('drop');
    this.crowd.update(dt); this.traffic.update(dt); doorStep(this, dt);
    if (f.t >= FALL.length) { this.fallen = null; this.respawn(f.text, 'clinic'); }
  }
  cuff(dt: number) { if (this.fallen) return; this.endMini('quit'); this.cuffing += dt * 1.6 * arrestTerms(this.sim).cuffing; this.seen(); if (this.cuffing > 1.4) { const car = searchCar(this), took = impound(this); this.respawn([this.sim.busted(), car, took].filter(Boolean).join(' '), 'police'); } }
  /** Somewhere to come round: the lobby of Central Booking or of the clinic, facing the way out. Home if the city has neither. */
  private wake(at: Civic): string {
    const l = this.city.lots.find(q => q.civic === at);
    if (!l) { Object.assign(this.player, this.home, { y: 0.15, vy: 0, pitch: 0, lag: 0 }); return 'You make your way home.'; }
    // The station house has its front desk just inside the door; a lobby has its desk toward the back.
    const f = lotFrame(l), [x, z] = f.at(f.w / 2, isStation(l) ? 4 : skeleton(l).c0 - 1.3);
    Object.assign(this.player, { x, y: CURB, z, yaw: outwardYaw(l), vy: 0, pitch: 0, lag: 0 });
    for (let i = 0; i < 12; i++) this.interiors.update(this.player); this.syncRooms(true);
    return at === 'police' ? 'You are turned loose at Central Booking.' : `You come round in the waiting room at ${l.name}.`;
  }
  /** The player gave themself up, and comes out at Central Booking. */
  turnedIn(text: string) { this.respawn(text, 'police'); }
  private respawn(text: string, at: Civic) {
    letGo(this);
    abandonRaid(this); this.rounds = []; this.shots = []; this.impacts = []; this.aiming = false; this.ads = 0;
    leaveCar(this); this.flung = null; this.drone.on = false; this.wanted = 0; this.cuffing = 0;
    this.crowd.list = []; const where = this.wake(at); for (const f of PLAYS) f.home?.(this); this.hooks.fade(`${text}\n${where}`); this.hooks.save();
  }
  cleared(lot: number) { this.hooks.toast(`Nobody is guarding ${this.sim.lotName(lot)}. Talk to the clerk.`, 'good'); }

  // ---------- hands ----------
  /** Takes out what is in a slot. Pressing its key again changes to the next weapon that fits there. */
  draw(slot: 1 | 2) { if (!inSlot(this.sim, slot)) return; putAway(this); letGo(this); if (this.weapon === slot) cycle(this.sim, slot); this.weapon = slot; }
  /** The button is still down, which only matters to guns that keep firing. */
  hold() { const id = this.sim.state.hand || pushed(this.sim) ? null : inSlot(this.sim, this.weapon); if (id && WEAPONS[id].auto && this.cool <= 0 && this.sim.state.weapons.ammo > 0) this.attack(); }
  attack() {
    // With a mop or a sprayer out the button works that instead, see game/dirt.ts.
    if (this.fallen || this.flung || this.drone.on || this.driving || this.riding || this.mini || toolOut(this)) return;
    const s = this.sim.state;
    if (letGo(this)) return;
    if (s.hand) {
      if (s.hand.furn && this.ghost) {
        const g = this.ghost;
        if (this.say(this.sim.place(g.lot, g.u, g.v, g.rot))) { this.sfx('drop'); this.ghost = null; }
      } else this.toss(6.5);
      return;
    }
    if (this.cool > 0) return;
    const p = this.player, id = inSlot(this.sim, this.weapon), w = id && WEAPONS[id], gun = w?.slot === 'gun', ey = p.y + this.body.eye;
    if (gun && s.weapons.ammo < w.rounds) { this.hooks.toast('Out of ammo', 'bad'); this.sfx('deny'); return; }
    this.cool = w ? w.pause : 0.42; this.hooks.strike(); if (gun) this.body.kick(w.kick * (1 - 0.35 * this.ads)); else tire(this.sim, ENERGY.swing); this.sfx(gun ? 'shot' : 'punch');
    if (gun) { s.weapons.ammo -= w.rounds; this.commit(6); for (const a of this.crowd.list) if (a.kind === 'civ' && (a.mode === 'walk' || a.kept === 'life') && a.mode !== 'down' && dist2(a.x, a.z, p.x, p.z) < w.loud ** 2) { a.mode = 'flee'; a.hold = 7; } startle(this, p, w.loud); }
    if (gun) return this.fire(id!, ey);
    // A swing lands at once: the nearest body in front, within reach.
    const dx = -Math.sin(p.yaw) * Math.cos(p.pitch), dy = Math.sin(p.pitch), dz = -Math.cos(p.yaw) * Math.cos(p.pitch);
    let best: Actor | null = null, bd = w?.reach ?? 2;
    for (const a of this.crowd.list) {
      if (a.mode === 'down') continue;
      const t = (a.x - p.x) * dx + (a.z - p.z) * dz, flat = dx * dx + dz * dz;
      if (t <= 0) continue;
      const k = t / flat, off = Math.hypot(p.x + dx * k - a.x, p.z + dz * k - a.z), h = ey + dy * k - a.y;
      if (k < bd && off < 0.75 && h > -0.2 && h < 1.95) { best = a; bd = k; }
    }
    if (best) this.crowd.hurt(best, (w?.damage ?? 14) * hitPower(this.sim), true);
    else if (!swingAt(this, bd, (w?.damage ?? 14) * hitPower(this.sim), p.x, ey, p.z, dx, dy, dz)) hitBag(this, bd);
  }
  /** Sends the rounds on their way. From the hip they stray further, more so on the move; down the sights they hold tighter. */
  private fire(id: WeaponId, ey: number) {
    const p = this.player, w = WEAPONS[id], b = ballistic(id), sights = this.ads, moving = Math.min(1, this.body.speed / 4);
    const stray = w.stray * (1 - sights * (1 - AIM.stray)) + (AIM.hip + AIM.moving * moving) * (1 - sights);
    // Drawn leaving the muzzle: low and to the right from the hip, just under the eye down the sights.
    const right = 0.16 * (1 - sights), down = 0.14 - 0.08 * sights, cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), off: [number, number, number] = [cs * right, -down, -sn * right];
    // The view moves the flash and the streak to the gun on screen. This is the guess used where there is none to see.
    queue(this.shots, { x: p.x + off[0], y: ey + off[1], z: p.z + off[2], yaw: p.yaw, pitch: p.pitch, mine: true, casing: id === 'pistol' || id === 'smg' });
    for (let i = 0; i < w.pellets; i++) {
      // A pattern of pellets keeps its own spread however it is held.
      const r = (w.pellets > 1 ? w.stray + (stray - w.stray * (1 - sights * (1 - AIM.stray))) : stray) * Math.sqrt(Math.random()), t = Math.random() * Math.PI * 2;
      this.rounds.push(round(p.x, ey, p.z, p.yaw + Math.cos(t) * r, p.pitch + Math.sin(t) * r, b, { reach: w.reach, atPlayer: false, damage: w.damage, head: w.head, off, from: [p.x, ey, p.z] }));
    }
  }
  toss(power: number) {
    if (letGo(this)) return;
    const p = this.player, c = this.sim.drop(this.ahead(0.7)); if (!c) return;
    this.flying.set(c.id, { vx: -Math.sin(p.yaw) * power, vy: power > 1 ? 1.5 + p.pitch * 4 : 0, vz: -Math.cos(p.yaw) * power });
    this.sfx('drop', 0.6);
  }
  private crateStep(dt: number) {
    const { crates } = this.sim.state;
    for (const c of crates) if (!this.flying.has(c.id) && c.y === 14) this.flying.set(c.id, { vx: 0, vy: -1, vz: 0 }); // drone deliveries
    for (const [id, v] of this.flying) {
      const c = crates.find(k => k.id === id);
      if (!c) { this.flying.delete(id); continue; }
      c.x += v.vx * dt; c.z += v.vz * dt;
      if (this.walls.resolve(c, CRATE_HALF, c.y)) { v.vx *= 0.3; v.vz *= 0.3; }
      v.vy -= 14 * dt; c.y += v.vy * dt;
      const floor = this.support(c);
      if (c.y <= floor) { if (v.vy < -2) this.sfx('drop', 1, c); c.y = floor; v.vy = 0; const k = Math.exp(-dt * 9); v.vx *= k; v.vz *= k; if (Math.hypot(v.vx, v.vz) < 0.15) this.flying.delete(id); }
    }
  }
  private support(c: Crate) {
    let h = this.walls.top(c.x, c.z, c.y + 0.3, this.ground(c.x, c.z));
    for (const o of this.sim.state.crates) if (o !== c && o.on === undefined && Math.abs(o.y - c.y) < 2 && Math.abs(o.x - c.x) < CRATE_HALF * 1.6 && Math.abs(o.z - c.z) < CRATE_HALF * 1.6) { const t = o.y + (bagged(o) ? DUFFEL_H : CRATE_HALF * (o.furn ? 2.3 : 1.7)); if (t <= c.y + 0.3 && t > h) h = t; }
    return h;
  }
  /** Wake crates resting on something that just moved. */
  settle(x: number, z: number) { for (const c of this.sim.state.crates) if (c.on === undefined && dist2(c.x, c.z, x, z) < 9 && !this.flying.has(c.id)) this.flying.set(c.id, { vx: 0, vy: 0, vz: 0 }); }

  /** Everything near that can be smashed, see game/breaking.ts. */
  hittable(): Hittable[] { return [...this.interiors.pieces(), ...PLAYS.flatMap(f => f.breakables?.(this) ?? [])]; }

  // ---------- what can I use ----------
  furnPoint(f: Furn) { const [x, z] = lotFrame(this.city.lots[lotOf(f.lot)]).at(f.u, f.v); return { x, y: placeY(this.city, f.lot), z }; }
  targets(): Target[] {
    const p = this.player, out: Target[] = [], s = this.sim.state, near = (x: number, z: number, r: number) => dist2(x, z, p.x, p.z) < r * r, push = pushed(this.sim), top = push && loadOf(this.sim, push).at(-1), arms = s.hand ?? top;
    for (const a of this.crowd.list) if (a.mode !== 'down' && a.mode !== 'fight' && a.mode !== 'held' && !a.raider && a.kind !== 'security' && a.role !== 'mugger' && near(a.x, a.z, a.kind === 'clerk' ? 3.6 : 2.4))
      out.push({ x: a.x, y: a.y + 1.4, z: a.z, reach: a.kind === 'clerk' ? 3.8 : 2.6, label: `Talk to ${a.title ?? (a.person && !a.nest ? this.sim.name(a.person) : a.role === 'agent' ? 'the agent' : a.kind === 'cop' ? 'the officer' : a.nest ? a.person?.met ? this.sim.name(a.person) : `the ${a.role}` : a.gang || a.kind !== 'goon' ? 'the lookout' : 'one of the crew')}`, act: () => { a.greet = 2.5; if (a.use) a.use(); else this.hooks.talk(a); }, alt: PLAYS.reduce<Target['alt'] | null>((t, f) => t ?? f.person?.(this, a) ?? null, null) ?? undefined });
    for (const c of s.crates) if (c.on === undefined && near(c.x, c.z, 2.2)) {
      const name = this.sim.heldName(c).toLowerCase();
      const lift = () => { if (this.say(this.sim.pickUp(c.id))) this.settle(c.x, c.z); };
      // Small change can go straight into your pockets.
      out.push({ x: c.x, y: c.y + 0.25, z: c.z, label: `${push && c.item !== 'handtruck' ? 'Load' : 'Pick up'} ${c.furn ? `${FURN[c.furn].name} (boxed)` : name}`, act: lift, ...(c.item === 'cash' && !s.hand && !push && pocketRoom(this.sim) >= 1 ? { alt: { label: 'Pocket it', act: () => { lift(); this.say(pocketCash(this.sim)); this.settle(c.x, c.z); } } } : c.item === 'strongbox' ? { alt: { label: 'Crack it open', act: () => crackBox(this, c) } } : {}) });
    }
    const box = (f: Furn) => ({ label: 'Box it up', act: () => { const q = this.furnPoint(f); if (this.say(this.sim.unplace(f.id))) this.settle(q.x, q.z); } });
    for (const f of s.furn) {
      const q = this.furnPoint(f); if (!near(q.x, q.z, 2.4)) continue;
      const spec = FURN[f.kind], r = spec.recipe, t = { x: q.x, y: q.y + 0.02 + spec.h * 0.6, z: q.z }, at = () => this.ahead(0.7);
      const own = PLAYS.reduce<ReturnType<NonNullable<Play['furn']>>>((o, k) => o ?? k.furn?.(this, f, t) ?? null, null);
      if (own) out.push({ ...t, alt: box(f), ...own });
      else if (r) {
        const wants = arms?.item && (r.needs[arms.item] || arms.item === r.alt?.take), loaded = Object.entries(f.load).filter(e => e[1]).map(e => `${e[1]} ${ITEMS[e[0] as keyof typeof ITEMS].name.toLowerCase()}`).join(', ');
        const lack = Object.keys(r.needs).filter(k => !f.load[k as keyof typeof ITEMS]).map(k => ITEMS[k as keyof typeof ITEMS].name.toLowerCase()).join(', ');
        const short = r.alt && f.load[r.alt.take] ? `more ${ITEMS[r.alt.take].name.toLowerCase()}` : lack;
        const ink = f.load.dtgink ?? 0, tank = f.kind === 'press' ? ` · ink ${ink}/${INK_TANK}${ink === 0 ? ', empty' : ink === 1 ? ', running low' : ''}` : '';
        const status = f.left > 0 ? `${r.verb}, ${Math.ceil(f.left)}h left` : loaded ? `Holding ${loaded}${short ? `, needs ${short}` : ''}` : 'Empty';
        const idle = isMachine(f.kind) && !f.done ? lacking(this.sim, f) : '';
        if (idle) out.push({ ...t, label: `${spec.name} ${idle}`, act: () => this.say(this.sim.load(f)), alt: box(f) });
        else if (f.done && !wants) out.push({ ...t, label: `Collect from ${spoken(f.kind)}${f.done > 1 ? ` (${f.done} batches)` : ''}`, act: () => { if (this.say(this.sim.collect(f, at()))) collected(this, f); } });
        else out.push({ ...t, label: `Load ${spoken(f.kind)} · ${status}${tank}`, act: () => this.say(this.sim.load(f)), alt: box(f) });
      } else if (f.kind === 'shelf') out.push({ ...t, label: arms?.item && arms.item !== 'cash' ? 'Put on the rack' : 'Open the rack', act: () => (arms?.item && arms.item !== 'cash' ? this.say(withTop(this.sim, () => this.sim.load(f))) : this.hooks.rack(f)), alt: box(f) });
      else if (f.kind === 'safe') out.push({ ...t, label: arms ? 'Put in the safe' : 'Open the safe', act: () => (arms ? this.say(withTop(this.sim, () => this.sim.load(f))) : this.hooks.rack(f)), alt: box(f) });
      else if (f.kind === 'bed' || f.kind === 'twinbed') out.push({ ...t, label: 'Sleep', act: () => this.hooks.rest('bed'), alt: box(f) });
      else if (f.kind === 'sofa' || f.kind === 'railsofa' || f.kind === 'railchair' || f.kind === 'chsofa' || f.kind === 'chchair' || f.kind === 'denimsofa' || f.kind === 'recliner' || f.kind === 'vinylchair') out.push({ ...t, label: 'Rest', act: () => this.hooks.rest('sofa'), alt: box(f) });
      else if (f.kind === 'tv' || f.kind === 'vidconsole') out.push({ ...t, label: 'Watch the news', act: () => this.hooks.tv(), alt: box(f) });
      else if (f.kind === 'computer') out.push({ ...t, label: s.x.hacking.unseen[f.id] ? 'Use the computer · something is wrong' : 'Use the computer · orders and more', act: () => this.hooks.computer(f), alt: box(f) });
      else if (spec.runs) out.push({ ...t, label: lacking(this.sim, f) ? `${spec.name} ${lacking(this.sim, f)}` : `Check the ${spec.name.toLowerCase()}`, act: () => this.hooks.online(), alt: box(f) });
      else if (onStill(s.furn, f)) out.push({ ...t, y: q.y + 1.6, label: `${spec.name} on the still`, act: box(f).act, alt: box(f) });
      else out.push({ ...t, label: spec.name, act: box(f).act, alt: box(f) });
    }
    doorTargets(this, near, out);
    const here = this.interiors.at(p.x, p.z);
    if (here?.plan.lift && levelAt(p.y) < here.plan.lot.floors) { const q = this.interiors.landing(here.plan.lot.id, levelAt(p.y)); if (near(q.x, q.z, 1.8)) { out.push({ x: q.button.x, y: p.y + 1.15, z: q.button.z, label: 'Call the lift', act: () => this.hooks.lift(here.plan.lot.id) }); } }
    // The ladder in a lighthouse goes straight up to the gallery.
    for (const l of this.city.lots) if (l.mark === 'lighthouse' && Math.hypot(p.x - (l.x0 + l.x1) / 2, p.z - (l.z0 + l.z1) / 2) < 2.6) {
      const f = lotFrame(l), up = p.y > 10, [x, z] = f.at(f.w / 2, up ? 0.62 : f.d - 0.5), climb = (u: number, v: number, y: number, yaw: number) => { const [px, pz] = f.at(u, v); Object.assign(this.player, { x: px, y, z: pz, vy: 0, lag: 0, yaw }); this.interiors.update(this.player); this.sfx('door'); this.hooks.fade(''); };
      if (up || onLot(l, p.x, p.z)) out.push({ x, y: p.y + 1.1, z, label: up ? 'Climb down' : 'Climb to the light', act: () => (up ? climb(f.w / 2, f.d - 1.15, CURB, 0) : climb(f.w / 2, 0.36, CURB + 13.2, 0)) });
    }
    carTargets(this, near, out); for (const f of PLAYS) f.targets?.(this, near, out);
    return out;
  }
  private aim() {
    const p = this.player, fx = -Math.sin(p.yaw) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * Math.cos(p.pitch);
    const pRoom = this.roomAt(p.x, p.z, p.y);
    let best: Target | null = null, score = 0.72;
    for (const t of this.targets()) {
      const dx = t.x - p.x, dy = t.y - p.y - this.body.eye, dz = t.z - p.z, d = Math.hypot(dx, dy, dz) || 1;
      if (d > (t.reach ?? 2.5) + 0.6) continue;
      // Prevent interacting with objects, crates, furniture, or people through solid walls.
      if (!t.door) {
        const hd = Math.hypot(dx, dz);
        if (hd > 0.35) {
          const tRoom = this.roomAt(t.x, t.z, t.y);
          const sameRoom = (pRoom?.building ?? -1) === (tRoom?.building ?? -1) && (pRoom?.lot ?? -1) === (tRoom?.lot ?? -1) && (pRoom?.kind ?? '') === (tRoom?.kind ?? '');
          const hit = this.walls.ray(p.x, p.y + 1.4, p.z, dx / hd, 0, dz / hd, hd, 'clear');
          if (hit < hd - (sameRoom ? 0.65 : 0.12)) continue;
        }
      }
      const v = (dx * fx + dy * fy + dz * fz) / d - d * 0.03;
      if (v > score) { score = v; best = t; }
    }
    this.target = best;
  }
  /** Sleeps in a bed or rests on a sofa for as long as was picked. */
  sleep(spot: RestSpot, hours: number) {
    if (spot === 'bed' && this.wanted) { this.hooks.toast('Not with the police outside', 'bad'); return; }
    const day = this.sim.state.day; restFor(this.sim, spot, hours);
    this.hooks.fade(this.sim.state.day > day ? `Day ${this.sim.state.day}` : hours === 1 ? 'An hour passes.' : `${Math.round(hours)} hours pass.`); this.hooks.save();
  }
  use() { if (this.fallen || this.flung) return; if (this.riding) rideKeys(this).act(); else if (this.driving) leaveCar(this, true); else if (!this.drone.on) if (this.target) { this.hooks.reach(!!this.target.door); this.target.act(); } }
  useAlt() { if (this.riding && !this.fallen) { rideKeys(this).alt?.act(); return; } if (!this.fallen && !this.flung && !this.driving && !this.drone.on) this.target?.alt?.act(); }
  useExtra() { if (!this.fallen && !this.flung && !this.driving && !this.riding && !this.drone.on) this.target?.extra?.act(); }

  // ---------- doors, cars, drones ----------
  buyUnit(door: Door): Result {
    const r = this.sim.buyFlat(door.o.place);
    if (r.ok) { this.interiors.update(this.player); const d = this.doors.all.get(door.key); if (d) this.doors.set(d, true, this.player); }
    return r;
  }
  rentUnit(door: Door): Result {
    const r = rentUnit(this.sim, door.o.place);
    if (r.ok) { this.interiors.update(this.player); const d = this.doors.all.get(door.key); if (d) this.doors.set(d, true, this.player); }
    return r;
  }
  /** Floors the lift stops at, top first. */
  stops(lot: number) { const p = planOf(this.city, lot); return p.levels.filter(l => l.n < p.lot.floors).map(l => ({ n: l.n, shut: floorShut(this, lot, l.n), label: l.n < 0 ? 'Basement' : l.n ? `Floor ${l.n + 1}` : 'Ground floor', note: [...(p.lot.biz && l.n === shopLevel(p.lot) ? [this.sim.lotName(lot)] : []), ...[...p.units.values()].filter(u => u.level === l.n).map(u => { const firm = tenantOf(this.city, u.place), room = roomAt(this.sim, u.place), own = customName(this.sim, u.place); if (own) return `${u.name} ${own}`; const trade = wholesaleAt(this.sim, u.place); return trade >= 0 ? HOUSES[trade].name : officeAt(this.sim, u.place) !== null ? `${u.name} Council office` : room ? ROOMS[room] : firm ? `${u.name} ${firm.name}` : `${specOf(u).label} ${u.name}`; })].slice(0, 4).join(', ') })).reverse(); }
  ride(lot: number, n: number) { const q = this.interiors.landing(lot, n); Object.assign(this.player, q, { vy: 0, lag: 0 }); this.interiors.update(this.player); bringAlong(this); this.sfx('door'); this.hooks.fade(''); }
  toggleDrone() {
    const d = this.drone, p = this.player;
    if (d.on) { d.on = false; return; }
    if (!this.sim.state.drone) { this.hooks.toast('Order a drone on your computer first', 'bad'); return; }
    if (this.driving || this.riding || d.power < 0.15) { this.hooks.toast(this.driving || this.riding ? 'Not while driving' : 'The drone is charging', 'bad'); return; }
    const r = this.roomAt(p.x, p.z, p.y); if (r) { this.hooks.toast('Take it outside first', 'bad'); return; }
    Object.assign(d, { on: true, x: p.x, y: p.y + 2.8, z: p.z, yaw: p.yaw, pitch: -0.2 });
  }
  private flyDrone(i: Input, dt: number) {
    const d = this.drone, p = this.player, sp = i.run ? 15 : 9;
    d.x += (-Math.sin(d.yaw) * -i.z + Math.cos(d.yaw) * i.x) * sp * dt; d.z += (-Math.cos(d.yaw) * -i.z - Math.sin(d.yaw) * i.x) * sp * dt;
    d.y = clamp(d.y + i.up * 6 * dt, 1, 45); this.walls.resolve(d, 0.5, d.y);
    const far = Math.hypot(d.x - p.x, d.z - p.z); if (far > 130) { d.x = p.x + ((d.x - p.x) * 130) / far; d.z = p.z + ((d.z - p.z) * 130) / far; }
    for (const a of this.crowd.list) if ((a.kind === 'goon' || a.kind === 'cop') && !a.tagged && dist2(a.x, a.z, d.x, d.z) < 900) { a.tagged = true; this.sfx('pickup', 0.5); }
    if ((d.power -= dt / 90) <= 0) { d.power = 0; d.on = false; this.hooks.toast('Drone battery flat. It flew home.'); }
  }
  /** Police fly a drone over hot districts. Being seen with product in your arms is enough. */
  private policeDrone(dt: number) {
    const d = this.police, p = this.player;
    if (!d.on) { if ((d.wait -= dt) <= 0) { d.wait = 8; if (this.wanted >= 2 || this.localHeat() > 45) { Object.assign(d, { on: true, x: p.x + 50, z: p.z + 30, y: 11, hp: 30, see: 0, lost: 0, at: { x: p.x, z: p.z } }); this.hooks.toast('A police drone is overhead', 'bad'); } } return; }
    // It has a camera, not second sight: it needs a clear line down to the player, and roofs, bridges and walls block it.
    const sx = p.x - d.x, sy = p.y + 1 - d.y, sz = p.z - d.z, far = Math.hypot(sx, sy, sz) || 1;
    const spotted = Math.hypot(sx, sz) < DRONE.sight && !this.roomAt(p.x, p.z, p.y) && this.walls.ray(d.x, d.y, d.z, sx / far, sy / far, sz / far, far, 'clear') > far - 0.6;
    if (spotted) { d.at.x = p.x; d.at.z = p.z; d.lost = 0; } else d.lost += dt;
    // Slower than a sprint, and it only knows where it last had them: after that it circles there.
    const circling = !spotted && d.lost > 1.5, a = d.lost * 0.9;
    const dx = d.at.x + (circling ? Math.cos(a) * 9 : 0) - d.x, dz = d.at.z + (circling ? Math.sin(a) * 9 : 0) - d.z, l = Math.hypot(dx, dz) || 1, v = Math.min(spotted && l < 5 ? 0 : DRONE.speed, l / Math.max(dt, 1e-3)) * dt;
    d.x += (dx / l) * v; d.z += (dz / l) * v; d.yaw = Math.atan2(-dx, -dz); d.y = 9 + Math.sin(performance.now() / 700) * 0.4;
    if (spotted && this.wanted) this.seen();
    if (spotted && inTheOpen(this.sim).some(h => h.item && !h.covered && contraband(this.sim, h.item))) { if ((d.see += dt) > 2.5) { d.see = 0; this.setWanted(1); } } else d.see = 0;
    if (d.lost > DRONE.gives) { d.on = false; d.wait = 30; this.hooks.toast('The drone lost you', 'good'); }
    else if (this.wanted === 0 && this.localHeat() < 30) { d.on = false; d.wait = 30; }
  }

  // ---------- rooms ----------
  /** People who live or work on a floor turn up when it loads. Residents are the same people the simulation knows. */
  arrive(nest: string, lot: number, spots: PersonSpot[]) {
    const f = lotFrame(this.city.lots[lot]), busy = new Set(this.crowd.list.map(a => a.person?.id));
    // Those who live in this building go to their own homes, or are out. Anybody else fills the other places.
    const folk = this.sim.state.people.filter(p => p.job === 'street' && !p.crew && !busy.has(p.id) && !awaited(this.sim, p) && !(homeLotOf(this.sim, p) === lot && livesAt(this.sim, p) !== null));
    const own = new Map<number, Person[]>(), homeOf = (place: number) => { let l = own.get(place); if (!l) own.set(place, (l = place < 0 ? [] : residentsOf(this.sim, place).filter(p => !busy.has(p.id) && isIn(this.sim, p)).sort((a, b) => Number(awaited(this.sim, b)) - Number(awaited(this.sim, a))))); return l; };
    spots.forEach((s, i) => {
      const [x, z] = f.at(s.u, s.v), room = this.interiors.room(lot, x, s.y, z)?.room, place = room?.place ?? -1;
      if (room?.kind === 'club' && !clubHours(this.sim.state.hour)) return;
      const who = s.role === 'officer' ? null : (s.role === 'resident' ? homeOf(place).shift() : undefined) ?? (folk.length ? folk.splice((lot * 7 + i * 31) % folk.length, 1)[0] : null), a = s.role === 'officer' ? this.crowd.make('cop', x, z, null) : this.crowd.make('resident', x, z, who, lot);
      a.y = s.y; a.floor = s.y; a.nest = nest; a.role = s.role; a.yaw = Math.atan2(-(f.rx * s.fu + f.nx * s.fv), -(f.rz * s.fu + f.nz * s.fv)); a.rest = a.yaw; a.seat = s.seat ?? 0;
      a.place = place; a.here = { role: s.role, room: room?.kind, id: lot * 97 + s.y * 13 + i | 0 };
    });
  }
  leave(nest: string) { this.crowd.list = this.crowd.list.filter(a => a.nest !== nest); const [lot, n] = nest.split(':').map(Number); for (const p of this.unlocked) if (lotOf(p) === lot && placeLevel(this.city, p) === n) this.unlocked.delete(p); }
  /** Keep furniture solid. A dance floor is only a few centimetres high, so people walk over it. */
  syncRooms(force = false) {
    const s = this.sim.state, key = s.furn.map(f => `${f.id}:${f.u}:${f.v}:${f.rot}`).join();
    if (!force && key === this.furnKey) return;
    this.furnKey = key;
    this.walls.extra = s.furn.filter(f => FURN[f.kind].h > 0.1).map(f => {
      const spec = FURN[f.kind], y = placeY(this.city, f.lot), fr = lotFrame(this.city.lots[lotOf(f.lot)]), [w, d] = f.rot % 2 ? [spec.d, spec.w] : [spec.w, spec.d], [ax, az] = fr.at(f.u - w / 2, f.v - d / 2), [bx, bz] = fr.at(f.u + w / 2, f.v + d / 2);
      return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), y0: y, y1: y + 0.02 + spec.h };
    });
  }
  private aimGhost() {
    const h = this.sim.state.hand, p = this.player;
    this.ghost = null; if (!h?.furn || this.driving) return;
    const down = Math.tan(Math.max(0.12, -p.pitch)), d = clamp(1.45 / down, 0.9, 3.6), r = this.roomAt(p.x - Math.sin(p.yaw) * d, p.z - Math.cos(p.yaw) * d, p.y);
    if (!r || this.sim.bizAt(r.lot)?.status !== 'owned') return;
    let u = Math.round(r.u * 5) / 5, v = Math.round(r.v * 5) / 5, rot = this.turn;
    // A vent hood held near a still snaps into place over it.
    if (h.furn === 'vent') {
      const near = (f: Furn) => Math.hypot(f.u - u, f.v - v), still = this.sim.furnIn(r.lot).filter(f => f.kind === 'still' && near(f) < 1.1 && !this.sim.furnIn(r.lot).some(q => q.kind === 'vent' && Math.hypot(q.u - f.u, q.v - f.v) < 0.01)).sort((a, b) => near(a) - near(b))[0];
      if (still) ({ u, v, rot } = still);
    }
    // Some things only go on a wall, and take the nearest one.
    if (FURN[h.furn].wall) ({ u, v, rot } = wallSpot(this.sim, r.lot, h.furn, u, v) ?? { u, v, rot });
    this.ghost = { id: -99, kind: h.furn, lot: r.lot, u, v, rot, load: {}, left: 0, done: 0 }; this.ghostOk = this.sim.fits(r.lot, h.furn, u, v, rot) && !powerShort(this.sim, r.lot, h.furn);
  }

  // ---------- frame ----------
  update(dt: number, i: Input) {
    const p = this.player;
    if (this.fallen) { this.fallStep(dt); return; }
    if (this.mini || this.flung) { i = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false }; const o = this.mini?.game.step(dt); if (o) this.endMini(o); }
    const held = this.sim.state.hand || pushed(this.sim) ? null : inSlot(this.sim, this.weapon);
    this.aiming = !!i.aim && !toolOut(this) && !!held && WEAPONS[held].slot === 'gun' && !this.driving && !this.riding && !this.drone.on && !this.mini && !this.body.swimming && !this.body.climb;
    this.ads += ((this.aiming ? 1 : 0) - this.ads) * (1 - Math.exp(-14 * dt));
    if (this.aiming) i = { ...i, run: false };
    this.interiors.update(p);
    const curRoom = this.roomAt(p.x, p.z, p.y);
    this.sim.state.x.risks.here = curRoom && curRoom.lot >= 0 ? curRoom.lot : -1;
    if (!this.mini?.game.still) this.sim.tick(dt); this.cool = Math.max(0, this.cool - dt); this.cuffing = Math.max(0, this.cuffing - dt * 0.5);
    if (this.drone.on) this.flyDrone(i, dt);
    else {
      this.drone.power = Math.min(1, this.drone.power + dt / 120);
      if (this.flung) flungStep(this, dt); else if (this.driving) driveStep(this, i, dt); else if (!this.riding) walkStep(this, i, dt);
    }
    this.crowd.update(dt); doorStep(this, dt); this.traffic.update(dt); this.crateStep(dt); lockStep(this, dt); this.policeDrone(dt); raidStep(this, dt); flyRounds(this, dt); for (const f of PLAYS) f.step?.(this, dt); this.syncRooms(); this.windowStep(); this.aimGhost();
    if (this.driving || this.riding || this.drone.on || this.ghost || this.mini || this.flung) this.target = null; else this.aim();
    // The police give up sooner once somebody has looked where the player was last seen.
    const zone = this.searchZone(), clear = !!zone && dist2(zone.x, zone.z, this.player.x, this.player.z) > zone.r * zone.r;
    if (this.wanted && (this.unseen += clear ? dt * 1.8 : this.crowd.searching ? dt : dt * 0.7) > patience(this)) { this.wanted--; this.unseen = 0; if (!this.wanted) this.hooks.toast('You lost them', 'good'); }
    if (this.waypoint && dist2(this.waypoint.x, this.waypoint.z, p.x, p.z) < 25) this.waypoint = null;
    for (const m of this.sim.feed.splice(0)) this.hooks.toast(m.text, m.tone);
  }
  /** Shops that went under have paper in the windows until somebody takes them on. */
  private windowStep() {
    const shut = this.sim.state.biz.filter(b => b.status === 'shut').map(b => b.lot), key = shut.join(); if (!this.glass || key === this.papered) return;
    const was = this.papered ? this.papered.split(',').map(Number) : []; this.papered = key;
    for (const l of was) if (!shut.includes(l)) this.glass.paper(l, false); for (const l of shut) if (!was.includes(l)) this.glass.paper(l, true);
  }
  /** Which way the car faced last frame, so the view turns with it. */
  carYaw: number | null = null;
  snapshot() {
    const p = this.player, c = this.lastCar, s = this.sim.state;
    // In a taxi that has not set off they are saved on the pavement beside it. A ride under way goes on when it is loaded, see taxi.ts.
    const at = this.riding && !s.x.taxi.trip ? beside(this, this.riding, 3) : p; s.at = { x: at.x, y: p.y, z: at.z, yaw: p.yaw }; keepRide(this); s.car = c && !c.bought ? { x: c.x, z: c.z, ...(c.y > 1 && { y: c.y }), yaw: c.yaw, color: c.color, seen: !!c.seen, kind: (KINDS as readonly string[]).indexOf(c.kind), damage: c.damage, harm: c.harm, hot: c.hot ?? null, ...(c.mark && { mark: c.mark }) } : null;
    return this.sim.snapshot();
  }
}
