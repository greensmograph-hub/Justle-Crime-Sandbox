/** The hardware behind online money: machines only work when the room holds the computers, drives and servers they hang off. */
import { FURN, HARDWARE, SLOTS_PER_COMPUTER, type FurnKind } from './data';
import type { Feature } from './features';
import type { Furn, Sim, State } from './sim';
import { tierCapacity, tierSlots } from './tiers';

export type Machine = keyof typeof HARDWARE;
export type Part = 'computer' | 'netrack' | 'drives';
export const MACHINES = Object.keys(HARDWARE) as Machine[];
export const isMachine = (k: FurnKind): k is Machine => k in HARDWARE;
export interface Hardware { /** Machines the player already had before hardware was a thing. They have it built in, so nothing earned online is lost. */ builtIn: Record<Machine, number> }
/** Counts the machines a save holds anywhere: standing, boxed, or still on the way. */
function held(s: State): Record<Machine, number> {
  const kinds = [...s.furn.map(f => f.kind), ...[...s.crates, ...s.trunk, ...(s.hand ? [s.hand] : [])].map(c => c.furn), ...s.orders.map(o => o.furn)];
  return Object.fromEntries(MACHINES.map(m => [m, kinds.filter(k => k === m).length])) as Record<Machine, number>;
}
export const hardware = { fresh: (state: State): Hardware => ({ builtIn: held(state) }) } satisfies Feature<Hardware>;

/** How many of a computer's slots this machine takes. */
export const slotsFor = (m: Machine) => SLOTS_PER_COMPUTER / HARDWARE[m].computer;
/**
 * Every machine that is hooked up, the computer each hangs off, and for the others what their room is short of.
 * A computer's slots are its own. Server racks and drives are shared by the room.
 */
export function wiring(sim: Sim): { on: Set<number>; host: Map<number, number>; short: Map<number, Part[]> } {
  const on = new Set<number>(), host = new Map<number, number>(), short = new Map<number, Part[]>(), spare = { ...sim.state.x.hardware.builtIn }, rooms = new Map<number, Furn[]>();
  for (const f of sim.state.furn) if (isMachine(f.kind)) { if (spare[f.kind] > 0) { spare[f.kind]--; on.add(f.id); } else (rooms.get(f.lot) ?? rooms.set(f.lot, []).get(f.lot)!).push(f); }
  for (const [lot, machines] of rooms) {
    const computers = sim.state.furn.filter(f => f.lot === lot && f.kind === 'computer').map(f => ({ id: f.id, free: tierSlots(f.tier) }));
    // What is left of the shared parts, as a share of one unit at a time (scaled by hardware tier).
    const left = { netrack: 0, drives: 0 };
    for (const f of sim.state.furn) if (f.lot === lot && (f.kind === 'netrack' || f.kind === 'drives')) left[f.kind] += tierCapacity(f.kind, f.tier);
    for (const f of machines) {
      const m = f.kind as Machine, pc = computers.find(c => c.free >= slotsFor(m));
      const shared = (Object.entries(HARDWARE[m]) as [Part, number][]).filter((e): e is ['netrack' | 'drives', number] => e[0] !== 'computer');
      const lack: Part[] = [...(pc ? [] : ['computer' as const]), ...shared.filter(([p, per]) => left[p] < 1 / per - 1e-9).map(([p]) => p)];
      if (lack.length) { short.set(f.id, lack); continue; }
      for (const [p, per] of shared) left[p] -= 1 / per;
      pc!.free -= slotsFor(m); host.set(f.id, pc!.id); on.add(f.id);
    }
  }
  return { on, host, short };
}
/** Slots in use on one computer. */
export function slotsUsed(sim: Sim, computer: number) {
  const { host } = wiring(sim);
  return sim.state.furn.reduce((n, f) => n + (host.get(f.id) === computer ? slotsFor(f.kind as Machine) : 0), 0);
}
export const hooked = (sim: Sim, f: Furn) => !isMachine(f.kind) || wiring(sim).on.has(f.id);
/** "needs a computer in the room", or nothing when the machine is fine. */
export function lacking(sim: Sim, f: Furn): string {
  const lack = isMachine(f.kind) ? wiring(sim).short.get(f.id) : undefined; if (!lack) return '';
  const full = sim.state.furn.some(q => q.lot === f.lot && q.kind === 'computer');
  return `needs ${lack.map(p => (p === 'drives' ? 'hard drives' : p === 'computer' && full ? 'another computer (the ones here are full)' : `a ${FURN[p].name.toLowerCase()}`)).join(' and ')} in the room`;
}
/** One line for every room with machines standing idle. */
export function idleRooms(sim: Sim): string[] {
  const { short } = wiring(sim), by = new Map<string, number>();
  for (const f of sim.state.furn) if (short.has(f.id)) { const k = `${sim.lotName(f.lot)}: ${FURN[f.kind].name.toLowerCase()} ${lacking(sim, f)}`; by.set(k, (by.get(k) ?? 0) + 1); }
  return [...by].map(([line, n]) => `${line}${n > 1 ? ` (${n} idle)` : ''}.`);
}
