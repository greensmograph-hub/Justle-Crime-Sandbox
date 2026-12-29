import type { BizKind, DistrictKind } from '../world/city';
import type { RoomKind } from '../world/interior';
import { STREETWEAR, STREETWEAR_WOMEN } from './streetwear';
import type { Look } from './peopleWear';

/**
 * Who wears what. A rack is a set of pieces to pick from; where somebody is, what they do there and the hour decide which
 * racks are open to them. Everybody in the city is a grown adult, and gangs are told apart by how they dress.
 */
export type District = DistrictKind; export type Trade = BizKind; export type Room = RoomKind;
export interface Scene { signature?: import('./signatureLooks').Signature; district?: District; /** Hour of the day. */ hour?: number; /** The business they work at or visit. */ trade?: Trade; room?: Room; /** What they came out to do, when it takes its own clothes. One of these is picked. */ dress?: readonly RackName[]; /** Out in the county, where the law is the sheriff's. */ county?: boolean }
type Pieces = { [K in keyof Look]?: Look[K] | readonly Look[K][] };
/** `f` and `m` replace pieces for women and men. `also` adds more, each with its odds. */
export interface Rack extends Pieces { f?: Pieces; m?: Pieces; also?: readonly (readonly [number, Pieces])[] }
export interface Dice { next(): number; pick<T>(a: readonly T[]): T; chance(p: number): boolean }
export type RackName = keyof typeof RACKS;
type Odds = readonly (readonly [keyof typeof RACKS, number])[];

const WHITE = 0xe8e4da, CREAM = 0xd8ceb4, BLACK = 0x1c1b1d, CHAR = 0x33333a, GREY = 0x6e7078, NAVY = 0x232f4a, OLIVE = 0x4a5136, KHAKI = 0xa08c62, TAN = 0xb4945e, BROWN = 0x4a3220, RUST = 0x9a4a26, RED = 0x9a2a28, WINE = 0x5c1f2c, GOLD = 0xd8a83c, SILVER = 0xc4c8d0, GREEN = 0x2f5a3c, TEAL = 0x2a6a6a, BLUE = 0x34548a, SKY = 0x8aa8c4, PINK = 0xc87a94, PURPLE = 0x5a3a7a, MUSTARD = 0xb88a2c, ORANGE = 0xe87a24;
const INDIGO = [0x2c3a55, 0x3c4f6e, 0x1f2430], FADED = [0x56687f, 0x6a7c94, 0x3c4f6e], DARKS = [BLACK, CHAR, 0x24262c, NAVY], EARTH = [OLIVE, KHAKI, BROWN, TAN, 0x5e574a, RUST], SUITS = [0x24262c, 0x2c3446, 0x3c3a38, 0x4a463e, 0x565a62], SHIRTS = [WHITE, 0xc4d0dc, 0xb8c8d8, 0xd8c8b0, 0xc4b4c8], SOFT = [CREAM, SKY, PINK, 0x9ab09a, 0xc4b4c8, WHITE], TIES = [WINE, NAVY, 0x2a5a4a, MUSTARD, 0x6a2a4a], KICKS = [WHITE, WHITE, BLACK, RED, BLUE, 0x8a8c90], TIMBS = [0xb08040, 0xb08040, 0x4a3220, BLACK], LEATHERS = [0x1c1816, 0x4a2c1a, 0x2a1a14];
const SHINE = [GOLD, SILVER, GOLD], none = { hat: 'none', shades: 0, neckwear: 'none', bag: 'none', print: 'plain', gloves: 0, mask: 0, mouth: 'none' } as const;

export const RACKS = {
  // ---------- everyday people
  casual: { top: ['tee', 'tee', 'long', 'hoodie', 'polo', 'sweater', 'jacket'], print: ['plain', 'plain', 'graphic', 'stripes'], topColor: [...EARTH, ...DARKS, GREY, WINE, BLUE, WHITE], trim: [WHITE, CREAM, BLACK, MUSTARD], under: [WHITE, GREY, BLACK], bottom: ['jeans', 'jeans', 'chinos', 'cargo'], bottomColor: [...INDIGO, ...FADED], shoe: ['sneaker', 'sneaker', 'boot', 'hightop'], shoes: KICKS, f: { top: ['tee', 'long', 'blouse', 'sweater', 'denim', 'hoodie', 'tank'], bottom: ['jeans', 'leggings', 'jeans', 'skirt', 'flares'] }, also: [[0.14, { hat: ['cap', 'cap', 'beanie', 'trucker'], hatColor: [...DARKS, RED, KHAKI] }], [0.16, { bag: ['backpack', 'sling', 'tote'], bagColor: [...DARKS, OLIVE, TAN] }], [0.08, { shades: [1, 2, 4, 5] }]] },
  bluecollar: { top: ['flannel', 'tee', 'denim', 'long', 'hoodie', 'shirt'], print: ['plaid', 'plain', 'plain', 'plain', 'plain'], topColor: [RED, OLIVE, BLUE, BROWN, CHAR, RUST, GREY], trim: [BLACK, CREAM, NAVY], under: [WHITE, GREY, BLACK], bottom: ['jeans', 'work', 'cargo'], bottomColor: [...FADED, KHAKI, BROWN, 0x4a4038], shoe: ['boot', 'boot', 'sneaker'], shoes: TIMBS, f: { bottom: ['jeans', 'jeans', 'leggings'] }, also: [[0.35, { hat: ['trucker', 'cap', 'beanie', 'flatcap'], hatColor: [...EARTH, NAVY, RED] }]] },
  office: { top: ['suit', 'suit', 'shirt', 'shirt', 'blazer', 'waistcoat', 'sweater'], print: ['plain', 'plain', 'pinstripe'], topColor: SUITS, under: SHIRTS, trim: SHIRTS, bottom: 'slacks', bottomColor: SUITS, shoe: ['dress', 'loafer'], shoes: LEATHERS, neckwear: ['tie', 'tie', 'none', 'lanyard'], neckColor: TIES, f: { top: ['blazer', 'suit', 'blouse', 'blouse', 'turtle', 'shirt'], bottom: ['skirt', 'slacks', 'slacks', 'skirt'], shoe: ['pump', 'pump', 'loafer'], neckwear: ['none', 'pearls', 'lanyard', 'pendant'], neckColor: [SILVER, GOLD, WHITE, NAVY] }, also: [[0.25, { shades: [2, 5] }], [0.4, { watch: SHINE }], [0.3, { bag: ['sling', 'tote'], bagColor: LEATHERS }]] },
  shirtsleeves: { top: 'shirt', print: ['plain', 'plain', 'stripes', 'check'], topColor: SHIRTS, trim: [SKY, WHITE, PINK], bottom: ['slacks', 'chinos'], bottomColor: [...SUITS, KHAKI], shoe: ['dress', 'loafer'], shoes: LEATHERS, neckwear: ['tie', 'lanyard', 'lanyard', 'none'], neckColor: TIES, f: { top: ['blouse', 'shirt', 'sweater', 'turtle'], topColor: [...SHIRTS, WINE, TEAL], bottom: ['skirt', 'slacks'], shoe: ['pump', 'loafer'], neckwear: ['lanyard', 'none', 'pendant'] }, also: [[0.35, { shades: 2 }]] },
  executive: { top: ['suit', 'suit', 'coat'], print: ['pinstripe', 'plain', 'plain'], topColor: [0x1a1c22, 0x22283a, 0x3a3c42, TAN], under: [WHITE, 0xc4d0dc], bottom: 'slacks', bottomColor: [0x1a1c22, 0x22283a, 0x3a3c42], shoe: 'dress', shoes: LEATHERS, neckwear: 'tie', neckColor: TIES, watch: SHINE, f: { top: ['suit', 'blazer', 'coat'], topColor: [0x1a1c22, WHITE, WINE, TAN], shoe: ['pump', 'heelboot'], bottom: ['skirt', 'slacks'], neckwear: ['pearls', 'pendant', 'none'], neckColor: [WHITE, GOLD] } },
  moneyed: { top: ['coat', 'blazer', 'turtle', 'peacoat', 'polo', 'sweater'], topColor: [TAN, CREAM, BLACK, NAVY, WINE, 0x7a7468], under: [CREAM, BLACK, WHITE], bottom: ['slacks', 'chinos'], bottomColor: [CREAM, CHAR, NAVY, 0x7a7468], shoe: ['loafer', 'dress'], shoes: LEATHERS, watch: GOLD, neckwear: ['scarf', 'none', 'none'], neckColor: [CREAM, WINE, GREY], f: { top: ['coat', 'fur', 'blouse', 'turtle', 'blazer'], topColor: [TAN, CREAM, BLACK, 0x6a4a30, WINE, WHITE], bottom: ['skirt', 'slacks', 'leathers'], shoe: ['pump', 'heelboot'], shoes: [BLACK, 0x6a1f2a, TAN], neckwear: ['pearls', 'pendant', 'scarf'], neckColor: [WHITE, GOLD, WINE], bag: ['sling', 'tote', 'none'], bagColor: [BLACK, 0x8a5a34, WINE] }, also: [[0.35, { shades: [4, 1, 3] }], [0.12, { hat: ['fedora', 'beret'], hatColor: [CHAR, TAN, WINE] }]] },
  tourist: { top: ['camp', 'tee', 'polo', 'windbreaker'], print: ['floral', 'graphic', 'plain', 'plain'], topColor: [TEAL, WHITE, SKY, ORANGE, RED], trim: [WHITE, MUSTARD, PINK], under: [WHITE], bottom: ['shorts', 'chinos', 'shorts'], bottomColor: [KHAKI, CREAM, OLIVE], shoe: ['sandal', 'sneaker'], shoes: [BROWN, WHITE], hat: ['bucket', 'visor', 'sunhat', 'cap', 'none'], hatColor: [CREAM, KHAKI, WHITE], bag: ['fanny', 'backpack', 'sling'], bagColor: [RED, BLUE, BLACK], shades: [0, 1, 4] },
  artist: { top: ['flannel', 'long', 'denim', 'turtle', 'camp', 'dungarees', 'waistcoat'], print: ['plain', 'stripes', 'plaid', 'paisley'], topColor: [MUSTARD, WINE, TEAL, BLACK, RUST, OLIVE], trim: [CREAM, BLACK, WHITE], under: [CREAM, BLACK, WHITE], bottom: ['jeans', 'chinos', 'work'], bottomColor: [...INDIGO, OLIVE, RUST, BLACK], shoe: ['boot', 'hightop', 'loafer'], shoes: [BROWN, BLACK, WINE, WHITE], hat: ['beret', 'beanie', 'watchcap', 'none', 'none'], hatColor: [WINE, BLACK, MUSTARD, OLIVE], shades: [0, 5, 2, 5], neckwear: ['none', 'scarf', 'pendant'], neckColor: [RUST, CREAM, TEAL], ink: [0, 1, 1], bag: ['none', 'tote', 'sling'], bagColor: [CREAM, BROWN, BLACK], f: { bottom: ['longskirt', 'flares', 'dress', 'jeans'], bottomColor: [WINE, MUSTARD, TEAL, INDIGO[0]], legPrint: ['plain', 'floral', 'plain'], earrings: 2 } },
  oldworld: { top: ['waistcoat', 'sweater', 'shirt', 'blazer', 'braces'], print: ['plain', 'plain', 'plain'], topColor: [BROWN, OLIVE, GREY, WINE, 0x6a5a44], trim: [BROWN, BLACK], under: SHIRTS, bottom: ['slacks', 'chinos'], bottomColor: [BROWN, CHAR, KHAKI], shoe: ['dress', 'boot'], shoes: LEATHERS, hat: ['flatcap', 'flatcap', 'none', 'fedora'], hatColor: [BROWN, GREY, OLIVE], f: { top: ['blouse', 'sweater'], bottom: ['longskirt', 'skirt'], bottomColor: [WINE, BROWN, NAVY], legPrint: ['plain', 'floral'], hat: 'none', shoe: ['loafer', 'pump'] } },
  street: { top: ['hoodie', 'puffer', 'jersey', 'tee', 'track', 'bomber', 'varsity'], print: ['plain', 'graphic', 'number', 'panels', 'camo'], word: ['23', '07', '44', '11', '88', '32'], topColor: [...DARKS, RED, GREY, OLIVE, PURPLE, WHITE, MUSTARD], trim: [WHITE, BLACK, GOLD, RED], under: [WHITE, WHITE, BLACK], bottom: ['baggy', 'baggy', 'joggers', 'cargo'], bottomColor: [...INDIGO, BLACK, GREY, OLIVE], shoe: ['hightop', 'sneaker', 'boot'], shoes: [...KICKS, TIMBS[0]], f: { top: ['crop', 'hoodie', 'puffer', 'track', 'jersey', 'tee'], bottom: ['leggings', 'baggy', 'joggers', 'hotpants'], earrings: 2 }, also: [[0.4, { hat: ['cap', 'cap', 'durag', 'beanie', 'bucket', 'headphones'], hatColor: [BLACK, RED, WHITE, NAVY, PURPLE], turn: [0, 0, 0.12, 1] }], [0.3, { neckwear: ['chain', 'pendant', 'phones'], neckColor: SHINE }], [0.2, { bag: ['sling', 'backpack', 'fanny'], bagColor: [BLACK, RED, OLIVE] }], [0.25, { ink: [1, 5, 3] }]] },
  suburban: { top: ['polo', 'sweater', 'shirt', 'windbreaker', 'tee', 'puffer'], print: ['plain', 'plain', 'check', 'yoke', 'stripes'], topColor: [...SOFT, NAVY, GREEN, WINE], trim: [WHITE, NAVY, CREAM], under: [WHITE], bottom: ['chinos', 'chinos', 'jeans', 'shorts'], bottomColor: [KHAKI, CREAM, NAVY, FADED[0]], shoe: ['loafer', 'sneaker'], shoes: [BROWN, WHITE], watch: [0, SILVER, 0], f: { top: ['blouse', 'sweater', 'polo', 'tee', 'tank'], bottom: ['jeans', 'dress', 'leggings', 'skirt', 'chinos'], bottomColor: [FADED[1], SKY, KHAKI, PINK, NAVY], legPrint: ['plain', 'plain', 'floral'], neckwear: ['none', 'pendant', 'pearls'], neckColor: [SILVER, GOLD, WHITE] }, also: [[0.25, { hat: ['cap', 'visor', 'sunhat'], hatColor: [WHITE, NAVY, KHAKI] }], [0.2, { shades: [1, 4] }]] },
  jogger: { top: ['tank', 'tee', 'windbreaker', 'track'], print: ['plain', 'panels', 'yoke'], topColor: [ORANGE, 0x30b0a0, 0xd04a8a, BLACK, BLUE], trim: [WHITE, BLACK, 0xd8e040], under: [WHITE, BLACK], bottom: ['shorts', 'joggers', 'leggings'], bottomColor: [BLACK, CHAR, NAVY], shoe: 'sneaker', shoes: [ORANGE, WHITE, 0x40c0b0], hat: ['none', 'headband', 'cap', 'visor'], hatColor: [WHITE, BLACK, RED], watch: BLACK, f: { top: ['bra', 'tank', 'tee'], bottom: ['leggings', 'leggings', 'hotpants'] } },
  gym: { top: ['tank', 'tank', 'tee', 'cutoff', 'hoodie'], print: ['plain', 'graphic', 'plain'], topColor: [BLACK, GREY, RED, WHITE, 0x30b0a0], trim: [WHITE, RED, BLACK], under: [BLACK], bottom: ['shorts', 'joggers', 'shorts'], bottomColor: [BLACK, GREY, NAVY, RED], shoe: ['sneaker', 'hightop'], shoes: KICKS, gloves: [0, 0, BLACK], hat: ['none', 'none', 'headband', 'cap'], hatColor: [WHITE, RED, BLACK], turn: [0, 1], f: { top: ['bra', 'tank', 'bra'], topColor: [PURPLE, 0xd04a8a, BLACK, TEAL], bottom: 'leggings', bottomColor: [BLACK, PURPLE, CHAR, TEAL] }, also: [[0.3, { ink: 1 }], [0.2, { neckwear: 'phones', neckColor: [RED, WHITE] }]] },
  home: { top: ['tee', 'tank', 'hoodie', 'long', 'sweater'], print: ['plain', 'graphic', 'plain', 'stripes'], topColor: [GREY, WHITE, ...SOFT, NAVY], trim: [BLACK, WHITE], bottom: ['joggers', 'shorts', 'trackpants', 'jeans'], bottomColor: [GREY, CHAR, NAVY], shoe: ['sandal', 'sneaker', 'loafer'], shoes: [BROWN, GREY, WHITE], f: { bottom: ['joggers', 'leggings', 'shorts', 'dress'] } },
  nightout: { top: ['shirt', 'leather', 'camp', 'blazer', 'turtle', 'bomber'], print: ['plain', 'plain', 'leopard', 'paisley', 'floral', 'snake'], topColor: [BLACK, WINE, PURPLE, 0x2a5a8a, WHITE, CHAR], trim: [GOLD, BLACK, RED], under: [BLACK, WHITE, WINE], bottom: ['slacks', 'jeans', 'leathers'], bottomColor: [BLACK, 0x1f2430, CHAR], shoe: ['dress', 'cowboy', 'boot'], shoes: LEATHERS, neckwear: ['none', 'chain', 'pendant'], neckColor: SHINE, watch: [0, GOLD, SILVER], f: { top: ['tank', 'crop', 'blouse', 'leather', 'fur', 'tank'], topColor: [0xb02a4a, BLACK, GOLD, PURPLE, TEAL, SILVER], bottom: ['mini', 'dress', 'leathers', 'mini', 'leggings'], bottomColor: [BLACK, 0xb02a4a, SILVER, PURPLE], shoe: ['pump', 'heelboot', 'pump'], shoes: [BLACK, 0xb02a4a, SILVER], makeup: [0x6a3a8a, 0x2a4a6a, 0x3a3034], earrings: 2, neckwear: ['none', 'pendant', 'chain'], bag: ['none', 'sling'], bagColor: [BLACK, GOLD] } },
  raver: { top: ['tank', 'tee', 'camp', 'jersey'], print: ['tiedye', 'graphic', 'camo', 'check'], topColor: [0xd04a8a, 0x30b0a0, 0xd8e040, PURPLE], trim: [0xd8e040, WHITE, BLACK], under: [BLACK, 0x30d0e0], bottom: ['cargo', 'baggy', 'trackpants'], bottomColor: [BLACK, PURPLE, OLIVE], shoe: ['hightop', 'combat'], shoes: [WHITE, BLACK], hat: ['none', 'bucket', 'visor', 'none'], hatColor: [0xd8e040, 0xd04a8a], shades: [0, 6, 3], dye: [0, 0xd04a8a, 0x30a0d0, 0x40c060], f: { top: ['bra', 'crop'], bottom: ['mini', 'baggy', 'hotpants'], shoe: ['combat', 'heelboot'] } },
  punk: { top: ['leather', 'cutoff', 'tee'], print: ['patch', 'patch', 'graphic'], word: ['RIOT', 'NOISE', 'RATS'], topColor: [BLACK, BLACK, CHAR], trim: [WHITE, RED], under: [BLACK, RED, WHITE], bottom: ['jeans', 'leathers', 'jeans'], bottomColor: [BLACK, 0x1f2430], legPrint: ['plain', 'plaid', 'plain'], shoe: 'combat', shoes: [BLACK, 0x5a1a1a], ink: [3, 1, 7], dye: [0x40b050, 0xd03060, 0x3080d0, 0], earrings: [1, 2], neckwear: ['none', 'chain'], neckColor: SILVER, f: { bottom: ['mini', 'leathers', 'jeans'], makeup: BLACK } },
  drifter: { top: ['coat', 'hoodie', 'flannel', 'peacoat', 'puffer'], print: ['plain', 'plaid', 'plain'], topColor: [0x4a4640, 0x5a5440, OLIVE, BROWN], trim: [BROWN, CHAR], under: [GREY, 0x7a6a50], bottom: ['baggy', 'work', 'joggers'], bottomColor: [0x4a4038, CHAR, 0x5e574a], shoe: ['boot', 'sneaker'], shoes: [BROWN, CHAR], hat: ['beanie', 'watchcap', 'none', 'cap'], hatColor: [0x3a3c40, OLIVE, BROWN], neckwear: ['none', 'scarf'], neckColor: [0x6a5a44, GREY], gloves: [0, 0x4a4038] },
  // ---------- out doing something
  hooper: { top: ['jersey', 'jersey', 'tank', 'tee', 'cutoff'], print: ['number', 'panels', 'plain'], word: ['3', '13', '21', '40', '55'], topColor: [RED, BLUE, WHITE, BLACK, PURPLE], trim: [WHITE, MUSTARD, BLACK], bottom: 'shorts', bottomColor: [BLACK, RED, BLUE, GREY], shoe: ['hightop', 'hightop', 'sneaker'], shoes: [WHITE, BLACK, RED], hat: ['none', 'headband', 'durag', 'none'], hatColor: [WHITE, BLACK, RED], ink: [0, 0, 1] },
  yoga: { top: ['tank', 'tee'], topColor: [TEAL, PURPLE, GREY, WHITE, 0x9ab09a], bottom: ['joggers', 'shorts', 'leggings'], bottomColor: [CHAR, BLACK, TEAL], shoe: ['sneaker', 'sandal'], shoes: [WHITE, GREY], hat: ['none', 'none', 'headband'], hatColor: [WHITE, TEAL], f: { top: ['bra', 'tank', 'tee'], bottom: 'leggings', bottomColor: [BLACK, PURPLE, TEAL, WINE] } },
  angler: { top: ['vest', 'flannel', 'sweater', 'windbreaker'], print: ['plain', 'plaid', 'plain'], topColor: [OLIVE, KHAKI, 0x5a6a48, NAVY], trim: [BROWN, BLACK], under: [CREAM, GREY], bottom: ['cargo', 'work', 'jeans'], bottomColor: [KHAKI, OLIVE, FADED[0]], shoe: 'boot', shoes: [GREEN, BROWN], hat: ['bucket', 'cap', 'sunhat', 'watchcap'], hatColor: [KHAKI, OLIVE, NAVY], mouth: ['none', 'cigarette', 'none'] },
  vendor: { top: ['apron', 'apron', 'chef', 'camp'], print: ['plain', 'check', 'hoops'], topColor: [WHITE, RED, SKY, MUSTARD], trim: [RED, WHITE], under: [WHITE, 0x9a2a28, GREEN, CHAR], bottom: ['jeans', 'chinos'], bottomColor: [...INDIGO, CHAR], shoe: 'sneaker', shoes: [WHITE, BLACK], hat: ['cap', 'visor', 'bandana', 'flatcap'], hatColor: [WHITE, RED, MUSTARD] },
  griller: { top: 'apron', print: ['plain', 'plaid', 'floral', 'check'], topColor: [RED, BLUE, WHITE, MUSTARD], trim: [WHITE, BLACK], under: [BLACK, WINE, WHITE], bottom: ['shorts', 'jeans', 'chinos'], bottomColor: [KHAKI, FADED[1], OLIVE], shoe: ['sandal', 'sneaker'], shoes: [BROWN, WHITE], hat: ['cap', 'bucket', 'none', 'sunhat'], hatColor: [WHITE, KHAKI, RED], shades: [0, 1, 4] },
  muralist: { top: ['dungarees', 'hoodie', 'long', 'tee'], print: ['plain', 'tiedye', 'graphic'], topColor: [CREAM, CHAR, 0x3a2a4a, WHITE], trim: [ORANGE, TEAL, PINK], under: [WHITE, MUSTARD, BLACK], bottom: ['cargo', 'work'], bottomColor: [KHAKI, CREAM, CHAR], shoe: ['hightop', 'combat'], shoes: [WHITE, BLACK], hat: ['bandana', 'cap', 'beanie', 'beret'], hatColor: [RED, BLACK, MUSTARD], turn: [0, 1], gloves: [0, CHAR], dye: [0, 0x30a0d0, 0xd04a8a, 0] },
  sharp: { top: ['camp', 'waistcoat', 'leather', 'blazer'], print: ['hoops', 'paisley', 'plain'], topColor: [BLACK, WINE, MUSTARD, 0x2a5a8a], trim: [GOLD, WHITE], under: [WHITE, BLACK], bottom: ['slacks', 'jeans'], bottomColor: [BLACK, CHAR], shoe: ['dress', 'cowboy'], shoes: LEATHERS, hat: ['fedora', 'flatcap', 'cap', 'none'], hatColor: [BLACK, BROWN, WINE], shades: [1, 4, 3], neckwear: ['chain', 'none'], neckColor: SHINE, mouth: ['toothpick', 'none', 'cigarette'], watch: GOLD },
  preacher: { top: ['suit', 'coat'], print: 'plain', topColor: [BLACK, 0x3c3a38, BROWN, CREAM], under: [WHITE, BLACK], trim: [WHITE], bottom: 'slacks', bottomColor: [BLACK, CHAR], shoe: 'dress', shoes: LEATHERS, hat: ['none', 'fedora'], hatColor: [BLACK, BROWN], neckwear: ['tie', 'bowtie', 'pendant'], neckColor: [WINE, BLACK, SILVER] },
  marcher: { top: ['denim', 'hoodie', 'tee', 'flannel', 'cutoff', 'jacket'], print: ['patch', 'word', 'plain', 'plaid'], word: ['RENT', 'FAIR', 'NOW', 'STRIKE'], topColor: [RED, BLACK, OLIVE, BLUE, MUSTARD], trim: [WHITE, BLACK], under: [WHITE, BLACK, RED], bottom: ['jeans', 'cargo', 'work'], bottomColor: [...INDIGO, KHAKI], shoe: ['combat', 'sneaker', 'boot'], shoes: [BLACK, WHITE, BROWN], hat: ['none', 'beanie', 'beret', 'cap', 'none'], hatColor: [RED, BLACK], neckwear: ['none', 'bandana', 'none'], neckColor: [RED, BLACK], bag: ['none', 'backpack', 'sling'], bagColor: [OLIVE, BLACK] },
  // ---------- at work
  dock: { top: ['peacoat', 'sweater', 'vest', 'flannel', 'coverall', 'bomber'], print: ['plain', 'plain', 'plain', 'plaid'], topColor: [NAVY, 0x2c3a44, OLIVE, RUST, ORANGE], trim: [BLACK, CREAM], under: [GREY, CREAM, NAVY], bottom: ['work', 'jeans', 'cargo'], bottomColor: [0x4a4038, INDIGO[0], KHAKI], shoe: 'boot', shoes: TIMBS, hat: ['watchcap', 'hardhat', 'beanie', 'hardhat', 'trucker'], hatColor: [NAVY, MUSTARD, BLACK, WHITE, ORANGE], gloves: [TAN, TAN, 0, CHAR], also: [[0.3, { bag: 'toolbelt', bagColor: BROWN }], [0.25, { ink: 1 }]] },
  hivis: { top: 'vest', topColor: [ORANGE, 0xd8d030, ORANGE], under: [GREY, NAVY, WHITE, CHAR], print: 'tape', bottom: ['work', 'jeans', 'cargo'], bottomColor: [KHAKI, INDIGO[0], CHAR], shoe: 'boot', shoes: TIMBS, hat: 'hardhat', hatColor: [MUSTARD, WHITE, ORANGE, BLUE], gloves: [TAN, 0, CHAR], also: [[0.3, { bag: 'toolbelt', bagColor: BROWN }], [0.2, { shades: 2 }]] },
  mechanic: { top: ['coverall', 'coverall', 'shirt', 'dungarees', 'tee'], print: 'plain', topColor: [0x2c3f5e, 0x4a5a6a, 0x6a2a24, CHAR, GREY], under: [GREY, WHITE], trim: [WHITE], bottom: ['work', 'jeans'], bottomColor: [0x2c3a4a, 0x4a4038], shoe: 'boot', shoes: [BROWN, BLACK], hat: ['cap', 'none', 'bandana', 'beanie'], hatColor: [NAVY, RED, CHAR], turn: [0, 1], gloves: [0, CHAR, 0x5a5a5e], also: [[0.4, { bag: 'toolbelt', bagColor: [BROWN, BLACK] }], [0.35, { ink: [1, 5] }]] },
  hacker: { top: ['hoodie', 'tee', 'hoodie', 'flannel', 'bomber'], print: ['graphic', 'plain', 'word', 'plaid'], word: ['ROOT', 'NULL', 'EXIT', 'SUDO'], topColor: [BLACK, CHAR, OLIVE, PURPLE, NAVY], trim: [0x50d070, 0x30d0e0, WHITE, 0xd04a8a], under: [BLACK, GREY], bottom: ['cargo', 'jeans', 'joggers'], bottomColor: [BLACK, CHAR, INDIGO[2]], shoe: ['hightop', 'sneaker', 'sandal'], shoes: [BLACK, WHITE], hat: ['headphones', 'none', 'beanie', 'hood', 'headphones'], hatColor: [RED, 0x30d0e0, BLACK, WHITE], shades: [2, 5, 0, 6], dye: [0, 0, 0x30a0d0, PURPLE], neckwear: ['none', 'phones', 'lanyard'], neckColor: [CHAR, 0x50d070] },
  shopkeeper: { top: ['apron', 'shirt', 'polo', 'sweater', 'waistcoat', 'apron'], print: ['plain', 'plain', 'check', 'stripes'], topColor: [...SOFT, OLIVE, WINE], trim: [WHITE, NAVY], under: [0x2f4a3c, 0x6e2c2a, 0x2c3446, 0x8a7a5a, WHITE], bottom: ['jeans', 'chinos', 'slacks'], bottomColor: [...INDIGO, KHAKI, CHAR], shoe: ['sneaker', 'loafer'], shoes: [BLACK, WHITE, BROWN], shades: [0, 0, 2, 5] },
  grocer: { top: 'apron', print: ['plain', 'check'], topColor: [WHITE, SKY, RED], trim: [RED, NAVY], under: [0x2f5a3c, 0x2f4a3c, WINE], bottom: ['jeans', 'chinos'], bottomColor: [...INDIGO, KHAKI], shoe: 'sneaker', shoes: [WHITE, BLACK], hat: ['none', 'cap', 'flatcap'], hatColor: [GREEN, WINE] },
  gardener: { top: ['dungarees', 'flannel', 'apron'], print: ['plain', 'plaid', 'plain'], topColor: [OLIVE, CREAM, RUST], trim: [BROWN], under: [0x3a5a34, WHITE], bottom: ['work', 'jeans'], bottomColor: [0x4a5a6a, 0x5e574a], shoe: 'boot', shoes: [GREEN, BROWN], hat: ['sunhat', 'bucket', 'cap'], hatColor: [0xc8b070, KHAKI, GREEN], gloves: [TAN, GREEN] },
  bartender: { top: ['waistcoat', 'shirt', 'braces', 'tee'], topColor: [BLACK, WINE, CHAR], under: [WHITE, BLACK], trim: [BLACK, WINE], bottom: ['slacks', 'jeans'], bottomColor: [BLACK, CHAR], shoe: ['dress', 'boot'], shoes: [BLACK, BROWN], neckwear: ['bowtie', 'none', 'tie', 'none'], neckColor: [WINE, BLACK], ink: [0, 1, 1, 3], print: 'plain' },
  waiter: { top: ['waistcoat', 'apron', 'polo'], topColor: [BLACK, WHITE, 0x9ab0b8], under: [WHITE, BLACK, 0x9a2a28], trim: [WHITE], bottom: ['slacks', 'slacks', 'jeans'], bottomColor: [BLACK], shoe: 'sneaker', shoes: [BLACK, WHITE], print: 'plain', f: { bottom: ['skirt', 'slacks'] } },
  cook: { top: ['chef', 'chef', 'apron'], topColor: [WHITE, WHITE, CHAR], under: [WHITE], print: 'plain', bottom: 'slacks', legPrint: ['check', 'plain'], bottomColor: [CHAR], trim: [WHITE], shoe: 'loafer', shoes: [BLACK], hat: ['toque', 'bandana', 'none'], hatColor: [WHITE, RED] },
  barber: { top: ['shirt', 'waistcoat', 'camp', 'polo'], print: ['plain', 'hoops', 'paisley'], topColor: [WHITE, BLACK, 0x9a2a28, SKY], trim: [RED, BLUE, BLACK], under: [WHITE], bottom: ['slacks', 'jeans'], bottomColor: [BLACK, INDIGO[0]], shoe: ['dress', 'hightop'], shoes: [BLACK, BROWN, WHITE], bag: 'toolbelt', bagColor: BLACK, ink: [0, 1, 5] },
  tattooist: { top: ['tank', 'tee', 'cutoff'], print: ['plain', 'graphic', 'patch'], word: ['INK'], topColor: [BLACK, CHAR, WHITE], trim: [WHITE, RED], under: [BLACK], bottom: ['jeans', 'cargo'], bottomColor: [BLACK, INDIGO[2]], shoe: ['combat', 'boot', 'hightop'], shoes: [BLACK, WHITE], gloves: [BLACK, BLACK, 0x3a3a60], ink: [31, 23, 7, 15], earrings: [1, 2], dye: [0, 0, 0xd03060, 0x3080d0] },
  jeweler: { top: ['suit', 'waistcoat', 'blazer'], print: ['plain', 'pinstripe'], topColor: SUITS, under: [WHITE, WINE], trim: [WHITE], bottom: 'slacks', bottomColor: SUITS, shoe: 'dress', shoes: LEATHERS, neckwear: ['tie', 'bowtie'], neckColor: TIES, watch: GOLD, shades: [0, 2, 5], f: { bottom: ['skirt', 'slacks'], shoe: 'pump', neckwear: 'pearls', neckColor: WHITE } },
  pawnbroker: { top: ['camp', 'waistcoat', 'leather', 'shirt'], print: ['plain', 'hoops', 'paisley', 'stripes'], topColor: [BROWN, MUSTARD, WINE, BLACK], trim: [CREAM, GOLD], under: [WHITE, CREAM], bottom: 'slacks', bottomColor: [BROWN, CHAR], shoe: 'loafer', shoes: LEATHERS, neckwear: ['chain', 'rope', 'none'], neckColor: GOLD, watch: GOLD, shades: [0, 6, 2] },
  printer: { top: ['apron', 'shirt', 'tee'], print: 'plain', topColor: [WHITE, SKY, GREY], under: [CHAR, NAVY], trim: [WHITE], bottom: ['jeans', 'work'], bottomColor: [...INDIGO], shoe: 'sneaker', shoes: [BLACK, WHITE], hat: ['none', 'visor', 'cap'], hatColor: [GREEN, NAVY], shades: [0, 2, 0] },
  geek: { top: ['polo', 'tee', 'shirt', 'long'], print: ['plain', 'graphic', 'check', 'stripes'], topColor: [BLUE, BLACK, RED, MUSTARD, GREY], trim: [WHITE, 0xd8e040], under: [WHITE], bottom: ['jeans', 'chinos', 'cargo'], bottomColor: [...INDIGO, KHAKI, BLACK], shoe: 'sneaker', shoes: [WHITE, BLACK], shades: [2, 5, 0], neckwear: ['lanyard', 'none', 'phones'], neckColor: [BLUE, RED] },
  maintenance: { top: ['coverall', 'shirt', 'coverall'], print: 'plain', topColor: [0x3a5a6a, GREY, OLIVE, 0x5a5a4a], under: [WHITE, GREY], trim: [WHITE], bottom: 'work', bottomColor: [CHAR, 0x3a4a5a], shoe: 'boot', shoes: [BLACK, BROWN], hat: ['cap', 'none', 'cap'], hatColor: [NAVY, GREY], bag: 'toolbelt', bagColor: BROWN, gloves: [0, TAN] },
  laundress: { top: ['polo', 'apron', 'tee'], print: 'plain', topColor: [SKY, WHITE, PINK], under: [TEAL, SKY], trim: [WHITE], bottom: ['jeans', 'joggers'], bottomColor: [...FADED, GREY], shoe: 'sneaker', shoes: [WHITE], hat: ['none', 'headband', 'bandana'], hatColor: [RED, WHITE] },
  attendant: { top: ['shirt', 'windbreaker', 'polo'], print: ['plain', 'yoke', 'plain'], topColor: [RED, 0x2a6a4a, BLUE, MUSTARD], trim: [WHITE], under: [WHITE], bottom: ['chinos', 'jeans'], bottomColor: [CHAR, NAVY], shoe: 'sneaker', shoes: [BLACK], hat: ['cap', 'cap', 'visor'], hatColor: [RED, GREEN, NAVY], neckwear: ['none', 'lanyard'], neckColor: [RED] },
  politician: { top: 'suit', print: ['plain', 'pinstripe'], topColor: [0x22283a, 0x2c2c32, 0x3a3c42], under: [WHITE], bottom: 'slacks', bottomColor: [0x22283a, 0x2c2c32], shoe: 'dress', shoes: LEATHERS, neckwear: 'tie', neckColor: [RED, BLUE, 0x2a5a8a], watch: [0, SILVER], f: { topColor: [0x8a2430, 0x22408a, 0x2c2c32, CREAM], bottom: 'skirt', shoe: 'pump', neckwear: 'pearls', neckColor: WHITE } },
  dancer: { top: ['shirt', 'tank', 'jersey'], print: ['plain', 'snake', 'leopard'], topColor: [0xb02a4a, BLACK, GOLD, PURPLE, TEAL], trim: [GOLD, BLACK], bottom: ['slacks', 'leathers'], bottomColor: [BLACK, 0x3a2a50, 0x6a1f34], shoe: ['dress', 'boot'], shoes: [BLACK, WHITE], f: { top: ['bra', 'crop', 'tank', 'bra'], bottom: ['mini', 'leggings', 'hotpants', 'leathers'], shoe: 'heelboot', shoes: [BLACK, 0xb02a4a, SILVER], makeup: [0x6a3a8a, 0x2a4a6a, 0xb0803a], earrings: 2 } },
  // ---------- the player's own people
  crew: { top: ['leather', 'bomber', 'hoodie', 'denim', 'track', 'polo'], print: 'plain', topColor: [BLACK, 0x3a2a20, CHAR, NAVY, OLIVE], trim: [WHITE, GREY], under: [WHITE, BLACK, GREY], bottom: ['jeans', 'cargo', 'jeans'], bottomColor: [...INDIGO, BLACK], shoe: ['boot', 'sneaker', 'hightop'], shoes: [BLACK, WHITE, BROWN], also: [[0.3, { neckwear: 'chain', neckColor: SHINE }], [0.25, { ink: [1, 3] }], [0.3, { hat: ['cap', 'beanie'], hatColor: [BLACK, CHAR] }]] },
  /** Whoever minds a door for the player: black bomber, earpiece manners. */
  minder: { top: ['bomber', 'bomber', 'turtle', 'leather'], print: 'plain', topColor: [BLACK, 0x1e2024], trim: [CHAR], under: [BLACK, BLACK, WHITE], bottom: ['slacks', 'cargo', 'jeans'], bottomColor: [BLACK, 0x24262c], shoe: ['boot', 'combat'], shoes: BLACK, gloves: [0, BLACK], shades: [0, 1, 0, 4], neckwear: ['none', 'chain'], neckColor: SILVER, hat: ['none', 'none', 'beanie'], hatColor: BLACK },
  // ---------- the county airfield
  airdesk: { top: 'blazer', print: 'plain', topColor: 0x22345c, under: [WHITE, SKY], trim: [GOLD], bottom: 'slacks', bottomColor: 0x1c2440, shoe: 'dress', shoes: BLACK, neckwear: ['tie', 'lanyard'], neckColor: [GOLD, RED], f: { bottom: ['skirt', 'slacks'], shoe: 'pump', neckwear: ['bandana', 'lanyard'] } },
  airsecurity: { top: 'uniform', print: 'word', word: 'SECURITY', topColor: 0xe8e8e4, under: NAVY, trim: NAVY, bottom: 'slacks', bottomColor: 0x1c2440, shoe: 'boot', shoes: BLACK, hat: 'police', hatColor: 0x1c2440, neckwear: 'tie', neckColor: NAVY, bag: 'duty', bagColor: BLACK },
  airbags: { top: 'vest', print: 'tape', topColor: [0xd8d030], under: [NAVY, CHAR], trim: [SILVER], bottom: ['cargo', 'work'], bottomColor: [NAVY, CHAR], shoe: 'boot', shoes: [BROWN, BLACK], hat: ['cap', 'beanie'], hatColor: [NAVY, BLACK], gloves: [TAN, CHAR] },
  airground: { top: 'vest', print: 'tape', topColor: ORANGE, under: [NAVY, GREY], trim: [SILVER], bottom: ['work', 'cargo'], bottomColor: [NAVY, CHAR], shoe: 'boot', shoes: [BLACK], hat: 'headphones', hatColor: [0xd8d030, RED], gloves: [CHAR, TAN], shades: [0, 1] },
  airpilot: { top: 'shirt', print: 'plain', topColor: WHITE, trim: [NAVY], bottom: 'slacks', bottomColor: 0x141b2e, shoe: 'dress', shoes: BLACK, hat: 'captain', hatColor: 0x141b2e, neckwear: 'tie', neckColor: 0x141b2e, shades: [4, 0], watch: GOLD },
  // ---------- out in the county
  /** The motorcycle club: a leather or denim vest with their patch on it, jeans, boots, and a lot of hair and ink. The word on the back is the club's. */
  biker: { top: ['kutte', 'kutte', 'kutteshirt', 'kutteshirt', 'cutoff'], print: 'patch', word: 'MC', topColor: [0x1c1816, 0x1c1816, 0x141416, 0x3a2416, 0x2c3a55], trim: [WHITE, CREAM, 0xc83a2a, MUSTARD], under: [BLACK, CHAR, 0x6a2a24, WHITE, 0x56687f], bottom: ['jeans', 'jeans', 'jeans', 'leathers'], bottomColor: [...INDIGO, ...FADED, BLACK], shoe: ['boot', 'combat', 'cowboy'], shoes: [BLACK, BLACK, BROWN], hat: ['bandana', 'bandana', 'none', 'none', 'beanie'], hatColor: [BLACK, 0x7a2a24, NAVY, BLACK], neckwear: ['none', 'chain', 'bandana', 'none'], neckColor: [SILVER, 0x7a2a24, BLACK], gloves: [0, 0, BLACK, 0x3a2416], shades: [0, 0, 1, 4], ink: [1, 3, 5, 7, 11], mouth: ['none', 'none', 'cigarette', 'toothpick'], bag: 'none',
    m: { hairKind: ['long', 'shoulder', 'tail', 'mullet', 'buzz', 'bald', 'slick', 'short'], beard: [0.95, 0.85, 0.75, 0.9], beardKind: ['full', 'big', 'horseshoe', 'goatee', 'chops', 'mustache', 'full'] }, f: { bottom: ['jeans', 'leathers'], shoe: ['boot', 'heelboot', 'combat'], earrings: [1, 2] } },
  // ---------- crews who hold a corner
  corner: { top: ['puffer', 'tee', 'hoodie', 'bomber', 'jersey', 'denim', 'leather'], print: ['plain', 'plain', 'camo', 'number', 'plain'], word: ['01', '34', '8', '50'], topColor: [BLACK, WHITE, CHAR, OLIVE, 0x6a2a24, NAVY], trim: [WHITE, BLACK], under: [WHITE, WHITE, BLACK], bottom: ['baggy', 'baggy', 'cargo', 'joggers'], bottomColor: [...INDIGO, BLACK, GREY], shoe: ['boot', 'boot', 'hightop', 'sneaker'], shoes: [TIMBS[0], TIMBS[0], WHITE, BLACK], hat: ['durag', 'cap', 'beanie', 'none', 'hood', 'cap'], hatColor: [BLACK, BLACK, WHITE, NAVY], turn: [0, 0.12, 1, 0], neckwear: ['chain', 'rope', 'none', 'pendant'], neckColor: SHINE, bag: ['none', 'sling', 'fanny', 'none'], bagColor: BLACK, ink: [1, 3, 7, 0], mouth: ['none', 'toothpick', 'cigarette'] },
} satisfies Record<string, Rack>;

/** People in the street by day and by night, for each kind of district. */
const STREET: Record<District, [day: Odds, night: Odds]> = {
  downtown: [[['office', 6], ['shirtsleeves', 2], ['executive', 2], ['moneyed', 2], ['tourist', 2], ['casual', 3], ['jogger', 0.6], ['hacker', 0.5], ['drifter', 0.4]], [['nightout', 6], ['moneyed', 3], ['executive', 1], ['casual', 2], ['raver', 1], ['street', 1], ['drifter', 0.6]]],
  oldtown: [[['artist', 4], ['casual', 4], ['oldworld', 3], ['tourist', 2], ['shirtsleeves', 1], ['punk', 0.7], ['jogger', 0.5]], [['nightout', 4], ['artist', 3], ['punk', 1.5], ['raver', 1], ['casual', 2], ['oldworld', 1]]],
  projects: [[['street', 6], ['casual', 3], ['bluecollar', 2], ['home', 1.5], ['gym', 0.6], ['drifter', 1]], [['street', 7], ['nightout', 1.5], ['casual', 1.5], ['drifter', 1.2], ['raver', 0.5]]],
  industrial: [[['dock', 4], ['hivis', 3], ['mechanic', 2], ['bluecollar', 4], ['drifter', 1], ['casual', 1]], [['bluecollar', 3], ['dock', 2], ['raver', 2], ['punk', 1.5], ['drifter', 2], ['street', 1.5]]],
  rowhouse: [[['casual', 5], ['bluecollar', 4], ['oldworld', 2], ['home', 1.5], ['shirtsleeves', 1], ['jogger', 0.7]], [['casual', 4], ['bluecollar', 3], ['nightout', 2], ['street', 1.5], ['oldworld', 1]]],
  suburb: [[['suburban', 7], ['jogger', 2], ['casual', 2], ['shirtsleeves', 1.5], ['moneyed', 0.8], ['home', 1]], [['suburban', 4], ['casual', 3], ['nightout', 1.5], ['home', 1.5], ['moneyed', 1]]],
};
/** Behind the counter of each business. */
const KEEPERS: Partial<Record<Trade, Odds>> = {
  corner: [['grocer', 3], ['shopkeeper', 2]], garden: [['gardener', 1]], print: [['printer', 1]], bar: [['bartender', 1]], diner: [['waiter', 2], ['cook', 1]], laundry: [['laundress', 1]], pawn: [['pawnbroker', 1]], garage: [['mechanic', 1]], chop: [['mechanic', 3], ['punk', 1]], barber: [['barber', 1]], phones: [['geek', 2], ['attendant', 1]], video: [['geek', 3], ['punk', 1]], streetwear: [['street', 1]], jewelry: [['jeweler', 1]], miner: [['hacker', 1]], clicks: [['hacker', 1]], render: [['hacker', 2], ['artist', 1]],
  gas: [['attendant', 1]], liquor: [['shopkeeper', 2], ['bluecollar', 1]], gym: [['gym', 1]], tattoo: [['tattooist', 1]], records: [['punk', 1], ['artist', 2]], gallery: [['artist', 3], ['shopkeeper', 1]], cycles: [['mechanic', 2], ['shopkeeper', 1]], arcade: [['geek', 1], ['attendant', 1]], bank: [['jeweler', 1], ['shirtsleeves', 2]], checks: [['shirtsleeves', 1]],
};
/** Customers who dress for the place they are in. */
const GUESTS: Partial<Record<Trade, Odds>> = { bar: [['nightout', 3], ['casual', 2], ['bluecollar', 2]], gym: [['gym', 1]], arcade: [['geek', 1], ['street', 1], ['raver', 1]], records: [['artist', 1], ['punk', 1]], gallery: [['moneyed', 3], ['artist', 3], ['tourist', 2]], tattoo: [['punk', 2], ['street', 1]], streetwear: [['street', 1]], jewelry: [['moneyed', 1]] };
/** People at work, by the room they are in. */
const ROOMS: Partial<Record<Room, Odds>> = { executive: [['executive', 1]], office: [['office', 2], ['shirtsleeves', 4]], meeting: [['office', 3], ['executive', 1]], warehouse: [['hivis', 2], ['dock', 2], ['bluecollar', 2]], lockup: [['bluecollar', 1]], boiler: [['maintenance', 1]], electrical: [['maintenance', 1]], laundry: [['laundress', 1]], stock: [['bluecollar', 1], ['shopkeeper', 1]], kitchen: [['cook', 1]], turbine: [['hivis', 2], ['maintenance', 1]], millhall: [['mechanic', 1], ['bluecollar', 1]], markethall: [['grocer', 2], ['cook', 1]] };
/** Visitors who dress up for the place. */
const VISITORS: Partial<Record<Room, Odds>> = { auditorium: [['moneyed', 3], ['nightout', 2], ['artist', 1]], foyer: [['moneyed', 3], ['nightout', 2], ['tourist', 1]], gallery: [['artist', 3], ['tourist', 3], ['moneyed', 1]], capitolhall: [['office', 3], ['executive', 1], ['tourist', 2]], dome: [['tourist', 2], ['geek', 2], ['casual', 2]] };
export const isNight = (hour = 12) => hour >= 19 || hour < 5.5;
/** Which racks somebody dresses from. */
export function racksFor(kind: string, role: string, at: Scene): Odds {
  // Upstairs, a room says more than the shop on the ground floor does.
  const { room, district = 'rowhouse' } = at, trade = kind === 'clerk' || !room || ['shop', 'stock', 'club', 'kitchen', 'staff'].includes(room) ? at.trade : undefined, night = isNight(at.hour), street = STREET[district][+night];
  if (at.dress) return at.dress.map(k => [k, 1] as const);
  if (kind === 'clerk') return (trade && KEEPERS[trade]) ?? [['shopkeeper', 1]];
  if (kind === 'guard') return [['minder', 1]];
  switch (role) {
    case 'politician': return [['politician', 1]]; case 'dancer': return [['dancer', 1]]; case 'crew': return trade && KEEPERS[trade] ? [['crew', 1], ...KEEPERS[trade].map(([k, w]) => [k, w * 0.5] as const)] : [['crew', 1]]; case 'mugger': return [['drifter', 1], ['street', 2]];
    case 'staff': return room === 'club' ? [['bartender', 1]] : (trade && KEEPERS[trade]) ?? [['waiter', 1]];
    case 'worker': return (trade && trade !== 'bank' && KEEPERS[trade]) || (room && ROOMS[room]) || (district === 'industrial' ? ROOMS.warehouse! : ROOMS.office!);
    case 'guest': return room === 'club' ? [['nightout', 5], ['raver', 2], ['moneyed', 1]] : (trade && GUESTS[trade]) ?? (room && VISITORS[room]) ?? street;
    case 'resident': return room === 'penthouse' || room === 'executive' ? [['moneyed', 2], ['home', 1]] : room === 'loft' ? [['artist', 2], ['home', 2]] : room === 'lobby' || room === 'corridor' ? street : [['home', 4], ['casual', 2]];
  }
  return street;
}

// ---------- rival gangs
/**
 * Every gang has its colours, one thing all of them wear and two or three street outfits in those colours, each with
 * small differences from one member to the next. `mark` is the shared thing, `looks` the outfits (`f` swaps in the
 * pieces women wear) and `boss` is how the one at the top looks.
 */
export interface Outfit { sign: string; mark: Pieces; looks: readonly Rack[]; boss: Rack; hair?: Pieces }
export const GANGWEAR: Record<string, Outfit> = {
  Saltmen: {
    sign: 'navy and cream knitwear under navy watch caps', mark: { hat: 'watchcap', hatColor: NAVY },
    looks: [
      { top: 'crewneck', topColor: [CREAM, 0xc9bfa4, 0xe4e0d6], trim: NAVY, bottom: ['wideJeans', 'jeans'], bottomColor: [NAVY, INDIGO[0]], shoe: 'boot', shoes: [BROWN, 0x2a2018], f: { top: ['long', 'crewneck'], bottom: ['jeans', 'wideCargo'] } },
      { top: 'rugby', print: 'hoops', topColor: [NAVY, 0x1a2440], trim: [CREAM, 0xe4e0d6], bottom: ['wideJeans', 'work'], bottomColor: [NAVY, 0x3a3a38], shoe: 'boot', shoes: [BROWN, 0x2a2018], f: { top: 'widePolo', print: 'stripes', bottom: ['jeans', 'wideJeans'] } },
      { top: 'puffer', print: 'yoke', topColor: [NAVY, 0x24303c], trim: [CREAM, 0xc9bfa4], bottom: ['work', 'jeans'], bottomColor: [NAVY, 0x3a3a38, INDIGO[0]], shoe: 'boot', shoes: [BROWN, 0x2a2018], f: { bottom: 'jeans' } },
    ],
    boss: { hat: 'captain', hatColor: NAVY, trim: WHITE, top: ['peacoat', 'peacoat', 'coat'], topColor: [0x1a2434, 0x1c1c22], under: CREAM, neckwear: 'roll', neckColor: CREAM, bottom: 'slacks', bottomColor: [NAVY, BLACK], shoe: 'boot', shoes: BLACK, mouth: ['cigar', 'none'], gloves: [0, BLACK] }, hair: { beardKind: ['full', 'big', 'chops'], beard: [0.95, 0.8, 0.9] },
  },
  'Ninth Ward Kings': {
    sign: 'purple and gold number 9 jerseys and gold rope chains', mark: { neckwear: 'rope', neckColor: GOLD },
    looks: [
      { top: 'courtJersey', print: 'number', word: '9', topColor: [PURPLE, 0x4a2a70, 0x6a3a90], trim: [GOLD, 0xefbb57], bottom: ['wideJeans', 'baggy'], bottomColor: [BLACK, INDIGO[2], INDIGO[0]], shoe: 'hightop', shoes: [WHITE, BLACK], hat: ['durag', 'cap'], hatColor: [PURPLE, BLACK], turn: [0.14, 0.86, 1], watch: [GOLD, 0], f: { bottom: ['jeans', 'leggings', 'baggy'] } },
      { top: 'layeredJersey', print: 'number', word: '9', topColor: [PURPLE, 0x4a2a70, 0x6a3a90], trim: [GOLD, 0xefbb57], under: [WHITE, BLACK], bottom: ['wideJeans', 'baggy', 'shorts'], bottomColor: [BLACK, INDIGO[2], INDIGO[0]], shoe: 'hightop', shoes: [WHITE, BLACK], hat: ['headband', 'cap', 'none'], hatColor: [GOLD, PURPLE, BLACK], watch: [GOLD, 0], f: { bottom: ['jeans', 'leggings', 'mini'] } },
    ],
    boss: { top: 'fur', topColor: [0x5a3a22, WHITE, 0x2a2224], under: [BLACK, WHITE], hat: ['fedora', 'durag', 'cap'], hatColor: [WHITE, BLACK, PURPLE], neckwear: 'rope', neckColor: GOLD, bottom: 'slacks', bottomColor: [BLACK, WHITE], shoe: ['sneaker', 'loafer'], shoes: WHITE, watch: GOLD, shades: [4, 1, 6], earrings: 1, jewel: GOLD }, hair: { beardKind: ['chinstrap', 'goatee', 'full'], beard: [0.8, 0.5, 0.2] },
  },
  'Rook Street Crew': {
    sign: 'black and white under a white bucket hat worn sideways', mark: { hat: 'bucket', hatColor: [WHITE, CREAM], turn: 1 },
    looks: [
      { top: 'widePolo', print: 'stripes', topColor: [WHITE, 0xf1e8d3], trim: [BLACK, 0x26262b], bottom: ['wideJeans', 'baggy'], bottomColor: [BLACK, CHAR], shoe: ['hightop', 'sneaker'], shoes: [WHITE, BLACK], neckwear: ['chain', 'none'], neckColor: SILVER, f: { bottom: ['jeans', 'leggings'] } },
      { top: 'tallTee', topColor: [BLACK, 0x222226, CHAR], bottom: ['wideJeans', 'shorts', 'wideTrack'], bottomColor: [BLACK, CHAR, GREY], shoe: 'hightop', shoes: [WHITE, 0xd0d6dd], neckwear: 'chain', neckColor: SILVER, f: { top: 'crop', bottom: ['jeans', 'leggings', 'baggy'] } },
      { top: 'varsity', print: 'letter', word: 'ROOK', topColor: [BLACK, 0x22262c], trim: [WHITE, CREAM], under: [WHITE, BLACK], bottom: ['jeans', 'wideJeans'], bottomColor: [BLACK, CHAR], shoe: 'sneaker', shoes: [WHITE, BLACK] },
    ],
    boss: { top: ['coat', 'coat', 'blazer'], topColor: [TAN, CREAM], under: BLACK, neckwear: 'roll', print: 'plain', hat: 'bucket', hatColor: CREAM, turn: 1, trim: WHITE, bottom: 'slacks', bottomColor: BLACK, shoe: ['loafer', 'sneaker'], shoes: [BLACK, WHITE], watch: SILVER, shades: [3, 5], gloves: [0, BLACK] },
  },
  Vipers: {
    sign: 'green camouflage and green, with a green bandana at the neck', mark: { neckwear: 'bandana', neckColor: [0x2f7a34, 0x3f8a2c] },
    looks: [
      { top: 'fieldJacket', print: 'camo', topColor: [0x4a7a34, 0x3f6a2c, 0x567f3a], trim: [0x1f3a1c, 0x23281e], under: [BLACK, 0x23281e], bottom: ['wideCargo', 'cargo'], bottomColor: [BLACK, 0x2a3224], shoe: 'boot', shoes: [BLACK, 0x3a4a28], ink: [3, 1, 7], f: { bottom: ['wideCargo', 'jeans', 'leggings'] } },
      { top: 'boxTee', topColor: [0x2f7a34, 0x276a30, 0x3a8438], bottom: ['wideCargo', 'baggy'], bottomColor: [BLACK, 0x2a3224, OLIVE], shoe: 'boot', shoes: [BLACK, 0x3a4a28], ink: [3, 7, 11], f: { top: ['crop', 'tank'], bottom: ['wideCargo', 'leggings'] } },
    ],
    boss: { top: 'suit', print: 'snake', topColor: [0x4a6a30, 0x6a6a44], trim: [0x9aa858, 0x2a3a1c], under: [BLACK, WINE], neckwear: ['chain', 'pendant'], neckColor: GOLD, bottom: 'slacks', bottomColor: BLACK, shoe: 'cowboy', shoes: 0x3a4a28, shades: [4, 1, 6], watch: GOLD, ink: [2, 6], mouth: ['cigar', 'toothpick'] }, hair: { hairKind: ['slick', 'mullet', 'slick', 'buzz', 'tail'], beardKind: ['mustache', 'vandyke', 'horseshoe'], beard: [0.8, 0.6, 0.1] },
  },
  'Tallow Boys': {
    sign: 'brown and tan work layers under flat caps', mark: { hat: 'flatcap', hatColor: [0x4a4238, 0x5e4c34, 0x3a3a3c] },
    looks: [
      { top: 'denimJacket', topColor: [0x6a4a30, 0x5e4228, 0x7a5a3a], under: [0xd8ceb4, WHITE], bottom: ['work', 'wideJeans'], bottomColor: [0x3a3630, 0x4a4238], shoe: 'boot', shoes: [BROWN, 0x2a1a14], f: { top: 'denim', bottom: ['work', 'jeans', 'longskirt'] } },
      { top: 'crewneck', topColor: [0xb4945e, 0xa08458, 0xc4a46c], bottom: ['slacks', 'work'], bottomColor: [0x4a3220, 0x3a3630], shoe: ['boot', 'dress'], shoes: [BROWN, BLACK], f: { top: 'long', bottom: ['slacks', 'longskirt'] } },
    ],
    boss: { top: 'suit', print: 'pinstripe', topColor: [0x24242a, 0x2e2a28, 0x1f2636], under: [WHITE], neckwear: 'tie', neckColor: [WINE, 0xb0a070], hat: 'fedora', hatColor: [0x24242a, 0x4a4238], bottom: 'slacks', bottomColor: [0x24242a, 0x2e2a28], shoe: 'dress', shoes: BLACK, mouth: 'cigar', watch: GOLD }, hair: { hairKind: ['slick', 'fade', 'short', 'fade'], beardKind: ['mustache', 'soul', 'full'], beard: [0.7, 0.1, 0.3] },
  },
  'Night Shift': {
    sign: 'all black, with small round dark glasses at any hour', mark: { shades: 3 },
    looks: [
      { top: 'denimJacket', topColor: [BLACK, 0x1c1c22, 0x222226], under: [BLACK, 0x141416], trim: CHAR, bottom: ['wideJeans', 'jeans'], bottomColor: [BLACK, 0x141416], shoe: ['combat', 'boot'], shoes: BLACK, gloves: [BLACK, 0], f: { top: 'denim', bottom: ['jeans', 'leathers'] } },
      { top: 'puffer', topColor: [BLACK, 0x141416, 0x222226], trim: CHAR, bottom: ['wideCargo', 'wideJeans', 'wideTrack'], bottomColor: [BLACK, 0x141416, 0x222226], shoe: ['combat', 'boot'], shoes: BLACK, gloves: [BLACK, 0], hat: ['none', 'beanie'], hatColor: BLACK, f: { bottom: ['leggings', 'leathers', 'wideCargo'] } },
      { top: 'tallTee', topColor: [BLACK, 0x141416, 0x222226], bottom: ['wideCargo', 'wideJeans'], bottomColor: [BLACK, 0x1c1c22], shoe: 'combat', shoes: BLACK, gloves: BLACK, neckwear: 'none', f: { top: ['tank', 'crop'], bottom: ['leathers', 'mini'] } },
    ],
    boss: { top: 'duster', topColor: [0x141416, 0x3a1016], under: [BLACK, 0x4a1218], neckwear: ['roll', 'tie'], neckColor: [BLACK, 0x5a1218], bottom: 'leathers', bottomColor: BLACK, shoe: 'combat', shoes: BLACK, gloves: BLACK, shades: 3 }, hair: { hairKind: ['slick', 'bald', 'buzz', 'fade', 'slick'], beard: [0.1, 0.1, 0.5], beardKind: ['soul', 'goatee'] },
  },
  'Dockside Union': {
    sign: 'rust red work clothes under orange caps', mark: { hat: ['beanie', 'watchcap', 'trucker'], hatColor: [0xd8641e, 0xe07020] },
    looks: [
      { top: 'fieldJacket', print: 'plaid', topColor: [0xa02a24, 0x8a2420, 0x9a3a28], trim: [BLACK, 0x1c1416], under: [WHITE, GREY, CREAM], bottom: ['work', 'jeans'], bottomColor: [KHAKI, 0x4a4038, INDIGO[0]], shoe: 'boot', shoes: TIMBS, gloves: [TAN, 0], f: { top: 'flannel', bottom: ['jeans', 'work'] } },
      { top: 'puffer', print: 'yoke', topColor: [0x8a3a1c, 0x9a4a26, 0x7a2a20], trim: [0x2a1a14, BLACK], bottom: ['work', 'wideCargo'], bottomColor: [KHAKI, 0x4a4038, BROWN], shoe: 'boot', shoes: TIMBS, gloves: [TAN, 0x5a4a34], f: { bottom: ['jeans', 'wideCargo'] } },
    ],
    boss: { top: ['leather', 'coat'], topColor: [0x5a3a22, 0x4a3220], print: 'plain', under: [0xa02a24, WHITE], neckwear: 'fur', neckColor: CREAM, hat: ['hardhat', 'trucker'], hatColor: 0xd8641e, trim: WHITE, bottom: ['work', 'jeans'], bottomColor: [0x3a3630, INDIGO[2]], shoe: 'boot', shoes: TIMBS[0], mouth: 'cigar', watch: SILVER }, hair: { beardKind: ['full', 'mustache', 'horseshoe', 'big'], beard: [0.9, 0.85, 0.5] },
  },
  'Pale Horses': {
    sign: 'faded denim and pale cowboy hats, with their name on the back', mark: { hat: 'cowboy', hatColor: [0xd8ceb4, 0xe4e0d4, 0xc4b898] },
    looks: [
      { top: 'cutoff', print: 'patch', word: 'PALE', topColor: [0x8aa0b8, 0x98a8b8, 0x7a94ac], trim: 0xe8e4da, under: [BLACK, WHITE], bottom: 'jeans', bottomColor: [FADED[1], 0x8a98a8], shoe: 'cowboy', shoes: [0xb0a078, BROWN], ink: [1, 3, 7], f: { bottom: ['jeans', 'flares', 'hotpants'] } },
      { top: 'denimJacket', print: 'patch', word: 'PALE', topColor: [0x8aa0b8, 0x98a8b8, 0x7a94ac], trim: 0xe8e4da, under: [WHITE, 0xd8ceb4], bottom: ['jeans', 'wideJeans'], bottomColor: [FADED[1], 0x8a98a8, BLACK], shoe: 'cowboy', shoes: [0xb0a078, BROWN], neckwear: ['bolo', 'none'], neckColor: SILVER, f: { top: 'denim', bottom: ['jeans', 'flares', 'mini'] } },
    ],
    boss: { top: ['suit', 'suit', 'duster'], print: 'plain', topColor: [0xd8d2c2, 0xcac2ac], under: [BLACK, WHITE], neckwear: 'bolo', neckColor: SILVER, hat: 'cowboy', hatColor: 0xe8e4da, bottom: 'slacks', bottomColor: [0xd8d2c2, 0xcac2ac], shoe: 'cowboy', shoes: 0xd8d2c2, watch: SILVER, mouth: ['none', 'cigar'] }, hair: { hairKind: ['long', 'tail', 'mullet', 'short', 'bald'], beardKind: ['horseshoe', 'big', 'full', 'mustache'], beard: [0.9, 0.95, 0.8] },
  },
  /** A gang with a name from somewhere else. */
  Outfit: {
    sign: 'two-tone tracksuits and gold pendants', mark: { neckwear: 'pendant', neckColor: GOLD },
    looks: [{ top: 'windbreaker', print: 'panels', topColor: [WINE, 0x1f3a5a, BLACK, 0x2a4a3a], trim: [WHITE, CREAM, GOLD], bottom: 'wideTrack', bottomColor: [WINE, 0x1f3a5a, BLACK], shoe: ['sneaker', 'hightop'], shoes: [WHITE, BLACK], watch: [GOLD, 0] }],
    boss: { top: 'suit', print: 'pinstripe', topColor: [0x24242a], under: [WINE, BLACK], bottom: 'slacks', bottomColor: 0x24242a, shoe: 'loafer', shoes: BLACK, neckwear: 'chain', neckColor: GOLD, watch: GOLD, shades: [1, 4], mouth: 'cigar' },
  },
};
/** The names of the gangs in the city being played, by number from 1. Set when a game starts. */
let names: readonly string[] = [];
export const nameGangs = (list: readonly string[]) => { names = list; };
const ORDER = Object.keys(GANGWEAR).slice(0, 8);
export const wearOf = (gang: number): Outfit => GANGWEAR[names[gang - 1]] ?? (names.length ? GANGWEAR.Outfit : GANGWEAR[ORDER[(gang - 1) % ORDER.length]]);

// ---------- police and security
const DUTY = { shoe: 'boot', shoes: 0x121214, bag: 'duty', bagColor: 0x16161a, trim: 0xe8e4da } as const, POLICE = 0x2a3d63, DARK = 0x171d2e;
/** An officer is always in police navy with a badge, a duty belt and a cap or their peaked hat. Which shirt or jacket goes with it varies. */
export const COPS: readonly Rack[] = [
  { ...DUTY, top: 'uniform', topColor: POLICE, under: 0x14161c, neckwear: ['none', 'tie'], neckColor: 0x14161c, bottom: 'slacks', bottomColor: DARK, hat: 'police', hatColor: 0x141b2e },
  { ...DUTY, top: 'uniform', topColor: POLICE, under: 0x14161c, bottom: 'cargo', bottomColor: DARK, hat: 'police', hatColor: 0x141b2e, gloves: [0, 0x16161a] },
  { ...DUTY, top: 'bomber', print: 'word', word: 'POLICE', topColor: 0x1e2a48, under: POLICE, bottom: 'slacks', bottomColor: DARK, hat: 'police', hatColor: 0x141b2e },
  { ...DUTY, top: 'windbreaker', print: 'word', word: 'POLICE', topColor: 0x22315a, under: POLICE, bottom: 'cargo', bottomColor: DARK, hat: 'cap', hatColor: 0x141b2e },
];
export const SERGEANT: Rack = { ...DUTY, top: 'uniform', topColor: 0xdcdcd6, under: 0x14161c, neckwear: 'tie', neckColor: 0x14161c, bottom: 'slacks', bottomColor: DARK, hat: 'police', hatColor: 0x141b2e };
/** The county sheriff's people are in tan and brown, with a wide hat and a star, so nobody takes one for a city officer. */
const BEAT = { ...DUTY, top: 'deputy', shoes: 0x3a2416, bagColor: 0x4a2c1a, trim: 0x5a3c22, under: 0x4a3220, topColor: 0xc4a46c, bottom: 'slacks', bottomColor: 0x5a3e26, hat: 'cowboy' } as const;
export const DEPUTIES: readonly Rack[] = [
  { ...BEAT, neckwear: ['none', 'tie'], neckColor: 0x4a3220, hatColor: 0x8a6a42 },
  { ...BEAT, hatColor: 0x6a4a2c, gloves: [0, 0x3a2416] },
  { ...BEAT, topColor: 0xb8945c, neckwear: 'tie', neckColor: 0x4a3220, hatColor: 0x8a6a42, shoe: 'cowboy' },
];
export const SHERIFF: Rack = { ...BEAT, topColor: 0xd8c092, neckwear: 'tie', neckColor: 0x3a2416, hatColor: 0x3a2618, shoe: 'cowboy' };
export const AGENTS: readonly Rack[] = [
  { top: 'suit', topColor: [0x1e222a, 0x24282e], under: WHITE, neckwear: 'tie', neckColor: [0x22283a, 0x4a1c22], bottom: 'slacks', bottomColor: 0x1e222a, shoe: 'dress', shoes: 0x121214, shades: 1, bag: 'holster', bagColor: 0x16161a },
  { top: 'windbreaker', print: 'word', word: 'FEDS', topColor: 0x1a2440, trim: 0xe8c040, under: WHITE, neckwear: 'tie', neckColor: 0x22283a, bottom: ['slacks', 'chinos'], bottomColor: [0x2a2c32, KHAKI], shoe: 'boot', shoes: 0x121214, shades: 1, bag: 'duty', bagColor: 0x16161a },
];
/**
 * The city's detective, dressed like the lead of a nineties action film: a long coat or a leather jacket, a badge
 * on a chain and a holster. Plain clothes, and none of the uniform.
 */
export const GUMSHOES: readonly Rack[] = [
  { top: 'leather', topColor: [0x141416, 0x3a2418], under: [0x141416, WHITE], neckwear: ['chain', 'pendant'], neckColor: 0xe8c040, bottom: ['jeans', 'slacks'], bottomColor: [0x1e222a, 0x2c3a55], shoe: 'boot', shoes: 0x121214, shades: [1, 4, 0], bag: 'holster', bagColor: 0x2a1c13 },
  { top: 'duster', topColor: [0x8a7452, 0x2a2624, 0x3c2b24], under: [WHITE, 0xb0b8c0], neckwear: 'tie', neckColor: [0x4a1c22, 0x22283a], bottom: 'slacks', bottomColor: [0x2a2c32, 0x3c2b24], shoe: 'dress', shoes: 0x2a1c13, bag: 'holster', bagColor: 0x16161a },
  { top: 'blazer', topColor: [0x1c1e22, 0x4a3f33], under: [0x141416, 0x4a1c22], neckwear: 'chain', neckColor: 0xe8c040, bottom: ['jeans', 'slacks'], bottomColor: [0x1e222a, 0x141416], shoe: 'boot', shoes: 0x121214, shades: [0, 1], bag: 'holster', bagColor: 0x16161a },
];
/** Detectives out of uniform: street clothes, a badge on a cord and a holster. */
export const DETECTIVES: readonly Rack[] = [
  { top: 'bomber', topColor: [0x2a2420, 0x23281f, 0x1c1e22], under: [WHITE, 0x6a6e74], neckwear: 'lanyard', neckColor: 0xe8c040, bottom: 'jeans', bottomColor: [0x2c3a55, 0x1e222a], shoe: 'boot', shoes: 0x2a1c13, bag: 'holster', bagColor: 0x16161a },
  { top: 'blazer', topColor: [0x4a3f33, 0x34383f, 0x3c2b24], under: [WHITE, 0x22283a], neckwear: 'lanyard', neckColor: 0xe8c040, bottom: ['jeans', 'chinos'], bottomColor: [0x2c3a55, KHAKI], shoe: 'dress', shoes: 0x2a1c13, bag: 'holster', bagColor: 0x16161a },
  { top: 'shirt', topColor: [0x8fa4bd, 0x6a6e74, 0xb8b0a0], under: WHITE, neckwear: 'lanyard', neckColor: 0xe8c040, bottom: 'chinos', bottomColor: [KHAKI, 0x2a2c32], shoe: 'boot', shoes: 0x121214, shades: [0, 1], bag: 'holster', bagColor: 0x16161a },
];
/** Hired security: grey and black, with the word across the back. */
export const GUARDS: readonly Rack[] = [
  { ...DUTY, top: 'uniform', topColor: 0x6a6e74, under: 0x14161c, print: 'word', word: 'SECURITY', trim: 0x14161c, bottom: 'slacks', bottomColor: 0x1c1e22, hat: 'police', hatColor: 0x22262c, neckwear: ['tie', 'none'], neckColor: 0x14161c },
  { ...DUTY, top: 'bomber', topColor: 0x1c1e22, under: 0x6a6e74, print: 'word', word: 'SECURITY', trim: 0xe0d060, bottom: 'cargo', bottomColor: 0x1c1e22, hat: 'cap', hatColor: 0x22262c },
  { ...DUTY, top: 'polo', topColor: 0x24262c, under: 0x24262c, print: 'word', word: 'SECURITY', trim: 0xe0d060, bottom: 'cargo', bottomColor: 0x3a3c40, hat: 'cap', hatColor: 0x22262c, neckwear: 'lanyard', neckColor: 0xe0d060 },
];

/** Picks one piece from each hook. */
export function choose(rack: Rack | Pieces, female: boolean, d: Dice): Partial<Look> {
  const out: Record<string, unknown> = {}, take = (p: Pieces) => { for (const [k, v] of Object.entries(p)) if (k !== 'f' && k !== 'm' && k !== 'also') out[k] = Array.isArray(v) ? d.pick(v) : v; }, r = rack as Rack;
  take({ ...r, ...(female ? r.f : r.m) }); for (const [odds, p] of r.also ?? []) if (d.chance(odds)) take(p); return out as Partial<Look>;
}
/** Everyday clothes for somebody, before their hair and face are taken into account. */
export function clothes(kind: string, role: string, at: Scene, female: boolean, d: Dice): Partial<Look> {
  const odds = racksFor(kind, role, at); let t = d.next() * odds.reduce((n, q) => n + q[1], 0), pick = odds[0][0]; for (const [k, w] of odds) { if ((t -= w) <= 0) { pick = k; break; } }
  // Keep district and time weights, plus explicit dress and work assignments.
  if (kind === 'civ' && !role && !at.dress && (pick === 'street' || pick === 'casual')
      && d.chance(pick === 'street' ? .5 : .25)) return { ...d.pick(d.pick(female ? STREETWEAR_WOMEN : STREETWEAR)) };
  const c: Partial<Look> = { ...none, ...choose(RACKS[pick] as Rack, female, d) };
  // Darker clothes after dark in the rough parts of town, and something warmer.
  if (isNight(at.hour) && at.district !== 'downtown' && !at.dress && c.top === 'tank' && kind === 'civ' && d.chance(0.6)) c.top = 'hoodie';
  if (role === 'mugger') Object.assign(c, { top: 'hoodie', topColor: d.pick([0x24262c, 0x33333a, 0x3a3428]), print: 'plain', hat: d.pick(['hood', 'hood', 'beanie']), hatColor: 0x1c1b1d, mask: d.chance(0.6) ? d.pick([0x24262c, 0x5a1a1a]) : 0, gloves: 0x1c1b1d, bag: 'none' });
  return c;
}
/** What a gang member wears: an outfit of their gang's, and always the thing that gives them away. */
export function gangClothes(gang: number, boss: boolean, female: boolean, d: Dice): Partial<Look> { const o = wearOf(gang); return { ...none, ...choose(d.pick(o.looks), female, d), ...choose(o.hair ?? {}, female, d), ...choose(boss ? o.boss : o.mark, female, d) }; }
export const uniform = (racks: readonly Rack[], female: boolean, d: Dice): Partial<Look> => ({ ...none, ...choose(d.pick(racks), female, d) });
