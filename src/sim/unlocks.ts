/**
 * Which pages of the phone the player has earned. A page opens the first time its need is met and stays open for the
 * rest of the game. Map, Bag, Empire, Order, Help and You are always there, so nothing needed to open a page is ever
 * behind a closed one.
 */
import { banksOf } from './heist';
import type { Feature } from './features';
import { denLots } from './gambling';
import { computers } from './hacking';
import type { Sim } from './sim';

export interface Unlocks { open: string[]; /** Everything is open, as in a test tour. */ all: boolean }
export interface Unlock { page: string; /** What the player has to do, shown while it is closed. */ need: string; met(sim: Sim): boolean }

const places = (sim: Sim) => sim.owned().filter(b => sim.kind(b) !== 'home');
export const UNLOCKS: Unlock[] = [
  { page: 'People', need: 'Get to know somebody', met: s => s.state.people.some(p => p.met && !p.crew && p.job !== 'gang') },
  { page: 'News', need: 'Wait for the first story to break', met: s => s.state.news.length > 0 },
  { page: 'Online', need: 'Set up a computer or a phone wall in one of your places', met: s => computers(s).length > 0 || s.state.furn.some(f => f.kind === 'rig' || f.kind === 'node' || f.kind === 'phonewall') || s.state.online.coins > 0 || s.state.online.clicks > 0 },
  { page: 'Heist', need: 'Hire your first crew member, or buy a bank tool', met: s => { const h = s.state.x.heist; return banksOf(s.city).length > 0 && (s.crew().length > 0 || h.cased.length > 0 || h.haul > 0 || (['drill', 'jammer', 'loot'] as const).some(k => s.state.bag[k] > 0 || s.state.hand?.item === k || s.state.trunk.some(c => c.item === k))); } },
  { page: 'Rivals', need: 'Get a front or buy a business', met: s => places(s).length > 0 || s.state.x.rivals.outfits.some(o => o.war > 0 || o.found) },
  { page: 'Smuggling', need: 'Meet the station master or the dockmaster, or run two businesses', met: s => places(s).length > 1 || (['rail', 'sea'] as const).some(v => { const id = s.state.x.smuggling.who[v]; return id >= 0 && (s.state.people[id].met || s.state.x.smuggling.open[v]); }) },
  { page: 'City', need: 'Buy a business outright', met: s => places(s).some(b => b.status === 'owned') || s.state.x.politics.influence > 0 },
  { page: 'Tables', need: 'Put a gambling table in one of your places', met: s => denLots(s).length > 0 || s.state.x.gambling.regulars.length > 0 || s.state.x.gambling.cars.length > 0 },
  { page: 'Feds', need: 'Draw federal attention', met: s => s.state.x.feds.known },
];

export const isOpen = (sim: Sim, page: string) => sim.state.x.unlocks.all || !UNLOCKS.some(u => u.page === page) || sim.state.x.unlocks.open.includes(page);
/** Opens whatever has been earned. `tell` announces it, which a loaded save does not need. */
export function unlock(sim: Sim, tell = true) {
  const x = sim.state.x.unlocks; if (x.all) return;
  for (const u of UNLOCKS) if (!x.open.includes(u.page) && u.met(sim)) { x.open.push(u.page); if (tell) sim.say(`New on your phone (Tab): ${u.page}`, 'good'); }
}

export const unlocks: Feature<Unlocks> = {
  fresh: () => ({ open: [], all: false }),
  ready: sim => unlock(sim, false),
  flow: sim => unlock(sim),
};
