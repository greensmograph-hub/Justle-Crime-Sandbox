import type { Rng } from '../core/rng';
import type { BizKind, Lot } from './city';

/** The big thing over the door that says what a place sells from down the street. */
export type Emblem = 'burger' | 'chicken' | 'pizza' | 'taco' | 'noodles' | 'donut' | 'coffee' | 'hotdog' | 'sub' | 'sneaker' | 'hanger' | 'bowtie' | 'board' | 'jeans' | 'ball' | 'crown' | 'drop';
/**
 * A chain. The rules of the business are those of its kind; the sign, the colours, the counter and the names of what it
 * sells are its own. `v` picks which of the kind's layouts it uses.
 */
export interface Brand {
  name: string; biz: BizKind; emblem: Emblem; /** Board and letters. */ board: number; ink: number; /** Walls, floor and seats. */ wall: number; floor: number; pad: number; v: 0 | 1 | 2;
  /** Its own names for the usual dishes or clothes. What they cost and do stays the same. */ goods: Partial<Record<string, string>>;
}
const food = (name: string, emblem: Emblem, board: number, ink: number, wall: number, floor: number, pad: number, v: 0 | 1 | 2, burger: string, noodles: string, pancakes: string, steak: string, pie: string): Brand => ({ name, biz: 'diner', emblem, board, ink, wall, floor, pad, v, goods: { burger, noodles, pancakes, steak, pie } });
const wear = (name: string, emblem: Emblem, board: number, ink: number, wall: number, floor: number, v: 0 | 1, goods: Brand['goods']): Brand => ({ name, biz: 'streetwear', emblem, board, ink, wall, floor, pad: board, v, goods });
const fuel = (name: string, board: number, ink: number): Brand => ({ name, biz: 'gas', emblem: 'drop', board, ink, wall: 0xf0ece4, floor: 0xe0e0dc, pad: board, v: 0, goods: {} });
export const BRANDS = {
  patty: food('Patty Wagon', 'burger', 0xb8281c, 0xffd040, 0xf8e8c0, 0xf0c0b0, 0xc83020, 0, 'Double wagon burger', 'Curly fries', 'Breakfast stack', 'Triple patty melt', 'Fried apple pie'),
  cluck: food('Captain Cluck', 'chicken', 0xe8a018, 0x7a1c10, 0xfff0c8, 0xe8d0a0, 0xd87818, 0, 'Crispy chicken sandwich', 'Fire wings', 'Chicken and waffles', 'Family bucket', 'Honey biscuit'),
  slab: food('Slab City Pizza', 'pizza', 0x1f6a3a, 0xf8f0e0, 0xe8c8a0, 0xc8b0a0, 0xa83028, 1, 'Pepperoni slab', 'Baked ziti', 'Garlic knots', 'Meat lover slab', 'Cannoli'),
  taco: food('El Volador', 'taco', 0xd8481c, 0xfff0a0, 0xf0c070, 0xe09868, 0x2a8a80, 2, 'Three street tacos', 'Pozole', 'Chilaquiles', 'Carne asada plate', 'Churros'),
  ladle: food('Lucky Ladle', 'noodles', 0x8a1420, 0xffe0a0, 0xd8a890, 0x9a7868, 0x2a2224, 1, 'Pork bun', 'House noodles', 'Scallion pancakes', 'Pepper beef', 'Egg tart'),
  glazy: food('Glazy Days', 'donut', 0xe8609a, 0xffffff, 0xffe0ec, 0xf8f0f0, 0xf080b0, 2, 'Egg sandwich', 'Donut holes', 'Glazed dozen', 'Bacon maple bar', 'Cream puff'),
  jitters: food('Jitters Coffee', 'coffee', 0x2e2018, 0xe8d8b8, 0xc8a888, 0xb89878, 0x4a6a50, 1, 'Breakfast roll', 'Soup of the day', 'Banana bread', 'Hot pastrami', 'Pecan tart'),
  franks: food('Franks a Million', 'hotdog', 0xf0c020, 0xb02018, 0xf8f0d0, 0xd8d0c0, 0xc02820, 0, 'Chili dog', 'Loaded fries', 'Corn dogs', 'Foot-long with the works', 'Funnel cake'),
  torpedo: food('Torpedo Subs', 'sub', 0x1c4a78, 0xf0f070, 0xd8e8e0, 0xc0ccd0, 0x2a7a50, 2, 'Meatball sub', 'Pasta salad', 'Breakfast sub', 'Steak and cheese', 'Cookie'),
  sole: wear('Sole Survivor', 'sneaker', 0xf0f0ec, 0x1c1c20, 0xe8e8ec, 0xd0d0d0, 0, { hoodie: 'Team hoodie', trainers: 'Fresh runners', limited: 'Numbered high-tops', loafers: 'Driving shoes' }),
  spin: wear('Second Spin Thrift', 'hanger', 0x4a7a6a, 0xf8e8c0, 0xd8c8a0, 0xb89870, 1, { hoodie: 'Faded college hoodie', track: 'Vintage tracksuit', leather: 'Worn-in bomber', puffer: 'Retro ski coat', suit: "Somebody's good suit", trainers: 'Clean secondhand trainers', limited: 'Deadstock trainers', loafers: 'Resoled loafers' }),
  marlowe: wear('Marlowe & Vine', 'bowtie', 0x22262e, 0xd8b870, 0x8a7460, 0x6a5040, 1, { hoodie: 'Cashmere pullover', track: 'Lounge set', leather: 'Calfskin jacket', puffer: 'Long wool coat', suit: 'Three-piece suit', trainers: 'White court shoes', limited: 'Suede sneakers', loafers: 'Hand-stitched loafers' }),
  grindline: wear('Grindline', 'board', 0x201c2c, 0x70f0a0, 0x585868, 0x9a9aa0, 0, { hoodie: 'Zip-up deck hoodie', track: 'Baggy work set', leather: 'Patched denim jacket', puffer: 'Oversized puffer', trainers: 'Gum-sole skate shoes', limited: 'Artist skate shoes' }),
  rivet: wear('Rivet Denim', 'jeans', 0x2a4470, 0xf0d0a0, 0xc09878, 0xa88060, 0, { hoodie: 'Raglan hoodie', track: 'Double denim', leather: 'Sherpa trucker jacket', puffer: 'Canvas ranch coat', loafers: 'Oiled boots' }),
  fullcourt: wear('Full Court', 'ball', 0xd86018, 0x181818, 0xe8e4dc, 0xc89860, 0, { hoodie: 'Warm-up hoodie', track: 'Game day tracksuit', leather: 'Varsity jacket', puffer: 'Sideline parka', trainers: 'Indoor court shoes', limited: 'Signature high-tops' }),
  royal: wear('Block Royal', 'crown', 0x5a1c78, 0xffd040, 0x3a3044, 0x48404c, 1, { hoodie: 'Crest hoodie', track: 'Velour tracksuit', leather: 'Quilted leather', puffer: 'Gold-lined puffer', suit: 'Cream suit', limited: 'Gold-toe trainers' }),
  gulch: fuel('Gulch Gas', 0xc83020, 0xfff0d0), comet: fuel('Comet Fuel', 0x1c4a98, 0xffe040), pronto: fuel('Pronto Pump', 0x1f7a4a, 0xffffff),
} satisfies Record<string, Brand>;
export type BrandId = keyof typeof BRANDS;
const IDS = Object.keys(BRANDS) as BrandId[];
export const brandOf = (l: Lot): Brand | null => (l.brand && l.biz === BRANDS[l.brand].biz ? BRANDS[l.brand] : null);
/** Deals chains out so that the same one doesn't turn up twice until all have had a branch. Independents keep about a quarter of the trade. */
export function dealBrands(rng: Rng, lots: readonly Lot[]) {
  const decks = new Map<BizKind, BrandId[]>();
  for (const l of lots) {
    const all = IDS.filter(id => BRANDS[id].biz === l.biz); if (!all.length || (l.biz !== 'gas' && rng.chance(0.25))) continue;
    let deck = decks.get(l.biz!); if (!deck?.length) decks.set(l.biz!, (deck = rng.shuffle([...all]))); l.brand = deck.pop()!; l.name = BRANDS[l.brand].name;
  }
}
/** What this shop calls one of the things it sells. */
export const called = (l: Lot, id: string, plain: string) => brandOf(l)?.goods[id] ?? plain;
