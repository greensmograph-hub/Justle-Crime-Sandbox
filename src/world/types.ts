import type { BizKind, DistrictKind } from './city';

/** What sort of city it is. A metro is what every city was before there was a choice, and is built with exactly the same random numbers. */
export type CityType = 'metro' | 'border' | 'resort' | 'mill' | 'capital' | 'oldport';
type Floors = Record<DistrictKind, [number, number]>;
type Mix = Record<DistrictKind, [BizKind, number][]>;
interface Shape {
  /** Three districts on top of one of each kind. */ extra: DistrictKind[];
  /** Building heights that differ from a metro's. */ floors?: Partial<Floors>;
  /** How much more or less common a kind of shop is than in a metro. */ shops?: Partial<Record<BizKind, number>>;
}
const SHAPES: Record<Exclude<CityType, 'metro'>, Shape> = {
  border: { extra: ['industrial', 'industrial', 'rowhouse'], shops: { garage: 1.6, pawn: 1.6, chop: 1.5, liquor: 2 } },
  resort: { extra: ['downtown', 'oldtown', 'oldtown'], floors: { oldtown: [3, 7] }, shops: { bar: 2, diner: 1.4, jewelry: 1.5, streetwear: 1.4, arcade: 3, tattoo: 2 } },
  mill: { extra: ['industrial', 'industrial', 'projects'], floors: { downtown: [4, 8], oldtown: [2, 4], projects: [3, 6], industrial: [1, 4] }, shops: { bar: 1.4, garden: 1.5, laundry: 1.4, jewelry: 0.4, render: 0.5, gym: 2, liquor: 1.6 } },
  capital: { extra: ['downtown', 'downtown', 'oldtown'], floors: { downtown: [7, 15], oldtown: [3, 6] }, shops: { print: 1.5, phones: 1.4, diner: 1.3, gym: 2, records: 1.5 } },
  oldport: { extra: ['oldtown', 'industrial', 'rowhouse'], floors: { oldtown: [3, 6] }, shops: { jewelry: 2, pawn: 1.6, bar: 1.3, tattoo: 3, records: 2 } },
};
/** The plan for a type of city, or null for a metro. */
export function shapeOf(type: CityType, floors: Floors, mix: Mix): { kinds: DistrictKind[]; floors: Floors; mix: Mix } | null {
  if (type === 'metro') return null;
  const s = SHAPES[type], shops = (list: [BizKind, number][]) => list.map(([k, n]): [BizKind, number] => [k, n * (s.shops?.[k] ?? 1)]);
  return { kinds: ['downtown', 'oldtown', 'projects', 'industrial', 'rowhouse', ...s.extra], floors: { ...floors, ...s.floors }, mix: Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, shops(v)])) as Mix };
}
