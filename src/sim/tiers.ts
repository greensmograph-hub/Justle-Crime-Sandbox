/**
 * Manufacturer tiers for both Circuit Shack (tech/surveillance/gaming) and SupplyNet 98 (craft/storage/safeguards/venues).
 * Existing saves without a `tier` field default to Tier 2 (Standard) so nothing regresses.
 */
import { hashSeed, Rng } from '../core/rng';
import { FURN, SLOTS_PER_COMPUTER, type FurnKind } from './data';

export type TechTier = 1 | 2 | 3;

export interface BrandSpec {
  tier: TechTier;
  name: string;
  label: string;
  tagline: string;
  /** Purchase price multiplier relative to FURN[k].cost. */
  cost: number;
  /** Output / speed / venue revenue multiplier. */
  output: number;
  /** Expansion slots on a Computer (8 / 12 / 18). */
  slots: number;
  /** Shared capacity multiplier (server racks, drives, coolers, shelves, safes, club seating, safeguards). */
  capacity: number;
  /** Room heat load multiplier for rigs & render nodes (higher = hotter). */
  heat: number;
  /** Hack exposure multiplier on computers (higher = easier to break into). */
  hack: number;
  /** Flaw / fire / trace risk multiplier on production machines (lower = safer). */
  risk: number;
  /** Power kW draw multiplier (Pro runs leaner per unit). */
  draw: number;
}

/** Circuit Shack manufacturers (computers, rigs, servers, surveillance, cooling, gaming den). */
export const TECH_BRANDS: Record<TechTier, BrandSpec> = {
  1: {
    tier: 1, name: 'ValueByte', label: 'Budget',
    tagline: 'Yellowed plastic. Honest prices.',
    cost: 0.7, output: 0.75, slots: 8, capacity: 0.75, heat: 1.25, hack: 1.25, risk: 1.25, draw: 1.0,
  },
  2: {
    tier: 2, name: 'GateWayz', label: 'Standard',
    tagline: 'Dependable grey metal for every room.',
    cost: 1.0, output: 1.0, slots: SLOTS_PER_COMPUTER, capacity: 1.0, heat: 1.0, hack: 1.0, risk: 1.0, draw: 1.0,
  },
  3: {
    tier: 3, name: 'Apex Silicon', label: 'Pro',
    tagline: 'Anodized black workstations built for scale.',
    cost: 2.2, output: 1.55, slots: 18, capacity: 1.5, heat: 0.75, hack: 0.7, risk: 0.65, draw: 0.85,
  },
};

/** SupplyNet 98 manufacturers (grow, distilling, craft benches, storage, safeguards, gambling, clubs, pool hall). */
export const SUPPLY_BRANDS: Record<TechTier, BrandSpec> = {
  1: {
    tier: 1, name: 'ThriftCraft', label: 'Surplus',
    tagline: 'Scratch-and-dent surplus. Gets the job done.',
    cost: 0.7, output: 0.8, slots: 8, capacity: 0.75, heat: 1.2, hack: 1.0, risk: 1.25, draw: 1.0,
  },
  2: {
    tier: 2, name: 'IronLine', label: 'Commercial',
    tagline: 'Shop-grade steel built to code.',
    cost: 1.0, output: 1.0, slots: SLOTS_PER_COMPUTER, capacity: 1.0, heat: 1.0, hack: 1.0, risk: 1.0, draw: 1.0,
  },
  3: {
    tier: 3, name: 'Sovereign Pro', label: 'Industrial',
    tagline: 'Brushed steel, brass & velvet. Built for empires.',
    cost: 2.2, output: 1.45, slots: 18, capacity: 1.5, heat: 0.8, hack: 1.0, risk: 0.65, draw: 0.85,
  },
};

/** All placeable Circuit Shack hardware (uses ValueByte / GateWayz / Apex Silicon). */
export const CIRCUIT_TECH: ReadonlySet<FurnKind> = new Set<FurnKind>([
  'computer', 'netrack', 'drives', 'server',
  'rig', 'node', 'phonewall', 'burner',
  'camera', 'fobdoor', 'scanner',
  'duplicator', 'simcheck', 'cooler', 'gamedesk', 'arcade',
]);

/** Home furnishings sold on Seers & Buck (already differentiated by distinct pieces rather than tiers). */
const HOME_PIECES: ReadonlySet<FurnKind> = new Set<FurnKind>([
  'bed', 'twinbed', 'nightstand', 'table', 'sofa', 'railsofa', 'railchair', 'chsofa', 'chchair',
  'denimsofa', 'recliner', 'ovaltable', 'vidconsole', 'stereorack', 'bftable', 'vinylchair',
  'uplighter', 'phonestand', 'diamondrug', 'lamp', 'cerlamp', 'treelamp', 'tv', 'corkboard', 'workbench',
]);

/** Whether a furniture piece supports 3-tier manufacturers (all Circuit Shack + SupplyNet gear). */
export const isTieredTech = (k: FurnKind) => !FURN[k].trophy && !HOME_PIECES.has(k);
export const isCircuitItem = (k: FurnKind) => CIRCUIT_TECH.has(k);
export const tierOf = (t?: TechTier): TechTier => (t === 1 || t === 3 ? t : 2);
export const brandsFor = (k: FurnKind): Record<TechTier, BrandSpec> => (CIRCUIT_TECH.has(k) ? TECH_BRANDS : SUPPLY_BRANDS);
export const brandOf = (t?: TechTier, k?: FurnKind): BrandSpec => (k ? brandsFor(k) : TECH_BRANDS)[tierOf(t)];
export const tierPrice = (k: FurnKind, t?: TechTier) =>
  isTieredTech(k) ? Math.round((FURN[k].cost * brandOf(t, k).cost) / 5) * 5 : FURN[k].cost;
export const tierDraw = (k: FurnKind, t?: TechTier) => {
  const base = FURN[k].draw ?? 0;
  if (!base || !isTieredTech(k)) return base;
  return Math.max(1, Math.round(base * brandOf(t, k).draw * 10) / 10);
};
export const tierSlots = (t?: TechTier) => TECH_BRANDS[tierOf(t)].slots;
export const tierOutput = (k: FurnKind, t?: TechTier) => (isTieredTech(k) ? brandOf(t, k).output : 1);
export const tierCapacity = (k: FurnKind, t?: TechTier) => (isTieredTech(k) ? brandOf(t, k).capacity : 1);
export const tierHeat = (k: FurnKind, t?: TechTier) => (isTieredTech(k) ? brandOf(t, k).heat : 1);
export const tierHack = (t?: TechTier) => TECH_BRANDS[tierOf(t)].hack;
export const tierRisk = (k: FurnKind, t?: TechTier) => (isTieredTech(k) ? brandOf(t, k).risk : 1);
export const techLabel = (k: FurnKind, t?: TechTier) =>
  isTieredTech(k) && t && t !== 2 ? `${brandOf(t, k).name} ${FURN[k].name}` : FURN[k].name;

/** Starter essentials that never go out of stock online so the player is never soft-locked. */
const ALWAYS_IN_STOCK: ReadonlySet<FurnKind> = new Set(['planter', 'bagger', 'computer', 'shelf', 'bed']);

/**
 * Deterministic daily check for whether an online catalog SKU is temporarily out of stock (~12% chance,
 * rotating every 1–2 days). Never blocks starter essentials and never blocks Tier 1 + Tier 2 + Tier 3 simultaneously.
 */
export function onlineOutOfStock(seed: number, day: number, k: FurnKind, tier?: TechTier): { out: boolean; backDay: number } {
  if (ALWAYS_IN_STOCK.has(k)) return { out: false, backDay: day };
  const t = tierOf(tier);
  const window = Math.floor((day - 1) / 2);
  const rng = new Rng(hashSeed(`stockout:${seed}:${window}:${k}:${t}`));
  if (rng.next() >= 0.12) return { out: false, backDay: day };
  // For tiered items, never let all 3 tiers be out at the same time (Tier 1 stays available as fallback if T2 & T3 are both out).
  if (isTieredTech(k) && t === 1) {
    const r2 = new Rng(hashSeed(`stockout:${seed}:${window}:${k}:2`)).next() < 0.12;
    const r3 = new Rng(hashSeed(`stockout:${seed}:${window}:${k}:3`)).next() < 0.12;
    if (r2 && r3) return { out: false, backDay: day };
  }
  const backDay = (window + 1) * 2 + 1;
  return { out: true, backDay };
}
