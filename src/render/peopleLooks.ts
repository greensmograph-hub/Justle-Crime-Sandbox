import type { Bottom, Feature, Hair, Hat, Look, Shape, Top } from './peopleBody';

/** What somebody does decides how they dress. Everything else about them comes from their number. */
export interface Who { seed: number; kind: string; role?: string; gang?: number; first?: string }
const WOMEN = new Set('Rosa,Nadia,Keisha,Lena,Tasha,Mei,Carmen,Simone,Fatima,Anya,Jade,Bianca,Alicia,Sofia,Priya,Naomi,Imani,Gloria,Vera,Monique,Esme,Ines,Zora,Opal,Dee'.split(','));
const SKIN = [[0xe8bd9c, 0xdfae8a, 0xd29c77, 0xc68c66], [0x8a5c40, 0x74492f, 0x5d3a26, 0x9c6b4a], [0xe0b48c, 0xd2a37a, 0xc79269, 0xb98459]], EYES = [0x4a3020, 0x3a2416, 0x5a6a48, 0x4a6078, 0x33221a];
const DARK = [0x17130f, 0x1f1712, 0x2a1c13], HAIR = [...DARK, 0x3c2718, 0x5a3c22, 0x8a6638, 0x6e2f1a], LIPS = [0xa83a44, 0x8c2f3c, 0xc05a5e];
const MUTED = [0x7d2b28, 0x2c425f, 0x3b5238, 0xa48c52, 0x54555c, 0xc9c5b8, 0x5c3850, 0x26262b, 0xb0663a, 0x7f94a4, 0xe4e0d6], DENIM = [0x2c3a55, 0x3c4f6e, 0x1f2430, 0x56687f, 0x232326], CLOTH = [0x33312d, 0x24262c, 0x5e574a, 0x3e4438, 0x4a4038], SHOES = [0xe2ded6, 0x1c1b1d, 0x5a3a24, 0x8a2a26, 0x2f3a52, 0xb09468];
/** Gang colours: jacket, then trim. */
const GANG = [[0x3a4a5c, 0x26262b], [0x7a1f3a, 0x1c1b1d], [0x1f6a5a, 0xc9c5b8], [0x6f7f22, 0x26262b], [0x8a6440, 0xe4e0d6]];

export function lookFor({ seed, kind, role = '', gang = 0, first }: Who): Look {
  let s = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)], chance = (p: number) => r() < p, bell = () => r() + r() + r() - 1.5;
  const rough = kind === 'goon' || kind === 'guard' || kind === 'security', coin = r(), female = first ? WOMEN.has(first) : coin < (rough ? 0.12 : kind === 'cop' ? 0.25 : role === 'dancer' ? 0.7 : 0.48);
  const origin = [0, 1, 1, 0, 2][Math.floor(r() * 5)], blend = 0.65 + r() * 0.35, shape: Partial<Record<Shape, number>> = origin === 1 ? { african: blend } : origin === 2 ? { asian: blend } : { african: -0.45 * blend, asian: -0.45 * blend };
  // Everybody in the city is a grown adult short of old age.
  const age = rough || role === 'dancer' || kind === 'cop' ? r() * 0.25 : Math.max(0, r() * 0.85 - 0.4), build = bell(); if (age > 0.05) shape.old = Math.min(0.85, age);
  if (role === 'dancer') shape.thin = 0.2; else if (build > 0) shape.heavy = Math.min(1.1, build * 1.3); else shape.thin = Math.min(0.7, -build * 0.8);
  if (rough) shape.buff = 0.35 + r() * 0.55; else if (kind === 'cop') shape.buff = 0.35; else if (!female) shape.buff = r() * 0.4;
  const face: Partial<Record<Feature, number>> = {}; for (const [f, a] of [['noseWide', 0.55], ['noseLong', 0.6], ['noseHump', 0.7], ['jawWide', 0.6], ['chinOut', 0.5], ['square', 0.4], ['oval', 0.4], ['lips', 0.5], ['mouthWide', 0.5], ['brow', female ? 0.25 : 0.55], ['cheeks', 0.6]] as [Feature, number][]) face[f] = bell() * a;
  face.smile = rough ? 0.05 + r() * 0.2 : 0.2 + r() * 0.4;
  if (female) { face.jawWide! -= 0.35; face.brow! -= 0.4; face.noseWide! -= 0.25; face.noseLong! -= 0.15; face.lips! += 0.3; face.square! -= 0.3; }
  face.faceFat = Math.max(-0.4, (shape.heavy ?? 0) * 0.6 - (shape.thin ?? 0) * 0.4);
  const grey = age > 0.5 && chance(0.75), hair = grey ? pick([0x8d8a85, 0xb4b0a8, 0x5e5a55]) : pick(origin ? DARK : HAIR);
  let hairKind: Hair = female ? pick<Hair>(origin === 1 ? ['afro', 'braids', 'braids', 'bun', 'tail', 'bob'] : ['long', 'long', 'bob', 'tail', 'bun', 'tail']) : pick<Hair>(origin === 1 ? ['buzz', 'buzz', 'short', 'afro', 'bald', 'braids'] : ['short', 'short', 'short', 'slick', 'buzz', 'bald']);
  if (!female && age > 0.6 && chance(0.4)) hairKind = 'bald';
  let top: Top = pick<Top>(female ? ['tee', 'tee', 'shirt', 'jacket', 'hoodie', 'tank', 'track', 'puffer'] : ['tee', 'tee', 'shirt', 'hoodie', 'hoodie', 'jacket', 'puffer', 'track', 'suit']), bottom: Bottom = pick<Bottom>(female ? ['jeans', 'jeans', 'leggings', 'skirt', 'slacks', 'dress'] : ['jeans', 'jeans', 'baggy', 'baggy', 'slacks', 'shorts']);
  let topColor = pick(MUTED), under = pick([0xe4e0d6, 0xc9c5b8, 0x26262b, 0x7d2b28, 0x54555c]), bottomColor = bottom === 'jeans' || bottom === 'baggy' ? pick(DENIM) : pick(CLOTH), shoes = pick(SHOES), hat: Hat = chance(0.16) ? pick<Hat>(['cap', 'cap', 'beanie']) : 'none', hatColor = pick(MUTED), shades = chance(0.1) ? 1 : chance(0.1) ? 2 : 0, beard = female ? 0 : chance(0.35) ? 0.55 + r() * 0.4 : r() * 0.3;
  const suit = () => { top = 'suit'; topColor = pick([0x24262c, 0x2c3446, 0x3c3a38, 0x4a463e]); under = pick([0xe8e6e0, 0xc4d0dc]); bottom = female && chance(0.4) ? 'skirt' : 'slacks'; bottomColor = topColor; shoes = 0x1c1816; hat = 'none'; shades = shades === 1 ? 2 : shades; };
  if (kind === 'cop' && role === 'agent') { suit(); topColor = bottomColor = 0x1e222a; under = 0xe8e6e0; bottom = 'slacks'; shades = 1; beard = 0; hairKind = female ? 'bun' : 'buzz'; }
  else if (kind === 'security') { top = 'uniform'; topColor = 0x6a6e74; under = 0x14161c; bottom = 'slacks'; bottomColor = 0x1c1e22; shoes = 0x121214; hat = 'police'; hatColor = 0x22262c; }
  else if (kind === 'cop') { top = 'uniform'; topColor = 0x2a3d63; under = 0x14161c; bottom = 'slacks'; bottomColor = 0x171d2e; shoes = 0x121214; hat = 'police'; hatColor = 0x141b2e; shades = chance(0.35) ? 1 : 0; beard = Math.min(beard, 0.25); if (female) hairKind = 'bun'; else hairKind = 'buzz'; }
  else if (rough && role === 'boss') { suit(); const [c] = GANG[gang] ?? GANG[0]; top = 'suit'; topColor = bottomColor = pick([0x1a1a1e, 0x24262c, 0x33302c]); under = c; bottom = 'slacks'; shades = chance(0.5) ? 1 : 2; }
  else if (rough) { const [c, t] = GANG[gang] ?? GANG[0]; top = pick<Top>(['track', 'puffer', 'hoodie', 'jacket']); topColor = c; under = pick([0xe4e0d6, 0x1c1b1d]); bottom = pick<Bottom>(['baggy', 'baggy', 'jeans']); bottomColor = pick([0x1f2430, 0x232326, 0x33312d]); hat = pick<Hat>(['cap', 'beanie', 'bandana', 'none']); hatColor = hat === 'bandana' ? c : t; shades = chance(0.25) ? 1 : 0; }
  else if (kind === 'clerk') { top = pick<Top>(['apron', 'shirt', 'apron', 'tee']); under = pick([0x2f4a3c, 0x6e2c2a, 0x2c3446, 0x8a7a5a]); bottom = 'jeans'; bottomColor = pick(DENIM); hat = 'none'; }
  else if (role === 'worker') { const q = r(); if (q < 0.4) suit(); else if (q < 0.8) { top = 'shirt'; topColor = pick([0xe4e0d6, 0xb8c8d8, 0xd8c8b0, 0xc4b4c8]); bottom = 'slacks'; } else { top = 'vest'; topColor = 0xd8772a; under = 0x54555c; hat = 'cap'; hatColor = 0xd8a82a; } }
  else if (role === 'staff') { top = 'vest'; topColor = 0x1c1b1d; under = 0xe8e6e0; bottom = 'slacks'; bottomColor = 0x1c1b1d; hat = 'none'; }
  else if (role === 'dancer') { top = female ? 'tank' : 'shirt'; topColor = pick([0xb02a4a, 0x2a2a30, 0xc8a040, 0x5a3a8a, 0x2a8a8a]); bottom = female ? pick<Bottom>(['skirt', 'leggings', 'leggings']) : 'slacks'; bottomColor = pick([0x1c1b1d, 0x3a2a50, 0x6a1f34]); hat = 'none'; shades = 0; }
  else if (role === 'politician') suit();
  else if (role === 'guest' && chance(0.35)) suit();
  if (bottom === 'dress') { top = pick<Top>(['tank', 'tee']); bottomColor = topColor; hat = 'none'; }
  if (hat !== 'none' && hairKind === 'afro') hairKind = 'buzz';
  return { female, shape, face, tall: 1 + bell() * 0.045, skin: pick(SKIN[origin]), hair, eyes: origin ? pick([EYES[0], EYES[1], EYES[4]]) : pick(EYES), lips: female && chance(0.55) ? pick(LIPS) : 0, beard, top, topColor, under, bottom, bottomColor, shoes, hairKind, hat, hatColor, shades, prop: kind === 'cop' || rough ? 'pistol' : 'phone' };
}
