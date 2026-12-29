import { signatureClothes } from './signatureLooks';
import { HAIR, HAT, type Beard, type Feature, type Hair, type Look, type Shape } from './peopleWear';
import { AGENTS, COPS, DEPUTIES, DETECTIVES, GUARDS, GUMSHOES, RACKS, SERGEANT, SHERIFF, choose, clothes, gangClothes, uniform, type Dice, type Rack, type Scene } from './wardrobe';

/**
 * Who somebody is comes from their number and never changes: body, face, skin, hair. What they wear also depends on what
 * they do and where and when they were met. Everybody is an adult: the oldest are middle-aged.
 */
export interface Who { seed: number; kind: string; role?: string; gang?: number; first?: string; at?: Scene }
const WOMEN = new Set('Rosa,Nadia,Keisha,Lena,Tasha,Mei,Carmen,Simone,Fatima,Anya,Jade,Bianca,Alicia,Sofia,Priya,Naomi,Imani,Gloria,Vera,Monique,Esme,Ines,Zora,Opal,Dee'.split(','));
/** Family backgrounds as parts of the three MakeHuman ones, with skin, eye and hair colours that go together. */
const DARK = [0x17130f, 0x1f1712, 0x120f0e], BROWNS = [0x2a1c13, 0x3c2718, 0x4a3020], LIGHT = [0x5a3c22, 0x8a6638, 0xa88850, 0x6e2f1a, 0x9a4a22], GREYING = [0x4c4844, 0x3e3a37, 0x56514c], LIPS = [0xa83a44, 0x8c2f3c, 0xc05a5e, 0x6a2430, 0xb84a6a, 0x8a4a40], DYES = [0xb03a5a, 0x3a6ab0, 0x7a3a9a, 0x3a8a5a, 0xc8b078, 0xb04a24];
const DARKEYES = [0x4a3020, 0x3a2416, 0x33221a], EYES = [0x4a3020, 0x5a6a48, 0x4a6078, 0x6a7a80, 0x5a4a28];
interface Roots { odds: number; african: number; asian: number; skin: number[]; hair: number[]; eyes: number[]; coily?: boolean; wide?: number }
const ROOTS: readonly Roots[] = [
  { odds: 24, african: -0.45, asian: -0.45, skin: [0xeac0a2, 0xe8bd9c, 0xdfae8a, 0xd8a480, 0xefc9b0], hair: [...BROWNS, ...LIGHT], eyes: EYES },
  { odds: 12, african: -0.25, asian: -0.3, skin: [0xd29c77, 0xc68c66, 0xba8058, 0xd8a884], hair: [...DARK, ...BROWNS], eyes: DARKEYES },
  { odds: 26, african: 1, asian: 0, skin: [0x74492f, 0x5d3a26, 0x4a2d1e, 0x68412b, 0x82553a], hair: DARK, eyes: DARKEYES, coily: true, wide: 0.15 },
  { odds: 10, african: 0.5, asian: -0.15, skin: [0x9c6b4a, 0x8a5c40, 0xac7a56, 0xb88862], hair: [...DARK, 0x2a1c13], eyes: [...DARKEYES, 0x5a6a48], coily: true },
  { odds: 11, african: 0, asian: 1, skin: [0xe0b48c, 0xe6c09c, 0xd2a37a, 0xdcae88], hair: DARK, eyes: DARKEYES },
  { odds: 6, african: 0.2, asian: 0.65, skin: [0xc79269, 0xb98459, 0xa8744c, 0x9a6844], hair: DARK, eyes: DARKEYES, wide: 0.15 },
  { odds: 14, african: 0.05, asian: 0.3, skin: [0xc08a62, 0xb07a54, 0xcc9a74, 0x9e6c48], hair: [...DARK, 0x2a1c13], eyes: DARKEYES },
  { odds: 8, african: 0.1, asian: -0.1, skin: [0x9a6a48, 0xae7c58, 0x86583a, 0xbc8c68], hair: DARK, eyes: DARKEYES },
];
type Bag<T> = readonly (readonly [T, number])[];
const CUTS: Record<'mCoily' | 'm' | 'fCoily' | 'f', Bag<Hair>> = {
  mCoily: [['buzz', 4], ['fade', 5], ['flattop', 1.4], ['afro', 2.4], ['bald', 2], ['cornrows', 2.6], ['dreads', 2.4], ['curls', 1.6], ['short', 1.5], ['braids', 1], ['mohawk', 0.3]],
  m: [['short', 5], ['fade', 3], ['buzz', 2.4], ['slick', 2], ['quiff', 2.2], ['pomp', 1.2], ['curls', 2], ['spikes', 1.4], ['bald', 1], ['long', 0.8], ['shoulder', 0.8], ['mullet', 0.8], ['tail', 0.8], ['topknot', 0.8], ['fringe', 0.4]],
  fCoily: [['afro', 3], ['braids', 3], ['puffs', 2.2], ['curls', 1.8], ['bun', 1.6], ['cornrows', 1.6], ['dreads', 1.6], ['bob', 1.4], ['tail', 1.2], ['waves', 1.4], ['fade', 0.7], ['buzz', 0.4]],
  f: [['long', 4], ['waves', 3.4], ['bob', 2.4], ['shoulder', 2.6], ['tail', 3], ['bun', 2.4], ['fringe', 2.2], ['pixie', 1.4], ['curls', 0.8], ['topknot', 0.7], ['braids', 0.8]],
};
/** What stays neat under a hat that covers the crown. */
const PRESSED: Partial<Record<Hair, Hair>> = { afro: 'buzz', flattop: 'fade', mohawk: 'buzz', pomp: 'slick', quiff: 'short', curls: 'short', spikes: 'short', topknot: 'fade', puffs: 'cornrows', pixie: 'short', fringe: 'long', bun: 'tail', braids: 'braids' };
const FACES: readonly [Feature, number][] = [['noseWide', 0.5], ['noseLong', 0.6], ['noseHump', 0.7], ['jawWide', 0.6], ['chinOut', 0.5], ['lips', 0.5], ['mouthWide', 0.55], ['brow', 0.5], ['cheeks', 0.6], ['eyeBig', 0.6], ['eyeApart', 0.6], ['eyeSlant', 0.7], ['eyeOpen', 0.5], ['noseUp', 0.55], ['noseTip', 0.6], ['noseBridge', 0.6], ['forehead', 0.12], ['temples', 0.5], ['cheekFull', 0.4], ['earBig', 0.5], ['neckThick', 0.35]];
const HEADS: readonly Feature[] = ['round', 'long', 'heart', 'pear', 'diamond', 'square', 'oval', 'tallHead'];

export function dice(seed: number): Dice & { bell(): number; of<T>(a: Bag<T>): T } {
  let s = seed >>> 0; const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, pick: a => a[Math.floor(next() * a.length)], chance: p => next() < p, bell: () => (next() + next() + next() - 1.5) / 1.5, of: a => { let t = next() * a.reduce((n, q) => n + q[1], 0); for (const [k, w] of a) if ((t -= w) <= 0) return k; return a[0][0]; } };
}

export function lookFor({ seed, kind, role = '', gang = 0, first, at = {} }: Who): Look {
  const root = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0, d = dice(root), g = dice(Math.imul(root ^ 0x5bd1e995, 0x2545f491)), c = dice(Math.imul(root ^ 0x1b873593, 0x27d4eb2f));
  const goon = kind === 'goon' || kind === 'guard' && gang > 0, cop = kind === 'cop', guard = kind === 'guard', security = kind === 'security', boss = goon && role === 'boss', dancer = role === 'dancer', rough = goon || guard || security;
  const coin = d.next(), female = first ? WOMEN.has(first) : coin < (rough ? 0.12 : cop ? 0.25 : dancer ? 0.7 : 0.48);
  const from = d.of(ROOTS.map(q => [q, q.odds] as const)), blend = 0.7 + d.next() * 0.35, shape: Partial<Record<Shape, number>> = { african: from.african * blend, asian: from.asian * blend };
  // Age runs from about twenty to the fifties. `old` is how far a face has gone towards MakeHuman's oldest, so it stays low.
  const years = boss ? 0.45 + d.next() * 0.55 : dancer ? d.next() * 0.3 : rough || cop || role === 'crew' ? d.next() * 0.7 : role === 'politician' ? 0.4 + d.next() * 0.6 : d.next(), old = Math.max(0, years - 0.35) * 0.62; if (old > 0.02) shape.old = old;
  // Build: how much there is of somebody, how strong they are, and where it sits.
  const size = d.bell() + (boss ? 0.25 : 0) + years * 0.25 - 0.1, muscle = d.next(), put = (k: Shape, v: number) => { if (Math.abs(v) > 0.03) shape[k] = v; };
  if (dancer) shape.thin = 0.1 + d.next() * 0.2; else if (size > 0) shape.heavy = Math.min(1.05, size * 1.25); else shape.thin = Math.min(0.75, -size * 1.0);
  put('buff', rough ? 0.25 + muscle * 0.55 : cop ? 0.2 + muscle * 0.4 : female ? Math.max(0, muscle - 0.6) * 0.8 : muscle ** 2 * 0.75);
  put('belly', Math.max(0, size) * (female ? 0.25 : 0.75) * d.next()); put('shoulders', d.bell() * 0.4 + (rough ? 0.08 : 0)); put('vee', !female && muscle > 0.6 ? (muscle - 0.6) * 0.9 : 0); put('hips', d.bell() * 0.4 + (female ? 0.12 : -0.05)); put('thighs', d.bell() * 0.35); put('armsBig', muscle > 0.75 ? (muscle - 0.75) * 1.4 : 0); put('legsLong', d.bell() * 0.16); put('trunkLong', d.bell() * 0.16); if (female) put('bust', d.bell() * 0.4);
  // Height is spread around the middle of each sex, and never so short that somebody could be taken for a child.
  const tall = Math.max(female ? 0.945 : 0.955, Math.min(1.115, 1 + d.bell() * 0.085 + (rough ? 0.02 : 0)));

  const face: Partial<Record<Feature, number>> = {}, add = (f: Feature, v: number) => { face[f] = (face[f] ?? 0) + v; }; for (const [f, a] of FACES) add(f, d.bell() * a);
  add(d.pick(HEADS), 0.15 + d.next() * 0.45); if (d.chance(0.4)) add(d.pick(HEADS), d.next() * 0.3);
  add('smile', rough ? 0.02 + d.next() * 0.16 : 0.12 + d.next() * 0.42); add('noseWide', from.wide ?? 0); add('faceFat', Math.max(-0.4, (shape.heavy ?? 0) * 0.65 - (shape.thin ?? 0) * 0.4));
  if (d.chance(0.22)) add('noseBent', (d.chance(0.5) ? 1 : -1) * (0.3 + d.next() * 0.5)); if (d.chance(0.3)) add('crooked', d.bell() * 0.7); if (d.chance(0.2)) add('earOut', 0.3 + d.next() * 0.6); if (d.chance(0.16)) add('cleft', 0.6 + d.next() * 0.4); if (d.chance(0.12)) add('underbite', 0.3 + d.next() * 0.4); if (d.chance(0.25)) add('pointed', d.next() * 0.5); if (years > 0.45) { add('eyeBag', (years - 0.45) * 1.2); add('lines', (years - 0.45) * 0.9); }
  if (rough) { add('frown', 0.15 + d.next() * 0.45); add('neckThick', 0.25); } if (female) { add('jawWide', -0.3); add('brow', -0.35); add('noseWide', -0.2); add('noseLong', -0.15); add('lips', 0.3); add('eyeBig', 0.2); add('neckThick', -0.3); if (face.square) face.square *= 0.4; }

  const style = g.of(CUTS[female ? (from.coily ? 'fCoily' : 'f') : from.coily ? 'mCoily' : 'm']), greying = years > 0.8 && g.chance(female ? 0.15 : 0.4), hair = greying ? g.pick(GREYING) : g.pick(from.hair);
  let hairKind: Hair = style; if (!female && years > 0.62 && g.chance(0.38)) hairKind = g.pick(['receding', 'receding', 'crownless', 'bald'] as const);
  const stubble = g.next(), kinds: Beard[] = ['full', 'goatee', 'mustache', 'chinstrap', 'horseshoe', 'soul', 'chops', 'vandyke', 'big'];
  const beard = female ? 0 : stubble < 0.42 ? g.next() * 0.35 : 0.55 + g.next() * 0.42, beardKind: Beard = g.of([[kinds[0], 5], [kinds[1], 2.2], [kinds[2], 1.6], [kinds[3], 1], [kinds[4], 0.4], [kinds[5], 0.8], [kinds[6], 0.4], [kinds[7], 0.9], [kinds[8], 1]]);
  const person = {
    female, shape, face, tall, skin: g.pick(from.skin), hair, eyes: g.pick(from.eyes), lips: female && g.chance(0.6) ? g.pick(LIPS) : 0, beard, beardKind, freckles: !from.african || from.african < 0 ? (g.chance(0.22) ? 0.4 + g.next() * 0.6 : 0) : 0, scar: g.chance(rough ? 0.22 : 0.03) ? (g.chance(0.5) ? 1 : -1) : 0,
    makeup: female && g.chance(0.4) ? g.pick([0x4a3a34, 0x5a4a6a, 0x6a4a3a, 0x3a3a44]) : 0, dye: years < 0.6 && g.chance(female ? 0.12 : 0.05) ? g.pick(DYES) : 0, ink: g.chance(rough ? 0.55 : years < 0.7 ? 0.16 : 0.06) ? g.pick(rough ? [1, 3, 5, 7, 1] : [1, 1, 5]) : 0, hairKind, earrings: (female ? (g.chance(0.55) ? 2 : 0) : g.chance(0.1) ? 1 : 0) as 0 | 1 | 2, jewel: g.pick([0xd8a83c, 0xc4c8d0]),
  };
  const officer = cop && role !== 'agent' && role !== 'detective';
  const wears: Partial<Look> = boss || goon ? gang > 0 ? gangClothes(gang, boss, female, c) : uniform([RACKS.corner as Rack], female, c)
    : security ? uniform(role === 'saltguard' ? AGENTS : GUARDS, female, c) : cop ? role === 'agent' ? uniform(AGENTS, female, c) : role === 'detective' ? uniform(DETECTIVES, female, c) : role === 'gumshoe' ? uniform(GUMSHOES, female, c) : role === 'sergeant' && !at.county ? { ...uniform([SERGEANT], female, c) } : at.dress ? clothes(kind, role, at, female, c) : at.county ? uniform(role === 'sergeant' ? [SHERIFF] : DEPUTIES, female, c) : uniform(COPS, female, c) : clothes(kind, role, at, female, c);
  if (cop || security) { // Regulation hair.
    if (!wears.shades) wears.shades = c.chance(0.3) ? c.pick([1, 4]) : 0; wears.dye = wears.ink = 0; wears.earrings = 0; if (wears.beard === undefined) wears.beard = officer ? Math.min(beard, 0.3) : beard; person.beardKind = c.pick(['full', 'mustache', 'mustache']); if (officer && !female && c.chance(0.3)) wears.beard = 0.85; if (beardKind === 'mustache') person.beardKind = 'mustache'; if (wears.beard > 0.3) person.beardKind = 'mustache';
    wears.hairKind = female ? c.pick(['bun', 'bun', 'tail', 'pixie'] as const) : HAIR[hairKind].drop > 0 || 'crown' in HAIR[hairKind] ? c.pick(['buzz', 'fade', 'short'] as const) : hairKind;
  }
  if (goon && gang > 0 && female) { delete wears.hairKind; delete wears.beard; }
  if (person.shape.heavy && person.shape.heavy > 0.55) { if (wears.bottom === 'leggings' && c.chance(0.5)) wears.bottom = 'jeans'; if (wears.top === 'bra' || wears.top === 'crop') wears.top = 'tee'; }
  // Plainclothes officers without a named detective's motive still show a shield.
  if (cop && (role === 'detective' || role === 'gumshoe') && !at.signature) {
    wears.badge = 'chain';
    if (wears.neckwear !== 'tie') wears.neckwear = 'none';
  }
  // Separate stream so a change of rank or palette never rerolls the person's face.
  if (at.signature) Object.assign(wears, signatureClothes(at.signature, gang, female, dice(root ^ 0x1b43d571)));
  const look = { ...BASE, ...person, ...wears, prop: cop || rough ? 'pistol' : 'phone' } as Look; if (female) look.beard = 0;
  return settle(look);
}
const BASE: Look = { ...choose({ hat: 'none' }, false, dice(1)), female: false, shape: {}, face: {}, tall: 1, skin: 0, hair: 0, eyes: 0, lips: 0, beard: 0, beardKind: 'full', freckles: 0, scar: 0, makeup: 0, dye: 0, ink: 0, top: 'tee', topColor: 0x33333a, under: 0xe8e4da, trim: 0xe8e4da, print: 'plain', word: '', bottom: 'jeans', bottomColor: 0x2c3a55, legPrint: 'plain', shoe: 'sneaker', shoes: 0xe8e4da, hairKind: 'short', hat: 'none', hatColor: 0x1c1b1d, turn: 0, shades: 0, neckwear: 'none', neckColor: 0xd8a83c, bag: 'none', bagColor: 0x1c1b1d, gloves: 0, watch: 0, earrings: 0, jewel: 0xd8a83c, mouth: 'none', mask: 0, prop: 'none' };
/** Puts chosen clothes on somebody. What went with the old top, such as a tie or a print, goes with it. */
export function wear(k: Look, w?: Partial<Look>): Look { return w ? settle({ ...k, ...(w.top && w.top !== k.top ? { print: 'plain', neckwear: 'none', bag: 'none' } as const : {}), ...(w.bottom ? { legPrint: 'plain' } as const : {}), ...w }) : k; }
/** Tops with a collar that a tie goes with, and tops whose collar leaves no room for anything round the neck. */
const TIED = new Set(['shirt', 'suit', 'waistcoat', 'uniform', 'deputy', 'braces', 'blazer', 'windbreaker']), HIGH = new Set(['turtle', 'puffer', 'fur', 'hoodie', 'looseHoodie', 'track']), BULKY = new Set(['puffer', 'fur', 'coat', 'duster']), SUITED = new Set(['suit', 'waistcoat', 'blazer', 'coat', 'peacoat']);
// Only the render copy wears riding gear. A bicycle has a pedal phase,
// including zero, while even an upright motorcycle has a lean of zero.
export function riderLook(k: Look, lean?: number, pedal?: number): Look {
  if (lean === undefined || pedal !== undefined) return k;
  return { ...k, hat: 'helmet', hatColor: 0x383c46, hairKind: 'buzz', mouth: 'none', shades: 0, earrings: 0 };
}

/** Takes back pieces that would push through each other. Run it again after changing anything a person has on. */
export function settle(k: Look): Look {
  const hooded = k.top === 'hoodie' || k.top === 'looseHoodie';
  if (k.hat === 'hood' && !hooded) k.hat = 'beanie';
  if (k.hat === 'hood') k.neckwear = 'none'; else if (hooded) k.neckwear = k.neckwear === 'phones' || k.neckwear === 'chain' || k.neckwear === 'pendant' ? k.neckwear : 'hood';
  else if (HIGH.has(k.top) && ['tie', 'bowtie', 'bolo', 'lanyard', 'roll'].includes(k.neckwear)) k.neckwear = 'none';
  if ((k.neckwear === 'tie' || k.neckwear === 'bowtie' || k.neckwear === 'bolo') && !TIED.has(k.top) && k.neckwear !== 'bolo') k.neckwear = 'none';
  if (k.neckwear === 'phones' && k.hat === 'headphones') k.neckwear = 'none';
  // Long hair lies on the shoulders, so nothing thick sits there too.
  const falls = HAIR[k.hairKind].drop > 0.1; if (falls && ['scarf', 'fur', 'phones', 'roll'].includes(k.neckwear)) k.neckwear = 'none'; if (falls && k.top === 'fur') k.hairKind = 'bun';
  const hat = HAT[k.hat] as { over?: boolean; made?: boolean }; if (hat.over) k.hairKind = PRESSED[k.hairKind] ?? k.hairKind; else if ((k.hat === 'headphones' || k.hat === 'headband' || k.hat === 'visor') && ['afro', 'flattop', 'mohawk', 'puffs', 'topknot', 'pomp', 'curls'].includes(k.hairKind)) k.hairKind = k.female ? 'cornrows' : 'fade';
  if (k.hat === 'hood' && falls) k.hairKind = 'short'; if (k.hat === 'bandana' && 'crown' in HAIR[k.hairKind]) k.hairKind = PRESSED[k.hairKind] ?? 'short';
  if (BULKY.has(k.top) && k.bag !== 'none' && k.bag !== 'tote') k.bag = 'none'; if (SUITED.has(k.top) && k.bag === 'backpack') k.bag = 'none'; if (falls && k.bag === 'backpack') k.bag = 'none';
  if (k.bottom === 'dress') { k.top = k.top === 'tank' || k.top === 'blouse' ? k.top : 'tank'; k.topColor = k.bottomColor; k.print = k.legPrint; if (k.bag === 'fanny' || k.bag === 'toolbelt') k.bag = 'none'; }
  if (k.top === 'coverall') { k.bottom = 'work'; k.bottomColor = k.topColor; } if (k.top === 'dungarees') { k.bottom = 'work'; k.bottomColor = k.topColor; } if (k.top === 'suit' && k.bottom === 'slacks') k.bottomColor = k.topColor; if (k.top === 'track' && k.bottom === 'trackpants') k.bottomColor = k.topColor;
  if (k.mask) { k.mouth = 'none'; if (k.beardKind === 'big') k.beardKind = 'full'; } if (k.beardKind === 'big' && k.beard > 0.5 && ['bandana', 'scarf', 'roll', 'fur', 'bowtie'].includes(k.neckwear)) k.beardKind = 'full';
  if (k.top === 'jersey' && /^\d/.test(k.word) && k.print !== 'panels') k.print = 'number'; else if (/^\d/.test(k.word) ? k.print === 'word' || k.print === 'letter' || k.print === 'patch' : k.print === 'number') k.print = 'plain';
  if ((k.print === 'number' || k.print === 'word' || k.print === 'letter' || k.print === 'patch') && !k.word) k.print = 'plain';
  return k;
}
