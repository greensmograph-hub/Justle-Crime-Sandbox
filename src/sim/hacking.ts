/**
 * Break-ins over the wire. Every computer is a way into your one online account, so each rolls its own chance of being hacked
 * until it has anti-virus of its own. Hackers take some of one thing: coin, clicks, or frames off the render in progress.
 */
import { clamp, hashSeed, Rng } from '../core/rng';
import { ONLINE } from './data';
import type { Feature } from './features';
import { workload } from './online';
import type { Furn, Result, Sim } from './sim';

export const HACK = {
  /** Chance a day that one unprotected computer is broken into. It gets left alone for `rest` hours after. */ daily: 0.1, rest: 24,
  antivirus: 150,
  /** Share taken of what there is. */ coin: [0.2, 0.4] as [number, number], clicks: [0.25, 0.5] as [number, number], frames: [0.25, 0.5] as [number, number],
  /** Below this there is nothing worth taking. */ least: { coin: 0.25, clicks: 10, frames: 20 },
};
export interface Break { computer: number; lot: number; at: number; day: number; text: string }
export interface Hacking {
  /** Break-ins, newest first. */ log: Break[];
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
export const unprotected = (sim: Sim) => computers(sim).filter(f => !f.av);

export function installAntivirus(sim: Sim, id: number): Result {
  const s = sim.state, pc = computers(sim).find(f => f.id === id);
  if (!pc) return { ok: false, text: 'That computer is gone.' };
  if (pc.av) return { ok: false, text: 'This computer is already protected.' };
  if (s.bank + s.dirty < HACK.antivirus) return { ok: false, text: `Anti-virus costs $${HACK.antivirus}.` };
  // Clean money first, then cash, like the power bill.
  const fromBank = Math.min(s.bank, HACK.antivirus); s.bank -= fromBank; s.dirty -= HACK.antivirus - fromBank;
  pc.av = true;
  return { ok: true, text: 'Anti-virus installed on this computer.' };
}

export const hacking = {
  // The chart starts with the fortnight before you bought in, ending on today's price.
  fresh: (state): Hacking => {
    const rng = new Rng(hashSeed(`coin ${state.seed}`)), prices = [state.online?.coinPrice ?? ONLINE.coinPrice];
    while (prices.length < 14) prices.unshift(clamp(prices[0] * Math.exp(rng.range(-0.14, 0.14)), ...ONLINE.coinRange));
    return { log: [], unseen: {}, prices };
  },
  hour(sim) {
    const s = sim.state, h = s.x.hacking, chance = 1 - (1 - HACK.daily) ** (1 / 24);
    for (const pc of unprotected(sim)) {
      const b = sim.bizAt(pc.lot); if (!b || sim.isClosed(b)) continue;
      if (h.log.some(l => l.computer === pc.id && sim.now() - l.at < HACK.rest)) continue;
      // Its own dice, so that having a computer changes nothing else that happens in the city.
      const rng = new Rng(hashSeed(`hack ${sim.city.seed} ${Math.floor(sim.now())} ${pc.id}`));
      if (rng.chance(chance)) breakIn(sim, pc, rng);
    }
  },
  day(sim) { const p = sim.state.x.hacking.prices; p.push(sim.state.online.coinPrice); if (p.length > 14) p.splice(0, p.length - 14); },
} satisfies Feature<Hacking>;
