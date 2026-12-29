import type { Clip } from '../render/peopleMotion';
import type { Body } from '../render/people';
import type { RackName } from '../render/wardrobe';
import { hashSeed, Rng, dist2, wrapAngle } from '../core/rng';
import { SIDEWALK, blockAt, groundHeight, onLot } from '../world/city';
import type { Doing, Doings } from '../world/variety';
import { SEATING } from '../world/blockScene';
import type { Reach } from '../render/peopleMotion';
import type { Point } from './acoustics';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import type { Emitter } from './hums';
import { unseen } from './schedule';

/**
 * People busy with something in the street: cooks at their carts, chess players, buskers and their crowd, dog walkers.
 * Where it can happen is laid out with the city (src/world/variety.ts). Here people are put there while the player is
 * near, a few places at a time, and taken away once nobody is looking. Nothing about them is saved.
 */
export type Item = 'guitar' | 'case' | 'broom' | 'shovel' | 'rod' | 'camera' | 'placard' | 'paper' | 'spray' | 'horn' | 'bucket' | 'cards' | 'mat' | 'can' | 'tablet';
/** Somebody's place in it. u runs along the front of the thing they are at and v out of it, in metres. They face `to`, or straight out. */
interface Role { u: number; v: number; /** Hands on something: a guitar, or two turntables. */ hands?: keyof typeof HANDS_ON; /** Raises a drink now and then. */ sips?: boolean; to?: [number, number]; seat?: number; clip?: Clip; work?: boolean; aim?: boolean; phone?: boolean; raise?: number; items?: Item[]; title: string; /** What they put on for it. Everybody picks their own from these. */ dress?: readonly RackName[]; wears?: Body['wears'] }
/**
 * Where the right and left hand go, from between the feet, so that they stay on what they are playing whatever the person's
 * height. The guitar is drawn to match in render/creatures.ts.
 */
const HANDS_ON = {
  guitar: { look: 0.3, beat: 2.6, at: (s: number): [Reach, Reach] => [{ x: 0.1, y: 0.99 + Math.sin(s * Math.PI * 2) * 0.045, z: -0.27, w: 1 }, { x: -0.37, y: 1.125, z: -0.215, w: 1, d: [-0.95, 0.31, 0], close: 0.75, r: 0.024 }] },
  decks: { look: 0.45, beat: 1.53, at: (s: number): [Reach, Reach] => [{ x: 0.3 + Math.sin(s * Math.PI * 2) * 0.05, y: 1.0, z: -0.42, w: 1 }, { x: -0.3, y: 1.0 + Math.max(0, Math.sin(s * Math.PI)) * 0.04, z: -0.42, w: 1 }] },
  camera: { look: 0.05, beat: 0.45, at: (s: number): [Reach, Reach] => { const dy = Math.sin(s * Math.PI * 2) * 0.012; return [{ x: 0.105, y: 1.49 + dy, z: -0.32, w: 1, d: [0, 1, 0], close: 0.72, r: 0.032 }, { x: -0.105, y: 1.485 + dy, z: -0.33, w: 1, d: [0, 1, 0], close: 0.72, r: 0.032 }]; } },
  horn: { look: 0, beat: 1.1, at: (s: number): [Reach, Reach] => [{ x: 0.02, y: 1.38, z: -0.3, w: 1, d: [0, -1, 0.15], close: 0.85, r: 0.022 }, { x: -0.26, y: 1.16 + Math.sin(s * Math.PI * 2) * 0.13, z: -0.25, w: 0.85 }] },
};
function play(a: Actor, hands: keyof typeof HANDS_ON, t: number) { const h = HANDS_ON[hands]; a.trade = { clip: 'idle', t, low: false, reach: h.at(t * h.beat), look: h.look }; }
interface Hand { a: Actor; role: Role; /** Where they are going next, and how long until they think again. */ to: { x: number; z: number } | null; t: number; carry: boolean; corner: number }
interface Scene { spot: Doings; id: number; hands: Hand[]; t: number; /** The ball in a game of hoops, who has it, and the throw it is on. */ ball: { x: number; y: number; z: number; by: number; fly: number; from: Point | null } | null }
interface Live { scenes: Scene[]; look: number; first: boolean; /** Places where something went wrong. They stay empty until the player has gone. */ spoiled: Set<number>; ate: number }
const games = new WeakMap<Game, Live>();
/** Places that come and go, such as the looks of a block, by an id that is above those of the city's own. */
type Extras = (g: Game) => { at: Map<number, Doings>; /** Places of the city's own that are out of use. */ off: Set<number> };
let extras: Extras = () => ({ at: new Map(), off: new Set() });
export const moreSpots = (f: Extras) => { extras = f; };
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { scenes: [], look: 0, first: true, spoiled: new Set(), ate: -99 }); return s; };
/** Most people out at these places at once, and how near the player has to be for them to turn up and to stay. */
export const LIFE = { most: 16, /** More where blocks have a look, at most. */ extra: 24, near: 60, far: 78 };

/** Hours each thing goes on, from and until. Past midnight counts on from 24. */
const HOURS: Record<Doing, [number, number]> = { cart: [9, 22], news: [6, 19], busker: [10, 23], bench: [7, 22], chess: [9, 20], hoop: [9, 22], cookout: [11, 21], cafe: [7, 23], bus: [5, 25], smoke: [9, 27], camp: [17, 32], stretch: [6, 11], sweep: [7, 18], carwash: [9, 19], photo: [9, 21], payphone: [8, 26], hustle: [10, 21], preach: [9, 19], fish: [5, 20], haul: [6, 21], dig: [7, 18], garden: [7, 19], mural: [11, 28], pump: [6, 26], dogs: [6, 23], jog: [5, 22], browse: [9, 21], protest: [9, 18], jam: [12, 27], hang: [11, 27], meet: [18, 28], vendor: [9, 21], oils: [10, 22], loiter: [0, 24], rave: [20, 28], stoop: [11, 27], cards: [12, 28], backyard: [12, 28], foodline: [11, 27] };
export const going = (k: Doing, hour: number) => { const [a, b] = HOURS[k]; return (hour >= a && hour < b) || hour + 24 < b; };

/** A ring of people round a point, all facing it. */
const round = (n: number, r: number, from: number, sweep: number, of: Omit<Role, 'u' | 'v' | 'to'>, u = 0, v = 0): Role[] => Array.from({ length: n }, (_, i) => { const t = from + (n > 1 ? (i / (n - 1)) * sweep : sweep / 2); return { ...of, u: u + Math.cos(t) * r, v: v + Math.sin(t) * r, to: [u, v] as [number, number] }; });
/** What people dance to a party with. */
const DANCES = ['dance', 'salsa', 'charleston', 'twist'] as const;
/** The seats of the layout, taken. */
const sat = (kind: 'stoop' | 'cards', n: number, of: (i: number) => Omit<Role, 'u' | 'v' | 'seat'>): Role[] => SEATING[kind].slice(0, n).map(([u, v, , high], i) => ({ u, v, seat: high, ...of(i) }));
const pair = (r: Rng, of: Role): Role => ({ ...of, clip: r.pick(['talk', 'argue', 'idle', 'wait'] as const) });

/** Who takes part, and where they stand. The first is whoever it is all about. */
function cast(kind: Doing, n: number, r: Rng): Role[] {
  const P = Math.PI, talk = () => r.pick(['talk', 'wait', 'idle', 'talk'] as const);
  switch (kind) {
    case 'cart': return [{ u: -0.2, v: -0.72, work: true, title: 'the vendor', dress: ['vendor'] }, ...Array.from({ length: Math.max(1, n - 1 - r.int(0, 1)) }, (_, i): Role => ({ u: -0.3 + i * 0.75, v: 1.05 + i * 0.42, to: [-0.3 + (i - 1) * 0.75, 0.5 + i * 0.3], clip: i ? 'wait' : 'talk', title: 'the customer' }))];
    case 'news': return [{ u: 0.1, v: -0.14, title: 'the newspaper seller', dress: ['oldworld', 'bluecollar'] }, { u: -0.55, v: 1.0, to: [-0.55, 0], items: ['paper'], work: true, title: 'the reader' }];
    case 'busker': return [{ u: 0, v: 0, hands: 'guitar', items: ['guitar', 'case'], title: 'the guitarist', dress: ['artist', 'punk', 'drifter'] }, ...round(n - 1, 2.9, P * 0.22, P * 0.56, { title: 'the listener', clip: 'idle' }).map((q, i) => (i === 1 ? { ...q, clip: 'dance' as const } : q))];
    case 'bench': return r.chance(0.45) ? [{ u: 0.4, v: -0.06, seat: 0.45, items: ['paper'], work: false, title: 'the reader' }] : [{ u: -0.42, v: -0.06, seat: 0.45, clip: 'talk', title: 'the friend' }, { u: 0.42, v: -0.06, seat: 0.45, clip: 'talk', title: 'the friend' }].slice(0, n) as Role[];
    case 'chess': return [{ u: 0, v: -0.8, to: [0, 0], seat: 0.44, title: 'the chess player', dress: ['oldworld', 'casual', 'drifter'] }, { u: 0, v: 0.8, to: [0, 0], seat: 0.44, title: 'the chess player', dress: ['oldworld', 'casual', 'drifter'] }, ...(r.chance(0.5) ? [{ u: 1.15, v: 0.2, to: [0, 0] as [number, number], clip: 'wait' as const, title: 'the onlooker' }] : [])];
    case 'hoop': return Array.from({ length: n }, (_, i): Role => ({ u: (i % 2 ? 1 : -1) * 0.8, v: -0.2 + i * 0.6, to: [0, -1.4], title: 'the player', dress: ['hooper'], wears: { topColor: i % 2 ? 0xc83a30 : 0x2f5aa8, bottomColor: i % 2 ? 0x8a2420 : 0x1f3a70 } }));
    case 'cookout': return [{ u: 0, v: -0.72, work: true, title: 'the cook', dress: ['griller'] }, ...round(Math.max(1, n - 1), 1.75, P * 0.1, P * 0.7, { title: 'the neighbor' }).map(q => ({ ...q, clip: talk() }))];
    case 'cafe': return [{ u: -0.86, v: 0.2, to: [0, 0], seat: 0.46, clip: 'talk', title: 'the diner' }, { u: 0.86, v: -0.2, to: [0, 0], seat: 0.46, clip: 'talk', title: 'the diner' }].slice(0, r.chance(0.3) ? 1 : n) as Role[];
    case 'bus': return Array.from({ length: r.int(2, n) }, (_, i): Role => (i === 0 ? { u: -0.9, v: -0.12, seat: 0.48, clip: 'wait', title: 'the commuter' } : { u: -1.3 + i * 0.95, v: 0.95 + (i % 2) * 0.25, clip: 'wait', phone: i === 2, title: 'the commuter' }));
    case 'smoke': return round(n, 0.62, r.next() * 6, P * 2 * (n - 1) / n, { title: 'the regular' }).map(q => ({ ...q, clip: talk() }));
    case 'camp': return round(r.int(2, n), 0.98, r.next() * 6, P * 1.5, { title: 'the camper', work: true, dress: ['drifter'] });
    case 'stretch': return Array.from({ length: n }, (_, i): Role => ({ u: (i % 3) * 1.5 - 1.5, v: Math.floor(i / 3) * 1.8, items: ['mat'], raise: 1, title: 'the yoga class', dress: ['yoga'] }));
    case 'sweep': return [{ u: 0, v: 0, work: true, items: ['broom'], title: 'the neighbor', dress: ['home', 'casual', 'oldworld'] }];
    case 'carwash': return [{ u: 0, v: 0, work: true, items: ['bucket'], title: 'the neighbor', dress: ['home'] }];
    case 'photo': return [{ u: 0, v: 2.3, to: [0, 0], hands: 'camera', items: ['camera'], title: 'the tourist', dress: ['tourist'] }, ...Array.from({ length: n - 1 }, (_, i): Role => ({ u: (i - (n - 2) / 2) * 0.7, v: 0, to: [0, 2.3], raise: i ? 0.7 : 0, clip: 'idle', title: 'the tourist', dress: ['tourist'] }))];
    case 'payphone': return [{ u: 0, v: 0, phone: true, title: 'the caller' }];
    case 'hustle': return [{ u: 0, v: 0, work: true, items: ['cards'], title: 'the card dealer', dress: ['sharp'] }, ...round(n - 1, 1.35, P * 0.25, P * 0.5, { title: 'the onlooker' }).map(q => ({ ...q, clip: talk() }))];
    case 'preach': return [{ u: 0, v: 0, hands: 'horn', items: ['horn'], title: 'the street preacher', dress: ['preacher'] }, ...(r.chance(0.6) ? [{ u: 0.5, v: 2.4, to: [0, 0] as [number, number], clip: 'wait' as const, title: 'the listener' }] : [])];
    case 'fish': return [{ u: 0, v: 0, work: true, items: ['rod', 'bucket'], title: 'the angler', dress: ['angler'] }];
    case 'haul': return Array.from({ length: n }, (_, i): Role => ({ u: i ? 0.55 : -0.35, v: i ? 3.45 : 0.95, title: 'the loader', dress: ['dock', 'hivis', 'bluecollar'] }));
    case 'dig': return ([{ u: 3.2, v: 5.4, to: [1.5, 4.4], clip: 'argue', phone: true, title: 'the foreman', dress: ['hivis'], wears: { hatColor: 0xf4f4f0 } }, { u: 1.6, v: 4.2, to: [1.6, 3], work: true, items: ['shovel'], title: 'the builder', dress: ['hivis'] }, { u: -1.8, v: 4.6, to: [-1.8, 3], work: true, items: ['shovel'], title: 'the builder', dress: ['hivis'] }, { u: -4, v: 5.2, to: [0, 5.2], items: ['tablet'], work: true, title: 'the builder', dress: ['hivis'] }] as Role[]).slice(0, n);
    case 'garden': return [{ u: 0, v: 0, work: true, items: ['can'], title: 'the gardener', dress: ['gardener'] }];
    case 'mural': return [{ u: 0, v: 0, aim: true, items: ['spray', 'bucket'], title: 'the painter', dress: ['muralist'] }];
    case 'pump': return [{ u: 0, v: 0, work: true, title: 'the driver' }, ...(n > 1 && r.chance(0.5) ? [{ u: 1.1, v: 0.7, to: [0, 0] as [number, number], clip: 'wait' as const, title: 'the passenger' }] : [])];
    case 'dogs': return Array.from({ length: Math.min(2, n) }, (): Role => ({ u: 0, v: 0, title: 'the dog walker' }));
    case 'jog': return Array.from({ length: Math.min(2, n) }, (): Role => ({ u: 0, v: 0, title: 'the jogger', dress: ['jogger'] }));
    case 'browse': return Array.from({ length: n }, (_, i) => pair(r, { u: i * 0.75, v: 0, title: 'the shopper' }));
    case 'rave': { const crowd = ['raver', 'street', 'nightout', 'artist', 'punk'] as const; return [{ u: 0, v: -0.62, title: 'the DJ', hands: 'decks', dress: ['raver', 'street'] }, ...Array.from({ length: n - 1 }, (_, i): Role => { const row = Math.floor(i / 4), across = (i % 4) - 1.5 + (row % 2) * 0.45; return { u: across * 1.05 + (r.next() - 0.5) * 0.3, v: 1.7 + row * 1.15 + (r.next() - 0.5) * 0.35, to: r.chance(0.7) ? [0, -0.6] : [across * 1.05 + (r.next() - 0.5) * 3, 1.7 + row * 1.15], clip: r.pick(DANCES), title: 'the dancer', dress: crowd }; })]; }
    case 'stoop': return sat('stoop', n, i => ({ clip: i === 1 ? 'talk2' : talk(), sips: true, title: 'the regular', dress: ['street', 'casual', 'home', 'artist'] }));
    case 'cards': return sat('cards', n, i => ({ to: [0, 0], clip: talk(), sips: i % 2 === 0, title: 'the card player', dress: ['street', 'casual', 'oldworld', 'bluecollar'] }));
    case 'backyard': return round(n, 0.85, r.next() * 6, P * 2 * (n - 1) / n, { title: 'the regular', sips: true, dress: ['street', 'casual', 'drifter', 'nightout'] }).map((q, i) => ({ ...q, clip: i === 3 ? r.pick(DANCES) : i === 1 ? 'crossArms' as const : talk() }));
    // Two waiting for their food, one eating, and the cook out for a word.
    case 'foodline': return ([{ u: 0, v: 0, clip: 'wait', title: 'the hungry one', dress: ['casual', 'street', 'bluecollar', 'nightout'] }, { u: 0.95, v: -0.25, clip: 'talk', to: [-1, 0], title: 'the hungry one', dress: ['casual', 'street', 'artist'] }, { u: -1.5, v: 0.15, clip: 'talk', to: [0, -0.4], title: 'the food truck cook', dress: ['vendor', 'griller'] }, { u: 2, v: -0.5, clip: 'idle', sips: true, to: [1, 0], title: 'somebody eating', dress: ['casual', 'street'] }] as Role[]).slice(0, n);
    case 'jam': return [{ u: 0.6, v: -1.5, title: 'the DJ', clip: 'talk', dress: ['raver', 'street'] }, ...Array.from({ length: n - 1 }, (_, i): Role => { const t = i < 2 ? (i ? 2.5 : 0.6) : 0.2 + ((i - 2) / Math.max(1, n - 3)) * P * 0.6 + P * 0.2, d = i < 2 ? 0.7 : 2.1; return { u: Math.cos(t) * d, v: Math.sin(t) * d * (i < 2 ? 0.5 : 1), to: [0, -0.2], clip: i < 4 ? DANCES[i] : 'talk', title: i < 2 ? 'the dancer' : 'the regular', dress: ['raver', 'street', 'hooper', 'artist'] }; })];
    case 'hang': return Array.from({ length: n }, (_, i): Role => ({ u: (i - 1) * 0.72, v: (i % 2) * 0.22, to: [0, i % 2 ? 0 : 0.9], clip: i === 1 ? r.pick(DANCES) : talk(), title: 'the regular', dress: ['street', 'artist', 'raver', 'nightout'] }));
    case 'meet': return round(n, 1.05, r.next() * 6, P * 2 * (n - 1) / n, { title: 'the driver' }).map((q, i) => ({ ...q, clip: i === 2 ? r.pick(DANCES) : talk(), dress: ['street', 'mechanic', 'raver', 'punk'] }));
    case 'vendor': return [{ u: 0, v: 0, clip: 'talk', title: 'the street vendor', dress: ['vendor', 'oldworld', 'artist'] }, { u: -1.2, v: 0.75, to: [-1.1, 0], clip: 'wait', title: 'the shopper' }];
    case 'oils': return [{ u: 0, v: 0, clip: 'argue', title: 'the perfume oil man', dress: ['sharp', 'preacher'] }, { u: 1, v: 0.75, to: [0, 0], clip: 'wait', title: 'the shopper' }];
    case 'loiter': return Array.from({ length: n }, (_, i): Role => ({ u: i * 0.75, v: 0, to: i ? [0, 0] : [-0.8, 0], clip: i ? 'wait' : 'idle', title: 'somebody with nowhere to be', dress: ['drifter'] }));
    case 'protest': return Array.from({ length: n }, (_, i): Role => ({ u: (i % 4) * 0.95 - 1.4, v: Math.floor(i / 4) * -1.1, items: [i ? 'placard' : 'horn'], hands: !i ? 'horn' : undefined, raise: i ? 0.85 : 0, clip: i ? 'argue' : undefined, title: i ? 'the protester' : 'the organizer', dress: ['marcher', 'marcher', 'punk', 'casual'] }));
  }
}
const SAYS: Partial<Record<Doing, string[]>> = {
  cart: ['"Fresh off the grill. Six dollars."', '"Everybody comes back. Everybody."'], news: ['"Read all about it. Nobody else does."', '"The good news is on page nine. It\'s short."'], busker: ['"Any requests? I know four songs."', '"The subway has better echo, but it\'s cold."'],
  bench: ['"Best seat in the city, and it\'s free."', '"I\'m on my break. It started an hour ago."'], chess: ['"Shh. They\'re about to lose a rook."', '"Mate in six. They haven\'t noticed."'], hoop: ['"We got next after this."', '"Call your own fouls."'], cookout: ['"There\'s plenty. Tell your people."', '"Don\'t touch the grill. Nobody touches the grill."'],
  cafe: ['"The coffee is terrible. The view is worse. I love it."', '"We\'re not using the ketchup, take it."'], bus: ['"It was due ten minutes ago."', '"Three will come at once. You watch."'], smoke: ['"Five more minutes, then back in."', '"You got a light? Never mind."'], camp: ['"Fire\'s free. Pull up a crate."', '"They clear us out every spring. We come back."'], stretch: ['"Breathe in the city. Not too deep."'],
  sweep: ['"Somebody has to do it."', '"I sweep it, the wind brings it back."'], carwash: ['"Third time this week. She\'s worth it."'], photo: ['"Could you move? You\'re in the shot."', '"It looked bigger in the brochure."'], payphone: ['"Do you mind? This is private."'], hustle: ['"Find the red card, double your money. Easy."'], preach: ['"The end is near! Buses are running normally!"'],
  fish: ['"You don\'t eat what comes out of there."', '"Caught a boot, a bike and a very angry eel."'], haul: ['"Heavy? No, no. Take the other end."'], dig: ['"Mind the hole."', '"It was meant to be finished two years ago."'], garden: ['"Tomatoes. In this air. Can you believe it?"'], mural: ['"I have a permit. Somewhere."', '"It\'s about capitalism. Or a cat. I haven\'t decided."'], pump: ['"Have you seen these prices?"'],
  dogs: ['"Don\'t worry, he\'s friendly."', '"She walks me, really."'], jog: ['"Can\'t stop. Heart rate."'], browse: ['"At that price? For that?"'], protest: ['"What do we want? Rent we can pay!"', '"Sign the petition? It\'s only four pages."'],
  rave: ['"This one goes all night."', '"Who needs a club?"'], stoop: ['"Pull up a crate."', '"Nowhere else I have to be."'], cards: ['"Deal. And no looking."', '"You owe me from last week."'], backyard: ['"Back here nobody bothers us."'], foodline: ['"Best thing on wheels. Get the hot sauce."', '"Been waiting ten minutes. Worth it."'],
  jam: ['"Turn it up!"', '"This block never used to sound like this."'], hang: ['"You smell that? Mango. Everywhere."', '"Stick around, somebody\'s bringing speakers."'], meet: ['"Don\'t lean on the paint."', '"Whole thing on a stock turbo. Nearly."'],
  vendor: ['"Three discs for ten. All killers."', '"Try it on. The mirror is free."'], oils: ['"Black musk, white musk, something called Tuesday. Smell it."', '"One drop, boss. Lasts till Sunday."'], loiter: ['"Spare anything?"', '"It was a nice street once."'],
};

const ring = (g: Game, x: number, z: number): { x: number; z: number }[] => { const b = blockAt(g.city, x, z), m = SIDEWALK / 2; return b ? [{ x: b.x0 + m, z: b.z0 + m }, { x: b.x1 - m, z: b.z0 + m }, { x: b.x1 - m, z: b.z1 - m }, { x: b.x0 + m, z: b.z1 - m }] : []; };
/** A place in the frame of a spot, on the map. */
const out = (s: Doings, u: number, v: number) => { const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw); return { x: s.x + fz * u + fx * v, z: s.z - fx * u + fz * v }; };
const toward = (a: { x: number; z: number }, q: { x: number; z: number }) => Math.atan2(-(q.x - a.x), -(q.z - a.z));
const roams = (k: Doing) => k === 'dogs' || k === 'jog';

function open(g: Game, id: number, spot: Doings, room: number): Scene | null {
  const r = new Rng(hashSeed(`${g.city.seed}:${id}:${g.sim.state.day}`)), roles = cast(spot.kind, spot.n, r).slice(0, room), hands: Hand[] = [], way = roams(spot.kind) ? ring(g, spot.x, spot.z) : [];
  if (roams(spot.kind) && !way.length) return null;
  for (const [i, role] of roles.entries()) {
    let q = out(spot, role.u, role.v), corner = 0;
    if (way.length) { corner = r.int(0, 3); const a = way[corner], b = way[(corner + 1) % 4], t = r.range(0.2, 0.8); q = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; corner = (corner + 1) % 4; }
    // Never inside a wall or a building. Those at a table or behind a counter are where they should be.
    const c = { ...q }; if (g.city.lots.some(l => onLot(l, q.x, q.z)) || (!role.seat && i > 0 && g.walls.resolve(c, 0.28, groundHeight(g.city, q.x, q.z)) && Math.hypot(c.x - q.x, c.z - q.z) > 0.3)) { if (i) continue; return null; }
    const a = g.crowd.make('civ', q.x, q.z, null); a.look = r.int(1, 999999); a.kept = 'life'; a.title = role.title; a.wears = role.wears; if (role.dress) a.at = { ...a.at, dress: role.dress }; a.seat = role.seat ?? 0; a.working = role.work; a.pose = { clip: role.clip, aim: role.aim, phone: role.phone, raise: role.raise };
    a.yaw = a.rest = role.to ? toward(q, out(spot, ...role.to)) : spot.yaw; if (role.hands) play(a, role.hands, 0);
    const isStandVendor = i === 0 && (spot.kind === 'cart' || spot.kind === 'vendor' || spot.kind === 'oils' || spot.kind === 'news') || (spot.kind === 'foodline' && role.title === 'the food truck cook');
    if (isStandVendor && g.hooks.vendor) a.use = () => g.hooks.vendor!(spot.kind as 'cart' | 'vendor' | 'oils' | 'news' | 'foodline');
    else { const says = SAYS[spot.kind]; if (says) a.use = () => g.hooks.toast(says[Math.floor(Math.random() * says.length)]); }
    hands.push({ a, role, to: null, t: r.next() * 3, carry: false, corner });
  }
  return hands.length ? { spot, id, hands, t: 0, ball: spot.kind === 'hoop' ? { ...hands[0].a, by: 0, fly: 0, from: null } : null } : null;
}
function close(g: Game, s: Scene) { const gone = new Set(s.hands.map(h => h.a)); g.crowd.list = g.crowd.list.filter(a => !gone.has(a) || a.kept !== 'life'); }

function populate(g: Game, l: Live) {
  const p = g.player, hour = g.sim.state.hour, more = extras(g), own = g.city.life?.spots ?? [], at = (id: number) => more.at.get(id) ?? own[id], far = (s: { x: number; z: number }) => Math.sqrt(dist2(s.x, s.z, p.x, p.z));
  l.scenes = l.scenes.filter(s => {
    const d = Math.min(far(s.spot), ...s.hands.map(h => far(h.a))), on = going(s.spot.kind, hour) && at(s.id) !== undefined && !more.off.has(s.id); if (s.hands.length && d < LIFE.far && (on || !s.hands.every(h => unseen(g, h.a)))) return true;
    close(g, s); return false;
  });
  for (const id of l.spoiled) if (!at(id) || far(at(id)) > LIFE.far) l.spoiled.delete(id);
  // A block with a look brings people of its own, on top of the usual.
  const most = LIFE.most + Math.min(LIFE.extra, [...more.at.values()].filter(s => far(s) < LIFE.near).reduce((n, s) => n + s.n, 0));
  let count = l.scenes.reduce((n, s) => n + s.hands.length, 0); if (count >= most - 1) { l.first = false; return; }
  const on = new Set(l.scenes.map(s => s.id)), kinds = new Map<Doing, number>(); for (const s of l.scenes) kinds.set(s.spot.kind, (kinds.get(s.spot.kind) ?? 0) + 1);
  // Nearest first, but two of a kind wait behind something new.
  const next = [...own.entries(), ...more.at].filter(([id]) => !more.off.has(id)).map(([id, s]) => ({ s, id, d: far(s) - (more.at.has(id) ? 25 : 0) })).filter(q => q.d < LIFE.near && !on.has(q.id) && !l.spoiled.has(q.id) && going(q.s.kind, hour)).sort((a, b) => a.d + (kinds.get(a.s.kind) ?? 0) * 18 - b.d - (kinds.get(b.s.kind) ?? 0) * 18);
  for (const q of next) {
    if (count >= most - 1) break; if (!l.first && !roams(q.s.kind) && !unseen(g, { x: q.s.x, y: 0.15, z: q.s.z })) continue; if (!more.at.has(q.id) && (kinds.get(q.s.kind) ?? 0) > 1) continue;
    const s = open(g, q.id, q.s, most - count); if (!s) { l.spoiled.add(q.id); continue; } if (!l.first && !s.hands.every(h => unseen(g, h.a))) { close(g, s); continue; }
    l.scenes.push(s); count += s.hands.length; kinds.set(q.s.kind, (kinds.get(q.s.kind) ?? 0) + 1); if (!l.first) break;
  }
  l.first = false;
}

/** Fills the places round the player at once, as when they have just been put somewhere. */
export function settle(g: Game) { const l = live(g); for (const s of l.scenes) close(g, s); l.scenes = []; l.spoiled.clear(); l.first = true; populate(g, l); }

/** Walks somebody a step towards a point. True once there. */
function walk(g: Game, a: Actor, q: { x: number; z: number }, speed: number, dt: number) {
  const dx = q.x - a.x, dz = q.z - a.z, d = Math.hypot(dx, dz); if (d < 0.12) return true;
  a.yaw += wrapAngle(Math.atan2(-dx, -dz) - a.yaw) * Math.min(1, dt * 8); a.rest = a.yaw; const m = Math.min(d, speed * dt), p = g.player;
  // Never through the player.
  const nx = a.x + (dx / d) * m, nz = a.z + (dz / d) * m; if (Math.abs(p.y - a.y) < 1.5 && !g.driving && dist2(nx, nz, p.x, p.z) < 0.5 && dist2(nx, nz, p.x, p.z) < dist2(a.x, a.z, p.x, p.z)) { const s = dt * speed; a.x += (dz / d) * s; a.z -= (dx / d) * s; return false; }
  a.x = nx; a.z = nz; a.walk += m * 2.6; return false;
}
function hoops(g: Game, s: Scene, dt: number) {
  const b = s.ball!, h = s.hands, rim = { ...out(s.spot, 0, -1.42), y: 3.2 }, spotOut = () => out(s.spot, (Math.random() - 0.5) * 2.6, -0.5 + Math.random() * 2.7);
  for (const [i, q] of h.entries()) { if ((q.t -= dt) <= 0 || !q.to) { q.to = spotOut(); q.t = 1 + Math.random() * 2; } if (!(i === b.by && b.fly > 0) && walk(g, q.a, q.to, i === b.by ? 1.9 : 2.7, dt)) q.a.rest = toward(q.a, rim); g.walls.resolve(q.a, 0.28, q.a.y); }
  const w = h[b.by % h.length].a; w.pose!.raise = 0;
  if (b.fly > 0) {
    b.fly += dt; const k = b.fly / 1.05, f = b.from!; if (k < 1) { b.x = f.x + (rim.x - f.x) * k; b.z = f.z + (rim.z - f.z) * k; b.y = f.y + (rim.y - f.y) * k + 5.2 * k * (1 - k); w.pose!.raise = k < 0.3 ? 1 : 0; }
    else { const u = b.fly - 1.05; b.x = rim.x; b.z = rim.z; b.y = Math.max(0.27, rim.y - 4.9 * u * u); if (b.y < 0.3) { g.sfx('bounce', 0.8, b); b.fly = 0; b.by = Math.floor(Math.random() * h.length); h[b.by].to = { x: rim.x, z: rim.z }; h[b.by].t = 1.4; s.t = 0; } }
    return;
  }
  s.t += dt; const beat = (s.t * 2.1) % 1, was = ((s.t - dt) * 2.1) % 1; b.x = w.x - Math.sin(w.yaw) * 0.42 - Math.cos(w.yaw) * -0.22; b.z = w.z - Math.cos(w.yaw) * 0.42 - Math.sin(w.yaw) * 0.22; b.y = w.y + 0.12 + 0.8 * Math.abs(Math.cos(beat * Math.PI)); if (was < 0.5 && beat >= 0.5) g.sfx('bounce', 0.6, b);
  if (s.t > 3.4 + (s.id % 3)) { b.fly = 0.001; b.from = { x: w.x, y: w.y + 2, z: w.z }; w.rest = w.yaw = toward(w, rim); }
}
function act(g: Game, s: Scene, dt: number) {
  const k = s.spot.kind; if (k === 'hoop') { hoops(g, s, dt); return; } s.t += dt;
  for (const [i, h] of s.hands.entries()) {
    const { a } = h; if (h.role.hands) play(a, h.role.hands, s.t + i); if (a.greet > 0) continue; h.t -= dt;
    if (h.role.sips) a.pose!.upper = (s.t + i * 3.7 + s.id) % 11 < 3 ? 'drink' : undefined;
    if (roams(k)) { const way = ring(g, s.spot.x, s.spot.z), q = way[h.corner]; if (walk(g, a, q, k === 'jog' ? 2.9 : 1.15 + (i % 2) * 0.15, dt)) h.corner = (h.corner + 1) % 4; }
    else if (k === 'haul') {
      // Between the real pallet at v = 0 and the crate stack at v = 4.4: loaded one way, empty the other.
      const e = out(s.spot, h.role.u, h.carry ? 3.55 : 0.85);
      a.working = h.t > 0; a.carries = h.carry && h.t <= 0 ? 'carton' : undefined;
      if (h.t > 0) { const stack = out(s.spot, 0, h.carry ? 0 : 4.4); a.rest = a.yaw = toward(a, stack); }
      else if (walk(g, a, e, 1.25, dt)) { h.carry = !h.carry; h.t = 1.6; }
      else if (g.walls.resolve(a, 0.28, a.y)) { h.t = 0.8; }
    } else if (k === 'sweep') { const e = out(s.spot, Math.sin(s.t * 0.22 + s.id) * 2, 0); a.x = e.x; a.z = e.z; }
    else if (k === 'stretch') { const c = (s.t / 7) % 1; a.pose!.raise = c < 0.5 ? 1 : 0; a.pose!.aim = c > 0.65; }
    else if (k === 'protest' && i) a.pose!.raise = 0.7 + 0.3 * Math.sin(s.t * 4 + i);
    else if (k === 'photo' && i) a.pose!.raise = Math.sin(s.t * 0.7 + i * 2) > 0.2 ? 0.75 : 0;
  }
}

/** What people have in their hands, for src/render/creatures.ts. */
export function props(g: Game, put: (item: Item, a: Actor, tint: number) => void) { for (const s of games.get(g)?.scenes ?? []) for (const h of s.hands) { if (h.a.mode !== 'stand') continue; for (const i of h.role.items ?? []) put(i, h.a, h.a.look); } }
export const balls = (g: Game) => (games.get(g)?.scenes ?? []).flatMap(s => (s.ball ? [s.ball] : []));
/** The people out with a dog. */
export const walkers = (g: Game): Actor[] => (games.get(g)?.scenes ?? []).filter(s => s.spot.kind === 'dogs').flatMap(s => s.hands.map(h => h.a));
export const scenes = (g: Game) => (games.get(g)?.scenes ?? []).map(s => ({ kind: s.spot.kind, x: s.spot.x, z: s.spot.z, n: s.hands.length }));

/** Music and voices from what is going on. */
export function lifeSounds(g: Game, ear: Point, into: Emitter[]) {
  for (const s of games.get(g)?.scenes ?? []) {
    const { x, z, kind } = s.spot; if (Math.hypot(x - ear.x, z - ear.z) > 45 || !s.hands.length) continue;
    if (kind === 'busker') into.push({ id: `l${s.id}`, loop: 'busker', x, y: 1.2, z, level: 0.2, ref: 2.6, reach: 40 });
    else if (kind === 'protest') into.push({ id: `l${s.id}`, loop: 'murmur', x, y: 1.6, z, level: 0.34, ref: 3, reach: 45, rate: 1.12 });
    else if (kind === 'cookout' || kind === 'cafe' || kind === 'smoke') into.push({ id: `l${s.id}`, loop: 'murmur', x, y: 1.4, z, level: 0.07, ref: 2, reach: 16, rate: 0.95 + (s.id % 5) * 0.03 });
    if (kind === 'rave') into.push({ id: `l${s.id}`, loop: 'jam', x, y: 1.4, z, level: 0.55, ref: 4.5, reach: 60 });
    else if (kind === 'cards' || kind === 'backyard' || kind === 'foodline' || kind === 'stoop') into.push({ id: `l${s.id}`, loop: 'murmur', x, y: 1.2, z, level: 0.07, ref: 2, reach: 16, rate: 0.95 + (s.id % 5) * 0.03 });
    if (kind === 'camp' || kind === 'cookout') into.push({ id: `l${s.id}f`, loop: 'boiler', x, y: 0.9, z, level: 0.03, ref: 1.5, reach: 12, rate: 1.5 });
  }
}

const BET = 20;
export const lifePlay: Play = {
  step(g, dt) {
    const l = live(g); if ((l.look -= dt) <= 0) { l.look = 0.5; populate(g, l); }
    for (const s of l.scenes) {
      // Anybody hit, robbed or frightened is a passer-by like any other from then on, and the rest of it breaks up.
      const lost = s.hands.filter(h => h.a.mode !== 'stand' || !g.crowd.list.includes(h.a)); if (lost.length) { l.spoiled.add(s.id); for (const h of s.hands) { const { a } = h; a.kept = a.pose = a.carries = a.trade = undefined; a.working = false; a.seat = 0; if (a.mode === 'stand') { a.mode = 'flee'; a.hold = 6; } } s.hands = []; continue; }
      act(g, s, dt);
    }
    l.scenes = l.scenes.filter(s => s.hands.length);
  },
  targets(g, near, into) {
    const l = games.get(g), s = g.sim.state; if (!l || g.driving) return;
    for (const c of l.scenes) {
      const a = c.hands[0]?.a, k = c.spot.kind; if (!a || a.mode !== 'stand' || !near(c.spot.x, c.spot.z, 2.6)) continue; const at = { x: c.spot.x, z: c.spot.z };
      if (k === 'cart' || k === 'vendor' || k === 'oils' || k === 'news') {
        const shopLabel = k === 'cart' ? 'Buy from food cart' : k === 'vendor' ? 'Browse sidewalk stand' : k === 'oils' ? 'Browse perfume oil table' : 'Browse newsstand';
        into.push({ ...at, y: 1.15, label: shopLabel, act: () => g.hooks.vendor?.(k) });
      }
      else if (k === 'busker') { const q = out(c.spot, 0, 0.9); into.push({ ...q, y: 0.4, label: 'Drop $2 in the guitar case', act: () => { if (s.dirty < 2) { g.hooks.toast('Your pockets are empty.', 'bad'); return; } s.dirty -= 2; g.sfx('cash', 0.4); g.hooks.toast('"Much appreciated. This one is for you."', 'good'); } }); }
      else if (k === 'hustle') { const q = out(c.spot, 0, 0.55); into.push({ ...q, y: 0.95, label: `Bet $${BET} on the red card`, act: () => {
        if (s.dirty < BET) { g.hooks.toast(`You need $${BET}.`, 'bad'); return; } const won = Math.random() < 0.3; s.dirty += won ? BET : -BET; g.sfx(won ? 'cash' : 'deny', 0.6); g.hooks.toast(won ? `The red card. You win $${BET}. The dealer smiles a little too wide.` : 'Black. You could have sworn it was the middle one.', won ? 'good' : 'bad');
      } }); }
    }
  },
};
