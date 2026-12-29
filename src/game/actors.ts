import { extraCops } from '../sim/war';
import { awaited } from '../sim/visits';
import { hurtInShop } from './breaking';
import { POLICING, policed } from '../world/precinct';
import { outOfTown } from '../world/country';
import { watched } from '../sim/hotcar';
import { fireAtPlayer } from './ballistics';
import { attacked, wrong } from './rescue';
import { dist2, wrapAngle } from '../core/rng';
import { SIDEWALK, CURB, blockAt, isWater, entryU, groundHeight, lotOf, onLot, lotPoint, shopDepth, shopLevel, streetShop, skeleton, lotFrame, outwardYaw, nearestCornerId, houseOf, WALL, type Block } from '../world/city';
import { shopLayout } from '../render/cityMesh';
import type { Body } from '../render/people';
import type { Scene } from '../render/wardrobe';
import { WEAPONS, type WeaponId } from '../sim/arms';
import { away, memberOf, wound } from '../sim/crew';
import { gait } from '../sim/wellbeing';
import { bustle, outHours, within, working } from '../sim/schedule';
import { turnout, visibility, weatherNow } from '../sim/weather';
import { atPeace, crossed, fell, outfitOf, postedAt } from '../sim/rivals';
import { watching } from '../sim/pressure';
import type { Faction, Gang, Person } from '../sim/sim';
import type { Thing } from '../sim/street';
import { Paths } from './paths';
import type { Box } from './physics';
import type { Game } from './game';
import { fallen } from './feds';
import { addTrace, noteMajorIncident } from '../sim/infra';
import { shapeUp } from './nemesis';
import { comeIn, goHome } from './schedule';
import { isLocked } from './locks';
import { shopDoor } from '../world/fixtures';
import { onPlatform, stationOf } from '../world/landings';
import { waitsToCross } from '../world/signals';
import type { PersonSpot } from '../interiors/kit';
import { levelAt, levelY, liftOf, planOf, wayThrough, type Opening, type RoomKind } from '../world/interior';
import { SHOP_KEY, STREET_KEY } from '../render/doors';

export type ActorKind = 'civ' | 'clerk' | 'cop' | 'goon' | 'guard' | 'security' | 'resident';
export interface Actor extends Body {
  kind: ActorKind; person: Person | null; lot: number; hp: number; mode: 'walk' | 'stand' | 'flee' | 'fight' | 'down' | /** Hands up, being mugged. */ 'held';
  tx: number; tz: number; corner: number; block: number; speed: number; timer: number; hold: number; gang: Faction; raider: boolean; tagged: boolean; home: number; via: { x: number; z: number; t: number } | null;
  /** Height of the floor they are on inside a building, or null at street level. */
  floor: number | null; /** The loaded floor they belong to, if any. */ nest: string; place: number; role: string; rest: number; climb: number;
  /** Going into a shop and out again: where to walk, how far along they are, and how long to stay at the farthest point. */
  visit: { lot: number; path: { x: number; z: number }[]; i: number; stay: number } | null;
  /** Seconds left of facing the player because they spoke to them. */ greet: number;
  /** On a flight of stairs: the way up or down it, how far along they are, and the floor it ends on. */ stairs: { path: Spot3[]; i: number; end: number | null } | null;
  /** Where this officer is looking for the player, and for how much longer. */ hunt: (Spot3 & { t: number }) | null; /** An officer on the way back to the beat. */ back: boolean;
  /** Whether they can see the player, and when they look again. */ sees: boolean; glimpse: number; /** Seconds of getting nowhere, and of beating on a locked door. */ still: number; bash: number; /** Seconds until the punch being thrown lands. */ windup?: number; last: { x: number; z: number } | null;
  /** What to call somebody who isn't one of the city's people, as in "Talk to ...", and what using them does instead of talking. */ title?: string; use?: () => void;
  /** What is in their pockets, once anybody has felt inside. */ purse?: Thing[]; /** Seconds an ordinary person keeps fighting back. */ temper?: number; /** Seconds of standing still on the way somewhere. */ halt?: number;
  /** Walking somewhere on a job, so they open the doors in their way. */ errand?: boolean;
  /** Something stands between a walker and where they are going: when to look again, and for how long it has. */ round?: { x: number; z: number; t: number; lost: boolean; long: number };
  /** What a gang member fights with. Unset means their fists, or that they have not had to choose: `fists` tells which. */ arms?: WeaponId; fists?: boolean; /** How fast they run and how well they shoot, against the usual, and the health they started with. */ pace?: number; aim?: number; full?: number;
  /** Where a lookout stands, to walk back to. */ post?: Spot3 & { yaw: number };
  /** Brought in by a feature, which also takes them away. */ kept?: string; /** What they are doing in the room they were put in, which decides their hours there. */ here?: { role: PersonSpot['role']; room?: RoomKind; id: number }; /** Somebody has been through their pockets. */ searched?: boolean;
  /** Has swung or shot at a player who had done nothing to them. The player has gone for them first. Seconds before they would start anything again, after the police. See rescue.ts. */ attacked?: boolean; wronged?: boolean; cowed?: number;
  /** Who an officer is going after on the player's behalf. */ after?: Actor;
}
interface Spot3 { x: number; y: number; z: number }

/** The two pavement corners at either end of each side of a block. */
const SIDES = [[0, 1], [2, 3], [0, 3], [1, 2]];
/** How far officers see ahead of them, and all round. They still know which way somebody went for a moment after losing sight of them. */
const SIGHT = 26, AROUND = 9, TRACK = 2.5;
/** What a lookout grabs once the player has attacked: the chance of each, and how a bat hits. */
export const ARMS = { bat: 0.35, pistol: 0.12 }, BAT = { reach: 2.1, hurt: 16 };
/** Decides once what a gang member fights with. */
export function arm(a: Actor, roll = Math.random()) { if (a.arms || a.fists) return; if (roll < ARMS.pistol) a.arms = 'pistol'; else if (roll < ARMS.pistol + ARMS.bat) a.arms = 'bat'; else a.fists = true; }
/** Whether what they fight with shoots. */
const shoots = (a: Actor) => !!a.arms && WEAPONS[a.arms].slot === 'gun';
/** A blow takes this long to land once it starts, so it can be seen coming and stepped away from. */
const WINDUP = 0.28;
/** What a raider does to a guard with each blow. */
const HITBACK = 9;
/** Seconds it takes the police to break a locked door down. */
const FORCE = 2.4;
/** Within this many metres along each axis a way through rooms and doors is worked out in full. */
const CLOSE = 18;

/** Blocks with pavement round them: not water, not hillside. */
const streets = (blocks: Block[]) => blocks.filter(b => !['water', 'hill', 'field', 'wood', 'lake'].includes(b.kind));
/** Everyone near the player. People further off exist only in the simulation. */
export class Crowd {
  list: Actor[] = [];
  private think = 0;
  /** Gang shops whose guards were beaten, until this hour. */
  cleared = new Map<number, number>();
  private nodes: { x: number; z: number }[];
  /** Shops that were near the player last time, where somebody who turns up now is seen to walk in. And when that was. */
  private near = new Set<number>(); private last = -99;
  private paths: Paths; private clock = 0;
  /** Where the police last knew the player to be. `cleared` once somebody has looked there. */
  private known = { x: 0, y: 0, z: 0, at: -99, cleared: false }; private was = { x: 0, z: 0 };
  constructor(private g: Game) { this.paths = new Paths(g.walls); this.nodes = streets(g.city.blocks).flatMap(b => [0, 1, 2, 3].map(c => { const [x, z] = this.cornerPoint(b, c); return { x, z }; })); }

  /** The nearest pavement corner at least this far away. */
  streetPoint(x: number, z: number, min: number) { return this.nodes.filter(n => dist2(n.x, n.z, x, z) > min * min).reduce((a, b) => (dist2(a.x, a.z, x, z) < dist2(b.x, b.z, x, z) ? a : b)); }
  make(kind: ActorKind, x: number, z: number, person: Person | null, lot = -1): Actor {
    const a: Actor = {
      at: this.scene(x, z, lot), kind, person, lot, x, y: groundHeight(this.g.city, x, z), z, yaw: 0, look: person?.look ?? Math.floor(Math.random() * 1e6), walk: Math.random() * 6, swing: 0, down: 0,
      hp: kind === 'cop' ? 90 : kind === 'goon' ? 75 : kind === 'security' ? 100 : 45, mode: 'stand', tx: x, tz: z, corner: 0, block: -1, speed: (1.3 + Math.random() * 0.4) * (person && kind === 'civ' ? gait(this.g.sim, person) : 1), timer: 0, hold: 0, gang: 0, raider: false, tagged: false, home: -1, via: null, floor: null, nest: '', place: -1, role: '', rest: NaN, climb: 0, visit: null, greet: 0, stairs: null, hunt: null, back: false, sees: false, glimpse: Math.random() * 0.15, still: 0, bash: 0, last: null,
    };
    this.list.push(a);
    return a;
  }
  /** Where and when somebody turns up, for what they put on that day. */
  private scene(x: number, z: number, lot: number): Scene {
    const { city, sim } = this.g, b = lot < 0 ? undefined : sim.bizAt(lot);
    return { district: city.districts[city.corners[nearestCornerId(city, x, z)].district].kind, hour: sim.now() % 24, trade: b && sim.kind(b), ...(outOfTown(city, x) && { county: true }) };
  }
  goon(x: number, z: number, gang: Faction, lot: number, raider = false) {
    const a = this.make('goon', x, z, null, lot); a.gang = gang; a.raider = raider; a.speed = 3.9;
    if (raider) { a.mode = 'fight'; a.arms = 'pistol'; }
    return a;
  }
  /** Makes somebody the simulation knows out of a gang member. */
  name(a: Actor, who: number, arms: WeaponId | null, boss: boolean) { a.person = this.g.sim.state.people[who]; a.look = a.person.look; a.arms = arms ?? undefined; if (boss) { a.role = 'boss'; a.hp = 110; } else a.hp = 90; shapeUp(this.g, a); return a; }
  private cornerPoint(b: Block, c: number): [number, number] {
    const m = SIDEWALK / 2;
    return [c === 0 || c === 3 ? b.x0 + m : b.x1 - m, c < 2 ? b.z0 + m : b.z1 - m];
  }
  /** Walk round the block, or cross to the next one. Corners run clockwise from the north-west. */
  private wander(a: Actor) {
    const { blocks } = this.g.city, b = blocks[a.block];
    if (a.kind === 'civ' && Math.random() < 0.3 && this.shop(a)) return;
    if (Math.random() < 0.3) {
      const di = a.corner === 0 || a.corner === 3 ? -1 : 1, dj = a.corner < 2 ? -1 : 1, across = Math.random() < 0.5;
      const n = streets(blocks).find(q => q.i === b.i + (across ? di : 0) && q.j === b.j + (across ? 0 : dj));
      const to = across ? [1, 0, 3, 2][a.corner] : [3, 2, 1, 0][a.corner];
      if (n) { a.block = n.id; a.corner = to; [a.tx, a.tz] = this.cornerPoint(n, to); return; }
      // No block next door: there may be one over a bridge, along its footway.
      const over = this.overBridge(b, a.corner, to, across ? di : 0, across ? 0 : dj);
      if (over) { a.block = over.id; a.corner = to; [a.tx, a.tz] = this.cornerPoint(over, to); return; }
    }
    a.corner = (a.corner + (Math.random() < 0.5 ? 1 : 3)) % 4;
    [a.tx, a.tz] = this.cornerPoint(b, a.corner);
  }
  /** The first block further on that can be walked to in a straight line from this corner without getting wet. */
  private overBridge(b: Block, corner: number, to: number, di: number, dj: number): Block | null {
    const { city } = this.g, [x, z] = this.cornerPoint(b, corner);
    for (let k = 2; k <= 4; k++) {
      const n = streets(city.blocks).find(q => q.i === b.i + di * k && q.j === b.j + dj * k);
      if (!n) continue;
      const [tx, tz] = this.cornerPoint(n, to), steps = Math.ceil(Math.hypot(tx - x, tz - z) / 2);
      for (let s = 1; s < steps; s++) { const px = x + ((tx - x) * s) / steps, pz = z + ((tz - z) * s) / steps; if (isWater(city, px, pz) || city.high.some(h => px > h.x0 && px < h.x1 && pz > h.z0 && pz < h.z1)) return null; }
      return n;
    }
    return null;
  }
  /** The corner of a building's block, on the side it faces, that is farther from the player. */
  farCorner(lot: number) {
    const l = this.g.city.lots[lot], p = this.g.player, b = this.g.city.blocks[l.block];
    const [far] = SIDES[l.face].map(corner => { const [x, z] = this.cornerPoint(b, corner); return { x, z, corner, d: dist2(x, z, p.x, p.z) }; }).sort((q, r) => r.d - q.d); return far;
  }
  /** Sends somebody off along the pavement from outside a building, to walk on as any passer-by does. */
  walkOff(a: Actor, lot: number) {
    const q = this.farCorner(lot);
    Object.assign(a, { mode: 'walk', block: this.g.city.lots[lot].block, corner: q.corner, tx: q.x, tz: q.z, via: null, visit: null, stairs: null, floor: null, nest: '' });
  }
  /** Drop in at a shop on this side of the block: along the pavement, through the door, and up to the counter. */
  private shop(a: Actor): boolean {
    const g = this.g, open = g.city.lots.filter(l => l.block === a.block && streetShop(l) && l.biz !== 'home' && SIDES[l.face].includes(a.corner) && !this.list.some(b => b.visit?.lot === l.id)).filter(l => { const b = g.sim.bizAt(l.id); return !!b && (b.status === 'free' || b.status === 'front') && !g.sim.isClosed(b); });
    if (!open.length) return false;
    const l = open[Math.floor(Math.random() * open.length)], f = lotFrame(l), u = shopDoor(l).u, at = (v: number) => { const [x, z] = f.at(u, v); return { x, z }; }, d = at(1), deep = 1 + g.walls.ray(d.x, 0.65, d.z, f.nx, 0, f.nz, shopDepth(l) - 4.2) - 0.5;
    a.visit = { lot: l.id, path: [at(-SIDEWALK / 2), at(Math.max(1.2, deep)), at(-SIDEWALK / 2)], i: 0, stay: 5 + Math.random() * 12 };
    return true;
  }
  private browse(a: Actor, dt: number): boolean {
    const v = a.visit!, q = v.path[v.i];
    if (dist2(a.x, a.z, q.x, q.z) > 0.03) { if (!this.detour(a, q.x, q.z, dt)) this.step(a, q.x, q.z, a.speed, dt); return true; }
    if (v.i === 1 && (v.stay -= dt) > 0) return false;
    if (++v.i >= v.path.length) {
      // Carry on to either end of this side of the block, never across it.
      a.visit = null; a.corner = SIDES[this.g.city.lots[v.lot].face][Math.random() < 0.5 ? 0 : 1]; [a.tx, a.tz] = this.cornerPoint(this.g.city.blocks[a.block], a.corner);
    }
    return true;
  }
  /** Somebody who ran indoors walks out again by the door, instead of through a wall. */
  private leaveShop(a: Actor) {
    const r = this.g.roomAt(a.x, a.z, a.y), l = r && this.g.city.lots[r.building]; if (!l || !streetShop(l) || r!.kind !== 'shop') return;
    const f = lotFrame(l), at = (v: number) => { const [x, z] = f.at(shopDoor(l).u, v); return { x, z }; };
    a.visit = { lot: l.id, path: [at(1), at(-SIDEWALK / 2)], i: 0, stay: 0 };
  }
  private spawnWalker(kind: 'civ' | 'cop', near: number, far: number) {
    const { city, player: p, sim } = this.g;
    for (let t = 0; t < 8; t++) {
      const out = outOfTown(city, p.x), open = streets(city.blocks).filter(q => outOfTown(city, q.x0) === out), b = open[Math.floor(Math.random() * open.length)], c = Math.floor(Math.random() * 4), [x, z] = this.cornerPoint(b, c), d = Math.sqrt(dist2(x, z, p.x, p.z));
      if (d < near || d > far) continue;
      const ahead = ((x - p.x) * -Math.sin(p.yaw) + (z - p.z) * -Math.cos(p.yaw)) / d;
      if (ahead > 0.5 && d < 60) continue;
      let who: Person | null = null;
      if (kind === 'civ') {
        const busy = new Set(this.list.map(a => a.person?.id));
        const locals = sim.state.people.filter(q => q.job === 'street' && !q.crew && !busy.has(q.id) && within(sim.state.hour, outHours(q)) && !awaited(sim, q)).sort((q, r) => { const m = lotPoint(city.lots[lotOf(q.lot)], 0), n = lotPoint(city.lots[lotOf(r.lot)], 0); return dist2(m.x, m.z, x, z) - dist2(n.x, n.z, x, z); });
        who = locals[Math.floor(Math.random() * Math.min(12, locals.length))] ?? null;
      }
      const a = this.make(kind, x, z, who); a.block = b.id; a.corner = c; a.mode = 'walk'; this.wander(a);
            return a;
    }
    return null;
  }

  /** A fresh officer on the beat, round a corner where nobody sees them arrive. */
  patrol() { return this.spawnWalker('cop', 30, 70); }

  /** The height of a business that is up a floor, or false while nobody could see into it. Null for one on the street. */
  private upstairs(lot: number): number | false | null { const n = shopLevel(this.g.city.lots[lotOf(lot)]); return !n ? null : this.g.interiors.active.get(lotOf(lot))?.floors.has(n) ? levelY(n) : false; }
  /** Bring people in and out as the player moves. Runs a few times a second, not every frame. */
  private populate() {
    const { sim, city, player: p } = this.g, now = sim.now(), skipped = Math.abs(now - this.last) > 0.5; this.last = now; if (skipped) this.near.clear();
    this.list = this.list.filter(a => {
      const d = dist2(a.x, a.z, p.x, p.z);
      if (a.mode === 'down' && a.timer <= 0) return false;
      if (a.nest || a.kept) return true;
      if (a.kind === 'security') return d < 60 ** 2 && (a.mode === 'fight' || !sim.isClosed(sim.bizAt(a.lot)!));
      if (a.kind === 'clerk' || a.kind === 'guard' || (a.kind === 'goon' && a.home >= 0)) {
        const b = sim.bizAt(a.lot);
        if (!b || d > 60 ** 2 || b.status === 'shut' || sim.offline(b)) return false;
        // At closing time the shopkeeper walks home with the gang's lookouts, and so does a guard whose shift is over.
        const off = a.mode !== 'down' && (a.kind === 'clerk' ? sim.afterHours(b) && b.owner === a.person?.id : a.kind === 'goon' ? sim.afterHours(b) && b.faction === a.gang : a.person?.crew === 'guard' && a.person.post === a.lot && !away(sim, a.person) && !working(sim, a.person));
        if (off) return !skipped && !goHome(this.g, a);
        if (sim.isClosed(b)) return false;
        if (a.kind === 'clerk') return b.owner === a.person?.id && this.upstairs(a.lot) !== false;
        if (a.kind === 'guard') return a.mode === 'down' || (a.person?.crew === 'guard' && a.person.post === a.lot && working(sim, a.person) && watching(sim, a.person) < 0);
        // Named members go home when their hours are up, once nobody is looking.
        return b.faction === a.gang && (!a.person || a.mode === 'down' || a.mode === 'fight' || d < 400 || postedAt(sim, b).some(m => m.who === a.person!.id));
      }
      return d < 100 ** 2;
    });
    const has = (lot: number, kind: ActorKind) => this.list.some(a => a.lot === lot && a.kind === kind);
    const was = this.near, near = this.near = new Set<number>();
    // Somebody who turns up while the player is about comes along the pavement, or waits until they can.
    const enter = (a: Actor) => { if (was.has(a.lot) && !comeIn(this.g, a)) this.list = this.list.filter(o => o !== a); };
    for (const b of sim.state.biz) {
      const l = city.lots[lotOf(b.lot)], q = lotPoint(l, 0);
      if (dist2(q.x, q.z, p.x, p.z) > 48 ** 2) continue; near.add(b.lot);
      if (b.status === 'shut' || sim.isClosed(b)) continue;
      const up = this.upstairs(b.lot);
      if (b.owner >= 0 && up !== false && !has(b.lot, 'clerk')) {
        const s = shopLayout(l).clerk, a = this.make('clerk', s.x, s.z, sim.state.people[b.owner], b.lot); a.yaw = outwardYaw(l); if (up) a.y = a.floor = up;
        enter(a);
      }
      if (b.faction > 0 && !outfitOf(sim, b.faction as Gang).gone && (this.cleared.get(b.lot) ?? 0) < now && !has(b.lot, 'goon')) for (const [i, side] of [-1, 1, -1.7].entries()) {
        const m = postedAt(sim, b)[i]; if (i > 1 && !m) break;
        const o = lotPoint(l, -1.3), y = outwardYaw(l), a = this.goon(o.x + Math.cos(y) * side * 2.6, o.z - Math.sin(y) * side * 2.6, b.faction as Gang, b.lot); a.yaw = y; a.home = b.lot; if (m) this.name(a, m.who, m.gun, m.boss); enter(a);
      }
      if (b.faction === 0) sim.guards(b).forEach((w, i) => {
        // In a house that is open for the night the guard is inside, see gambling.ts.
        if (this.list.some(a => a.person === w) || (sim.state.x.gambling.dens[b.lot]?.crowd ?? 0) > 0) return;
        const o = lotPoint(l, -1.1), y = outwardYaw(l), a = this.make('guard', o.x + Math.cos(y) * (2.4 - i * 4.8), o.z - Math.sin(y) * (2.4 - i * 4.8), w, b.lot); a.yaw = y; a.hp = Math.round(90 * sim.bend('fight', w) * (memberOf(sim, w).health / 100)); enter(a);
      });
    }
    const civs = this.list.filter(a => a.kind === 'civ' && a.kept !== 'life').length, cops = this.list.filter(a => a.kind === 'cop' && !a.role).length;
    for (let i = civs, most = Math.round((outOfTown(city, p.x) ? 9 : 28) * bustle(sim.state.hour) * turnout(weatherNow(sim))); i < most && i < civs + 4; i++) this.spawnWalker('civ', 24, 90);
    if (cops < 1 + (this.g.localHeat() > 40 ? 1 : 0) + (this.g.petty ? 0 : this.g.wanted * 2) + (policed(this.g.city, this.g.corner().district) ? POLICING.officers : 0) + (watched(this.g.sim, this.g.corner().district) ? 1 : 0) + extraCops(this.g.sim, this.g.corner().district)) this.spawnWalker('cop', this.g.wanted ? 36 : 40, this.g.wanted ? 70 : 90);
  }

  hurt(a: Actor, dmg: number, byPlayer: boolean) {
    const g = this.g;
    if (a.mode === 'down') return;
    a.hp -= dmg; g.sfx('hit', 1, a);
    // A blow shoves them back and spoils the one they were throwing.
    if (byPlayer) { hurtInShop(g, a); wrong(g, a); this.shove(a, g.player, 0.3); a.windup = 0; a.hold = Math.max(a.hold, 0.45); }
    // Whatever happens to somebody on the payroll stays with them. They go down before it kills them outright, most of the time.
    if (a.person?.crew) { const p = a.person; if (byPlayer && a.timer <= 0) g.sim.feel(p, -15, 'You attacked them'); wound(g.sim, p, dmg / (0.9 * g.sim.bend('fight', p)), byPlayer ? 'by your own hand' : `defending ${g.sim.lotName(p.post)}`); if (byPlayer) a.timer = 30; if (!p.crew || away(g.sim, p)) a.hp = 0; }
    if (byPlayer) {
      if (a.role === 'mugger') { /* Nobody calls the police for standing up to one. */ }
      else if (a.person && !a.person.crew && a.person.job !== 'gone' && a.timer <= 0) { g.sim.feel(a.person, -12, 'You attacked them'); a.timer = 30; }
      if (a.kind === 'goon' && a.gang) { crossed(g.sim, a.gang, 4); for (const b of this.list) if (b.kind === 'goon' && b.gang === a.gang && dist2(a.x, a.z, b.x, b.z) < 400) arm(b); }
      if (a.kind === 'cop') g.setWanted(2);
      else if (a.role !== 'mugger' && (a.kind !== 'goon' || !a.raider)) g.commit(a.kind === 'goon' ? 4 : 10);
    }
    if (a.kind === 'goon' || a.kind === 'cop' || a.kind === 'security') { for (const b of this.list) if (b.kind === a.kind && b.gang === a.gang && b.mode !== 'down' && dist2(a.x, a.z, b.x, b.z) < 400 && Math.abs(a.y - b.y) < 5) b.mode = 'fight'; }
    else if (a.kind !== 'guard' && a.role !== 'mugger' && !(a.temper && a.hp > 20)) { a.mode = 'flee'; a.hold = 8; }
    if (a.hp <= 0) {
      if (byPlayer && a.kind === 'cop') fallen(g, a);
      if (byPlayer && a.role !== 'mugger') {
        const sceneLot = a.place >= 0 ? lotOf(a.place) : -1;
        addTrace(g.sim, 'blood', sceneLot, { x: a.x, y: a.y, z: a.z });
        noteMajorIncident(g.sim, 'violence', a.kind === 'cop' ? 5 : a.kind === 'goon' ? 2 : 3.5, sceneLot >= 0 ? sceneLot : undefined);
      }
      a.mode = 'down'; a.timer = a.kind === 'goon' ? 60 : 25; a.swing = 0; a.windup = 0; a.armed = false; a.holds = undefined;
      if (a.person?.job === 'gang') fell(g.sim, a.person.id, a.place < 0);
      if (a.kind === 'goon' && a.home >= 0 && !this.list.some(b => b.home === a.home && b.mode !== 'down')) { this.g.cleared(a.home); this.cleared.set(a.home, g.sim.now() + 30); }
    }
  }
  /** Knocks somebody a short way off from whatever hit them, without putting them through a wall. */
  private shove(who: { x: number; z: number; y: number }, from: { x: number; z: number }, far: number) {
    const dx = who.x - from.x, dz = who.z - from.z, d = Math.hypot(dx, dz) || 1;
    who.x += (dx / d) * far; who.z += (dz / d) * far; this.g.walls.resolve(who, 0.3, who.y);
  }
  private step(a: Actor, tx: number, tz: number, speed: number, dt: number) {
    const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return d;
    a.yaw += wrapAngle(Math.atan2(-dx, -dz) - a.yaw) * Math.min(1, dt * 9);
    const m = Math.min(d, speed * dt); a.x += (dx / d) * m; a.z += (dz / d) * m;
    a.walk += speed * dt * 2.6; if (a.swing <= 1) a.swing = Math.min(1, a.swing + dt * 6);
    return d;
  }

  /** The pavement corner of a block nearest to somebody. */
  private nearCorner(a: Actor, block: number) {
    const d = (c: number) => { const [x, z] = this.cornerPoint(this.g.city.blocks[block], c); return dist2(x, z, a.x, a.z); };
    return [1, 2, 3].reduce((m, c) => (d(c) < d(m) ? c : m), 0);
  }
  /** A walker's line is usually along an empty pavement. When it isn't, they go round by the same ways as anybody else. */
  private detour(a: Actor, x: number, z: number, dt: number): boolean {
    const r = (a.round ??= { x: NaN, z: NaN, t: 0, lost: false, long: 0 });
    if ((r.t -= dt) <= 0 || r.x !== x || r.z !== z) {
      const lost = !this.paths.open(a, { x, z }, Math.max(a.y, CURB)); if (r.lost && !lost) a.via = null;
      r.x = x; r.z = z; r.t = 0.3 + Math.random() * 0.2; r.lost = lost;
    }
    if (!r.lost) { r.long = 0; return false; }
    // No way there at all: think of somewhere else.
    if ((r.long += dt) > 30) { r.long = 0; a.visit = null; a.via = null; if (a.block >= 0) { a.corner = this.nearCorner(a, a.block); [a.tx, a.tz] = this.cornerPoint(this.g.city.blocks[a.block], a.corner); } return false; }
    this.chase(a, x, z, a.speed, dt); return true;
  }
  private face(a: Actor, dt: number) { const p = this.g.player; a.yaw += wrapAngle(Math.atan2(-(p.x - a.x), -(p.z - a.z)) - a.yaw) * Math.min(1, dt * 7); }
  /** While a conversation holds the game, only the person spoken to moves. */
  greet(dt: number) { for (const a of this.list) if (a.greet > 0 && !a.seat && a.mode !== 'down') this.face(a, dt); }
  /** Whether the player stands right in the way. */
  private blocked(a: Actor, d2: number) { const p = this.g.player; return d2 < 1 && Math.abs(a.y - p.y) < 1.5 && (p.x - a.x) * -Math.sin(a.yaw) + (p.z - a.z) * -Math.cos(a.yaw) > 0.35 * Math.sqrt(d2); }
  /** Walk on along the pavement, stepping round the player without breaking stride. */
  private stroll(a: Actor, d2: number, dt: number) {
    const p = this.g.player, dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    if (d2 < 5 && d > 0.4 && Math.abs(a.y - p.y) < 1.5) {
      const ux = dx / d, uz = dz / d, ox = p.x - a.x, oz = p.z - a.z, ahead = ox * ux + oz * uz, side = ox * -uz + oz * ux;
      if (ahead > 0 && Math.abs(side) < 0.8) { const s = side > 0 ? -1 : 1, k = ahead < 0.8 ? 2.2 : 0.9; this.step(a, a.x + ux + -uz * s * k, a.z + uz + ux * s * k, a.speed, dt); return d; }
    }
    return this.step(a, a.tx, a.tz, a.speed, dt);
  }

  // ---------- what the police know ----------
  /** Tells every officer where the player is, or where they were when somebody reports it later. */
  tip(where?: Spot3) { const p = where ?? this.g.player; Object.assign(this.known, { x: p.x, y: p.y, z: p.z, at: where ? -99 : this.clock, cleared: false }); }
  /** Whether officers have been to the last place the player was seen, and are now looking around it. */
  get searching() { return this.known.cleared; }
  /** Where they are looking: the last place the player was seen or reported. */
  get lastSeen(): { x: number; z: number } { return this.known; }
  /** Keeps up with somebody who has only just gone out of sight, or who can be heard. */
  private track(dt: number) {
    const g = this.g, p = g.player, k = this.known, v = Math.hypot(p.x - this.was.x, p.z - this.was.z) / Math.max(dt, 1e-3); this.was.x = p.x; this.was.z = p.z;
    if (!g.wanted) return;
    const loud = g.driving ? 0 : g.body.crouched ? 1.5 : v > 4.5 ? 13 : v > 0.5 ? 7 : 0;
    if (this.clock - k.at < TRACK || (loud && this.list.some(a => a.kind === 'cop' && a.mode === 'fight' && Math.abs(a.y - p.y) < 3.8 && dist2(a.x, a.z, p.x, p.z) < loud * loud))) { k.x = p.x; k.y = p.y; k.z = p.z; k.cleared = false; }
  }
  /** Whether an officer sees the player: far ahead, less far to the sides and behind. Checked a few times a second. */
  private spot(a: Actor, d: number, dt: number) {
    if ((a.glimpse -= dt) > 0) return a.sees; a.glimpse = 0.12;
    const g = this.g, p = g.player; if (d > SIGHT * visibility(weatherNow(g.sim)) || Math.abs(a.y - p.y) > 1.9) return (a.sees = false);
    const ahead = ((p.x - a.x) * -Math.sin(a.yaw) + (p.z - a.z) * -Math.cos(a.yaw)) / (d || 1);
    return (a.sees = (d < AROUND || ahead > 0.2) && g.walls.clear(a.x, a.z, p.x, p.z, a.y));
  }
  /** Somewhere to look for a player who is not where they were last seen: the rooms of that floor, or the street around. Officers lean towards the right place, without knowing it. */
  private lookAround(): Spot3 & { t: number } {
    const g = this.g, k = this.known, p = g.player, lot = g.city.lots.find(l => onLot(l, k.x, k.z)), level = lot && g.interiors.at(k.x, k.z) && planOf(g.city, lot.id).levels.find(v => v.n === levelAt(k.y)), spots: Spot3[] = [];
    if (lot && level) { const f = lotFrame(lot); for (const r of level.rooms) if (r.kind !== 'stairs' && r.kind !== 'hut') { const [x, z] = f.at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); spots.push({ x, y: level.y, z }); } }
    if (spots.length < 2) for (let i = 0; i < 7; i++) { const t = Math.random() * Math.PI * 2, r = 6 + Math.random() * 13, q = { x: k.x + Math.cos(t) * r, y: CURB, z: k.z + Math.sin(t) * r }; if (!g.walls.resolve({ ...q }, 0.4, CURB)) spots.push(q); }
    let best: Spot3 = k, least = Infinity; for (const q of spots) { const v = Math.sqrt(dist2(q.x, q.z, p.x, p.z)) + Math.random() * 16; if (v < least) { least = v; best = q; } }
    return { x: best.x, y: best.y, z: best.z, t: 7 };
  }
  /** In front of the street door of a building that has closed up because the player left, or null for a point that is fine as it is. */
  private shutOut(q: Spot3): Spot3 | null {
    const g = this.g; if (g.interiors.at(q.x, q.z)) return null;
    const l = g.city.lots.find(o => onLot(o, q.x, q.z)); if (!l || (l.biz && Math.abs(q.y - CURB) < 1 && !g.walls.resolve({ x: q.x, z: q.z }, 0.2, CURB))) return null;
    const [x, z] = lotFrame(l).at(entryU(l), -1); return { x, y: CURB, z };
  }
  /** Back to the pavement once the search is over, by the doors and stairs. */
  private goBack(a: Actor, dt: number) {
    if (a.block < 0) { const b = this.g.city.blocks.reduce((m, q) => (dist2((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2, a.x, a.z) < dist2((m.x0 + m.x1) / 2, (m.z0 + m.z1) / 2, a.x, a.z) ? q : m)); a.block = b.id; }
    const b = this.g.city.blocks[a.block], near = [0, 1, 2, 3].map(c => this.cornerPoint(b, c)).reduce((m, q, i, all) => (dist2(q[0], q[1], a.x, a.z) < dist2(all[m][0], all[m][1], a.x, a.z) ? i : m), 0), [x, z] = this.cornerPoint(b, near);
    this.seek(a, { x, y: CURB, z }, 2, dt);
    if (a.floor === null && !a.stairs && dist2(a.x, a.z, x, z) < 1) { a.back = false; a.corner = near; a.via = null; this.wander(a); }
  }

  update(dt: number) {
    const g = this.g, p = g.player; this.clock += dt;
    if ((this.think -= dt) <= 0) { this.think = 0.35; this.populate(); }
    this.track(dt);
    for (const a of this.list) {
      a.timer = Math.max(0, a.timer - dt);
      if (a.mode === 'down') { a.down = Math.min(1, a.down + dt * 4); continue; }
      if (a.mode !== 'walk') a.visit = null;
      const d2 = dist2(a.x, a.z, p.x, p.z), far = d2 > 50 * 50;
      if (a.mode !== 'fight') a.armed = false;
      // Weapons only come out for a fight.
      if (a.kind === 'goon' || a.kind === 'security') a.holds = a.mode === 'fight' && a.arms ? (shoots(a) ? 'pistol' : 'bat') : undefined;
      if (a.mode !== 'stand') { a.seat = 0; a.rest = NaN; }
      a.greet = Math.max(0, a.greet - dt);
      if (a.nod) a.nod = Math.max(0, a.nod - dt);
      // Fresh from a run-in with the police, nobody starts it again.
      if (a.cowed) { a.cowed = Math.max(0, a.cowed - dt); if (a.cowed && a.mode === 'fight') a.mode = 'stand'; }
      if (a.swing > 1) a.swing = Math.max(1, a.swing - dt * 3);
      let moved = false;
      if (a.mode === 'walk') {
        if (a.kind === 'cop' && a.back) { this.goBack(a, dt); moved = true; }
        else if (a.greet > 0) this.face(a, dt);
        else if (a.halt && a.halt > 0) a.halt -= dt;
        else if (a.visit) { if (!this.blocked(a, d2)) moved = this.browse(a, dt); }
        else if (!a.errand && (a.kind === 'civ' || a.kind === 'cop') && waitsToCross(g.city, a.x, a.z, a.tx, a.tz, g.traffic.clock)) moved = false; // waiting for the lights
        else { if (!this.detour(a, a.tx, a.tz, dt)) this.stroll(a, d2, dt); if (dist2(a.x, a.z, a.tx, a.tz) < 0.16) this.wander(a); moved = true; }
      } else if (a.mode === 'flee') {
        const d = Math.sqrt(d2) || 1; this.step(a, a.x + ((a.x - p.x) / d) * 4, a.z + ((a.z - p.z) / d) * 4, 4.6, dt); moved = true;
        if ((a.hold -= dt) <= 0) { const b = blockAt(g.city, a.x, a.z); if (a.kind === 'civ' && b) { a.block = b.id; a.mode = 'walk'; a.visit = null; a.via = null; a.corner = this.nearCorner(a, b.id); [a.tx, a.tz] = this.cornerPoint(b, a.corner); this.leaveShop(a); } else a.mode = 'stand'; }
      } else if (a.mode === 'held') this.face(a, dt);
      else if (a.mode === 'fight') moved = this.fight(a, Math.sqrt(d2), dt);
      else {
        if (a.role === 'dancer') { a.yaw = a.rest + Math.sin(a.walk) * 0.9; a.walk += dt * 5; a.swing = 0.7; moved = true; }
        else if (!a.seat && a.kept !== 'bolt') {
          // People get on with what they are doing. Only somebody spoken to, or a lookout who has it in for the player, turns round.
          if (Number.isNaN(a.rest)) a.rest = a.yaw;
          if (a.greet > 0 || (a.kind === 'goon' && d2 < 20 && Math.abs(a.y - p.y) < 1.5 && g.sim.state.hostility[a.gang] > 40)) this.face(a, dt); else a.yaw += wrapAngle(a.rest - a.yaw) * Math.min(1, dt * 3);
        }
        if (a.kind === 'goon' && d2 < 64 && Math.abs(a.y - p.y) < 1.5 && g.sim.state.hostility[a.gang] > 60 && a.kept !== 'talk' && a.kept !== 'bolt' && !a.kept?.startsWith('hand') && !a.kept?.startsWith('race') && !atPeace(g.sim, a.gang as Gang) && !g.sheltered()) a.mode = 'fight';
      }
      if (a.kind === 'cop' && g.wanted > 0 && a.mode !== 'fight') { a.mode = 'fight'; a.via = null; a.hunt = null; }
      if (a.kind === 'cop' && (a.mode === 'fight' || a.back)) { const q = this.shutOut(a); if (q) { a.x = q.x; a.z = q.z; a.floor = a.stairs = a.via = null; } }
      if (!moved) a.swing = a.swing > 1 ? a.swing : Math.max(0, a.swing - dt * 5);
      // Nobody who can be seen goes through anything solid, whatever moved them.
      if (moved && !far && !a.stairs) g.walls.resolve(a, 0.3, a.y);
      a.y = a.floor ?? (far ? 0.15 : groundHeight(g.city, a.x, a.z));
    }
    // Your guards take on anyone attacking nearby.
    for (const w of this.list) if (w.kind === 'guard' && w.mode !== 'down') {
      const foe = this.list.find(a => (a.kind === 'goon' || (a.role === 'mugger' && w.kept === 'escort')) && a.mode === 'fight' && dist2(a.x, a.z, w.x, w.z) < 225);
      if (foe) { const gap = Math.hypot(foe.x - w.x, foe.z - w.z); if (gap > 1) this.go(w, foe, 4, dt); if (gap < 1.6 && g.walls.clear(w.x, w.z, foe.x, foe.z, w.y) && (w.hold -= dt) <= 0) { w.hold = 0.8; w.swing = 2; this.hurt(foe, 16, false); if (foe.mode !== 'down' && Math.random() < 0.6) { foe.swing = 2; this.hurt(w, HITBACK, false); } } }
    }
  }
  /** The next doorway on the way from a to b in one building, where null is the street outside it. Locked doors are no use. */
  private door(lot: number, y: number, from: { x: number; z: number } | null, to: { x: number; z: number } | null, force = false): { x: number; z: number } | null {
    const g = this.g, l = g.city.lots[lot], f = lotFrame(l), [ox, oz] = f.at(0, 0), n = levelAt(y);
    const uv = (p: { x: number; z: number } | null) => p && { u: (p.x - ox) * f.rx + (p.z - oz) * f.rz, v: (p.x - ox) * f.nx + (p.z - oz) * f.nz };
    const shut = (o: Opening) => { const d = g.doors.all.get(o.type === 'street' && o.place < 0 ? STREET_KEY(lot) : n === 0 && o.v === 0 ? SHOP_KEY(lot) : o.key); return !force && !!d && isLocked(g, d); };
    const q = wayThrough(g.city, lot, n, uv(from), uv(to), shut); if (!q) return null;
    const [x, z] = f.at(q.u, q.v); return { x, z };
  }
  /** The nearest door that is locked and within arm's reach. */
  private lockedDoor(a: Actor) { const g = this.g; for (const d of g.doors.all.values()) if (d.lock && !d.open && Math.abs(d.y - a.y) < 1 && dist2(d.x, d.z, a.x, a.z) < 1.4 && isLocked(g, d)) return d; return null; }
  /** Breaking down a locked door, which everybody nearby hears coming. */
  private force(a: Actor, dt: number): boolean {
    const g = this.g, d = this.lockedDoor(a); if (!d) { a.bash = 0; return false; }
    // Police carry the building's fob. The door shuts itself again.
    if (d.lock!.kind === 'fob') { a.bash = 0; g.doors.set(d, true, a); g.sfx('latch', 1, d); return false; }
    a.yaw += wrapAngle(Math.atan2(-(d.x - a.x), -(d.z - a.z)) - a.yaw) * Math.min(1, dt * 9); const was = a.bash; a.bash += dt;
    if (Math.floor(was / 0.8) !== Math.floor(a.bash / 0.8) || !was) { a.swing = 2; g.sfx('ram', 1, d); }
    if (a.bash > FORCE) { a.bash = 0; a.via = null; g.unlocked.add(d.lock!.id); g.doors.set(d, true, a); g.sfx('crash', 0.5, d); g.hooks.toast('The police broke the door down', 'bad'); }
    return true;
  }
  /** Head straight for a target in plain reach, otherwise around whatever is in the way and through the doors between here and there. Returns false while standing at a door that has to be broken down. */
  private chase(a: Actor, x: number, z: number, speed: number, dt: number): boolean {
    const g = this.g, to = { x, z }, y = a.y < -0.6 ? a.y : Math.max(a.y, CURB);
    if (a.via && ((a.via.t -= dt) <= 0 || dist2(a.x, a.z, a.via.x, a.via.z) < 0.03)) a.via = null;
    // Never walk past somebody on the way to a corner: as soon as the target is in plain reach, go for it.
    if (!a.via || (a.climb -= dt) <= 0) { a.climb = 0.2; if (this.paths.open(a, to, y)) a.via = { x, z, t: 0.3 }; }
    if (!a.via) {
      const near = Math.abs(x - a.x) < CLOSE && Math.abs(z - a.z) < CLOSE, room = g.roomAt(x, z, y), own = g.roomAt(a.x, a.z, y);
      const way = (q: { x: number; z: number }, t = 1.2) => { a.via = { x: q.x, z: q.z, t }; };
      if (!room && !own) { const q = this.paths.next(a, to, y, this.clock); if (q) way(q, 1.5); }
      else if (near) {
        const q = this.paths.next(a, to, y, this.clock, 'rooms'); if (q) way(q, 0.8);
        else if (a.kind === 'cop') { const all = () => new Set<Box>([...g.doors.all.values()].map(d => d.box)), r = this.paths.next(a, to, y, this.clock, 'force', all); if (r) { if (this.force(a, dt)) return false; way(r, 0.5); } }
      }
      if (!a.via) {
        // Too far off to work out a whole way: make for the right door, or the next street corner.
        const by = (force: boolean) => {
          if (own) return this.door(own.building, y, a, room?.building === own.building ? to : null, force);
          if (!room) return null;
          // From the street, make for the doorstep, and from the doorstep go on in.
          const step = this.door(room.building, y, null, to, force); return step && dist2(a.x, a.z, step.x, step.z) < 1 ? this.door(room.building, y, a, to, force) : step;
        }, free = by(false), door = free ?? (a.kind === 'cop' ? by(true) : null), out = door ?? to;
        if (door && !free && this.force(a, dt)) return false;
        const q = this.paths.open(a, out, y) ? out : this.paths.next(a, out, y, this.clock, own ? 'rooms' : 'street');
        if (q) way(q, 1);
        else {
          const score = (n: { x: number; z: number }) => Math.sqrt(dist2(a.x, a.z, n.x, n.z)) + 1.3 * Math.sqrt(dist2(n.x, n.z, out.x, out.z));
          const spots = this.nodes.filter(n => { const d = dist2(a.x, a.z, n.x, n.z); return d > 6 && d < 6400; }).sort((p, q) => score(p) - score(q)).slice(0, 12);
          way(spots.find(q => g.walls.clear(a.x, a.z, q.x, q.z, y, 'gate')) ?? out, 2);
        }
      }
    }
    const v = a.via!, d = Math.hypot(v.x - a.x, v.z - a.z); this.step(a, v.x, v.z, speed, dt);
    // Caught on something: try a step to one side.
    a.still = d > 0.1 && a.last && dist2(a.x, a.z, a.last.x, a.last.z) < (speed * dt * 0.3) ** 2 ? a.still + dt : 0; a.last = { x: a.x, z: a.z };
    if (a.still > 0.7) { a.still = 0; const t = Math.random() * Math.PI * 2; a.via = { x: a.x + Math.cos(t), z: a.z + Math.sin(t), t: 0.35 }; a.climb = 0.35; }
    return true;
  }
  /**
   * Walks somebody to a spot, round the furniture, through doors, in and out of buildings and by the stairs. Call it every frame until it answers true.
   * For anybody who is standing: whoever is walking the pavement or fighting is moved by that instead.
   */
  travel(a: Actor, to: Spot3, speed: number, dt: number): boolean {
    if (!a.stairs && Math.abs(a.y - to.y) < 0.6 && dist2(a.x, a.z, to.x, to.z) < 0.09) { a.errand = false; a.via = null; return true; }
    a.errand = true; this.seek(a, to, speed, dt);
    if (!a.stairs) this.g.walls.resolve(a, 0.3, a.y);
    a.y = a.floor ?? groundHeight(this.g.city, a.x, a.z); return false;
  }
  /** How far the walk between two spots on one floor is, in small steps. */
  walkSteps(from: { x: number; z: number }, to: Spot3) { return this.paths.steps(from, to, to.y); }
  /** Runs to somebody, around whatever is in the way. */
  go(a: Actor, to: { x: number; z: number }, speed: number, dt: number) { if (this.chase(a, to.x, to.z, speed, dt)) this.g.walls.resolve(a, 0.3, a.y); }
  /** Where the stair that serves a spot begins, across the building. A duplex has one at each end. */
  private stairCore(lot: number, p: { x: number; z: number }): number {
    const city = this.g.city, l = city.lots[lot], f = lotFrame(l), [ox, oz] = f.at(0, 0), pu = (p.x - ox) * f.rx + (p.z - oz) * f.rz;
    const stairs = planOf(city, lot).levels.find(v => !v.n)?.rooms.filter(r => r.kind === 'stairs') ?? [];
    if (stairs.length < 2) return skeleton(l).u;
    const off = (r: { u0: number; u1: number }) => Math.abs(pu - (r.u0 + r.u1) / 2);
    return stairs.reduce((a, b) => (off(b) < off(a) ? b : a)).u0 - WALL;
  }
  /** Whether two spots upstairs in one duplex are in different homes, with no way between them but down and up again. */
  private halves(a: Spot3, b: Spot3): boolean {
    const l = this.g.city.lots.find(o => onLot(o, a.x, a.z));
    return !!l && houseOf(l) === 'duplex' && onLot(l, b.x, b.z) && a.y > 2 && b.y > 2 && this.stairCore(l.id, a) !== this.stairCore(l.id, b);
  }
  /** Go somewhere that may be on another floor: to the stairs of the building, up or down them, and on from there. */
  private seek(a: Actor, to: Spot3, speed: number, dt: number): boolean {
    const g = this.g;
    if (a.stairs) { this.useStairs(a, speed, dt); return true; }
    const on = onPlatform(g.city, a);
    if (onPlatform(g.city, to) !== on) { // the stairs to the station platform
      const { foot, top } = stationOf(g.city), s = on ? top : foot, e = on ? foot : top; if (!on && a.floor !== null) return this.seek(a, foot, speed, dt);
      if (dist2(a.x, a.z, s.x, s.z) > 0.6) return this.chase(a, s.x, s.z, speed, dt);
      if ((a.still += dt) < 3.5) return false;
      a.still = 0; a.x = e.x; a.z = e.z; a.via = null; a.floor = on ? null : e.y; return true;
    }
    const split = a.floor !== null && this.halves(a, to);
    if (Math.abs(a.y - to.y) < 1.6 && !split) return this.chase(a, to.x, to.z, speed, dt);
    const inside = (q: { x: number; z: number }) => g.city.lots.find(l => onLot(l, q.x, q.z)), own = inside(a), goal = inside(to), lot = a.floor === null ? goal : own;
    if (!lot) { a.floor = null; return this.chase(a, to.x, to.z, speed, dt); }
    if (lot.mark === 'lighthouse') { // a ladder to the gallery instead of stairs
      const up = to.y > 10, f = lotFrame(lot), spot = (v: number) => { const [x, z] = f.at(f.w / 2, v); return { x, z }; }, s = spot(up ? f.d - 1.15 : 0.36), e = spot(up ? 0.36 : f.d - 1.15);
      if (dist2(a.x, a.z, s.x, s.z) > 0.6) return this.chase(a, s.x, s.z, speed, dt);
      if ((a.still += dt) < 3.5) return false;
      a.still = 0; a.x = e.x; a.z = e.z; a.via = null; a.floor = up ? CURB + 13.2 : null; return true;
    }
    const { levels, lift } = planOf(g.city, lot.id), here = own === lot ? levelAt(a.y) : 0, want = goal === lot && !split ? Math.max(levels[0].n, Math.min(lot.floors, levelAt(to.y))) : 0;
    if (here === want) return this.chase(a, to.x, to.z, speed, dt);
    const up = want > here, f = lotFrame(lot), k = skeleton(lot), u = this.stairCore(lot.id, up ? to : a), at = (u: number, v: number, y: number): Spot3 => { const [x, z] = f.at(u, v); return { x, y, z }; };
    // A long way up, take the lift.
    if (lift && Math.abs(want - here) > 3 && want < lot.floors && here < lot.floors) {
      const q = liftOf(lot), s = at(q.outU, q.outV, a.y); if (own !== lot || dist2(a.x, a.z, s.x, s.z) > 0.6) return this.chase(a, s.x, s.z, speed, dt);
      if ((a.still += dt) < 2 + Math.abs(want - here) * 0.7) return false;
      a.still = 0; a.x = s.x; a.z = s.z; a.via = null; a.floor = want ? levels.find(l => l.n === want)!.y : null; return true;
    }
    const low = levels.find(l => l.n === (up ? here : here - 1)), high = levels.find(l => l.n === (up ? here + 1 : here)); if (!low || !high) return false;
    // Two flights with a landing between them: up on the left, down on the right.
    // A cellar dug deep has the pair of them twice over, as build.ts draws it.
    const turns = high.y - low.y > 4 ? 2 : 1, rise = (high.y - low.y) / turns, L = u + 0.93, R = u + 2.17, turn = k.s0 + 2.98, path = [at(u + 1.5, k.s0 - 0.6, low.y)];
    for (let i = 0; i < turns; i++) { const from = low.y + i * rise, mid = from + rise / 2; if (i) path.push(at(u + 1.5, k.s0 + 0.3, from)); path.push(at(L, k.s1, from), at(L, k.s0 + 2.41, mid), at(L, turn, mid), at(R, turn, mid), at(R, k.s0 + 2.41, mid), at(R, k.s1, from + rise)); }
    path.push(at(u + 1.5, k.s0 - 0.6, high.y)); if (!up) path.reverse();
    if (own !== lot || dist2(a.x, a.z, path[0].x, path[0].z) > 0.2) return this.chase(a, path[0].x, path[0].z, speed, dt);
    const end = up ? high : low; a.stairs = { path, i: 1, end: end.n ? end.y : null }; a.via = null; return true;
  }
  private useStairs(a: Actor, speed: number, dt: number) {
    const s = a.stairs!, q = s.path[s.i], from = s.path[s.i - 1], d = this.step(a, q.x, q.z, Math.min(speed, 3.6), dt), whole = Math.sqrt(dist2(q.x, q.z, from.x, from.z)), left = Math.sqrt(dist2(q.x, q.z, a.x, a.z));
    a.floor = q.y + (from.y - q.y) * Math.min(1, left / whole);
    if (d < 0.15 && ++s.i >= s.path.length) { a.stairs = null; a.floor = s.end; }
  }
  private fight(a: Actor, d: number, dt: number): boolean {
    const g = this.g, p = g.player, cop = a.kind === 'cop';
    if (cop && g.wanted === 0) { a.mode = 'walk'; a.back = true; a.hunt = a.via = null; a.sees = false; return false; }
    if (((a.kind === 'goon' && !a.raider) || a.kind === 'security') && d > 32) { a.mode = 'stand'; return false; }
    if (a.temper !== undefined && ((a.temper -= dt) <= 0 || d > 14)) { a.temper = undefined; a.mode = 'flee'; a.hold = 8; return false; }
    // Feet planted while a punch is on its way: it lands only if the player is still there.
    if (a.windup && a.windup > 0) {
      this.face(a, dt);
      if ((a.windup -= dt) <= 0) {
        a.windup = 0;
        const meleeSpec = a.arms && !shoots(a) ? WEAPONS[a.arms] : null;
        const reach = meleeSpec ? Math.max(2.1, meleeSpec.reach + 0.35) : 2.1;
        const dmg = cop ? 12 : meleeSpec ? Math.max(9, Math.round(meleeSpec.damage * 0.52)) : 8;
        if (d < reach && Math.abs(a.y - p.y) < 1.6 && !g.driving && g.walls.clear(a.x, a.z, p.x, p.z, a.y)) { this.shove(p, a, meleeSpec ? 0.34 : 0.22); g.body.kick(meleeSpec ? 0.07 : 0.045); g.hurtPlayer(dmg); }
      }
      return false;
    }
    a.hold -= dt; const level = Math.abs(a.y - p.y) < 1.6, sees = this.spot(a, d, dt), k = this.known;
    if (cop && sees) { g.seen(); a.hunt = null; }
    const copGun: WeaponId = a.role === 'agent' ? (a.look % 2 ? 'carbine' : 'smg') : g.wanted >= 4 ? (a.look % 2 ? 'shotgun' : 'carbine') : 'pistol';
    const raiding = a.raider && d > 14, sure = !cop || this.clock - k.at < TRACK, gun = cop ? WEAPONS[copGun] : a.arms && WEAPONS[a.arms].slot === 'gun' ? WEAPONS[a.arms] : null, armed = cop ? g.wanted >= 3 || a.role === 'agent' : a.raider || !!gun;
    a.armed = armed && (sees || (sure && d < 32));
    const activeGunId: WeaponId = cop ? copGun : gun ? (a.arms as WeaponId) : 'pistol';
    const maxRange = activeGunId === 'rifle' || activeGunId === 'carbine' ? 36 : activeGunId === 'shotgun' ? 18 : 24;
    // The salt contact's men shoot at any range, see game/cartel.ts.
    if (armed && sees && level && d > (a.role === 'saltguard' ? 0 : 4) && d < maxRange && a.hold <= 0 && !raiding) {
      a.hold = (gun?.auto ? 0.42 : gun && gun.pause > 0.8 ? 1.8 : 1.25) + Math.random() * (gun?.auto ? 0.45 : 0.9); a.swing = 2; g.sfx('shot', 0.6, a);
      if (!cop) attacked(g, a, true);
      const onTarget = Math.random() < (g.driving ? 0.2 : 0.42) - d * 0.007 + (a.aim ?? 0);
      const shotDmg = activeGunId === 'rifle' ? 16 : activeGunId === 'magnum' ? 12 : activeGunId === 'carbine' ? 8 : activeGunId === 'shotgun' ? (d < 11 ? 11 : 6) : gun?.auto ? 5 : cop ? 9 : 7;
      fireAtPlayer(g, a, activeGunId, onTarget, shotDmg);
    }
    // Near enough to touch, with no wall or window between. An officer can also pull somebody out of a car that has stopped.
    const car = g.driving, slow = !!car && cop && g.wanted < 3 && Math.hypot(car.vx, car.vz) < 2;
    const meleeSpec = a.arms && !shoots(a) ? WEAPONS[a.arms] : null;
    if (d < (slow ? 2.7 : meleeSpec ? Math.max(1.9, meleeSpec.reach) : 1.7) && level && !raiding && (!car || slow) && g.walls.clear(a.x, a.z, p.x, p.z, a.y) && g.walls.clear(a.x, a.z, p.x, p.z, a.y, 'gate')) {
      a.yaw = Math.atan2(-(p.x - a.x), -(p.z - a.z)); a.via = null;
      if (cop && g.wanted < 3) { g.cuff(dt); return false; }
      if (a.hold <= 0) { a.hold = meleeSpec ? Math.max(0.55, meleeSpec.pause * 1.45) : 0.9; a.swing = 2; a.windup = WINDUP; g.sfx('punch', 0.7, a); if (!cop) attacked(g, a, false); }
      return false;
    }
    if (raiding) { const q = lotPoint(g.city.lots[lotOf(a.lot)], -0.5); return dist2(a.x, a.z, q.x, q.z) < 2 ? false : this.chase(a, q.x, q.z, 4.2, dt); }
    if (!cop) return this.seek(a, p, 4.2 * (a.pace ?? 1), dt);
    // Go to where the player was last seen, then look around there until somebody finds them again.
    if (!k.cleared) { a.hunt = null; const q = sure ? null : this.shutOut(k); if (q) Object.assign(k, q); }
    if (!sure && !k.cleared && Math.abs(a.y - k.y) < 1.6 && dist2(a.x, a.z, k.x, k.z) < 6 && g.walls.clear(a.x, a.z, k.x, k.z, a.y)) k.cleared = true;
    if (k.cleared && !a.stairs) {
      if (a.hunt && dist2(a.x, a.z, a.hunt.x, a.hunt.z) < 1.5 && Math.abs(a.y - a.hunt.y) < 1.6) { if (a.hunt.t > 0.9) a.hunt.t = 0.9; a.yaw += dt * 2.6; }
      if (!a.hunt || (a.hunt.t -= dt) <= 0) { a.hunt = this.lookAround(); a.via = null; } else if (a.hunt.t <= 0.9) return false;
    }
    // Two officers never stand in the same spot.
    for (const b of this.list) if (b !== a && b.kind === 'cop' && b.mode === 'fight' && !a.stairs && Math.abs(b.y - a.y) < 1) { const q = dist2(a.x, a.z, b.x, b.z); if (q < 0.5 && q > 1e-6) { const w = (dt * 1.5) / Math.sqrt(q); a.x += (a.x - b.x) * w; a.z += (a.z - b.z) * w; } }
    return this.seek(a, a.hunt ?? k, a.hunt ? 3.6 : 4.9, dt);
  }
}
