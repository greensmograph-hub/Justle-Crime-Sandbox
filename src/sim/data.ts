import type { BizKind } from '../world/city';
import type { UnitKind } from '../world/interior';

/** All tuning numbers live here. */
export type Item =
  | 'kit' | 'snacks' | 'sugar' | 'paper' | 'ink' | 'cards' | 'shells' | 'discs' // supplies
  | 'weed' | 'edibles' | 'vapes' | 'hooch' | 'topshelf' | 'sheets' | 'ids' | 'bootlegs' | 'hot' | 'parts' | 'burners' // product
  | 'parcel';
/** crate: how many fit in one box. pocket: small enough to carry loose. */
export interface ItemSpec { name: string; price: number; illegal: boolean; crate: number; pocket: boolean; color: number }
const it = (name: string, price: number, illegal: boolean, crate: number, pocket: boolean, color: number): ItemSpec => ({ name, price, illegal, crate, pocket, color });
export const ITEMS: Record<Item, ItemSpec> = {
  kit: it('Grow kits', 30, false, 4, false, 0xb8e08a), snacks: it('Snacks', 4, false, 20, true, 0xffc070), sugar: it('Sugar', 5, false, 12, false, 0xf4f0e8),
  paper: it('Bond paper', 25, false, 4, false, 0xf0ece0), ink: it('Green ink', 45, false, 4, false, 0x70b088), cards: it('Blank cards', 8, false, 16, false, 0xc8d0dc),
  shells: it('Plastic shells', 6, false, 15, false, 0xb0b4bc), discs: it('Blank discs', 2, false, 30, false, 0xd0c8f0),
  weed: it('Weed', 15, true, 20, true, 0x7ac05a), edibles: it('Edibles', 23, true, 20, true, 0xd89a70), vapes: it('Vapes', 36, true, 16, true, 0x80c8c0),
  hooch: it('Moonshine', 16, true, 16, false, 0xe8e0b0), topshelf: it('Fake top shelf', 30, true, 16, false, 0xc88a3a),
  sheets: it('Uncut bills', 70, true, 12, false, 0x90b890), ids: it('Fake IDs', 58, true, 12, true, 0x90b0d8), bootlegs: it('Bootleg discs', 11, true, 30, true, 0xb090e0),
  hot: it('Hot goods', 36, true, 6, false, 0x8ab0e0), parts: it('Phone parts', 22, true, 18, false, 0x98a898), burners: it('Burner phones', 72, true, 12, true, 0x606a78),
  parcel: it('Parcel', 0, true, 1, true, 0xd0a070),
};
export const ITEM_KEYS = Object.keys(ITEMS) as Item[];
/** Everything with a street price that moves with local supply and demand. */
export const PRODUCTS = ITEM_KEYS.filter(k => ITEMS[k].illegal && k !== 'parcel');

export interface BizSpec { label: string; sells: Item[]; buys: Partial<Record<Item, number>>; value: number; income: number; launder: number }
export const BIZ: Record<BizKind, BizSpec> = {
  corner: { label: 'Corner store', sells: ['snacks', 'sugar'], buys: { weed: 8, vapes: 8, bootlegs: 10, hooch: 6 }, value: 2600, income: 90, launder: 500 },
  garden: { label: 'Garden supply', sells: ['kit', 'sugar'], buys: { weed: 6, hooch: 6 }, value: 3000, income: 90, launder: 400 },
  print: { label: 'Print shop', sells: ['paper', 'ink', 'cards'], buys: { edibles: 6, sheets: 4 }, value: 3400, income: 110, launder: 600 },
  bar: { label: 'Bar', sells: ['snacks'], buys: { hooch: 14, topshelf: 12, weed: 12, ids: 5 }, value: 4800, income: 160, launder: 900 },
  diner: { label: 'Diner', sells: ['snacks', 'sugar'], buys: { edibles: 12, topshelf: 6, weed: 5 }, value: 3800, income: 140, launder: 700 },
  laundry: { label: 'Laundromat', sells: [], buys: { weed: 6, sheets: 5, bootlegs: 6 }, value: 5200, income: 80, launder: 2400 },
  pawn: { label: 'Pawn shop', sells: [], buys: { hot: 6, burners: 8, sheets: 4 }, value: 4200, income: 120, launder: 800 },
  garage: { label: 'Garage', sells: [], buys: { hot: 3, parts: 10, hooch: 6 }, value: 4600, income: 130, launder: 700 },
  barber: { label: 'Barber', sells: [], buys: { weed: 9, bootlegs: 12, ids: 5 }, value: 2400, income: 80, launder: 500 },
  phones: { label: 'Electronics', sells: ['shells', 'discs'], buys: { burners: 10, parts: 12, vapes: 8 }, value: 4000, income: 130, launder: 800 },
  video: { label: 'Video store', sells: ['discs', 'snacks'], buys: { bootlegs: 24, edibles: 6, ids: 6 }, value: 2800, income: 90, launder: 600 },
  bank: { label: 'Bank', sells: [], buys: {}, value: 0, income: 0, launder: 0 },
  home: { label: 'Safehouse', sells: [], buys: {}, value: 0, income: 0, launder: 0 },
};

export type Tier = 'high' | 'standard' | 'discount';
export const TIERS: Record<Tier, { label: string; mult: number; rel: number }> = {
  high: { label: 'High price', mult: 1.3, rel: -2 },
  standard: { label: 'Standard', mult: 1, rel: 1 },
  discount: { label: 'Discount', mult: 0.8, rel: 5 },
};

/**
 * Production runs in chains, each step worth more than the last:
 *   grow kits > weed > edibles (with snacks) or vapes (with shells)
 *   sugar > moonshine > fake top shelf (with paper for labels)
 *   paper and ink > uncut bills > cash; paper and blank cards > fake IDs
 *   blank discs > bootleg discs
 *   hot goods > phone parts > burner phones (with shells)
 * Every step can be sold as it is, or fed into the next machine.
 */
export type FurnKind = 'planter' | 'oven' | 'vaper' | 'still' | 'bottler' | 'printer' | 'cutter' | 'laminator' | 'burner' | 'strip' | 'lab' | 'shelf' | 'bed' | 'table' | 'sofa' | 'lamp' | 'tv' | 'camera' | 'server';
export interface Recipe { needs: Partial<Record<Item, number>>; hours: number; out: Partial<Record<Item, number>>; cash: number; verb: string }
export interface FurnSpec { name: string; cost: number; w: number; d: number; h: number; note: string; recipe?: Recipe }
export const FURN: Record<FurnKind, FurnSpec> = {
  planter: { name: 'Planter', cost: 200, w: 1.2, d: 0.7, h: 0.6, note: 'Grow kit in, 10 weed out', recipe: { needs: { kit: 1 }, hours: 5, out: { weed: 10 }, cash: 0, verb: 'Growing' } },
  oven: { name: 'Oven', cost: 450, w: 0.8, d: 0.8, h: 1, note: '5 weed and 5 snacks in, 10 edibles out', recipe: { needs: { weed: 5, snacks: 5 }, hours: 3, out: { edibles: 10 }, cash: 0, verb: 'Baking' } },
  vaper: { name: 'Vape bench', cost: 650, w: 1.2, d: 0.7, h: 1, note: '5 weed and 8 shells in, 8 vapes out', recipe: { needs: { weed: 5, shells: 8 }, hours: 3, out: { vapes: 8 }, cash: 0, verb: 'Filling' } },
  still: { name: 'Still', cost: 300, w: 0.9, d: 0.9, h: 1.5, note: '4 sugar in, 8 moonshine out', recipe: { needs: { sugar: 4 }, hours: 4, out: { hooch: 8 }, cash: 0, verb: 'Running' } },
  bottler: { name: 'Bottling table', cost: 400, w: 1.3, d: 0.8, h: 1, note: '8 moonshine and 1 paper in, 8 fake top shelf out', recipe: { needs: { hooch: 8, paper: 1 }, hours: 2, out: { topshelf: 8 }, cash: 0, verb: 'Bottling' } },
  printer: { name: 'Bill printer', cost: 700, w: 1, d: 0.8, h: 1.1, note: '1 paper and 1 ink in, 4 uncut bills out', recipe: { needs: { paper: 1, ink: 1 }, hours: 4, out: { sheets: 4 }, cash: 0, verb: 'Printing' } },
  cutter: { name: 'Bill cutter', cost: 500, w: 1, d: 0.7, h: 1, note: '4 uncut bills in, $170 cash out', recipe: { needs: { sheets: 4 }, hours: 6, out: {}, cash: 170, verb: 'Cutting' } },
  laminator: { name: 'ID laminator', cost: 550, w: 0.9, d: 0.7, h: 1, note: '1 paper and 4 cards in, 4 fake IDs out', recipe: { needs: { paper: 1, cards: 4 }, hours: 4, out: { ids: 4 }, cash: 0, verb: 'Laminating' } },
  burner: { name: 'Disc tower', cost: 350, w: 0.6, d: 0.7, h: 1.2, note: '10 blank discs in, 10 bootlegs out', recipe: { needs: { discs: 10 }, hours: 2, out: { bootlegs: 10 }, cash: 0, verb: 'Burning' } },
  strip: { name: 'Strip bench', cost: 250, w: 1.4, d: 0.7, h: 0.95, note: '2 hot goods in, 8 phone parts out', recipe: { needs: { hot: 2 }, hours: 2, out: { parts: 8 }, cash: 0, verb: 'Stripping' } },
  lab: { name: 'Phone lab', cost: 750, w: 1.4, d: 0.8, h: 1.2, note: '4 parts and 4 shells in, 4 burner phones out', recipe: { needs: { parts: 4, shells: 4 }, hours: 4, out: { burners: 4 }, cash: 0, verb: 'Assembling' } },
  shelf: { name: 'Storage rack', cost: 120, w: 1.6, d: 0.6, h: 1.8, note: 'Holds 60 units for you and your crew' },
  bed: { name: 'Bed', cost: 150, w: 1.3, d: 2, h: 0.5, note: 'Sleep until morning' },
  table: { name: 'Table', cost: 60, w: 1.4, d: 0.8, h: 0.8, note: 'Somewhere to put crates' },
  sofa: { name: 'Sofa', cost: 140, w: 1.8, d: 0.8, h: 0.7, note: 'Rest to heal' },
  lamp: { name: 'Lava lamp', cost: 40, w: 0.3, d: 0.3, h: 1.2, note: 'Sets the mood' },
  tv: { name: 'Tube TV', cost: 110, w: 0.9, d: 0.7, h: 1, note: 'Shows the news in town' },
  camera: { name: 'AI camera', cost: 380, w: 0.3, d: 0.3, h: 2.1, note: 'Spots raids early and helps hold them off' },
  server: { name: 'Ledger AI', cost: 1400, w: 0.7, d: 0.8, h: 1.7, note: 'Launders spare cash here every day by itself' },
};
export const FURN_KEYS = Object.keys(FURN) as FurnKind[];
export const SHELF_ROOM = 60;
export const POCKET = 24;
export const DRONE_COST = 500;
/** What it costs to buy each kind of unit, in clean money, and to keep it running each day. */
export const UNITS: Record<UnitKind, { label: string; cost: number; upkeep: number }> = {
  lockup: { label: 'Lock-up', cost: 500, upkeep: 10 }, studio: { label: 'Studio', cost: 900, upkeep: 18 }, flat: { label: 'Flat', cost: 1200, upkeep: 25 }, office: { label: 'Office', cost: 2200, upkeep: 40 },
  loft: { label: 'Loft', cost: 2600, upkeep: 45 }, warehouse: { label: 'Warehouse', cost: 3200, upkeep: 50 }, penthouse: { label: 'Penthouse', cost: 9000, upkeep: 140 },
};

export const DAY_SECONDS = 480;
export const DEPOSIT_CAP = 1000;
export const LAUNDER_CUT = 0.1;
export const TRUST_TO_DEAL = 8;
export const TRUST_TO_FRONT = 15;
export const TRUST_TO_SELL_UP = 22;
export const FAVOR_STEP = 12;
export const FRONT_COST = 400;
export const PROTECTION = 35;
export const WAGE = 60;
export const BRIBE = 220;
/** What a garage pays for a stolen car, low to high. */
export const CHOP_PAY: [number, number] = [110, 200];
export const TRUCE = 800;
