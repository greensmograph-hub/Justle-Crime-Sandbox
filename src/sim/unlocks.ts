/**
 * Which pages of the phone the player has earned. A page opens the first time its need is met and stays open for the
 * rest of the game. Map, Bag, Empire, Order, Help and You are always there, so nothing needed to open a page is ever
 * behind a closed one.
 *
 * Gangs, corner crews and precinct sergeants are found the same way: the phone and the map only know the ones the player
 * has run into.
 */
import { lotOf } from '../world/city';
import { GANGS, type Gang } from './data';
import { officers, rankName } from './precinct';
import { banksOf } from './heist';
import type { Feature } from './features';
import { denLots } from './gambling';
import type { Sim } from './sim';

export interface Unlocks {
  open: string[]; /** Everything is open, as in a test tour. */ all: boolean;
  /** Gangs run into, districts whose sergeant has been come across, and corners whose crew is known. */ gangs: Gang[]; cops: number[]; crews: number[];
  /** A game already under way has had what it knows worked out. */ surveyed: boolean;
}
export interface Unlock { page: string; /** What the player has to do, shown while it is closed. */ need: string; /** Said when it opens, if it is not a page of its own. */ news?: string; met(sim: Sim): boolean }

const places = (sim: Sim) => sim.owned().filter(b => sim.kind(b) !== 'home');
export const UNLOCKS: Unlock[] = [
  { page: 'People', need: 'Get to know somebody', met: s => s.state.people.some(p => p.met && !p.crew && p.job !== 'gang') || s.crew().length > 0 },
  { page: 'News', need: 'Wait for the first story to break', met: s => s.state.news.length > 0 || !!s.state.notices?.length },
  { page: 'Online', need: 'Set up a mining rig, phone wall or render node in one of your places', met: s => s.state.furn.some(f => f.kind === 'rig' || f.kind === 'node' || f.kind === 'phonewall') || s.state.online.coins > 0 || s.state.online.clicks > 0 },
  { page: 'Bank jobs', need: 'Hire your first crew member, or buy a bank tool', news: 'Bank jobs are on your phone, under Scores', met: s => { const h = s.state.x.heist; return banksOf(s.city).length > 0 && (s.state.x.unlocks.open.includes('Heist') || s.crew().length > 0 || h.cased.length > 0 || h.haul > 0 || (['drill', 'jammer', 'loot'] as const).some(k => s.state.bag[k] > 0 || s.state.hand?.item === k || s.state.trunk.some(c => c.item === k))); } },
  { page: 'Rivals', need: 'Run into a gang on its turf, or get a front or business', met: s => places(s).length > 0 || s.state.x.unlocks.gangs.length > 0 || s.state.x.unlocks.crews.length > 0 },
  { page: 'Smuggling', need: 'Meet the station master or the dockmaster, or run two businesses', met: s => places(s).length > 1 || (['rail', 'sea'] as const).some(v => { const id = s.state.x.smuggling.who[v]; return id >= 0 && (s.state.people[id].met || s.state.x.smuggling.open[v]); }) },
  { page: 'City', need: 'Buy a business outright', met: s => places(s).some(b => b.status === 'owned') || s.state.x.politics.influence > 0 },
  { page: 'Tables', need: 'Put a gambling table in one of your places', met: s => denLots(s).length > 0 || s.state.x.gambling.regulars.length > 0 || s.state.x.gambling.cars.length > 0 },
  { page: 'Feds', need: 'Draw federal attention', met: s => s.state.x.feds.known },
];

export const isOpen = (sim: Sim, page: string) => sim.state.x.unlocks.all || !UNLOCKS.some(u => u.page === page) || sim.state.x.unlocks.open.includes(page);
export const knownGang = (sim: Sim, g: Gang) => sim.state.x.unlocks.all || sim.state.x.unlocks.gangs.includes(g);
export const knownCop = (sim: Sim, district: number) => sim.state.x.unlocks.all || sim.state.x.unlocks.cops.includes(district);
export const knownCrew = (sim: Sim, corner: number) => sim.state.x.unlocks.all || sim.state.x.unlocks.crews.includes(corner);
/** Who holds a corner, as far as the player knows. */
export function seenHolder(sim: Sim, corner: number) { const f = sim.control(corner); return f > 0 && !knownGang(sim, f as Gang) ? -1 : f; }

export function seeGang(sim: Sim, g: Gang, tell = true) {
  const x = sim.state.x.unlocks; if (x.all || x.gangs.includes(g)) return;
  x.gangs.push(g); if (tell) sim.say(`You've run into the ${sim.factionName(g)}`, 'bad');
}
export function seeCop(sim: Sim, district: number, tell = true) {
  const x = sim.state.x.unlocks; if (x.all || x.cops.includes(district)) return;
  x.cops.push(district); if (tell) sim.say(`You know who runs this precinct now: ${rankName(officers(sim)[district])}`, 'info');
}
export function seeCrew(sim: Sim, corner: number) { const x = sim.state.x.unlocks; if (!x.all && !x.crews.includes(corner)) x.crews.push(corner); }

/** Gangs, crews and sergeants the player has had dealings with, however they came about. */
function dealings(sim: Sim, tell: boolean) {
  const s = sim.state, r = s.x.rivals;
  for (const o of r.outfits) if (o.found || o.war || o.treaties.length || o.wants || r.talk?.gang === o.gang || o.members.some(m => s.people[m.who].met)) seeGang(sim, o.gang, tell);
  if (s.raid) seeGang(sim, s.raid.gang, tell);
  for (const c of r.crews) if (c.paid || c.calm || s.people[c.boss].met) seeCrew(sim, c.corner);
  officers(sim).forEach((o, d) => { if (o.met || o.rel !== 0 || o.favors > 0 || s.bribedUntil[d] > sim.now()) seeCop(sim, d, tell); });
}
/** A game from before this has been walked around in: what is close to the player's places is known. */
function survey(sim: Sim) {
  const x = sim.state.x.unlocks; if (x.surveyed) return;
  x.surveyed = true; if (sim.state.day < 2) return;
  const mine = sim.owned().map(b => sim.city.corners[sim.city.lots[lotOf(b.lot)].corner]);
  for (const c of sim.city.corners) {
    if (!mine.some(m => Math.abs(m.i - c.i) + Math.abs(m.j - c.j) <= 2)) continue;
    const f = sim.control(c.id); if (f > 0 && (GANGS as readonly number[]).includes(f)) seeGang(sim, f as Gang, false);
    if (sim.state.x.rivals.crews.some(q => !q.hustle && q.corner === c.id)) seeCrew(sim, c.id);
  }
  for (const m of mine) seeCop(sim, m.district, false);
}

/** Opens whatever has been earned. `tell` announces it, which a loaded save does not need. */
export function unlock(sim: Sim, tell = true) {
  const x = sim.state.x.unlocks; if (x.all) return;
  dealings(sim, tell);
  for (const u of UNLOCKS) if (!x.open.includes(u.page) && u.met(sim)) { x.open.push(u.page); if (tell) sim.say(u.news ?? `New on your phone (Tab): ${u.page}`, 'good'); }
}

export const unlocks: Feature<Unlocks> = {
  fresh: () => ({ open: [], all: false, gangs: [], cops: [], crews: [], surveyed: false }),
  ready: sim => { if (!sim.state.x.unlocks.all) survey(sim); unlock(sim, false); },
  flow: sim => unlock(sim),
};
