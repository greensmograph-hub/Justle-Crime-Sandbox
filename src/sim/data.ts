import type { Harm } from './damage';
import type { BizKind } from '../world/city';
import type { UnitKind, Unit } from '../world/interior';

/** All tuning numbers live here. */
export type Item =
  | 'soil' | 'seeds' | 'water' | 'tapwater' | 'yarddirt' | 'snacks' | 'sugar' | 'paper' | 'ink' | 'cards' | 'shells' | 'discs' | 'tees' | 'stones' | 'sims' | 'dtgink' | 'neon' | 'inhaler' | 'rawdenim' | 'thread' | 'leather' | 'fittings' // supplies
  | 'lumber' | 'bricks' | 'pipes' | 'sheet' // building materials, for upgrades: see upgrades.ts
  | 'weed' | 'jars' | 'edibles' | 'vapes' | 'hooch' | 'topshelf' | 'sheets' | 'ids' | 'bootlegs' | 'hot' | 'parts' | 'burners' | 'knockoffs' | 'gold' | 'chains' | 'carparts' | 'denim' | 'bags' // product: 'knockoffs' are the bootleg t-shirts, under the name saves know
  | 'j_fake' | 'j_silver' | 'j_gold' | 'j_diamond' | 'j_digital' | 'j_steel' | 'j_goldwatch' | 'j_iced' | 'j_ring' | 'j_necklace' | 'j_watch' // jewelry off your body
  | 'g_bandana' | 'g_skimask' | 'g_balaclava' | 'g_kevlar' | 'g_platevest' | 'g_workgloves' | 'g_tacgloves' // wearable stealth & armor gear off your body
  | 'brick' | 'shimmer' | 'sparkle' // Brick and Sparkle, both made up, with what they are made from
  | 'parcel' | 'ride' // never sold: a job's parcel, and a stolen car waiting on a lift
  | 'cash' // a duffel bag of bills, where the count is dollars: see cash.ts
  | 'whisky' | 'cigars' | 'watches' | 'guns' // only from out of town: see smuggling.ts
  | 'strongbox' // a gang's savings, locked
  | 'cognac' | 'saffron' | 'emeralds' // only from the longshoremen's hall: see rare.ts
  | 'loot' | 'drill' | 'jammer' | 'file' | 'bars' // bank jobs: bundles of $100, the tools, and a federal case file
  | 'chip' // Brick broken small enough to pocket: see CHIPS
  | 'coffee' | 'sneakers' | 'processors' | 'silk' | 'scent' | 'vinyl' | 'designerbag' | 'designerglasses' // hall only too
  | 'handtruck' // folded up, in a trunk: see dolly.ts
  | 'bugspray' | 'tarp' | 'fert'
  | 'picks' // lock picks, see picks.ts
  | 'shake' // weed from a plant that was let go dry
  | 'drybags' // the same, bagged, which is the only way anybody in the street takes it
  | 'paint' | 'tile' | 'marble' // for renovation jobs: see reno.ts
  | 'bikeparts' | 'bikeframes' | 'bicycles' // see bicycles.ts
  | 'baggies' // weed in bags, see packaging.ts ('bags' are the knockoff handbags)
  | 'mash' | 'propane' | 'empties' | 'labels' | 'rotgut' | 'aged' // moonshine, see shine.ts
  | 'oldgoods' | 'oldtools' | 'oldrecords'; // out of a storage unit, where the count is dollars: see storage.ts
/** crate: how many fit in one box. pocket: small enough to carry loose. */
export interface ItemSpec { name: string; price: number; illegal: boolean; crate: number; pocket: boolean; color: number }
const it = (name: string, price: number, illegal: boolean, crate: number, pocket: boolean, color: number): ItemSpec => ({ name, price, illegal, crate, pocket, color });
export const ITEMS: Record<Item, ItemSpec> = {
  soil: it('Potting soil', 16, false, 4, false, 0xb08058), seeds: it('Seed packets', 10, false, 10, true, 0xd8c060), water: it('Water bottles', 2, false, 12, true, 0x68b8f0),
  tapwater: it('Tap water', 0, false, 12, true, 0x7cb8b0), yarddirt: it('Yard dirt', 0, false, 4, false, 0x7e6446),
  snacks: it('Snacks', 4, false, 20, true, 0xffc070), sugar: it('Sugar', 5, false, 12, false, 0xf4f0e8),
  paper: it('Bond paper', 25, false, 4, false, 0xf0ece0), ink: it('Green ink', 45, false, 4, false, 0x70b088), cards: it('Blank cards', 8, false, 16, false, 0xc8d0dc),
  shells: it('Plastic shells', 6, false, 15, false, 0xb0b4bc), discs: it('Blank discs', 2, false, 30, false, 0xd0c8f0),
  weed: it('Weed', 15, true, 20, true, 0x7ac05a), jars: it('Cured jars', 26, true, 12, true, 0x4f9a68), edibles: it('Edibles', 23, true, 20, true, 0xe0408c), vapes: it('Vapes', 36, true, 16, true, 0x80c8c0),
  hooch: it('Moonshine', 30, true, 16, false, 0xe8e0b0), topshelf: it('Fake top shelf', 54, true, 16, false, 0xc88a3a),
  sheets: it('Uncut bills', 65, true, 12, false, 0x90b890), ids: it('Fake IDs', 58, true, 12, true, 0x90b0d8), bootlegs: it('Bootleg discs', 11, true, 30, true, 0xb090e0),
  hot: it('Hot goods', 36, true, 6, false, 0x8ab0e0), parts: it('Phone parts', 22, true, 18, false, 0x98a898), burners: it('Burner phones', 72, true, 12, true, 0x606a78),
  dtgink: it('Garment ink', 22, false, 8, true, 0x50c0d0), tees: it('Blank garments', 5, false, 30, false, 0xf0f0ec), stones: it('Glass stones', 6, false, 16, true, 0xa8e0f0), sims: it('SIM cards', 8, false, 30, true, 0xe8d070),
  knockoffs: it('Bootleg t-shirts', 27, true, 20, true, 0xe05a7a), gold: it('Melted gold', 88, true, 8, true, 0xf0c040), chains: it('Fake chains', 58, true, 12, true, 0xffe080), carparts: it('Car parts', 27, true, 9, false, 0x909aa4),
  j_fake: it('Fake chain (to wear)', 58, false, 12, true, 0xe8c860), j_silver: it('Silver chain', 350, false, 8, true, 0xc8ccd4), j_gold: it('Gold chain', 1500, false, 8, true, 0xf0b830), j_diamond: it('Diamond chain', 5200, false, 8, true, 0xd8f0ff),
  j_digital: it('Digital watch', 60, false, 8, true, 0x808890), j_steel: it('Steel watch', 700, false, 8, true, 0xb8bcc4), j_goldwatch: it('Gold watch', 2800, false, 8, true, 0xf0b830), j_iced: it('Iced out watch', 7500, false, 8, true, 0xd8f0ff),
  j_ring: it('Found ring', 42, false, 20, true, 0xf0c848), j_necklace: it('Found necklace', 30, false, 20, true, 0xf0d060), j_watch: it('Found watch', 34, false, 20, true, 0xc8b070),
  g_bandana: it('Bandana', 35, false, 6, true, 0x2a2e38), g_skimask: it('Ski mask', 95, false, 6, true, 0x1c2026), g_balaclava: it('Tactical balaclava', 240, false, 6, true, 0x14181e),
  g_kevlar: it('Concealed vest', 420, false, 4, true, 0x262c34), g_platevest: it('Heavy tactical vest', 980, false, 4, true, 0x161a20),
  g_workgloves: it('Work gloves', 25, false, 6, true, 0x8a6c44), g_tacgloves: it('Tactical gloves', 120, false, 6, true, 0x1e2228),
  whisky: it('Imported whisky', 46, true, 12, false, 0xb8702a), cigars: it('Smuggled cigars', 34, true, 16, true, 0x9a6438), watches: it('Smuggled watches', 84, true, 10, true, 0xd8c890), guns: it('Handguns', 160, true, 6, false, 0x7c8698),
  neon: it('Glint salts', 40, false, 12, false, 0x9ad0e8), inhaler: it('Blank inhalers', 1, false, 48, true, 0x8c98a8),
  lumber: it('Lumber', 12, false, 10, false, 0xc89058), bricks: it('Bricks', 8, false, 12, false, 0xb0604a), pipes: it('Pipes', 14, false, 8, false, 0x8fa8b8), sheet: it('Sheet metal', 16, false, 8, false, 0xa8b0bc),
  brick: it('Brick', 110, true, 8, false, 0xe8402a), shimmer: it('Raw Sparkle', 16, true, 16, true, 0xc0a0ff), sparkle: it('Sparkle inhalers', 90, true, 16, true, 0xff80e8),
  parcel: it('Parcel', 0, true, 1, true, 0xd0a070), ride: it('Stolen car', 0, true, 1, false, 0xa04040),
  cash: it('Cash', 0, true, 5000, false, 0x5ac070),
  strongbox: it('Strongbox', 0, true, 1, false, 0x5a6270),
  loot: it('Bank bundles', 100, true, 24, false, 0x7ab86a), drill: it('Core drill', 900, false, 1, false, 0xe0902a), jammer: it('Signal jammer', 400, true, 1, true, 0x7a88a0), file: it('Case file', 0, true, 1, false, 0xd8b878),
  bars: it('Gold bars', 1200, true, 6, false, 0xffc830),
  cognac: it('Vintage cognac', 420, true, 6, false, 0xd8862a), saffron: it('Red saffron', 220, true, 10, true, 0xc8382a), emeralds: it('Raw emeralds', 650, true, 8, true, 0x2fbf78),
  // New goods go last: saved schemes number the goods by their order here.
  chip: it('Brick chips', 26, true, 40, true, 0xff6a48),
  coffee: it('Mountain coffee', 120, true, 16, false, 0x8a5a34), sneakers: it('Unreleased sneakers', 280, true, 8, false, 0xf07838), processors: it('Prototype processors', 500, true, 8, true, 0x3a9a78),
  silk: it('Raw silk', 240, true, 8, false, 0xd8589a), scent: it('French perfume', 260, true, 10, true, 0xe8b0d8), vinyl: it('Import pressings', 110, true, 20, false, 0x5868c8),
  rawdenim: it('Denim cloth', 9, false, 16, false, 0x3a5a90), thread: it('Heavy thread', 8, false, 12, true, 0xe0a030),
  leather: it('Faux leather', 18, false, 8, false, 0x7a4a2c), fittings: it('Bag hardware', 9, false, 16, true, 0xd8b048),
  denim: it('Knockoff denim', 46, true, 12, false, 0x4a70b0), bags: it('Knockoff bags', 115, true, 6, false, 0x9a5a34),
  designerbag: it('Designer bag', 950, true, 4, false, 0xc02858), designerglasses: it('Designer glasses', 620, true, 8, true, 0x40a8c8),
  handtruck: it('Hand truck', 60, false, 1, false, 0xd8483a),
  bugspray: it('Pest spray', 18, false, 6, true, 0x60c040),
  tarp: it('Crate cover', 18, false, 12, true, 0x4e5c4a),
  picks: it('Lock picks', 15, false, 20, true, 0xaab4c0),
  fert: it('Fertilizer spray', 20, false, 6, true, 0x3fb8a0),
  shake: it('Dry weed', 9, true, 20, true, 0xa89a50), drybags: it('Bagged dry weed', 11, true, 20, true, 0xc0a860),
  paint: it('Paint', 9, false, 8, false, 0xe8e4f0), tile: it('Tiles', 7, false, 16, false, 0x8cc8b8), marble: it('Marble slabs', 45, false, 8, false, 0xe8e4dc),
  bikeparts: it('Bicycle parts', 14, false, 8, false, 0x9aa6b4), bikeframes: it('Bicycle frames', 26, false, 6, false, 0xd84a38), bicycles: it('Boxed bicycles', 62, false, 2, false, 0x4a90d8),
  baggies: it('Bagged weed', 21, true, 20, true, 0x9ad872),
  mash: it('Barrel of mash', 0, true, 1, false, 0x9a7440), propane: it('Propane canister', 9, false, 6, false, 0xd8d8d0), empties: it('Empty bottles', 1, false, 24, true, 0x90c8b0), labels: it('Printed labels', 14, false, 8, true, 0xf0e4c0),
  rotgut: it('Rough moonshine', 15, true, 16, false, 0xb0b860), aged: it('Oak-aged shine', 90, true, 16, false, 0xa05a20),
  oldgoods: it('Odds and ends', 1, false, 5000, false, 0xb89a70), oldtools: it('Used tools', 1, false, 5000, false, 0x7c8a94), oldrecords: it('Old records', 1, false, 5000, false, 0x6a4a8a),
};
/** Small dealing. One Brick is cut into this many chips at a cutting table, which fit in the pockets and are worth a little more than the Brick was. */
export const CHIPS = { per: 5 };
/** What somebody in the street pays for one, before the district's price. */
export const STREET: Partial<Record<Item, number>> = { weed: 17, chip: 30, drybags: 12, baggies: 24, jars: 27, edibles: 30 };
export const ITEM_KEYS = Object.keys(ITEMS) as Item[];
/** Second-hand things out of a storage unit: a crate of them is counted in the dollars it will fetch. */
export const isSalvage = (k: Item | null | undefined) => k === 'oldgoods' || k === 'oldtools' || k === 'oldrecords';
/** Jewelry that is not on the player's body. It is small enough not to take up room in the pockets. */
export const isJewelry = (k: Item) => k.startsWith('j_');
export const isGear = (k: Item) => k.startsWith('g_');
export const JEWELRY = ITEM_KEYS.filter(isJewelry);
/** Imports that nobody can make and no shop stocks. Only the player gets them, from the longshoremen's hall: see rare.ts. */
/* Ships bring them three at a time, in this order. */
export const RARE: Item[] = ['cognac', 'saffron', 'emeralds', 'coffee', 'sneakers', 'processors', 'silk', 'scent', 'vinyl', 'designerbag', 'designerglasses'];
/** Illegal to hold, but not something shops and runners trade in. */
const UNTRADED: Item[] = ['cash', 'parcel', 'mash', 'ride', 'strongbox', 'loot', 'jammer', 'file', 'bars', ...RARE];
/** Goods nobody in the city makes. */
export const FOREIGN: Item[] = ['whisky', 'cigars', 'watches', 'guns'];
/** What upgrades are built from. Shops sell them, and some of your own turn them out on the side. */
export const MATERIALS: Item[] = ['lumber', 'bricks', 'pipes', 'sheet'];
/** Everything with a street price that moves with local supply and demand. */
export const PRODUCTS = ITEM_KEYS.filter(k => ITEMS[k].illegal && !UNTRADED.includes(k));

export interface BizSpec { label: string; sells: Item[]; /** Of what it sells, the supplies it works with itself. It sells only what it can spare, see `economy` in sim.ts. */ uses?: Item[]; buys: Partial<Record<Item, number>>; value: number; income: number; launder: number; /** The machine this kind of shop runs a quarter faster. */ works?: FurnKind }
export const BIZ: Record<BizKind, BizSpec> = {
  corner: { label: 'Corner store', sells: ['snacks', 'sugar', 'sims', 'inhaler', 'bugspray', 'tarp', 'empties'], buys: { weed: 8, vapes: 8, bootlegs: 10, hooch: 6, cigars: 8, chip: 10 }, value: 2600, income: 90, launder: 500 },
  garden: { label: 'Garden supply', sells: ['soil', 'seeds', 'water', 'fert', 'sugar', 'lumber', 'bricks', 'paint', 'tile', 'bugspray', 'tarp', 'propane', 'empties'], buys: { weed: 6, hooch: 6 }, value: 3000, income: 90, launder: 400 },
  print: { label: 'Print shop', sells: ['paper', 'ink', 'cards', 'tees', 'dtgink', 'labels'], uses: ['paper', 'ink', 'cards', 'tees', 'dtgink'], buys: { edibles: 6, sheets: 4 }, value: 3400, income: 110, launder: 600 },
  gallery: { label: 'Art gallery', sells: [], buys: { whisky: 12, topshelf: 12, cigars: 9 }, value: 9000, income: 90, launder: 500 },
  bar: { label: 'Bar', sells: ['snacks'], buys: { hooch: 14, topshelf: 12, weed: 12, jars: 10, ids: 5, chains: 3, sparkle: 4, whisky: 10 }, value: 4800, income: 160, launder: 900 },
  diner: { label: 'Diner', sells: ['snacks', 'sugar'], uses: ['sugar'], buys: { edibles: 12, topshelf: 6, weed: 5, whisky: 6 }, value: 3800, income: 140, launder: 700 },
  laundry: { label: 'Laundromat', sells: [], buys: { weed: 6, sheets: 5, bootlegs: 6, knockoffs: 10, denim: 6, brick: 6, chip: 15 }, value: 5200, income: 80, launder: 2400 },
  pawn: { label: 'Pawn shop', sells: [], buys: { hot: 6, burners: 8, bags: 4, sheets: 4, gold: 5, chains: 5, watches: 5, guns: 3 }, value: 4200, income: 120, launder: 800 },
  garage: { label: 'Garage', sells: ['pipes', 'sheet', 'propane'], uses: ['pipes', 'sheet'], buys: { hot: 3, parts: 10, hooch: 6, carparts: 12, brick: 6, chip: 15 }, value: 4600, income: 130, launder: 700 },
  barber: { label: 'Barber', sells: [], buys: { weed: 9, jars: 10, bootlegs: 12, ids: 5, knockoffs: 14, denim: 6, bags: 3, cigars: 8, chip: 10 }, value: 2400, income: 80, launder: 500 },
  phones: { label: 'Electronics', sells: ['shells', 'discs', 'sims'], buys: { burners: 10, parts: 12, vapes: 8 }, value: 4000, income: 130, launder: 800 },
  video: { label: 'Video store', sells: ['discs', 'snacks'], buys: { bootlegs: 24, edibles: 6, ids: 6, shimmer: 12 }, value: 2800, income: 90, launder: 600 },
  streetwear: { label: 'Streetwear shop', sells: ['tees', 'dtgink', 'paper', 'rawdenim', 'thread', 'leather', 'fittings'], uses: ['tees', 'dtgink', 'rawdenim', 'thread', 'leather', 'fittings'], buys: { knockoffs: 26, denim: 14, bags: 6, chains: 5, bootlegs: 6, weed: 6, sparkle: 3 }, value: 3600, income: 130, launder: 800, works: 'press' },
  jewelry: { label: 'Jewelry store', sells: ['stones'], uses: ['stones'], buys: { gold: 8, chains: 12, bags: 3, hot: 4, sheets: 3, watches: 7 }, value: 6800, income: 200, launder: 1800, works: 'setter' },
  chop: { label: 'Chop shop', sells: ['sheet', 'pipes'], buys: { carparts: 16, hot: 4, parts: 6, hooch: 4, guns: 2 }, value: 5000, income: 140, launder: 900, works: 'lift' },
  miner: { label: 'Crypto mine', sells: ['shells'], buys: { parts: 10, hot: 3, vapes: 6 }, value: 4400, income: 120, launder: 1000, works: 'rig' },
  clicks: { label: 'Click farm', sells: ['sims', 'cards'], uses: ['sims'], buys: { burners: 12, ids: 6, vapes: 5 }, value: 3800, income: 120, launder: 700, works: 'phonewall' },
  render: { label: 'Render farm', sells: ['discs'], buys: { edibles: 8, vapes: 8, bootlegs: 8 }, value: 5200, income: 150, launder: 900, works: 'node' },
  gas: { label: 'Gas station', sells: ['snacks', 'water', 'pipes', 'propane'], buys: { vapes: 8, cigars: 8, weed: 5, carparts: 5 }, value: 5200, income: 160, launder: 1100 },
  liquor: { label: 'Liquor store', sells: ['snacks', 'sugar', 'empties'], buys: { topshelf: 14, whisky: 9, hooch: 7, cigars: 6 }, value: 3600, income: 130, launder: 900 },
  gym: { label: 'Gym', sells: ['water'], buys: { jars: 7, knockoffs: 8, denim: 4, vapes: 6 }, value: 4400, income: 130, launder: 1400 },
  tattoo: { label: 'Tattoo parlor', sells: ['ink'], uses: ['ink'], buys: { weed: 9, jars: 8, chains: 4, sparkle: 2 }, value: 2600, income: 90, launder: 600 },
  records: { label: 'Record store', sells: ['discs'], buys: { bootlegs: 18, edibles: 6, shimmer: 6 }, value: 2700, income: 90, launder: 600 },
  arcade: { label: 'Arcade', sells: ['snacks'], buys: { edibles: 8, burners: 6, shimmer: 8, bootlegs: 8 }, value: 4200, income: 140, launder: 1600 },
  cycles: { label: 'Bicycle store', sells: ['bikeparts', 'pipes', 'paint'], uses: ['bikeparts', 'pipes', 'paint'], buys: { bicycles: 6, hot: 3, weed: 7, edibles: 5 }, value: 3400, income: 100, launder: 600, works: 'bikestand' },
  bank: { label: 'Bank', sells: [], buys: {}, value: 0, income: 0, launder: 0 },
  checks: { label: 'Check casher', sells: [], buys: { sheets: 5, ids: 7 }, value: 5600, income: 140, launder: 1500 },
  home: { label: 'Safehouse', sells: [], buys: {}, value: 0, income: 0, launder: 0 },
};
// Whoever drinks moonshine will take a rough batch, and whoever pours the fake stuff wants the aged.
for (const spec of Object.values(BIZ)) { if (spec.buys.hooch) spec.buys.rotgut = Math.ceil(spec.buys.hooch / 2); if (spec.buys.topshelf) spec.buys.aged = Math.ceil(spec.buys.topshelf / 2); }
// Whoever takes weed takes it bagged, and takes it dry too, though not as much of it.
for (const spec of Object.values(BIZ)) if (spec.buys.weed) { spec.buys.shake = spec.buys.drybags = Math.ceil(spec.buys.weed / 2); spec.buys.baggies = spec.buys.weed; }

/**
 * Shops that make things work through their supplies overnight and get deliveries, out of sight. A shelf of their own supplies
 * holds `crates`. `keep` is the part of a
 * full shelf they hold back, and `wants` the level under which they buy more. A delivery misses some nights (`missed`),
 * or brings between these parts of what the shelf is short. A shop that ran out loses up to `short` of a day's income.
 */
export const SUPPLY = { crates: 3, keep: 0.2, wants: 0.5, missed: 0.25, brings: [0.2, 1] as [number, number], short: 0.25 };

export type Tier = 'high' | 'standard' | 'discount';
export const TIERS: Record<Tier, { label: string; mult: number; rel: number }> = {
  high: { label: 'High price', mult: 1.3, rel: -2 },
  standard: { label: 'Standard', mult: 1, rel: 1 },
  discount: { label: 'Discount', mult: 0.8, rel: 5 },
};

/**
 * Production runs in chains, each step worth more than the last:
 *   soil, seeds and water > weed > cured jars, or edibles (with snacks), or vapes (with shells)
 *   sugar and water > mash > moonshine (with propane and empty bottles) > fake top shelf (with printed labels), or oak-aged. See shine.ts
 *   paper and ink > uncut bills > cash; paper and blank cards > fake IDs
 *   blank discs > bootleg discs
 *   hot goods > phone parts > burner phones (with shells)
 *   blank tees and garment ink > bootleg t-shirts; denim cloth and thread > knockoff denim; faux leather and hardware > knockoff bags
 *   hot goods > melted gold > fake chains (with glass stones)
 *   stolen cars > car parts, on a lift in a garage or chop shop
 *   Brick is bought from its cartel (cartel.ts) and cut into chips
 *   glint salts > raw Sparkle > Sparkle inhalers (with blank inhalers). Crystal tanks grow faster in the cool of night
 *   SIM cards > clicks. Mining rigs and render nodes need only power; see online.ts
 * Every step can be sold as it is, or fed into the next machine.
 */
export type FurnKind = 'corkboard' | 'planter' | 'bagger' | 'dryer' | 'oven' | 'vaper' | 'mashbarrel' | 'still' | 'oakbarrel' | 'bottler' | 'printer' | 'cutter' | 'laminator' | 'burner' | 'strip' | 'lab' | 'press' | 'jeanssew' | 'bagsew' | 'crucible' | 'setter' | 'lift' | 'phonewall' | 'rig' | 'node' | 'cutting' | 'trap' | 'dome' | 'cooler' | 'pump' | 'shelf' | 'bed' | 'twinbed' | 'nightstand' | 'table' | 'sofa' | 'railsofa' | 'railchair' | 'chsofa' | 'chchair' | 'denimsofa' | 'recliner' | 'ovaltable' | 'vidconsole' | 'stereorack' | 'bftable' | 'vinylchair' | 'uplighter' | 'phonestand' | 'diamondrug' | 'lamp' | 'cerlamp' | 'treelamp' | 'tv' | 'camera' | 'fobdoor' | 'computer' | 'netrack' | 'drives' | 'server' | 'safe' | 'workbench' | 'housebar' | 'bikejig' | 'bikestand' | 'bikerack' | HangKind | GuardKind | GameKind | ClubKind | TrophyKind;
/** What makes a place of the player's own a pool hall or a gaming den, see talent.ts. */
export type HangKind = 'pooltable' | 'punchbag' | 'arcade' | 'gamedesk';
/** Equipment that only protects, see risks.ts. */
export type GuardKind = 'fan' | 'filter' | 'stitchlamp' | 'vent' | 'extinguisher' | 'uvcheck' | 'duplicator' | 'simcheck' | 'scope' | 'scanner' | 'books' | 'wheelstand' | 'tester' | 'blackout';
/** Kept for show. Earned, never sold: see story.ts. */
export type TrophyKind = 'armchair' | 'hatstand' | 'chess' | 'goldphone' | 'photos' | 'framedbat' | 'guncase' | 'rug' | 'modelship' | 'engine' | 'strongdoor' | 'neonsign' | 'bigwheel' | 'citykey' | 'beertap' | 'bust' | 'fishtank' | 'grandclock' | 'statue';
/** Hours a weed plant takes. */
export const GROW_HOURS = 60;
export interface Recipe { needs: Partial<Record<Item, number>>; hours: number; out: Partial<Record<Item, number>>; cash: number; verb: string; /** Goes straight to your click balance. */ clicks?: number; /** Another thing the machine takes in place of its one supply, and what comes out then. */ alt?: { take: Item; give: Item } }
export interface FurnSpec { name: string; cost: number; w: number; d: number; h: number; note: string; recipe?: Recipe; /** Runs by itself on power, in dollars a day, and warms the room. */ runs?: { power: number }; /** People gamble at it. */ game?: boolean; /** How many units of goods it stores. */ stores?: number; /** Part of a club, and how many guests it has room for. */ club?: { holds: number; music?: number }; /** Earned, and not for sale. */ trophy?: boolean; /** Kilowatts it takes from the place it stands in, see power.ts. */ draw?: number; /** Part of a pool hall or a gaming den: how many play at it, and what each pays an hour. */ hang?: { at: 'hall' | 'den'; seats: number; fee: number }; /** Goes on a wall, see wallfit.ts. */ wall?: boolean; }
const trophy = (name: string, w: number, d: number, h: number, note: string): FurnSpec => ({ name, cost: 0, w, d, h, note, trophy: true });
export const FURN: Record<FurnKind, FurnSpec> = {
  planter: { name: 'Planter', cost: 200, w: 1.2, d: 0.7, h: 0.6, note: 'Soil, seeds and water in, 26 weed out in 2.5 days. Water it every day. Its grow light costs $8 a day', recipe: { needs: { soil: 1, seeds: 1, water: 1 }, hours: GROW_HOURS, out: { weed: 26 }, cash: 0, verb: 'Growing' } },
  bagger: { name: 'Bagging table', cost: 120, w: 1.2, d: 0.7, h: 1.0, note: '8 weed in, 8 bags out. Quick. Dry weed bags too, and sells for much less', recipe: { needs: { weed: 8 }, hours: 1, out: { baggies: 8 }, cash: 0, verb: 'Bagging', alt: { take: 'shake', give: 'drybags' } } },
  dryer: { name: 'Drying rack', cost: 260, w: 1.2, d: 0.6, h: 1.7, note: '8 weed in, 8 cured jars out', recipe: { needs: { weed: 8 }, hours: 4, out: { jars: 8 }, cash: 0, verb: 'Curing' } },
  oven: { name: 'Oven', cost: 450, w: 0.8, d: 0.8, h: 1, note: '5 weed and 5 snacks in, 6 edibles out', recipe: { needs: { weed: 5, snacks: 5 }, hours: 3, out: { edibles: 6 }, cash: 0, verb: 'Baking' } },
  vaper: { name: 'Vape bench', cost: 650, w: 1.2, d: 0.7, h: 1, note: '5 weed and 8 shells in, 8 vapes out', recipe: { needs: { weed: 5, shells: 8 }, hours: 3, out: { vapes: 8 }, cash: 0, verb: 'Filling' } },
  mashbarrel: { name: 'Mash barrel', cost: 140, w: 1.2, d: 1.2, h: 1.25, note: '8 sugar and 4 water in, a barrel of mash out after 2 days of fermenting', recipe: { needs: { sugar: 8, water: 4 }, hours: 48, out: { mash: 1 }, cash: 0, verb: 'Fermenting' } },
  still: { name: 'Still', cost: 300, w: 0.9, d: 0.9, h: 1.5, note: '1 barrel of mash, 1 propane canister and 16 empty bottles in, 16 moonshine out. Pour off the first jar, or risk a rough batch', recipe: { needs: { mash: 1, propane: 1, empties: 16 }, hours: 6, out: { hooch: 16 }, cash: 0, verb: 'Running' } },
  oakbarrel: { name: 'Oak barrel', cost: 260, w: 1.05, d: 0.75, h: 1.0, note: '16 moonshine in, 16 oak-aged shine out after 5 days, worth about 3 times as much', recipe: { needs: { hooch: 16 }, hours: 120, out: { aged: 16 }, cash: 0, verb: 'Aging' } },
  bottler: { name: 'Bottling table', cost: 400, w: 1.3, d: 0.8, h: 1, note: '8 moonshine and 1 pack of printed labels in, 8 fake top shelf out. Upscale places may see through it', recipe: { needs: { hooch: 8, labels: 1 }, hours: 2, out: { topshelf: 8 }, cash: 0, verb: 'Bottling' } },
  printer: { name: 'Bill printer', cost: 700, w: 1, d: 0.8, h: 1.1, note: '1 paper and 1 ink in, 4 uncut bills out', recipe: { needs: { paper: 1, ink: 1 }, hours: 4, out: { sheets: 4 }, cash: 0, verb: 'Printing' } },
  cutter: { name: 'Bill cutter', cost: 500, w: 1, d: 0.7, h: 1, note: '4 uncut bills in, $170 cash out', recipe: { needs: { sheets: 4 }, hours: 6, out: {}, cash: 170, verb: 'Cutting' } },
  laminator: { name: 'ID laminator', cost: 550, w: 0.9, d: 0.7, h: 1, note: '1 paper and 4 cards in, 4 fake IDs out', recipe: { needs: { paper: 1, cards: 4 }, hours: 4, out: { ids: 4 }, cash: 0, verb: 'Laminating' } },
  burner: { name: 'Disc tower', cost: 350, w: 0.6, d: 0.7, h: 1.2, note: '10 blank discs in, 10 bootlegs out. Takes 3 slots on a computer in the room. Some burns fail without a disc duplicator', recipe: { needs: { discs: 10 }, hours: 2, out: { bootlegs: 10 }, cash: 0, verb: 'Burning' } },
  strip: { name: 'Strip bench', cost: 250, w: 1.4, d: 0.7, h: 0.95, note: '2 hot goods in, 8 phone parts out', recipe: { needs: { hot: 2 }, hours: 2, out: { parts: 8 }, cash: 0, verb: 'Stripping' } },
  lab: { name: 'Phone lab', cost: 750, w: 1.4, d: 0.8, h: 1.2, note: '4 parts and 4 shells in, 4 burner phones out. Some brick without a SIM checker', recipe: { needs: { parts: 4, shells: 4 }, hours: 4, out: { burners: 4 }, cash: 0, verb: 'Assembling' } },
  press: { name: 'DTG printer', cost: 500, w: 1.1, d: 0.8, h: 1.2, note: '10 blank garments and 1 garment ink in, 10 bootleg t-shirts out. Holds 4 ink: the lower it gets, the more come out misprinted', recipe: { needs: { tees: 10, dtgink: 1 }, hours: 3, out: { knockoffs: 10 }, cash: 0, verb: 'Printing' } },
  jeanssew: { name: 'Denim sewing machine', cost: 650, w: 1.3, d: 0.75, h: 1.25, note: '8 denim cloth and 1 heavy thread in, 8 knockoff denim out. Some seams come out crooked without a stitching lamp', recipe: { needs: { rawdenim: 8, thread: 1 }, hours: 4, out: { denim: 8 }, cash: 0, verb: 'Sewing' } },
  bagsew: { name: 'Bag sewing machine', cost: 900, w: 1.3, d: 0.75, h: 1.25, note: '4 faux leather and 4 bag hardware in, 4 knockoff bags out. Some seams come out crooked without a stitching lamp', recipe: { needs: { leather: 4, fittings: 4 }, hours: 5, out: { bags: 4 }, cash: 0, verb: 'Stitching' } },
  bikejig: { name: 'Frame jig', cost: 420, w: 1.5, d: 0.7, h: 1.25, note: '4 pipes and 1 paint in, 3 bicycle frames out', recipe: { needs: { pipes: 4, paint: 1 }, hours: 3, out: { bikeframes: 3 }, cash: 0, verb: 'Welding' } },
  bikestand: { name: 'Bicycle assembly stand', cost: 380, w: 1.7, d: 0.8, h: 1.55, note: '3 bicycle frames and 3 bicycle parts in, 3 bicycles out. Some leave with wobbly wheels without a truing stand. You can also work on your own bicycle here for the price of the parts', recipe: { needs: { bikeframes: 3, bikeparts: 3 }, hours: 5, out: { bicycles: 3 }, cash: 0, verb: 'Building' } },
  crucible: { name: 'Gold crucible', cost: 450, w: 0.8, d: 0.8, h: 1.1, note: '3 hot goods in, 2 melted gold out', recipe: { needs: { hot: 3 }, hours: 2, out: { gold: 2 }, cash: 0, verb: 'Melting' } },
  setter: { name: "Jeweler's bench", cost: 700, w: 1.3, d: 0.7, h: 1.2, note: '1 melted gold and 4 glass stones in, 4 fake chains out', recipe: { needs: { gold: 1, stones: 4 }, hours: 4, out: { chains: 4 }, cash: 0, verb: 'Setting' } },
  lift: { name: 'Car lift', cost: 900, w: 2, d: 2.6, h: 1.9, note: '1 stolen car in, 9 car parts out. Only takes cars in a garage or chop shop you own', recipe: { needs: { ride: 1 }, hours: 5, out: { carparts: 9 }, cash: 0, verb: 'Stripping' } },
  phonewall: { name: 'Phone wall', cost: 600, w: 1.4, d: 0.5, h: 1.8, note: '4 SIM cards in, 30 clicks out. Takes 4 slots on a computer in the room', recipe: { needs: { sims: 4 }, hours: 5, out: {}, cash: 0, clicks: 30, verb: 'Clicking' } },
  rig: { name: 'Mining rig', cost: 850, w: 0.9, d: 0.6, h: 1.3, note: 'Mines about 2 coins a day. $16 of power a day. Takes 3 slots on a computer in the room', runs: { power: 16 } },
  node: { name: 'Render node', cost: 1000, w: 0.6, d: 0.8, h: 1.8, note: 'Renders 240 frames a day while you have a contract. $20 of power a day. Takes 3 slots on a computer, and needs a server rack and hard drives in the room', runs: { power: 20 } },
  computer: { name: 'Computer', cost: 250, w: 1.1, d: 0.7, h: 1.25, note: '12 slots: 4 mining rigs, 3 phone walls, 4 render nodes or a mix. Gets you online, and can be hacked' },
  netrack: { name: 'Server rack', cost: 400, w: 0.7, d: 0.8, h: 1.8, note: 'Feeds frames to 4 render nodes in the room' },
  drives: { name: 'Hard drives', cost: 180, w: 0.8, d: 0.5, h: 1.3, note: 'Holds the footage for 3 render nodes in the room' },
  cutting: { name: 'Cutting table', cost: 220, w: 1.2, d: 0.7, h: 1.0, note: '2 Brick in, 10 Brick chips out', recipe: { needs: { brick: 2 }, hours: 2, out: { chip: 2 * CHIPS.per }, cash: 0, verb: 'Cutting' } },
  trap: { name: 'Crystal tank', cost: 350, w: 1, d: 0.7, h: 1.7, note: '2 glint salts in, 4 raw Sparkle out, once a night. Grows only in the dark, needs cooling, and lamps spoil it', recipe: { needs: { neon: 2 }, hours: 8, out: { shimmer: 4 }, cash: 0, verb: 'Set to grow after dark' } },
  dome: { name: 'Inhaler press', cost: 550, w: 0.9, d: 0.9, h: 1.5, note: '8 raw Sparkle and 8 blank inhalers in, 8 Sparkle inhalers out', recipe: { needs: { shimmer: 8, inhaler: 8 }, hours: 4, out: { sparkle: 8 }, cash: 0, verb: 'Pressing' } },
  cooler: { name: 'Air conditioner', cost: 350, w: 0.9, d: 0.5, h: 1.9, note: 'Cools 6 crystal tanks, or 6 more rigs or nodes. A room copes with 4 rigs by itself' },
  pump: { name: 'Drip pump', cost: 180, w: 0.6, d: 0.6, h: 1, note: 'Waters every planter in the room, using water from your racks' },
  shelf: { name: 'Storage rack', cost: 120, w: 1.6, d: 0.6, h: 1.8, note: 'Holds 60 units for you and your crew', stores: 60 },
  bikerack: { name: 'Bicycle showroom rack', cost: 180, w: 2.1, d: 0.8, h: 2, note: 'Holds 12 units and puts 2 bicycles on show. In a shop of yours on the street, people come in and buy what is on it', stores: 12 },
  bed: { name: 'Bed', cost: 150, w: 1.3, d: 2, h: 0.5, note: 'Sleep and get your energy back' },
  twinbed: { name: 'Twin oak bed', cost: 185, w: 1.06, d: 2.04, h: 0.96, note: 'Compact oak twin bed with striped quilt. Sleep and get your energy back' },
  nightstand: { name: 'Oak nightstand', cost: 75, w: 0.54, d: 0.46, h: 0.59, note: 'Solid oak bedside table with brass knob' },
  table: { name: 'Table', cost: 60, w: 1.4, d: 0.8, h: 0.8, note: 'Somewhere to put crates' },
  sofa: { name: 'Sofa', cost: 140, w: 1.8, d: 0.8, h: 0.7, note: 'Rest to heal' },
  railsofa: { name: 'Ash-rail 3-seat sofa', cost: 260, w: 2.15, d: 0.9, h: 0.86, note: 'Exposed ash rails and moss cushions. Rest to heal, adds room comfort' },
  railchair: { name: 'Ash-rail armchair', cost: 145, w: 0.85, d: 0.9, h: 0.86, note: 'Matching moss-cushion armchair. Rest to heal, adds room comfort' },
  chsofa: { name: 'Plum channel sofa', cost: 340, w: 1.86, d: 0.96, h: 0.98, note: 'Scalloped plum velvet loveseat. Rest to heal, adds room comfort' },
  chchair: { name: 'Plum channel chair', cost: 190, w: 1.14, d: 0.96, h: 0.98, note: 'Scalloped plum velvet armchair. Rest to heal, adds room comfort' },
  denimsofa: { name: 'Denim 3-seat sofa', cost: 280, w: 2.24, d: 0.96, h: 0.86, note: 'Washed blue denim apartment sofa with woven runner. Rest to heal, adds room comfort' },
  recliner: { name: 'Suede recliner', cost: 210, w: 1.06, d: 1.0, h: 1.1, note: 'Rust suede armchair with wood lever. Rest to heal, adds room comfort' },
  ovaltable: { name: 'Oval coffee table', cost: 110, w: 1.32, d: 0.74, h: 0.56, note: 'Honey-wood oval coffee table with mug, papers and remote' },
  vidconsole: { name: 'VHS & TV console', cost: 240, w: 1.12, d: 0.56, h: 1.05, note: 'Wood media cabinet with VCR, tapes and tube TV. Shows the news in town' },
  stereorack: { name: 'Hi-Fi stereo rack', cost: 220, w: 1.06, d: 0.44, h: 0.86, note: 'Three-deck stereo tower with twin floor speakers and vinyl shelf' },
  bftable: { name: 'Chrome dinette table', cost: 125, w: 1.0, d: 1.0, h: 0.88, note: 'Round chrome-and-jade breakfast table with condiment tray' },
  vinylchair: { name: 'Jade vinyl chair', cost: 70, w: 0.52, d: 0.54, h: 0.9, note: 'Chrome-frame diner chair with jade vinyl cushions. Rest to heal' },
  uplighter: { name: 'Torchiere floor lamp', cost: 95, w: 0.58, d: 0.48, h: 1.8, note: 'Black-and-brass halogen uplighter with reading arm' },
  phonestand: { name: 'Telephone stand', cost: 85, w: 0.6, d: 0.46, h: 0.9, note: 'Honey-wood hall table with landline phone and thick directory' },
  diamondrug: { name: 'Woven diamond rug', cost: 130, w: 2.46, d: 1.62, h: 0.04, note: 'Navy, rust and sand woven area rug. Ties the room together' },
  lamp: { name: 'Lava lamp', cost: 40, w: 0.3, d: 0.3, h: 1.2, note: 'Sets the mood' },
  cerlamp: { name: 'Teal ceramic lamp', cost: 65, w: 0.42, d: 0.42, h: 0.56, note: 'Glazed ceramic table lamp with brass trim' },
  treelamp: { name: 'Three-arm tree lamp', cost: 115, w: 0.55, d: 0.55, h: 1.65, note: 'Mid-century floor lamp with three colored shades' },
  tv: { name: 'Tube TV', cost: 110, w: 0.9, d: 0.7, h: 1, note: 'Shows the news in town' },
  corkboard: { name: 'Corkboard', cost: 80, w: 1.7, d: 0.4, h: 1.95, note: 'A murder board: everybody you know of in the rival gangs, and what you have found out about them' },
  camera: { name: 'AI camera', cost: 380, w: 0.3, d: 0.3, h: 2.1, note: 'Spots raids early, helps hold them off, and catches thieves and cheats at your tables' },
  fobdoor: { name: 'Key fob lock', cost: 650, w: 0.35, d: 0.2, h: 1.35, note: 'Puts the doors on a key fob. It mounts on a wall. Burglars get in far less often, and a raid takes longer to force its way in', wall: true },
  safe: { name: 'Safe', cost: 900, w: 0.8, d: 0.7, h: 1.1, note: 'Locks away $20,000 and 30 goods. Thieves and raiders almost never get in' },
  fan: { name: 'Circulation fan', cost: 140, w: 0.6, d: 0.5, h: 1.5, note: 'Keeps the air moving round 6 planters, so mold can’t take hold' },
  filter: { name: 'Carbon filter', cost: 220, w: 0.6, d: 0.6, h: 1.2, note: 'Takes the smell of about 4 plants or machines out of this room, weed or Brick cutting' },
  stitchlamp: { name: 'Stitching lamp', cost: 240, w: 0.6, d: 0.6, h: 1.5, note: 'A bright lamp and lens on a stand: far fewer crooked seams from the sewing machines in this room' },
  wheelstand: { name: 'Truing stand', cost: 160, w: 0.6, d: 0.55, h: 1.35, note: 'Spins a wheel until it runs true: far fewer bicycles from this room come out wobbly' },
  vent: { name: 'Vent hood', cost: 200, w: 0.8, d: 0.5, h: 1.7, note: 'Stills and bottling in this room rarely catch fire' },
  extinguisher: { name: 'Fire extinguisher', cost: 90, w: 0.35, d: 0.35, h: 0.9, note: 'Usually puts a fire in this room out before it costs you a batch' },
  uvcheck: { name: 'UV checker', cost: 300, w: 0.7, d: 0.6, h: 1.05, note: 'Catches bad bills and IDs in this room before they are traced' },
  duplicator: { name: 'Disc duplicator', cost: 250, w: 0.6, d: 0.6, h: 1, note: 'Plugs into one computer in the room: no more bad burns on the disc towers hooked to it' },
  simcheck: { name: 'SIM checker', cost: 260, w: 0.7, d: 0.6, h: 1.05, note: 'Far fewer phones from this room brick' },
  tester: { name: 'Testing kit', cost: 260, w: 0.7, d: 0.6, h: 1.2, note: 'Catches strong Sparkle harvests in this room before they are sold' },
  blackout: { name: 'Blackout curtains', cost: 90, w: 1.6, d: 0.3, h: 2.1, note: 'Hides the glow of the crystal tanks in this room from the street' },
  scope: { name: 'Jeweler\'s scope', cost: 320, w: 0.7, d: 0.6, h: 1.2, note: 'Far fewer defective pieces from the crucibles and benches in this room' },
  scanner: { name: 'Signal scanner', cost: 400, w: 0.6, d: 0.6, h: 1.4, note: 'Finds trackers in cars before they go on a lift here' },
  books: { name: 'Accountant\'s desk', cost: 600, w: 1.3, d: 0.8, h: 1, note: 'An accountant keeps this place\'s books: audits find nothing' },
  server: { name: 'Ledger AI', cost: 1400, w: 0.7, d: 0.8, h: 1.7, note: 'Launders cash kept in this place every day by itself' },
  workbench: { name: 'Workbench', cost: 90, w: 1.6, d: 0.7, h: 0.95, note: 'Plan and build upgrades for the place it stands in' },
  cardtable: { name: 'Card table', cost: 350, w: 2.1, d: 2.1, h: 0.78, note: 'Seats 4. They play each other and you keep a cut, so the house never loses', game: true },
  slots: { name: 'Slot machine', cost: 420, w: 0.75, d: 1.25, h: 1.7, note: 'Seats 1. Small bets, slow and steady', game: true },
  blackjack: { name: 'Blackjack table', cost: 900, w: 2.2, d: 1.9, h: 0.95, note: 'Seats 4. Good money with some bad nights. Watch for card counters', game: true },
  roulette: { name: 'Roulette table', cost: 1500, w: 2.5, d: 2.1, h: 0.95, note: 'Seats 5. The best earner, until somebody hits 60 to 1. Keep the bank full', game: true },
  dicetable: { name: 'Dice table', cost: 750, w: 2.6, d: 2.1, h: 0.95, note: 'Seats 6. They all ride the same rolls, so a hot shooter costs you. Watch for loaded dice', game: true },
  housebar: { name: 'House bar', cost: 650, w: 2.4, d: 1.4, h: 1.1, note: 'A bartender for your gambling house or gallery. Players stay and bet more, and more of them drink too much. Gallery guests buy drinks' },
  bookdesk: { name: 'Betting desk', cost: 650, w: 1.7, d: 1.4, h: 1.15, note: 'Takes bets on the evening game. One result settles them all at 11 pm', game: true },
  pooltable: { name: 'Pool table', cost: 450, w: 2.9, d: 2.2, h: 0.86, note: 'Turns a place you own into your pool hall. Seats 2, takes table money, and brings in muscle looking for work', hang: { at: 'hall', seats: 2, fee: 6 } },
  punchbag: { name: 'Punching bag', cost: 180, w: 1.1, d: 1.4, h: 2.1, note: 'For a pool hall. More muscle turns up, and you learn what they are worth sooner', hang: { at: 'hall', seats: 1, fee: 0 } },
  arcade: { name: 'Arcade cabinet', cost: 380, w: 0.9, d: 1.6, h: 1.86, note: 'Turns a place you own into your gaming den. Takes coins, and brings in hustlers looking for work', hang: { at: 'den', seats: 1, fee: 7 } },
  gamedesk: { name: 'LAN desk', cost: 420, w: 1.2, d: 1.6, h: 1.2, note: 'For a gaming den. Seats 1, takes table money, and brings in hackers looking for work', hang: { at: 'den', seats: 1, fee: 7 } },
  clubbar: { name: 'Club bar', cost: 550, w: 2.8, d: 2, h: 1.1, note: 'Turns a room into a club. Room for 6 guests and 40 units of stock', stores: 40, club: { holds: 6 } },
  booth: { name: 'Booth', cost: 220, w: 1.9, d: 1.2, h: 1.15, note: 'Room for 4 club guests', club: { holds: 4 } },
  dancefloor: { name: 'Lit dance floor', cost: 600, w: 2.6, d: 2.6, h: 0.04, note: 'Room for 8 club guests', club: { holds: 8 } },
  jukebox: { name: 'Jukebox', cost: 280, w: 0.9, d: 0.6, h: 1.45, note: 'Music for a small club', club: { holds: 0, music: 0.1 } },
  decks: { name: 'DJ decks', cost: 750, w: 2.4, d: 1.4, h: 1.1, note: 'Louder music brings a bigger crowd', club: { holds: 0, music: 0.2 } },
  armchair: trophy('Leather armchair', 0.95, 0.9, 1.05, 'From your first $10,000'), hatstand: trophy('Hat stand', 0.5, 0.5, 1.85, 'Room for everybody who works for you'),
  chess: trophy('Chess table', 0.8, 0.8, 0.95, 'For somebody who thinks ahead'), goldphone: trophy('Golden phone', 0.45, 0.45, 1.25, 'It never stops ringing'),
  photos: trophy('Wall of photos', 1.6, 0.08, 1.95, 'Everybody you know'), framedbat: trophy('Framed bat', 1.2, 0.1, 1.75, 'From the first front you took'),
  guncase: trophy('Gun case', 1.1, 0.4, 1.9, 'Things a gang no longer needs'), rug: trophy('Imported rug', 2.6, 1.8, 0.02, 'Fell off a train'),
  modelship: trophy('Model ship', 1.1, 0.45, 1.55, 'The one that brings your goods in'), engine: trophy('Chrome engine', 0.9, 0.7, 1.15, 'Built from twenty other people\'s cars'),
  strongdoor: trophy('Strongroom door', 1.5, 0.5, 1.7, 'City Savings Bank would like it back'), neonsign: trophy('Neon sign', 1.3, 0.3, 2, 'From the club\'s first big week'),
  bigwheel: trophy('Prize wheel', 1.2, 0.5, 1.8, 'The house always wins'), beertap: trophy('Brass beer tap', 0.9, 0.5, 1.6, 'Nine bars pour what you sell them'),
  citykey: trophy('Key to the city', 0.6, 0.45, 1.5, 'With the thanks of the council'),
  bust: trophy('Marble bust', 0.5, 0.5, 1.75, 'Your captains paid for it'), fishtank: trophy('Fish tank', 1.6, 0.5, 1.5, 'Money that swims'),
  grandclock: trophy('Grandfather clock', 0.55, 0.4, 2.1, 'Fifty days and still ticking'), statue: trophy('Bronze statue', 0.8, 0.8, 2.3, 'You, larger than life'),
  stage: { name: 'Stage', cost: 950, w: 3, d: 2.4, h: 0.35, note: 'Live music, and room for 5 guests in front', club: { holds: 5, music: 0.2 } },
};
/** The bigger machines, and what they take in kilowatts. */
for (const [k, kw] of Object.entries({ planter: 2, fan: 1, dryer: 2, oven: 4, vaper: 1, still: 3, printer: 3, arcade: 1, gamedesk: 1, cutter: 2, laminator: 1, burner: 1, lab: 2, press: 4, jeanssew: 2, bagsew: 2, bikejig: 3, crucible: 4, setter: 1, lift: 5, phonewall: 1, rig: 2, node: 3, netrack: 2, drives: 1, cooler: 3, server: 3, trap: 1, dome: 3 })) FURN[k as FurnKind].draw = kw;
export const FURN_KEYS = Object.keys(FURN) as FurnKind[];
/** A machine's name inside a sentence: lower case, keeping initials such as DTG, SIM and UV. */
export const spoken = (k: FurnKind) => FURN[k].name.split(' ').map(w => (w === w.toUpperCase() ? w : w.toLowerCase())).join(' ');
export const POCKET = 24;
export const DRONE_COST = 500;
/**
 * Gambling houses. Any place you own becomes one once a table stands in it, and it pays winners from its own bank.
 * `win` is a player's chance on each hourly bet and `pays` what they get on top of their stake. At cards they play each other and the house keeps `cut`.
 */
export type GameKind = 'cardtable' | 'slots' | 'blackjack' | 'roulette' | 'dicetable' | 'bookdesk';
export interface GameSpec { seats: number; bet: [number, number]; win: number; pays: number; cut?: number; /** What running it costs each night. */ upkeep: number }
export const GAMES: Record<GameKind, GameSpec> = {
  cardtable: { seats: 4, bet: [15, 45], win: 0.5, pays: 1, cut: 0.08, upkeep: 6 },
  slots: { seats: 1, bet: [10, 40], win: 0.04, pays: 18, upkeep: 8 },
  blackjack: { seats: 4, bet: [15, 65], win: 0.42, pays: 1.1, upkeep: 25 },
  roulette: { seats: 5, bet: [10, 45], win: 0.012, pays: 60, upkeep: 40 },
  dicetable: { seats: 6, bet: [10, 40], win: 0.43, pays: 1, upkeep: 12 },
  bookdesk: { seats: 0, bet: [20, 70], win: 0.42, pays: 1, upkeep: 15 },
};
/** Dice: how many rolls an hour's stake is spread over, and what loaded dice add to the shooter's chance. */
export const DICE = { rolls: 3, loaded: 0.07 };
/** What a bar with its bartender does for a house: bets and draw go up, wages are due each night it opens, and drink goes to more heads. */
export const BAR = { bet: 1.15, draw: 1.1, wage: 15, drunk: 2 };
/**
 * How big a house is. A step up is bought once and then needs a manager, this many tables and, for a casino, a bar; short of
 * those it runs as the step below. The staff are paid each night, and a bigger room is louder to the police.
 */
export interface HouseLevel { name: string; cost: number; wage: number; draw: number; bet: number; regulars: number; heat: number; tables: number; skill: number; bar?: boolean }
export const HOUSE_LEVELS: HouseLevel[] = [
  { name: 'Gambling den', cost: 0, wage: 0, draw: 1, bet: 1, regulars: 10, heat: 1, tables: 1, skill: 0 },
  { name: 'Card club', cost: 1500, wage: 30, draw: 1.2, bet: 1.25, regulars: 12, heat: 1.15, tables: 3, skill: 1 },
  { name: 'Casino', cost: 4000, wage: 80, draw: 1.45, bet: 1.6, regulars: 15, heat: 1.3, tables: 5, skill: 2, bar: true },
];
export const GAME_KEYS = Object.keys(GAMES) as GameKind[];
export type Trait = 'careless' | 'confident' | 'cautious' | 'sharp' | 'rough';
/** bet: how high they go. win: how their luck bends at cards and blackjack. borrow: whether they will play on your money. */
export const TRAITS: Record<Trait, { label: string; note: string; bet: number; win: number; borrow: boolean }> = {
  careless: { label: 'Careless', note: 'Bets big and borrows without blinking', bet: 1.5, win: 0.95, borrow: true },
  confident: { label: 'Confident', note: 'Sure the next hand is theirs', bet: 1.2, win: 1, borrow: true },
  cautious: { label: 'Cautious', note: 'Small bets, and never on credit', bet: 0.7, win: 1, borrow: false },
  sharp: { label: 'Card counter', note: 'Wins more than they should at cards and blackjack', bet: 1.2, win: 1.3, borrow: false },
  rough: { label: 'Rough', note: 'Scares other customers away', bet: 1.1, win: 1, borrow: true },
};
/** What a manager is good at. It grows with every week on the job. */
export type Knack = 'eye' | 'host' | 'quiet';
export const KNACKS: Record<Knack, { label: string; note: string }> = {
  eye: { label: 'Sharp eyes', note: 'Players win less often' }, host: { label: 'Good host', note: 'Brings in more players' }, quiet: { label: 'Discreet', note: 'Draws less police heat' },
};
export const GAMBLING = {
  /** Open from this hour until this one the next morning. */ opens: 18, closes: 4, /** When the evening game is settled. */ settles: 23,
  /** Tables you can run in one place without a manager, and with one. */ alone: 2, managed: 10,
  /** How far players come from, in metres, and how many come for each storey in reach. */ reach: 90, draw: 0.13,
  /** What a house lends before somebody has to settle up: small, large and serious. */ credit: [400, 900, 2000] as [number, number, number],
  regulars: 10, /** Days before somebody thrown out may come back. */ barred: 12, /** Days a debt can sit before they might run. */ patience: 9, runs: 0.06,
  heat: 0.055, /** Heat at which police start planning raids on houses. */ raidHeat: 40, warning: 2, leanBonus: 0.15,
  startFloat: 1000,
};
/** Physical money: what pockets hold, what a crate and a safe hold, and what friends charge to wash it. parcel: a load this big, seen moving, gets noticed. */
export const CASH = { pocket: 5000, /** The most and the least a duffel bag is packed with. */ bag: 5000, bagMin: 500, safe: 20000, safeGoods: 30, fee: 0.3, washer: 2000, parcel: 2000 };
export const TRUST_TO_WASH = 22;
/** Trouble at the tables, as chances. thieves and cheats: of a new regular. steals, take: per hour a thief is in. spot, camera, guard: of catching them each hour. */
export const HOUSE = { thieves: 0.16, cheats: 0.12, steals: 0.3, take: [60, 260] as [number, number], crack: 0.03, spot: 0.02, camera: 0.14, guard: 0.12, drunk: 0.015, drunkFree: 0.08, brawl: 0.2, cab: 20, barred: 25 };
/** What somebody in debt can offer instead of cash. tier: how deep they must be in, 0 to 2. chance: whether they come through. days: how long it takes. */
export type AskKind = 'cash' | 'intro' | 'goods' | 'protect' | 'car' | 'crew' | 'front' | 'shop';
export const ASKS: Record<AskKind, { tier: number; chance: number; days: number }> = {
  cash: { tier: 0, chance: 0.85, days: 1 }, intro: { tier: 0, chance: 0.8, days: 1 }, goods: { tier: 0, chance: 0.75, days: 2 }, protect: { tier: 0, chance: 0.8, days: 1 },
  car: { tier: 0, chance: 0.65, days: 2 }, crew: { tier: 1, chance: 0.7, days: 1 }, front: { tier: 1, chance: 0.6, days: 3 }, shop: { tier: 2, chance: 0.6, days: 4 },
};
/**
 * Clubs. Any place you own becomes one once a club bar stands in it. It sells what is on its racks for about twice what shops pay.
 * Each size sells more kinds of goods to more people and earns more respect: `respect` is for its own corner, the corners beside it, and those one further, on the scale of a shop you own, which gives 9.
 */
export type ClubKind = 'clubbar' | 'booth' | 'dancefloor' | 'jukebox' | 'decks' | 'stage';
export const CLUB_KEYS: ClubKind[] = ['clubbar', 'booth', 'dancefloor', 'jukebox', 'decks', 'stage'];
export type Venue = 'dance' | 'live' | 'supper';
export interface ClubSize { name: string; sells: Item[]; /** Most guests at once. */ cap: number; /** Cash, and days of building. */ cost: number; days: number; /** What it costs each night. */ upkeep: number; respect: [number, number, number]; /** What has to stand in the room first. */ holds: number; needs: Partial<Record<ClubKind, number>>; music: boolean }
export const CLUB_SIZES: ClubSize[] = [
  { name: 'Back-room bar', sells: ['hooch', 'weed', 'baggies'], cap: 9, cost: 0, days: 0, upkeep: 20, respect: [1, 0, 0], holds: 0, needs: {}, music: false },
  { name: 'Lounge', sells: ['hooch', 'weed', 'baggies', 'topshelf', 'aged', 'edibles'], cap: 16, cost: 1200, days: 1, upkeep: 50, respect: [3, 1.5, 0], holds: 10, needs: { booth: 1 }, music: true },
  { name: 'Nightclub', sells: ['hooch', 'weed', 'baggies', 'topshelf', 'aged', 'edibles', 'jars', 'vapes', 'sparkle'], cap: 24, cost: 3000, days: 2, upkeep: 100, respect: [4.5, 2.2, 1], holds: 16, needs: { booth: 2 }, music: true },
  { name: 'Big venue', sells: ['hooch', 'weed', 'baggies', 'topshelf', 'aged', 'edibles', 'jars', 'vapes', 'sparkle'], cap: 34, cost: 6500, days: 3, upkeep: 180, respect: [6, 3, 2], holds: 20, needs: {}, music: true },
];
/** What a nightclub can become. */
export const VENUES: Record<Venue, { name: string; note: string; needs: Partial<Record<ClubKind, number>>; crowd: number; price: number; respect: number }> = {
  dance: { name: 'Dance hall', note: 'A quarter more guests', needs: { dancefloor: 1, decks: 1 }, crowd: 1.25, price: 1, respect: 1 },
  live: { name: 'Music hall', note: 'Half as much respect again', needs: { stage: 1 }, crowd: 1, price: 1, respect: 1.5 },
  supper: { name: 'Supper club', note: 'Guests pay 15% more', needs: { booth: 3 }, crowd: 1, price: 1.15, respect: 1 },
};
export type DoorPrice = 'cheap' | 'fair' | 'steep';
/** mult: times the street price. crowd: how it changes who comes. name: what each night does to its reputation. */
export const DOOR_PRICES: Record<DoorPrice, { label: string; mult: number; crowd: number; name: number }> = {
  cheap: { label: 'Cheap', mult: 1.6, crowd: 1.25, name: 1.5 }, fair: { label: 'Fair', mult: 2, crowd: 1, name: 0 }, steep: { label: 'Steep', mult: 2.5, crowd: 0.7, name: -1 },
};
export const CLUB = {
  opens: 20, closes: 4, /** Guests for each storey of homes and work in reach. */ draw: 0.3, /** Most guests you can serve without a manager. */ alone: 12, /** What one guest buys in an hour. */ thirst: 0.22,
  heat: 0.03, raidHeat: 45, warning: 2, /** Chance of a fight in an hour, for each guest. */ fight: 0.0025, /** How many of each good a manager keeps on the racks, and how many they can fetch in an hour. */ par: 20, haul: 8,
  startFloat: 500, /** Share of the crowd that also tries the gambling tables. */ gamblers: 0.25,
};
/** What it costs to buy each kind of unit, in clean money, and to keep it running each day. */
export const UNITS: Record<UnitKind, { label: string; cost: number; upkeep: number }> = {
  lockup: { label: 'Lock-up', cost: 500, upkeep: 10 }, studio: { label: 'Studio', cost: 900, upkeep: 18 }, flat: { label: 'Backroom', cost: 1200, upkeep: 25 }, office: { label: 'Office', cost: 2200, upkeep: 40 },
  loft: { label: 'Loft', cost: 2600, upkeep: 45 }, warehouse: { label: 'Warehouse', cost: 3200, upkeep: 50 }, penthouse: { label: 'Penthouse', cost: 9000, upkeep: 140 }, club: { label: 'Cellar club', cost: 3500, upkeep: 45 },
  storage: { label: 'Storage unit', cost: 600, upkeep: 0 },
};

/** Units with a name and a price of their own: a whole house or half of one, and the penthouses with loft ceilings. */
export const GRADES: Record<NonNullable<Unit['grade']>, { label: string; cost: number; upkeep: number }> = {
  house: { label: 'House', cost: 2400, upkeep: 40 }, duplex: { label: 'Duplex half', cost: 1600, upkeep: 30 },
  loft: { label: 'Loft penthouse', cost: 13000, upkeep: 190 }, open: { label: 'Open-plan penthouse', cost: 16000, upkeep: 230 },
};
export const specOf = (u: Unit) => (u.grade ? GRADES[u.grade] : UNITS[u.kind]);

export const DAY_SECONDS = 480;
export const DEPOSIT_CAP = 1000;
/** When the bank opens and closes. */
export const BANK_HOURS = [7, 20];
export const LAUNDER_CUT = 0.13;
export const TRUST_TO_DEAL = 8;
export const TRUST_TO_FRONT = 15;
export const TRUST_TO_SELL_UP = 22;
export const TRUST_TO_HIRE = 10;
export const FAVOR_STEP = 12;
export const FRONT_COST = 400;
export const PROTECTION = 35;
/** Fronts and protection. See fronts.ts. */
export const FRONTS = {
  /** What each corner a front grew into costs a day, and the most corners it can take. */ corner: 14, most: 4, /** Hours to settle in on the first corner, and more for each one after. */ grow: [20, 6] as [number, number],
  /** How firmly a front holds the corners it grew into, and those it did not, as a share of its own. */ hold: 0.9, near: 0.1,
  /** Share of an envelope kept by whoever holds it. */ cut: 0.2, /** Days a front can be short before it closes. */ patience: 7, /** The least a runner goes out for. */ worth: 40,
  /** What a nervous owner charges to be a front, and the trust an upright one wants. */ nervous: 1.2, kin: 30,
  /** Trust at which owners pay gladly, at which they start to think about stopping, and the chance each day that they do. */ willing: 15, bitter: -12, defy: 0.04,
  /** Smashing up a shop: what it costs the owner, days until the fear is gone, and hours it takes the crew. */ damage: 120, memory: 5, errand: 3,
};
export const WAGE = 60;
/** How far selling a dollar's worth of something brings its price down in the district. */
export const GLUT = 0.0004;
export const BRIBE = 220;
/** What a garage pays for a stolen car, low to high. */
export const CHOP_PAY: [number, number] = [230, 390];
/** How far a garage has to trust the player before it takes a stolen car off them. */
export const CAR_TRUST = 22;
/** How much of the price a totaled car loses, and what is left of it when people saw it being taken. */
export const CAR_DAMAGE_CUT = 0.7, SEEN_CUT = 0.6;
export interface CarSale { damage?: number; /** What is known of a tracker in it, see sim/exporter.ts. */ tracker?: 'live' | 'dead' | 'none'; /** A motorcycle. */ bike?: boolean; /** Where the damage is, for the garage's list. */ harm?: Harm; seen?: boolean; /** How hot a stolen car is, see sim/hotcar.ts. */ heat?: number; /** Stars on the player right now. */ wanted?: number }
export const carWorth = (car: CarSale) => (1 - CAR_DAMAGE_CUT * Math.min(1, car.damage ?? 0)) * (car.seen ? SEEN_CUT : 1) * (car.bike ? BIKE_CUT : 1) * HOT_CUT[car.heat ?? 0];
/** What is left of the price at each stage of heat, so a stolen car is worth most straight away. */
export const HOT_CUT = [1, 0.85, 0.6, 0.35];
/** A motorcycle is worth less in parts than a car. */
export const BIKE_CUT = 0.6;
export const TRUCE = 800;
/** Chop shops pay better than garages. */
export const CHOP_SHOP_BONUS = 1.25;
/** What each online machine hangs off, and how many of that machine one of them serves. See hardware.ts. */
export const HARDWARE = { burner: { computer: 4 }, rig: { computer: 4 }, phonewall: { computer: 3 }, node: { computer: 4, netrack: 4, drives: 3 } } as const;
/** Every computer has this many slots of its own, and a machine takes SLOTS / HARDWARE.computer of them. */
export const SLOTS_PER_COMPUTER = 12;
/** What can go wrong, as chances. See risks.ts. */
export const RISK = {
  /** A day, for each plant or smelly machine past what the filters cover, up to a limit; and how many one filter covers. */ smell: 0.03, reek: 0.5, filtered: 4,
  /** A batch at a still or bottling table, how much a vent leaves of it, and the chance an extinguisher saves the batch. */ fire: 0.04, vented: 0.2, put_out: 0.9,
  /** A batch of bills or IDs. */ trace: 0.04,
  /** Each disc, phone or piece; and each phone or piece once checked. */ burn: 0.12, brick: 0.15, defect: 0.15, checked: 0.03,
  /** Each garment, by cartridges in the tank when the batch starts. */ ink: [0.6, 0.35, 0.12, 0.05, 0.03],
  /** A stolen car going on a lift. */ tracker: 0.2,
  /** A day with at least auditFloor in the books, with and without a Ledger AI, and the share frozen. */ audit: 0.03, auditServer: 0.05, auditFloor: 200, auditTake: 0.5,
  /** A day for a safehouse or backroom with something lying about; what a camera and each guard leave of it; goods they can carry. */ burgle: 0.06, camera: 0.3, guard: 0.35, haul: 30,
  /** What a fob lock leaves of the chance of a burglary, how many hours longer it holds a raid up, and what it adds to the odds of the raid failing. */ fob: 0.35, fobDelay: 4, fobHold: 0.2,
};
/** Cartridges a DTG printer's tank holds. */
export const INK_TANK = 4;
/** Kilowatts a place supplies. */
export const POWER = {
  units: { lockup: 16, studio: 20, flat: 24, office: 32, loft: 40, warehouse: 80, penthouse: 40 } as Record<UnitKind, number>,
  shop: 30, shops: { home: 24, garage: 40, chop: 40, miner: 60, render: 60, clicks: 44 } as Partial<Record<BizKind, number>>,
};
/** A shop runs its own trade's machine this much faster. */
export const TRADE_PACE = 1.25;
export const ONLINE = {
  coinPrice: 42, coinRange: [8, 180] as [number, number], coinsPerDay: 2.15, exchangeFee: 0.03, kioskFee: 0.12, kioskCap: 500,
  clickPay: 5, clickWear: 0.0004, /** Phone walls pause here, so they never burn SIM cards for nothing. */ clickCap: 900, hypeCost: 60, hypeDays: 3, hypeBoost: 1.5, buryCost: 60, buryHeat: 25,
  framesPerDay: 240, framePay: 0.54, maxGigs: 3, roomCooling: 4, coolerCooling: 6,
};
/** Every rival gang, by its number. The player is 0. */
export const GANGS = [1, 2, 3, 4] as const;
export type Gang = (typeof GANGS)[number];
/** Rival gangs, treaties, wars and corner crews. Hours and days are in-game. */
export const RIVALS = {
  /** People each gang starts with besides its boss, and the most it ever has. */ start: [5, 5, 4, 4], most: 10,
  /** Chance each morning to open somewhere new, and to hire, and what those cost. */ grow: 0.24, growCost: 600, hire: 0.18, hireCost: 400,
  /** Chance each morning to go for another gang's shop, and to push a corner crew out. */ clash: 0.14, oust: 0.05,
  /** Anger that can start a war, the chance each morning that it does, and the raid chance while one is on. */ warAt: 90, warOdds: 0.35, warRaid: 0.32, /** Days after which a war burns out. */ warDays: 12,
  /** Days a treaty lasts, and what each costs before anger, temper and reputation. */ days: 20, turf: 600, peace: 1100, pact: 2000,
  /** Hours until a sit-down starts, and how long they wait there. */ wait: 5, stay: 7,
  /** Your word, 0 to 100: where it starts, what keeping and breaking a deal does, and what they want to see before a pact. */ word: 60, kept: 10, broke: 35, stoodUp: 6, trusted: 45, worthless: 15,
  /** Days before somebody picks up the name of a gang whose safehouse was never emptied. */ revive: 20,
  /** Share of a gang's cash in its safehouse, and the most one strongbox holds. */ share: 0.6, box: 2200,
  /** Corner crews: how many, what working their corner costs, a tip, sending them off, and joining you. */ crews: 5, permit: 100, calm: 150, tip: 200, leave: 1000, join: [450, 800] as [number, number],
};
/** Named people in rival gangs, see src/sim/nemesis.ts. */
export const NEMESIS = {
  /** Chance of living through a beating in the street, by how often they did before, and hours in hospital. */ lives: [0.45, 0.2], hospital: 48,
  /** Chance each morning that a soldier moves up into a job nobody has. */ promote: 0.3, /** How fast a gang hires without its recruiter, raids without its enforcer, and what is left of its cash without its money man. */ slow: 0.35, tame: 0.6, savings: 0.75,
  /** Things learned for a favor, from a corner crew and its price, from one of their own and the price for each level, and from the phone on a body. */ favor: 3, sold: 3, names: 150, bought: 6, buy: 200, phone: 2,
  /** Trust at which shopkeepers pass on what they see. */ friend: 20, /** Grudge that sends somebody after the player, and the chance each morning. */ mad: 60, hunts: 0.4,
  /** Dead people each gang keeps on the board. */ crossed: 3, /** How near a face has to be to know it again, and for how many seconds. */ near: 13, look: 1.2,
};
/** What gangs sell in a day: for each open shop, at average wealth, and for each of their people. `war` is what is left of it while they fight the player. See src/sim/ranks.ts. */
export const RANKS = { shop: 140, person: 40, war: 0.75 };
/** Bank jobs. Times are real seconds, because they are played out on the spot. */
export const HEIST = {
  /** A branch's box against the main bank's, and how much more per step of wealth. */ branch: 0.6, branchStep: 0.2,
  /** Chance of gold bars in a full strongroom, by wealth. */ gold: { main: [0, 0.3, 0.75], branch: [0, 0.1, 0.4] },
  /** Chance of an armed guard in any given week, by wealth, and hours before a beaten one is replaced. */ guard: { main: [0.5, 0.7, 0.9], branch: [0.2, 0.35, 0.6], checks: [0, 0, 0], back: 48 },
  /** What is in one teller's drawer, one cashbox drawer downstairs and a check casher's safe, before wealth. */ till: [60, 220] as [number, number], cashbox: [80, 350] as [number, number], safe: [900, 1800] as [number, number],
  /** Chance of something to pawn in a cashbox, and of going unnoticed when crouched at a drawer by day. */ keepsake: 0.4, sneak: 0.6,
  /** Hours a cracked safe stands open, the chance a core drill is heard from the street, and what a guard takes to look the other way. */ ajar: 12, heard: 0.6, bribe: 100,
  /** Bundles of $100 in each box: at first, more for each day gone by, and at most. */ box: 11, grows: 0.2, most: 17, /** Days until the strongroom is worth a visit again. */ refill: 12, /** Hours the bank stays shut afterwards. */ shut: 36,
  /** From the alarm to the police: always, with a lookout, with a jammer. */ police: 50, lookout: 25, jammer: 40, /** From cutting the alarm to somebody checking the dead line, and how much later when you know their rounds. */ deadLine: 150, rounds: 70, /** How much of that is left while the bank is open. */ staffed: 0.6,
  hire: { lookout: 250, packer: 350 }, /** How much fuller the bags get with somebody packing. */ packed: 1.25, /** Hours the serial numbers are looked for. */ marked: 72, /** What the tellers have in their drawers. */ drawers: [200, 450] as [number, number],
  /** Heat in the bank's district, everywhere else, and when nobody noticed until morning. */ heat: 70, heatAll: 20, heatQuiet: 30, /** Seconds without a sighting before the police drop a star, for this many hours. */ patience: 28, manhunt: 8,
};
/** The federal case, from 0 to 100. Nothing here can be bribed away. */
export const FEDS = {
  /** Watching, informants and tighter banks, search warrants, a warrant for you. */ stages: [25, 50, 72, 100],
  /** What a day adds: each running illegal machine, each shop owned, average heat, and cash lying about. */ machine: 0.08, shop: 0.2, heat: 0.012, cash: 1 / 25000, /** What a day takes off: always, and more after a day without a serious crime. */ cool: 0.9, quiet: 1.8, serious: 6, perCrime: 0.006,
  /** Goods agents care about most: what each one sold adds, and what each running machine that makes them adds a day. */ dealt: { brick: 0.25, chip: 0.05, shimmer: 0.025, sparkle: 0.13 } as Partial<Record<Item, number>>, hot: 0.2,
  watched: 1.6, idle: 1.4, photo: 3, talks: 1.5, robbery: 26, parcel: 1.5, marked: 1.6, officer: 5, agent: 10, bribe: 8, found: 7, clean: 18, notice: 6, caught: 6, wrong: 0, /** A day, for each person more than a place can hide. */ crowd: 3, /** A day, for each grow light past what passes for ordinary. */ power: 0.8, /** A time people collapse on untested Sparkle. */ strong: 6,
  lawyer: { cost: 1500, off: 10, days: 3, trialCost: 4000, trialOff: 30 }, file: { off: 24, days: 10 }, /** After doing time for it. */ after: 40, bankShare: 0.3, hours: 20,
};

/** How many crew a place can hide, and the lines of machines that feed each other. */
export const ASSIGN = {
  units: { flat: 2, studio: 2, loft: 3, penthouse: 4, office: 4, warehouse: 6, lockup: 1 } as Record<string, number>,
  shops: { home: 2, garage: 4, chop: 4, bar: 4, diner: 4 } as Partial<Record<string, number>>, shop: 3, /** More where there are gambling tables. */ tables: 2,
  chains: [
    { id: 'baggies', name: 'Bagged weed', makes: ['planter', 'bagger'] }, { id: 'jars', name: 'Cured jars', makes: ['planter', 'dryer'] }, { id: 'edibles', name: 'Edibles', makes: ['planter', 'oven'] }, { id: 'vapes', name: 'Vapes', makes: ['planter', 'vaper'] },
    { id: 'topshelf', name: 'Fake top shelf', makes: ['mashbarrel', 'still', 'bottler'] }, { id: 'moonshine', name: 'Moonshine', makes: ['mashbarrel', 'still'] }, { id: 'aged', name: 'Aged moonshine', makes: ['mashbarrel', 'still', 'oakbarrel'] }, { id: 'bills', name: 'Printed money', makes: ['printer', 'cutter'] }, { id: 'phones', name: 'Burner phones', makes: ['strip', 'lab'] }, { id: 'gold', name: 'Fake chains', makes: ['crucible', 'setter'] },
    { id: 'brick', name: 'Brick', makes: ['cutting'] }, { id: 'sparkle', name: 'Sparkle', makes: ['trap', 'dome'] },
  ] as { id: string; name: string; makes: FurnKind[] }[],
};

/** Smuggling by train and boat, after City of Gangsters' stations. Hours are game hours, shares are of the usual price in the city. */
export const SMUGGLING = {
  /** Days in a season. Three make a year. */ season: 4, /** What the transit police want, once for each way in. */ entry: 2000, /** People who can vouch for each contact. */ friends: 4,
  /** Crew you can take on beyond the usual while the station is in your turf, and what everything costs on your own turf and on a gang's. */ crew: 1, mine: 0.9, theirs: 1.15,
  /** From paying to landing, and how long crates are safe afterwards. */ hours: { rail: 6, sea: 12 }, waits: 14, /** A driver to or from a place of yours. */ driver: 120,
  /** Chance of the police taking an interest: always, for each point of heat, for each stage of the federal case, and at most. */ risk: { base: 0.12, heat: 0.004, feds: 0.05, bribed: 0.35, most: 0.7 },
  heat: 14, /** Part of a full find that a stopped driver adds to the federal file. */ proof: 0.3, /** Trust at which a contact tells you about officers by your crates. */ warns: 15,
  imports: {
    rail: ['weed', 'hooch', 'jars', 'topshelf', 'burners'] as Item[], railCost: 500, railShare: 0.52,
    /** One kind a day, in this order. */ sea: ['whisky', 'cigars', 'watches', 'whisky', 'watches'] as Item[], seaCost: 1000, seaShare: { guns: 0.56, imports: 0.44, exports: 0.5 },
  },
  swapCost: 250, /** Plain goods for better ones. */ swaps: [{ give: 'weed', n: 40, get: 'jars', m: 44 }, { give: 'hooch', n: 40, get: 'topshelf', m: 40 }, { give: 'bootlegs', n: 60, get: 'knockoffs', m: 44 }, { give: 'parts', n: 36, get: 'burners', m: 18 }] as { give: Item; n: number; get: Item; m: number }[],
  /** Kinds asked for each day, dollars' worth of each at city prices, and what they pay. */ exports: { goods: ['weed', 'edibles', 'jars', 'vapes', 'hooch', 'topshelf', 'bootlegs', 'knockoffs', 'carparts', 'ids'] as Item[], kinds: 4, worth: 600, pays: 1.25 },
  /** What the patrol wants, real seconds before it is back, counted from the platform, the time to get there, seconds each locker takes, rounds in a box, rounds in the gun, handguns in a case, and heat for each gun. */
  armory: { cost: 500, time: 45, wait: 180, each: 7, rounds: 24, loaded: 12, guns: 5, heat: 6 },
};

/** Upgrades for a place. Cash and materials go in, then it takes hours of work. See upgrades.ts. */
export type UpgradeId = 'racks' | 'wiring' | 'line' | 'filters' | 'walls' | 'hidden' | 'doors' | 'refit' | 'office' | 'stock' | 'depot';
export interface UpgradeSpec { name: string; note: string; cost: number; needs: Partial<Record<Item, number>>; hours: number; /** Only in a real shop, not in a flat or a lock-up. */ shop?: boolean }
const up = (name: string, note: string, cost: number, hours: number, needs: UpgradeSpec['needs'], shop = false): UpgradeSpec => ({ name, note, cost, hours, needs, shop });
export const UPGRADES: Record<UpgradeId, UpgradeSpec> = {
  wiring: up('Heavy wiring', 'Machines here run 10% faster', 700, 12, { pipes: 8, sheet: 4 }),
  line: up('Production line', 'Every batch here comes out 10% bigger', 600, 12, { lumber: 8, sheet: 6 }),
  filters: up('Recovery filters', 'Machines here use 10% fewer supplies', 400, 8, { pipes: 10, sheet: 2 }),
  racks: up('Tall racks', 'Racks and club bars here hold half as much again', 300, 8, { lumber: 12, pipes: 4 }),
  walls: up('Soundproof walls', 'Police raid clubs and tables here half as often, and machines here add half as much to the federal file', 600, 14, { lumber: 10, bricks: 12 }),
  hidden: up('Hidden room', 'The 40 most valuable units on the racks are never found, by police, agents or raiders', 800, 16, { bricks: 16, lumber: 8 }),
  doors: up('Steel shutters', 'Raids by rival gangs fail more often when you are not there', 500, 8, { sheet: 10, pipes: 4 }),
  refit: up('Shop refit', 'The shop earns 20% more', 900, 14, { lumber: 12, bricks: 6 }, true),
  office: up('Back office', 'The books here can launder 25% more', 700, 10, { lumber: 10, bricks: 4 }, true),
  stock: up('Bigger stockroom', 'The shop turns out half as many side goods again', 350, 8, { lumber: 8, pipes: 2 }, true),
  depot: up('Storage depot', 'Racks here hold three times as much, but no machines, tables or bars, and no other upgrades', 1000, 18, { lumber: 16, bricks: 12 }),
};
export const UPGRADE_KEYS = Object.keys(UPGRADES) as UpgradeId[];
export const BUILD = {
  /** How many upgrades fit, by the size of the main room in square metres. */ slots: [[0, 2], [35, 3], [70, 4]] as [number, number][],
  pace: 1.1, more: 0.1, saves: 0.1, racks: 1.5, depot: 3, quiet: 0.5, hides: 40, doors: 0.25, refit: 1.2, office: 1.25, stock: 1.5,
  /** Somebody on the payroll posted there makes the work go this much faster. */ helped: 1.5,
  /** Working on it yourself: how often for each job, the most each time takes off, as a share of the whole, and hours in between. */ turns: 3, turn: 0.2, rest: 2,
  /** An improved machine: how much bigger its batches are, its price as a share of a new one, sheet metal and pipes for each $100 of that price, and hours. */ better: 0.25, share: 0.8, sheet: 0.8, pipes: 0.6, hours: 8,
  /** Rounds of side goods that wait to be picked up before the shop stops making them. */ waits: 2,
};
/** What a shop of the player's own turns out by itself, and every how many days. Each shop has one of its kind's lines, for good. */
export interface SideLine { goods: Partial<Record<Item, number>>; days: number }
const side = (days: number, goods: SideLine['goods']): SideLine => ({ days, goods });
export const SIDE: Partial<Record<BizKind, SideLine[]>> = {
  corner: [side(3, { snacks: 20 }), side(3, { sugar: 14 }), side(4, { sims: 12 })],
  garden: [side(3, { lumber: 6 }), side(3, { bricks: 8 }), side(4, { soil: 3, seeds: 3, water: 3 })],
  print: [side(3, { paper: 3 }), side(3, { cards: 9 }), side(4, { ink: 2 })],
  bar: [side(3, { sugar: 14 }), side(4, { stones: 14 })],
  diner: [side(3, { snacks: 18 }), side(3, { sugar: 14 })],
  laundry: [side(3, { tees: 14 })],
  pawn: [side(4, { stones: 14 }), side(4, { shells: 14 })],
  garage: [side(3, { pipes: 5 }), side(3, { sheet: 4 }), side(4, { pipes: 3, sheet: 3 })],
  phones: [side(3, { shells: 12 }), side(3, { discs: 34 }), side(4, { sims: 12 })],
  video: [side(3, { discs: 34 })],
  streetwear: [side(3, { tees: 14 }), side(4, { paper: 3 })],
  jewelry: [side(3, { stones: 14 })],
  chop: [side(3, { sheet: 5 }), side(4, { pipes: 4, sheet: 3 })],
  miner: [side(4, { shells: 14 }), side(4, { discs: 30 })],
  clicks: [side(3, { sims: 10 }), side(3, { cards: 9 })],
  render: [side(3, { discs: 34 })],
  gas: [side(3, { snacks: 20 }), side(3, { pipes: 5 })], liquor: [side(3, { sugar: 14 }), side(4, { snacks: 24 })], gym: [side(3, { water: 24 })],
  tattoo: [side(4, { ink: 2 })], records: [side(3, { discs: 34 })], arcade: [side(4, { neon: 9 }), side(3, { snacks: 18 })],
  cycles: [side(3, { bikeparts: 5 }), side(4, { paint: 8 })],
};

/** The player's own pool hall and gaming den, see talent.ts. */
export const TALENT = {
  /** The hour each opens. Both close at `closes`, in the small hours. */ opens: { hall: 17, den: 12 }, closes: 2,
  /** How many pieces run with nobody in charge. */ alone: 2,
  /** Newcomers looking for work at one place at once, the odds one turns up as it opens, what each piece adds to that, and the most. */ waiting: 3, turns: 0.25, each: 0.08, most: 0.65,
  /** Days somebody waits to be asked. */ stay: 6,
  /** Looks it takes to know how good they are, and whether there is a catch. */ grade: 2, catch: 3,
  /** A game on the house, once a day, for one more look. */ game: 30,
  /** What signing somebody on costs, by how good they are. */ sign: [80, 200, 420],
  /** The share with something wrong with them, the days before it shows, and what each catch costs. */ bad: 0.22, after: [2, 4] as [number, number], take: 300, file: 8,
  /** Odds each night of trouble, with nothing watching and with a camera. A guard on shift stops it. */ trouble: 0.09, watched: 0.02,
  /** Odds a corner crew spends an evening at a pool hall, or a hustle crew the player knows looks in at a den, and the trust it brings. */ crew: 0.7, visit: 0.25, trust: 2,
};
