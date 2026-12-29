/**
 * Everything a person can wear, and the shape of each piece. `peopleBody.ts` cuts the cloth to a body, `peopleShader.ts`
 * paints it, and `wardrobe.ts` decides who wears what.
 */
export type Shape = 'african' | 'asian' | 'heavy' | 'thin' | 'buff' | 'old' | 'shoulders' | 'vee' | 'belly' | 'hips' | 'thighs' | 'armsBig' | 'legsLong' | 'trunkLong' | 'bust';
export type Feature = 'noseWide' | 'noseLong' | 'noseHump' | 'jawWide' | 'chinOut' | 'square' | 'oval' | 'faceFat' | 'lips' | 'mouthWide' | 'brow' | 'cheeks' | 'smile'
  | 'eyeBig' | 'eyeApart' | 'eyeSlant' | 'eyeOpen' | 'eyeBag' | 'noseUp' | 'noseTip' | 'noseBridge' | 'noseBent' | 'crooked' | 'round' | 'long' | 'heart' | 'pear' | 'diamond' | 'tallHead' | 'forehead' | 'temples' | 'cheekFull' | 'cleft' | 'pointed' | 'underbite' | 'earBig' | 'earOut' | 'frown' | 'lines' | 'neckThick';

/** How cloth behaves and shines. */
export const MATERIALS = ['cotton', 'knit', 'leather', 'satin', 'puffer', 'denim', 'fur', 'wool'] as const;
export type Material = (typeof MATERIALS)[number];
export const PRINTS = ['plain', 'stripes', 'plaid', 'floral', 'camo', 'pinstripe', 'leopard', 'snake', 'graphic', 'number', 'word', 'check', 'yoke', 'panels', 'letter', 'paisley', 'hoops', 'tiedye', 'patch', 'tape'] as const;
export type Print = (typeof PRINTS)[number];
/** How the front of a garment opens: closed, with lapels, a little, straight down or wide. */
const OPEN = { closed: 0, lapels: 1, slit: 2, open: 3, wide: 4 } as const;
/** What closes it: nothing, buttons, a zip, three buttons at the neck, two rows of buttons, a slanted zip. */
const CLOSE = { none: 0, buttons: 1, zip: 2, placket: 3, double: 4, slant: 5 } as const;
const POCKETS = { none: 0, chest: 1, flaps: 2, pouch: 3, low: 4 } as const;

export interface Cut {
  /** Where the sleeve ends, 0 at the shoulder and 1 at the wrist. */ sleeve: number; ease: number; belly: number; /** Height where the garment hangs to. Above the waist means tucked in. */ hem: number; flare: number; /** Height of the neckline at the front. */ neck: number; collar: number;
  open?: keyof typeof OPEN; close?: keyof typeof CLOSE; mat?: Material; pockets?: keyof typeof POCKETS; /** Colour of the sleeves: the garment's, what is under it, or the trim. */ sleeves?: 'top' | 'under' | 'trim'; /** Ribbed cuffs and waist. */ rib?: boolean; /** A turned-down collar, in the garment's colour or that of the shirt under it. */ fold?: 'top' | 'under'; /** The neckline of what is worn under it, for a shirt and tie. */ shirt?: boolean;
}
const standard = {
  tee: { sleeve: 0.36, ease: 0.008, belly: 0.012, hem: 0.86, flare: 0.012, neck: 1.375, collar: 0 }, tank: { sleeve: -0.2, ease: 0.005, belly: 0.006, hem: 0.925, flare: 0.003, neck: 1.31, collar: 0 },
  shirt: { sleeve: 0.97, ease: 0.009, belly: 0.012, hem: 1.02, flare: 0, neck: 1.40, collar: 0.008, close: 'buttons', pockets: 'chest', fold: 'top' }, hoodie: { sleeve: 0.99, ease: 0.019, belly: 0.024, hem: 0.85, flare: 0.016, neck: 1.385, collar: 0.045, pockets: 'pouch', rib: true },
  jacket: { sleeve: 1, ease: 0.017, belly: 0.02, hem: 0.87, flare: 0.014, neck: 1.40, collar: 0.018, open: 'slit', close: 'zip', mat: 'satin' }, puffer: { sleeve: 0.99, ease: 0.036, belly: 0.040, hem: 0.86, flare: 0.026, neck: 1.42, collar: 0.03, close: 'zip', mat: 'puffer' },
  suit: { sleeve: 0.98, ease: 0.014, belly: 0.016, hem: 0.79, flare: 0.022, neck: 1.40, collar: 0.01, open: 'lapels', mat: 'wool', fold: 'under', shirt: true }, track: { sleeve: 0.99, ease: 0.014, belly: 0.018, hem: 0.88, flare: 0.01, neck: 1.41, collar: 0.012, close: 'zip', mat: 'satin', rib: true },
  uniform: { sleeve: 0.4, ease: 0.01, belly: 0.012, hem: 1.02, flare: 0, neck: 1.40, collar: 0.008, close: 'buttons', pockets: 'flaps', fold: 'top' }, vest: { sleeve: 0.97, ease: 0.016, belly: 0.02, hem: 0.88, flare: 0.012, neck: 1.40, collar: 0.006, open: 'open', sleeves: 'under', fold: 'under' },
  apron: { sleeve: 0.6, ease: 0.009, belly: 0.012, hem: 0.62, flare: 0.012, neck: 1.40, collar: 0.006 },
  polo: { sleeve: 0.38, ease: 0.008, belly: 0.012, hem: 0.88, flare: 0.01, neck: 1.385, collar: 0.006, close: 'placket', fold: 'top' }, long: { sleeve: 0.98, ease: 0.008, belly: 0.012, hem: 0.87, flare: 0.01, neck: 1.385, collar: 0 },
  sweater: { sleeve: 0.99, ease: 0.016, belly: 0.02, hem: 0.88, flare: 0.006, neck: 1.40, collar: 0.008, mat: 'knit', rib: true }, turtle: { sleeve: 0.99, ease: 0.012, belly: 0.016, hem: 0.89, flare: 0.006, neck: 1.43, collar: 0.012, mat: 'knit', rib: true },
  blazer: { sleeve: 0.98, ease: 0.014, belly: 0.016, hem: 0.80, flare: 0.022, neck: 1.40, collar: 0.01, open: 'lapels', mat: 'wool' }, waistcoat: { sleeve: 0.97, ease: 0.011, belly: 0.014, hem: 0.95, flare: 0.004, neck: 1.40, collar: 0.008, open: 'slit', close: 'buttons', mat: 'wool', sleeves: 'under', fold: 'under', shirt: true },
  coat: { sleeve: 1, ease: 0.022, belly: 0.026, hem: 0.52, flare: 0.05, neck: 1.41, collar: 0.02, open: 'lapels', mat: 'wool', pockets: 'low' }, leather: { sleeve: 1, ease: 0.017, belly: 0.02, hem: 0.90, flare: 0.012, neck: 1.40, collar: 0.018, open: 'open', close: 'slant', mat: 'leather', fold: 'top' },
  duster: { sleeve: 1, ease: 0.022, belly: 0.025, hem: 0.44, flare: 0.055, neck: 1.41, collar: 0.024, open: 'open', mat: 'leather', fold: 'top' }, bomber: { sleeve: 0.99, ease: 0.024, belly: 0.028, hem: 0.89, flare: 0.012, neck: 1.41, collar: 0.012, open: 'slit', close: 'zip', mat: 'satin', rib: true, pockets: 'low' },
  denim: { sleeve: 0.99, ease: 0.015, belly: 0.018, hem: 0.91, flare: 0.01, neck: 1.40, collar: 0.014, open: 'open', close: 'buttons', mat: 'denim', pockets: 'flaps', fold: 'top' }, varsity: { sleeve: 0.99, ease: 0.021, belly: 0.025, hem: 0.88, flare: 0.012, neck: 1.41, collar: 0.012, open: 'slit', close: 'buttons', mat: 'wool', sleeves: 'trim', rib: true },
  flannel: { sleeve: 0.97, ease: 0.013, belly: 0.017, hem: 0.84, flare: 0.016, neck: 1.40, collar: 0.01, open: 'wide', close: 'buttons', pockets: 'chest', fold: 'top' }, jersey: { sleeve: 0.06, ease: 0.017, belly: 0.024, hem: 0.80, flare: 0.024, neck: 1.33, collar: 0, mat: 'satin' },
  coverall: { sleeve: 0.97, ease: 0.017, belly: 0.021, hem: 1.02, flare: 0, neck: 1.39, collar: 0.012, close: 'zip', pockets: 'flaps', fold: 'top' }, scrubs: { sleeve: 0.4, ease: 0.013, belly: 0.017, hem: 0.85, flare: 0.012, neck: 1.35, collar: 0, pockets: 'chest' },
  crop: { sleeve: 0.24, ease: 0.004, belly: 0.004, hem: 1.02, flare: 0, neck: 1.36, collar: 0 }, bra: { sleeve: -0.2, ease: 0.002, belly: 0.002, hem: 1.02, flare: 0, neck: 1.31, collar: 0, mat: 'satin' },
  blouse: { sleeve: 0.72, ease: 0.011, belly: 0.013, hem: 1.02, flare: 0, neck: 1.355, collar: 0.006, mat: 'satin' }, cutoff: { sleeve: 0.04, ease: 0.016, belly: 0.02, hem: 0.90, flare: 0.01, neck: 1.40, collar: 0.012, open: 'open', close: 'buttons', mat: 'denim', pockets: 'flaps', fold: 'top' },
  camp: { sleeve: 0.42, ease: 0.014, belly: 0.019, hem: 0.85, flare: 0.02, neck: 1.365, collar: 0.01, open: 'slit', close: 'buttons', mat: 'satin', fold: 'top' }, fur: { sleeve: 0.99, ease: 0.040, belly: 0.044, hem: 0.62, flare: 0.05, neck: 1.42, collar: 0.05, open: 'open', mat: 'fur' },
  chef: { sleeve: 0.97, ease: 0.012, belly: 0.016, hem: 0.86, flare: 0.014, neck: 1.415, collar: 0.01, close: 'double' }, peacoat: { sleeve: 1, ease: 0.022, belly: 0.026, hem: 0.78, flare: 0.03, neck: 1.41, collar: 0.024, close: 'double', mat: 'wool', pockets: 'low', fold: 'top' },
  braces: { sleeve: 0.62, ease: 0.009, belly: 0.012, hem: 1.02, flare: 0, neck: 1.40, collar: 0.008, close: 'buttons', fold: 'top' }, dungarees: { sleeve: 0.6, ease: 0.01, belly: 0.014, hem: 1.02, flare: 0, neck: 1.375, collar: 0, mat: 'denim' },
  windbreaker: { sleeve: 0.99, ease: 0.019, belly: 0.023, hem: 0.86, flare: 0.014, neck: 1.42, collar: 0.018, open: 'slit', close: 'zip', mat: 'satin' },
  // A biker's leather vest, on bare arms or over a shirt, and a deputy's shirt, cut as a uniform but with a star on it.
  kutte: { sleeve: -0.1, ease: 0.016, belly: 0.02, hem: 0.90, flare: 0.01, neck: 1.40, collar: 0.012, open: 'open', close: 'slant', mat: 'leather', pockets: 'low', fold: 'top' },
  kutteshirt: { sleeve: 0.97, ease: 0.017, belly: 0.021, hem: 0.89, flare: 0.012, neck: 1.40, collar: 0.012, open: 'open', mat: 'leather', sleeves: 'under', fold: 'under' },
  deputy: { sleeve: 0.4, ease: 0.01, belly: 0.012, hem: 1.02, flare: 0, neck: 1.40, collar: 0.008, close: 'buttons', pockets: 'flaps', fold: 'top' },
} satisfies Record<string, Cut>;
// Append cuts to preserve the shader's existing garment numbers.
export const CUT = {
  ...standard,
  rugby: { ...standard.polo, sleeve: .99, ease: .019, belly: .026, hem: .81, flare: .024 },
  tallTee: { ...standard.tee, sleeve: .48, ease: .021, belly: .028, hem: .755, flare: .033 },
  boxTee: { ...standard.long, sleeve: .4, ease: .014, belly: .022, hem: .815, flare: .025 },
  widePolo: { ...standard.camp, sleeve: .475, open: 'closed', ease: .02, hem: .805, flare: .027, close: 'placket' },
  fieldJacket: { ...standard.flannel, ease: .023, hem: .8, pockets: 'flaps' },
  denimJacket: { ...standard.denim, ease: .023, hem: .84, flare: .023 },
  looseHoodie: { ...standard.hoodie, ease: .026, belly: .03, hem: .815 },
  crewneck: { ...standard.sweater, ease: .026, belly: .033, hem: .82 },
  layeredJersey: { ...standard.jersey, sleeve: .42, neck: 1.4, sleeves: 'under' },
  courtJersey: { ...standard.jersey, neck: 1.37, sleeve: .017, hem: .77, flare: .03 },
} satisfies Record<string, Cut>;
export type Top = keyof typeof CUT;
export const TOPS = Object.keys(CUT) as Top[];

/** Ease at the hip, knee and ankle, where the leg ends, and what it is made of. */
const trousers = {
  jeans: [0.006, 0.02, 0.028, 0.07, 'denim'], baggy: [0.012, 0.03, 0.042, 0.055, 'denim'], slacks: [0.008, 0.023, 0.032, 0.065, 'wool'], shorts: [0.01, 0.035, 0.03, 0.53, 'cotton'], skirt: [0.004, 0, 0, 0.93, 'wool'], dress: [0.004, 0, 0, 0.93, 'cotton'], leggings: [0.002, 0.002, 0.002, 0.05, 'satin'],
  chinos: [0.007, 0.019, 0.024, 0.07, 'cotton'], cargo: [0.012, 0.028, 0.03, 0.06, 'cotton'], joggers: [0.011, 0.024, 0.008, 0.085, 'cotton'], trackpants: [0.01, 0.022, 0.026, 0.065, 'satin'], leathers: [0.004, 0.007, 0.012, 0.075, 'leather'], hotpants: [0.005, 0.01, 0.01, 0.74, 'denim'], mini: [0.004, 0, 0, 0.93, 'satin'], longskirt: [0.004, 0, 0, 0.93, 'cotton'], flares: [0.005, 0.01, 0.045, 0.05, 'denim'], work: [0.011, 0.026, 0.032, 0.06, 'cotton'],
} satisfies Record<string, [number, number, number, number, Material]>;
export const LEG = {
  ...trousers,
  wideJeans: [.014, .034, .032, .086, 'denim'],
  wideCargo: trousers.cargo,
  wideTrack: trousers.trackpants,
} satisfies Record<string, [number, number, number, number, Material]>;
export type Bottom = keyof typeof LEG;
/** How far trousers stand from the bone at the knee and at the opening, in metres on a man. What is not here fits the leg. */
export const WIDTH: Partial<Record<Bottom, [number, number]>> = {
  wideJeans: [.116, .093], wideCargo: [.11, .089], wideTrack: [.104, .081],
  jeans: [0.086, 0.080], baggy: [0.112, 0.112], slacks: [0.086, 0.078], chinos: [0.086, 0.078], cargo: [0.100, 0.092], work: [0.096, 0.092], trackpants: [0.096, 0.088], joggers: [0.098, 0.062], flares: [0.080, 0.118], leathers: [0.076, 0.070], shorts: [0.118, 0.118],
};
/** How a top hangs: 1 falls straight from the chest and shoulder blades, 0 follows the body. */
export const FALL: Partial<Record<Top, number>> = { tank: 0.35, bra: 0, crop: 0, turtle: 0.6, waistcoat: 0.55, blouse: 0.7, suit: 0.8, blazer: 0.8 };
/** Whether the sleeves of a top end in a ring of their own. Tight ones and rolled ones do not. */
export const sleeveEnds = (t: Top) => (FALL[t] ?? 1) > 0 && (CUT[t].sleeve > 0.9 || CUT[t].sleeve > 0.15 && CUT[t].sleeve < 0.5);
export const BOTTOMS = Object.keys(LEG) as Bottom[];
/** Bottoms that hang as one tube, and where each ends. */
export const SKIRT: Partial<Record<Bottom, number>> = { skirt: 0.5, dress: 0.54, mini: 0.68, longskirt: 0.28 };

/** Shoes: how far the leather goes up the leg, and how thick they are. */
export const SHOE = { sneaker: [0, 0.004], dress: [0, 0.001], boot: [0.19, 0.009], hightop: [0.15, 0.006], pump: [0, -0.001], sandal: [0, 0], cowboy: [0.27, 0.004], combat: [0.25, 0.008], loafer: [0, 0.001], heelboot: [0.40, 0.002] } satisfies Record<string, [number, number]>;
export type Shoe = keyof typeof SHOE;
export const SHOES = Object.keys(SHOE) as Shoe[];

/** Hair: how thick it is on top and at the sides, how far it falls, and the shape built on the crown. */
export const HAIR = {
  bald: { top: 0, side: 0, drop: 0 }, buzz: { top: 0.004, side: 0.002, drop: 0 }, short: { top: 0.022, side: 0.009, drop: 0 }, slick: { top: 0.016, side: 0.012, drop: 0 }, afro: { top: 0.02, side: 0.014, drop: 0, crown: 'afro' }, bob: { top: 0.02, side: 0.016, drop: 0.2 }, long: { top: 0.02, side: 0.015, drop: 0.36 }, tail: { top: 0.01, side: 0.007, drop: 0.3 }, bun: { top: 0.01, side: 0.007, drop: 0.07 }, braids: { top: 0.013, side: 0.011, drop: 0.32 },
  fade: { top: 0.012, side: 0.001, drop: 0 }, flattop: { top: 0.012, side: 0.002, drop: 0, crown: 'flat' }, mohawk: { top: 0.004, side: 0.001, drop: 0, crown: 'fin' }, pomp: { top: 0.014, side: 0.006, drop: 0, crown: 'pomp' }, quiff: { top: 0.012, side: 0.003, drop: 0, crown: 'quiff' }, curls: { top: 0.016, side: 0.012, drop: 0, crown: 'curls' }, spikes: { top: 0.012, side: 0.005, drop: 0, crown: 'spikes' },
  cornrows: { top: 0.007, side: 0.005, drop: 0.13 }, dreads: { top: 0.017, side: 0.014, drop: 0.24 }, mullet: { top: 0.02, side: 0.006, drop: 0.21 }, waves: { top: 0.022, side: 0.018, drop: 0.30 }, receding: { top: 0.009, side: 0.008, drop: 0 }, crownless: { top: 0.001, side: 0.009, drop: 0 }, topknot: { top: 0.008, side: 0.002, drop: 0, crown: 'knot' }, pixie: { top: 0.02, side: 0.012, drop: 0, crown: 'fringe' }, fringe: { top: 0.02, side: 0.015, drop: 0.25, crown: 'fringe' }, puffs: { top: 0.01, side: 0.007, drop: 0, crown: 'puff' }, shoulder: { top: 0.022, side: 0.016, drop: 0.27 },
} satisfies Record<string, { top: number; side: number; drop: number; crown?: Crown }>;
export type Crown = 'afro' | 'flat' | 'fin' | 'pomp' | 'quiff' | 'curls' | 'spikes' | 'knot' | 'fringe' | 'puff';
export type Hair = keyof typeof HAIR;
export const HAIRS = Object.keys(HAIR) as Hair[];

/** Hats. `over`: covers the top of the head, so hair there is pressed flat. `made`: built as a shape of its own. `peak`: has one, and how far it reaches. */
export const HAT = {
  none: {}, cap: { over: true, peak: 0.068 }, beanie: { over: true }, police: { over: true, peak: 0.042 }, bandana: {}, fedora: { over: true, made: true }, cowboy: { over: true, made: true }, bucket: { over: true, made: true }, hardhat: { over: true, made: true, peak: 0.036 }, beret: { over: true, made: true }, flatcap: { over: true, made: true, peak: 0.034 }, toque: { over: true, made: true }, visor: { peak: 0.066 }, durag: { over: true }, headband: {}, captain: { over: true, peak: 0.04 }, trucker: { over: true, peak: 0.07 }, hood: { over: true, made: true }, headphones: { made: true }, sunhat: { over: true, made: true }, watchcap: { over: true, made: true },
  helmet: { over: true, made: true },
} satisfies Record<string, { over?: boolean; made?: boolean; peak?: number }>;
export type Hat = keyof typeof HAT;
export const HATS = Object.keys(HAT) as Hat[];

export const BEARDS = ['full', 'goatee', 'mustache', 'chinstrap', 'horseshoe', 'soul', 'chops', 'vandyke', 'big'] as const;
export type Beard = (typeof BEARDS)[number];
export const NECKWEAR = ['none', 'tie', 'bowtie', 'bolo', 'lanyard', 'chain', 'rope', 'pendant', 'bandana', 'scarf', 'fur', 'phones', 'roll', 'hood', 'pearls'] as const;
export type Neckwear = (typeof NECKWEAR)[number];
export const BAGS = ['none', 'backpack', 'sling', 'tote', 'toolbelt', 'duty', 'fanny', 'holster'] as const;
export type Bag = (typeof BAGS)[number];
/** Glasses: none, dark, clear, round and dark, aviators, round and clear, a yellow tint. */
export const SHADES = { none: 0, dark: 1, clear: 2, round: 3, aviator: 4, roundClear: 5, tint: 6 } as const;
/** Where somebody has tattoos, added together. */
export const INK = { arms: 1, neck: 2, hands: 4, face: 8, chest: 16 } as const;

export interface Look {
  female: boolean; shape: Partial<Record<Shape, number>>; face: Partial<Record<Feature, number>>; tall: number;
  skin: number; hair: number; eyes: number; lips: number; beard: number; beardKind: Beard;
  /** 0 to 1. */ freckles: number; /** Which side of the face a scar is on, or 0. */ scar: number; /** Eye shadow, or 0 for none. */ makeup: number; /** Dyed ends or a streak in the hair, or 0. */ dye: number; ink: number;
  top: Top; topColor: number; /** What shows beneath the top. */ under: number; /** Sleeves, stripes, lettering. */ trim: number; print: Print; /** Letters on the front or back, up to eight, or a jersey number. */ word: string;
  bottom: Bottom; bottomColor: number; legPrint: Print; shoe: Shoe; shoes: number;
  hairKind: Hair; hat: Hat; hatColor: number; /** How far round a cap is turned: 0 forward, 1 backward. A bucket hat at 1 is checkered. */ turn: number; shades: number;
  /** Shield worn over the clothes, independent of ties and the sidearm. */
  badge?: 'belt' | 'chain';
  neckwear: Neckwear; neckColor: number; bag: Bag; bagColor: number; /** Colour, or 0 for none. */ gloves: number; watch: number; earrings: 0 | 1 | 2; jewel: number; mouth: 'none' | 'cigar' | 'cigarette' | 'toothpick'; /** A cloth over the nose and mouth, or 0. */ mask: number;
  prop: 'none' | 'pistol' | 'phone' | 'bat';
}
export const matId = (m: Material = 'cotton') => MATERIALS.indexOf(m), printId = (p: Print) => PRINTS.indexOf(p);
export const spec = (t: Top) => { const c: Cut = CUT[t]; return { open: OPEN[c.open ?? 'closed'], close: CLOSE[c.close ?? 'none'], mat: matId(c.mat), pockets: POCKETS[c.pockets ?? 'none'], sleeves: { top: 0, under: 1, trim: 2 }[c.sleeves ?? 'top'], rib: c.rib ? 1 : 0, shirt: c.shirt ? 1 : 0, fold: c.fold }; };
/** Up to eight letters, or digits for a jersey, as two whole numbers that a float holds exactly. */
export function letters(word: string): [number, number] { const out: [number, number] = [0, 0]; for (let i = 0; i < 8; i++) { const c = word.toUpperCase().charCodeAt(i), n = c >= 65 && c <= 90 ? c - 64 : c >= 48 && c <= 57 ? c - 47 : 0; out[i >> 2] += n * 32 ** (i & 3); } return out; }
