/**
 * Physical building infrastructure (power breakers) and crime-scene forensics (fingerprints, casings, blood, CCTV DVRs).
 * Milestone 0.85: every breaker and DVR can be handled stealthily via tiered mini-games or loudly smashed with a crowbar/bat.
 */
import type { Feature } from './features';
import { evidence } from './feds';
import { glovesBonus } from './needs';
import { lotOf, lotPoint } from '../world/city';
import type { Sim } from './sim';

export interface Outage { until: number; loud?: boolean }
export interface CrimeScene { lot: number; until: number; x: number; z: number }
export type TraceKind = 'print' | 'casing' | 'blood';
export interface Trace {
  id: number;
  kind: TraceKind;
  lot: number;
  x: number;
  y: number;
  z: number;
  day: number;
  hour: number;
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
}

const of = (sim: Sim): Infra => sim.state.x.infra;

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
  if (loud) { sim.crime(sim.district(lot), 6); markCrimeScene(sim, lot); }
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
  if (loud) { sim.crime(sim.district(lot), 5); markCrimeScene(sim, lot); }
  sim.bump('dvrsWiped');
  return hadFootage;
}

/** Leaves a fingerprint trace unless the player is wearing gloves. */
export function leavePrint(sim: Sim, lot: number, at: { x: number; y: number; z: number }): boolean {
  if (glovesBonus(sim).noPrints) return false;
  return addTrace(sim, 'print', lot, at);
}

/** Leaves a spent bullet casing or blood splatter at a scene. */
export function addTrace(sim: Sim, kind: TraceKind, lot: number, at: { x: number; y: number; z: number }): boolean {
  const x = of(sim);
  // Avoid spamming duplicate traces on the exact same spot.
  if (x.traces.some(t => t.kind === kind && Math.hypot(t.x - at.x, t.z - at.z) < 0.7 && Math.abs(t.y - at.y) < 0.6)) return false;
  x.traces.push({ id: x.nextTrace++, kind, lot, x: at.x, y: at.y, z: at.z, day: sim.state.day, hour: sim.now() });
  if (x.traces.length > 60) x.traces.shift();
  return true;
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
  fresh: (): Infra => ({ cut: {}, dvr: {}, traces: [], nextTrace: 1, filmed: {}, scenes: {} }),
  hour(sim) {
    const x = of(sim), now = sim.now();
    for (const lot of Object.keys(x.cut)) if (x.cut[+lot].until <= now) delete x.cut[+lot];
    for (const lot of Object.keys(x.dvr)) if (x.dvr[+lot] <= now) delete x.dvr[+lot];
    if (x.scenes) for (const lot of Object.keys(x.scenes)) if (x.scenes[+lot].until <= now) delete x.scenes[+lot];
  },
  day(sim) {
    const x = of(sim), day = sim.state.day;
    // Overnight forensics: uncleaned traces and unwiped CCTV footage feed into Feds & district heat.
    let fedBump = 0;
    const districts = new Set<number>();
    const kept: Trace[] = [];
    for (const t of x.traces) {
      const age = day - t.day;
      if (age >= 1 && age <= 2) {
        fedBump += t.kind === 'casing' ? 2.5 : t.kind === 'blood' ? 2.0 : 1.5;
        if (t.lot >= 0) { districts.add(sim.district(t.lot)); markCrimeScene(sim, t.lot, 12); }
      }
      if (age < 2) kept.push(t);
    }
    x.traces = kept;

    let tapes = 0;
    for (const lotStr of Object.keys(x.filmed)) {
      const lot = +lotStr;
      if (day - x.filmed[lot] >= 1) {
        tapes++;
        fedBump += 4;
        districts.add(sim.district(lot));
        markCrimeScene(sim, lot, 12);
        delete x.filmed[lot];
      }
    }

    if (fedBump > 0) {
      const pts = Math.min(12, Math.round(fedBump));
      evidence(sim, tapes ? 'photo' : 'found', tapes ? 'Security tapes and crime-scene forensics' : 'Forensics lifted prints and traces from a scene', Math.max(1, Math.round(pts / 4)));
      for (const d of districts) sim.crime(d, Math.min(8, Math.ceil(pts / 2)));
      sim.say(
        tapes
          ? `Forensics pulled security tapes and scene traces overnight (+${pts} Fed file). Wipe backroom DVRs or wear gloves next time.`
          : `Police forensics lifted uncleaned traces from a scene overnight (+${pts} Fed file).`,
        'bad',
      );
    }
  },
};
