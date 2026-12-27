/**
 * How every business presents itself: its logo, colours, lettering, sign and slogan. Like addresses, all of it is worked
 * out from the city and never stored, so old saves have it too and the same city always looks the same. A chain's
 * branches share one look, and so do the offices of one corporation, because both start from the name and not the lot.
 */
import { Rng, hashSeed } from '../core/rng';
import { BRANDS, brandOf, type BrandId } from './brands';
import { isStation, lotFrame, shopLevel, wealthOf, type BizKind, type City, type DistrictKind, type Lot, type Wealth } from './city';
import { hotelsOf } from './hotels';
import type { Logo, Place } from './logos';
import { corporationOf, officeTenants } from './tenants';

export type Lettering = 'block' | 'narrow' | 'serif' | 'slab' | 'script' | 'round' | 'digital' | 'marker';
/** How a logo sits: on its own, on a disc, on a tile, or in a ring. */
export type Frame = 'bare' | 'disc' | 'tile' | 'ring';
/** What a sign over a shop is made of. */
export type Form = 'painted' | 'lightbox' | 'neon' | 'letters' | 'hand';
export interface Look { board: number; ink: number; accent: number; lettering: Lettering; caps: boolean; logo: Logo; frame: Frame; slogan: string }
export interface Branding extends Look {
  name: string; /** The name in two parts: what they are called, and what they do. The second can be empty. */ main: string; sub: string; form: Form;
  /** Small print along the front of the awning. */ awning: string; /** A sign that sticks out over the pavement: its shape and its word. */ blade: 'square' | 'round' | 'tall' | null; word: string;
  /** Painted on the glass. */ glass: string; /** The year it opened, on places proud of it. */ since: number | null; /** 0 is new, 1 is falling apart. */ wear: number;
}

type Pair = [board: number, ink: number, accent: number];
const SMART: Pair[] = [[0x1a2438, 0xe8d090, 0xb08a40], [0x26282c, 0xf4ecdc, 0xc84a34], [0x1c3a30, 0xf0e8d0, 0xc8a050], [0x4a1c2a, 0xf4e4d0, 0xd0a060], [0xf0ece0, 0x26262a, 0x9a3a2c], [0x1e4a54, 0xf4f4ec, 0xf0b850], [0xe8e0d0, 0x1e3a5a, 0xb8542c]];
const LOUD: Pair[] = [[0xc02a20, 0xffe048, 0xffffff], [0xf4c820, 0xa81c18, 0x1c1c20], [0x1c48a0, 0xffffff, 0xffd030], [0xe06a18, 0xffffff, 0x1c2848], [0x1a7a40, 0xfff050, 0xffffff], [0xb01c68, 0xffffff, 0xffe060], [0x18181c, 0x50e0ff, 0xff4a90], [0x5a2a90, 0xffe860, 0xff80c0], [0x0f7a80, 0xffffff, 0xffc840]];
const PLAIN: Pair[] = [[0x7d2f26, 0xf2e6c9, 0xd8a850], [0x1f4d3b, 0xf2e6c9, 0xd0b060], [0x23395d, 0xf2e6c9, 0xc86a40], [0x7a5010, 0xfff0d0, 0x2a2018], [0x45283c, 0xf2e6c9, 0xb8a060], [0x26262a, 0xf2e6c9, 0xb84a34], [0xe8dcc0, 0x5a2a1c, 0x2a5a48], [0xd8d8c8, 0x24406a, 0xb83828], [0x3a5a6a, 0xf8f0dc, 0xe0a040]];

/** Which signs a street has: how rich it is, how old, and what it can afford to keep lit. */
const FORMS: Record<DistrictKind, [Form, number][]> = {
  downtown: [['letters', 5], ['lightbox', 3], ['neon', 2], ['painted', 1]], oldtown: [['painted', 5], ['neon', 3], ['lightbox', 2], ['letters', 1], ['hand', 0.6]], rowhouse: [['painted', 4], ['lightbox', 3], ['letters', 1], ['hand', 0.8]],
  suburb: [['lightbox', 4], ['painted', 3], ['letters', 2]], projects: [['lightbox', 4], ['painted', 3], ['hand', 3], ['neon', 1]], industrial: [['painted', 5], ['hand', 2.5], ['lightbox', 1.2]],
};
/** Some trades lean one way wherever they are. A missing one counts as 1. */
const LEAN: Partial<Record<BizKind, Partial<Record<Form, number>>>> = {
  bar: { neon: 4, hand: 0 }, arcade: { neon: 5, painted: 0.4, hand: 0 }, tattoo: { neon: 3 }, liquor: { neon: 2.5, letters: 0.3 }, records: { neon: 1.6, hand: 1.5 }, diner: { neon: 1.6 }, gym: { hand: 0.4 }, jewelry: { letters: 4, hand: 0, painted: 0.5 }, bank: { letters: 9, neon: 0, hand: 0, lightbox: 0 },
  cycles: { painted: 2, hand: 1.5 }, garage: { hand: 1.6, neon: 0 }, chop: { hand: 3, neon: 0, letters: 0 }, barber: { painted: 2 }, checks: { lightbox: 5, letters: 0, neon: 2 }, miner: { neon: 0, hand: 0, lightbox: 0.5 }, clicks: { neon: 0, hand: 0 }, render: { neon: 0.5, hand: 0 }, phones: { lightbox: 3 }, gas: { lightbox: 9 },
};
const WORN: Record<DistrictKind, [number, number]> = { downtown: [0, 0.3], suburb: [0, 0.35], rowhouse: [0.1, 0.65], oldtown: [0.2, 0.85], projects: [0.35, 1], industrial: [0.4, 1] };
/** The word on a sign that sticks out over the pavement. */
export const WORD: Partial<Record<BizKind, string>> = {
  corner: 'DELI', garden: 'SEEDS', print: 'COPIES', bar: 'BAR', diner: 'EAT', laundry: 'WASH', pawn: 'PAWN', garage: 'AUTO', barber: 'CUTS', phones: 'PHONES', video: 'VIDEO', streetwear: 'WEAR', jewelry: 'GOLD', chop: 'PARTS', bank: 'BANK', checks: 'CASH',
  gas: 'GAS', liquor: 'LIQUOR', gym: 'GYM', tattoo: 'TATTOO', records: 'RECORDS', arcade: 'ARCADE', gallery: 'ART', cycles: 'BIKES', render: 'FX', clicks: 'WEB', miner: 'DATA',
};
const LINES: Partial<Record<BizKind, { slogans: string[]; awning: string[]; glass: string[] }>> = {
  corner: { slogans: ['Open when they aren\'t', 'You forgot the milk', 'Everything but the change', 'We know your sandwich'], awning: ['COLD DRINKS · SNACKS · PHONE CARDS', 'SANDWICHES · COFFEE · MILK', 'GROCERIES · ICE · NEWSPAPERS'], glass: ['HOT COFFEE', 'COLD SODA', 'SANDWICHES', 'PHONE CARDS'] },
  garden: { slogans: ['We dig it', 'Dirt done right', 'It grows on you', 'Ask us about soil'], awning: ['SOIL · SEED · TOOLS', 'EVERYTHING FOR THE WINDOW BOX'], glass: ['BULK SOIL', 'SEEDS', 'GROW LAMPS'] },
  print: { slogans: ['Say it twice', 'Nothing leaves here blank', 'Flyers by five', 'We never read it'], awning: ['COPIES · FLYERS · CARDS', 'COLOR COPIES WHILE YOU WAIT'], glass: ['COPIES 5¢', 'FLYERS', 'COLOR COPIES'] },
  bar: { slogans: ['Nobody asks', 'Stay for one more', 'The same faces since forever', 'Leave your troubles outside'], awning: ['COLD BEER · WARM CHAIRS'], glass: ['ON TAP', 'DARTS', 'NO CREDIT'] },
  diner: { slogans: ['Breakfast all day', 'Sit down, shut up, eat', 'Pie fixes it', 'The coffee is always on'], awning: ['BREAKFAST · LUNCH · PIE', 'HOT PLATES · COLD SHAKES'], glass: ['BREAKFAST', 'HOT PIE', 'LUNCH 3.95'] },
  laundry: { slogans: ['Come clean', 'We\'ve seen worse', 'Whites, colors and secrets', 'Your socks, mostly'], awning: ['WASH · DRY · FOLD', 'DROP OFF SERVICE · BIG MACHINES'], glass: ['WASH 1.25', 'DROP OFF', 'DRY 25¢'] },
  pawn: { slogans: ['Your loss, our shelf', 'Gold is gold', 'No sad stories, just cash', 'We hold it for you'], awning: ['WE BUY GOLD · TOOLS · GUITARS', 'LOANS ON ANYTHING WITH A PLUG'], glass: ['WE BUY GOLD', 'LOANS', 'CASH TODAY'] },
  garage: { slogans: ['It ran when it left', 'We can hear it from here', 'Honest work, dirty hands', 'Brakes are not optional'], awning: ['BRAKES · TIRES · OIL'], glass: ['OIL CHANGE', 'INSPECTIONS'] },
  barber: { slogans: ['Sit still', 'Fades, tapers and gossip', 'Look like you mean it', 'We fix what your cousin did'], awning: ['CUTS · FADES · HOT SHAVES', 'WALK-INS WELCOME'], glass: ['WALK-INS', 'FADES', 'HOT SHAVE'] },
  phones: { slogans: ['Stay reachable', 'Page now, pay later', 'No contract, no questions', 'Go ahead, call somebody'], awning: ['PAGERS · PHONES · REPAIRS', 'UNLOCKED WHILE YOU WAIT'], glass: ['NO CONTRACT', 'WE UNLOCK', 'PAGERS'] },
  video: { slogans: ['Be kind to the tape', 'Friday starts here', 'Three nights, two bucks', 'We have the sequel'], awning: ['TAPES · DISCS · GAMES', 'NEW RELEASES EVERY FRIDAY'], glass: ['NEW TAPES', '2 FOR 5.00', 'GAMES'] },
  streetwear: { slogans: ['Get seen', 'Wear it out', 'If you have to ask', 'Made for the block'], awning: ['TEES · KICKS · CAPS'], glass: ['NEW DROP', 'SALE', 'CUSTOM TEES'] },
  jewelry: { slogans: ['Say it with weight', 'Colder than the harbor', 'She will notice', 'Shine is a decision'], awning: ['GOLD · WATCHES · RINGS'], glass: ['WE BUY GOLD', 'REPAIRS', 'ENGRAVING'] },
  chop: { slogans: ['Every part tells a story', 'If it bolts on, we have it', 'Bring your own wrench'], awning: ['USED PARTS'], glass: ['PARTS', 'CASH FOR CARS'] },
  miner: { slogans: ['Always on', 'Numbers never sleep', 'Yes, it is that loud'], awning: ['HOSTING · STORAGE'], glass: ['STAFF ONLY'] },
  clicks: { slogans: ['Get counted', 'We make you popular', 'Traffic without the cars'], awning: ['WEB PAGES · BANNERS'], glass: ['GET ONLINE', 'WEB PAGES'] },
  render: { slogans: ['Worth the wait', 'Explosions by appointment', 'We do the water'], awning: ['EFFECTS · TITLES'], glass: ['BY APPT.'] },
  gas: { slogans: ['Fill up, move on', 'Next stop is far', 'The long way home'], awning: ['GAS · SNACKS · AIR'], glass: ['PAY FIRST', 'ICE', 'MAPS'] },
  liquor: { slogans: ['For medicinal evenings', 'Bring your own excuse', 'Better than nothing', 'Cheers to the weekend'], awning: ['BEER · WINE · SPIRITS', 'ICE · KEGS · LOTTERY'], glass: ['COLD BEER', 'KEGS', 'ICE'] },
  gym: { slogans: ['Lift something', 'Nobody is watching', 'Pain by the month', 'Pick it up. Put it down.'], awning: ['WEIGHTS · BOXING · SAUNA'], glass: ['1ST WEEK FREE', 'BOXING', 'WEIGHTS'] },
  tattoo: { slogans: ['Think it over first', 'It only hurts today', 'Mom will get used to it', 'Spelling checked twice'], awning: ['CUSTOM WORK · COVER-UPS'], glass: ['WALK-INS', 'COVER-UPS', 'OVER 18 ONLY'] },
  records: { slogans: ['Louder in here', 'Flip through it', 'You had to be there', 'We heard them first'], awning: ['NEW · USED · RARE'], glass: ['WE BUY LPs', 'TAPES', 'IMPORTS'] },
  arcade: { slogans: ['One more game', 'Bring quarters', 'Beat the machine', 'Loud on purpose'], awning: ['GAMES · PRIZES · SODA'], glass: ['4 PLAYS 1.00', 'PINBALL', 'PRIZES'] },
  cycles: { slogans: ['Two wheels, no gas', 'It is all downhill from here', 'Never sit in traffic again', 'We put air in anything'], awning: ['BICYCLES · PARTS · REPAIRS', 'NEW · USED · FIXED WHILE YOU WAIT'], glass: ['USED BIKES', 'FLATS FIXED', 'LOCKS'] },
  gallery: { slogans: ['Look closer', 'Somebody will love it', 'Art holds its value', 'No touching'], awning: ['PAINTINGS · PRINTS · OPENINGS'], glass: ['BY APPT.', 'NEW WORK', 'OPENINGS'] },
  bank: { slogans: ['Slow and steady', 'Your money sleeps here', 'Behind every door, a thicker door'], awning: [], glass: [] },
  checks: { slogans: ['Paid is paid', 'Money before Monday', 'We cash what they won\'t'], awning: ['CHECKS CASHED · BILLS PAID'], glass: ['CHECKS CASHED', 'BILLS PAID', 'MONEY ORDERS'] },
};
/** What each chain says about itself, everywhere it has a branch or an advert. */
const CHAIN: Record<BrandId, string> = {
  patty: 'Hop on, eat up', cluck: 'Aye aye, that\'s crispy', slab: 'Square meals, round appetites', taco: 'Higher than hunger', ladle: 'One more scoop for luck', glazy: 'Every day has a hole in it', jitters: 'Sleep is for Sundays', franks: 'One in a million, two for a buck fifty', torpedo: 'Dive in',
  sole: 'Outlast everybody', spin: 'Somebody loved this once', marlowe: 'Arrive slowly', grindline: 'Scrape something', rivet: 'Holds together', fullcourt: 'Run it back', royal: 'Wear the block',
  gulch: 'The last one for a while', comet: 'Gone before you know it', pronto: 'In, out, on your way',
};
const CHAIN_LOGO: Partial<Record<BrandId, Logo>> = { gulch: 'drop', comet: 'star', pronto: 'gas' };
const TYPES: [Lettering, number][] = [['block', 4], ['narrow', 4], ['serif', 3], ['slab', 3], ['script', 2], ['round', 2]];
/** Words that say what a place does. A name that ends in one has it set small. */
const TRADES = ['Gallery', 'Garden Supply', 'Hydro & Seed', 'Print & Copy', 'Paper Co', 'Phones & Pagers', 'Net Cafe', 'Video Rental', 'Video & Games', 'Wash & Fold', 'Cash & Gold', 'Body Shop', 'Tire & Brake', 'Savings Bank', 'Check Cashing', 'Money Express', 'Cash Advance', 'Gold & Ice', 'Auto Salvage', 'Used Parts', 'Data Works', 'Hash House', 'Web Marketing', 'Traffic Co', 'Render House', 'Digital FX', 'Wine & Spirits', 'Bottle Shop', 'Iron House', 'Boxing Club', 'Ink & Steel', 'Fun Palace', 'Mini Mart', 'Food Mart', 'Print House',
  'Deli', 'Grocery', 'Electronics', 'Phones', 'Pagers', 'Tavern', 'Lounge', 'Diner', 'Grill', 'Kitchen', 'Luncheonette', 'Laundromat', 'Pawn', 'Auto', 'Garage', 'Barbers', 'Cuts', 'Threads', 'Outfitters', 'Jewelers', 'Salvage', 'Marketing', 'Hosting', 'Liquors', 'Gym', 'Tattoo', 'Records', 'Vinyl', 'Arcade', 'Coffee', 'Pizza', 'Subs', 'Thrift', 'Denim', 'Gas', 'Fuel', 'Holdings', 'Industries', 'Group', 'Financial', 'Systems', 'Media', 'Logistics', 'Pharmaceuticals', 'Clinic', 'Booking'];
export function parts(name: string): [string, string] {
  const branch = name.indexOf(', '); if (branch > 0) return [name.slice(0, branch), name.slice(branch + 2)];
  const end = TRADES.find(t => name.endsWith(` ${t}`)); return end ? [name.slice(0, -end.length - 1), end] : [name, ''];
}
const luma = (c: number) => { const f = (v: number) => { const x = v / 255; return x <= 0.04 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c >> 16) + 0.7152 * f((c >> 8) & 255) + 0.0722 * f(c & 255); };
/** How far apart two colours are in brightness, from 1 to 21. Under 3, letters are hard to read. */
export const contrast = (a: number, b: number) => { const [x, y] = [luma(a), luma(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** The ink, or black or white if it would not be readable on this board. */
export const legible = (board: number, ink: number) => (contrast(board, ink) >= 3 ? ink : contrast(board, 0xffffff) > contrast(board, 0x16161a) ? 0xffffff : 0x16161a);

/** The look that goes with a name: the same wherever the name turns up. */
function nameLook(name: string, logo: Logo, pairs: Pair[], slogan: string): Look {
  const r = new Rng(hashSeed(name)), [board, ink, accent] = r.pick(pairs); return { board, ink, accent, lettering: r.weighted(TYPES), caps: r.chance(0.6), logo, frame: r.pick(['bare', 'disc', 'tile', 'ring'] as const), slogan };
}
const chains = new Map<BrandId, Look & { form: Form }>();
export function chainLook(id: BrandId): Look & { form: Form } {
  let c = chains.get(id); if (c) return c;
  const b = BRANDS[id], r = new Rng(hashSeed(b.name)), plain = nameLook(b.name, CHAIN_LOGO[id] ?? (b.emblem === 'drop' ? 'drop' : b.emblem), SMART, CHAIN[id]);
  chains.set(id, (c = { ...plain, board: b.board, ink: legible(b.board, b.ink), accent: b.ink, form: b.biz === 'streetwear' ? r.pick(['letters', 'lightbox'] as const) : 'lightbox' })); return c;
}
const FIRM: Record<string, [Logo, string[]]> = {
  Holdings: ['tag', ['We hold things', 'Yours, eventually']], Industries: ['cog', ['Making it somewhere else', 'Heavier than it looks']], Group: ['star', ['Together, for a fee', 'All of us agree']], Financial: ['bank', ['Your future, itemized', 'Compounding daily']],
  Systems: ['wire', ['It works on our machine', 'Everything is connected']], Media: ['tower', ['You saw it here', 'We are everywhere you look']], Logistics: ['ship', ['It left this morning', 'Somewhere between here and there']], Pharmaceuticals: ['tooth', ['Ask somebody about us', 'Side effects include relief']],
};
/** The look of a corporation, from its name alone, so that all its offices match. */
export function firmLook(name: string): Look { const [logo, lines] = FIRM[name.split(' ').at(-1)!] ?? FIRM.Group; return nameLook(name, logo, SMART, lines[hashSeed(name) % lines.length]); }

const cities = new WeakMap<City, Map<number, Branding>>();
export const kindOf = (city: City, l: Lot): DistrictKind => { const b = city.blocks[l.block]; return b.kind === 'dock' ? 'industrial' : city.districts[b.district].kind; };
/** How the business in this building presents itself. */
const NIGHT: Record<NonNullable<Lot['nightspot']>, Look> = {
  street: { board: 0x1a1220, ink: 0xff4a90, accent: 0x40c0ff, lettering: 'script', caps: false, logo: 'star', frame: 'bare', slogan: 'Dancing till 4' },
  warehouse: { board: 0x141418, ink: 0x70ff40, accent: 0xd040ff, lettering: 'narrow', caps: true, logo: 'star', frame: 'bare', slogan: 'All night' },
  supper: { board: 0x101830, ink: 0xf0d060, accent: 0xc89c48, lettering: 'serif', caps: true, logo: 'star', frame: 'ring', slogan: 'Top floor' },
};
export function brandingOf(city: City, l: Lot): Branding {
  let known = cities.get(city); if (!known) cities.set(city, (known = new Map())); let b = known.get(l.id);
  if (!b || b.name !== l.name) known.set(l.id, (b = work(city, l))); return b;
}
function work(city: City, l: Lot): Branding {
  const r = new Rng((city.seed ^ Math.imul(l.id + 11, 0x9e3779b1)) >>> 0), kind = kindOf(city, l), wealth: Wealth = wealthOf(kind), chain = brandOf(l) ? chainLook(l.brand!) : null, lines = l.biz ? LINES[l.biz] : undefined, [w0, w1] = WORN[kind];
  const pairs = wealth === 2 ? [...SMART, ...SMART, ...LOUD] : wealth === 0 ? [...LOUD, ...PLAIN] : [...PLAIN, ...SMART, ...LOUD], logo: Logo = l.civic ?? (l.biz as Place | null) ?? 'star', firm = !l.biz && !l.civic && !l.nightspot ? corporationOf(city, l) : null;
  const own: Look = l.nightspot ? NIGHT[l.nightspot] : firm ? firmLook(firm.name) : l.civic || isStation(l) ? { board: l.civic === 'police' || isStation(l) ? 0x16285c : 0x9a1f1f, ink: 0xf2e6c9, accent: 0xffffff, lettering: 'narrow', caps: true, logo, frame: 'bare', slogan: '' }
    : l.biz === 'bank' ? { board: 0x1f3d30, ink: 0xe8d090, accent: 0xb89850, lettering: 'serif', caps: true, logo: 'bank', frame: 'ring', slogan: LINES.bank!.slogans[city.seed % 3] }
    : (() => { const [board, ink, accent] = r.pick(pairs); return { board, ink, accent, lettering: r.weighted(TYPES), caps: r.chance(0.62), logo, frame: r.weighted<Frame>([['bare', 3], ['disc', 2], ['tile', 1], ['ring', 1]]), slogan: r.pick(lines?.slogans ?? ['']) }; })();
  const lean = (l.biz && LEAN[l.biz]) || {}, picked = r.weighted(FORMS[kind].map(([f, n]): [Form, number] => [f, n * (lean[f] ?? 1)])), form: Form = chain?.form ?? (l.nightspot ? 'neon' : l.civic || firm || !l.biz ? 'letters' : l.biz === 'bank' ? 'letters' : picked);
  const look = chain ?? own, name = firm?.name ?? l.name, [main, sub] = parts(name), up = shopLevel(l) > 0, wear = chain ? r.range(w0, w1) * 0.6 : l.civic || firm || l.nightspot ? 0.1 : r.range(w0, w1);
  const hang = !!l.biz && l.floors > 1 && !l.slant && !l.yard && !l.mark && lotFrame(l).w > 5 && r.chance({ downtown: 0.4, oldtown: 0.75, rowhouse: 0.45, projects: 0.4, industrial: 0.15, suburb: 0.3 }[kind]);
  return {
    ...look, ink: legible(look.board, look.ink), name, main, sub: up ? (sub ? `${sub} · 2nd floor` : '2nd floor') : sub, form, lettering: form === 'hand' ? 'marker' : l.biz === 'arcade' && !chain ? 'digital' : look.lettering,
    awning: chain ? look.slogan.toUpperCase() : lines?.awning.length && r.chance(0.65) ? r.pick(lines.awning) : '', blade: hang ? (form === 'neon' || l.biz === 'bar' ? 'tall' : r.pick(['square', 'round', 'square'] as const)) : null, word: (l.biz && WORD[l.biz]) || '',
    glass: lines?.glass.length ? r.pick(lines.glass) : '', since: !chain && l.biz && l.biz !== 'phones' && l.biz !== 'video' && wealth < 2 && r.chance(0.3) ? 1998 - r.int(4, 70) : null, wear,
  };
}
/** Buildings that carry a name of their own on the front although they are no business of their own: public ones, hotels, and the seats of corporations. */
export function namedOnly(city: City): Lot[] { const inns = new Set(hotelsOf(city).map(h => h.lot)); return city.lots.filter(l => !l.biz && (l.nightspot || l.civic || isStation(l) || inns.has(l.id) || (!l.mark && !l.slant && corporationOf(city, l) && (!l.grown || officeTenants(city, l).some(t => t.name === corporationOf(city, l)!.name))))); }
