import { noteTheft } from './detective';
import { money } from '../core/money';
import { hashSeed, Rng } from '../core/rng';
import { lotOf } from '../world/city';
import { replan } from '../world/interior';
import { payFrom, washable } from './cash';
import { camerasIn, guardsAt } from './crooks';
import { playerInside } from './risks';
import { BIZ, ITEM_KEYS } from './data';
import type { Feature } from './features';
import { around } from './gambling';
import type { Biz, Result, Sim } from './sim';

/**
 * Art galleries. A few shops in every city deal in fine art. Own one and dirty cash buys pieces for its walls, which
 * collectors later pay clean money for, less the house's cut. Guests pay at the door, and a house bar sells them drinks.
 * What can go wrong: a piece turns out to be a forgery (an appraiser rules that out), or somebody walks off with one
 * (cameras and guards). Every artist and work here is made up, and every roll has its own dice.
 */
export interface Piece {
  id: number; /** Which of TITLES and ARTISTS. */ title: number; artist: number; paid: number; /** What a collector would give today, if it is real. */ value: number;
  /** Whether it is a fake, which nobody knows until it is sold unless it was appraised. */ fake: boolean; appraised: boolean;
  /** The day it was bought, and whether it is offered to collectors. */ day: number; selling: boolean;
}
export interface Gallery { pieces: Piece[]; /** An index into ART.fees. */ fee: number; open: boolean; /** Guests and takings of the last day. */ guests: number; made: number }
export interface Art {
  /** The shops that are galleries, and what each is called. Chosen once, by lot. */ lots: Record<number, string> | null;
  halls: Record<number, Gallery>; /** Offers already bought, as `week:n`. */ gone: string[];
}
export const ART = {
  /** Pieces one gallery hangs. */ walls: 6, /** The part of a sale the collectors' agent keeps. */ cut: 0.15, /** Chance each day that a piece on offer sells. */ sells: 0.35,
  /** Chance a piece is a fake, what an appraiser charges as a part of the price, and what a fake fetches. */ fakes: 0.12, appraiser: 0.07, worth: 0.1,
  /** A piece never gets past this many times what was paid. */ most: 1.35,
  /** Door prices, and the part of the people passing who come at each. */ fees: [[0, 1.5], [10, 1], [25, 0.55], [50, 0.25]] as const, draw: 0.1, drinks: 8, barWage: 40,
  /** Lights and insurance a day, and the insurance as a part of what hangs there. */ upkeep: 20, insure: 0.002,
  /** Chance a day that somebody tries for a piece, and what each camera or guard takes off it. */ theft: 0.05, camera: 0.35, guard: 0.3,
};
export const ARTISTS = ['Odile Varga', 'Teodor Blum', 'Imara Quist', 'Lucan Ferreby', 'Noor Halvard', 'Silas Okonta', 'Petra Delacourt', 'Yusuf Marrin', 'Hester Vale', 'Kojo Brandt', 'Ines Calloway', 'Anton Sefer'];
export const TITLES = ['Harbour at Six', 'Woman with a Blue Jar', 'Study in Rust', 'The Night Ferry', 'Orchard, Late', 'Seven Windows', 'Red Field', 'Two Dogs Waiting', 'The Quiet Room', 'Salt and Wire', 'Figure on the Stair', 'Green Interval', 'The Last Tram', 'Paper Moons', 'Winter Allotment', 'Brass Band, Resting'];
/** Kinds of shop a gallery can take over, without the city missing them. */
const FROM = ['video', 'records', 'phones', 'barber', 'streetwear', 'tattoo', 'corner'];

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const A = (sim: Sim) => sim.state.x.art;
const dice = (sim: Sim, what: string) => new Rng(hashSeed(`art ${sim.city.seed} ${what}`));

export const isGallery = (sim: Sim, lot: number) => lot < 1000 && sim.city.lots[lot].biz === 'gallery';
export const galleryLots = (sim: Sim) => Object.keys(A(sim).lots ?? {}).map(Number);
/** Galleries that are the player's to run. */
export const myGalleries = (sim: Sim) => galleryLots(sim).filter(l => sim.bizAt(l)?.faction === 0);
export const galleryAt = (sim: Sim, lot: number): Gallery => (A(sim).halls[lot] ??= { pieces: [], fee: 1, open: true, guests: 0, made: 0 });
export const collection = (sim: Sim, lot: number) => (A(sim).halls[lot]?.pieces ?? []).reduce((n, p) => n + p.value, 0);
export const pieceName = (p: { title: number; artist: number }) => `"${TITLES[p.title]}" by ${ARTISTS[p.artist]}`;
export const hasBar = (sim: Sim, lot: number) => sim.has(lot, 'housebar');

export interface Offer { key: string; title: number; artist: number; price: number; fake: boolean }
/** What the dealers have this week, the same whichever gallery asks. */
export function offers(sim: Sim): Offer[] {
  const week = Math.floor((sim.state.day - 1) / 7), rng = dice(sim, `week ${week}`);
  return [[800, 1600], [2000, 3500], [4500, 8000]].map(([a, b], i) => ({ key: `${week}:${i}`, title: rng.int(0, TITLES.length - 1), artist: rng.int(0, ARTISTS.length - 1), price: Math.round(rng.range(a, b) / 50) * 50, fake: rng.chance(ART.fakes) })).filter(o => !A(sim).gone.includes(o.key));
}
export const appraisalFee = (price: number) => Math.round(price * ART.appraiser);
/** Buys a piece off a dealer with cash, and hangs it. An appraiser looks first if asked, and a fake is turned down. */
export function buyPiece(sim: Sim, lot: number, key: string, appraise: boolean): Result {
  const b = sim.bizAt(lot), o = offers(sim).find(q => q.key === key); if (!b || b.faction !== 0 || !isGallery(sim, lot)) return no('You need a gallery of your own to hang it.');
  if (!o) return no('Somebody else got there first.');
  const g = galleryAt(sim, lot); if (g.pieces.length >= ART.walls) return no('The walls are full. Sell something first.');
  const fee = appraise ? appraisalFee(o.price) : 0, cost = o.price + fee; if (washable(sim, b) < cost) return no(`That takes ${money(cost)} in cash.`);
  if (appraise && o.fake) { payFrom(sim, lot, fee); A(sim).gone.push(o.key); return no(`The appraiser says it is a fake. You walk away, ${money(fee)} lighter.`); }
  payFrom(sim, lot, cost); A(sim).gone = [...A(sim).gone.filter(k => k.startsWith(o.key.split(':')[0] + ':')), o.key];
  g.pieces.push({ id: sim.state.nextId++, title: o.title, artist: o.artist, paid: o.price, value: o.price, fake: o.fake, appraised: appraise, day: sim.state.day, selling: false }); sim.bump('art');
  return ok(`${pieceName(o)} is on your wall.`);
}
/** Offers a piece to collectors, or takes it back. */
export function offer(sim: Sim, lot: number, id: number): Result {
  const p = galleryAt(sim, lot).pieces.find(q => q.id === id); if (!p) return no('It is gone.');
  p.selling = !p.selling; return ok(p.selling ? 'On offer. Collectors pay into your bank, usually within a few days.' : 'Not for sale any more.');
}

/** How many would come through the door in a day. */
export function guestsOf(sim: Sim, lot: number) {
  const g = galleryAt(sim, lot), [, share] = ART.fees[g.fee];
  if (!g.pieces.length) return 0;
  const show = Math.min(1.6, 0.4 + g.pieces.length * 0.12 + collection(sim, lot) / 40000);
  return Math.round(around(sim.city, lot) * ART.draw * sim.state.wealth[sim.district(lot)] * show * share * (hasBar(sim, lot) ? 1.25 : 1) * sim.bend('nightlife', undefined, lot));
}
export const upkeepOf = (sim: Sim, lot: number) => Math.round(ART.upkeep + collection(sim, lot) * ART.insure + (hasBar(sim, lot) ? ART.barWage : 0));
export const theftRisk = (sim: Sim, lot: number) => (playerInside(sim, lot) ? 0 : ART.theft * Math.max(0, 1 - Math.min(2, camerasIn(sim, lot)) * ART.camera) * Math.max(0, 1 - Math.min(2, guardsAt(sim, lot)) * ART.guard));

function daily(sim: Sim) {
  const s = sim.state;
  for (const lot of myGalleries(sim)) {
    const b = sim.bizAt(lot)!, g = galleryAt(sim, lot), rng = dice(sim, `day ${s.day} ${lot}`), name = sim.lotName(lot); g.guests = 0; g.made = 0;
    if (sim.offline(b)) continue;
    const bill = upkeepOf(sim, lot);
    // Door money and drinks go through the books, so they reach the bank clean.
    if (g.open && g.pieces.length) { g.guests = guestsOf(sim, lot); g.made = g.guests * (ART.fees[g.fee][0] + (hasBar(sim, lot) ? ART.drinks : 0)); }
    const net = g.made - bill; if (!g.pieces.length && !g.made) continue;
    if (s.bank + net >= 0) s.bank += net; else { s.dirty = Math.max(0, s.dirty + s.bank + net); s.bank = 0; }
    for (const p of g.pieces) p.value = Math.round(Math.min(p.paid * ART.most, Math.max(p.paid * 0.6, p.value * (1 + rng.range(-0.025, 0.033) + Math.min(0.004, g.guests * 0.00008)))));
    for (const p of [...g.pieces]) {
      if (!p.selling || p.day >= s.day - 1 || !rng.chance(ART.sells)) continue;
      g.pieces = g.pieces.filter(q => q !== p);
      if (p.fake && !p.appraised) { const n = Math.round(p.paid * ART.worth); s.bank += n; sim.crime(sim.district(lot), 6); sim.say(`The buyer's expert says ${pieceName(p)} is a forgery. You get ${money(n)} for the frame, and people are talking.`, 'bad'); continue; }
      const n = Math.round(p.value * (1 - ART.cut)); s.bank += n; sim.bump('washed', p.paid); sim.bump('artSold'); sim.say(`A collector bought ${pieceName(p)}. ${money(n)} came into your bank, clean.`, 'good');
    }
    if (g.pieces.length && rng.chance(theftRisk(sim, lot))) {
      const p = g.pieces.reduce((a, q) => (q.value > a.value ? q : a)); g.pieces = g.pieces.filter(q => q !== p);
      noteTheft(sim, lot, Math.round(p.value / 2));
      sim.say(`${pieceName(p)} was stolen from ${name}. Cameras and a guard would make that far less likely.`, 'bad'); sim.report(`Thieves took a painting from ${name}`);
    }
  }
}

/** Picks the city's galleries from among shops nobody has anything to do with yet. Their walls and rooms stay as they were built. */
function choose(sim: Sim): Record<number, string> {
  const s = sim.state, count: Record<string, number> = {}; for (const l of sim.city.lots) if (l.biz) count[l.biz] = (count[l.biz] ?? 0) + 1;
  const used = new Set([...s.furn.map(f => f.lot), ...s.orders.map(o => o.lot), ...s.jobs.map(j => (j as { lot?: number }).lot ?? -1)]);
  const free = (b: Biz) => {
    if (b.lot >= 1000 || b.faction !== -1 || b.status !== 'free' || b.protect || used.has(b.lot) || ITEM_KEYS.some(k => b.store[k] > 0)) return false;
    const l = sim.city.lots[b.lot], p = s.people[b.owner];
    return !!p && !p.met && !p.crew && !l.brand && !l.slant && !l.mark && !!l.biz && FROM.includes(l.biz) && count[l.biz] >= 4;
  };
  const smart = (b: Biz) => { const k = sim.city.districts[sim.district(b.lot)].kind; return k === 'downtown' ? 0 : k === 'oldtown' ? 1 : 2; };
  const rng = dice(sim, 'where'), list = rng.shuffle(s.biz.filter(free)).sort((a, b) => smart(a) - smart(b)), out: Record<number, string> = {};
  for (const b of list) {
    if (Object.keys(out).length >= (sim.city.lots.length > 120 ? 2 : 1)) break;
    const from = sim.city.lots[b.lot].biz!; if (count[from] < 4) continue; count[from]--;
    out[b.lot] = `${s.people[b.owner].last} Gallery`;
    b.demand = { ...BIZ.gallery.buys };
  }
  return out;
}
export const art = {
  fresh: (): Art => ({ lots: null, halls: {}, gone: [] }),
  ready(sim) {
    const x = A(sim); x.lots ??= choose(sim);
    // The city is built again from its seed every time, so the galleries are put back over the shops they took.
    for (const [k, name] of Object.entries(x.lots)) { const l = sim.city.lots[Number(k)]; if (!l?.biz || l.biz === 'gallery') continue; l.was = l.biz; l.biz = 'gallery'; l.name = name; replan(sim.city, lotOf(l.id)); }
  },
  day: daily,
} satisfies Feature<Art>;
