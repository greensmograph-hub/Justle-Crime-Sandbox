import { atmSite } from './atm';
import { sabotageGangMachine } from './gangops';
import { lairAt } from './rivals';
import { FURN, ITEMS, type FurnKind } from './data';
import { hush, securityOf } from './burglary';
import type { Feature } from './features';
import { shopSite } from './shopfit';
import type { Sim } from './sim';
import { lotOf } from '../world/city';
import { unitOf } from '../world/interior';

/**
 * Breaking things, for anything in the game. Whatever can be broken belongs to a *site*, such as a shop. A site says what
 * it has and who pays to replace it; anybody or anything may then damage a piece with `damage`. This file keeps what is
 * broken, and each morning has the owners put right what they can pay for.
 *
 * To make something else breakable, see "Breaking things" in README.md.
 */
export type Fixture = 'cooler' | 'case' | 'screen' | 'jukebox' | 'machine' | 'chair' | 'mirror';
export interface Piece { kind: Fixture; name: string; /** What it takes to replace. */ cost: number; /** Optional material toughness multiplier (e.g. 0.45 glass, 1.6 heavy metal). */ hard?: number }
/** Who or what did it. Only `player` is held against the player by the owner, unless a site says otherwise. */
export type Cause = 'player' | 'crew' | 'gang' | 'police' | 'fire' | 'crash';
export interface Blow {
  i: number; piece: Piece; /** The first blow at this site today. */ first: boolean; /** This one finished the piece off. */ destroyed: boolean; /** Nothing left standing. */ all: boolean;
}
export interface Site {
  /** How many times BREAKING.tough a piece here takes. 1 when left out. */ hard?: number;
  /** What is there to break, or null when there is nothing: gone, shut down, or out of bounds. Damage is forgotten then. */
  pieces(sim: Sim, id: number): readonly Piece[] | null;
  /** The owner buys a new one out of their own money. False if they can't yet. */
  pay(sim: Sim, id: number, cost: number): boolean;
  /** After a blow: trust, police, closing, whatever follows. */
  struck?(sim: Sim, id: number, blow: Blow, by: Cause): void;
  /** After a destroyed piece has been replaced, or everything when `all` is set. */
  mended?(sim: Sim, id: number, piece: Piece, all: boolean): void;
}
/** Credit dollar damage inflicted at a venue toward any active bust-up job targeting it. */
export function creditBust(sim: Sim, lot: number, value: number) {
  const jobs = sim.state.x.bust?.jobs;
  if (!jobs?.length || value <= 0) return;
  for (const j of jobs) {
    if (j.done) continue;
    if (j.lot === lot || lotOf(j.lot) === lot) j.damage = (j.damage ?? 0) + value;
  }
}

/** Placed gambling, club, and hangout equipment that can be physically smashed. */
export const smashableFurn = (kind: FurnKind) => {
  const spec = FURN[kind];
  return spec.h > 0.1 && (!!spec.game || !!spec.club || !!spec.hang || !!spec.recipe || kind === 'housebar');
};

/** Global breakable crates: any non-cash crate in the world can be smashed by fists, weapons, or gunfire. */
export const crateSite: Site = {
  hard: 0.35,
  pieces(sim, id) {
    const c = sim.state.crates.find(q => q.id === id && q.item !== 'cash');
    if (!c) return null;
    const name = c.furn ? `${FURN[c.furn].name.toLowerCase()} crate` : c.item ? `${ITEMS[c.item].name.toLowerCase()} crate` : 'crate';
    return [{ kind: 'case', name, cost: c.fromShop !== undefined ? 140 : 0, hard: 0.35 }];
  },
  pay: () => false,
  struck(sim, id, blow, by) {
    if (!blow.destroyed) return;
    const i = sim.state.crates.findIndex(q => q.id === id);
    if (i < 0) return;
    const [c] = sim.state.crates.splice(i, 1);
    delete of(sim)?.sites[`crate:${id}`];
    if (c.fromShop !== undefined) {
      creditBust(sim, c.fromShop, 140);
      const b = sim.bizAt(c.fromShop);
      if (b && b.faction !== 0) {
        b.till = Math.max(0, b.till - 45);
        if (by === 'player' && b.owner >= 0) sim.feel(sim.state.people[b.owner], -12, 'You smashed their stock crate');
      }
    }
  },
};

/** Security cameras (piece 0) and alarm keypads (piece 1) in businesses. */
export const secSite: Site = {
  pieces(sim, lot) {
    const b = sim.bizAt(lot);
    if (!b || b.faction === 0 || b.status === 'shut') return null;
    return [
      { kind: 'screen', name: 'security camera', cost: 280, hard: 0.35 },
      { kind: 'machine', name: 'alarm keypad', cost: 340, hard: 0.75 },
    ];
  },
  pay(sim, lot, cost) { const b = sim.bizAt(lot); if (!b || b.till < cost + 60) return false; b.till -= cost; return true; },
  struck(sim, lot, blow) {
    if (!blow.destroyed) return;
    creditBust(sim, lot, blow.piece.cost);
    const b = sim.bizAt(lot); if (!b) return;
    // Basic Tier 1 alarms stop when smashed; Tier 2+ monitored alarms trigger a tamper alert (handled in game/security.ts).
    if (blow.i === 1 && securityOf(sim.city, lot) <= 1) hush(sim, lot, sim.kind(b));
  },
};

/** Equipment inside NPC cellar clubs, warehouse clubs, and supper clubs. */
export const CLUB_PIECES: readonly Piece[] = [
  { kind: 'jukebox', name: 'DJ booth & sound rig', cost: 480, hard: 0.9 },
  { kind: 'cooler', name: 'club bar & bottles', cost: 380, hard: 0.65 },
];
export const clubSite: Site = {
  pieces(sim, place) {
    if (unitOf(sim.city, place)?.kind !== 'club' || sim.bizAt(place)?.faction === 0) return null;
    return CLUB_PIECES;
  },
  pay: () => true,
  struck(sim, place, blow, by) {
    if (!blow.destroyed) return;
    creditBust(sim, place, blow.piece.cost);
    if (by === 'player') sim.bump('smashed');
  },
};

/** Placed gambling tables, house bars, club decks/bars, and hangout equipment. */
export const furnSite: Site = {
  pieces(sim, id) {
    const f = sim.state.furn.find(q => q.id === id);
    if (!f || !smashableFurn(f.kind)) return null;
    const spec = FURN[f.kind];
    const hard = f.kind === 'slots' || f.kind === 'arcade' ? 1.0 : f.kind === 'clubbar' || f.kind === 'housebar' ? 0.9 : 0.7;
    return [{ kind: 'machine', name: spec.name.toLowerCase(), cost: spec.cost, hard }];
  },
  pay: () => false,
  struck(sim, id, blow) {
    if (!blow.destroyed) return;
    const i = sim.state.furn.findIndex(q => q.id === id);
    if (i < 0) return;
    const [f] = sim.state.furn.splice(i, 1);
    delete of(sim)?.sites[`furn:${id}`];
    creditBust(sim, f.lot, FURN[f.kind].cost);
    const lair = lairAt(sim, f.lot);
    if (lair) sabotageGangMachine(sim, lair.gang, f.kind);
  },
};

/** Every kind of thing with something to break. A new one is one more line here. */
// A getter, because a site may use this file too, and whichever of the two loads first must not find the other empty.
export const SITES = { get shop(): Site { return shopSite; }, get atm(): Site { return atmSite; }, get crate(): Site { return crateSite; }, get sec(): Site { return secSite; }, get club(): Site { return clubSite; }, get furn(): Site { return furnSite; } } satisfies Record<string, Site>;
export type SiteKind = keyof typeof SITES;

export const BREAKING = {
  /** Damage that finishes a piece off. A bare fist does about 14 a swing. */ tough: 100,
  /** How serious witnesses and police take the player's first blow somewhere, and each piece finished off. */ crime: 14, more: 8,
};
export interface Damaged { /** 0 whole to 1 destroyed, for each piece. */ hurt: number[]; /** Day of the last blow. */ day: number; /** The owner has already been charged for it, so it is replaced after a day's wait and costs no more. */ paid?: boolean }
export interface Breaking { /** By "site:id". */ sites: Record<string, Damaged> }

const of = (sim: Sim): Breaking | undefined => sim.state.x.breaking;
const keyOf = (site: SiteKind, id: number) => `${site}:${id}`;
export const damageOf = (sim: Sim, site: SiteKind, id: number, i: number) => of(sim)?.sites[keyOf(site, id)]?.hurt[i] ?? 0;
/** 0 whole, 1 cracked, 2 wrecked. */
export const stageOf = (sim: Sim, site: SiteKind, id: number, i: number) => { const d = damageOf(sim, site, id, i); return d >= 1 ? 2 : d >= 0.2 ? 1 : 0; };
export const brokenAt = (sim: Sim, site: SiteKind, id: number) => of(sim)?.sites[keyOf(site, id)]?.hurt.filter(d => d >= 1).length ?? 0;
/** Whether anything there has so much as a mark on it. */
export const marked = (sim: Sim, site: SiteKind, id: number) => !!of(sim)?.sites[keyOf(site, id)];

/** A blow to a piece, `amount` out of BREAKING.tough. Null when there was nothing there to hit. */
export function damage(sim: Sim, site: SiteKind, id: number, i: number, amount: number, by: Cause): Blow | null {
  const pieces = SITES[site].pieces(sim, id), piece = pieces?.[i]; if (!pieces || !piece || damageOf(sim, site, id, i) >= 1) return null;
  const x = of(sim)!, key = keyOf(site, id), day = sim.state.day, was = x.sites[key], first = !was || was.day < day, rec = (x.sites[key] ??= { hurt: pieces.map(() => 0), day });
  const d = rec.hurt[i] + amount / (BREAKING.tough * (piece.hard ?? SITES[site].hard ?? 1)); rec.hurt[i] = d > 0.999 ? 1 : d; rec.day = day; rec.paid = false;
  const blow: Blow = { i, piece, first, destroyed: rec.hurt[i] >= 1, all: rec.hurt.every(q => q >= 1) };
  SITES[site].struck?.(sim, id, blow, by); return blow;
}
/** Everything at a site at once: a raid, a fire. `paid` when the owner has been charged some other way already. */
export function breakAll(sim: Sim, site: SiteKind, id: number, by: Cause, paid = false) {
  const n = SITES[site].pieces(sim, id)?.length ?? 0; for (let i = 0; i < n; i++) damage(sim, site, id, i, BREAKING.tough, by);
  const rec = of(sim)?.sites[keyOf(site, id)]; if (rec && paid) rec.paid = true;
}

/** Each morning: cracks are patched for nothing, and each owner replaces one destroyed piece if they can pay for it. */
function daily(sim: Sim) {
  const x = of(sim)!;
  for (const [key, rec] of Object.entries(x.sites)) {
    const [name, n] = key.split(':'), site = SITES[name as SiteKind] as Site | undefined, id = Number(n), pieces = site?.pieces(sim, id);
    if (!site || !pieces) { delete x.sites[key]; continue; }
    // Nothing is fitted the same night.
    if (sim.state.day - rec.day < (rec.paid ? 2 : 1)) continue;
    rec.hurt = rec.hurt.map(d => (d < 1 ? 0 : d));
    const i = rec.hurt.findIndex(d => d >= 1);
    if (i >= 0) {
      if (rec.paid) { rec.hurt = rec.hurt.map(() => 0); site.mended?.(sim, id, pieces[i], true); }
      else if (site.pay(sim, id, pieces[i].cost)) { rec.hurt[i] = 0; site.mended?.(sim, id, pieces[i], false); }
    }
    if (rec.hurt.every(d => !d)) delete x.sites[key];
  }
}
export const breaking = { fresh: (): Breaking => ({ sites: {} }), day: daily } satisfies Feature<Breaking>;
