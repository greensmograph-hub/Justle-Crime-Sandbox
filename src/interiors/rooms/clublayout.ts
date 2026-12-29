import { boothPanel, cellarLights, columnLights, counterLights, shelfBottle } from './cellarLights';
import { Shape } from '../../render/shape';
import { letters } from '../../render/sights';
import * as M from '../../render/models';
import { BALCONY, STAIR, clubFixed } from '../../world/interior';
import type { Kit, Side, Spot } from '../kit';
import { CLUB_THEMES, type Theme } from '../themes';
import { clubRooms, vipRoom } from './clubrooms';
import { audience, headline, soundAndMerch, type Show } from './clubshows';
import { atBooth, booth, arcade, pool, table, atTable } from './props';
import { staffRoom } from '../../world/backdoors';
import { CLUB_PIECES, lampHeads, type ClubPiece } from '../../render/clubPieces';
import { UPSCALE } from '../../render/upscaleSet';
import { lotFrame, type Lot } from '../../world/city';

/**
 * A cellar club, in any of its looks: a long bar, a roped platform for the big spenders, a corner of sofas, and at the far
 * end a DJ with a dance floor, a live band, a cabaret or a card room. The trim on the walls goes with the theme.
 */
export interface Style { look: Theme['id']; trim: number; lights: number[]; seat: number; leather: number; rope: number; post: number; carpet: number; wood: number }
const STYLES: Record<Theme['id'], Style> = {
  neon: { look: 'neon', trim: 0x30a0ff, lights: [0xff4a70, 0x40c0ff, 0x8050ff], seat: 0x5a1c24, leather: 0x6a1426, rope: 0xa01830, post: 0xd8b050, carpet: 0x34141e, wood: 0x5a2c24 },
  deco: { look: 'deco', trim: 0xc89c48, lights: [0xffc060, 0xffe0a0, 0xff9840], seat: 0x6a1420, leather: 0x6a0c18, rope: 0x8c1020, post: 0xd8b050, carpet: 0x2c0c14, wood: 0x3a241a },
  rave: { look: 'rave', trim: 0xc040ff, lights: [0xd040ff, 0x30e0ff, 0x70ff40], seat: 0x26242c, leather: 0x1c1a22, rope: 0x8a30c8, post: 0xb0b4bc, carpet: 0x22202a, wood: 0x34323c },
};
export type Guests = (n: number) => number;
const WALLS: Side[] = ['front', 'back', 'left', 'right'];

/** What is fixed to the walls and ceiling. It takes no floor, so a player's own club keeps it. Skips doorways and the washroom corner so trim never clips across openings. */
function trim(k: Kit, look: Theme['id'], q: Style) {
  const H = k.ceil, len = (s: Side) => (s === 'front' || s === 'back' ? k.w : k.d);
  const wash = clubFixed(k.plan.lot, k.room).wash;
  const blocked = (s: Side, y0: number, y1: number): [number, number][] => {
    const out: [number, number][] = [];
    // Keep wall trim out of the washroom footprint on the left and back walls.
    if (wash) {
      if (s === 'left') out.push([wash.v0 - k.room.v0 - 0.16, k.d]);
      else if (s === 'back') out.push([0, wash.u1 - k.room.u0 + 0.16]);
    }
    // Skip any doorway or open arch along this wall that overlaps [y0, y1].
    for (const o of k.level.openings) {
      if (y0 >= o.h) continue;
      if (s === 'front' && o.along === 'u' && Math.abs(o.v - k.room.v0) < 0.35) out.push([o.u - o.w / 2 - k.room.u0 - 0.1, o.u + o.w / 2 - k.room.u0 + 0.1]);
      else if (s === 'back' && o.along === 'u' && Math.abs(o.v - k.room.v1) < 0.35) out.push([o.u - o.w / 2 - k.room.u0 - 0.1, o.u + o.w / 2 - k.room.u0 + 0.1]);
      else if (s === 'left' && o.along === 'v' && Math.abs(o.u - k.room.u0) < 0.35) out.push([o.v - o.w / 2 - k.room.v0 - 0.1, o.v + o.w / 2 - k.room.v0 + 0.1]);
      else if (s === 'right' && o.along === 'v' && Math.abs(o.u - k.room.u1) < 0.35) out.push([o.v - o.w / 2 - k.room.v0 - 0.1, o.v + o.w / 2 - k.room.v0 + 0.1]);
    }
    return out.sort((a, b) => a[0] - b[0]);
  };
  const clear = (s: Side, a0: number, a1: number, y0: number, y1: number) => blocked(s, y0, y1).every(([b0, b1]) => a1 <= b0 || a0 >= b1);
  const strip = (s: Side, y: number, t: number, c: number, z = 0.03) => {
    const L = len(s), cuts = blocked(s, y, y + t);
    let cur = 0.02;
    for (const [b0, b1] of [...cuts, [L - 0.02, L] as [number, number]]) {
      const end = Math.min(L - 0.02, b0);
      if (end - cur > 0.25) k.frame(s, cur, 0, end - cur, 0.05).face(0, y, end - cur, y + t, z, k.flat(c, 1));
      cur = Math.max(cur, b1);
    }
  };
  if (look === 'neon') {
    for (const s of WALLS) strip(s, Math.min(H, 2.7) - 0.3, 0.05, q.trim);
    for (let u = 2; u < k.w - 1; u += 3.6) for (let v = 1.6; v < k.d - 1; v += 3) k.box(u, H - 0.04, v, u + 0.45, H - 0.02, v + 0.09, k.flat(0xff3040, 1));
  } else if (look === 'deco') {
    const gold = k.flat(q.trim, 0.85), dark = k.paint('grain', 0x2a1c14);
    for (const s of WALLS) { strip(s, 0.02, 0.07, q.trim); strip(s, Math.min(H, 2.7) - 0.14, 0.09, q.trim); }
    // Coffered beams, gilt underneath.
    for (let u = 3; u < k.w - 1; u += 3.4) { k.box(u - 0.11, H - 0.2, 0.02, u + 0.11, H - 0.01, k.d - 0.02, dark); k.box(u - 0.04, H - 0.215, 0.02, u + 0.04, H - 0.2, k.d - 0.02, gold); }
    for (let v = 2.6; v < k.d - 1; v += 3) k.box(0.02, H - 0.17, v - 0.09, k.w - 0.02, H - 0.01, v + 0.09, dark);
    for (const s of ['front', 'back'] as const) for (let a = 2.4; a < k.w - 2; a += 4.2) {
      const y = Math.min(H, 2.7);
      if (!clear(s, a, a + 0.5, 0.07, y - 0.26)) continue;
      const f = k.frame(s, a, 0, 0.5, 0.1);
      f.face(0.1, 0.07, 0.4, y - 0.34, 0.035, k.paint('grain', 0x40301c)); for (const x of [0.15, 0.24, 0.33]) f.face(x, 0.2, x + 0.025, y - 0.46, 0.045, gold); for (const [x0, h, t] of [[0.02, y - 0.34, 0.08], [0.07, y - 0.42, 0.08]]) f.face(x0, h, 0.5 - x0, h + t, 0.05, gold);
    }
    for (const s of ['front', 'back', 'left', 'right'] as const) for (let a = 0.9; a < len(s) - 1; a += 4.2) {
      if (!clear(s, a, a + 0.3, 1.77, 2.02)) continue;
      const f = k.frame(s, a, 0, 0.3, 0.1); for (const [x, y, t] of [[0.02, 1.95, 0.07], [0.06, 1.86, 0.07], [0.1, 1.77, 0.07]]) f.face(x, y, 0.3 - x, y + t, 0.06, k.flat(0xffd890, 1));
    }
  } else {
    const steel = k.paint('metal', 0x50505a, 1.5), duct = k.paint('steel', 0x9a9ca8, 1);
    for (let u = 2.8; u < k.w - 1; u += 3.6) { k.box(u - 0.1, H - 0.24, 0.02, u + 0.1, H - 0.01, k.d - 0.02, steel); k.box(u - 0.16, H - 0.26, 0.02, u + 0.16, H - 0.24, k.d - 0.02, steel); }
    k.box(0.02, H - 0.5, 0.35, k.w - 0.02, H - 0.25, 0.75, duct); for (let u = 1; u < k.w - 0.2; u += 1.8) k.box(u, H - 0.52, 0.33, u + 0.06, H - 0.23, 0.77, steel);
    k.shape().tube(0.02, H - 0.34, k.d - 0.5, k.w - 0.02, H - 0.34, k.d - 0.5, 0.045, k.flat(0x3a3a44), 0.045, 6);
    for (const s of ['front', 'back'] as const) for (let a = 1.4, i = 0; a < k.w - 1; a += 3.6, i++) {
      if (!clear(s, a, a + 0.2, 1.05, 2.05)) continue;
      k.frame(s, a, 0, 0.2, 0.1).face(0.05, 1.05, 0.14, 2.05, 0.05, k.flat(i % 3 === 2 ? q.lights[1] : q.lights[0], 1));
    }
  }
}

/** The DJ's corner against a wall: the desk, stacks of speakers, what hangs behind and the lights over it. */
function djBooth(k: Kit, s: Spot, look: Theme['id'], q: Style, high: number) {
  if (k.plan.lot.nightspot === 'warehouse') { piece(s, 'djBooth', s.w / 2, 1.05, 2.24, 1.1, 0.92); s.person(s.w / 2, 0.35, 'staff'); return; }
  const m = s.w / 2, a = s.art, black = k.flat(0x1c1a22), front = look === 'deco' ? k.flat(0x1c140e) : look === 'rave' ? k.paint('crate', 0x6a6a74) : black;
  s.box(m - 0.9, 0, 0.75, m + 0.9, 1.02, 1.35, front, black);
  if (!k.plan.lot.nightspot && look !== 'deco') k.trim.push(() => {
    for (let i = -5; i <= 5; i++) {
      const x = m + i * 0.14, h = 0.12 + (5 - Math.abs(i)) * 0.08;
      s.face(x - 0.046, 0.57 - h / 2, x + 0.046, 0.57 + h / 2, 1.4, k.flat(q.lights[Math.abs(i) % 2], 1));
    }
  });
  if (look === 'deco') { for (let i = -3; i <= 3; i++) a.tube(m, 0.14, 1.37, m + i * 0.24, 0.85 - Math.abs(i) * 0.06, 1.37, 0.014, k.flat(q.trim, 0.9), 0.006, 4); s.face(m - 0.9, 0.95, m + 0.9, 1.02, 1.37, k.flat(q.trim, 1)); }
  else s.face(m - 0.85, 0.12, m + 0.85, 0.18, 1.37, k.flat(q.lights[0], 1));
  for (const x of [m - 0.7, m + 0.25]) { a.block(x, 1.02, 0.85, x + 0.45, 1.08, 1.27, k.flat(0x2a2a30)); a.lathe(x + 0.2, 1.08, [[0.15, 1.08], [0.15, 1.095], [0.05, 1.095], [0, 1.1]], [black, k.flat(0x101014), k.flat(q.lights[1], 1), black], 12); }
  s.person(m, 0.45, 'staff');
  for (const x of [m - 1.65, m + 1.05]) if (x >= -0.01 && x + 0.6 <= s.w + 0.01) { M.speaker(a, x, 0.05, 0.6, 1.0, 0.5); M.speaker(a.at(0, 1.0, 0), x + 0.05, 0.05, 0.5, 0.75, 0.45); s.solid(x, 0, 0, x + 0.6, 1.75, 0.55); }
  if (look === 'deco') {
    // A gilt sunburst behind the desk.
    for (let i = -3; i <= 3; i++) { const h = 2.3 - Math.abs(i) * 0.16; s.face(m + i * 0.27 - 0.06, 1.1, m + i * 0.27 + 0.06, h, 0.04, k.flat(q.trim, 0.9)); s.face(m + i * 0.27 - 0.11, h, m + i * 0.27 + 0.11, h + 0.07, 0.045, k.flat(q.trim, 1)); }
  } else {
    s.face(m - 0.95, 1.35, m + 0.95, 2.15, 0.03, k.flat(0x14121a));
    for (let i = 0; i < 11; i++) { const h = 0.12 + ((i * 7 + 3) % 6) * 0.1; s.face(m - 0.85 + i * 0.155, 1.42, m - 0.74 + i * 0.155, 1.42 + h, 0.05, k.flat(look === 'rave' ? q.lights[i % 2] : q.lights[i % 3], 1)); }
  }
  const y = Math.min(high, 3.4) - 0.22;
  s.box(0.05, y, 1.5, s.w - 0.05, y + 0.08, 1.58, k.paint('metal', 0x6a6c76), undefined, false);
  for (let i = 0; i < 4; i++) { const x = 0.25 + (i * (s.w - 0.5)) / 3; a.tube(x, y, 1.54, x, y - 0.18, 1.66, 0.06, k.flat(0x24262a), 0.09, 7); a.tube(x, y - 0.17, 1.65, x, y - 0.19, 1.67, 0.08, k.flat(q.lights[i % 3], 1), 0.08, 7, true); }
}

/** One of the club models in a spot: its middle at x, z, with a box to bump into of w by h by d. */
function piece(s: Spot, key: ClubPiece, x: number, z: number, w = 0, h = 0, d = 0, y = 0) {
  CLUB_PIECES[key](s.art.at(x, y, z)); if (w) s.solid(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2);
}
/** What gives each of the newer kinds of club its own look. It goes in first, so that it has its pick of the floor. */
function fittings(k: Kit, way: number, guests: Guests) {
  const kind = k.plan.lot.nightspot; if (!kind) return;
  const by = (w: number, d: number, h: number, sides: Side[]) => k.against(w, d, h, 0.5, sides);
  const hang = (key: ClubPiece, u: number, v: number, tall: number) => { const s = k.frame('front', u, v, 0.01, 0.01); CLUB_PIECES[key](s.art.at(0, k.ceil - tall, 0)); };
  if (kind === 'supper') {
    const st = by(4.1, 2.1, 1, ['right', 'left']); if (st) {
      piece(st, 'stage', 2.05, 1.05); st.solid(0, 0, 0, 4.1, 0.32, 2.05);
      // Somebody sings on the boards.
      M.microphone(st.art, 2.05, 0.32, 1.45); st.person(2.05, 1.1, 'guest'); k.people[k.people.length - 1].y += 0.32;
    }
    const p = by(1.7, 2.4, 1, ['front', 'back']); if (p) piece(p, 'piano', 0.85, 1.2, 1.55, 1.2, 2.2);
    if (k.free(way + 0.8, k.d - 1.8, way + 1.9, k.d - 0.9)) { k.claim(way + 0.8, k.d - 1.8, way + 1.9, k.d - 0.9); const h = k.frame('back', way + 0.8, 0.9, 1.1, 0.9); piece(h, 'hostStand', 0.55, 0.45, 0.98, 1.1, 0.7); }
    for (let i = 0, n = Math.max(3, Math.min(4, Math.round(k.w / 4))); i < n; i++) hang('chandelier', (k.w * (i + 0.75)) / (n + 0.5), k.d * 0.5, 0.7);
  } else if (kind === 'warehouse') {
    hang('truss', k.w * 0.6, k.d * 0.5, 0.98); lampHeads(k.frame('front', k.w * 0.6, k.d * 0.5, 0.01, 0.01).art.at(0, k.ceil - 0.69, 0));
    const big = k.plan.lot.bigClub;
    if (big && k.w > 14) { hang('truss', k.w * 0.3, k.d * 0.5, 0.98); lampHeads(k.frame('front', k.w * 0.3, k.d * 0.5, 0.01, 0.01).art.at(0, k.ceil - 0.69, 0)); }
    for (let i = 0; i < (big ? 4 : 2); i++) { const s = by(1.2, 0.9, 2.6, ['right', 'left', 'front']); if (s) piece(s, 'speakerStack', 0.6, 0.45, 1.1, 2.6, 0.77); }
  } else {
    const c = by(2.8, 1.4, 2, ['left', 'front', 'back']); if (c) { piece(c, 'coatCheck', 1.4, 0.75, 2.68, 1.1, 0.7); if (guests(1)) c.person(0.6, 0.45, 'staff'); }
    for (const du of [-2.9, 0.8]) if (k.free(way + du, k.d - 1.5, way + du + 2.1, k.d - 1.2)) { k.claim(way + du, k.d - 1.5, way + du + 2.1, k.d - 1.2); piece(k.frame('back', way + du, 1.2, 2.1, 0.33), 'velvetRope', 1.05, 0.17, 2.02, 1.05, 0.2); }
    const n = by(2.2, 0.4, 1.4, ['right', 'front', 'left']); if (n) piece(n, 'neon', 1.1, 0.14, 0, 0, 0, 1.1);
  }
}

/** As much as the corner's extras may bring the floor to, leaving room for what is drawn after the club. */
const MOST = 11400;

/** Where the salt contact's corner is in a building, in lot metres, so they and their men can stand by it. */
export const SALT_CORNERS = new WeakMap<Lot, { u0: number; u1: number; v0: number; v1: number }>();

/**
 * The corner the salt contact holds court in, at the far end of their cellar club from the door: a leather sofa with a
 * painting over it, a marble table on a rug, an armchair at each end. It takes its floor first, so it stands where booths
 * or the roped platform would have. What it returns adds the drinks and the lamp, once the rest of the club is in.
 */
function saltLounge(k: Kit): (() => void) | undefined {
  let w = 4.3, d = 2.5, s = k.against(w, d, 1.4, 0.5, ['front']);
  if (!s) s = k.against(w, d, 1.4, 0.3, ['left', 'right']);
  if (!s) { w = 2.9; s = k.against(w, d, 1.4, 0.3, ['front', 'left', 'right']); }
  if (!s) return;
  const a = s.art, m = w / 2;
  UPSCALE.sofa(a.at(m, 0, 0.56));
  s.solid(m - 1.32, 0, 0.04, m + 1.32, 0.87, 1.08);
  const f = lotFrame(k.plan.lot), [ox, oz] = f.at(0, 0), local = ([x, z]: [number, number]) => [(x - ox) * f.rx + (z - oz) * f.rz, (x - ox) * f.nx + (z - oz) * f.nz];
  const [au, av] = local(s.at(0, 0)), [bu, bv] = local(s.at(w, d + 0.9));
  SALT_CORNERS.set(k.plan.lot, { u0: Math.min(au, bu), u1: Math.max(au, bu), v0: Math.min(av, bv), v1: Math.max(av, bv) });
  const spot = s;
  return () => {
    if (w > 4) for (const [x, turn] of [[0.55, Math.PI / 2], [w - 0.55, -Math.PI / 2]]) { if (k.drawn + 525 > MOST) break; UPSCALE.armchair(spot.art.at(x, 0, 1.75, turn)); spot.solid(x - 0.53, 0, 1.18, x + 0.53, 0.87, 2.32); }
    // The biggest halls have no detail to spare for all of it.
    if (k.drawn + 170 <= MOST) { UPSCALE.coffeeTable(a.at(m, 0, 1.75)); spot.solid(m - 0.81, 0, 1.33, m + 0.81, 0.46, 2.17); }
    if (k.drawn + 60 <= MOST) UPSCALE.art(a.at(m, 1.3, 0));
    if (k.drawn + 450 <= MOST) UPSCALE.rug(a.at(m, 0, 1.45));
    for (const [key, x, cost] of [['drinksCart', 0.6, 750], ['floorLamp', w - 0.4, 275]] as const) {
      if (k.drawn + cost > MOST) continue;
      const at = spot.art.at(x, 0, 0.4); UPSCALE[key](at); spot.solid(x - 0.45, 0, 0.1, x + 0.45, 1.1, 0.7);
      // Solid shelves where the loose cart has panes of glass.
      if (key === 'drinksCart') { at.grounded = false; for (const y of [0.184, 0.778]) at.box(-0.41, y - 0.012, -0.235, 0.41, y - 0.002, 0.235, k.flat(0x92c7c1)); }
    }
  };
}

/** A balcony marquee facing the entrance. The lot's u axis reads right-to-left from here. */
function marquee(k: Kit, q: Style, show: Exclude<Show, 'cards'>) {
  const deck = k.room.deck;
  if (!deck) return;
  const f = lotFrame(k.plan.lot), x = k.w / 2, room = k.shape();
  const a = new Shape(room.m, ...room.world(x, deck, BALCONY), -f.rx, -f.rz, f.nx, f.nz, k.glow, true, false);
  const trim = k.flat(q.trim, 1);
  a.box(-1.72, -0.16, 0, 1.72, 0.41, 0.12, k.flat(0x100e18));
  const label = { dj: 'DANCE', cabaret: 'CABARET', live: 'LIVE' }[show];
  letters(a, label, 0, -0.04, 0.17, 0.34, k.flat(q.lights[1], 1));
  for (const y of [-0.15, 0.35]) a.face(-1.7, y, 1.7, y + 0.05, 0.17, trim);
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const u = side * (1.15 + 0.19 * i);
    a.quad([u - 0.07, 0.13, 0.17], [u, 0, 0.17], [u + 0.07, 0.13, 0.17], [u, 0.26, 0.17], trim);
  }
}

/** Light boxes on the tall side walls above the seating, clear of the balcony and stairs. */
function wallLights(k: Kit, q: Style) {
  if (!k.room.deck) return;
  for (const side of ['left', 'right'] as const) {
    const start = side === 'left' ? BALCONY + 0.4 : BALCONY + STAIR.run + 0.2;
    const span = k.d - start - 0.25;
    if (span < 2.6) continue;
    const a = k.frame(side, start + span / 2, 0, span, 0.1).art;
    const y = k.room.deck + 0.55, half = Math.min(2.8, span / 2), glow = k.flat(q.trim, 1);
    a.face(-half, y, half, y + 1.45, 0.08, k.flat(0x15111f));
    for (const h of [0.03, 1.36]) a.face(-half, y + h, half, y + h + 0.06, 0.13, glow);
    if (q === STYLES.rave) {
      for (let i = -3; i <= 3; i++) {
        const x = i * half / 4, p = k.flat(q.lights[Math.abs(i) % 2], 1);
        for (const h of [0.2, 1.24]) {
          const shift = h > 0.72 ? 0.1 : -0.1;
          a.quad([x - shift, y + 0.72, 0.14], [x + shift, y + 0.72, 0.14],
            [x + 0.26 + shift, y + h, 0.14], [x + 0.26 - shift, y + h, 0.14], p);
        }
      }
    } else {
      for (let i = -6; i <= 6; i++) {
        const x = i * half / 7, deco = q === STYLES.deco;
        const h = deco ? 1.1 - Math.abs(i) * 0.13 : 0.28 + ((i + 6) * 5 % 8) * 0.1;
        a.face(x - half / 22, y + 0.18, x + half / 22, y + 0.18 + h, 0.13, deco ? glow : k.flat(q.lights[Math.abs(i) % 3], 1));
      }
    }
  }
}

/** Reserve service space before optional platforms can take the entire wall.
 * Leave the left corner for a booth where possible and the far end for the show. */
function cellarBar(k: Kit, q: Style, guests: Guests) {
  const first = k.w >= 17 && k.d >= 7 ? 4.5 : 0.2;
  for (const width of [Math.min(3.8, k.w * 0.29), 2.6, 2.2]) {
    if (width < 2.2) continue;
    for (let x = k.w - 2.75 - width; x >= first; x -= 0.25) {
      if (!k.free(x, 0, x + width, 2.55)) continue;
      k.claim(x, 0, x + width, 2.55);
      bar(k, k.frame('front', x, 0, width, 2.4), q, guests);
      return;
    }
  }
}

/** Group tables against a wall, facing into the room, with a shared clear aisle.
 * Only fill bays that are still free after the stairs, stage and dance floor. */
function listeningBooths(k: Kit, q: Style, guests: Guests) {
  const count = k.d > 8 ? 2 : 1;
  for (const side of ['left', 'right'] as const) {
    for (let n = count; n > 0; n--) {
      const width = n * 2;
      for (let v = 0.25; v + width < k.d; v += 0.25) {
        const x = side === 'left' ? 0 : k.w - 2.1;
        if (!k.free(x, v, x + 2.1, v + width)) continue;
        k.claim(x, v, x + 2.1, v + width);
        for (let i = 0; i < n; i++) {
          const s = k.frame(side, v + 2 * i, 0, 1.96, 1.15);
          booth(k, s, q.leather, q.wood);
          if (guests(1)) atBooth(s, 'guest', i);
          // A recessed wall panel and a shaded light for each table.
          s.face(0.14, 1.21, 1.82, 2.23, 0.05, k.paint('fabric', q.carpet, 1));
          for (const y of [1.23, 2.15]) s.face(0.16, y, 1.8, y + 0.05, 0.09, k.flat(q.trim, 1));
          s.art.box(0.84, 1.61, 0.05, 1.12, 1.85, 0.24, k.flat(q.lights[i], 1));
          s.art.box(0.78, 1.85, 0.05, 1.18, 1.92, 0.29, k.flat(q.post));
        }
        return;
      }
    }
  }
}

/** Adjacent panels share a height, with no second surface under the luminous inlays. */
function dancePanels(k: Kit, q: Style, u: number, v: number, w: number, d: number, nx: number, nz: number, lit: boolean) {
  const a = k.shape(), trim = k.flat(q.trim, 1);
  const panel = (x: number, z: number, x1: number, z1: number, p: ReturnType<Kit['flat']>) =>
    a.quad([x, 0.032, z1], [x1, 0.032, z1], [x1, 0.032, z], [x, 0.032, z], p);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = u + i * w, z = v + j * d;
    if (!k.free(x, z, x + w, z + d)) continue;
    const light = lit && (i + j) % 2 === 0;
    const p = light ? k.flat(q.lights[(i + j * 2) % 3], 1) : k.paint('grain', (i + j) % 2 ? q.wood : q.carpet, 1.2, 0.86);
    panel(x + 0.1, z + 0.1, x + w - 0.1, z + d - 0.1, p);
    if (i === 0) panel(x, z + 0.08, x + 0.065, z + d - 0.08, trim);
    if (i === nx - 1) panel(x + w - 0.065, z + 0.08, x + w, z + d - 0.08, trim);
    if (j === 0) panel(x, z, x + w, z + 0.065, trim);
    if (j === nz - 1) panel(x, z + d - 0.065, x + w, z + d, trim);
  }
}

/** A lit patch of floor with people dancing on it. Nothing stands on it, and anybody may walk over it. */
function danceFloor(k: Kit, u0: number, v0: number, u1: number, v1: number, q: Style, guests: Guests, lit = true) {
  if (u1 - u0 < 1.4 || v1 - v0 < 1.4) return;
  const n = Math.round((u1 - u0) / 1.1), m = Math.round((v1 - v0) / 1.1), w = (u1 - u0) / n, d = (v1 - v0) / m;
  const cellar = !k.plan.lot.nightspot;
  if (cellar) dancePanels(k, q, u0, v0, w, d, n, m, lit);
  else if (lit) for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) if ((a + b) % 2 === 0) k.box(u0 + a * w + 0.08, 0.022, v0 + b * d + 0.08, u0 + (a + 1) * w - 0.08, 0.03, v0 + (b + 1) * d - 0.08, k.flat(q.lights[(a * 2 + b) % 3], 0.5));
  for (let i = guests(6); i--;) {
    const u = u0 + 0.35 + k.rng.next() * (u1 - u0 - 0.7), v = v0 + 0.35 + k.rng.next() * (v1 - v0 - 0.7);
    const dx = lit ? k.rng.next() - 0.5 : k.room.deck ? 0 : 1, dz = lit ? k.rng.next() - 0.5 : k.room.deck ? -1 : 0;
    if (cellar && !k.free(u - 0.3, v - 0.3, u + 0.3, v + 0.3)) continue;
    k.person(u, v, lit || i % 2 ? 'dancer' : 'guest', dx, dz);
  }
  k.claim(u0, v0, u1, v1);
  k.light((u0 + u1) / 2, (v0 + v1) / 2, 2.3, 1);
}

/** A long bar with bottles behind it, stools in front and staff between. It is 1.9 deep, with the stools in 0.6 more. */
function bar(k: Kit, s: Spot, q: Style, guests: Guests) {
  const w = s.w, top = k.paint('grain', q.wood), lit = k.flat(q.trim, 1);
  const kind = k.plan.lot.nightspot;
  if (kind === 'warehouse' || kind === 'supper') {
    // A bar of pallets and drums in a warehouse, and a tall back bar behind the counter up high.
    if (kind === 'warehouse') piece(s, 'palletBar', w / 2, 1.45, Math.min(w, 3.18), 1.1, 0.9);
    else { s.box(0, 0, 1.3, w, 1.08, 1.85, top, top); piece(s, 'backBar', w / 2, 0.3, Math.min(w, 3.16), 2.7, 0.56); }
    for (let x = 0.4; x < w - 0.3; x += 0.85) M.stool(s.art, x, 2.15, 0.74, q.seat);
    s.person(w * 0.3, 0.8, 'staff'); for (let x = 0.4; x < w - 0.3; x += 1.7) if (guests(1)) s.sitter(x, 2.15, 'guest', 0, -1, 0.74);
    return;
  }
  s.box(0, 0, 1.3, w, 1.08, 1.85, k.paint('grain', q.wood), k.paint('grain', q.wood));
  if (!kind) {
    // Reuse the five brass dividers as the trim between backlit panels.
    for (let i = 0; i < 5; i++) {
      const x = 0.08 + i * (w - 0.16) / 5;
      s.face(x - 0.018, 0.24, x + 0.018, 0.91, 1.89, k.flat(q.post, 0.9));
    }
    k.trim.push(() => counterLights(s, q.look, q));
    const brass = k.flat(q.post, 0.9);
    for (const x of [0.35, w - 0.35]) {
      const top = k.room.deck ? k.room.deck - 0.16 : k.ceil;
      s.art.box(x - 0.024, 2.08, 1.54, x + 0.024, top, 1.59, brass);
      s.art.lathe(x, 1.56, [[0.19, 1.94], [0.09, 2.1], [0, 2.1]], k.flat(q.trim, 1), 6);
      s.art.box(x - 0.08, 1.87, 1.48, x + 0.08, 1.96, 1.64, k.flat(q.lights[1], 1));
    }
  }
  for (const y of [0.15, 0.98]) s.face(0.05, y, w - 0.05, y + 0.05, 1.87, lit);
  s.box(0, 0, 0, w, 0.9, 0.35, top); s.face(0.05, 0.95, w - 0.05, 2.1, 0.04, k.paint('bottles', 0xffffff, 1.2, 1));
  for (let i = 0; i < Math.min(8, w * 2); i++) {
    const color = k.rng.pick([0x2f6a3c, 0xb87830, 0xd0e0e0, 0x7a2a20, 0x3050a0]);
    if (kind) M.bottle(s.art, 0.25 + i * 0.45, 0.9, 0.2, color, 0xe8e0c8, 0.28);
    else {
      // A standard bottle has 13 triangles per side. Give its savings to the
      // lights only after all budget-sensitive tables and guests are placed.
      const before = k.drawn;
      shelfBottle(s.art, 0.25 + i * 0.45, color);
      k.layoutOffset += 13 * (s.art.lite ? 6 : 7) - (k.drawn - before);
    }
  }
  s.face(0, 2.1, w, 2.18, 0.08, lit); if (q === STYLES.deco) for (const [x, h] of [[0.5, 0.1], [0.3, 0.2], [0.12, 0.28]]) s.face(w / 2 - x, 2.1 + h, w / 2 + x, 2.18 + h, 0.07, lit);
  for (let x = 0.4; x < w - 0.3; x += 0.85) M.stool(s.art, x, 2.1, 0.74, q.seat);
  s.person(w * 0.3, 0.8, 'staff'); if (w > 4) s.person(w * 0.75, 0.8, 'staff');
  for (let x = 0.4, i = 0; x < w - 0.3; x += 1.7, i++) if (guests(1)) s.sitter(x, 2.1, 'guest', 0, -1, 0.74);
}

/** A curved booth's worth of leather: a back and two ends round a low table with a bottle on ice. 2.2 by 1.5. */
function sofas(k: Kit, s: Spot, look: Theme['id'], q: Style, guests: Guests) {
  if (k.plan.lot.nightspot === 'supper') {
    piece(s, 'banquette', 1.1, 0.62); s.solid(0, 0, 0, 2.2, 1.1, 0.4); piece(s, 'lampTable', 1.1, 1.05, 0.7, 0.75, 0.7);
    if (guests(1)) s.sitter(0.55, 0.5, 'guest', 0, 1, 0.48); if (guests(1)) s.sitter(1.65, 0.5, 'guest', 0, 1, 0.48); return;
  }
  const p = k.paint('cloth', q.leather), a = s.art;
  s.box(0, 0, 0, 2.2, 0.42, 0.5, p); s.box(0, 0.42, 0, 2.2, 1.05, 0.16, p);
  for (const x of [0, 1.75]) { s.box(x, 0, 0.5, x + 0.45, 0.42, 1.4, p); s.box(x ? 2.04 : 0, 0.42, 0.16, x ? 2.2 : 0.16, 1.05, 1.4, p); }
  if (look === 'rave') { s.face(0.45, 0.14, 1.75, 0.19, 0.52, k.flat(q.trim, 1)); }
  a.lathe(1.1, 0.95, [[0.2, 0], [0.04, 0.04], [0.04, 0.6], [0.4, 0.62], [0.4, 0.66], [0, 0.66]], k.paint('grain', q.wood), 12); s.solid(0.75, 0, 0.62, 1.45, 0.66, 1.3);
  a.lathe(1.02, 0.95, [[0.08, 0.66], [0.11, 0.84], [0.09, 0.83], [0, 0.8]], k.flat(0xd0d4dc), 8); M.bottle(a, 1.02, 0.72, 0.95, 0x2f6a3c, 0xe8e0c8, 0.3);
  a.lathe(1.3, 1.05, [[0.05, 0.66], [0.008, 0.68], [0.008, 0.76], [0.035, 0.84], [0, 0.78]], k.flat(0xd8e8f0, 0.9), 7);
  if (look !== 'neon') a.lathe(1.2, 0.75, [[0.05, 0.66], [0.02, 0.76], [0.08, 0.76], [0.05, 0.86], [0, 0.86]], k.flat(look === 'deco' ? 0xffc870 : q.lights[0], 1), 8);
  if (guests(1)) s.sitter(0.65, 0.3, 'guest', 0, 1, 0.45); if (guests(1)) s.sitter(1.6, 0.3, 'guest', 0, 1, 0.45);
}

/** A rope on brass posts between two points, which nobody can walk through. */
function rope(k: Kit, q: Style, u0: number, v0: number, u1: number, v1: number, y: number) {
  const a = k.shape(), len = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(len / 1.15)), post = k.flat(q.post, 0.8), red = k.flat(q.rope, 0.7);
  if (len < 0.3) return;
  for (let i = 0; i <= n; i++) {
    const u = u0 + ((u1 - u0) * i) / n, v = v0 + ((v1 - v0) * i) / n;
    a.lathe(u, v, [[0.11, y], [0.11, y + 0.03], [0.03, y + 0.05], [0.028, y + 0.92], [0.06, y + 0.96], [0, y + 1.01]], post, 7);
    if (i < n) { const u2 = u0 + ((u1 - u0) * (i + 1)) / n, v2 = v0 + ((v1 - v0) * (i + 1)) / n, mu = (u + u2) / 2, mv = (v + v2) / 2; a.tube(u, y + 0.9, v, mu, y + 0.72, mv, 0.025, red, 0.025, 5); a.tube(mu, y + 0.72, mv, u2, y + 0.9, v2, 0.025, red, 0.025, 5); }
  }
  k.block(Math.min(u0, u1) - 0.04, Math.min(v0, v1) - 0.04, Math.max(u0, u1) + 0.04, Math.max(v0, v1) + 0.04, y + 1);
}

/** The VIP section: a low platform against the street wall or the one with the way in, roped off, with a gap to step up through. */
function vipPlatform(k: Kit, u0: number, u1: number, depth: number, side: 'front' | 'back', look: Theme['id'], q: Style, guests: Guests) {
  const h = 0.18, back = side === 'back', w = u1 - u0, v0 = back ? k.d - depth : 0, edge = back ? v0 + 0.1 : depth - 0.1, wall = back ? k.d - 0.1 : 0.1;
  k.claim(u0 - 0.15, back ? v0 - 0.6 : 0, u1 + 0.15, back ? k.d : depth + 0.6);
  k.box(u0, 0, v0, u1, h, v0 + depth, k.flat(0x141218), k.paint('cloth', q.carpet, 1.5), true);
  const up = k.upstairs(h), n = w >= 4.8 ? 2 : 1, cell = w / n;
  for (let i = 0; i < n; i++) sofas(up, up.frame(side, u0 + i * cell + (cell - 2.2) / 2, 0, 2.2, 1.5), look, q, guests);
  if (!k.plan.lot.nightspot) k.trim.push(() => {
    for (let i = 0; i < n; i++) boothPanel(up.frame(side, u0 + i * cell + (cell - 2.2) / 2, 0, 2.2, 1.5).art, look, q);
    k.frame(side, u0, 0, w, depth).face(0.04, 0.06, w - 0.04, 0.13, depth + 0.04, k.flat(q.trim, 1));
  });
  // Ropes along the front and both ends, open in the middle of the front.
  rope(k, q, u0 + 0.1, edge, u0 + w / 2 - 0.55, edge, h); rope(k, q, u0 + w / 2 + 0.55, edge, u1 - 0.1, edge, h);
  for (const u of [u0 + 0.08, u1 - 0.08]) rope(k, q, u, Math.min(edge, wall), u, Math.max(edge, wall), h);
  if (guests(1)) up.person(u0 + w / 2, back ? v0 + 0.55 : depth - 0.55, 'staff', 0, back ? 1 : -1);
  k.light((u0 + u1) / 2, v0 + depth / 2, 2.2, 0.8);
}
/** Finds the platform a place: the longest that fits along a wall between two points, or false. */
function placeVip(k: Kit, side: 'front' | 'back', from: number, to: number, depth: number, look: Theme['id'], q: Style, guests: Guests) {
  for (const len of [5.4, 4.4, 3.4, 2.6]) for (let u = from; u + len <= to + 0.001; u += 0.4) {
    if (!k.free(u, side === 'back' ? k.d - depth : 0, u + len, side === 'back' ? k.d : depth)) continue;
    vipPlatform(k, u, u + len, depth, side, look, q, guests); return true;
  }
  return false;
}

/** A table with two chairs, out on the floor. */
function tables(k: Kit, q: Style, n: number, guests: Guests) {
  for (let i = 0; i < n; i++) { if (!k.plan.lot.nightspot && k.drawn > 10100) return; const c = k.middle(1.7, 0.7, 0.45); if (!c) return; if (k.plan.lot.nightspot === 'supper') { piece(c, 'lampTable', 0.85, 0.35, 0.9, 0.75, 0.6); if (guests(1)) atTable(c, 'guest', i); continue; } table(k, c, q.seat, q.wood); if (guests(1)) atTable(c, 'guest', i); }
}

/** The pool corner: the table, and in a dive a machine or two beside it. */
function poolCorner(k: Kit, look: Theme['id'], u1: number) {
  for (let t = 0; t < 14; t++) { const u = 0.5 + k.rng.next() * Math.max(0, u1 - 3.3), v = 0.6 + k.rng.next() * Math.max(0, k.d - 2.5); if (!k.free(u - 0.45, v - 0.45, u + 2.75, v + 1.75)) continue; k.claim(u - 0.3, v - 0.3, u + 2.6, v + 1.6); pool(k, k.frame('back', u, k.d - v - 1.3, 2.3, 1.3)); break; }
  if (look === 'neon') for (let i = 0; i < 3; i++) { const c = k.against(0.75, 0.8, 2, 0.7, ['left', 'front']); if (c) arcade(k, c); }
  else if (look === 'rave') for (const c of [k.against(1.3, 0.1, 2.2, 0, ['left', 'front'])]) if (c) { const g = k.flat(q_green, 1), a = c.art; for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; a.tube(0.65 + Math.cos(t) * 0.45, 1.6 + Math.sin(t) * 0.45, 0.05, 0.65 + Math.cos(t + 0.4) * 0.45, 1.6 + Math.sin(t + 0.4) * 0.45, 0.05, 0.022, g, 0.022, 4); } for (const x of [0.48, 0.77]) c.face(x, 1.68, x + 0.07, 1.82, 0.05, g); for (const [x0, y] of [[0.4, 1.46], [0.52, 1.39], [0.66, 1.39], [0.8, 1.46]]) c.face(x0, y, x0 + 0.12, y + 0.05, 0.05, g); }
}
const q_green = 0x80ff40;

/** How much detail the extras of a large club stop at: on its main floor, and in the lounge behind. */
const BIG = 9000, LOUNGE = 3600;
/** Behind the stairs of a large club: a bar of its own, booths and tables, away from the floor. */
function lounge(k: Kit, look: Theme['id'], q: Style, guests: Guests) {
  k.claim(0, 0, k.w, 1.1);
  const b = Math.min(4.6, k.w - 1); if (b >= 2.6) { const s = k.against(b, 2.5, 0.8, 0, ['back']); if (s) bar(k, s, q, guests); }
  for (let i = 0; i < Math.max(2, Math.floor(k.w / 4)) && k.drawn < LOUNGE; i++) { const c = k.against(2.2, 1.5, 0.7, 0.2, ['back', 'left', 'right']); if (c) sofas(k, c, look, q, guests); }
  for (let i = 0; i < Math.floor((k.w * k.d) / 16) + 1 && k.drawn < LOUNGE; i++) tables(k, q, 1, guests);
}

/**
 * The main floor of a large warehouse club. The dance floor is the middle of it, lit from underneath and above, with the DJ
 * up on a riser at the far end and the screen behind them. The bar, standing drums and pallet seats fill the near end.
 */
function rave(k: Kit, q: Style, guests: Guests) {
  const lit = (i: number, glow = 1) => k.flat(q.lights[i % 3], glow), a = k.shape(), mid = (k.d - 0.6) / 2 + 0.1;
  // The riser across the far end, the decks on it, and a wall of level meters behind.
  const deep = 2.3, span = Math.min(k.d - 1.3, 8), v0 = Math.max(0.1, mid - span / 2), stage = k.frame('right', v0, 0, span, deep);
  k.claim(k.w - deep, v0, k.w, v0 + span); k.block(k.w - deep, v0, k.w, v0 + span, 1.2);
  stage.box(0, 0, 0, span, 0.34, deep, k.flat(0x15121c), k.paint('metal', 0x4a4854), false); stage.face(0, 0.24, span, 0.31, deep + 0.01, lit(0));
  CLUB_PIECES.djBooth(stage.art.at(span / 2, 0.34, 1.15)); stage.person(span / 2, 0.4, 'staff'); k.people[k.people.length - 1].y += 0.34;
  for (let i = 0, n = Math.floor((span - 0.4) / 0.26); i < n; i++) { const x = 0.25 + i * 0.26, h = 1.45 + (((i * 7) % 11) / 11) * (k.ceil - 1.65); stage.face(x, 1.35, x + 0.17, h, 0.03, lit(i)); }
  if (span >= 4.6) for (const x of [0.65, span - 0.65]) CLUB_PIECES.speakerStack(stage.art.at(x, 0.34, 0.55));
  // The floor: every tile lit, a bright edge all round, and a post of light at each corner.
  const u1 = k.w - deep - 0.25, u0 = Math.max(k.w * 0.36, u1 - 11), f0 = 0.55, f1 = k.d - 1.25, n = Math.round((u1 - u0) / 1.1), m = Math.max(3, Math.round((f1 - f0) / 1.1)), w = (u1 - u0) / n, d = (f1 - f0) / m;
  k.claim(u0, f0, u1, f1);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.box(u0 + i * w + 0.05, 0.022, f0 + j * d + 0.05, u0 + (i + 1) * w - 0.05, 0.032, f0 + (j + 1) * d - 0.05, lit(i + j * 2, (i + j) % 2 ? 0.6 : 1), undefined, false);
  for (const [u, v, c] of [[u0, f0, 0], [u0, f1, 1], [u1, f0, 2], [u1, f1, 0]]) { k.box(u - 0.07, 0, v - 0.07, u + 0.07, k.ceil - 0.6, v + 0.07, lit(c)); k.light(u, v, 1.6, 0.8); }
  // Over it, two rigs with their lamps, rails of color, and beams fanning out from above the decks.
  for (const t of [0.28, 0.72]) { const x = u0 + (u1 - u0) * t, at = a.at(x, k.ceil - 0.98, (f0 + f1) / 2, Math.PI / 2); CLUB_PIECES.truss(at); lampHeads(at.at(0, 0.29, 0)); }
  for (const [v, c] of [[f0, 1], [f1, 2]]) k.box(u0, k.ceil - 0.12, v - 0.06, u1, k.ceil - 0.04, v + 0.06, lit(c), undefined, false);
  for (let i = 0; i < 8; i++) a.tube(k.w - deep, k.ceil - 0.25, mid, u0 + (i % 2) * 0.8, 2.35 + (i % 3) * 0.15, f0 + ((f1 - f0) * i) / 7, 0.014, lit(i), 0.014, 3);
  k.light((u0 + u1) / 2, mid, 2.4, 1.4);
  // The crowd is thickest by the decks, all turned to them.
  for (let i = guests(9); i--;) { const t = k.rng.next(); k.person(u1 - 0.5 - t * t * (u1 - u0 - 1), f0 + 0.45 + k.rng.next() * (f1 - f0 - 0.9), 'dancer', 1, k.rng.next() - 0.5); }
  // The bar along the front wall, short of the floor, with people at it.
  const b = Math.min(3.2, u0 - 0.6); let at = -1;
  for (let u = u0 - b - 0.3; u >= 0.2 && at < 0; u -= 0.4) if (k.free(u, 0, u + b, 2.5)) at = u;
  if (b >= 2.6 && at >= 0) { k.claim(at, 0, at + b, 2.5); bar(k, k.frame('front', at, 0, b, 2.4), q, guests); for (let i = guests(2); i--;) k.person(at + 0.5 + i * 1.2, 2.75, 'guest', 0, -1); }
  // Drums to stand a drink on, pallet seats, and stacks of crates, over what is left of the floor.
  for (let i = 0; i < 5 && k.drawn < BIG; i++) {
    const c = k.middle(0.7, 0.7, 0.55); if (!c) break;
    M.drum(c.art, 0.35, 0.35, [0x98432b, 0x2f5f74, 0x6a6a30][i % 3], 1.05, 0.3); c.art.can(0.35, 0.35, 0.34, 1.05, 1.09, k.flat(0x22202a), lit(i, 0.8), 10); c.solid(0, 0, 0, 0.7, 1.1, 0.7);
    if (i < 3) for (let j = guests(1); j--;) c.person(0.35, 1, 'guest', true);
  }
  for (let i = 0; i < 3 && k.drawn < BIG; i++) {
    const s = k.against(2.1, 1.5, 0.8, 0.3, ['front', 'left', 'back']); if (!s) break;
    M.pallet(s.art.at(0.05, 0, 0.05), 2, 0.8, 0xa4774b); M.pallet(s.art.at(0.05, 0.13, 0.05), 2, 0.8, 0xa4774b);
    s.box(0.1, 0.26, 0.1, 2, 0.46, 0.8, k.paint('cloth', q.leather)); s.box(0.1, 0.46, 0.1, 2, 0.95, 0.28, k.paint('cloth', q.leather));
    s.box(0.7, 0, 1.0, 1.4, 0.4, 1.45, k.paint('crate', 0x8a7a68)); s.face(0.1, 0.02, 2, 0.08, 0.86, lit(i));
    if (guests(1)) s.sitter(0.55, 0.45, 'guest', 0, 1, 0.46);
  }
  for (let i = 0; i < 3 && k.drawn < BIG; i++) {
    const s = k.against(1.3, 0.8, 1.6, 0.2, ['front', 'back', 'left']); if (!s) break;
    for (const [x, y, z] of [[0.05, 0, 0.05], [0.68, 0, 0.08], [0.35, 0.6, 0.06]]) s.box(x, y, z, x + 0.58, y + 0.6, z + 0.62, k.paint('crate', 0x9a8a74));
  }
}

export function CLUB(k: Kit) {
  const theme = CLUB_THEMES.find(t => t.wall === k.skin?.wall) ?? CLUB_THEMES[0], q = STYLES[theme.id];
  // The way in stays clear before anything is built.
  const door = k.level.openings.find(o => o.type && o.along === 'u' && Math.abs(o.v - k.room.v1) < 0.3 && o.u > k.room.u0 && o.u < k.room.u1);
  const way = door ? door.u - k.room.u0 : k.w * 0.62; k.claim(way - 0.6, k.d - 2, way + 0.6, k.d);
  // What this one puts on.
  const spot = k.plan.lot.nightspot, show = k.rng.pick<Show>(spot === 'supper' ? ['live', 'cabaret'] : spot === 'warehouse' ? ['dj', 'dj', 'live'] : ['dj', 'live', 'cabaret', 'cards']);
  // The band, the dealers and the rest of the staff count toward who fits, so fewer guests come to see them.
  // A large floor draws a crowd.
  const big = !!k.plan.lot.bigClub, hall = big && spot === 'warehouse' && !k.room.annex && !k.room.deck;
  let room = k.room.annex ? 5 : hall ? 15 : (show === 'dj' ? 10 : 7) + (big ? 3 : 0); const guests: Guests = n => { const m = Math.min(room, Math.max(0, n - (k.rng.chance(0.3) ? 1 : 0))); room -= m; return m; };
  clubRooms(k, way, guests);
  const court = k.plan.lot.salt && !k.plan.lot.nightspot && !k.bare ? saltLounge(k) : undefined;
  const two = !!k.room.deck;
  // Structural columns down the middle of the big ones. A large warehouse keeps its floor open.
  if (k.w > 13 && !hall) for (const u of [k.w / 3, (k.w * 2) / 3]) {
    const v = k.d * 0.5;
    if (!k.free(u - 0.2, v - 0.2, u + 0.2, v + 0.2)) continue;
    k.claim(u - 0.2, v - 0.2, u + 0.2, v + 0.2);
    const deco = theme.id === 'deco';
    k.box(u - 0.2, 0, v - 0.2, u + 0.2, k.ceil, v + 0.2, deco ? k.paint('grain', 0x2a1c14) : k.paint('blockwork', 0x58545e, 1.6), undefined, true);
    for (const y of deco ? [0, k.ceil - 0.2] : [1.3]) k.box(u - 0.23, y, v - 0.23, u + 0.23, y + 0.1, v + 0.23, k.flat(q.trim, 1));
    if (!spot && !k.bare) k.trim.push(() => columnLights(k, u, v, q));
  }
  trim(k, theme.id, q);
  for (let i = 0; i < 6; i++) k.lamp((((i % 3) + 0.5) * k.w) / 3, k.d * (i < 3 ? 0.28 : 0.72), 0.3, 0.3, q.lights[i % 3]);
  if (door) { const e = k.frame('back', way - 0.5, 0, 1, 0.05); e.face(0.2, 2.25, 0.8, 2.45, 0.05, k.flat(0x40e070, 1)); }
  // Yours is an empty cellar with its lights on. The rest is up to you.
  if (k.bare) return;
  if (door) {
    const bu = Math.min(k.w - 0.55, way + 0.95);
    if (bu > 0.55 && k.free(bu - 0.3, k.d - 0.85, bu + 0.3, k.d - 0.1)) k.person(bu, k.d - 0.45, 'staff', 0, -1);
  }
  if (k.room.annex) { lounge(k, theme.id, q, guests); return; }
  // Where a large club opens through to its lounge, the way stays clear.
  if (k.room.open) k.claim(Math.max(0, staffRoom(k.plan.lot) - k.room.u0), k.d - 1.1, k.w, k.d);
  if (hall) { rave(k, q, guests); return; }

  fittings(k, way, guests);
  const roomy = k.w >= 12.5 && k.d >= 7;
  if (two) {
    // Under the balcony: the bar, then the DJ or the stage, and booths along the rest of it.
    const b = Math.min(3.8, k.w * 0.3);
    // Shift past wall equipment instead of losing the entire bar. Keep the centre for the stage.
    const positions = spot || court ? [0.2] : [0.2, 0.75, 1.35];
    for (const x of positions) {
      if (!k.free(x, 0, x + b, 2.6)) continue;
      k.claim(x, 0, x + b, 2.6);
      bar(k, k.frame('front', x, 0, b, 2.4), q, guests);
      break;
    }
    if (show === 'dj') {
      // Face the dancers across the centre aisle when the full rig fits there.
      const x = k.w / 2 - 1.7;
      let dj: Spot | null;
      if (!spot && k.free(x, 0, x + 3.4, 1.9)) {
        k.claim(x, 0, x + 3.4, 1.7);
        dj = k.frame('front', x, 0, 3.4, 1.7);
      } else dj = k.against(3.4, 1.7, 0.7, 0.2, ['front']);
      if (dj) djBooth(k, dj, theme.id, q, k.room.deck! - 0.16);
    }
    else headline(k, show, theme.id, q);
    for (let i = 0; i < (court ? 0 : 3); i++) { const c = k.against(2.2, 1.5, 0.7, 0.2, ['front']); if (c) sofas(k, c, theme.id, q, guests); }
  } else if (show !== 'dj' && spot !== 'supper') headline(k, show, theme.id, q);
  if (!spot && !two && !court) cellarBar(k, q, guests);
  // Roomy enough for two metres of platform and the floor besides.
  const depth = k.d >= 7 ? 2.4 : 1.9;
  // The salt contact's corner takes the place of the roped platform.
  if (court) { /* nothing more */ }
  else if (two) placeVip(k, 'back', way + 1.2, k.w - 2.3, depth, theme.id, q, guests);
  else {
    // The widest keep a walled room as well as the platform.
    if (k.w >= 17 && k.d >= 7) vipRoom(k, 0, 3.6, 3, 'right', guests);
    // At the near end of the street wall, or failing that between the way in and the far end.
    if (!placeVip(k, 'front', 0.3, k.w * 0.55, depth, theme.id, q, guests)) placeVip(k, 'back', way + 1.2, k.w - 2.3, depth, theme.id, q, guests);
  }
  if (two) {
    if (show === 'dj' || show === 'live') {
      const inset = !spot && k.w > 13 ? k.w / 3 + 0.25 : k.w * 0.34;
      danceFloor(k, inset, BALCONY + 0.8, Math.min(k.w - 2.4, k.w - inset), Math.min(k.d - 1, BALCONY + 4.6), q, guests, show === 'dj');
    }
    k.claim(0, BALCONY - 0.7, k.w, BALCONY + 0.8);
    if (show === 'cabaret' || show === 'cards') audience(k, show, q, guests);
    if (!spot && !court && k.drawn < 9000) listeningBooths(k, q, guests);
    if (show !== 'cards' && !court && (spot || k.drawn < 9900)) poolCorner(k, theme.id, k.w * 0.34);
  } else {
    // The DJ or the show at the far end, the floor in front, and the bar along the wall beside them.
    const deep = Math.min(5.5, Math.max(2, k.w * 0.28)), end = show === 'dj' ? 2.1 : show === 'cards' ? 2.1 : 2.6;
    if (show === 'dj') { const dj = k.against(Math.min(3.4, k.d - 0.6), 1.7, 2.4, 0.3, ['right']); if (dj) djBooth(k, dj, theme.id, q, k.ceil); }
    if (show === 'dj' || show === 'live') danceFloor(k, k.w - end - deep, k.d >= 7 ? 2.7 : 2.4, k.w - end, k.d - 0.8, q, guests, show === 'dj');
    const b = Math.min(4.6, Math.max(2.6, k.w * 0.28)), at = Math.max(0.3, k.w - 2.6 - deep - b * 0.6);
    if (spot || court) for (let t = 0; t < 8; t++) {
      const u = Math.max(0.2, Math.min(k.w - b - 2, at - t * 0.6));
      if (!k.free(u, 0, u + b, 2.5)) continue;
      k.claim(u, 0, u + b, 2.5);
      bar(k, k.frame('front', u, 0, b, 2.4), q, guests);
      break;
    }
    for (let i = 0; i < (court ? 0 : roomy && show === 'dj' ? 2 : 1); i++) { const c = k.against(2.2, 1.5, 0.7, 0.4, ['front', 'left']); if (c) sofas(k, c, theme.id, q, guests); }
    if (show === 'cabaret' || show === 'cards') audience(k, show, q, guests);
    if (show !== 'cards' && !court && k.drawn < 10600) poolCorner(k, theme.id, k.w * 0.5);
  }
  if (big) {
    // More of the floor taken up with people, then booths, tables and a second bar, as far as the room's detail goes.
    const more = () => k.drawn < BIG;
    danceFloor(k, k.w * 0.3, 2.9, k.w * 0.55, k.d - 1.3, q, guests, false);
    for (let i = 0; i < 3 && more(); i++) { const c = k.against(2.2, 1.5, 0.7, 0.4, ['front', 'left', 'right', 'back']); if (c) sofas(k, c, theme.id, q, guests); }
    if (more()) { const b = k.against(3.4, 2.5, 0.8, 0.4, ['left', 'right', 'back']); if (b) bar(k, b, q, guests); }
    if (more()) tables(k, q, 3, guests);
  }
  if (!two && !spot && !court && k.drawn < 9450) listeningBooths(k, q, guests);
  if (show === 'live' && !court) soundAndMerch(k, q, guests);
  if (!court && (show === 'dj' || (show === 'live' && k.drawn < 10600)))
    tables(k, q, Math.round((k.w * k.d) / 60) + 1, guests);
  court?.();

  if (!spot && k.drawn < 10400) {
    // The suspended table lamps occupy this sight line in card rooms.
    if (show !== 'cards') marquee(k, q, show);
    wallLights(k, q);
  }
  if (!spot) {
    const layoutCost = k.drawn;
    k.layoutOffset = 0;
    if (k.drawn < 11000) {
      cellarLights(k, theme.id, q);
      for (const finish of k.trim) finish();
    }
    k.layoutOffset = layoutCost - k.drawn;
  }
}
