/**
 * Tech hardware tiers & fictional 90s manufacturers sold on Circuit Shack.
 * Existing saves without a `tier` field default to Tier 2 (GateWayz · Standard) so nothing regresses.
 */
import { FURN, SLOTS_PER_COMPUTER, type FurnKind } from './data';

export type TechTier = 1 | 2 | 3;

export interface BrandSpec {
  tier: TechTier;
  name: string;
  label: string;
  tagline: string;
  /** Purchase price multiplier relative to FURN[k].cost. */
  cost: number;
  /** Output / speed multiplier (coins, frames, clicks, burn speed, laundering). */
  output: number;
  /** Expansion slots on a Computer (8 / 12 / 18). */
  slots: number;
  /** Shared capacity multiplier for server racks, hard drives, and room coolers. */
  capacity: number;
  /** Room heat load multiplier for rigs & render nodes (higher = hotter). */
  heat: number;
  /** Hack exposure multiplier on computers (higher = easier to break into). */
  hack: number;
  /** Power kW draw multiplier (Apex Silicon runs leaner per unit). */
  draw: number;
}

export const TECH_BRANDS: Record<TechTier, BrandSpec> = {
  1: {
    tier: 1,
    name: 'ValueByte',
    label: 'Budget',
    tagline: 'Yellowed plastic. Honest prices.',
    cost: 0.7,
    output: 0.75,
    slots: 8,
    capacity: 0.75,
    heat: 1.25,
    hack: 1.25,
    draw: 1.0,
  },
  2: {
    tier: 2,
    name: 'GateWayz',
    label: 'Standard',
    tagline: 'Dependable grey metal for every room.',
    cost: 1.0,
    output: 1.0,
    slots: SLOTS_PER_COMPUTER,
    capacity: 1.0,
    heat: 1.0,
    hack: 1.0,
    draw: 1.0,
  },
  3: {
    tier: 3,
    name: 'Apex Silicon',
    label: 'Pro',
    tagline: 'Anodized black workstations built for scale.',
    cost: 2.2,
    output: 1.55,
    slots: 18,
    capacity: 1.5,
    heat: 0.75,
    hack: 0.7,
    draw: 0.85,
  },
};

/** Hardware kinds that come in ValueByte / GateWayz / Apex Silicon tiers. */
export const TIERED_TECH: ReadonlySet<FurnKind> = new Set<FurnKind>([
  'computer', 'netrack', 'drives', 'server',
  'rig', 'node', 'phonewall', 'burner', 'cooler',
]);

export const isTieredTech = (k: FurnKind) => TIERED_TECH.has(k);
export const tierOf = (t?: TechTier): TechTier => (t === 1 || t === 3 ? t : 2);
export const brandOf = (t?: TechTier): BrandSpec => TECH_BRANDS[tierOf(t)];
export const tierPrice = (k: FurnKind, t?: TechTier) =>
  isTieredTech(k) ? Math.round((FURN[k].cost * brandOf(t).cost) / 5) * 5 : FURN[k].cost;
export const tierDraw = (k: FurnKind, t?: TechTier) => {
  const base = FURN[k].draw ?? 0;
  if (!base || !isTieredTech(k)) return base;
  return Math.max(1, Math.round(base * brandOf(t).draw * 10) / 10);
};
export const tierSlots = (t?: TechTier) => brandOf(t).slots;
export const tierOutput = (k: FurnKind, t?: TechTier) => (isTieredTech(k) ? brandOf(t).output : 1);
export const tierCapacity = (k: FurnKind, t?: TechTier) => (isTieredTech(k) ? brandOf(t).capacity : 1);
export const tierHeat = (k: FurnKind, t?: TechTier) => (isTieredTech(k) ? brandOf(t).heat : 1);
export const tierHack = (t?: TechTier) => brandOf(t).hack;
export const techLabel = (k: FurnKind, t?: TechTier) =>
  isTieredTech(k) && t && t !== 2 ? `${brandOf(t).name} ${FURN[k].name}` : FURN[k].name;
