import { SELL, customers, onCorner, pitchAt, supply, wants, worked, type Good } from '../sim/corners';
import type { RackName } from '../render/wardrobe';
import { CURB, ROAD_HALF, SIDEWALK, blockAt, groundHeight, lotFrame, lotPoint, onLot } from '../world/city';
import { shopDoor } from '../world/fixtures';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { COMMUTE, comeIn, goHome, unseen } from './schedule';

/** The seller on each corner that is worked, and whoever has come to buy, while the player is near. What is sold is worked out in src/sim/corners.ts. */
const NEAR = 50, FAR = 66, /** Most customers at a time. */ MOST = 4;
const CROWD: Record<Good, { dress: readonly RackName[]; title: string; says: string[] }> = {
  weed: { dress: ['bluecollar', 'casual', 'street'], title: 'the regular', says: ['"Same as Tuesday. Same as every day."', '"Long shift. This is the good part of it."', '"Nice and quiet round here. Let\'s keep it that way."'] },
  vapes: { dress: ['artist', 'hacker', 'geek', 'raver'], title: 'the trendy customer', says: ['"I was into these before the magazine piece."', '"It\'s basically a gadget. That\'s different."', '"Do they come in clear plastic?"'] },
  chip: { dress: ['drifter', 'punk', 'drifter', 'street'], title: 'the jumpy customer', says: ['"What? What are you looking at?"', '"I only need the one."', '"Keep walking."'] },
};
interface Buyer { a: Actor; /** Seconds until they leave. */ t: number }
interface Stand { x: number; z: number; yaw: number; lot: number }
interface Live { think: number; /** Setting a scene: people are put straight where they belong. */ now: boolean; buyers: Map<number, Buyer[]>; stands: Map<number, Stand | null>; next: Map<number, number> }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, (s = { think: 0, now: false, buyers: new Map(), stands: new Map(), next: new Map() })); return s; };

/** Clear pavement by the crossing, at the end of a row of buildings, looking out over the road. */
export function standOf(g: Game, corner: number): Stand | null {
  const { stands } = live(g), had = stands.get(corner); if (had !== undefined) return had;
  const c = g.city.corners[corner], lots = g.city.lots.map(l => ({ l, q: lotPoint(l, 0) })), out = ROAD_HALF + SIDEWALK * 0.6;
  const taken = [...g.city.lots.filter(l => l.biz && l.biz !== 'home').map(l => { const f = lotFrame(l), [x, z] = f.at(shopDoor(l).u, -1); return { x, z, r: 2.2 }; }), ...(g.city.life?.spots ?? []).filter(o => o.kind !== 'dogs' && o.kind !== 'jog').map(o => ({ x: o.x, z: o.z, r: 4 }))];
  let best: Stand | null = null, least = Infinity;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const [ax, az] of [[0, 3], [3, 0], [0, 5], [5, 0], [0, 7], [7, 0], [1, 1]]) {
    const q = { x: c.x + sx * (out + ax), z: c.z + sz * (out + az) }, b = blockAt(g.city, q.x, q.z), was = { ...q };
    if (!b || b.kind === 'water' || b.kind === 'hill' || g.city.lots.some(l => onLot(l, q.x, q.z)) || (g.walls.resolve(q, 0.55, CURB) && Math.hypot(q.x - was.x, q.z - was.z) > 0.05)) continue;
    const l = lots.reduce((a, o) => ((o.q.x - q.x) ** 2 + (o.q.z - q.z) ** 2 < (a.q.x - q.x) ** 2 + (a.q.z - q.z) ** 2 ? o : a)), d = Math.hypot(l.q.x - q.x, l.q.z - q.z) + taken.filter(o => Math.hypot(o.x - q.x, o.z - q.z) < o.r).length * 50;
    // Beside buildings, rather than on the edge of a park or a parking lot, and not in a doorway or among café tables.
    if (d < least) { least = d; best = { x: was.x, z: was.z, yaw: Math.atan2(sx * (ax ? 0 : 1), sz * (ax ? 1 : 0)), lot: l.l.id }; }
  }
  stands.set(corner, best); return best;
}
const key = (corner: number) => `pitch${corner}`;
const drop = (g: Game, gone: Actor[]) => { if (gone.length) g.crowd.list = g.crowd.list.filter(a => !gone.includes(a)); };
/** Lets go of somebody who was hit, robbed or frightened. From then on they are a passer-by like any other. */
const loosen = (a: Actor) => { if (a.kept !== COMMUTE) a.kept = undefined; a.pose = undefined; a.working = false; };

function seller(g: Game, s: Live, corner: number, at: Stand, d: number): Actor | null {
  const { sim } = g, q = pitchAt(sim, corner)!, p = sim.state.people[q.who], a = g.crowd.list.find(o => o.person === p && o.mode !== 'down');
  if (a) {
    if (a.kept !== key(corner)) return null;
    if (a.mode !== 'stand') { loosen(a); return null; }
    return a;
  }
  if (d > NEAR || !onCorner(sim, p) || g.crowd.list.some(o => o.person === p)) return null;
  const made = g.crowd.make('civ', at.x, at.z, p, at.lot); Object.assign(made, { kept: key(corner), role: 'crew', yaw: at.yaw, rest: at.yaw, pose: { clip: 'wait' } });
  // Turning up in plain sight, they walk in from the far corner.
  if (!s.now && !comeIn(g, made)) { drop(g, [made]); return null; } return made;
}
function buyers(g: Game, s: Live, corner: number, at: Stand, man: Actor | null, dt: number) {
  const { sim } = g, q = pitchAt(sim, corner)!, C = CROWD[q.good], list = (s.buyers.get(corner) ?? []).filter(b => g.crowd.list.includes(b.a)), stay: Buyer[] = [];
  for (const b of list) {
    if (b.a.mode !== 'stand') { loosen(b.a); continue; }
    if (b.a.kept === COMMUTE) { stay.push(b); continue; }
    if ((b.t -= dt) > 0 && man) { stay.push(b); continue; }
    // Served, they stroll off among everybody else.
    loosen(b.a); b.a.title = undefined; b.a.use = undefined; g.crowd.walkOff(b.a, at.lot);
  }
  s.buyers.set(corner, stay); const there = stay.filter(b => b.a.kept !== COMMUTE); if (man) man.working = there.some(b => b.t < 4);
  const wait = (s.next.get(corner) ?? 0) - dt; s.next.set(corner, wait); if (!man || man.kept === COMMUTE || wait > 0 || !wants(sim, corner, q.good) || !supply(sim, sim.state.people[q.who], q.good).n) return;
  const busy = customers(sim, corner, q.good), want = Math.min(MOST, Math.max(1, Math.round(busy * 1.5))); if (stay.length >= want) return;
  // In a loose half ring in front of the seller, each on a spot of their own.
  for (let i = 0; i < 5; i++) {
    const turn = at.yaw + [0.5, -0.6, 1.15, -1.25, 0][i], r = 1.35 + (i % 2) * 0.3, x = at.x - Math.sin(turn) * r, z = at.z - Math.cos(turn) * r, spot = { x, z };
    if (stay.some(b => b.a.tx === x && b.a.tz === z) || !blockAt(g.city, x, z) || g.city.lots.some(l => onLot(l, x, z)) || (g.walls.resolve(spot, 0.28, CURB) && Math.hypot(spot.x - x, spot.z - z) > 0.05)) continue;
    const a = g.crowd.make('civ', x, z, null, at.lot), yaw = Math.atan2(-(at.x - x), -(at.z - z)); a.y = groundHeight(g.city, x, z);
    Object.assign(a, { kept: `${key(corner)}b`, tx: x, tz: z, yaw, rest: yaw, title: C.title, at: { ...a.at, dress: C.dress }, pose: { clip: (['talk', 'wait', 'idle'] as const)[a.look % 3] }, use: () => g.hooks.toast(C.says[a.look % C.says.length]) });
    if (!s.now && !comeIn(g, a)) { drop(g, [a]); return; }
    stay.push({ a, t: 12 + Math.random() * 22 }); s.next.set(corner, (8 / Math.max(0.4, busy)) * (0.6 + Math.random())); return;
  }
}
/** The seller's hours are over, or they were taken off the corner: they walk home, and whoever was waiting wanders off. */
function pack(g: Game, s: Live, keep: Set<string>) {
  const gone: Actor[] = [];
  for (const a of g.crowd.list) {
    if (!a.kept?.startsWith('pitch')) continue; const [, n, buyer] = /^pitch(\d+)(b?)$/.exec(a.kept)!, corner = +n;
    if (keep.has(key(corner))) continue;
    if (unseen(g, a)) gone.push(a);
    else if (a.mode !== 'stand') loosen(a);
    else if (buyer) { const { lot } = a; loosen(a); a.title = undefined; a.use = undefined; g.crowd.walkOff(a, lot); }
    else { a.pose = undefined; a.working = false; if (goHome(g, a)) gone.push(a); }
    s.buyers.delete(corner);
  }
  drop(g, gone);
}

export const cornersPlay: Play = {
  step(g, dt) {
    const s = live(g); if ((s.think -= dt) > 0) return; const gap = 0.5 - s.think; s.think = 0.5;
    const { sim, player: p } = g, keep = new Set<string>();
    for (const c of worked(sim)) {
      const at = standOf(g, c); if (!at) continue; const d = Math.hypot(at.x - p.x, at.z - p.z), who = sim.state.people[pitchAt(sim, c)!.who];
      if (d > FAR || !onCorner(sim, who)) continue; keep.add(key(c)); buyers(g, s, c, at, seller(g, s, c, at, d), gap);
    }
    pack(g, s, keep);
  },
};
/** Puts everybody in place at once, for the test tour. */
export function gather(g: Game) { const s = live(g); s.now = true; for (let i = 0; i < 24; i++) { s.think = 0; cornersPlay.step!(g, 1); } s.now = false; }
/** What a seller in the street is doing, for their card. */
export const sellingNow = (g: Game, who: number) => { const c = worked(g.sim).find(q => pitchAt(g.sim, q)!.who === who); return c === undefined || !onCorner(g.sim, g.sim.state.people[who]) ? '' : `Selling ${SELL[pitchAt(g.sim, c)!.good].name.toLowerCase()} on ${g.city.corners[c].name}`; };
