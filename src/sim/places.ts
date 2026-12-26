/** The numbers behind the charts on the Empire page: how full each of your places is, and what a day brings in and costs. */
import { unitOf } from '../world/interior';
import { onFloor, onRacks, safeCash, safesIn } from './cash';
import { accountOf, upkeepOf } from './lease';
import { BIZ, CASH, FRONTS, FURN, ITEM_KEYS } from './data';
import { cornerCost, frontAt, tillOf } from './fronts';
import { avBill, hackRisk, installed, riskText, unprotected } from './hacking';
import { onDuty, roomForCrew } from './posts';
import { OWN, perDay } from './tally';
import { dirtAt } from './dirt';
import { drawOf, powerCap, powerUsed } from './power';
import { threats, type Threat } from './risks';
import { bookPace, rackRoom } from './upgrades';
import type { Biz, Sim } from './sim';

export interface PlaceStats {
  power: { used: number; cap: number; /** What draws it, the biggest first. */ draws: { name: string; kw: number }[] };
  racks: { held: number; room: number };
  cash: { safe: number; rack: number; floor: number; /** What the safes here can take. */ safeCap: number };
  crew: { on: number; room: number };
  dirt: number;
  threats: Threat[];
}
export function placeStats(sim: Sim, b: Biz): PlaceStats {
  const here = sim.state.furn.filter(f => f.lot === b.lot), draws = new Map<string, number>();
  for (const f of here) if (drawOf(f.kind)) draws.set(FURN[f.kind].name, (draws.get(FURN[f.kind].name) ?? 0) + drawOf(f.kind));
  const open = threats(sim, b), pcs = here.filter(f => f.kind === 'computer'), bare = unprotected(sim).filter(f => f.lot === b.lot).length;
  // Anti-virus never makes a computer completely safe, so covered means every one here has some.
  if (pcs.length && installed(sim, 'virus')) open.push({ risk: 'hacking', covered: !bare, fix: `${bare} ${bare === 1 ? 'computer has' : 'computers have'} no anti-virus, up to ${riskText(Math.max(...pcs.map(f => hackRisk(sim, f))))} a day` });
  return {
    power: { used: powerUsed(sim, b.lot), cap: powerCap(sim, b.lot), draws: [...draws].map(([name, kw]) => ({ name, kw })).sort((x, y) => y.kw - x.kw) },
    racks: { held: ITEM_KEYS.reduce((n, k) => n + b.store[k], 0), room: Math.floor(here.reduce((n, f) => n + (FURN[f.kind].stores ?? 0), 0) * rackRoom(sim, b.lot)) },
    cash: { safe: safeCash(sim, b.lot), rack: onRacks(sim, b.lot), floor: onFloor(sim, b.lot), safeCap: safesIn(sim, b.lot) * CASH.safe },
    crew: { on: onDuty(sim, b.lot).length, room: roomForCrew(sim, b) },
    dirt: Math.round(dirtAt(sim, b.lot)),
    threats: open,
  };
}

export interface Flow { label: string; n: number; /** Where it goes or comes from. */ note: string }
/** What an ordinary day brings in and takes out, as things stand. Sales and machine cash are what the last days brought. */
export function dailyFlows(sim: Sim): { in: Flow[]; out: Flow[]; washing: number; washPace: number } {
  let trade = 0, envelopes = 0, corners = 0, upkeep = 0, washing = 0, washPace = 0;
  for (const b of sim.state.biz) {
    const unit = unitOf(sim.city, b.lot); if (unit && b.faction === 0) upkeep += accountOf(sim, b.lot)?.rent ?? upkeepOf(sim, b.lot);
    if (b.faction === 0 && b.wash >= 1) { washing += b.wash; washPace += Math.min(b.wash, BIZ[sim.kind(b)].launder * bookPace(sim, b.lot)); }
    if (b.status === 'shut' || sim.offline(b)) continue;
    if (b.faction === 0 && b.status === 'owned') trade += Math.round(BIZ[sim.kind(b)].income * sim.footfall(b) * sim.bend('income', undefined, b.lot));
    if (b.faction === 0 && b.status === 'front') { envelopes += sim.protection(b); for (const c of frontAt(sim, b.lot)?.grown ?? []) corners += cornerCost(sim, c); }
    if (b.protect && b.faction === -1 && sim.control(sim.lot(b).corner) === 0) envelopes += Math.round(Math.max(0, Math.min(sim.protection(b), Math.floor(b.till))) * (1 - FRONTS.cut));
  }
  const lots = [...new Set(Object.values(sim.state.x.tally.days).flatMap(d => Object.keys(d).map(Number)))].filter(l => l !== OWN);
  const made = lots.map(l => perDay(sim, l)), own = perDay(sim, OWN);
  return {
    in: [{ label: 'Place sales', n: made.reduce((n, l) => n + l.money, 0), note: 'cash' }, { label: 'Your sales', n: own.money, note: 'and your vans, cash' }, { label: 'Machine cash', n: made.reduce((n, l) => n + l.cash, 0), note: 'to empty out' }, { label: 'Shop trade', n: trade, note: 'to the bank' }, { label: 'Protection', n: envelopes, note: 'envelopes to pick up' }],
    out: [{ label: 'Wages', n: sim.payroll(), note: 'cash' }, { label: 'Upkeep', n: upkeep, note: 'bank' }, { label: 'Anti-virus', n: avBill(sim), note: 'bank, then cash' }, { label: 'Front corners', n: corners, note: 'from envelopes' }],
    washing, washPace,
  };
}
/** Envelopes waiting to be picked up at a place. */
export const waiting = (sim: Sim, lot: number) => Math.max(0, tillOf(sim, lot));
