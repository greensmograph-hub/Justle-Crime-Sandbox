import { vacant, type BizKind } from '../world/city';
import { brokenAt, creditBust, type Fixture, type Piece, type Site } from './breaking';
import { crossed } from './rivals';
import type { Biz, Sim } from './sim';

/**
 * The equipment of a business, as something to break. Two pieces stand on the customers' side of every shop's counter.
 * Broken ones lose it custom, and it replaces them out of its own till, so a poor shop stays broken for longer and may go
 * under. They are placed by src/interiors/build.ts and drawn by src/render/breakables.ts.
 */
const HARD: Record<Fixture, number> = { mirror: 0.45, case: 0.5, screen: 0.75, chair: 0.8, jukebox: 1, cooler: 1.05, machine: 1.6 };
const p = (kind: Fixture, name: string, cost: number): Piece => ({ kind, name, cost, hard: HARD[kind] });
const OWN: Partial<Record<BizKind, [Piece, Piece]>> = {
  corner: [p('cooler', 'drinks cooler', 380), p('case', 'glass display', 240)],
  cycles: [p('machine', 'repair stand', 340), p('case', 'parts case', 280)],
  garden: [p('machine', 'seed dryer', 360), p('case', 'seedling case', 220)],
  print: [p('machine', 'copier', 520), p('screen', 'design computer', 340)],
  gallery: [p('case', 'sculpture case', 600), p('screen', 'video piece', 450)],
  bar: [p('jukebox', 'jukebox', 480), p('cooler', 'beer cooler', 420)],
  diner: [p('jukebox', 'jukebox', 420), p('machine', 'coffee machine', 380)],
  laundry: [p('machine', 'big washer', 460), p('machine', 'big dryer', 420)],
  pawn: [p('case', 'jewelry case', 420), p('screen', 'big TV', 300)],
  garage: [p('machine', 'air compressor', 450), p('machine', 'tool chest', 300)],
  barber: [p('chair', 'barber chair', 340), p('mirror', 'standing mirror', 220)],
  phones: [p('case', 'phone case', 420), p('screen', 'demo screen', 320)],
  video: [p('screen', 'demo TV', 300), p('case', 'game case', 260)],
  streetwear: [p('case', 'sneaker case', 380), p('mirror', 'fitting mirror', 220)],
  jewelry: [p('case', 'ring case', 650), p('case', 'watch case', 600)],
  chop: [p('machine', 'welder', 480), p('machine', 'air compressor', 450)],
  miner: [p('machine', 'server rack', 620), p('screen', 'control screen', 300)],
  gym: [p('machine', 'treadmill', 420), p('mirror', 'wall mirror', 240)],
  tattoo: [p('chair', 'tattoo chair', 360), p('case', 'jewelry case', 240)],
  records: [p('jukebox', 'listening booth', 380), p('case', 'rare record case', 320)],
  arcade: [p('screen', 'arcade cabinet', 450), p('screen', 'racing cabinet', 500)],
};
const PLAIN: [Piece, Piece] = [p('case', 'display case', 320), p('screen', 'computer', 300)];
export const equipmentOf = (biz: BizKind): [Piece, Piece] => OWN[biz] ?? PLAIN;
/** Businesses with something of their own to break: not a home, and not the bank, which has its guards. */
export const hasEquipment = (biz: BizKind | null | undefined): boolean => !!biz && biz !== 'home' && biz !== 'bank';

export const SHOPFIT = {
  /** Custom lost for each destroyed piece, and what a shop keeps in the till when it buys a new one. */ lost: 0.25, float: 60,
  /** Trust, when the player did it: the first blow of a day, and each piece finished off. */ first: -25, piece: -10,
  /** Hours a shop with everything destroyed shuts for. */ shut: 12,
  /** How often the owner hears who sent the people that did it. */ traced: 0.3, blamed: -12,
};
/** The business at a place, if it is somebody else's and there is something in it to break. */
export function smashable(sim: Sim, lot: number): Biz | null {
  const b = lot < 1000 ? sim.bizAt(lot) : undefined;
  return b && b.status !== 'shut' && b.status !== 'owned' && b.faction !== 0 && hasEquipment(sim.kind(b)) && !vacant(sim.lot(b), b.lot) ? b : null;
}
/** What is left of a shop's custom. Asked for every shop every day, so it stays cheap. */
export const tradeLeft = (sim: Sim, lot: number) => 1 - brokenAt(sim, 'shop', lot) * SHOPFIT.lost;

export const shopSite: Site = {
  pieces: (sim, lot) => { const b = smashable(sim, lot); return b && equipmentOf(sim.kind(b) as BizKind); },
  pay(sim, lot, cost) { const b = smashable(sim, lot); if (!b || b.till < cost + SHOPFIT.float) return false; b.till -= cost; return true; },
  struck(sim, lot, blow, by) {
    const b = smashable(sim, lot)!, owner = sim.state.people[b.owner];
    if (by === 'player') {
      if (blow.first) { sim.feel(owner, SHOPFIT.first, 'You smashed up their place'); sim.bump('smashed'); if (b.faction > 0) crossed(sim, b.faction as 1, 8); }
      if (blow.destroyed) sim.feel(owner, SHOPFIT.piece, `You destroyed their ${blow.piece.name}`);
    }
    if (blow.destroyed) creditBust(sim, lot, blow.piece.cost);
    if (blow.destroyed && blow.all && b.closedUntil < sim.now() + SHOPFIT.shut) b.closedUntil = sim.now() + SHOPFIT.shut;
  },
  mended(sim, lot, piece, all) { const b = smashable(sim, lot); if (b) sim.report(`${sim.lotName(lot)} replaced ${all ? 'what was broken' : `their ${piece.name}`}`, [sim.state.people[b.owner]]); },
};
