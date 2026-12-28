import { outOfTown } from '../world/country';
import { pickRadio, type AudioState, type Loop, type Sfx, type Source, type Surface } from '../audio';
import { CURB, ROAD_HALF, blockAt, lotFrame, shopCentre, shopDepth, streetShop, type BizKind, type DistrictKind, type Lot, type Strip } from '../world/city';
import { openAt } from '../sim/burglary';
import { DECK } from '../world/landings';
import { cellarClub, planOf, type RoomKind } from '../world/interior';
import { TRAIN, trainAt } from '../world/train';
import { Ears, type At, type Path, type Point } from './acoustics';
import type { Actor } from './actors';
import { SPECS } from './carPhysics';
import type { Game } from './game';
import { sceneSounds } from './blockScene';
import { lifeSounds } from './life';
import { machineHums, type Emitter } from './hums';
import { gradeOf, hurtIn } from '../sim/repairs';
import { spotOf, type FaultKind } from '../world/damage';
import { surfaceAt } from './ground';
import { steamSounds } from './steam';
import { grade } from '../sim/tune';
import { weatherNow } from '../sim/weather';

/**
 * What there is to hear in the city at any moment. Everything that sounds is a point with a loudness. The loudest few
 * at the player's ears are played, and the rest cost nothing. How each gets there is worked out in acoustics.ts.
 */
/** Most things that sound at once, and how many ways through the city are worked out each time, twenty times a second. */
const LOUDEST = 14, TRACES = 5;
/** What each grade of a car's sound system puts out into the street. */
const SPEAKERS = [{ level: 0.16, ref: 4, reach: 40 }, { level: 0.3, ref: 7, reach: 90 }, { level: 0.42, ref: 11, reach: 150 }];
/** Fainter than this and nobody would miss it. */
const FAINT = 0.0009;

interface Tone { loop: Loop; level: number; rate?: number; reach?: number; /** 'open' only during opening hours. */ when?: 'open' | 'night' | 'day' | 'evening' | 'club' }
/** What shops sound like. */
const SHOPS: Partial<Record<BizKind, Tone[]>> = {
  corner: [{ loop: 'fridge', level: 0.06 }, { loop: 'tube', level: 0.012 }], diner: [{ loop: 'murmur', level: 0.17, when: 'open' }, { loop: 'fridge', level: 0.05 }, { loop: 'radio5', level: 0.055, when: 'open' }],
  bar: [{ loop: 'murmur', level: 0.24, reach: 26, when: 'open' }, { loop: 'radio0', level: 0.18, reach: 30, when: 'open' }], laundry: [{ loop: 'washer', level: 0.13, reach: 20 }, { loop: 'tube', level: 0.012 }],
  garage: [{ loop: 'radio5', level: 0.07, rate: 1, when: 'open' }, { loop: 'filter', level: 0.05, rate: 1.4, when: 'open' }], chop: [{ loop: 'radio4', level: 0.07, when: 'open' }], barber: [{ loop: 'radio3', level: 0.06, when: 'open' }],
  video: [{ loop: 'tv', level: 0.06, when: 'open' }, { loop: 'tube', level: 0.01 }], phones: [{ loop: 'tv', level: 0.03, when: 'open' }, { loop: 'tube', level: 0.012 }], print: [{ loop: 'printer', level: 0.06, when: 'open' }, { loop: 'tube', level: 0.01 }],
  streetwear: [{ loop: 'radio3', level: 0.075, when: 'open' }], miner: [{ loop: 'fans', level: 0.17, rate: 1.1, reach: 24 }], render: [{ loop: 'fans', level: 0.12, reach: 20 }], clicks: [{ loop: 'fans', level: 0.07, rate: 1.05 }],
  garden: [{ loop: 'filter', level: 0.09, rate: 1.1 }], bank: [{ loop: 'murmur', level: 0.025, when: 'open' }], jewelry: [{ loop: 'radio6', level: 0.04, when: 'open' }, { loop: 'clock', level: 0.02 }], pawn: [{ loop: 'clock', level: 0.03 }], checks: [{ loop: 'tube', level: 0.018 }], home: [{ loop: 'fridge', level: 0.03 }],
  gas: [{ loop: 'fridge', level: 0.07 }, { loop: 'tube', level: 0.014 }], liquor: [{ loop: 'fridge', level: 0.06 }, { loop: 'radio1', level: 0.035, when: 'open' }], gym: [{ loop: 'radio4', level: 0.06, when: 'open' }, { loop: 'fans', level: 0.03 }],
  cycles: [{ loop: 'radio5', level: 0.07, when: 'open' }], tattoo: [{ loop: 'radio4', level: 0.065, when: 'open' }], records: [{ loop: 'radio6', level: 0.13, reach: 22, when: 'open' }], arcade: [{ loop: 'radio4', level: 0.065, when: 'open' }, { loop: 'tv', level: 0.07, reach: 18, when: 'open' }],
  gallery: [{ loop: 'radio6', level: 0.055, when: 'open' }],
};
/** And the other rooms of a building. */
const ROOMS: Partial<Record<RoomKind, Tone[]>> = {
  kitchen: [{ loop: 'fridge', level: 0.04 }], breakroom: [{ loop: 'fridge', level: 0.06 }], boiler: [{ loop: 'boiler', level: 0.12, reach: 22 }], electrical: [{ loop: 'mains', level: 0.07 }], laundry: [{ loop: 'washer', level: 0.11, when: 'day' }],
  corridor: [{ loop: 'tube', level: 0.014 }], stock: [{ loop: 'tube', level: 0.01 }], lobby: [{ loop: 'filter', level: 0.03, rate: 1.2 }], office: [{ loop: 'fans', level: 0.025, rate: 0.9 }, { loop: 'tube', level: 0.008 }], executive: [{ loop: 'clock', level: 0.02 }],
  warehouse: [{ loop: 'tube', level: 0.016 }], vault: [{ loop: 'mains', level: 0.02 }], turbine: [{ loop: 'turbine', level: 0.26, reach: 60 }], clockroom: [{ loop: 'clock', level: 0.2, reach: 25 }],
  rotunda: [{ loop: 'murmur', level: 0.05, when: 'day' }], auditorium: [{ loop: 'tv', level: 0.12, reach: 24 }], foyer: [{ loop: 'murmur', level: 0.05, when: 'day' }], capitolhall: [{ loop: 'murmur', level: 0.05, when: 'day' }], gallery: [{ loop: 'filter', level: 0.02 }], millhall: [{ loop: 'turbine', level: 0.12, reach: 40, when: 'day' }], markethall: [{ loop: 'murmur', level: 0.18, reach: 26, when: 'day' }, { loop: 'fridge', level: 0.05 }], dome: [{ loop: 'clock', level: 0.03 }],
  club: [{ loop: 'club', level: 0.42, reach: 45, when: 'club' }, { loop: 'murmur', level: 0.2, reach: 20, when: 'club' }],
};
/** One home in three has the television on of an evening. */
const NEIGHBOUR: Tone = { loop: 'tv', level: 0.07, when: 'evening' }, HOMES = new Set<RoomKind>(['living', 'studio', 'loft', 'penthouse']);
/** Where water finds its way in, a drop at a time. */
const DAMP = new Set<RoomKind>(['boiler', 'electrical', 'vault', 'stairs', 'lockup']);
/** How much of the city's roar each kind of district has, and what the hour adds: least at four in the morning, most at five in the afternoon. */
const ROAR: Record<DistrictKind, number> = { downtown: 1.25, oldtown: 1, industrial: 0.95, projects: 0.85, rowhouse: 0.65, suburb: 0.4 };
export const bustle = (hour: number) => 0.4 + 0.6 * (0.5 - 0.5 * Math.cos(((hour - 4) / 24) * Math.PI * 2)) + 0.2 * Math.exp(-(((hour - 8) / 1.5) ** 2)) + 0.25 * Math.exp(-(((hour - 17) / 1.8) ** 2));
const on = (w: Tone['when'], hour: number, biz?: BizKind) => !w || (w === 'open' ? !!biz && openAt(biz, hour) : w === 'night' ? hour >= 20 || hour < 4 : w === 'club' ? hour >= 18 || hour < 4 : w === 'day' ? hour >= 8 && hour < 21 : hour >= 17.5 && hour < 23.5);
/** A number from 0 to 1 that always belongs to the same thing. */
const own = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const nearest = (s: Strip, p: Point): Point => ({ x: Math.max(s.x0, Math.min(s.x1, p.x)), y: -1, z: Math.max(s.z0, Math.min(s.z1, p.z)) });

type Play = (n: Sfx, volume: number, surface: Surface | undefined, at: At & { up?: number }) => void;
type Part = Required<Pick<AudioState, 'sources' | 'air' | 'outside' | 'space' | 'yaw'>>;

export class Ambience {
  readonly ears: Ears;
  /** For performance checks: how many points were weighed, and the ways worked out so far. */
  stats = { points: 0, traces: 0 };
  private still: Emitter[] = []; private paths = new Map<string, { path: Path; at: number }>();
  private clock = 0; private slow = 0; private fast = 0; private gust = 0.5; private toll = { hour: -1, left: 0, wait: 0 }; private damp = 6;
  private feet = new WeakMap<Actor, { x: number; z: number; gone: number }>(); private out: Part;
  /** The tones a lot's clubs in the cellar make, worked out once. */ private cellars = new Map<number, Point | null>();
  constructor(private g: Game, private play: Play) { this.ears = new Ears(g); this.out = { sources: [], air: {}, outside: this.ears.outside, space: this.ears.space, yaw: 0 }; }

  /** Once a frame. `ear` is where the player listens from and fx, fz the way they look. */
  update(dt: number, ear: Point, fx: number, fz: number, night: number): Part {
    const { ears, g } = this; this.clock += dt; ears.place(ear, fx, fz, dt); this.steps(); this.bells(dt); this.drops(dt);
    if ((this.fast -= dt) > 0) return this.out; this.fast = 0.05;
    if ((this.slow -= 0.05) <= 0) { this.slow = 0.25; this.still = []; this.city(night); this.rooms(); machineHums(g, ears, this.still); lifeSounds(g, ears, this.still); sceneSounds(g, ears, this.still); steamSounds(g.city, ears, this.still); }
    const list = [...this.still]; this.traffic(list); this.train(list); this.stats.points = list.length;
    this.out = { sources: this.loudest(list), air: this.air(night), outside: ears.outside, space: ears.space, yaw: Math.atan2(-fx, -fz) }; return this.out;
  }
  /** What a single sound at a point is like from here. */
  hear(at: At & { up?: number }, carry: { ref: number; reach: number }) { const e = this.ears; return e.hear({ x: at.x, y: at.y === undefined ? e.y : at.y + (at.up ?? 1.2), z: at.z }, carry.ref, carry.reach); }

  /** Picks the loudest, and works out again how the ones whose answer is oldest get here. */
  private loudest(list: Emitter[]): Source[] {
    const { ears, paths, clock } = this, known: { e: Emitter; guess: number; age: number }[] = [];
    for (const e of list) {
      const d = Math.hypot(e.x - ears.x, e.y - ears.y, e.z - ears.z); if (d > e.reach) continue;
      const p = paths.get(e.id), guess = (e.level * e.ref) / Math.max(e.ref, d) * (p ? 10 ** (-p.path.db / 20) : 1); if (e.level * e.ref / Math.max(e.ref, d) > FAINT) known.push({ e, guess, age: p ? clock - p.at : 99 });
    }
    // New things first, then the longest unchecked. A quiet thing behind a wall is still looked at now and then, in case a door opens.
    for (const { e } of known.filter(k => k.age > 0.2).sort((a, b) => b.age * (b.guess + 0.004) - a.age * (a.guess + 0.004)).slice(0, TRACES)) { paths.set(e.id, { path: ears.trace(e), at: clock }); this.stats.traces++; }
    if (paths.size > 200) for (const [id, p] of paths) if (clock - p.at > 20) paths.delete(id);
    const out: { s: Source; loud: number }[] = [];
    for (const { e } of known) {
      const p = paths.get(e.id); if (!p) continue;
      const long = p.path.via ? p.path.long : Math.hypot(e.x - ears.x, e.y - ears.y, e.z - ears.z), heard = ears.hear(e, e.ref, e.reach, { ...p.path, long }), loud = e.level * (heard.gain + heard.wet);
      if (loud > FAINT) out.push({ s: { id: e.id, loop: e.loop, level: e.level, rate: e.rate, heard }, loud });
    }
    return out.sort((a, b) => b.loud - a.loud).slice(0, LOUDEST).map(o => o.s);
  }

  /** Sounds with no one place: the roar of the city, wind, and crickets where there is grass. */
  private air(night: number): Part['air'] {
    const { ears, g } = this, { city } = g, b = blockAt(city, ears.x, ears.z), hour = g.sim.state.hour, kind = city.districts[g.corner().district].kind, high = Math.max(0, ears.y - 5);
    // Gusts wander between nothing and a good blow, and it always blows harder up on a roof.
    this.gust = 0.45 + 0.3 * Math.sin(this.clock / 7.3) + 0.2 * Math.sin(this.clock / 3.1 + 1) + 0.12 * Math.sin(this.clock / 1.3);
    const green = b?.kind === 'park' ? 1 : outOfTown(city, ears.x) ? 1.5 : kind === 'suburb' ? 0.9 : kind === 'rowhouse' ? 0.7 : kind === 'downtown' || kind === 'industrial' ? 0.15 : 0.35;
    const wet = weatherNow(g.sim).rain;
    return { rain: wet && 0.03 + 0.11 * wet, city: 0.1 * (outOfTown(city, ears.x) ? 0.1 : ROAR[kind]) * bustle(hour) * (1 + Math.min(0.4, high * 0.02)), wind: (0.012 + Math.min(0.09, high * 0.004) + 0.03 * wet) * (0.4 + this.gust), crickets: night > 0.35 && !wet ? 0.02 * green * Math.min(1, (night - 0.35) * 3) : 0 };
  }

  /** What stands in the street: lamps, neon, vents, trees, the water and the works. */
  private city(night: number) {
    const { g, ears, still } = this, { city } = g, hour = g.sim.state.hour, near = (x: number, z: number, r: number) => Math.abs(x - ears.x) < r && Math.abs(z - ears.z) < r;
    if (night > 0.4 || this.gust > 0) city.props.forEach((p, i) => {
      if (p.kind === 'lamp' ? night > 0.4 && own(i) < 0.4 && near(p.x, p.z, 10) : p.kind === 'tree' && near(p.x, p.z, 20)) still.push(p.kind === 'lamp' ? { id: `p${i}`, loop: 'mains', x: p.x, y: 4.6, z: p.z, level: 0.012 + 0.012 * own(i + 7), ref: 2, reach: 12, rate: 1 } : { id: `p${i}`, loop: 'leaves', x: p.x, y: 3.5 * p.s, z: p.z, level: 0.028 * p.s * (0.15 + this.gust), ref: 3, reach: 22, rate: 0.9 + 0.2 * own(i) });
    });
    for (const l of city.lots) {
      if (l.x0 > ears.x + 34 || l.x1 < ears.x - 34 || l.z0 > ears.z + 34 || l.z1 < ears.z - 34) continue;
      const f = lotFrame(l), at = (u: number, v: number, y: number): Point => { const [x, z] = f.at(u, v); return { x, y, z }; };
      // One building in four has an air conditioner on its front.
      if (own(l.id) < 0.25 && l.floors > 1 && !hurtIn(g.sim, l.id)?.some(w => w.kind === 'fuses' && w.quality === undefined)) still.push({ id: `v${l.id}`, loop: 'filter', ...at(f.w * (0.2 + 0.6 * own(l.id + 5)), -0.6, 4.4), level: 0.07, rate: 1.1 + 0.4 * own(l.id + 9), ref: 2, reach: 24 });
      if (streetShop(l)) {
        this.tones(`s${l.id}`, SHOPS[l.biz!] ?? [], at(shopCentre(l), shopDepth(l) * 0.6, CURB + 1.7), hour, l);
        if (night > 0.4 && (l.biz === 'bar' || l.biz === 'diner' || l.biz === 'video') && openAt(l.biz, hour)) still.push({ id: `n${l.id}`, loop: 'tube', ...at(shopCentre(l), -0.4, 3), level: 0.02, ref: 1.6, reach: 14, rate: 0.95 + 0.1 * own(l.id) });
      }
      const club = this.cellar(l); if (club && g.sim.bizAt(cellarClub(l.id))?.faction !== 0) this.tones(`c${l.id}`, ROOMS.club!, club, hour, l);
    }
    // The water's edge, wherever it is closest.
    let edge: Point | null = null, far = 45; const out = outOfTown(city, ears.x); const see = (s: Strip) => { const q = nearest(s, ears), d = Math.hypot(q.x - ears.x, q.z - ears.z); if (d < far) { far = d; edge = q; } };
    city.water.forEach(see); const X0 = city.roadX[0] - ROAD_HALF, X1 = city.roadX[city.roadX.length - 1] + ROAD_HALF, Z0 = city.roadZ[0] - ROAD_HALF, Z1 = city.roadZ[city.roadZ.length - 1] + ROAD_HALF;
    if (out) { const c = city.country!, x = c.lake.map(p => p[0]), z = c.lake.map(p => p[1]); see({ x0: Math.min(...x) + 6, x1: Math.max(...x) - 6, z0: Math.min(...z) + 6, z1: Math.max(...z) - 6 }); } else {
    if (city.dock.side === 0 || !city.ringed) see({ x0: X0, x1: X1, z0: Z0 - 200, z1: Z0 }); if (city.dock.side === 1 || !city.ringed) see({ x0: X0, x1: X1, z0: Z1, z1: Z1 + 200 }); if (city.dock.side === 2 || !city.ringed) see({ x0: X0 - 200, x1: X0, z0: Z0, z1: Z1 }); if (city.dock.side === 3 || !city.ringed) see({ x0: X1, x1: X1 + 200, z0: Z0, z1: Z1 });
    }
    if (edge) still.push({ id: 'water', loop: 'water', ...(edge as Point), y: Math.min(0.5, ears.y), level: 0.1, ref: 5, reach: 45 });
    for (const m of city.landmarks) if (m.kind === 'powerplant' || m.kind === 'gasholder') still.push({ id: `m${m.block}`, loop: m.kind === 'gasholder' ? 'filter' : 'turbine', x: m.x, y: m.y + 5, z: m.z, level: m.kind === 'gasholder' ? 0.08 : 0.12, rate: m.kind === 'gasholder' ? 0.8 : 1, ref: 10, reach: 90 });
  }
  private cellar(l: Lot): Point | null {
    let p = this.cellars.get(l.id); if (p !== undefined) return p;
    const level = planOf(this.g.city, l.id).levels.find(v => v.rooms.some(q => q.kind === 'club')), r = level?.rooms.find(q => q.kind === 'club'); p = null;
    if (r) { const [x, z] = lotFrame(l).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); p = { x, y: level!.y + 1.7, z }; }
    this.cellars.set(l.id, p); return p;
  }
  private tones(id: string, list: Tone[], p: Point, hour: number, l: Lot) {
    const b = l.biz ? this.g.sim.bizAt(l.id) : null, dead = !!b && this.g.sim.offline(b), s = this.g.sim.state;
    // The player's own places are stripped bare, and sound of what is put in them.
    if (b?.status === 'owned') return;
    list.forEach((t, i) => {
      if (on(t.when, hour, l.biz ?? undefined) && !(dead && t.when === 'open')) {
        const loop = t.loop.startsWith('radio') ? pickRadio(s.seed, l.id * 13 + i, s.day, hour) : t.loop;
        this.still.push({ id: `${id}:${i}`, loop, ...p, level: t.level, rate: t.rate, ref: 2.2, reach: t.reach ?? 16 });
      }
    });
  }
  /** The rooms of buildings that are loaded, apart from shops and clubs, which are heard from the street as well. */
  private rooms() {
    const { ears, g } = this, hour = g.sim.state.hour;
    for (const a of g.interiors.active.values()) for (const n of a.floors.keys()) {
      const level = a.plan.levels.find(v => v.n === n), l = a.plan.lot, f = lotFrame(l); if (!level || Math.abs(level.y + 1.6 - ears.y) > 4.5) continue;
      // What is broken makes no noise until it is put right: with the fuses blown nothing electric runs, and a dead boiler is cold.
      const hurt = hurtIn(g.sim, l.id), dead = (kind: FaultKind) => !!hurt?.some(w => w.kind === kind && w.quality === undefined), unpowered = dead('fuses'), cold = dead('boiler');
      for (const w of hurt ?? []) if ((w.kind === 'boiler' && w.quality !== undefined && gradeOf(w.quality) === 'bad') || (w.kind === 'vent' && w.quality !== undefined && !unpowered)) {
        const s = spotOf(g.city, l.id, w.area, w.kind); if (!s || s.level !== n) continue;
        const [x, z] = f.at(s.u + s.du * 0.3, s.v + s.dv * 0.3);
        // A taped joint hisses. A roof vent that stands again turns in the wind.
        this.still.push(w.kind === 'vent' ? { id: `hv${l.id}`, loop: 'filter', x, y: level.y + 0.8, z, level: 0.04, rate: 0.75, ref: 1.6, reach: 14 } : { id: `hb${l.id}`, loop: 'hiss', x, y: level.y + 1.4, z, level: 0.02, rate: 1.2, ref: 1.2, reach: 10 });
      }
      level.rooms.forEach((r, i) => {
        const shop = r.kind === 'shop'; if (r.kind === 'club' || (shop && streetShop(l)) || unpowered || (cold && r.kind === 'boiler')) return;
        const list = shop ? SHOPS[l.biz!] : HOMES.has(r.kind) && own(r.place) < 0.33 && g.sim.bizAt(r.place)?.faction !== 0 ? [NEIGHBOUR] : ROOMS[r.kind]; if (!list) return;
        const [x, z] = f.at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); if (Math.hypot(x - ears.x, z - ears.z) < 30) this.tones(`r${l.id}:${n}:${i}`, list, { x, y: level.y + 1.7, z }, hour, l);
      });
    }
  }

  /** The car whose speakers were heard last. */
  private playing: object | null = null;
  /**
   * Music from parked cars, one car at a time: whichever carries best to here, and it stays that one until another is
   * clearly louder, so two songs are never heard over each other. The player's own radio drowns them all.
   */
  private speakers(list: Emitter[]) {
    const { ears, g } = this, mine = g.driving ?? g.riding; if (mine && g.radio) { this.playing = null; return; }
    let best: (typeof g.traffic.cars)[number] | null = null, most = 0;
    for (const c of g.traffic.cars) {
      const up = c.loud && c !== mine && !c.harm.burnt ? grade(c.tune, 'sound') : 0; if (!up) continue;
      // Speakers carry further the bigger they are.
      const s = SPEAKERS[up - 1], d = Math.hypot(c.x - ears.x, c.z - ears.z); if (d > s.reach) continue;
      const loud = ((s.level * s.ref) / Math.max(s.ref, d)) * (c === this.playing ? 1.3 : 1); if (loud > most) { best = c; most = loud; }
    }
    this.playing = best; if (best) list.push({ id: 'speakers', loop: `radio${best.loud! - 1}` as Emitter['loop'], x: best.x, y: 1, z: best.z, ...SPEAKERS[grade(best.tune, 'sound') - 1] });
  }

  /** Cars going by, higher as they come and lower as they go. */
  private traffic(list: Emitter[]) {
    const { ears, g } = this, mine = g.driving;
    this.speakers(list);
    for (const c of g.traffic.cars) {
      if (SPECS[c.kind].pedal) continue;
      if (c === mine || c.mode === 'parked' || c.harm.burnt) continue;
      const dx = c.x - ears.x, dz = c.z - ears.z, d = Math.hypot(dx, dz); if (d > 60) continue;
      const v = Math.hypot(c.vx, c.vz), away = ((c.vx - (mine?.vx ?? 0)) * dx + (c.vz - (mine?.vz ?? 0)) * dz) / (d || 1);
      list.push({ id: `t${g.traffic.cars.indexOf(c)}`, loop: 'traffic', x: c.x, y: 0.7, z: c.z, level: 0.03 + 0.13 * Math.min(1, v / 13), ref: 4, reach: 60, rate: ((0.62 + 0.4 * Math.min(1.5, v / 13)) * 343 / (343 + away)) / (SPECS[c.kind].mass > 1.4 ? 1.3 : 1) });
    }
  }
  /** The elevated train is 50 metres of noise, so it is heard from whichever part of it is closest. */
  private train(list: Emitter[]) {
    const { ears, g } = this, r = g.city.rail, now = performance.now() / 1000, q = trainAt(g.city, now), jump = (trainAt(g.city, now + 0.1) - q) / 0.1, /** It turns round out of sight, all at once. */ v = Math.abs(jump) < 20 ? jump : 0, half = (TRAIN.cars * TRAIN.long) / 2;
    const along = r.axis === 'z' ? ears.z : ears.x, at = Math.max(q - half, Math.min(q + half, along)), p = r.axis === 'z' ? { x: r.at, z: at } : { x: at, z: r.at }, d = Math.hypot(p.x - ears.x, p.z - ears.z), away = d > 1 && at !== along ? (v * (at - along)) / d : 0;
    if (d < 150) list.push({ id: 'train', loop: 'train', ...p, y: DECK + 1, level: 0.05 + 0.3 * Math.min(1, Math.abs(v) / 15), ref: 9, reach: 150, rate: (0.55 + 0.45 * Math.min(1, Math.abs(v) / 15)) * 343 / (343 + Math.max(-20, Math.min(20, away))) });
  }

  /** Other people's footsteps, one for every stride. */
  private steps() {
    const { g, ears } = this;
    for (const a of g.crowd.list) {
      if (a.mode === 'down' || Math.abs(a.x - ears.x) > 15 || Math.abs(a.z - ears.z) > 15 || Math.abs(a.y + 1.5 - ears.y) > 4.5) continue;
      const f = this.feet.get(a); if (!f) { this.feet.set(a, { x: a.x, z: a.z, gone: own(a.look) * 0.7 }); continue; }
      const d = Math.hypot(a.x - f.x, a.z - f.z); f.x = a.x; f.z = a.z; if (d > 1) continue; f.gone += d;
      const run = a.mode === 'fight' || a.mode === 'flee', stride = run ? 1.15 : 0.72; if (f.gone > stride) { f.gone %= stride; this.play('step', run ? 1.1 : 0.6, surfaceAt(g, a), { x: a.x, y: a.y, z: a.z, up: 0.1 }); }
    }
  }
  /** The clock tower and the cathedral strike the hour. */
  private bells(dt: number) {
    const t = this.toll, h = Math.floor(this.g.sim.state.hour);
    if (h !== t.hour) { if (t.hour >= 0 && (h - t.hour + 24) % 24 === 1) { t.left = h % 12 || 12; t.wait = 0; } else t.left = 0; t.hour = h; }
    if (!t.left || (t.wait -= dt) > 0) return; t.left--; t.wait = 2.4;
    for (const m of this.g.city.landmarks) if (m.kind === 'clocktower' || m.kind === 'church') this.play('bell', 1, undefined, { x: m.x, y: m.y + 22, z: m.z });
  }
  private drops(dt: number) {
    const r = this.ears.room; if (!r || !DAMP.has(r.room.kind) || (this.damp -= dt) > 0) return; this.damp = 2 + Math.random() * 7;
    const f = lotFrame(this.g.city.lots[r.lot]), q = r.room, [x, z] = f.at(q.u0 + Math.random() * (q.u1 - q.u0), q.v0 + Math.random() * (q.v1 - q.v0)); this.play('drip', 0.5 + Math.random() * 0.5, undefined, { x, z, y: this.ears.y - 1.6, up: 0.1 });
  }
}
