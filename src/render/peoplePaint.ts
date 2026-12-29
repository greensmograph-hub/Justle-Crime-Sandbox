import { LEGR, bone, bottomId, cutOf, hairId, hatId, legEnd, skirted, topId } from './peopleBody';
import { BAGS, BEARDS, HAIR, HAT, LEG, NECKWEAR, SHOE, SHOES, letters, sleeveEnds, matId, printId, spec, type Crown, type Look } from './peopleWear';

/** Texels of colours and cuts that follow somebody's bones in the texture. The shader reads them in the same order. */
export const PAINT = 27;
/** Which of them hold the left hip, knee and ankle, each with how thick the leg is there. */
export const LEGS = 23;
/** Writes the colours and cuts of a person. They never change while somebody is dressed the same. Leaves alone what is written every frame: the light on them, what is in the hand, and whether the eyes are shut. */
export function paint(k: Look, seed: number, d: Float32Array, at: number, points: Float32Array) {
  const rgb = (i: number, c: number, a?: number) => { const o = at + i * 4; d[o] = ((c >> 16) & 255) / 255; d[o + 1] = ((c >> 8) & 255) / 255; d[o + 2] = (c & 255) / 255; if (a !== undefined) d[o + 3] = a; }, row = (i: number, ...v: number[]) => d.set(v, at + i * 4);
  const cut = cutOf(k.top), s = spec(k.top), [wa, wb] = letters(k.word), hat = HAT[k.hat] as { over?: boolean; made?: boolean }, hair = HAIR[k.hairKind] as { crown?: Crown }, end = legEnd(k.bottom), shaft = SHOE[k.shoe][0], over = cut.hem < 0.7 && skirted(k.bottom);
  // A boot shows over tight trousers and bare legs, and hides under wide ones.
  const shows = shaft > 0 && (end > shaft || k.shoe === 'combat' || k.shoe === 'heelboot' || k.shoe === 'cowboy' && k.female || k.bottom === 'leggings') ? shaft : 0;
  rgb(0, k.skin, k.female ? 1 : 0); rgb(1, k.hair); rgb(2, k.topColor, topId(k.top)); rgb(3, k.under, cut.sleeve); rgb(4, k.bottomColor, bottomId(k.bottom)); rgb(5, k.shoes, end); rgb(6, k.hatColor, hatId(k.hat)); rgb(7, k.lips, k.lips ? 1 : 0); rgb(8, k.eyes, k.beard);
  d[at + 36] = hairId(k.hairKind); d[at + 37] = k.shades;
  row(10, cut.neck, cut.hem > 0.98 || skirted(k.bottom) && !over ? 1 : -cut.hem, seed, (k.shape.old ?? 0) > 0.3 ? 1 : 0);
  row(11, s.open, s.close, s.mat, k.top === 'vest' && k.print === 'plain' && k.topColor >> 16 > 178 ? printId('tape') : printId(k.print)); rgb(12, k.trim, s.sleeves + s.rib * 4 + s.shirt * 8); row(13, wa, wb, s.pockets, matId(LEG[k.bottom][4]) * 32 + printId(k.legPrint)); rgb(14, k.neckColor, NECKWEAR.indexOf(k.neckwear)); row(15, SHOES.indexOf(k.shoe), shows, BEARDS.indexOf(k.beardKind), k.ink);
  rgb(16, k.makeup, k.makeup ? 1 : 0); rgb(17, k.gloves, k.gloves ? 1 : 0); rgb(18, k.bagColor, BAGS.indexOf(k.bag)); rgb(19, k.mask, k.mask ? 1 : 0); rgb(20, k.dye, k.dye ? 1 : 0); row(21, k.freckles, k.scar, k.watch, k.jewel);
  row(22, s.fold === 'top' ? 1 : s.fold ? 2 : 0, k.hat === 'hood' ? 3 : hat.made ? 2 : hair.crown ? 1 : 0, k.mouth === 'cigar' ? 1 : k.mouth === 'cigarette' ? 2 : 3, k.turn);
  // Where parts of their own take over from the body: the ends of sleeves, and the hem of a closed top.
  row(26, sleeveEnds(k.top) ? cut.sleeve - (cut.sleeve > 0.9 ? 0.18 : 0.16) : 9, cut.hem < 0.9 && !skirted(k.bottom) && !s.open && k.top !== 'apron' ? 1.04 : 0,
    k.badge === 'belt' ? 1 : k.badge === 'chain' ? 2 : 0, cut.hem < 0.95 ? 1.098 : 0.981);
  ['thighL', 'shinL', 'footL'].forEach((n, i) => { const b = bone(n) * 3; row(LEGS + i, points[b], points[b + 1], points[b + 2], points[LEGR + i]); });
}
