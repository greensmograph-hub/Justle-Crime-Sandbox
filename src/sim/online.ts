import { clamp, type Rng } from '../core/rng';
import { noteSold, OWN } from './tally';
import { BIZ, FURN, ONLINE, TRADE_PACE } from './data';
import { wiring } from './hardware';
import { skillPace } from './skills';
import { tierCapacity, tierHeat, tierOutput } from './tiers';
import { betterBy, workPace } from './upgrades';
import type { Biz, Result, Sim } from './sim';

/** Money made over the wire: mined coin, clicks from phone walls, and contracts for render nodes. Plain functions over the Sim's state. */
export interface Gig { id: number; client: string; frames: number; left: number; pay: number; /** Days allowed, then the hour it is due once taken. */ days: number; due: number; taken: boolean }
export interface Online {
  coins: number; coinPrice: number; coinWas: number; bought: number;
  clicks: number; /** What ad networks pay, 0 to 1. Dumping clicks wears it down. */ clickRate: number; /** Shop to the hour its hype ends. */ hype: Record<number, number>;
  gigs: Gig[]; nextGig: number; rep: number; /** The power was cut because nobody paid. */ dark: boolean;
}
export const newOnline = (): Online => ({ coins: 0, coinPrice: ONLINE.coinPrice, coinWas: ONLINE.coinPrice, bought: 0, clicks: 0, clickRate: 1, hype: {}, gigs: [], nextGig: 1, rep: 0, dark: false });

const CLIENTS = ['Megablock Pictures', 'Channel 9 graphics desk', 'Hoverline adverts', 'Ask Ada demo reel', 'Surge Cola spot', 'a music video director', 'an architect downtown', 'a kaiju movie nobody will see'];
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const cash = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/** How fast rigs and nodes run in a room: too many without air conditioning slows them all. */
export function cooling(sim: Sim, lot: number) {
  let hot = 0, room = ONLINE.roomCooling;
  for (const f of sim.state.furn) if (f.lot === lot) { if (FURN[f.kind].runs) hot += tierHeat(f.kind, f.tier); else if (f.kind === 'cooler') room += ONLINE.coolerCooling * tierCapacity('cooler', f.tier); }
  return { hot: Math.round(hot * 10) / 10, room: Math.round(room * 10) / 10, pace: hot > room ? room / hot : 1 };
}
export const workload = (sim: Sim) => sim.state.online.gigs.find(g => g.taken && g.left > 0);

/** Called as time passes, often in tiny steps. */
export function runOnline(sim: Sim, hours: number) {
  const s = sim.state, o = s.online, pace = new Map<number, number>(); let coins = 0, frames = 0, bill = 0;
  const busy = !!workload(sim), on = s.furn.some(f => FURN[f.kind].runs) ? wiring(sim).on : null;
  for (const f of s.furn) {
    const { runs } = FURN[f.kind]; if (!runs || (f.kind === 'node' && !busy) || !on!.has(f.id)) continue;
    const b = sim.bizAt(f.lot); if (!b || sim.isClosed(b)) continue;
    if (!pace.has(f.lot)) pace.set(f.lot, cooling(sim, f.lot).pace);
    const k = pace.get(f.lot)! * (BIZ[sim.kind(b)].works === f.kind ? TRADE_PACE : 1) * skillPace(sim, f.kind) * workPace(sim, f.lot) * betterBy(sim, f) * tierOutput(f.kind, f.tier) * (hours / 24);
    bill += runs.power * (hours / 24);
    if (f.kind === 'rig') coins += ONLINE.coinsPerDay * k; else frames += ONLINE.framesPerDay * k;
  }
  if (!bill) return;
  // The power company takes clean money first, then cash.
  if (s.bank + s.dirty < bill) { if (!o.dark) { o.dark = true; sim.say('The power was cut off. You could not pay for your rigs and nodes.', 'bad'); } return; }
  o.dark = false;
  const fromBank = Math.min(s.bank, bill); s.bank -= fromBank; s.dirty -= bill - fromBank;
  o.coins += coins;
  for (let g = workload(sim); g && frames > 0; g = workload(sim)) {
    const n = Math.min(frames, g.left); g.left -= n; frames -= n;
    if (g.left > 1e-6) continue;
    g.left = 0; o.gigs = o.gigs.filter(x => x !== g); o.rep = Math.min(10, o.rep + 1); s.bank += g.pay;
    s.stats.renders = (s.stats.renders ?? 0) + 1;
    sim.say(`Render delivered to ${g.client}. ${cash(g.pay)} to the bank.`, 'good');
  }
}

/** Once a day: the coin market moves, ad networks forget, and new contracts come in. */
export function dailyOnline(sim: Sim, rng: Rng) {
  const s = sim.state, o = s.online, [lo, hi] = ONLINE.coinRange, now = sim.now();
  const wild = rng.next(), jolt = wild < 0.04 ? -0.6 : wild > 0.965 ? 0.55 : 0;
  o.coinWas = o.coinPrice; o.bought = 0;
  o.coinPrice = clamp(o.coinPrice * Math.exp(rng.range(-0.16, 0.16) + Math.log(ONLINE.coinPrice / o.coinPrice) * 0.12 + jolt), lo, hi);
  if (jolt) {
    s.news.unshift(`Day ${s.day}: Coin ${jolt < 0 ? 'crashes' : 'soars'} to ${cash(o.coinPrice)}`); s.news.length = Math.min(s.news.length, 14);
    if (o.coins >= 1) sim.say(`Coin ${jolt < 0 ? 'crashed' : 'jumped'} to ${cash(o.coinPrice)} overnight`, jolt < 0 ? 'bad' : 'good');
  }
  o.clickRate += (1 - o.clickRate) * 0.35;
  for (const k in o.hype) if (o.hype[k] <= now) delete o.hype[k];
  for (const g of o.gigs) if (g.taken && g.due < now) { o.rep = Math.max(0, o.rep - 2); sim.say(`You missed the deadline for ${g.client}. Word gets around.`, 'bad'); }
  o.gigs = o.gigs.filter(g => g.taken && g.due >= now);
  for (let k = 0; k < 3; k++) {
    const frames = Math.round(rng.range(140, 340) * (1 + o.rep * 0.45) / 10) * 10, days = rng.int(2, 4);
    o.gigs.push({ id: o.nextGig++, client: rng.pick(CLIENTS), frames, left: frames, days, due: 0, taken: false, pay: Math.round(frames * ONLINE.framePay * rng.range(0.85, 1.2) * (days === 2 ? 1.12 : 1)) });
  }
}

// ---------- coin ----------
export function sellCoins(sim: Sim, n: number): Result {
  const o = sim.state.online; n = Math.min(n, o.coins);
  if (n < 0.01) return no('Your wallet is empty.');
  const got = n * o.coinPrice * (1 - ONLINE.exchangeFee); o.coins -= n; sim.state.bank += got;
  return ok(`Sold ${n.toFixed(2)} coins. ${cash(got)} to the bank.`);
}
/** Owning a mine gets you a kiosk that takes cash and asks nothing, up to a limit each day. */
export const hasKiosk = (sim: Sim) => sim.state.biz.some(b => b.status === 'owned' && b.faction === 0 && sim.kind(b) === 'miner' && !sim.isClosed(b));
export function buyCoins(sim: Sim, n: number): Result {
  const s = sim.state, o = s.online;
  if (!hasKiosk(sim)) return no('You need to own a crypto mine for that.');
  n = Math.floor(Math.min(n, s.dirty, ONLINE.kioskCap - o.bought));
  if (n < 1) return no(s.dirty < 1 ? 'No cash.' : 'The kiosk is full for today.');
  const coins = (n * (1 - ONLINE.kioskFee)) / o.coinPrice; s.dirty -= n; o.bought += n; o.coins += coins;
  return ok(`${cash(n)} in cash became ${coins.toFixed(2)} coins.`);
}

// ---------- clicks ----------
/** What the ad networks would pay for this many clicks. Each one sold lowers the rate until they forget. */
export function clickQuote(sim: Sim, n: number) { const o = sim.state.online, end = Math.max(0.3, o.clickRate - n * ONLINE.clickWear); return { pay: n * ONLINE.clickPay * ((o.clickRate + end) / 2), end }; }
export function sellClicks(sim: Sim, n: number): Result {
  const o = sim.state.online; n = Math.floor(Math.min(n, o.clicks));
  if (n < 1) return no('No clicks to sell.');
  const { pay, end } = clickQuote(sim, n); o.clicks -= n; o.clickRate = end; sim.state.dirty += pay; noteSold(sim, OWN, null, 0, pay);
  return ok(`${n} clicks sold to ad networks for ${cash(pay)} in gift cards and cash.`);
}
export function hypeShop(sim: Sim, b: Biz): Result {
  const o = sim.state.online;
  if (b.faction !== 0 || sim.kind(b) === 'home') return no('That is not your shop.');
  if ((o.hype[b.lot] ?? 0) > sim.now()) return no('Everyone is already talking about it.');
  if (o.clicks < ONLINE.hypeCost) return no(`That takes ${ONLINE.hypeCost} clicks.`);
  o.clicks -= ONLINE.hypeCost; o.hype[b.lot] = sim.now() + ONLINE.hypeDays * 24;
  return ok(`${sim.lotName(b.lot)} is suddenly the place to be.`);
}
export function buryNews(sim: Sim, district: number): Result {
  const s = sim.state;
  if (s.heat[district] < 1) return no('Nobody is talking about you there.');
  if (s.online.clicks < ONLINE.buryCost) return no(`That takes ${ONLINE.buryCost} clicks.`);
  s.online.clicks -= ONLINE.buryCost; s.heat[district] = Math.max(0, s.heat[district] - ONLINE.buryHeat);
  return ok(`${sim.city.districts[district].name} is arguing about something else now.`);
}

// ---------- render contracts ----------
/** Frames your nodes get through in a day, at full tilt. */
export function renderPower(sim: Sim) {
  const on = wiring(sim).on;
  return sim.state.furn.reduce((n, f) => { const b = f.kind === 'node' && on.has(f.id) ? sim.bizAt(f.lot) : undefined; return b && !sim.isClosed(b) ? n + ONLINE.framesPerDay * cooling(sim, f.lot).pace * (BIZ[sim.kind(b)].works === 'node' ? TRADE_PACE : 1) * workPace(sim, f.lot) * betterBy(sim, f) * tierOutput(f.kind, f.tier) : n; }, 0);
}
export function takeGig(sim: Sim, id: number): Result {
  const { gigs } = sim.state.online, g = gigs.find(x => x.id === id && !x.taken);
  if (!g) return no('Somebody else took it.');
  const on = wiring(sim).on;
  if (!sim.state.furn.some(f => f.kind === 'node' && on.has(f.id))) return no(sim.state.furn.some(f => f.kind === 'node') ? 'Your render nodes need a server rack and hard drives beside them.' : 'You need a render node first.');
  if (gigs.filter(x => x.taken).length >= ONLINE.maxGigs) return no('Finish what you have first.');
  g.taken = true; g.due = sim.now() + g.days * 24;
  return ok(`${g.frames} frames for ${g.client}, due in ${g.days} days.`);
}
