/**
 * Physical building infrastructure (power breakers) and crime-scene forensics (fingerprints, casings, blood, CCTV DVRs).
 * Milestone 0.85: every breaker and DVR can be handled stealthily via tiered mini-games or loudly smashed with a crowbar/bat.
 */
import type { Feature } from './features';
import { clamp } from '../core/rng';
import { noteForensics } from './detective';
import { bumpGangFed, evidence } from './feds';
import { ITEM_KEYS, type Gang } from './data';
import { contraband } from './laws';
import { glovesBonus } from './needs';
import { lotOf, lotPoint } from '../world/city';
import type { Sim } from './sim';

export interface Outage { until: number; loud?: boolean }
export interface CrimeScene { lot: number; until: number; x: number; z: number }
export type TraceKind = 'print' | 'casing' | 'blood';
export type MajorKind = 'violence' | 'damage' | 'contraband';
export interface MajorIncident { day: number; kind: MajorKind; weight: number; lot?: number }
export interface Trace {
  id: number;
  kind: TraceKind;
  lot: number;
  x: number;
  y: number;
  z: number;
  day: number;
  hour: number;
  /** Who left the trace (defaults to 'player' for backwards compatibility). */
  by?: 'player' | 'gang' | 'crew';
  /** Rival gang responsible when `by === 'gang'`. */
  gang?: Gang;
}
export interface Infra {
  /** Building lot id -> power outage state (breaker bypassed or smashed). */
  cut: Record<number, Outage>;
  /** Shop lot id -> hour until which its backroom CCTV DVR is wiped/destroyed. */
  dvr: Record<number, number>;
  /** Physical forensic traces left at crime scenes in 3D space. */
  traces: Trace[];
  nextTrace: number;
  /** Lots where camera footage recorded the player before the DVR was wiped. */
  filmed: Record<number, number>;
  /** Active police-taped crime scenes where 1-2 investigating officers post up. */
  scenes: Record<number, CrimeScene>;
  /** Rolling 3-day log of serious incidents (violence/murders, severe property damage, heavy contraband). */
  incidents?: MajorIncident[];
}

/** Rolling window (days) and strict thresholds for Federal task-force spillover. */
export const FED_ESCALATION = {
  windowDays: 3,
  violence: 6,
  damage: 10,
  contraband: 12,
  empireContraband: 40,
};

const of = (sim: Sim): Infra => sim.state.x.infra;

/** Records a serious incident (murder/violence, severe property damage, or heavy contraband seizure) in the rolling 3-day window. */
export function noteMajorIncident(sim: Sim, kind: MajorKind, weight: number, lot?: number): void {
  if (weight <= 0) return;
  const x = of(sim), day = sim.state.day;
  x.incidents ??= [];
  x.incidents.push({ day, kind, weight, lot });
  x.incidents = x.incidents.filter(e => day - e.day <= FED_ESCALATION.windowDays);
  if (x.incidents.length > 80) x.incidents.splice(0, x.incidents.length - 80);
}

/** Counts total contraband units currently held across the player's owned places, loose crates, and pockets. */
function totalContrabandVolume(sim: Sim): number {
  const s = sim.state;
  let total = 0;
  for (const k of ITEM_KEYS) {
    if (!contraband(sim, k)) continue;
    total += s.bag[k] ?? 0;
    for (const b of s.biz) if (b.faction === 0 && b.status === 'owned') total += b.store[k] ?? 0;
  }
  for (const c of s.crates) if (c.item && c.item !== 'cash' && contraband(sim, c.item)) total += c.n;
  return total;
}

/** Marks a building as an active police crime scene for `hours` (default 10h). */
export function markCrimeScene(sim: Sim, lot: number, hours = 10): void {
  const base = lotOf(lot), l = sim.city.lots[base];
  if (!l) return;
  const pt = lotPoint(l, -1.5);
  const x = of(sim);
  x.scenes ??= {};
  x.scenes[base] = { lot: base, until: Math.max(x.scenes[base]?.until ?? 0, sim.now() + hours), x: pt.x, z: pt.z };
}

export function activeScenes(sim: Sim): CrimeScene[] {
  const x = of(sim), now = sim.now();
  if (!x?.scenes) return [];
  return Object.values(x.scenes).filter(s => s.until > now);
}

/** True while this building's main breaker is cut (stealth bypass or smashed). */
export function isPowerCut(sim: Sim, lot: number): boolean {
  const o = of(sim)?.cut[lot];
  return !!o && o.until > sim.now();
}

/** Cuts power to a building. Silent bypass lasts 8h; loud smash lasts 5h and draws heat/attention. */
export function cutBuildingPower(sim: Sim, lot: number, loud: boolean): void {
  const hours = loud ? 5 : 8;
  of(sim).cut[lot] = { until: sim.now() + hours, loud };
  if (loud) { sim.crime(sim.district(lot), 6); markCrimeScene(sim, lot); noteMajorIncident(sim, 'damage', 2, lot); }
  sim.bump('breakersCut');
}

/** True while this shop's backroom DVR has been wiped or smashed. */
export function isDvrWiped(sim: Sim, lot: number): boolean {
  const u = of(sim)?.dvr[lot];
  return !!u && u > sim.now();
}

/** Records that a shop's CCTV captured the player (cleared if the player wipes/smashes its backroom DVR). */
export function recordCameraFootage(sim: Sim, lot: number): void {
  if (isDvrWiped(sim, lot)) return;
  of(sim).filmed[lot] = sim.state.day;
}

/** Wipes or smashes a shop's backroom CCTV DVR, erasing any recorded footage for that lot. */
export function wipeBackroomDvr(sim: Sim, lot: number, loud: boolean): boolean {
  const x = of(sim), hadFootage = x.filmed[lot] !== undefined;
  x.dvr[lot] = sim.now() + 24;
  delete x.filmed[lot];
  if (loud) { sim.crime(sim.district(lot), 5); markCrimeScene(sim, lot); noteMajorIncident(sim, 'damage', 2, lot); }
  sim.bump('dvrsWiped');
  return hadFootage;
}

/** Leaves a fingerprint trace unless the player is wearing gloves. */
export function leavePrint(sim: Sim, lot: number, at: { x: number; y: number; z: number }): boolean {
  if (glovesBonus(sim).noPrints) return false;
  return addTrace(sim, 'print', lot, at);
}

/** Leaves a spent bullet casing or blood splatter at a scene. */
export function addTrace(sim: Sim, kind: TraceKind, lot: number, at: { x: number; y: number; z: number }, by: 'player' | 'gang' | 'crew' = 'player', gang?: Gang): boolean {
  const x = of(sim);
  // Avoid spamming duplicate traces on the exact same spot.
  if (x.traces.some(t => t.kind === kind && Math.hypot(t.x - at.x, t.z - at.z) < 0.7 && Math.abs(t.y - at.y) < 0.6)) return false;
  x.traces.push({ id: x.nextTrace++, kind, lot, x: at.x, y: at.y, z: at.z, day: sim.state.day, hour: sim.now(), ...(by !== 'player' ? { by } : {}), ...(gang ? { gang } : {}) });
  if (x.traces.length > 60) x.traces.shift();
  return true;
}

/** Drops a physical trace at a lot's street entrance (for background gang/crew crimes) and marks it as a crime scene. */
export function dropSceneTrace(sim: Sim, lot: number, kind: TraceKind, by: 'player' | 'gang' | 'crew' = 'crew', gang?: Gang): void {
  const base = lotOf(lot), l = sim.city.lots[base];
  if (!l) return;
  const pt = lotPoint(l, -1.2);
  const offset = kind === 'casing' ? 0.55 : kind === 'blood' ? -0.45 : 0;
  addTrace(sim, kind, base, { x: pt.x + offset, y: 0.1, z: pt.z + offset * 0.5 }, by, gang);
  markCrimeScene(sim, base, 12);
}

/**
 * Symmetric law-enforcement reaction for rival gang crimes (clashes, hits, raids, oustings):
 * marks the lot as an active crime scene with physical traces, heats up the local district
 * without blaming the player's detective, and spikes that gang's Federal file.
 */
export function noteGangCrime(sim: Sim, g: Gang, lot: number, kind: MajorKind, weight: number, fatal = false): void {
  const base = lotOf(lot);
  if (base >= 0 && sim.city.lots[base]) {
    markCrimeScene(sim, base, 12);
    if (kind === 'violence' || fatal) {
      dropSceneTrace(sim, base, 'blood', 'gang', g);
      dropSceneTrace(sim, base, 'casing', 'gang', g);
    }
    const d = sim.district(base);
    sim.state.heat[d] = clamp(sim.state.heat[d] + Math.min(10, Math.ceil(weight * 0.8)), 0, 100);
  }
  bumpGangFed(sim, g, weight * (fatal ? 1.5 : 1));
}

/** Cleans/collects a physical trace from the scene. */
export function cleanTrace(sim: Sim, id: number): Trace | null {
  const x = of(sim), i = x.traces.findIndex(t => t.id === id);
  if (i < 0) return null;
  const [removed] = x.traces.splice(i, 1);
  sim.bump('tracesCleaned');
  return removed;
}

export const tracesOf = (sim: Sim): Trace[] => of(sim)?.traces ?? [];

export const infra: Feature<Infra> = {
  fresh: (): Infra => ({ cut: {}, dvr: {}, traces: [], nextTrace: 1, filmed: {}, scenes: {}, incidents: [] }),
  hour(sim) {
    const x = of(sim), now = sim.now();
    for (const lot of Object.keys(x.cut)) if (x.cut[+lot].until <= now) delete x.cut[+lot];
    for (const lot of Object.keys(x.dvr)) if (x.dvr[+lot] <= now) delete x.dvr[+lot];
    if (x.scenes) for (const lot of Object.keys(x.scenes)) if (x.scenes[+lot].until <= now) delete x.scenes[+lot];
  },
  day(sim) {
    const x = of(sim), day = sim.state.day;
    x.incidents = (x.incidents ?? []).filter(e => day - e.day <= FED_ESCALATION.windowDays);

    // Tier 1 & 2: Overnight forensics raise local district heat, post crime-scene officers, and feed City Detective pressure.
    // Routine break-in prints and single unwiped shop DVRs NEVER add directly to the Federal file.
    const heatByDistrict = new Map<number, number>();
    const detByDistrict = new Map<number, number>();
    const tapeDistricts = new Set<number>();
    const vioDistricts = new Set<number>();
    const printDistricts = new Set<number>();
    let prints = 0, violenceTraces = 0, tapes = 0;

    const bumpDistrict = (lot: number, heat: number, det: number, bucket?: Set<number>) => {
      if (lot < 0) return;
      const d = sim.district(lot);
      heatByDistrict.set(d, (heatByDistrict.get(d) ?? 0) + heat);
      detByDistrict.set(d, (detByDistrict.get(d) ?? 0) + det);
      bucket?.add(d);
      markCrimeScene(sim, lot, 12);
    };

    const kept: Trace[] = [];
    for (const t of x.traces) {
      const age = day - t.day;
      if (age >= 1 && age <= 2) {
        if (t.by === 'gang') {
          if (t.lot >= 0) {
            const d = sim.district(t.lot);
            sim.state.heat[d] = clamp(sim.state.heat[d] + 2, 0, 100);
            markCrimeScene(sim, t.lot, 10);
          }
          if (t.gang) bumpGangFed(sim, t.gang, t.kind === 'blood' ? 3 : 2);
        } else if (t.by === 'crew') {
          if (t.lot >= 0) {
            const d = sim.district(t.lot);
            sim.state.heat[d] = clamp(sim.state.heat[d] + 2, 0, 100);
            markCrimeScene(sim, t.lot, 10);
          }
        } else if (t.kind === 'print') {
          prints++;
          bumpDistrict(t.lot, 2, 3, printDistricts);
        } else {
          violenceTraces++;
          const w = t.kind === 'blood' ? 3 : 2.5;
          bumpDistrict(t.lot, 4, 7, vioDistricts);
          noteMajorIncident(sim, 'violence', w, t.lot >= 0 ? t.lot : undefined);
        }
      }
      if (age < 2) kept.push(t);
    }
    x.traces = kept;

    for (const lotStr of Object.keys(x.filmed)) {
      const lot = +lotStr;
      if (day - x.filmed[lot] >= 1) {
        tapes++;
        bumpDistrict(lot, 4, 6, tapeDistricts);
        delete x.filmed[lot];
      }
    }

    for (const [d, amt] of heatByDistrict) sim.crime(d, Math.min(10, Math.round(amt)));
    for (const [d, amt] of detByDistrict) noteForensics(sim, d, Math.min(24, amt));

    // Tier 3 (Strict Federal Escalation): Feds only intervene when serious federal-grade patterns spike within the 3-day window
    // — murders/shootouts/blood, severe property destruction sprees, or heavy contraband volume — regardless of whether district heat hits 100.
    const sumKind = (k: MajorKind) => (x.incidents ?? []).filter(e => e.kind === k).reduce((s, e) => s + e.weight, 0);
    const vio = sumKind('violence');
    const dmg = sumKind('damage');
    const contra = sumKind('contraband');
    const heavyStock = tapes > 0 && totalContrabandVolume(sim) >= FED_ESCALATION.empireContraband;

    const fedReasons: string[] = [];
    let fedWeight = 0;
    const clearKinds = new Set<MajorKind>();

    if (vio >= FED_ESCALATION.violence) {
      fedReasons.push('violent crime scenes');
      fedWeight += Math.min(2.5, 0.8 + (vio - FED_ESCALATION.violence) * 0.25);
      clearKinds.add('violence');
    }
    if (dmg >= FED_ESCALATION.damage) {
      fedReasons.push('severe property destruction');
      fedWeight += Math.min(2.0, 0.6 + (dmg - FED_ESCALATION.damage) * 0.15);
      clearKinds.add('damage');
    }
    if (contra >= FED_ESCALATION.contraband || heavyStock) {
      fedReasons.push('high-volume contraband');
      fedWeight += Math.min(2.5, 0.8 + Math.max(0, contra - FED_ESCALATION.contraband) * 0.12);
      clearKinds.add('contraband');
    }

    if (clearKinds.size) {
      x.incidents = (x.incidents ?? []).filter(e => !clearKinds.has(e.kind));
      const label = `Federal task force flagged ${fedReasons.join(' and ')}`;
      evidence(sim, tapes > 0 ? 'photo' : 'found', label, Number(fedWeight.toFixed(2)));
      sim.say(
        `Federal agents stepped in over ${fedReasons.join(' and ')} — your Fed file just grew.`,
        'bad',
      );
    } else if (prints > 0 || tapes > 0 || violenceTraces > 0) {
      const whereOf = (set: Set<number>) => {
        const names = [...set].map(d => sim.city.districts[d]?.name).filter(Boolean);
        if (!names.length) return '';
        return names.length === 1 ? ` in ${names[0]}` : ` in ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
      };
      sim.say(
        tapes
          ? `Police pulled security tapes${whereOf(tapeDistricts)} overnight. Local district heat and City Detective pressure rose. Wipe backroom DVRs next time.`
          : violenceTraces
            ? `Police forensics logged blood or casings${whereOf(vioDistricts)} overnight. Local heat and City Detective pressure rose.`
            : `Police forensics lifted prints${whereOf(printDistricts)} overnight. Local heat and City Detective pressure rose. Wear gloves or clean up.`,
        'bad',
      );
    }
  },
};
