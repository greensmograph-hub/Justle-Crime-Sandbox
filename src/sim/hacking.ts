/**
 * Break-ins over the wire. Every computer is a way into your one online account, so each rolls its own chance of being hacked.
 * The more the machines on it make, the likelier that is. Anti-virus is a daily subscription in levels, and crew on cyber
 * security help, but no computer is ever completely safe. Hackers take coin, clicks, or frames off the render in progress.
 */
import { clamp, hashSeed, Rng } from '../core/rng';
import { away } from './crew';
import { share } from './schedule';
import { ONLINE } from './data';
import type { Feature } from './features';
import { wiring, type Machine } from './hardware';
import { workload, hasKiosk } from './online';
import { tierHack, tierOutput } from './tiers';
import type { Furn, Result, Sim } from './sim';

export const HACK = {
  /** Chance a day for a computer with nothing on it and no protection, and for each `per` dollars a day its machines make, one point more. */ base: 0.05, per: 50, most: 0.25,
  /** Roughly what each machine makes in a day. */ makes: { rig: 90, node: 130, phonewall: 700, burner: 100 } as Record<Machine, number>,
  /** Each level of anti-virus costs `fee` a day and leaves `cut` of the risk. */ av: { levels: 3, fee: 10, cut: 0.5 },
  /** Each crew member on cyber security at the place leaves `cut` of the risk, and only so many can help. */ hacker: { cut: 0.65, most: 2 },
  /** No computer is ever safer than this. A broken-into one is left alone for `rest` hours. */ floor: 0.01, rest: 24,
  /** Share taken of what there is. */ coin: [0.2, 0.4] as [number, number], clicks: [0.25, 0.5] as [number, number], frames: [0.25, 0.5] as [number, number],
  /** Below this there is nothing worth taking. */ least: { coin: 0.25, clicks: 10, frames: 20 },
};
export interface Break { computer: number; lot: number; at: number; day: number; text: string }
export interface Hacking {
  /** Break-ins, newest first. */ log: Break[]; /** Programs that have arrived on the desktop. */ apps?: Partial<Record<Program, boolean>>;
  /** Computer to a break-in nobody has seen on its screen yet. */ unseen: Record<number, string>;
  /** What coin was worth each morning, oldest first, for the chart. */ prices: number[];
}

/** Takes something through this computer. Says what, or nothing when there was nothing to take. */
export function breakIn(sim: Sim, pc: Furn, rng: Rng): string | null {
  const o = sim.state.online, h = sim.state.x.hacking, gig = workload(sim), done = gig ? gig.frames - gig.left : 0;
  const loot = [...(o.coins >= HACK.least.coin ? ['coin' as const] : []), ...(o.clicks >= HACK.least.clicks ? ['clicks' as const] : []), ...(done >= HACK.least.frames ? ['frames' as const] : [])];
  if (!loot.length) return null;
  const what = rng.pick(loot), share = rng.range(...HACK[what]);
  let took: string;
  if (what === 'coin') { const n = o.coins * share; o.coins -= n; took = `${n.toFixed(2)} coins`; }
  else if (what === 'clicks') { const n = Math.ceil(o.clicks * share); o.clicks -= n; took = `${n} clicks`; }
  else { const n = Math.ceil(done * share); gig!.left += n; took = `${n} rendered frames for ${gig!.client}`; }
  const text = `Hackers got into your computer at ${sim.lotName(pc.lot)} and took ${took}.`;
  h.log.unshift({ computer: pc.id, lot: pc.lot, at: sim.now(), day: sim.state.day, text }); h.log.length = Math.min(h.log.length, 12);
  h.unseen[pc.id] = text;
  sim.say(text, 'bad');
  return text;
}

export const computers = (sim: Sim) => sim.state.furn.filter(f => f.kind === 'computer');
/** The programs that are not on a computer until there is a use for them. Once on, they stay. */
export type Program = 'coin' | 'clicks' | 'gigs' | 'virus';
const INSTALLED: Record<Program, string> = { coin: 'CoinTrader 98 is now on your computer', clicks: 'ClickBroker is now on your computer', gigs: 'RenderMail is now on your computer', virus: 'ShieldGuard 2000 is now on your computer: there is something on it worth hacking' };
export function installed(sim: Sim, app: Program) {
  const s = sim.state, h = s.x.hacking; if (h.apps?.[app]) return true;
  const has = (...kinds: string[]) => s.furn.some(f => kinds.includes(f.kind));
  const owns = (kind: 'rig' | 'phonewall' | 'node') => has(kind) || s.crates.some(c => c.furn === kind);
  if (app === 'clicks') return owns('phonewall') || s.online.clicks > 0;
  if (app === 'gigs') return owns('node') || s.online.rep > 0 || s.online.gigs.some(j => j.taken);
  // A rig or coin in hand is crypto. Anything hackers would want, or a save that already guards against them, is the rest.
  return app === 'coin' ? owns('rig') || s.online.coins > 0 || hasKiosk(sim)
    : has('rig', 'phonewall', 'node', 'burner') || s.online.coins > 0 || h.log.length > 0 || computers(sim).some(pc => pc.av || pc.subs);
}
/** Keeps a program once it has arrived, and says so the once. */
function install(sim: Sim) {
  for (const app of ['coin', 'clicks', 'gigs', 'virus'] as const) if (!sim.state.x.hacking.apps?.[app] && installed(sim, app)) { (sim.state.x.hacking.apps ??= {})[app] = true; sim.say(`${INSTALLED[app]}.`); }
}
/** Anti-virus on this computer, 0 to 3. A licence bought outright in an older save counts as the first level. */
export const avLevel = (pc: Furn) => Math.min(HACK.av.levels, (pc.av ? 1 : 0) + (pc.subs ?? 0));
export const unprotected = (sim: Sim) => (installed(sim, 'virus') ? computers(sim) : []).filter(f => !avLevel(f));
/** Dollars a day, roughly, that the machines on this computer make. */
export function pcMakes(sim: Sim, pc: Furn, host = wiring(sim).host): number {
  return sim.state.furn.reduce((n, f) => n + (host.get(f.id) === pc.id ? HACK.makes[f.kind as Machine] * tierOutput(f.kind, f.tier) : 0), 0);
}
export const cyberCrew = (sim: Sim, lot: number) => sim.state.people.filter(p => p.crew === 'hacker' && p.post === lot && !away(sim, p)).length;
/** How much of a day they cover between them, counted in whole days. */
const cover = (sim: Sim, lot: number) => sim.state.people.reduce((n, p) => n + (p.crew === 'hacker' && p.post === lot && !away(sim, p) ? share(sim, p) : 0), 0);
/** The chance a day that this computer is broken into. */
export function hackRisk(sim: Sim, pc: Furn, host = wiring(sim).host): number {
  if ((sim.state.x.brokers?.cyberShield ?? -1) >= sim.state.day) return 0;
  const bare = Math.min(HACK.most, (HACK.base + pcMakes(sim, pc, host) / HACK.per / 100) * tierHack(pc.tier));
  return Math.max(HACK.floor, bare * HACK.av.cut ** avLevel(pc) * HACK.hacker.cut ** Math.min(HACK.hacker.most, cover(sim, pc.lot)));
}
export const riskText = (chance: number) => `${chance < 0.095 ? Math.round(chance * 1000) / 10 : Math.round(chance * 100)}%`;
/** What all the anti-virus subscriptions cost a day. */
export const avBill = (sim: Sim) => computers(sim).reduce((n, f) => n + (f.subs ?? 0) * HACK.av.fee, 0);

/** Clean money first, then cash, like the power bill. */
function pay(sim: Sim, n: number) {
  const s = sim.state, fromBank = Math.min(s.bank, n); s.bank -= fromBank; s.dirty -= n - fromBank;
}
/** One level more. The first day is paid now, then every morning. */
export function addAntivirus(sim: Sim, id: number): Result {
  const s = sim.state, pc = computers(sim).find(f => f.id === id);
  if (!pc) return { ok: false, text: 'That computer is gone.' };
  if (avLevel(pc) >= HACK.av.levels) return { ok: false, text: 'This computer already has all the protection there is.' };
  if (s.bank + s.dirty < HACK.av.fee) return { ok: false, text: `Anti-virus costs $${HACK.av.fee} a day for each level.` };
  pay(sim, HACK.av.fee); pc.subs = (pc.subs ?? 0) + 1;
  return { ok: true, text: `Anti-virus level ${avLevel(pc)}. $${pc.subs * HACK.av.fee} a day for this computer.` };
}
export function cutAntivirus(sim: Sim, id: number): Result {
  const pc = computers(sim).find(f => f.id === id);
  if (!pc?.subs) return { ok: false, text: 'Nothing to cancel here.' };
  if (!--pc.subs) delete pc.subs;
  return { ok: true, text: avLevel(pc) ? `Down to level ${avLevel(pc)}.` : 'Anti-virus cancelled.' };
}

export const hacking = {
  // The chart starts with the fortnight before you bought in, ending on today's price.
  fresh: (state): Hacking => {
    const rng = new Rng(hashSeed(`coin ${state.seed}`)), prices = [state.online?.coinPrice ?? ONLINE.coinPrice];
    while (prices.length < 14) prices.unshift(clamp(prices[0] * Math.exp(rng.range(-0.14, 0.14)), ...ONLINE.coinRange));
    return { log: [], unseen: {}, prices };
  },
  hour(sim) {
    const pcs = computers(sim); if (!pcs.length) return;
    install(sim); if (!installed(sim, 'virus')) return;
    const h = sim.state.x.hacking, host = wiring(sim).host;
    for (const pc of pcs) {
      const b = sim.bizAt(pc.lot); if (!b || sim.isClosed(b)) continue;
      if (h.log.some(l => l.computer === pc.id && sim.now() - l.at < HACK.rest)) continue;
      // Its own dice, so that having a computer changes nothing else that happens in the city.
      const rng = new Rng(hashSeed(`hack ${sim.city.seed} ${Math.floor(sim.now())} ${pc.id}`));
      if (rng.chance(1 - (1 - hackRisk(sim, pc, host)) ** (1 / 24))) breakIn(sim, pc, rng);
    }
  },
  day(sim) {
    const s = sim.state, p = s.x.hacking.prices; p.push(s.online.coinPrice); if (p.length > 14) p.splice(0, p.length - 14);
    for (const pc of computers(sim)) {
      if (!pc.subs) continue;
      const fee = pc.subs * HACK.av.fee;
      if (s.bank + s.dirty >= fee) pay(sim, fee);
      else { delete pc.subs; sim.say(`The anti-virus at ${sim.lotName(pc.lot)} lapsed. You could not pay for it.`, 'bad'); }
    }
  },
} satisfies Feature<Hacking>;
