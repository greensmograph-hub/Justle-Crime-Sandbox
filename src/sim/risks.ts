/**
 * What can go wrong with each thing you run, and what protects it. A protection is a piece of equipment standing in the
 * same room. Every roll has its own dice, so that owning a machine changes nothing else that happens in the city.
 * Hacking (computers, rigs, render nodes, phone walls) is in hacking.ts, and trouble at the tables in crooks.ts.
 */
import { hashSeed, Rng } from '../core/rng';
import { money } from '../core/money';
import { onLot, lotOf } from '../world/city';
import { levelAt, placeLevel } from '../world/interior';
import { SCHEDULE, nightWatch } from './schedule';
import { loseCash, onFloor } from './cash';
import { stealEnvelopes, tillOf } from './fronts';
import { FURN, ITEMS, ITEM_KEYS, RISK, spoken, type FurnKind, type Item } from './data';
import { evidence } from './feds';
import { noteTheft } from './detective';
import type { Feature } from './features';
import { aired, GROW, lampsAt } from './grow';
import { DIRT, dirtAt } from './dirt';
import { SHINE, spread } from './shine';
import { pestsAt } from './pests';
import { cooled, finishTank, lit } from './sparkle';
import { wiring } from './hardware';
import { drawAt } from './power';
import { tierCapacity, tierRisk } from './tiers';
import type { Biz, Furn, Sim, State } from './sim';

export interface Risks {
  /** Rolls made so far, so that each batch gets its own. */ n: number;
  /** Power a place already drew before there was a limit, by lot. */ allow: Record<number, number>;
  /** Place id the player is physically inside right now, or -1 when outside/in shared halls. */ here?: number;
}
/** Whether the player is physically inside `lot` right now. */
export const playerInside = (sim: Sim, lot: number) => (sim.state.x?.risks?.here ?? -1) === lot;
export interface Hazard { /** What can happen. */ risk: string; /** Equipment that protects against it, any of them. */ guard: FurnKind[]; machines: FurnKind[] }
export const HAZARDS: Hazard[] = [
  { risk: 'smell complaints', guard: ['filter'], machines: ['planter', 'bagger', 'dryer', 'oven', 'vaper', 'cutting', 'mashbarrel'] },
  { risk: 'mold', guard: ['fan'], machines: ['planter'] },
  { risk: 'fire', guard: ['vent', 'extinguisher'], machines: ['still', 'bottler'] },
  { risk: 'traced bills and IDs', guard: ['uvcheck'], machines: ['printer', 'cutter', 'laminator'] },
  { risk: 'crooked seams', guard: ['stitchlamp'], machines: ['jeanssew', 'bagsew'] },
  { risk: 'wobbly wheels', guard: ['wheelstand'], machines: ['bikestand'] },
  { risk: 'bad burns', guard: ['duplicator'], machines: ['burner'] },
  { risk: 'bricked phones', guard: ['simcheck'], machines: ['lab'] },
  { risk: 'defective pieces', guard: ['scope'], machines: ['crucible', 'setter', 'dome'] },
  { risk: 'strong batches', guard: ['tester'], machines: ['trap'] },
  { risk: 'glow through windows', guard: ['blackout'], machines: ['trap'] },
  { risk: 'tracked cars', guard: ['scanner'], machines: ['lift'] },
  { risk: 'audits', guard: ['books'], machines: ['server'] },
];
export const hazardOf = (k: FurnKind) => HAZARDS.find(h => h.machines.includes(k));
const count = (sim: Sim, lot: number, k: FurnKind) => sim.state.furn.reduce((n, f) => n + (f.lot === lot && f.kind === k ? tierCapacity(k, f.tier) : 0), 0);
const has = (sim: Sim, lot: number, k: FurnKind) => count(sim, lot, k) > 0;
const guardRisk = (sim: Sim, lot: number, k: FurnKind) => {
  const gs = sim.state.furn.filter(f => f.lot === lot && f.kind === k);
  return gs.length ? Math.min(...gs.map(f => tierRisk(k, f.tier))) : 1;
};
const dice = (sim: Sim, what: string) => new Rng(hashSeed(`${what} ${sim.city.seed} ${sim.state.x.risks.n++}`));

/** Whether this disc tower burns through a duplicator: each computer takes one. */
export function duplicated(sim: Sim, f: Furn) {
  const n = count(sim, f.lot, 'duplicator'); if (!n) return false;
  const host = wiring(sim).host.get(f.id);
  // A tower from before towers needed computers has none, and any duplicator in the room covers it.
  if (host === undefined) return true;
  return sim.state.furn.filter(q => q.lot === f.lot && q.kind === 'computer').slice(0, n).some(q => q.id === host);
}
/** How likely a garment is to come out wrong with this many cartridges in the tank. */
export const inkFlaw = (tank: number) => RISK.ink[Math.max(0, Math.min(RISK.ink.length - 1, tank))];
/** The chance that each thing in a batch comes out spoiled. */
export function flawChance(sim: Sim, f: Furn): number {
  const m = tierRisk(f.kind, f.tier);
  switch (f.kind) {
    case 'burner': return duplicated(sim, f) ? 0 : RISK.burn * m;
    case 'lab': return (has(sim, f.lot, 'simcheck') ? RISK.checked * guardRisk(sim, f.lot, 'simcheck') : RISK.brick) * m;
    case 'crucible': case 'setter': case 'dome': return (has(sim, f.lot, 'scope') ? RISK.checked * guardRisk(sim, f.lot, 'scope') : RISK.defect) * m;
    case 'jeanssew': case 'bagsew': return (has(sim, f.lot, 'stitchlamp') ? RISK.checked * guardRisk(sim, f.lot, 'stitchlamp') : RISK.defect) * m;
    case 'bikestand': return (has(sim, f.lot, 'wheelstand') ? RISK.checked * guardRisk(sim, f.lot, 'wheelstand') : RISK.defect) * m;
    case 'press': return (f.flaw ?? inkFlaw(f.load.ink ?? 0)) * m;
    default: return 0;
  }
}
const SPOILED: Partial<Record<FurnKind, string>> = { burner: 'failed to burn', lab: 'bricked on a bad SIM card', crucible: 'came out defective', setter: 'came out defective', dome: 'clogged', press: 'came out misprinted', jeanssew: 'came out with crooked seams', bagsew: 'came out with crooked seams', bikestand: 'came out with wobbly wheels' };

/** A batch has just finished. Applies whatever went wrong with it, and says so. Nothing means it all went well. */
export function finishRisk(sim: Sim, f: Furn): string {
  const b = sim.bizAt(f.lot), name = spoken(f.kind), at = sim.lotName(f.lot);
  if (!b) return '';
  if (hazardOf(f.kind)?.risk === 'fire') {
    const rng = dice(sim, 'fire'), vent = has(sim, f.lot, 'vent');
    const still = f.kind === 'still';
    if (!rng.chance((still ? SHINE.fire.odds : RISK.fire) * (vent ? RISK.vented * guardRisk(sim, f.lot, 'vent') : 1) * tierRisk(f.kind, f.tier))) return '';
    if (has(sim, f.lot, 'extinguisher') && rng.chance(RISK.put_out)) { sim.say(`A small fire at the ${name} at ${at}. The extinguisher put it out.`, 'good'); return ''; }
    f.done = Math.max(0, f.done - 1); f.load = {}; f.care = undefined; if (f.shake) f.shake = Math.min(f.shake, f.done * (FURN[f.kind].recipe!.out.hooch ?? 0));
    sim.crime(sim.district(f.lot), 6);
    const more = still ? spread(sim, f, rng) : '';
    return `Fire at ${at}. The ${name} lost its batch and everything loaded in it.${more} A vent hood or an extinguisher would have saved it.`;
  }
  if (f.kind === 'printer' || f.kind === 'cutter' || f.kind === 'laminator') {
    const rng = dice(sim, 'trace');
    if (has(sim, f.lot, 'uvcheck') || !rng.chance(RISK.trace)) return '';
    sim.crime(sim.district(f.lot), 14); evidence(sim, 'marked', `A bad batch traced back to ${at}`);
    return `A bad batch from the ${name} at ${at} was traced. Police are asking around. A UV checker catches them first.`;
  }
  if (f.kind === 'trap') return finishTank(sim, f);
  const chance = flawChance(sim, f); if (!chance) return '';
  const out = FURN[f.kind].recipe!.out, units = Object.values(out).reduce((a, n) => a + n, 0), rng = dice(sim, 'flaw');
  let lost = 0; for (let i = 0; i < units; i++) if (rng.chance(chance)) lost++;
  if (!lost) return '';
  f.extra = (f.extra ?? 0) - lost;
  return `${lost} of ${units} ${ITEMS[Object.keys(out)[0] as Item].name.toLowerCase()} ${SPOILED[f.kind]} at ${at}${f.kind === 'press' && chance >= RISK.ink[1] ? '. The ink is running low' : ''}.`;
}

/** A stolen car is about to go on a lift. True when a tracker in it brought the police, and the car is gone. */
export function trackedCar(sim: Sim, lot: number): boolean {
  if (!dice(sim, 'tracker').chance(RISK.tracker)) return false;
  if (has(sim, lot, 'scanner')) { sim.say(`The signal scanner found a tracker in that car. Killed before it called home.`, 'good'); return false; }
  sim.crime(sim.district(lot), 25); return true;
}

/** Books with money going through them get audited now and then. */
function audits(sim: Sim) {
  for (const b of sim.state.biz) {
    if (b.faction !== 0 || b.status !== 'owned' || b.wash < RISK.auditFloor) continue;
    if (!dice(sim, 'audit').chance(has(sim, b.lot, 'server') ? RISK.auditServer : RISK.audit)) continue;
    if (has(sim, b.lot, 'books')) { sim.say(`The tax office audited ${sim.lotName(b.lot)}. Your accountant had the books in order.`, 'good'); continue; }
    const lost = Math.round(b.wash * RISK.auditTake); b.wash -= lost;
    sim.crime(sim.district(b.lot), 8);
    sim.say(`The tax office audited ${sim.lotName(b.lot)} and froze ${money(lost)} of what was going through. An accountant's desk there would pass it.`, 'bad');
  }
}

/** Your safehouse and backrooms: the places that are not shop fronts. */
export const isBackroom = (sim: Sim, b: Biz) => b.faction === 0 && b.status === 'owned' && sim.kind(b) === 'home';
const stashed = (sim: Sim, lot: number) => {
  const l = sim.city.lots[lotOf(lot)], n = placeLevel(sim.city, lot);
  return sim.state.crates.filter(c => c.item && c.item !== 'cash' && ITEMS[c.item].illegal && ITEMS[c.item].price > 0 && onLot(l, c.x, c.z) && levelAt(c.y) === n);
};
/** What burglars could carry off right now: anything that is not locked in a safe. */
export const loot = (sim: Sim, b: Biz) => onFloor(sim, b.lot) + Math.max(0, tillOf(sim, b.lot)) + ITEM_KEYS.reduce((n, k) => n + (ITEMS[k].illegal ? b.store[k] * ITEMS[k].price : 0), 0) + stashed(sim, b.lot).reduce((n, c) => n + c.n * ITEMS[c.item!].price, 0);
/** Burglars come at night, so it is whoever works nights that keeps them away. Nobody breaks in while the player is physically inside. */
export const burglaryChance = (sim: Sim, lot: number) => {
  if (playerInside(sim, lot)) return 0;
  const { guards, others } = nightWatch(sim, lot);
  return RISK.burgle * (has(sim, lot, 'camera') ? RISK.camera : 1) * (has(sim, lot, 'fobdoor') ? RISK.fob : 1) * RISK.guard ** Math.min(2, guards) * (others ? SCHEDULE.staffed : 1);
};
export function breakInHome(sim: Sim, b: Biz) {
  const envelopes = stealEnvelopes(sim, b.lot), cash = loseCash(sim, b.lot) + envelopes; let goods = 0, room = RISK.haul;
  for (const k of ITEM_KEYS.filter(k => ITEMS[k].illegal && b.store[k] > 0).sort((x, y) => ITEMS[y].price - ITEMS[x].price)) { const n = Math.min(b.store[k], room); b.store[k] -= n; room -= n; goods += n; }
  for (const c of stashed(sim, b.lot)) { const n = Math.min(c.n, room); c.n -= n; room -= n; goods += n; }
  sim.state.crates = sim.state.crates.filter(c => !c.item || c.n > 0);
  const took = [cash ? `${money(cash)}${envelopes ? ` (${money(envelopes)} of it in envelopes)` : ''}` : '', goods ? `${goods} items` : ''].filter(Boolean).join(' and ');
  noteTheft(sim, b.lot, cash);
  if (took) sim.say(`Somebody broke into ${sim.lotName(b.lot)} and took ${took}. A camera, a fob lock, a safe or a guard would help.`, 'bad');
}

/** Every kind of trouble a place is open to with what stands in it, and whether something there covers it. */
/** Plants and machines giving off a smell right now. */
const smelly = (sim: Sim, lot: number) => sim.state.furn.filter(f => f.lot === lot && f.left > 0 && HAZARDS[0].machines.includes(f.kind)).length;
export interface Threat { risk: string; covered: boolean; /** What would cover it. */ fix: string }
export function threats(sim: Sim, b: Biz): Threat[] {
  const here = sim.state.furn.filter(f => f.lot === b.lot), out: Threat[] = [];
  for (const h of HAZARDS) {
    if (h.guard[0] === 'books' ? !(here.some(f => f.kind === 'server') || b.wash >= RISK.auditFloor) : !here.some(f => h.machines.includes(f.kind))) continue;
    const enough = h.guard[0] === 'filter' ? count(sim, b.lot, 'filter') * RISK.filtered >= smelly(sim, b.lot) : h.guard[0] === 'fan' ? aired(sim, b.lot) : null;
    const covered = enough !== null ? enough : h.guard[0] === 'duplicator' ? here.every(f => f.kind !== 'burner' || duplicated(sim, f)) : h.guard.some(k => here.some(f => f.kind === k));
    out.push({ risk: h.risk, covered, fix: enough === false && here.some(f => f.kind === h.guard[0]) ? `not enough ${h.guard.map(spoken).join(' or ')}s` : `no ${h.guard.map(spoken).join(' or ')}` });
  }
  if (here.some(f => f.kind === 'planter') && pestsAt(sim, b.lot)) out.push({ risk: 'pests eating the plants', covered: false, fix: 'spray and clean the place' });
  if (dirtAt(sim, b.lot) >= DIRT.warnAt) out.push({ risk: 'filth drawing pests', covered: false, fix: 'clean with a broom or mop' });
  if (here.filter(f => f.kind === 'planter').length >= GROW.farm) out.push({ risk: 'thieves after the crop', covered: here.some(f => f.kind === 'camera') || !!nightWatch(sim, b.lot).guards || playerInside(sim, b.lot), fix: 'no camera or guard at night' });
  if (lampsAt(sim, b.lot) > GROW.lamps) out.push({ risk: 'police noticing the power', covered: false, fix: `over ${GROW.lamps} grow lights in one place` });
  if (here.some(f => f.kind === 'trap')) { out.push({ risk: 'warm tanks', covered: cooled(sim, b.lot), fix: 'not enough air conditioners' }, { risk: 'light spoiling crystals', covered: !lit(sim, b.lot), fix: 'a lamp, TV or grow light in the room' }); }
  if (here.some(f => f.kind === 'press')) out.push({ risk: 'misprints', covered: !here.some(f => f.kind === 'press' && (f.load.ink ?? 0) <= 1), fix: 'a DTG printer is low on ink' });
  if (isBackroom(sim, b) && loot(sim, b) > 0) out.push({ risk: 'burglars', covered: here.some(f => f.kind === 'camera' || f.kind === 'fobdoor') || !!nightWatch(sim, b.lot).guards || playerInside(sim, b.lot), fix: 'no camera, fob lock or guard at night' });
  return out;
}
/** What is unprotected in a place, one line for each kind of trouble. */
export const exposed = (sim: Sim, b: Biz): string[] => threats(sim, b).filter(t => !t.covered).map(t => `${t.risk}: ${t.fix}`);

export const risks = {
  fresh: (state: State): Risks => ({ n: 0, allow: Object.fromEntries([...new Set(state.furn.map(f => f.lot))].map(lot => [lot, drawAt(state, lot)])) }),
  day(sim) {
    audits(sim);
    for (const b of sim.state.biz) {
      // A smell only gets out while something is growing or cooking, and grows with how much of it there is.
      if (b.faction === 0) {
        const over = smelly(sim, b.lot) - count(sim, b.lot, 'filter') * RISK.filtered;
        if (over > 0 && dice(sim, 'smell').chance(Math.min(RISK.reek, over * RISK.smell))) {
          sim.crime(sim.district(b.lot), 15);
          sim.say(`A neighbor complained about the smell at ${sim.lotName(b.lot)}. More carbon filters would stop that.`, 'bad');
        }
      }
      if (isBackroom(sim, b) && loot(sim, b) > 0 && dice(sim, 'burgle').chance(burglaryChance(sim, b.lot))) breakInHome(sim, b);
    }
  },
} satisfies Feature<Risks>;
