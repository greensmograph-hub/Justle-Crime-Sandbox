import type { Rng } from '../core/rng';
import { floorCrates, safeOf, safeCash, safesIn, takeKept, stow } from './cash';
import { BAR, HOUSE, ITEMS, ITEM_KEYS } from './data';
import type { Den, Gambler } from './gambling';
import { money } from '../core/money';
import { playerInside } from './risks';
import type { Result, Sim } from './sim';

/**
 * Trouble at the tables. Some regulars are thieves or cheats, and too much drink makes others a problem. Cameras, guards
 * and a sharp manager catch them. A guard walks them out quietly; without one the decision is yours.
 */
export type Crook = 'thief' | 'cheat';
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

export const camerasIn = (sim: Sim, lot: number) => sim.state.furn.filter(f => f.lot === lot && f.kind === 'camera').length;
export const guardsAt = (sim: Sim, lot: number) => { const b = sim.bizAt(lot); return b ? sim.guards(b).length : 0; };
/** Chance in an hour that somebody who is up to something is spotted. Player presence helps, though less than a guard or camera. */
export const spotChance = (sim: Sim, lot: number, eye: number) => Math.min(0.85, HOUSE.spot + Math.min(2, camerasIn(sim, lot)) * HOUSE.camera + Math.min(2, guardsAt(sim, lot)) * HOUSE.guard + (playerInside(sim, lot) ? HOUSE.guard * 0.6 : 0) + eye * 0.25);
/** Rolls what kind of customer a new regular really is. */
export function rollCrook(rng: Rng): Crook | null { const r = rng.next(); return r < HOUSE.thieves ? 'thief' : r < HOUSE.thieves + HOUSE.cheats ? 'cheat' : null; }

/** What a thief got away with this hour, or nothing. Cash in the open goes first; a safe is very rarely opened. */
function steal(sim: Sim, rng: Rng, lot: number, g: Gambler): void {
  if (playerInside(sim, lot)) return;
  if (!rng.chance(HOUSE.steals * (g.exposed ? 0.5 : 1) * Math.max(0.25, 1 - guardsAt(sim, lot) * 0.3))) return;
  const b = sim.bizAt(lot)!, floor = floorCrates(sim, lot).reduce((n, c) => n + c.n, 0), goods = ITEM_KEYS.filter(k => ITEMS[k].illegal && b.store[k] > 0);
  const take = rng.int(...HOUSE.take);
  if (floor > 0 && (!goods.length || rng.chance(0.75))) { const n = takeKept(sim, lot, take, false); g.stolen = (g.stolen ?? 0) + n; g.missing = (g.missing ?? 0) + n; return; }
  if (goods.length) { const k = goods.sort((a, c) => ITEMS[c].price - ITEMS[a].price)[0], n = Math.min(b.store[k], rng.int(1, 4)); b.store[k] -= n; g.stolen = (g.stolen ?? 0) + n * ITEMS[k].price; g.missing = (g.missing ?? 0) + n * ITEMS[k].price; return; }
  if (safesIn(sim, lot) && safeCash(sim, lot) > 0 && rng.chance(HOUSE.crack)) { const n = Math.min(safeCash(sim, lot), take); safeOf(sim, lot).cash -= n; g.stolen = (g.stolen ?? 0) + n; g.missing = (g.missing ?? 0) + n; }
}
/** Gives back what was taken: into the safe or onto a rack if there is one. */
function giveBack(sim: Sim, g: Gambler, share = 1) {
  const n = Math.round((g.stolen ?? 0) * share); if (n > 0) stow(sim, g.den, n); g.stolen = 0; return n;
}
function bar(sim: Sim, g: Gambler, days: number) {
  const G = sim.state.x.gambling; G.regulars = G.regulars.filter(x => x !== g); G.barred[g.who] = sim.state.day + days;
}

/** One open hour in a house: theft, getting caught, and drink. */
export function troubleHour(sim: Sim, rng: Rng, lot: number, d: Den, eye: number) {
  const G = sim.state.x.gambling, b = sim.bizAt(lot)!, pouring = b.store.topshelf >= 1 || b.store.hooch >= 1;
  for (const g of [...G.regulars]) {
    if (g.den !== lot || !g.here) continue;
    const p = sim.state.people[g.who], name = sim.name(p), guarded = guardsAt(sim, lot) > 0;
    if (g.crook === 'thief') steal(sim, rng, lot, g);
    // A cheat gives themselves away by playing; a thief by having taken something.
    if (g.crook && !g.exposed && (g.crook === 'cheat' || (g.stolen ?? 0) > 0) && rng.chance(spotChance(sim, lot, eye))) {
      g.exposed = true; sim.bump('caught');
      const how = camerasIn(sim, lot) ? 'The camera caught' : guarded ? 'Your guard caught' : 'Somebody saw';
      if (guarded) { const n = giveBack(sim, g); bar(sim, g, HOUSE.barred); sim.say(`${how} ${name} ${g.crook === 'thief' ? 'stealing' : 'cheating'} at ${sim.lotName(lot)}. Your guard walked them out${n ? ` and got ${money(n)} back` : ''}.`, 'good'); continue; }
      sim.say(`${how} ${name} ${g.crook === 'thief' ? 'stealing' : 'cheating'} at ${sim.lotName(lot)}. Decide what happens to them.`, 'bad');
    }
    if (pouring && !g.drunk && rng.chance((d.free ? HOUSE.drunkFree : HOUSE.drunk) * (sim.has(lot, 'housebar') ? BAR.drunk : 1))) {
      g.drunk = true;
      if (guarded) { g.here = false; g.drunk = false; sim.say(`${name} had too much. Your guard saw them home.`); continue; }
      sim.say(`${name} is drunk at ${sim.lotName(lot)}. Do something before it turns ugly.`, 'bad');
    } else if (g.drunk && rng.chance(HOUSE.brawl)) {
      d.name = Math.max(0, d.name - 6); sim.crime(sim.district(lot), 3); g.drunk = false; g.here = false;
      for (const c of floorCrates(sim, lot).slice(0, 1)) { const n = Math.min(c.n, rng.int(20, 120)); takeKept(sim, lot, n, false); }
      sim.say(`${name} started a fight at ${sim.lotName(lot)}. The room emptied for a while and money went missing in the noise.`, 'bad');
    }
  }
}
/** In the morning, what is missing and nobody saw. */
export function missingReport(sim: Sim, lot: number) {
  const n = sim.state.x.gambling.regulars.filter(g => g.den === lot).reduce((n, g) => { const m = g.missing ?? 0; g.missing = 0; return n + m; }, 0);
  if (n > 0) sim.say(`${money(n)} worth is missing from ${sim.lotName(lot)}.${camerasIn(sim, lot) || guardsAt(sim, lot) ? '' : ' A camera or a guard would show who took it.'}`, 'bad');
}

// ---------- your call: a thief or a cheat ----------
export function ejectCrook(sim: Sim, g: Gambler): Result {
  const p = sim.state.people[g.who]; if (!g.exposed) return no('You have nothing on them.');
  const n = giveBack(sim, g, 0.75); bar(sim, g, HOUSE.barred); sim.feel(p, -6, 'You threw them out for what they did');
  return ok(`${p.first} turns out their pockets and leaves.${n ? ` You got ${money(n)} back.` : ''}`);
}
/** Gets everything back and more, but it is violence, and somebody may see it. */
export function roughUp(sim: Sim, g: Gambler): Result {
  const p = sim.state.people[g.who]; if (!g.exposed) return no('You have nothing on them.');
  const n = giveBack(sim, g), extra = sim.rng.int(20, 90); sim.state.dirty += extra; bar(sim, g, 40); sim.feel(p, -20, 'You beat them in your back room'); sim.crime(sim.district(g.den), 12);
  return ok(`${p.first} won't be back. You took ${money(n + extra)} off them.`);
}
/** Keep them coming and make them pay: what they took becomes a debt, to be settled like any other. */
export function bookIt(sim: Sim, g: Gambler): Result {
  const p = sim.state.people[g.who]; if (!g.exposed) return no('You have nothing on them.');
  const owed = Math.round((g.stolen ?? 0) * 2 + 200); g.debt += owed; g.stolen = 0; g.crook = null; g.exposed = false; g.stuck = sim.state.day; g.here = false; sim.feel(p, -8, 'You put what they took on their slate');
  return ok(`${p.first} now owes you ${money(g.debt)}, and won't try that again.`);
}

// ---------- your call: a drunk ----------
export function cutOff(sim: Sim, g: Gambler): Result {
  const p = sim.state.people[g.who]; if (!g.drunk) return no(`${p.first} is sober.`);
  g.drunk = false;
  if (sim.rng.chance(0.3)) { g.here = false; sim.feel(p, -5, 'You cut them off'); return ok(`${p.first} takes it badly and walks out.`); }
  sim.feel(p, -2, 'You cut them off'); return ok(`${p.first} grumbles and switches to water.`);
}
export function callCab(sim: Sim, g: Gambler): Result {
  const p = sim.state.people[g.who]; if (!g.drunk) return no(`${p.first} is sober.`);
  if (sim.state.dirty < HOUSE.cab) return no(`A cab is ${money(HOUSE.cab)}.`);
  sim.state.dirty -= HOUSE.cab; g.drunk = false; g.here = false; sim.feel(p, 4, 'You got them home safe');
  return ok(`${p.first} is poured into a cab. They will remember that.`);
}
export function sleepItOff(sim: Sim, g: Gambler): Result {
  const p = sim.state.people[g.who]; if (!g.drunk) return no(`${p.first} is sober.`);
  if (!sim.has(g.den, 'sofa')) return no('There is no sofa here.');
  g.drunk = false; g.here = false; sim.feel(p, 3, 'You let them sleep it off');
  return ok(`${p.first} is snoring on the sofa.`);
}
export const trouble = (g: Gambler): 'thief' | 'cheat' | 'drunk' | null => (g.exposed && g.crook ? g.crook : g.drunk && g.here ? 'drunk' : null);
