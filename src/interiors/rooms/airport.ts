import { Shape } from '../../render/shape';
import { letters } from '../../render/sights';
import type { RoomKind } from '../../world/interior';
import type { Decorator, Kit, Skin } from '../kit';

/**
 * The airfield's terminal: the hall with its ticket counter, the way through security to the apron, and baggage claim.
 * Everything has its own place, so the numbers are lot metres, as `TERMINAL` and the staff's spots in `layAirport` are.
 */
export const AIRPORT_SKINS: Partial<Record<RoomKind, Skin>> = {
  concourse: { wall: { tex: 'panel', color: 0xd8d2c0, scale: 3 }, floor: { tex: 'tiles', color: 0xb4ac9c, scale: 1.8 }, glow: 0.92 },
  checkpoint: { wall: { tex: 'plaster', color: 0xb8c4cc, scale: 3 }, floor: { tex: 'tiles', color: 0x8c94a0, scale: 1.4 }, glow: 0.92 },
  baggage: { wall: { tex: 'brick', color: 0xc8c0b0, scale: 3 }, floor: { tex: 'sidewalk', color: 0x9c988e, scale: 2.4 }, glow: 0.88 },
};
const NAVY = 0x22345c, YELLOW = 0xf0c030, CASES = [0x6a2a24, 0x22345c, 0x2f5a3c, 0x3a2a20, 0x1c1d20, 0x8a6a3a, 0x5a3a7a];

/** A box by lot metres. */
function tools(k: Kit) {
  const { u0, v0 } = k.room;
  const box = (a: number, y0: number, b: number, c: number, y1: number, d: number, color: number, solid = false, glow?: number) => k.box(a - u0, y0, b - v0, c - u0, y1, d - v0, k.flat(color, glow), undefined, solid);
  // Terminal u runs west. Face lettering north towards passengers entering the hall.
  const art = k.shape().at(-u0, 0, -v0);
  const front = new Shape(art.m, ...art.world(0, 0, 0), -1, 0, 0, -1, k.glow, k.lite);
  const suitcase = (u: number, y: number, v: number, turn = false) => {
    const c = k.rng.pick(CASES), [w, d] = turn ? [0.22, 0.56] : [0.56, 0.22];
    box(u, y, v, u + w, y + 0.38, v + d, c);
    box(u + w * 0.35, y + 0.38, v + d * 0.35, u + w * 0.65, y + 0.45, v + d * 0.65, 0x18181a);
    const bag = front.at(u, y, -v - (turn ? d : 0), turn ? -Math.PI / 2 : 0);
    for (const x of [0.08, 0.43]) bag.face(x, 0, x + 0.05, 0.38, 0.018, k.flat(0x28242a));
    bag.face(0.28, 0.22, 0.37, 0.36, 0.02, k.flat(0xece2bf));
  };
  /** A row of seats with their backs toward the smaller v, and somebody in some of them. */
  const seats = (u: number, v: number, n: number, sit: number[]) => {
    box(u, 0.4, v, u + n * 0.6, 0.47, v + 0.46, NAVY, true); box(u, 0.47, v, u + n * 0.6, 0.95, v + 0.07, NAVY, true);
    for (const x of [u + 0.04, u + n * 0.6 - 0.1]) box(x, 0, v + 0.05, x + 0.06, 0.4, v + 0.4, 0x9aa0a8);
    for (let i = 0; i <= n; i++) {
      const x = u + 0.6 * i;
      box(x - 0.025, 0.47, v + 0.07, x + 0.025, 0.62, v + 0.38, 0x9199a0);
    }
    for (const i of sit) k.person(u + 0.3 + i * 0.6 - u0, v + 0.25 - v0, 'guest', 0, 1, 0.47);
  };
  const sign = (u: number, v: number, wide: number, label: string, color = NAVY, reverse = false) => {
    const half = wide / 2;
    box(u - half, 2.9, v, u + half, 3.35, v + 0.06, color, false, 1);
    for (const x of [u - half + 0.18, u + half - 0.18]) box(x, 3.35, v, x + 0.04, k.level.ceil, v + 0.04, 0x454852);
    const panel = front.at(u, 0, reverse ? -v - 0.06 : -v, reverse ? Math.PI : 0);
    letters(panel, label, 0, 2.99, 0.035, 0.27, k.flat(0xfff9da, 1));
    panel.face(-half, 2.9, half, 2.94, 0.035, k.flat(YELLOW, 1));
  };
  return { box, suitcase, seats, sign, front, art };
}

const concourse: Decorator = k => {
  const { box, suitcase, seats, sign, front, art } = tools(k);
  for (const u of [4.5, 11, 17, 23.5]) k.lamp(u - k.room.u0, 4 - k.room.v0, 1.4, 0.35, 0xf4f8ff);
  // The ticket counter, with the clerk between it and the wall, scales for bags and the departure board above.
  box(19.6, 0, 2.3, 26, 1.1, 2.85, 0x7a5438, true); box(19.5, 1.1, 2.22, 26.1, 1.17, 2.93, 0x3c4450); box(19.6, 0.85, 2.85, 26, 0.95, 2.87, YELLOW);
  for (const u of [20.4, 24.6]) { box(u, 1.17, 2.32, u + 0.4, 1.5, 2.66, 0x26282e); box(u + 0.04, 1.21, 2.66, u + 0.36, 1.46, 2.69, 0x70c8a0, false, 1); }
  box(18.9, 0, 2.3, 19.5, 0.18, 2.9, 0x8a9098, true); suitcase(18.95, 0.18, 2.5); sign(22.8, 2.5, 3.6, 'TICKETS', NAVY, true);
  // Departures, on the back wall beside the way to baggage claim.
  box(8.6, 1.7, 7.9, 13.4, 3.4, 7.96, 0x14161c, false, 0.9);
  const board = front.at(11, 0, -7.9);
  board.face(-2.4, 2.97, 2.4, 3.4, 0.03, k.flat(NAVY));
  letters(board, 'DEPARTURES', 0, 3.04, 0.06, 0.29, k.flat(0xfff6e0, 1));
  for (const [i, status] of ['BOARDING', 'ON TIME', 'DELAYED'].entries()) {
    const y = 2.63 - i * 0.39;
    letters(board, ['JW 104', 'JW 208', 'JW 315'][i], -1.52, y, 0.04, 0.24, k.flat(0xffc450, 1));
    letters(board, status, 1.18, y, 0.04, 0.24, k.flat([0x76edb0, 0xffc450, 0xff7450][i], 1));
  }
  // Seats to wait on, a vending machine, potted plants and a trolley with somebody's luggage.
  seats(2, 2.4, 6, [0, 3]); seats(2, 4.6, 6, [2, 5]); seats(8, 2.4, 6, [1]);
  box(0.3, 0, 6.4, 1.3, 2, 7.2, 0xa83038, true); box(1.3, 0.6, 6.5, 1.32, 1.8, 7.1, 0xd0e8f0, false, 1);
  const vending = front.at(1.34, 0, -6.8, Math.PI / 2);
  vending.face(-0.26, 0.72, 0.26, 1.45, 0, k.flat(0x1c2634));
  letters(vending, 'SODA', 0, 1.54, 0, 0.16, k.flat(0xaa2828));
  for (let i = 0; i < 4; i++) vending.face(-0.2, 0.8 + i * 0.16, 0.16, 0.9 + i * 0.16, 0.025, k.flat([0xe07132, 0x449452, 0x4588bd, 0xc0343c][i]));
  vending.face(-0.23, 0.23, 0.23, 0.46, 0, k.flat(0x17191e));
  for (const [u, v] of [[0.6, 0.6], [27, 0.6], [16.2, 7.2]]) {
    box(u - 0.22, 0, v - 0.22, u + 0.22, 0.45, v + 0.22, 0x8a4a34, true);
    for (let i = 0; i < 10; i++) art.leaf(u, 0.44, v, i * 2.4, 0.42 - i * 0.025, 0.105, 0.42 + i * 0.06, 0.26, k.flat(i % 2 ? 0x427548 : 0x639154));
  }
  box(16.4, 0.16, 3.6, 17.5, 0.22, 4.3, 0x9aa0a8, true); box(16.4, 0.22, 3.6, 16.46, 1.1, 4.3, 0x9aa0a8); suitcase(16.55, 0.22, 3.65); suitcase(16.6, 0.22, 4.02); suitcase(16.7, 0.6, 3.8);
  for (const u of [16.52, 17.36]) for (const v of [3.7, 4.2]) art.tube(u, 0.085, v - 0.035, u, 0.085, v + 0.035, 0.085, k.flat(0x24242a), 0.085, 6, true);
  k.person(16.9 - k.room.u0, 4.8 - k.room.v0, 'guest', 0, -1); k.person(21.2 - k.room.u0, 3.6 - k.room.v0, 'guest', 0, -1);
  sign(6, 7.86, 2.4, 'SECURITY'); sign(19, 7.86, 3, 'BAGGAGE', 0x2f5a3c);
  k.claim(0, 0, k.w, k.d);
};

const checkpoint: Decorator = k => {
  const { box, suitcase, seats, sign } = tools(k);
  for (const v of [11, 16]) k.lamp(6 - k.room.u0, v - k.room.v0, 1.2, 0.35, 0xf4f8ff);
  // The walk through detector, between rails that lead to it.
  for (const u of [5.2, 6.68]) box(u, 0, 12.2, u + 0.14, 2.3, 12.7, 0x9aa0a8, true); box(5.2, 2.3, 12.2, 6.82, 2.45, 12.7, 0x9aa0a8); box(5.9, 2.32, 12.18, 6.1, 2.4, 12.2, 0x50e070, false, 1);
  box(0.25, 1, 12.42, 5.2, 1.06, 12.48, NAVY, true); box(8.3, 1, 12.42, 11.9, 1.06, 12.48, NAVY, true);
  for (const u of [0.3, 2.6, 4.9, 8.5, 10.2, 11.8]) box(u, 0, 12.4, u + 0.06, 1.05, 12.5, 0x9aa0a8, true);
  // The belt and the machine that looks into bags.
  box(7.2, 0, 10, 8.2, 0.8, 15, 0x70767e, true); box(7.26, 0.8, 10.05, 8.14, 0.84, 14.95, 0x1c1d20); box(7.1, 0.84, 11.8, 8.3, 1.7, 13.2, 0xc8c4b8, true); box(7.3, 0.86, 11.79, 8.1, 1.3, 13.21, 0x18181a);
  suitcase(7.4, 0.84, 10.4); suitcase(7.45, 0.84, 14.1, true); box(7.95, 0.84, 14.2, 8.15, 0.9, 14.6, 0x8a8c90);
  box(6.95, 0.95, 13.4, 7.15, 1.3, 13.9, 0x26282e); box(6.94, 1, 13.45, 6.95, 1.26, 13.85, 0x70c8a0, false, 1);
  for (const u of [5.22, 6.7]) {
    box(u, 0.08, 12.16, u + 0.1, 2.22, 12.2, NAVY);
    for (const y of [1.8, 1.95, 2.1]) box(u, y, 12.12, u + 0.1, y + 0.08, 12.16, 0x60e89a, false, 1);
  }
  for (let u = 7.32; u < 8.1; u += 0.13) box(u, 0.97, 11.74, u + 0.095, 1.3, 11.79, 0x393c44);
  box(7.1, 1.46, 11.76, 8.3, 1.54, 11.8, YELLOW);
  // Past it, somewhere to sit until the plane is ready, and the gate to the apron.
  seats(8.6, 15.8, 5, [1, 4]); seats(0.5, 15.2, 5, [3]);
  sign(6, 18.6, 2.2, 'GATE 1', 0x2f5a3c); sign(9, 9.4, 3, 'SCREENING');
  box(0.3, 1.2, 9.4, 0.34, 2.4, 11, 0xf0ece0); box(0.34, 1.6, 9.6, 0.35, 2.1, 10.8, 0xa83038);
  k.claim(0, 0, k.w, k.d);
};

const baggage: Decorator = k => {
  const { box, suitcase, seats, sign, art, front } = tools(k);
  for (const u of [16, 23]) k.lamp(u - k.room.u0, 13 - k.room.v0, 1.4, 0.35, 0xf4f8ff);
  // The carousel: a ring of belt round an island, fed by a hatch from the apron.
  box(17, 0, 12, 25.5, 0.55, 15, 0x70767e, true); box(17.15, 0.55, 12.15, 25.35, 0.6, 14.85, 0x1c1d20); box(18.2, 0.6, 13.1, 24.3, 0.85, 13.9, 0x9aa0a8);
  box(20.2, 0, 15, 22, 0.55, 18.7, 0x1c1d20, true); box(20, 0.6, 18.66, 22.2, 1.8, 18.72, 0x141416); for (let x = 20.1; x < 22; x += 0.3) box(x, 0.8, 18.6, x + 0.24, 1.8, 18.65, 0x3a3c40);
  for (const u of [17.5, 19, 21.4, 23.2, 24.5]) suitcase(u, 0.6, 12.3); for (const u of [18.2, 22.6, 24]) suitcase(u, 0.6, 14.4); suitcase(17.3, 0.6, 13, true); suitcase(24.9, 0.6, 13.3, true); suitcase(20.8, 0.55, 16); suitcase(21.1, 0.55, 17.4);
  for (let x = 17.3; x < 25.35; x += 0.32) for (const v of [12.15, 13.9]) {
    art.quad([x,0.62,v + 0.95], [x + 0.035,0.62,v + 0.95], [x + 0.035,0.62,v], [x,0.62,v], k.flat(0x494c52));
  }
  box(17, 0.38, 11.97, 25.5, 0.44, 12, YELLOW);
  box(20, 1.8, 18.55, 22.2, 1.94, 18.72, YELLOW);
  // Cases nobody has claimed, a cart to take them out on and lockers along the side.
  for (let i = 0; i < 5; i++) suitcase(12.5 + (i % 3) * 0.62, i > 2 ? 0.38 : 0, 17.9);
  box(13, 0.3, 14.6, 14.4, 0.4, 16.6, YELLOW, true); for (const v of [14.6, 16.54]) box(13, 0.4, v, 14.4, 1.1, v + 0.06, 0x8a9098);
  suitcase(13.1, 0.4, 14.8); suitcase(13.7, 0.4, 15.4, true); suitcase(13.15, 0.4, 16);
  for (const u of [13.16, 14.24]) for (const v of [14.8, 16.4]) art.tube(u, 0.15, v - 0.06, u, 0.15, v + 0.06, 0.15, k.flat(0x24242a), 0.15, 6, true);
  for (let v = 10; v < 13.9; v += 0.65) {
    box(27, 0, v, 27.7, 1.9, v + 0.6, 0x5a6a7a, true);
    box(26.96, 1, v + 0.45, 27, 1.15, v + 0.52, 0x18181a);
    const door = front.at(26.97, 0, -v, -Math.PI / 2);
    for (const y of [1.56, 1.64, 1.72]) door.face(-0.47, y, -0.13, y + 0.04, 0, k.flat(0x242b35));
  }
  box(18, 2.35, 18.58, 24.2, 3.15, 18.79, NAVY);
  letters(front, 'BAGGAGE CLAIM', 21.1, 2.55, -18.53, 0.4, k.flat(0xfff0bf, 1));
  seats(13, 9.2, 4, [2]); sign(21, 11.6, 3, 'CLAIM 1', 0x2f5a3c);
  k.person(25.8 - k.room.u0, 11.2 - k.room.v0, 'guest', -0.3, 1); k.person(15.8 - k.room.u0, 12.4 - k.room.v0, 'guest', 1, 0.2);
  k.claim(0, 0, k.w, k.d);
};

export const AIRPORT_ROOMS: Partial<Record<RoomKind, Decorator>> = { concourse, checkpoint, baggage };
