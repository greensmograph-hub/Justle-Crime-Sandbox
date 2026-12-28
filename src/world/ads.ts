/**
 * What this city is sold: made-up products, films, radio stations and firms, and where their adverts hang. The makers of
 * things are coined for each city from its seed, and the local adverts are for shops that really stand in it. Everything
 * here is worked out and never stored.
 */
import { Rng } from '../core/rng';
import type { Item } from '../sim/data';
import { addressOf } from './address';
import { BRANDS } from './brands';
import { brandingOf, chainLook, firmLook, kindOf, legible, type Look } from './branding';
import { CURB, FLOOR, GROUND_FLOOR, lotFrame, lotHeight, lotPoint, onLot, wealthOf, type City, type Facing, type Lot, type Wealth } from './city';
import { corporationOf } from './tenants';
import { facadeOf } from './facade';
import type { Logo } from './logos';

export type ProductId = 'cola' | 'chips' | 'water' | 'sugar' | 'soil' | 'seeds' | 'paper' | 'ink' | 'discs' | 'tees' | 'sims' | 'beer' | 'pager' | 'online' | 'drone' | 'helper' | 'soap' | 'bed' | 'law' | 'loans';
/** Something with a maker's name on it. `item` is the goods in the game that carry it. */
export interface Product extends Look { id: ProductId; name: string; what: string; item?: Item }
interface Range { id: ProductId; item?: Item; what: string; logo: Logo; first: string[]; last: string[]; lines: string[]; ink: [number, number, number][] }
const R = (id: ProductId, what: string, logo: Logo, first: string, last: string, lines: string[], ink: Range['ink'], item?: Item): Range => ({ id, what, logo, first: first.split(','), last: last.split(','), lines, ink, item });
const RANGE: Range[] = [
  R('cola', 'soda', 'can', 'Hullabaloo,Kerfuffle,Whambo,Gumption,Razzmatack,Ballyhoo', ' Cola, Pop, Soda', ['Louder than lunch', 'Shake it, regret it', 'Now with more now', 'Wakes up your teeth'], [[0xc02818, 0xffffff, 0xf0a020], [0x5a2090, 0xfff060, 0xff60a0], [0x0e6a50, 0xffffff, 0xd8e040]]),
  R('chips', 'snacks', 'bag', 'Crumbleton,Nibbler,Crackley,Salty Walt,Munchforth,Old Pete', "'s Crisps,'s Corn Curls,'s Snacks", ['Regret nothing', 'One bag is a serving', 'You can hear us coming', 'Orange fingers, no apologies'], [[0xf0b818, 0xa01c18, 0xffffff], [0xd84818, 0xffffff, 0xffe060], [0x2858b0, 0xffe040, 0xffffff]], 'snacks'),
  R('water', 'bottled water', 'drop', 'Glimmer,Pebble,Cold Hollow,Far Creek,Silver Ladle,Quiet', ' Springs, Water, Brook', ['It\'s just water', 'From a hill you can\'t visit', 'Wet since always'], [[0x3890c8, 0xffffff, 0xc0f0ff], [0x1c5a80, 0xe0f8ff, 0x80e0d0]], 'water'),
  R('sugar', 'sugar', 'bag', 'Auntie Bea,Snowbank,Sweet Moses,White Barge,Granny Dot', "'s Sugar, Sugar", ['Goes in everything', 'The other white powder', 'Two spoons, then two more'], [[0xf4f0e4, 0x2a4a90, 0xd04848], [0xe07898, 0x5a1430, 0xffffff]], 'sugar'),
  R('soil', 'potting soil', 'leaf', 'Black Acre,Worm & Sons,Good Earthly,Deep Bed,Mudlark', ' Soil, Potting Mix', ['Dirt with ambition', 'Worms work nights for you', 'Get your hands in it'], [[0x3a2a1c, 0xd8f090, 0xc88040], [0x2a5a28, 0xfff0c0, 0xb07838]], 'soil'),
  R('seeds', 'seeds', 'garden', 'Hopeful,Windowbox,Tall Tale,Early Riser,Beanpole', ' Seeds, Seed Co', ['Just add patience', 'Something will come up', 'Grows on anybody'], [[0xe8d860, 0x2a5a28, 0xd05030], [0x4a8a38, 0xfff8d0, 0xf0c030]], 'seeds'),
  R('paper', 'paper', 'print', 'Clerk & Daughter,Whitewell,Flatland,Ream Dream,Bondsman', ' Paper, Bond', ['Crisp as the real thing', 'Fold here', 'It takes a lot of paper'], [[0xf0ece0, 0x1c3a6a, 0xc09040], [0x22364a, 0xf4f0e0, 0xd0a850]], 'paper'),
  R('ink', 'ink', 'drop', 'Blotter,Midnight Well,Squidley,Deep Six,Stainworth', "'s Ink, Ink", ['Leaves a mark', 'It does not wash out', 'The color of business'], [[0x14402c, 0xd0ffd8, 0x60c880], [0x181c30, 0xf0f0ff, 0x70a0ff]], 'ink'),
  R('discs', 'blank discs', 'records', 'Spindle,Zilch,Mirrorball,Datawafer,Hollow', ' Discs, CD-R', ['74 minutes of whatever you like', 'Fill in the blank', 'We don\'t ask what\'s on it'], [[0x40308a, 0xffffff, 0x60e0e0], [0xc8ccd4, 0x282838, 0xe05080]], 'discs'),
  R('tees', 'plain clothes', 'streetwear', 'Plainfield,Blankman,Neckhole,Honest Cotton,Dozen', ' Basics, Tees', ['Say nothing, comfortably', 'Shrinks to fit', 'Twelve to a pack, one to a customer'], [[0xe8e4d8, 0x303038, 0xc04040], [0x4a6a8a, 0xffffff, 0xf0c860]], 'tees'),
  R('sims', 'phone cards', 'phones', 'Chatterbox,Yakkity,Longwinded,Gabline,Hearsay', ' Mobile, Wireless, Cellular', ['Say less, pay more', 'Bars you can stand in', 'Can\'t talk now'], [[0xf07018, 0xffffff, 0x3a1a60], [0x7a2090, 0xffffff, 0xa0f040]], 'sims'),
  R('beer', 'beer', 'bar', 'Old Gantry,Bilgewater,Night Ferry,Dockhand,Tugboat,Three Cranes', ' Lager, Pilsner, Ale', ['Brewed near the docks. Too near.', 'After work. Or instead.', 'Cold is a flavor'], [[0x1c3a28, 0xf0d890, 0xc84030], [0x7a1c18, 0xf8e8c0, 0xd8a840], [0xd8b050, 0x2a1810, 0x7a1c18]]),
  R('pager', 'pagers', 'pager', 'Beepo,Buzzby,Hipline,Pingwell,Urgento', ' Pagers, Paging', ['Page me', 'Know who wants you', '9.99 a month to be bothered'], [[0x1c3f8c, 0xfff4c0, 0x38a0d8], [0x202028, 0x90ff90, 0xe04040]]),
  R('online', 'dial-up internet', 'wire', 'Wirewick,Modemo,Squeal,Phoneline Phil,Slowpoke', ' Online, Internet, Net', ['56K. All day.', 'Get off the phone', 'The whole world, eventually'], [[0x10141c, 0xc8ffd0, 0x2f9a5a], [0x2848b8, 0xffffff, 0xffd020]]),
  R('drone', 'personal drones', 'drone', 'Skimmerly,Hummock,Featherweight,Bumblewing,Overlook', ' Drones, Aerial', ['Your drone. Your sky.', 'See your own roof', 'The neighbors will love it'], [[0x183848, 0xf0fff8, 0x48a8b0], [0xe8e8ec, 0x202830, 0xe05828]]),
  R('helper', 'the assistant in your phone', 'eye', 'Ask Ada,Ask Winslow,Ask Odile,Ask Barnaby,Ask Fern', '', ['It never logs off', 'It already knew', 'Friendly, tireless, listening'], [[0x2a1c4c, 0xe8dcff, 0x8a5ad8], [0xf0f0f4, 0x3838a0, 0x50c8c0]]),
  R('soap', 'soap', 'soap', 'Mister Lather,Scrubbins,Clean Getaway,Foamwell,Sudsworth', ' Soap, Detergent', ['Gets out almost anything', 'What stain?', 'Smells like innocence'], [[0xf4f4f0, 0x2060c0, 0xf0c020], [0x30a0b0, 0xffffff, 0xffe060]]),
  R('bed', 'mattresses', 'moon', 'Snorewell,Doze & Sons,Flatout,Horizontal Hal,Ten More Minutes', ' Mattress, Beds', ['Lie down about it', 'Everything must go to bed', 'Nobody leaves tired'], [[0x1c2a68, 0xfff0b0, 0x7080d8], [0xd8e0f0, 0x30386a, 0xe06868]]),
  R('law', 'attorneys', 'scales', 'Grubb & Vole,Pike & Swindell,Loomis Crook,Fenwick & Dread,Barker Shoat', ', Attorneys', ['Hurt at work? Good.', 'You didn\'t say anything, right?', 'Call before you confess'], [[0xe8e0c8, 0x201810, 0xb83a2a], [0x3a1c1c, 0xf0dcb0, 0xc09040]]),
  R('loans', 'loans', 'tag', 'Friday,Handshake,Easy Eddie,Quicksand,Last Resort', ' Loans, Cash, Lending', ['Bad credit? Good.', 'Cash by Friday, trouble by Monday', 'We know where you live'], [[0x1c5a34, 0xfff8d0, 0xa0c040], [0xe8c020, 0x241408, 0xe04018]]),
];
const made = new WeakMap<City, Product[]>();
/** The products of this city: the same ones on its billboards, in its windows and on its shelves. */
export function productsOf(city: City): Product[] {
  let list = made.get(city); if (list) return list;
  const r = new Rng(city.seed ^ 0x11d2b57);
  list = RANGE.map(q => { const [board, ink, accent] = r.pick(q.ink); return { id: q.id, item: q.item, what: q.what, name: r.pick(q.first) + r.pick(q.last), board, ink: legible(board, ink), accent, lettering: r.pick(['block', 'narrow', 'slab', 'round', 'script', 'serif'] as const), caps: r.chance(0.5), logo: q.logo, frame: r.pick(['bare', 'disc', 'ring'] as const), slogan: r.pick(q.lines) }; });
  made.set(city, list); return list;
}
/** Whose name is on this kind of goods here, if anybody's. */
export const makerOf = (city: City, item: Item): Product | undefined => productsOf(city).find(p => p.item === item);

/** The stations on the car radio, by name. A test keeps this in step with src/audio.ts. */
export const STATIONS = [
  { name: 'Corner Store Radio', dial: '90.3', look: { board: 0x7a4a20, ink: 0xffe8b0, accent: 0xd8a040, slogan: 'Dusty drums, all day' } }, { name: 'Low Tide FM', dial: '95.1', look: { board: 0x10586a, ink: 0xffd8a0, accent: 0xf07858, slogan: 'Windows down, volume up' } },
  { name: 'Rooftop Pirate', dial: '131.0', look: { board: 0x18181c, ink: 0xb0ff50, accent: 0xff3a60, slogan: 'They haven\'t found us yet' } },
] as const;
export interface Film { title: string; tag: string; board: number; ink: number; accent: number; logo: Logo; soon: string }
/** What is on at the pictures. */
export function filmsOf(city: City): Film[] {
  const r = new Rng(city.seed ^ 0x5f11ab), used = new Set<string>(), one = (list: string[]) => { let t = r.pick(list); for (let i = 0; i < 9 && used.has(t); i++) t = r.pick(list); used.add(t); return t; };
  return Array.from({ length: 5 }, (_, i): Film => {
    const how = i % 5, n = one(['Harbor', 'Midnight', 'Concrete', 'Chrome', 'Neon', 'Granite', 'Velvet', 'Static']), m = one(['Verdict', 'Protocol', 'Payday', 'Ransom', 'Orchid', 'Curfew', 'Detour', 'Alibi', 'Tollbooth']);
    const title = how === 0 ? `${n} ${m} ${r.int(2, 5)}` : how === 1 ? `The ${m}` : how === 2 ? `${r.pick(['Two Weddings', 'Half a Honeymoon', 'My Ex the Mayor', 'Mostly in Love', 'Kiss the Accountant'])}` : how === 3 ? `It Came from the ${r.pick(['Laundromat', 'Seventh Floor', 'Car Wash', 'Tollbooth', 'Video Store'])}` : `${n} ${r.pick(['Boys', 'Nights', 'Rules', 'Thunder'])}`;
    const tag = how === 0 ? r.pick(['This time he brought a bigger truck', 'They should have paid the toll', 'Everything explodes. Again.']) : how === 1 ? r.pick(['Trust nobody. Not even him.', 'She read the file. All of it.', 'Somebody kept the receipt']) : how === 2 ? r.pick(['Love is a clerical error', 'He forgot. She didn\'t.', 'RSVP at your own risk']) : how === 3 ? r.pick(['And it wants change', 'Do not open the door', 'Bring a towel']) : r.pick(['One city. No parking.', 'The streets have opinions', 'Family first. Lawyers second.']);
    const [board, ink, accent] = ([[0x180808, 0xffd070, 0xb03018], [0x0c1420, 0xd8e8f8, 0x3a6a98], [0xf0b8c8, 0x7a1838, 0xffffff], [0x142410, 0xc0ff60, 0x4a8a28], [0x281030, 0xffa040, 0xc02878]] as const)[how];
    return { title, tag, board, ink, accent, logo: (['star', 'eye', 'crown', 'laundry', 'crown'] as const)[how], soon: r.pick(['Now showing', 'Friday', 'This summer', 'Held over']) };
  });
}

/** One advert, ready to be painted. Two with the same key are the same picture. */
export interface Ad {
  key: string; kind: 'product' | 'shop' | 'chain' | 'firm' | 'radio' | 'film' | 'vote' | 'notice' | 'let'; look: Pick<Look, 'board' | 'ink' | 'accent' | 'lettering' | 'caps' | 'logo' | 'frame'>;
  head: string; line: string; /** Small print: where to go, or who is asking. */ foot: string; /** The shop it is for. */ lot?: number; /** The candidate's own number, for their face. */ face?: number;
}
const plain = { lettering: 'block', caps: true, frame: 'bare' } as const;
export const productAd = (p: Product): Ad => ({ key: `p:${p.id}`, kind: 'product', look: p, head: p.name, line: p.slogan, foot: p.id === 'law' || p.id === 'loans' ? 'Call 555-0142' : p.what });
export const radioAd = (i: number): Ad => { const s = STATIONS[i]; return { key: `r:${i}`, kind: 'radio', look: { ...plain, ...s.look, logo: 'tower' }, head: s.dial, line: s.name, foot: s.look.slogan }; };
export const filmAd = (f: Film): Ad => ({ key: `f:${f.title}`, kind: 'film', look: { ...plain, ...f, lettering: 'slab' }, head: f.title, line: f.tag, foot: f.soon });
/** An advert for a shop that stands in this city, with its own sign's look and its real address. */
export function shopAd(city: City, l: Lot): Ad { const b = brandingOf(city, l); return { key: `${l.brand ? 'c' : 's'}:${l.id}`, kind: l.brand ? 'chain' : 'shop', look: b, head: l.name, line: b.slogan, foot: addressOf(city, l.id).text, lot: l.id }; }
export const firmAd = (name: string): Ad => { const k = firmLook(name); return { key: `o:${name}`, kind: 'firm', look: k, head: name, line: k.slogan, foot: '' }; };
export const letAd: Ad = { key: 'let', kind: 'let', look: { ...plain, board: 0xe8e4d8, ink: 0x202024, accent: 0xb83028, logo: 'tag' }, head: 'This space to let', line: 'Your name here', foot: 'Call 555-0199' };

/** Where something flat hangs: its lower left corner as seen from the front, one metre to its right, and out of its face. */
export interface Spot { x: number; y: number; z: number; rx: number; rz: number; nx: number; nz: number; w: number; h: number }
export interface Hung extends Spot { where: 'board' | 'poster' | 'bus'; ad: Ad; district: number; /** 0 is whole, 1 to 3 are torn differently. */ torn: number }
export type Scrawl = Spot & { /** How rough the block is, 0 to 1: paint there has had longer to fade. */ wear: number };
/** Whether a lot's far end wall is one of the big ones of the projects that writers have taken. The rest of the painted walls keep their mural (district.ts). */
export const paintedEnd = (city: City, l: Lot) => !!city.life && l.id % 14 === 3 && l.floors > 1 && !l.mark && !l.slant && !l.storage && !l.barn && !l.yard && kindOf(city, l) === 'projects';
export interface Ghost extends Spot { lines: [string, string, string]; /** How much is left of it, 0 to 1. */ left: number; ink: number; logo: Logo }
export interface Displays { hung: Hung[]; scrawls: Scrawl[]; ghosts: Ghost[]; /** End walls given over to big graffiti, as high as they can be painted. */ painted: Spot[] }

const OUT: Record<Facing, [number, number]> = { 0: [0, -1], 1: [0, 1], 2: [-1, 0], 3: [1, 0] };
const open = new WeakMap<City, Map<number, boolean>>();
/** Is there open space beside this building, rather than a neighbour? End 0 is on the left as seen from the street. */
export function openSide(city: City, l: Lot, end: 0 | 1): boolean {
  let known = open.get(city); if (!known) open.set(city, (known = new Map())); const key = l.id * 2 + end; let is = known.get(key);
  if (is === undefined) { const f = lotFrame(l); known.set(key, (is = [0.2, 0.8].every(k => { const [x, z] = f.at(end ? f.w + 3 : -3, f.d * k); return !city.lots.some(o => !o.grown && onLot(o, x, z)) && !city.wedges.some(w => w.poly.some(p => Math.hypot(p[0] - x, p[1] - z) < 7)); }))); }
  return is;
}
/** A place on a side wall: `s` metres from its left edge as seen from outside, and y up from the ground. */
export function onSide(l: Lot, end: 0 | 1, s: number, y: number, w: number, h: number): Spot {
  const f = lotFrame(l), out = 0.03, [x, z] = end ? f.at(f.w + out, s) : f.at(-out, f.d - s), k = end ? 1 : -1;
  return { x, y, z, rx: f.nx * k, rz: f.nz * k, nx: f.rx * k, nz: f.rz * k, w, h };
}
/** The highest thing standing against a side wall, so a sign painted above it can be seen. */
function against(city: City, l: Lot, end: 0 | 1) {
  const f = lotFrame(l), near = city.lots.filter(o => o !== l && !o.grown && Math.abs(o.x0 + o.x1 - l.x0 - l.x1) < 70 && Math.abs(o.z0 + o.z1 - l.z0 - l.z1) < 70); let top = 0;
  for (const k of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const out of [0.6, 2.4]) { const [x, z] = f.at(end ? f.w + out : -out, f.d * k); for (const o of near) if (onLot(o, x, z)) top = Math.max(top, o.mark || o.crown ? 99 : lotHeight(o) + (o.yard ? 3 : 0)); } return top;
}
const FOUNDERS = ['Aldous', 'Brannigan', 'Crowther', 'Dabrowski', 'Eberhart', 'Fennimore', 'Galbraith', 'Hollis', 'Ingersol', 'Jessup', 'Kessler', 'Lindqvist'], LOST = ['Harness & Feed', 'Buttons & Trimmings', 'Cold Storage', 'Stove Works', 'Hat Blocks', 'Coal & Ice', 'Rope & Twine', 'Lamp Oil', 'Cigar Boxes', 'Piano Movers'];
export const POSTER = { w: 0.86, h: 1.4 };
const shown = new WeakMap<City, Displays>();
/** Every advert, scrawl and old painted wall in the city. */
export function displaysOf(city: City): Displays {
  let all = shown.get(city); if (all) return all;
  const r = new Rng(city.seed ^ 0x2d51c7e9), products = productsOf(city), films = filmsOf(city), hung: Hung[] = [], scrawls: Scrawl[] = [], ghosts: Ghost[] = [];
  // Buildings that went up on a construction site are left out, so nothing already on a wall changes when one does.
  const lots = city.lots.filter(l => !l.grown);
  const shops = lots.filter(l => l.biz && l.biz !== 'home' && !l.brand && l.biz !== 'bank' && l.biz !== 'miner'), firms = [...new Set(lots.flatMap(l => corporationOf(city, l)?.name ?? []))];
  const branches = Object.keys(BRANDS).flatMap(id => { const l = lots.find(q => q.brand === id); return l ? [l] : []; });
  // Each kind of advert comes from a shuffled deck, so that none is seen twice before all have been.
  const deck = <T,>(from: readonly T[]) => { let left: T[] = []; return () => { if (!left.length) left = r.shuffle([...from]); return left.pop(); }; };
  const product = deck(products), film = deck(films), radio = deck(STATIONS.map((_, i) => i)), firm = deck(firms), chain = deck(branches);
  const near = (x: number, z: number) => { const by = shops.map(l => { const p = lotPoint(l, 0); return { l, d: Math.hypot(p.x - x, p.z - z) }; }).sort((a, b) => a.d - b.d).slice(1, 9); return by.length ? r.pick(by).l : undefined; };
  const choose = (kind: 'board' | 'poster' | 'bus', wealth: Wealth, x: number, z: number): Ad => {
    const how = r.weighted<Ad['kind']>(kind === 'poster' ? [['film', 5], ['radio', 4], ['shop', 3], ['product', 2]] : [['product', 6], ['shop', 4 - wealth], ['chain', 3], ['film', 2], ['radio', 1.6], ['firm', wealth * 1.2]]), again = productAd(product()!);
    switch (how) {
      case 'film': return filmAd(film()!); case 'radio': return radioAd(radio()!); case 'firm': { const n = firm(); return n ? firmAd(n) : again; }
      case 'chain': { const l = chain(); if (!l) return again; const k = chainLook(l.brand!); return { ...shopAd(city, l), key: `c:${l.brand}`, line: k.slogan, foot: '' }; }
      case 'shop': { const l = near(x, z); return l ? shopAd(city, l) : again; } default: return again;
    }
  };
  const districtAt = (block: number) => city.blocks[block].district, wealthAt = (d: number) => wealthOf(city.districts[d].kind);
  for (const b of city.billboards) { const [nx, nz] = OUT[b.face], d = districtAt(b.block); hung.push({ where: 'board', x: b.x - (nz * b.w) / 2 + nx * 0.02, y: b.y, z: b.z + (nx * b.w) / 2 + nz * 0.02, rx: nz, rz: -nx, nx, nz, w: b.w, h: b.h, ad: choose('board', wealthAt(d), b.x, b.z), district: d, torn: 0 }); }
  // The lit case at the end of a bus shelter.
  for (const p of city.props) if (p.kind === 'busstop') {
    const [nx, nz] = OUT[p.face ?? 0], d = city.districts.reduce((a, b) => ((b.x - p.x) ** 2 + (b.z - p.z) ** 2 < (a.x - p.x) ** 2 + (a.z - p.z) ** 2 ? b : a)).id, u = 0.61, v = -0.28;
    hung.push({ where: 'bus', x: p.x + nz * u + nx * v, y: CURB + 0.34, z: p.z - nx * u + nz * v, rx: nz, rz: -nx, nx, nz, w: 0.9, h: 1.77, ad: choose('bus', wealthAt(d), p.x, p.z), district: d, torn: 0 });
  }
  // Fly posters and tags on blank walls that face open ground, and old painted adverts on brick that shows over a lower neighbour.
  for (const l of lots) {
    if (l.mark || l.slant || l.yard || l.civic || l.former) continue;
    const kind = kindOf(city, l), wealth = wealthOf(kind), d = districtAt(l.block), f = lotFrame(l), rough = { downtown: 0.12, suburb: 0.08, rowhouse: 0.35, oldtown: 0.7, projects: 0.9, industrial: 0.8 }[kind], faded = facadeOf(city, l)[0] === 'brick' ? { downtown: 0.4, suburb: 0, rowhouse: 0.4, oldtown: 0.75, projects: 0.4, industrial: 0.75 }[kind] : 0;
    for (const end of [0, 1] as const) {
      if (city.type && kind === 'projects' && l.id % 7 === 3 && end) continue; // this one has a mural
      if (openSide(city, l, end)) {
        let s = r.range(0.8, 2.2); const stop = f.d - 0.8;
        if (r.chance(rough * 0.75) && s + POSTER.w * 2 < stop) {
          const [x, z] = [(l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2], one = choose('poster', wealth, x, z), two = choose('poster', wealth, x, z), n = Math.min(r.int(2, 5), Math.floor((stop - s) / (POSTER.w + 0.06)));
          for (let i = 0; i < n; i++) { hung.push({ where: 'poster', ...onSide(l, end, s, CURB + 0.85 + r.range(-0.05, 0.05), POSTER.w, POSTER.h), ad: i % 3 === 1 ? two : one, district: d, torn: r.chance(0.25 + rough * 0.45) ? r.int(1, 3) : 0 }); s += POSTER.w + r.range(0.03, 0.08); }
          s += r.range(0.4, 1.4);
        }
        while (s < stop - 2 && r.chance(rough * 0.6)) { const w = r.range(1.3, 2.3); if (s + w > stop) break; scrawls.push({ ...onSide(l, end, s, CURB + r.range(0.45, 1), w, w * 0.42), wear: rough }); r.next(); r.next(); s += w + r.range(0.4, 3); }
      } else if (r.chance(faded)) {
        const base = against(city, l, end) + 1, room = lotHeight(l) - 0.7 - base; if (room < 2.6 || f.d < 7) continue;
        const h = Math.min(room, 4.6), w = Math.min(f.d - 1.6, h * 1.6), [a, b2] = [r.pick(FOUNDERS), r.pick(FOUNDERS)], old = r.pick(products.filter(p => ['cola', 'beer', 'soap', 'sugar', 'paper'].includes(p.id)));
        // Some are for firms long gone, and some for things the city still buys.
        const [lines, logo]: [Ghost['lines'], Logo] = r.chance(0.45) ? [['Drink', old.name, `Since ${r.int(1904, 1938)}`].map((t, i) => (i || old.id === 'cola' || old.id === 'beer' ? t : 'Use')) as Ghost['lines'], old.logo] : [[`${a} & ${a === b2 ? 'Sons' : b2}`, r.pick(LOST), r.pick([`Est. ${r.int(1871, 1929)}`, 'Fireproof', 'Lowest prices', 'Rear entrance'])], r.pick(['star', 'cog', 'ship', 'crown'] as const)];
        ghosts.push({ ...onSide(l, end, (f.d - w) / 2, base + (room - h) / 2, w, h), lines, left: r.range(0.45, 0.8), ink: r.pick([0xe8e0cc, 0xe8d8a8, 0xd8e0dc]), logo });
      }
    }
  }
  const painted = lots.filter(l => paintedEnd(city, l)).map(l => onSide(l, 1, 0.8, CURB + 0.5, lotFrame(l).d - 1.6, Math.min(GROUND_FLOOR + (l.floors - 1) * FLOOR, 13) - 1.5));
  shown.set(city, (all = { hung, scrawls, ghosts, painted })); return all;
}
