import { money } from '../core/money';
import { Rng, clamp, hashSeed } from '../core/rng';
import { WALL, lotFrame, lotOf, streetShop, within } from '../world/city';
import { shopDoor } from '../world/fixtures';
import { placeLevel, placeY, planOf, type Level, type Room } from '../world/interior';
import { openAt } from './burglary';
import { cornerOf } from './corners';
import { learn, memberOf, away } from './crew';
import { FURN } from './data';
import type { Feature } from './features';
import { inPlace } from './lease';
import { watching } from './pressure';
import { onRoad } from './routes';
import { onClock, working } from './schedule';
import type { Biz, Furn, Person, Result, Sim } from './sim';

/**
 * Dirt and cleaning for places the player owns or rents. Each place keeps one dirt level from 0 (spotless) to 100 (filthy).
 * Running machines, foot traffic (customers, workers, visitors) and waste add to it at different rates; an empty, idle place
 * barely changes. High dirt draws pests (see pests.ts) and costs a filthy shop a few customers without touching production.
 * Cleaning is simple: buy a cheap broom or mop and clear dirty spots, or tell a crew member to keep a place clean.
 */
export type CleanTool = 'broom' | 'mop';
export interface Dirt {
  /** Dirt level 0..100 for each owned or rented place. Missing means 0 (clean). */
  level: Record<number, number>;
  /** A clean-up under way in each place: how filthy it was when it began, and what has been wiped off since. */
  jobs?: Record<number, Job>;
  /** Owned/rented places where pests have arrived and remain until sprayed (even if mopped). */
  infested: Record<number, true>;
  /** Cheap cleaning tool owned by the player, or null. */
  tool: CleanTool | null;
  /** Crew member id -> place they are told to keep clean (must match their current post). */
  cleaners: Record<number, number>;
  /** Hours each crew member has spent cleaning, which makes them faster and more thorough. */
  exp: Record<number, number>;
  /** Whether dirt or cleaning has mattered to the player yet (controls Empire section visibility). */
  seen: boolean;
}

export const CLEAN_TOOLS: Record<CleanTool, { name: string; price: number; note: string }> = {
  broom: { name: 'Broom', price: 10, note: 'Sweeps dirt away where the head passes' },
  mop: { name: 'Mop', price: 18, note: 'A wider head than a broom, so each pass clears more' },
};

/** Machines that spill soil, soot, oil, or scraps as they run. */
const MESSY_MACHINES = new Set<Furn['kind']>(['planter', 'oven', 'mashbarrel', 'still', 'kiln', 'kneader', 'lift', 'bikejig', 'crucible', 'cutting', 'strip']);

export const DIRT = {
  /** Tiny dust settling in an empty, idle place, per hour (~0.24/day). */
  idle: 0.01,
  /** Running machines per hour: regular recipe, messy recipe, and always-on rigs/nodes. */
  machine: 0.07,
  messy: 0.09,
  runs: 0.04,
  /** Foot traffic per hour: shop customers (scaled by footfall while open), working crew, and venue visitors. */
  customers: 0.36,
  worker: 0.08,
  visitor: 0.06,
  visitorCap: 0.8,
  /** The shared parts of an apartment building: what each let flat adds to the halls and the basement per hour, and floodwater. */
  tenant: 0.04, trash: 0.015, sodden: 0.15,
  /** How filthy a run-down building comes, and what the morning round of the superintendent is worth, in hours. */
  rundown: { [-101]: 85, [-102]: 92 } as Record<number, number>, round: 2,
  /** Waste per hour: uncollected finished batches, moldy/damaged plants, and loose crates on the floor. */
  uncollected: 0.08,
  mold: 0.25,
  crate: 0.02,
  crateCap: 0.16,
  /** Dirt level at which pests move into an unsprayed player place. */
  pestAt: 70,
  /** Filthy shop customer penalty: starts above `filthy`, up to `customerLoss` (15%) at 100. */
  filthy: 60,
  customerLoss: 0.15,
  /** Dirt level below which a scrubbed room snaps to spotless. */
  snapClean: 10,
  /** Dirt thresholds for dust haze in the air and warnings. */
  dustFrom: 15,
  warnAt: 50,
  /** Crew cleaning: base dirt/hr, extra per crew level, extra per hour cleaned (capped), and residual floor for green crew. */
  crewBase: 7,
  crewPerLevel: 2.5,
  crewPerExp: 0.35,
  crewExpCap: 10,
  crewGreenFloor: 12,
  /** Shops that sell brooms and mops. */
  shops: ['corner', 'garden'] as readonly string[],
};

/**
 * While somebody is wiping a place down its grime stays laid out as it was at `from`, so that what is left does not move
 * about. `cells` holds a bit for every wiped square of every patch, and `all` how many squares there were to begin with.
 */
export interface Job { from: number; all: number; cells: Record<string, number>; /** The least dirty it has been, to tell when it builds up again. */ low: number }
/** Each patch is wiped a square at a time, this many to a side. */
export const GRID = 5, FULL = (1 << (GRID * GRID)) - 1;
/** How wide a swathe each tool clears, in metres from where it touches. */
export const REACH: Record<CleanTool, number> = { broom: 0.23, mop: 0.31 };
/** A patch with this many of its squares wiped comes away whole, so nobody hunts for slivers. */
const NEARLY = 0.8;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const dirtOf = (sim: Sim): Dirt => sim.state.x.dirt;

/**
 * The shared parts of the player's apartment building keep dirt of their own: the halls, and the basement. Only a building
 * bought with damage in it has them.
 */
export const HALLS = -101, CELLAR = -102;
const building = (sim: Sim) => { const L = sim.state.x?.landlord; return L && L.building >= 0 && L.wrecked ? L : null; };
export const sharedPlaces = (sim: Sim): number[] => (building(sim) ? [HALLS, CELLAR] : []);
/** Whether the shared rooms of this building show the player's dirt, which can be cleaned off, in place of the wear it came with. */
export const swept = (sim: Sim, lot: number): boolean => building(sim)?.building === lot;
/** The dirt place a room on this floor belongs to: its own, or one of the shared ones. */
export function placeAt(sim: Sim, lot: number, floor: number, roomPlace: number): number {
  if (roomPlace >= 0 || building(sim)?.building !== lot || floor >= sim.city.lots[lot].floors) return roomPlace;
  return floor < 0 ? CELLAR : HALLS;
}
/** Everything that gathers dirt. */
const tracked = (sim: Sim): number[] => [...dirtPlaces(sim).map(b => b.lot), ...sharedPlaces(sim)];

/** Whether this place is owned or rented by the player and tracks its own dirt level. */
export const isDirtPlace = (sim: Sim, place: number): boolean => {
  if (place < 0) return sharedPlaces(sim).includes(place);
  const b = sim.bizAt(place);
  return !!b && b.faction === 0 && b.status === 'owned';
};

/** Every place the player owns or rents. */
export const dirtPlaces = (sim: Sim): Biz[] => sim.state.biz.filter(b => b.faction === 0 && b.status === 'owned');

/** Current dirt level of a place, 0 to 100. Clean (0) when absent or not tracked. */
export const dirtAt = (sim: Sim, place: number): number => (isDirtPlace(sim, place) ? clamp(dirtOf(sim)?.level[place] ?? 0, 0, 100) : 0);

/** Whether pest spray is currently keeping pests out of this place. */
const sprayed = (sim: Sim, place: number): boolean => sim.state.day < (sim.state.x.pests?.clear[place] ?? 0);

/** Whether pests have moved into this player-owned/rented place and have not yet been sprayed out. */
export const isInfested = (sim: Sim, place: number): boolean =>
  isDirtPlace(sim, place) && !!dirtOf(sim)?.infested?.[place];

/** Latches an active infestation once dirt reaches DIRT.pestAt while unsprayed. */
function latchPests(sim: Sim, place: number, level = dirtAt(sim, place)) {
  if (level >= DIRT.pestAt && isDirtPlace(sim, place) && !sprayed(sim, place)) {
    (dirtOf(sim).infested ??= {})[place] = true;
  }
}

/** Clears a latched infestation when a place is sprayed or vacated. */
export function clearInfested(sim: Sim, place: number) {
  const inf = dirtOf(sim)?.infested;
  if (inf) delete inf[place];
}

/**
 * Whether an unsprayed player-owned or rented place currently has pests.
 * A clean place never gets them. Once dirt passes DIRT.pestAt, pests arrive and stay until sprayed
 * (even if the place is then mopped). After spray wears off, they return only if it is still dirty.
 */
export const hasDirtPests = (sim: Sim, place: number): boolean =>
  isDirtPlace(sim, place) && !sprayed(sim, place) && (isInfested(sim, place) || dirtAt(sim, place) >= DIRT.pestAt);

/** Sets dirt directly (0..100), keeping any clean-up under way and latched pest state consistent. */
export function setDirt(sim: Sim, place: number, value: number) {
  const D = dirtOf(sim), was = D.level[place] ?? 0, v = clamp(value, 0, 100);
  latchPests(sim, place, was);
  if (v <= 0) spotlessNow(D, place);
  else {
    D.level[place] = v;
    if (v > was + 15) delete D.jobs?.[place];
    if (v >= 20) D.seen = true;
  }
  latchPests(sim, place, v);
}

function spotlessNow(D: Dirt, place: number) {
  delete D.level[place];
  delete D.jobs?.[place];
}

/** Human-readable dirt word for UI and status lines. */
export function dirtWord(level: number): string {
  if (level < 15) return 'Clean';
  if (level < 35) return 'Dusty';
  if (level < 60) return 'Dirty';
  if (level < 80) return 'Grimy';
  return 'Filthy';
}

/** How thick the dust in the air is from dirt alone (0 to 0.85), fading in smoothly as dirt rises. */
export const dirtDust = (sim: Sim, place: number): number => {
  const d = dirtAt(sim, place);
  return d <= DIRT.dustFrom ? 0 : Math.min(0.85, ((d - DIRT.dustFrom) / (100 - DIRT.dustFrom)) * 0.85);
};

/**
 * Light effect on shop customers: a filthy owned shop (dirt > 60) loses up to 15% of its footfall.
 * Clean and moderately dirty shops are untouched, and non-player shops are untouched.
 */
export const dirtFootfall = (sim: Sim, lot: number): number => {
  if (!isDirtPlace(sim, lot)) return 1;
  const d = dirtAt(sim, lot);
  if (d <= DIRT.filthy) return 1;
  return 1 - DIRT.customerLoss * ((d - DIRT.filthy) / (100 - DIRT.filthy));
};

/**
 * How many days pest spray holds in a player-owned place: full duration when clean,
 * shorter when still dirty so pests return once spray wears off unless the place is cleaned.
 */
export function sprayHold(sim: Sim, place: number, baseDays: number): number {
  const d = dirtAt(sim, place);
  if (d < DIRT.pestAt) return baseDays + 2;
  if (d < 90) return 4;
  return 3;
}

// ---------- buildup ----------
export interface DirtRates { idle: number; machines: number; traffic: number; waste: number; total: number }

/** Hourly dirt buildup breakdown for a place, based on running machines, foot traffic and waste. */
export function dirtRates(sim: Sim, place: number): DirtRates {
  if (place < 0) {
    const L = building(sim); if (!L || !isDirtPlace(sim, place)) return { idle: 0, machines: 0, traffic: 0, waste: 0, total: 0 };
    // Tenants track it through the halls and leave their trash in the basement. Standing water makes it worse.
    const let_ = Object.values(L.flats).filter(f => f.tenant).length, idle = DIRT.idle;
    const traffic = let_ * (place === HALLS ? DIRT.tenant : DIRT.trash), waste = place === CELLAR && L.faults?.some(f => f.kind === 'flood' && !f.fixed) ? DIRT.sodden : 0;
    return { idle, machines: 0, traffic, waste, total: idle + traffic + waste };
  }
  const b = sim.bizAt(place);
  if (!b || b.faction !== 0 || b.status !== 'owned') return { idle: 0, machines: 0, traffic: 0, waste: 0, total: 0 };
  const s = sim.state, closed = sim.offline(b);

  // Running machines
  let machines = 0;
  let waste = 0;
  for (const f of s.furn) {
    if (f.lot !== place) continue;
    const spec = FURN[f.kind];
    if (!closed) {
      if (f.left > 0 && spec.recipe) machines += MESSY_MACHINES.has(f.kind) ? DIRT.messy : DIRT.machine;
      else if (spec.runs) machines += DIRT.runs;
    }
    if (f.done > 0) waste += f.done * DIRT.uncollected;
    if (f.kind === 'planter' && (f.mold || (f.hurt ?? 0) > 0.15)) waste += DIRT.mold;
  }

  // Loose crates lying on the floor add clutter/waste
  let looseCrates = 0;
  for (const c of s.crates) if (c.on === undefined && inPlace(sim, place, c)) looseCrates++;
  waste += Math.min(DIRT.crateCap, looseCrates * DIRT.crate);

  // Foot traffic: shop customers, workers on shift, and venue visitors (clubs, gambling, pool hall, gaming den, gallery)
  let traffic = 0;
  const kind = sim.kind(b);
  if (!closed && place < 1000 && kind !== 'home' && openAt(kind, s.hour)) {
    // Use base district footfall without dirt's own penalty so buildup doesn't oscillate.
    const d = sim.district(place), baseFoot = clamp(s.wealth[d] * (1 - s.heat[d] / 160), 0.3, 1.8);
    traffic += DIRT.customers * baseFoot;
  }
  for (const p of s.people) {
    if (p.crew && p.crew !== 'idle' && p.post === place && working(sim, p) && cleaningPlace(sim, p) !== place) {
      traffic += DIRT.worker;
    }
  }
  const clubCrowd = s.x.clubs?.halls[place]?.crowd ?? 0;
  const denCrowd = s.x.gambling?.dens[place]?.crowd ?? 0;
  const hallCrowd = s.x.talent?.spots[`hall:${place}`]?.crowd ?? 0;
  const gamingCrowd = s.x.talent?.spots[`den:${place}`]?.crowd ?? 0;
  const galleryGuests = s.x.art?.halls[place]?.open && openAt('gallery', s.hour) ? (s.x.art.halls[place].guests ?? 0) / 10 : 0;
  const visitors = clubCrowd + denCrowd + hallCrowd + gamingCrowd + galleryGuests;
  if (visitors > 0) traffic += Math.min(DIRT.visitorCap, visitors * DIRT.visitor);

  const idle = DIRT.idle;
  return { idle, machines, traffic, waste, total: idle + machines + traffic + waste };
}

// ---------- tools & player cleaning ----------
export const toolOf = (sim: Sim): CleanTool | null => dirtOf(sim).tool;
export const hasTool = (sim: Sim): boolean => dirtOf(sim).tool !== null;

export function buyTool(sim: Sim, kind: CleanTool): Result {
  const D = dirtOf(sim), spec = CLEAN_TOOLS[kind];
  if (D.tool === kind) return no(`You already have a ${spec.name.toLowerCase()}.`);
  if (D.tool === 'mop' && kind === 'broom') return no('You already have a mop, which is quicker than a broom.');
  if (sim.state.dirty < spec.price) return no(`You need ${money(spec.price)} in cash.`);
  sim.state.dirty -= spec.price;
  D.tool = kind;
  D.seen = true;
  sim.bump('paidSupplies', spec.price);
  return ok(`Bought a ${spec.name.toLowerCase()} for ${money(spec.price)}. Press B indoors to take it out, then hold the left button and wipe.`);
}

/** Wipes one whole patch of a place off at a stroke: what a mop does in several passes. */
export function cleanSpot(sim: Sim, place: number, spotId: string): Result {
  if (!isDirtPlace(sim, place)) return no('Not your place to clean.');
  if (!toolOf(sim)) return no('You need a broom or mop. Corner stores and garden supplies sell them.');
  if (dirtAt(sim, place) <= 0) return no('This place is already clean.');
  const patches = patchesOf(sim, place), patch = patches.find(p => p.id === spotId);
  if (!patch || wipedOf(sim, place, spotId) === FULL) return no('Nothing left there.');
  const job = jobOf(sim, place, patches), had = job.cells[spotId] ?? 0;
  job.cells[spotId] = FULL;
  sim.bump('cleanedSpots');
  return ok(lift(sim, place, job, GRID * GRID - ones(had), patches) ? `${sim.lotName(place)} is spotless.` : `Cleaned that spot (${Math.round(dirtAt(sim, place))}% dirty left).`);
}

// ---------- crew cleaning ----------
/** Which place this crew member is told to keep clean (only the place they are posted at), or null. */
export const cleaningPlace = (sim: Sim, p: Person): number | null => {
  if (!p.crew || p.crew === 'idle') return null;
  const place = dirtOf(sim).cleaners[p.id];
  return place !== undefined && place === p.post && isDirtPlace(sim, place) ? place : null;
};

/** Whether a crew member is actually on site at their post and free to clean right now. */
const atPostToClean = (sim: Sim, p: Person): boolean =>
  !away(sim, p) &&
  onClock(sim, p) &&
  !onRoad(sim, p) &&
  cornerOf(sim, p) < 0 &&
  watching(sim, p) < 0 &&
  !sim.state.x.pests.errands[p.id] &&
  !sim.state.x.fronts.errands[p.id] &&
  sim.state.x.flash?.escort !== p.id;

/** The crew members currently told to keep this place clean. */
export const cleanersAt = (sim: Sim, place: number): Person[] =>
  sim.crew().filter(p => cleaningPlace(sim, p) === place);

/** How much dirt this crew member clears per hour on shift. Grows with crew level, Quick hands, and cleaning experience. */
export function cleanRate(sim: Sim, p: Person): number {
  const m = memberOf(sim, p), exp = dirtOf(sim).exp[p.id] ?? 0;
  const quick = 1 + 0.15 * (m.skills.quick ?? 0);
  const expBonus = Math.min(DIRT.crewExpCap, exp * DIRT.crewPerExp);
  return (DIRT.crewBase + (m.level - 1) * DIRT.crewPerLevel + expBonus) * quick;
}

/** Lowest dirt level a crew member can reach: green workers leave a touch of dust, experienced ones get it spotless. */
export function cleanFloor(sim: Sim, p: Person): number {
  const m = memberOf(sim, p), exp = dirtOf(sim).exp[p.id] ?? 0;
  const skill = (m.level - 1) * 3 + exp * 0.6;
  return Math.max(0, Math.round(DIRT.crewGreenFloor - skill));
}

export function setCleaner(sim: Sim, p: Person, place: number | null): Result {
  if (!p.crew) return no(`${p.first} doesn't work for you.`);
  const D = dirtOf(sim);
  if (place === null) {
    delete D.cleaners[p.id];
    return ok(`${p.first} is off cleaning duty.`);
  }
  if (p.crew === 'idle') return no(`${p.first} is on their day off. Post them at a place first.`);
  if (!isDirtPlace(sim, place)) return no('You do not own or rent that place.');
  if (p.post !== place) return no(`${p.first} is posted at ${sim.lotName(p.post)}. Post them at ${sim.lotName(place)} first.`);
  D.cleaners[p.id] = place;
  D.seen = true;
  return ok(`${p.first} will keep ${sim.lotName(place)} clean during their shift.`);
}

/** Removes dirt data when a rented/foreclosed place is vacated. */
export function forgetPlace(sim: Sim, place: number) {
  const D = sim.state.x?.dirt; if (!D) return;
  spotlessNow(D, place);
  if (D.infested) delete D.infested[place];
  for (const id of Object.keys(D.cleaners)) if (D.cleaners[+id] === place) delete D.cleaners[+id];
}

// ---------- feature hooks ----------
/** Hard cap on decals per room so even large rooms stay light to draw. */
export const MAX_DECALS_PER_ROOM = 20;

export interface DirtSpot {
  id: string;
  kind: 'door' | 'machine' | 'floor';
  roomIndex: number;
  /** Center in lot metres and footprint size. */
  u: number; v: number; w: number; d: number;
  /** World coordinates on the floor, for aiming and scrubbing. */
  x: number; y: number; z: number;
  /** Visual strength 0..1 as dirt rises. */
  strength: number;
}

/**
 * Deterministic dirty floor spots for one room of a player-owned or rented place.
 * Places stains near doors and busy machines first, then general floor grime, capped so
 * total decals (including wall grime and webs drawn in src/render/dirt.ts) stay under MAX_DECALS_PER_ROOM.
 */
export function roomDirtSpots(sim: Sim, lotId: number, level: Level, room: Room, roomIndex: number, includeWiped = false): DirtSpot[] {
  const place = placeAt(sim, lotId, level.n, room.place);
  if (!isDirtPlace(sim, place) || room.kind === 'stairs' || room.kind === 'hut') return [];
  if (dirtAt(sim, place) <= 0) return [];
  const dirt = basisOf(sim, place);
  if (dirt < 8) return [];
  const W = room.u1 - room.u0, D = room.v1 - room.v0;
  if (W < 1 || D < 1) return [];

  const l = sim.city.lots[lotId], f = lotFrame(l), y = level.y;
  const intensity = clamp((dirt - 8) / 92, 0, 1);
  const scale = 0.58 + 0.42 * intensity;
  // Reserve room for wall grime and corner webs inside MAX_DECALS_PER_ROOM.
  const floorCap = Math.min(11, Math.max(1, Math.round(1 + intensity * 10)));
  const r = new Rng(hashSeed(`${sim.city.seed}:dirt:${place}:${place < 0 ? `${level.n}:` : ''}${roomIndex}`));
  // The halls run over several floors, so their spots are told apart by floor too.
  const floorKey = place < 0 ? `${level.n}.` : '';
  const midU = (room.u0 + room.u1) / 2, midV = (room.v0 + room.v1) / 2;
  const clampU = (u: number, hw: number) => clamp(u, room.u0 + hw + 0.08, room.u1 - hw - 0.08);
  const clampV = (v: number, hd: number) => clamp(v, room.v0 + hd + 0.08, room.v1 - hd - 0.08);
  const out: DirtSpot[] = [];

  const push = (id: string, kind: DirtSpot['kind'], u: number, v: number, bw: number, bd: number, boost = 0) => {
    if (out.length >= floorCap) return;
    const w = Math.min(W - 0.2, bw * scale), d = Math.min(D - 0.2, bd * scale);
    if (w < 0.35 || d < 0.35) return;
    const cu = clampU(u, w / 2), cv = clampV(v, d / 2);
    if (!within(l, cu, cv, WALL)) return;
    const [x, z] = f.at(cu, cv);
    out.push({ id: floorKey + id, kind, roomIndex, u: cu, v: cv, w, d, x, y, z, strength: clamp(intensity + boost, 0.2, 1) });
  };

  // 1. Stains near doors (foot traffic tracked in).
  if (dirt >= 10) {
    const doors: [number, number][] = [];
    const addDoor = (u: number, v: number) => {
      if (doors.some(([a, b]) => Math.hypot(a - u, b - v) < 0.9)) return;
      doors.push([u, v]);
    };
    if (room.kind === 'shop' && streetShop(l)) addDoor(shopDoor(l).u, room.v0 + 0.7);
    for (const o of level.openings) {
      if (o.along === 'u' && o.u > room.u0 - 0.1 && o.u < room.u1 + 0.1) {
        if (Math.abs(o.v - room.v0) < 0.35) addDoor(o.u, room.v0 + 0.65);
        else if (Math.abs(o.v - room.v1) < 0.35) addDoor(o.u, room.v1 - 0.65);
      } else if (o.along === 'v' && o.v > room.v0 - 0.1 && o.v < room.v1 + 0.1) {
        if (Math.abs(o.u - room.u0) < 0.35) addDoor(room.u0 + 0.65, o.v);
        else if (Math.abs(o.u - room.u1) < 0.35) addDoor(room.u1 - 0.65, o.v);
      }
    }
    doors.slice(0, 3).forEach(([du, dv], i) => {
      push(`door:${roomIndex}:${i}`, 'door', du + r.range(-0.12, 0.12), dv + r.range(-0.12, 0.12), r.range(0.85, 1.2), r.range(0.75, 1.1), 0.15);
    });
  }

  // 2. Stains near busy machines.
  if (dirt >= 12) {
    const machines = sim.state.furn
      .filter(q => q.lot === place && (FURN[q.kind].recipe || FURN[q.kind].runs) && q.u >= room.u0 && q.u <= room.u1 && q.v >= room.v0 && q.v <= room.v1)
      .sort((a, b) => Number(b.left > 0 || b.done > 0 || !!b.mold) - Number(a.left > 0 || a.done > 0 || !!a.mold) || a.id - b.id);
    for (const q of machines.slice(0, 5)) {
      const du = midU - q.u, dv = midV - q.v, len = Math.hypot(du, dv) || 1;
      const spec = FURN[q.kind], reach = Math.max(spec.w, spec.d) * 0.45 + 0.35;
      const busy = q.left > 0 || q.done > 0 || !!q.mold;
      push(`mach:${q.id}`, 'machine', q.u + (du / len) * reach, q.v + (dv / len) * reach, r.range(0.95, 1.35), r.range(0.85, 1.25), busy ? 0.2 : 0.05);
    }
  }

  // 3. General floor grime, fading in as dirt climbs.
  if (dirt >= 20 || out.length === 0) {
    const want = Math.max(out.length === 0 ? 1 : 0, Math.min(5, Math.round(((W * D) / 9) * intensity)));
    for (let i = 0; i < want && out.length < floorCap; i++) {
      const bw = r.range(0.8, 1.45), bd = r.range(0.8, 1.45);
      const u = r.range(room.u0 + 0.4, room.u1 - 0.4), v = r.range(room.v0 + 0.4, room.v1 - 0.4);
      push(`floor:${roomIndex}:${i}`, 'floor', u, v, bw, bd, 0);
    }
  }

  return includeWiped ? out : out.filter(s => wipedOf(sim, place, s.id) !== FULL);
}

/** All currently active dirty floor spots in an owned/rented place, across all its rooms. */
export function dirtSpots(sim: Sim, place: number): DirtSpot[] {
  if (!isDirtPlace(sim, place) || dirtAt(sim, place) <= 0) return [];
  if (place < 0) {
    const id = building(sim)!.building, all: DirtSpot[] = [];
    for (const level of planOf(sim.city, id).levels) level.rooms.forEach((room, i) => { if (room.place < 0 && placeAt(sim, id, level.n, room.place) === place) all.push(...roomDirtSpots(sim, id, level, room, i)); });
    return all;
  }
  const lotId = lotOf(place), plan = planOf(sim.city, lotId), lv = placeLevel(sim.city, place);
  const level = plan.levels.find(k => k.n === lv);
  if (!level) return [];
  const out: DirtSpot[] = [];
  level.rooms.forEach((room, idx) => {
    if (room.place === place) out.push(...roomDirtSpots(sim, lotId, level, room, idx));
  });
  // Ensure y matches placeY consistently.
  const y = placeY(sim.city, place);
  for (const s of out) s.y = y;
  return out;
}

// ---------- what there is to wipe ----------
type V3 = [number, number, number];
/** A sheet of grime on a floor or a wall: a corner, two edges and the way it faces. */
export interface Patch {
  id: string; kind: DirtSpot['kind'] | 'wall' | 'web'; roomIndex: number; /** Which floor. */ level: number; strength: number;
  o: V3; a: V3; b: V3; n: V3;
}
/** How filthy a place was when the clean-up now under way began, or how filthy it is if there is none. */
export const basisOf = (sim: Sim, place: number): number => dirtOf(sim).jobs?.[place]?.from ?? dirtAt(sim, place);
/** The squares of this patch that have been wiped, one bit each. */
export const wipedOf = (sim: Sim, place: number, id: string): number => dirtOf(sim).jobs?.[place]?.cells[id] ?? 0;
const ones = (m: number) => { let n = 0; for (; m; m &= m - 1) n++; return n; };
/** Grime higher than this above the floor is out of a mop's reach, so there is none. */
const HIGHEST = 3.1;

/**
 * Everything to wipe in one room, wiped or not: the stains on the floor, marks up the walls once it is dirty and cobwebs
 * in the corners once it is filthy. All of it follows from the city, the place and how dirty it was, so none of it is saved.
 */
export function roomPatches(sim: Sim, lotId: number, level: Level, room: Room, roomIndex: number): Patch[] {
  const place = placeAt(sim, lotId, level.n, room.place);
  const spots = roomDirtSpots(sim, lotId, level, room, roomIndex, true);
  if (!spots.length) return [];
  const dirt = basisOf(sim, place), intensity = clamp((dirt - 8) / 92, 0, 1);
  const l = sim.city.lots[lotId], f = lotFrame(l), y = level.y;
  const P = (u: number, h: number, v: number): V3 => { const [x, z] = f.at(u, v); return [x, h, z]; };
  const U = (k: number): V3 => [f.rx * k, 0, f.rz * k], V = (k: number): V3 => [f.nx * k, 0, f.nz * k], UP: V3 = [0, 1, 0];
  const out: Patch[] = spots.map((s, i) => ({ id: s.id, kind: s.kind, roomIndex, level: level.n, strength: s.strength, o: P(s.u - s.w / 2, y + 0.028 + i * 0.001, s.v - s.d / 2), a: U(s.w), b: V(s.d), n: UP }));
  const r = new Rng(hashSeed(`${sim.city.seed}:grime:${place}:${level.n}:${roomIndex}`));
  const floorKey = place < 0 ? `${level.n}.` : '';

  if (dirt >= 40) {
    let left = Math.min(6, Math.ceil(((dirt - 40) / 60) * 6));
    // Each wall by where it is, which way along it and which way it faces. A long one has two stretches.
    const walls = [
      { along: 'u', at: room.v1, lo: room.u0, hi: room.u1, face: -1 }, { along: 'v', at: room.u0, lo: room.v0, hi: room.v1, face: 1 },
      { along: 'v', at: room.u1, lo: room.v0, hi: room.v1, face: -1 }, { along: 'u', at: room.v0, lo: room.u0, hi: room.u1, face: 1 },
    ] as const;
    for (const half of [0, 1]) for (let i = 0; i < walls.length && left > 0; i++) {
      const w = walls[i], whole = w.hi - w.lo - 0.6, parts = whole > 3.5 ? 2 : 1, len = whole / parts;
      if (half >= parts || len < 1.2) continue;
      const span = Math.min(1.5, len * 0.75), from = w.lo + 0.3 + half * len + r.range(0, len - span), h = r.range(0.55, 1.25) * (0.7 + 0.3 * intensity), foot = r.range(0.02, 0.5);
      // A stretch with a doorway in it is left alone.
      const doors = level.openings.some(o => o.along === w.along && Math.abs((w.along === 'u' ? o.v : o.u) - w.at) < 0.35 && Math.abs((w.along === 'u' ? o.u : o.v) - (from + span / 2)) < (o.w + span) / 2);
      const at = w.at + w.face * 0.018, ends: [number, number][] = w.along === 'u' ? [[from, at], [from + span, at]] : [[at, from], [at, from + span]];
      if (doors || !ends.every(([u, v]) => within(l, u, v, WALL - 0.02))) continue;
      const edge = w.along === 'u' ? U(span) : V(span), n = w.along === 'u' ? V(w.face) : U(w.face);
      out.push({ id: `${floorKey}wall:${roomIndex}:${i}${half ? 'b' : ''}`, kind: 'wall', roomIndex, level: level.n, strength: clamp(intensity, 0.35, 1), o: P(ends[0][0], y + foot, ends[0][1]), a: edge, b: [0, h, 0], n });
      left--;
    }
  }

  if (dirt >= 65) {
    const W = room.u1 - room.u0, D = room.v1 - room.v0, s = Math.min(0.75, W / 3, D / 3) * (0.7 + 0.3 * ((dirt - 65) / 35));
    const top = Math.min(room.high ?? level.ceil, HIGHEST);
    let left = dirt >= 82 ? 3 : 2;
    for (const [u, v, du, dv, i] of [[room.u0, room.v1, 1, -1, 0], [room.u1, room.v1, -1, -1, 1], [room.u0, room.v0, 1, 1, 2], [room.u1, room.v0, -1, 1, 3]]) {
      if (left <= 0 || !within(l, u + du * s, v + dv * s, WALL)) continue;
      const from = P(u + du * s, y + top - s * 0.6, v), to = P(u, y + top - s * 0.6, v + dv * s), [p, q] = du * dv > 0 ? [from, to] : [to, from];
      const a: V3 = [q[0] - p[0], 0, q[2] - p[2]], [mx, mz] = f.at(u + du * s, v + dv * s), nx = mx - (p[0] + a[0] / 2), nz = mz - (p[2] + a[2] / 2), k = Math.hypot(nx, nz) || 1;
      out.push({ id: `${floorKey}web:${roomIndex}:${i}`, kind: 'web', roomIndex, level: level.n, strength: 1, o: p, a, b: [0, s * 0.58, 0], n: [nx / k, 0, nz / k] });
      left--;
    }
  }
  return out;
}

/** Every patch in a place, over all its rooms and floors. */
export function patchesOf(sim: Sim, place: number): Patch[] {
  if (!isDirtPlace(sim, place) || dirtAt(sim, place) <= 0) return [];
  const id = place < 0 ? building(sim)!.building : lotOf(place), plan = planOf(sim.city, id), out: Patch[] = [];
  for (const level of plan.levels) {
    if (place >= 0 && level.n !== placeLevel(sim.city, place)) continue;
    level.rooms.forEach((room, i) => { if (placeAt(sim, id, level.n, room.place) === place) out.push(...roomPatches(sim, id, level, room, i)); });
  }
  return out;
}

/** Where a point is over a patch: `s` and `t` across it from 0 to 1, and how far in front of it. */
export function onPatch(p: Patch, x: number, y: number, z: number) {
  const dx = x - p.o[0], dy = y - p.o[1], dz = z - p.o[2], w = Math.hypot(...p.a), h = Math.hypot(...p.b);
  return { s: (dx * p.a[0] + dy * p.a[1] + dz * p.a[2]) / (w * w), t: (dx * p.b[0] + dy * p.b[1] + dz * p.b[2]) / (h * h), off: dx * p.n[0] + dy * p.n[1] + dz * p.n[2], w, h };
}

export interface Wipe { /** Squares newly wiped. */ cells: number; /** Patches that came away whole. */ done: Patch[]; spotless: boolean }
function jobOf(sim: Sim, place: number, patches: Patch[]): Job {
  const jobs = (dirtOf(sim).jobs ??= {});
  return (jobs[place] ??= { from: dirtAt(sim, place), all: Math.max(1, patches.length) * GRID * GRID, cells: {}, low: dirtAt(sim, place) });
}
/** Takes off the dirt that so many wiped squares were worth, and finishes the place when nothing is left. */
function lift(sim: Sim, place: number, job: Job, cells: number, patches: Patch[]): boolean {
  const D = dirtOf(sim), was = dirtAt(sim, place);
  // Mopping clears dirt, not pests that have already moved in: those still need spray.
  latchPests(sim, place, was);
  let next = Math.max(0, was - (job.from * cells) / job.all);
  if (next < DIRT.snapClean || patches.every(p => job.cells[p.id] === FULL)) next = 0;
  D.seen = true;
  if (next <= 0) { spotlessNow(D, place); sim.bump('cleanedPlaces'); return true; }
  D.level[place] = next;
  job.low = Math.min(job.low, next);
  return false;
}

/**
 * The head of a mop or broom passing over a place at (x, y, z). Whatever lies under it comes away, and the dirt level
 * drops with it. `room` limits it to the patches of one room, so nothing is wiped through a wall.
 */
export function wipe(sim: Sim, place: number, x: number, y: number, z: number, radius: number, patches = patchesOf(sim, place), only?: (p: Patch) => boolean): Wipe {
  const none: Wipe = { cells: 0, done: [], spotless: false };
  if (!isDirtPlace(sim, place) || !toolOf(sim) || dirtAt(sim, place) <= 0) return none;
  let cells = 0;
  const done: Patch[] = [];
  let job = dirtOf(sim).jobs?.[place];
  for (const p of patches) {
    if (only && !only(p)) continue;
    const at = onPatch(p, x, y, z);
    if (Math.abs(at.off) > 0.35 || at.s * at.w < -radius || (at.s - 1) * at.w > radius || at.t * at.h < -radius || (at.t - 1) * at.h > radius) continue;
    const had = wipedOf(sim, place, p.id);
    if (had === FULL) continue;
    let mask = had;
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      if (Math.hypot(((i + 0.5) / GRID - at.s) * at.w, ((j + 0.5) / GRID - at.t) * at.h) <= radius) mask |= 1 << (j * GRID + i);
    }
    if (mask === had) continue;
    if (ones(mask) >= NEARLY * GRID * GRID) { mask = FULL; done.push(p); }
    job ??= jobOf(sim, place, patches);
    job.cells[p.id] = mask;
    cells += ones(mask) - ones(had);
  }
  if (!cells || !job) return none;
  for (let i = 0; i < done.length; i++) sim.bump('cleanedSpots');
  return { cells, done, spotless: lift(sim, place, job, cells, patches) };
}

/** Somebody else has taken dirt off a place with a clean-up under way: whole patches go until what shows matches. */
function settle(sim: Sim, place: number) {
  const job = dirtOf(sim).jobs?.[place];
  if (!job) return;
  const patches = patchesOf(sim, place);
  let wiped = patches.reduce((n, p) => n + ones(job.cells[p.id] ?? 0), 0);
  for (const p of patches) {
    if (1 - wiped / job.all <= dirtAt(sim, place) / job.from + 0.02) break;
    wiped += GRID * GRID - ones(job.cells[p.id] ?? 0);
    job.cells[p.id] = FULL;
  }
}

/** Dirt building up again brings back what was wiped off, a patch at a time. */
function soil(D: Dirt, place: number, level: number) {
  const job = D.jobs?.[place];
  if (!job) return;
  if (level >= job.from) { delete D.jobs![place]; return; }
  while (level - job.low >= 12) {
    const first = Object.keys(job.cells)[0];
    if (first === undefined) { delete D.jobs![place]; return; }
    delete job.cells[first];
    job.low += 12;
  }
}

export const dirt = {
  fresh: (): Dirt => ({ level: {}, infested: {}, tool: null, cleaners: {}, exp: {}, seen: false }),
  hour(sim) {
    const D = dirtOf(sim);
    // 1. Dirt accumulates in every owned or rented place.
    for (const place of tracked(sim)) {
      const rate = dirtRates(sim, place).total;
      const was = D.level[place] ?? 0, next = rate > 0 ? clamp(was + rate, 0, 100) : was;
      if (rate > 0) {
        D.level[place] = next;
        if (next >= 25) D.seen = true;
        soil(D, place, next);
      }
      latchPests(sim, place, next);
    }
    // 2. Crew posted at a place and told to keep it clean scrub it on their shift, getting better with experience.
    for (const key of Object.keys(D.cleaners)) {
      const id = Number(key), p = sim.state.people[id], place = D.cleaners[id];
      if (!p?.crew || p.crew === 'idle' || p.post !== place || !isDirtPlace(sim, place)) { delete D.cleaners[id]; continue; }
      if (!atPostToClean(sim, p)) continue;
      const was = D.level[place] ?? 0, floor = cleanFloor(sim, p);
      if (was <= floor) continue;
      latchPests(sim, place, was);
      const next = Math.max(floor, was - cleanRate(sim, p)), removed = was - next;
      if (next <= 0) spotlessNow(D, place);
      else { D.level[place] = next; settle(sim, place); }
      if (removed >= 2) {
        D.exp[id] = (D.exp[id] ?? 0) + 1;
        learn(sim, p, 1);
        sim.bump('crewCleaned');
      }
    }
  },
  day(sim) {
    const D = dirtOf(sim);
    for (const place of tracked(sim)) latchPests(sim, place);
    for (const k of Object.keys(D.level)) if (!isDirtPlace(sim, Number(k))) spotlessNow(D, Number(k));
    if (D.infested) for (const k of Object.keys(D.infested)) if (!isDirtPlace(sim, Number(k))) delete D.infested[Number(k)];
    for (const id of Object.keys(D.cleaners)) {
      const p = sim.state.people[Number(id)], place = D.cleaners[Number(id)];
      if (!p?.crew || p.crew === 'idle' || p.post !== place || !isDirtPlace(sim, place)) delete D.cleaners[Number(id)];
    }
  },
  claimed(sim, b) {
    // A newly bought or rented place starts clean and pest-free.
    if (b.status === 'owned') {
      const D = dirtOf(sim);
      spotlessNow(D, b.lot);
      if (D.infested) delete D.infested[b.lot];
    }
  },
} satisfies Feature<Dirt>;
