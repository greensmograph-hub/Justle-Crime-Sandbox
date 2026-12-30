import { lotOf } from '../world/city';
import { giveWeapon } from './arms';
import { specOf, BIZ, ITEMS, ITEM_KEYS, type Item } from './data';
import { pull } from './gambling';
import { BIG, apart, tipped, unitsNear } from './missions';
import { partyName, partyWhen, planParty } from './parties';
import { QUIRKS, notice, quirksOf } from './persona';
import type { Person, Result, Sim } from './sim';
import { isStraight } from './straight';
import { expectAt, meetingLot, whereToMeet } from './visits';

/** Everything a favor can buy beside an introduction and a word with the precinct, which are in sim.ts. After City of Gangsters. Those that find a place or a person return it, so it can be marked on the map. */
export type Found = Result & { lot?: number };
const ok = (text: string, lot?: number): Found => ({ ok: true, text, lot }), no = (text: string): Found => ({ ok: false, text });
const owes = (p: Person, n = 1) => (p.favors >= n ? null : no(n > 1 ? `${p.first} would have to owe you ${n} favors.` : `${p.first} doesn't owe you a favor.`));
const low = (k: Item) => ITEMS[k].name.toLowerCase();
/** How far somebody's knowledge of the neighborhood goes, in metres. */
const REACH = 260;

/** "What's going on around here?" */
export function askEvents(sim: Sim, p: Person): Found {
  const poor = owes(p); if (poor) return poor; const m = sim.state.x.missions; if (m.party?.going) return no(`"You're already going to ${partyName(sim, m.party)}."`);
  if (!m.party && !planParty(sim, sim.rng, p.lot) && !planParty(sim, sim.rng)) return no('"Nothing I know of."');
  const q = m.party!; p.favors--; q.going = true; return ok(`"${partyName(sim, q)}, ${partyWhen(sim, q)}. I'll tell them you're coming."`, q.place);
}
/** Shops close enough for this person to know, open for business and not in a gang. */
const around = (sim: Sim, p: Person) => sim.state.biz.filter(b => b.owner >= 0 && b.owner !== p.id && b.faction === -1 && b.status === 'free' && !sim.isClosed(b) && sim.kind(b) !== 'bank' && (apart(sim, b.lot, p.lot) < REACH || p.links.some(l => l.good && l.id === b.owner)));
export const buyersFor = (sim: Sim, p: Person, k: Item) => around(sim, p).filter(b => (b.demand[k] ?? 0) >= 2 && !(ITEMS[k].illegal && isStraight(sim, b))).sort((a, b) => b.demand[k]! * sim.price(b, k) - a.demand[k]! * sim.price(a, k));
export const sellersOf = (sim: Sim, p: Person, k: Item) => around(sim, p).filter(b => sim.spare(b, k) >= 2).sort((a, b) => sim.shelfPrice(a, k) - sim.shelfPrice(b, k));
/** Goods worth asking about: the player's own first for buyers, supplies for sellers. */
export const askable = (sim: Sim, p: Person, side: 'buy' | 'sell') => ITEM_KEYS.filter(k => (side === 'buy' ? buyersFor : sellersOf)(sim, p, k).length);
/** "Who's buying?" and "Who sells?" Whoever it is hears about the player too. */
export function askTrade(sim: Sim, p: Person, k: Item, side: 'buy' | 'sell'): Found {
  const poor = owes(p); if (poor) return poor; const b = (side === 'buy' ? buyersFor : sellersOf)(sim, p, k)[0]; if (!b) return no(`"Nobody I know ${side === 'buy' ? 'wants' : 'has'} ${low(k)}."`);
  const q = sim.state.people[b.owner]; p.favors--; sim.feel(q, 8, `${p.first} mentioned you`, false);
  return ok(side === 'buy' ? `"${sim.lotName(b.lot)} will take ${b.demand[k]} ${low(k)}. Tell ${q.first} I sent you."` : `"${sim.lotName(b.lot)} has ${sim.spare(b, k)} ${low(k)}, and ${q.first} is fair."`, b.lot);
}
/** Friends and family who already know the player, for better or worse. */
export const mutual = (sim: Sim, p: Person) => { const fresh = new Set(sim.introductions(p)); return p.links.filter(l => l.good).map(l => sim.state.people[l.id]).filter(q => q.met && !q.crew && q.rel < 40 && !fresh.has(q)); };
export function goodWord(sim: Sim, p: Person, q: Person): Found { const poor = owes(p); if (poor) return poor; p.favors--; sim.feel(q, 10, `${p.first} spoke up for you`, false); return ok(`${p.first} calls ${q.first} and says you're all right.`); }

/** "Who's looking for work?" Tells the player what they are like, too. */
export function askWorker(sim: Sim, p: Person): Found {
  const poor = owes(p); if (poor) return poor; const hotels = sim.state.x.missions.hotels, near = (q: Person) => apart(sim, q.lot, p.lot) - (p.links.some(l => l.good && l.id === q.id) ? 500 : 0);
  const q = sim.state.people.filter(x => x.job === 'street' && !x.crew && x !== p && x.rel > -8 && x.rel < sim.trustFor('hire', x) && !hotels.some(h => h.who === x.id)).sort((a, b) => near(a) - near(b))[0]; if (!q) return no('"Everybody I know has work."');
  p.favors--; sim.feel(q, Math.max(6, sim.trustFor('hire', q) - q.rel), `${p.first} says you pay on time`, false);
  // They were promised as ready to join, whatever mood they are in.
  q.rel = Math.max(q.rel, sim.trustFor('hire', q)); notice(sim, q); notice(sim, q);
  expectAt(sim, q); const spot = whereToMeet(sim, q);
  return ok(`"Talk to ${sim.name(q)}, ${spot ? (spot.public ? `they'll wait for you at ${spot.text}` : `at ${spot.text}. Knock, I'll say you're coming`) : `around ${sim.lotName(q.lot)}`}. ${quirksOf(q).map(k => QUIRKS[k].label).join(' and ')}."`, meetingLot(sim, q));
}
const tip = (sim: Sim, lot: number) => { sim.state.x.missions.tips[lot] = sim.now() + BIG.tipHours; };
/** "Who would sell up?" */
export function askShop(sim: Sim, p: Person): Found {
  const poor = owes(p); if (poor) return poor; const list = around(sim, p).filter(b => !tipped(sim, b.lot) && sim.state.people[b.owner].rel > -8).sort((a, b) => BIZ[sim.kind(b)].income / sim.buyValue(b) - BIZ[sim.kind(a)].income / sim.buyValue(a) + (sim.state.people[b.owner].rel - sim.state.people[a.owner].rel) / 400); if (!list.length) return no('"Nobody wants out right now."');
  const b = list[0], q = sim.state.people[b.owner]; p.favors--; tip(sim, b.lot); sim.feel(q, 5, `${p.first} mentioned you`, false); return ok(`"${sim.name(q)} at ${sim.lotName(b.lot)} is tired of it. Cheaper for four days, and easier to talk round."`, b.lot);
}
/** "Know an empty place?" */
export function askUnit(sim: Sim, p: Person): Found {
  const poor = owes(p); if (poor) return poor; const list = unitsNear(sim, p.lot, REACH, k => k !== 'penthouse').filter(u => !tipped(sim, u.place)); if (!list.length) return no('"Everything around here is taken."');
  const u = sim.rng.pick(list.slice(0, 30)); p.favors--; tip(sim, u.place); return ok(`"The ${sim.lotName(u.place)}. ${specOf(u).label}, going cheap for four days: ${cash(sim.unitCost(u.place))}."`, u.place);
}
/** "Where would tables do well?" For somebody whose shop is the player's front, and worth two favors. */
export function askTables(sim: Sim, p: Person): Found & { walk?: number } {
  const poor = owes(p, 2); if (poor) return poor; const seen = new Set<number>(), list = unitsNear(sim, p.lot, REACH, k => k !== 'penthouse' && k !== 'lockup').filter(u => { const l = lotOf(u.place); if (seen.has(l)) return false; seen.add(l); return true; }); if (!list.length) return no('"Not around here."');
  const best = list.map(u => ({ u, n: pull(sim, u.place) })).sort((a, b) => b.n - a.n)[0]; p.favors -= 2; tip(sim, best.u.place);
  return { ...ok(`"The ${sim.lotName(best.u.place)}. About ${Math.max(1, Math.round(best.n))} players an hour would find it, and it's going for ${cash(sim.unitCost(best.u.place))}."`, best.u.place), walk: best.n };
}
export type Gear = 'bat' | 'pistol' | 'rounds';
export const GEAR: Record<Gear, { label: string; favors: number }> = { bat: { label: 'A baseball bat', favors: 1 }, rounds: { label: '24 rounds', favors: 1 }, pistol: { label: 'A pistol', favors: 2 } };
export const gearFrom = (sim: Sim): Gear[] => { const w = sim.state.weapons; return [...(w.bat ? [] : ['bat' as const]), w.pistol ? 'rounds' : 'pistol']; };
export function askGear(sim: Sim, p: Person, g: Gear): Found {
  const poor = owes(p, GEAR[g].favors); if (poor) return poor; const w = sim.state.weapons; if (!gearFrom(sim).includes(g)) return no('You have one.');
  p.favors -= GEAR[g].favors; if (g === 'rounds') w.ammo += 24; else giveWeapon(sim, g, g === 'pistol' ? 12 : 0); return ok(`"You didn't get it from me."`);
}
const cash = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
