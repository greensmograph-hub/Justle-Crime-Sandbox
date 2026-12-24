/**
 * What independent shops are called. New games set `options.branded`; older saves keep the names they were made with.
 * Everything that shows a name reads `Lot.name`, so signs, addresses, the map and the phone always agree.
 */
import { Rng } from '../core/rng';
import { brandOf } from './brands';
import type { BizKind, City } from './city';
import { makeNamer } from './names';

/** Names with a joke or a history of their own, by trade. None of them is a real business that we know of. */
const OWN: Partial<Record<BizKind, string[]>> = {
  corner: ['Nite Owl Mini Mart', 'Two Brothers Deli', 'Lucky Penny Grocery', 'Last Stop Deli', 'Milk & More', 'The Corner Pocket Mart', 'Sunny Side Grocery'],
  garden: ['Green Thumb & Sons', 'Dirt Cheap Garden Supply', 'Root Cause Hydro', 'Rake It In Garden Supply'],
  print: ['Paper Trail Copies', 'Hot Off Print & Copy', 'Carbon Copy Shop', 'Ditto Print House'],
  bar: ['The Crooked Anchor', 'The Rusty Nickel', 'The Blind Pigeon', 'The Long Shift', "The Widow's Elbow", 'The Brass Monk', 'The Second Shift', 'The Leaky Barge', 'The Velvet Rat'],
  diner: ['The Greasy Fork', 'Bottomless Cup Diner', 'The Early Bird Grill', 'Blue Plate Kitchen', 'The Hungry Clock', 'Elbow Room Diner'],
  laundry: ['Spin City Laundromat', 'Lost Sock Laundromat', 'Suds & Duds', 'Bubble Up Wash & Fold', 'The Soap Opera'],
  pawn: ['Second Chance Pawn', 'Fair Shake Pawn', 'Three Ball Cash & Gold', 'No Questions Pawn'],
  garage: ['Wrench & Sons Auto', 'Honest Abel Auto', 'Third Gear Garage', 'Bent Fender Body Shop'],
  barber: ['A Cut Above the Rest', 'The Fade Room', 'Clip Joint Barbers', 'Shear Luck Cuts', 'Sharp Side Barbers'],
  phones: ['Beep City Pagers', 'Hello Hello Phones', 'Dial Tone Electronics', 'Circuit Breakers', 'Static Net Cafe'],
  video: ['Late Fee Video', 'Rewind Video & Games', 'Reel Life Video', 'The Tape Deck'],
  streetwear: ['Loose Thread', 'Nine Yards Outfitters', 'Corner Cut Threads', 'Fresh Press'],
  jewelry: ['Carat & Stick Jewelers', 'Cold Rock Jewelers', 'Gilt Trip Gold', 'Forever & a Day Jewelers'],
  chop: ['Picked Clean Used Parts', 'Sum of the Parts Salvage', 'Bumper Crop Salvage'],
  miner: ['Cold Room Data Works', 'Deep Rack Data Works', 'Humming Room Hosting'],
  clicks: ['Eyeballs Web Marketing', 'Big Numbers Traffic Co', 'Hit Counter Marketing'],
  render: ['Last Frame Digital FX', 'Slow Render House', 'Polygon Alley FX'],
  liquor: ['The Paper Bag Liquors', 'Top Shelf Bottle Shop', 'The Cork & Dagger', 'Night Cap Liquors'],
  gym: ['Dead Lift Gym', 'The Heavy Bag', 'Sweat Equity Gym', 'Split Lip Boxing Club'],
  tattoo: ['Ink & Regret Tattoo', 'Steady Hand Tattoo', 'Permanent Record Tattoo', 'Black Thumb Ink'],
  records: ['Scratch & Dent Records', 'Side B Records', 'Lost Groove Vinyl', 'Needle Drop Records'],
  arcade: ['Token Gesture Arcade', 'Extra Life Arcade', 'High Score Fun Palace', 'Insert Coin Arcade'],
  cycles: ['Spoke Easy', 'The Loose Chain', 'Second Wind Cycles', 'Flat Broke Bikes', 'Coast to Curb'],
};
const END: Partial<Record<BizKind, string[]>> = {
  corner: ['Deli', 'Mini Mart', 'Grocery', 'Food Mart'], garden: ['Garden Supply', 'Hydro & Seed'], print: ['Print & Copy', 'Paper Co'], bar: ['Tavern', 'Lounge', 'Bar'], diner: ['Diner', 'Grill', 'Kitchen', 'Luncheonette'],
  laundry: ['Laundromat', 'Wash & Fold'], pawn: ['Pawn', 'Cash & Gold'], garage: ['Auto', 'Body Shop', 'Tire & Brake'], barber: ['Barbers', 'Cuts'], phones: ['Phones & Pagers', 'Electronics'], video: ['Video Rental', 'Video & Games'],
  streetwear: ['Threads', 'Outfitters'], jewelry: ['Jewelers', 'Gold & Ice'], chop: ['Auto Salvage', 'Used Parts'], miner: ['Data Works'], clicks: ['Web Marketing', 'Traffic Co'], render: ['Render House', 'Digital FX'],
  liquor: ['Liquors', 'Wine & Spirits', 'Bottle Shop'], gym: ['Gym', 'Boxing Club'], tattoo: ['Tattoo'], records: ['Records', 'Vinyl'], arcade: ['Arcade'], cycles: ['Cycles', 'Bikes'],
};
/** Longest name that still reads on the smallest sign. */
export const LONGEST = 24;

/** Renames the independent shops of a new city. Chains, banks, check cashers and homes keep the names they have. */
export function nameShops(city: City): City {
  const rng = new Rng(city.seed ^ 0x3b9ac9f), names = makeNamer(rng), used = new Set(city.lots.map(l => l.name)), decks = new Map<BizKind, string[]>();
  for (const l of city.lots) {
    if (l.block >= 0 && city.blocks[l.block].district === city.country?.district) continue; // the shops out in the county come with names of their own
    const ends = l.biz ? END[l.biz] : undefined; if (!ends || brandOf(l) || l.id === city.home) continue;
    let deck = decks.get(l.biz!); if (!deck) decks.set(l.biz!, (deck = rng.shuffle([...(OWN[l.biz!] ?? [])])));
    const end = rng.pick(ends), corner = city.corners[l.corner], how = rng.next();
    // One in three has a name nobody else would have thought of. The rest go by a family, a street, a neighborhood or a promise.
    const list = [how < 0.34 ? deck.pop() : undefined, how < 0.5 ? `${names.surname()} & Sons ${end}` : how < 0.62 ? `${city.districts[corner.district].name} ${end}` : how < 0.7 ? `${rng.pick(['Golden', 'Royal', 'Star', 'Liberty', 'Sunrise', 'Imperial', 'Ace', 'Five Star', 'Superior', 'New Era'])} ${end}` : how < 0.84 ? `${corner.name.split(' & ')[0]} ${end}` : undefined, `${names.first()}'s ${end}`, l.name];
    const name = list.find(n => n && n.length <= LONGEST && !used.has(n)); if (name) { used.add(name); l.name = name; }
  }
  return city;
}
