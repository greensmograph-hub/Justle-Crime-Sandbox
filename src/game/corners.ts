import { SELL, customers, goodsOf, lookOf, moodOf, onCorner, pitchAt, supply, wants, waresOf, worked, type Good, askOf } from '../sim/corners';
import { rivalCrowd } from '../sim/pricewar';
import { memberOf } from '../sim/crew';
import type { Gang } from '../sim/data';
import { backed, turfOf, wareOfCrew } from '../sim/rise';
import { laidUp } from '../sim/rough';
import { gangOn, lookoutAt, pressAt, pushOut, suits, wareOf, watchFor } from '../sim/pressure';
import { within, working } from '../sim/schedule';
import type { RackName } from '../render/wardrobe';
import { CURB, ROAD_HALF, SIDEWALK, blockAt, groundHeight, lotFrame, lotPoint, onLot } from '../world/city';
import { shopDoor } from '../world/fixtures';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { quickHand } from './juice';
import { member, sellerDown } from './rise';
import { COMMUTE, comeIn, goHome, unseen } from './schedule';

/**
 * Who stands on the corners that are worked, while the player is near: the seller and whoever has come to buy, a lookout, a rival who
 * has pushed in, and the gangs' own sellers on theirs. What is sold is worked out in src/sim/corners.ts and src/sim/pressure.ts.
 */
const NEAR = 50, FAR = 66, /** Most customers at a time, on a corner everybody knows about. */ MOST = 7, /** How close the player has to be to notice money changing hands. */ NOTICE = 18;
/** Police stay this long after a sweep, in seconds, and somebody who was beaten up is not back for this many hours. */
const STAY = 26, BEATEN = 30;
const CROWD: Record<Good, { dress: readonly RackName[]; title: string; says: string[] }> = {
  weed: { dress: ['bluecollar', 'casual', 'street'], title: 'the regular', says: ['"Same as Tuesday. Same as every day."', '"Long shift. This is the good part of it."', '"Nice and quiet round here. Let\'s keep it that way."'] },
  vapes: { dress: ['artist', 'hacker', 'geek', 'raver'], title: 'the trendy customer', says: ['"I was into these before the magazine piece."', '"It\'s basically a gadget. That\'s different."', '"Do they come in clear plastic?"'] },
  hooch: { dress: ['bluecollar', 'drifter', 'casual'], title: 'the thirsty one', says: ['"Smoother than last week\'s."', '"Don\'t tell the liquor store."', '"One for now, one for the porch."'] },
  chip: { dress: ['drifter', 'punk', 'drifter', 'street'], title: 'the jumpy customer', says: ['"What? What are you looking at?"', '"I only need the one."', '"Keep walking."'] },
};
/** What a customer says of the price, where the seller was told to charge other than the usual. */
const PRICE_TALK = { high: ['"That much? It was less on Monday."', '"I know a guy who charges less."', '"Steep. Don\'t make me walk."'], discount: ['"At this price I\'m telling my cousin."', '"Cheapest round here."', '"Give me two while it lasts."'] };
/** Where customers stand in front of a seller: how far round, and how far out. */
const RING: readonly (readonly [number, number])[] = [[0.5, 1.35], [-0.6, 1.65], [1.15, 1.35], [-1.25, 1.65], [0, 1.6], [0.85, 2.3], [-0.35, 2.5], [-0.95, 2.45], [0.25, 2.7]];
interface Buyer { a: Actor; good: Good; /** Seconds until they leave. */ t: number }
interface Stand { x: number; z: number; yaw: number; lot: number }
interface Live { think: number; /** Setting a scene: people are put straight where they belong. */ now: boolean; buyers: Map<string, Buyer[]>; stands: Map<number, Stand[]>; next: Map<string, number>; /** Gang sellers who were beaten up, until this hour. */ beaten: Map<string, number>; /** The last sweep that was seen to. */ swept: number; police: { a: Actor; t: number }[] }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, (s = { think: 0, now: false, buyers: new Map(), stands: new Map(), next: new Map(), beaten: new Map(), swept: g.sim.state.x.corners.raid?.at ?? -1, police: [] })); return s; };

/** Clear pavement by the crossing, at the end of a row of buildings, looking out over the road. The best place first, and up to two more that are a few steps away from it. */
export function standsOf(g: Game, corner: number): Stand[] {
  const { stands } = live(g), had = stands.get(corner); if (had) return had;
  const c = g.city.corners[corner], lots = g.city.lots.map(l => ({ l, q: lotPoint(l, 0) })), out = ROAD_HALF + SIDEWALK * 0.6;
  const taken = [...g.city.lots.filter(l => l.biz && l.biz !== 'home').map(l => { const f = lotFrame(l), [x, z] = f.at(shopDoor(l).u, -1); return { x, z, r: 2.2 }; }), ...(g.city.life?.spots ?? []).filter(o => o.kind !== 'dogs' && o.kind !== 'jog').map(o => ({ x: o.x, z: o.z, r: 4 }))];
  const all: { at: Stand; d: number }[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const [ax, az] of [[0, 3], [3, 0], [0, 5], [5, 0], [0, 7], [7, 0], [1, 1]]) {
    const q = { x: c.x + sx * (out + ax), z: c.z + sz * (out + az) }, b = blockAt(g.city, q.x, q.z), was = { ...q };
    if (!b || b.kind === 'water' || b.kind === 'hill' || g.city.lots.some(l => onLot(l, q.x, q.z)) || (g.walls.resolve(q, 0.55, CURB) && Math.hypot(q.x - was.x, q.z - was.z) > 0.05)) continue;
    const l = lots.reduce((a, o) => ((o.q.x - q.x) ** 2 + (o.q.z - q.z) ** 2 < (a.q.x - q.x) ** 2 + (a.q.z - q.z) ** 2 ? o : a));
    // Beside buildings, rather than on the edge of a park or a parking lot, and not in a doorway or among café tables.
    all.push({ at: { x: was.x, z: was.z, yaw: Math.atan2(sx * (ax ? 0 : 1), sz * (ax ? 1 : 0)), lot: l.l.id }, d: Math.hypot(l.q.x - q.x, l.q.z - q.z) + taken.filter(o => Math.hypot(o.x - q.x, o.z - q.z) < o.r).length * 50 });
  }
  const best: Stand[] = []; all.sort((a, b) => a.d - b.d);
  for (const { at } of all) if (best.length < 3 && best.every(o => Math.hypot(o.x - at.x, o.z - at.z) > 5)) best.push(at);
  stands.set(corner, best); return best;
}
export const standOf = (g: Game, corner: number): Stand | null => standsOf(g, corner)[0] ?? null;
/** `pitch` is the player's seller, `watch` the lookout, `press` a rival who pushed in, `gang` a seller on a gang's own corner, and `own` one on a corner of a crew the player backs. A `b` at the end is a customer. */
const key = (what: 'pitch' | 'watch' | 'press' | 'gang' | 'own', corner: number) => `${what}${corner}`;
const OURS = /^(pitch|watch|press|gang|own)(\d+)(b?)$/;
const drop = (g: Game, gone: Actor[]) => { if (gone.length) g.crowd.list = g.crowd.list.filter(a => !gone.includes(a)); };
/** Lets go of somebody who was hit, robbed or frightened. From then on they are a passer-by like any other. */
const loosen = (a: Actor) => { if (a.kept !== COMMUTE) a.kept = undefined; a.pose = undefined; a.working = false; };
const away = (g: Game, q: { x: number; z: number }) => Math.hypot(q.x - g.player.x, q.z - g.player.z);

/** Somebody on the payroll at their spot, if they should be there. Null while they are not. */
function post(g: Game, s: Live, k: string, at: Stand, who: number, there: boolean, kind: 'civ' | 'guard'): Actor | null {
  const p = g.sim.state.people[who], a = g.crowd.list.find(o => o.person === p && o.mode !== 'down');
  if (a) {
    if (a.kept !== k) return null;
    if (a.mode !== 'stand') { if (kind === 'civ') loosen(a); return null; }
    return a;
  }
  if (!there || away(g, at) > NEAR || g.crowd.list.some(o => o.person === p)) return null;
  const made = g.crowd.make(kind, at.x, at.z, p, at.lot); Object.assign(made, { kept: k, role: 'crew', yaw: at.yaw, rest: at.yaw, pose: { clip: 'wait' } });
  if (kind === 'guard') made.hp = Math.round(90 * g.sim.bend('fight', p) * (memberOf(g.sim, p).health / 100));
  // Turning up in plain sight, they walk in from the far corner.
  if (!s.now && !comeIn(g, made)) { drop(g, [made]); return null; } return made;
}
/** A gang's seller. Knock them down and they are gone for a day. */
function rival(g: Game, s: Live, k: string, at: Stand, gang: Gang | 0, down: () => void, make = () => g.crowd.goon(at.x, at.z, gang, at.lot)): Actor | null {
  const a = g.crowd.list.find(o => o.kept === k); if (a?.mode === 'down') { a.kept = undefined; s.beaten.set(k, g.sim.now() + BEATEN); down(); return null; }
  if (a && a.kind === 'civ' && a.mode !== 'stand') { loosen(a); s.beaten.set(k, g.sim.now() + 4); return null; }
  if (a) return a.mode === 'stand' ? a : null;
  if ((s.beaten.get(k) ?? 0) > g.sim.now() || away(g, at) > NEAR || g.crowd.list.some(o => o.kept === COMMUTE && o.kind === 'goon' && o.lot === at.lot)) return null;
  const made = make(); Object.assign(made, { kept: k, title: k.startsWith('press') ? 'the rival seller' : 'the seller', yaw: at.yaw, rest: at.yaw, pose: { clip: 'wait' } });
  if (!s.now && !comeIn(g, made)) { drop(g, [made]); return null; } return made;
}
/** Customers round a seller. `goods` is what they come for, `busy` how many come in an hour, and `known` how far the corner has turned, which draws a bigger crowd. */
function buyers(g: Game, s: Live, k: string, at: Stand, man: Actor | null, goods: Good[], busy: number, known: number, dt: number, says?: string[]) {
  const list = (s.buyers.get(k) ?? []).filter(b => g.crowd.list.includes(b.a)), stay: Buyer[] = [];
  for (const b of list) {
    if (b.a.mode !== 'stand') { loosen(b.a); continue; }
    if (b.a.kept === COMMUTE) { stay.push(b); continue; }
    if ((b.t -= dt) > 0 && man) { stay.push(b); continue; }
    // Served, they stroll off among everybody else.
    if (man && !s.now && away(g, at) < NOTICE && Math.abs(man.y - g.player.y) < 3) quickHand(g, man, b.a);
    loosen(b.a); b.a.title = undefined; b.a.use = undefined; g.crowd.walkOff(b.a, at.lot);
  }
  s.buyers.set(k, stay); const there = stay.filter(b => b.a.kept !== COMMUTE); if (man) man.working = there.some(b => b.t < 4);
  const wait = (s.next.get(k) ?? 0) - dt; s.next.set(k, wait); if (!man || man.kept === COMMUTE || wait > 0 || !goods.length) return;
  const want = Math.min(MOST, Math.max(1, Math.round(busy * 1.5)) + Math.floor(known / 25)); if (stay.length >= want) return;
  // In a loose half ring in front of the seller, each on a spot of their own. With two products the crowds mix.
  const good = goods[Math.floor(Math.random() * goods.length)], C = CROWD[good];
  for (const [round, r] of RING) {
    const turn = at.yaw + round, x = at.x - Math.sin(turn) * r, z = at.z - Math.cos(turn) * r, spot = { x, z };
    if (stay.some(b => b.a.tx === x && b.a.tz === z) || !blockAt(g.city, x, z) || g.city.lots.some(l => onLot(l, x, z)) || (g.walls.resolve(spot, 0.28, CURB) && Math.hypot(spot.x - x, spot.z - z) > 0.05)) continue;
    const a = g.crowd.make('civ', x, z, null, at.lot), yaw = Math.atan2(-(at.x - x), -(at.z - z)); a.y = groundHeight(g.city, x, z);
    Object.assign(a, { kept: `${k}b`, tx: x, tz: z, yaw, rest: yaw, title: C.title, at: { ...a.at, dress: C.dress }, pose: { clip: (['talk', 'wait', 'idle'] as const)[a.look % 3] }, use: () => { const lines = says && a.look % 2 ? says : C.says; g.hooks.toast(lines[(a.look >> 1) % lines.length]); } });
    if (!s.now && !comeIn(g, a)) { drop(g, [a]); return; }
    stay.push({ a, good, t: 12 + Math.random() * 22 }); s.next.set(k, (8 / Math.max(0.4, busy)) * (0.6 + Math.random())); return;
  }
}
/** Somebody's hours are over, or they were taken off the corner: they walk home, and whoever was waiting wanders off. */
function pack(g: Game, s: Live, keep: Set<string>) {
  const gone: Actor[] = [];
  for (const a of g.crowd.list) {
    const m = OURS.exec(a.kept ?? ''); if (!m) continue; const k = m[1] + m[2]; if (keep.has(k)) continue;
    if (unseen(g, a)) gone.push(a);
    else if (a.mode !== 'stand') { if (a.kind !== 'goon' || a.mode === 'down') loosen(a); }
    else if (m[3]) { const { lot } = a; loosen(a); a.title = undefined; a.use = undefined; g.crowd.walkOff(a, lot); }
    else { a.pose = undefined; a.working = false; if (goHome(g, a)) gone.push(a); }
    s.buyers.delete(k);
  }
  drop(g, gone);
}

/** Police going over a corner the player can see: a whistle, everybody scatters, and two officers have a look round. */
function sweep(g: Game, s: Live, dt: number) {
  s.police = s.police.filter(q => {
    if (!g.crowd.list.includes(q.a) || q.a.mode === 'fight' || q.a.mode === 'down') { if (q.a.kept === 'sweep') q.a.kept = undefined; return false; }
    if (q.a.kept === COMMUTE || (q.t -= dt) > 0) return true; q.a.kept = undefined; q.a.pose = undefined; g.crowd.walkOff(q.a, q.a.lot); return false;
  });
  const raid = g.sim.state.x.corners.raid; if (!raid || raid.at <= s.swept) return; s.swept = raid.at; if (g.sim.now() - raid.at > 0.5) return;
  const all = standsOf(g, raid.corner), at = all[0]; if (!at || away(g, at) > NEAR) return;
  const w = watchFor(g.sim, raid.corner), eyes = raid.warned && w ? g.crowd.list.find(a => a.person === w) : undefined, from = eyes ?? all[1] ?? at;
  if (raid.warned) g.sfx('whistle', 1, { x: from.x, y: CURB + 1.6, z: from.z });
  const k = key('pitch', raid.corner); for (const b of s.buyers.get(k) ?? []) if (b.a.mode === 'stand') { loosen(b.a); b.a.title = undefined; b.a.use = undefined; b.a.mode = 'flee'; b.a.hold = 3 + Math.random() * 2; } s.buyers.delete(k);
  for (const side of [-1, 1]) {
    const x = at.x + Math.cos(at.yaw) * side * 1.1, z = at.z - Math.sin(at.yaw) * side * 1.1, a = g.crowd.make('cop', x, z, null, at.lot); a.y = groundHeight(g.city, x, z); Object.assign(a, { kept: 'sweep', yaw: at.yaw + side * 0.9, rest: at.yaw + side * 0.9, pose: { clip: 'wait' } });
    if (!comeIn(g, a)) { drop(g, [a]); continue; } s.police.push({ a, t: STAY + side * 3 });
  }
}

export const cornersPlay: Play = {
  step(g, dt) {
    const s = live(g); if ((s.think -= dt) > 0) return; const gap = 0.5 - s.think; s.think = 0.5;
    const { sim } = g, { hour } = sim.state, keep = new Set<string>();
    sweep(g, s, gap);
    for (const c of worked(sim)) {
      const all = standsOf(g, c), at = all[0]; if (!at || away(g, at) > FAR) continue; const q = pitchAt(sim, c)!, p = sim.state.people[q.who], goods = goodsOf(q), k = key('pitch', c), look = lookOf(sim, c);
      if (onCorner(sim, p)) { keep.add(k); const has = goods.filter(o => wants(sim, c, o) && supply(sim, p, o).n > 0); buyers(g, s, k, at, post(g, s, k, at, q.who, true, 'civ'), has, Math.max(0.4, ...has.map(o => customers(sim, c, o))), look ? moodOf(sim, c, look) : 0, gap, askOf(sim, c) === 'standard' ? undefined : PRICE_TALK[askOf(sim, c) as 'high' | 'discount']); }
      const press = pressAt(sim, c), spot = all[2] ?? all[1], n = key('press', c); if (!press || !spot) continue;
      keep.add(n); const ware = wareOf(sim, press.gang), man = rival(g, s, n, spot, press.gang, () => pushOut(sim, c, 'You made that very clear')); buyers(g, s, n, spot, man, [ware], 0.7 * rivalCrowd(sim, { gang: press.gang }), 0, gap);
    }
    for (const c of Object.keys(sim.state.x.corners.looks).map(Number)) { const w = lookoutAt(sim, c), at = standsOf(g, c)[1] ?? standOf(g, c); if (!w || !at || !working(sim, w) || away(g, at) > FAR) continue; const k = key('watch', c); keep.add(k); post(g, s, k, at, w.id, true, 'guard'); }
    for (const { id: c, x, z, adj } of sim.city.corners) {
      if (!adj.length || Math.hypot(x - g.player.x, z - g.player.z) > FAR + 15) continue; const gang = gangOn(sim, c); if (!gang) continue;
      const at = standOf(g, c), ware = wareOf(sim, gang); if (!at || away(g, at) > FAR || !within(hour, SELL[ware].peak)) continue;
      const k = key('gang', c); keep.add(k); const look = lookOf(sim, c); buyers(g, s, k, at, rival(g, s, k, at, gang, () => {}), [ware], 1.2 * suits(sim, c, gang) * rivalCrowd(sim, { gang }), look ? moodOf(sim, c, look) : 0, gap);
    }
    for (const { c: crew, r } of backed(sim)) for (const c of laidUp(sim, crew) ? [] : turfOf(sim, crew)) {
      const at = standOf(g, c), ware = wareOfCrew(sim, crew); if (pitchAt(sim, c) || !at || away(g, at) > FAR || !within(hour, SELL[ware].peak)) continue;
      const k = key('own', c); keep.add(k); buyers(g, s, k, at, rival(g, s, k, at, 0, () => sellerDown(g, crew, r), () => member(g, crew, r, at.x, at.z, at.lot)), [ware], (0.8 + r.stage * 0.3) * (r.standing === 'war' ? rivalCrowd(sim, { crew }) : 1), 0, gap);
    }
    pack(g, s, keep);
  },
};
/** Puts everybody in place at once, for the test tour. */
export function gather(g: Game) { const s = live(g); s.now = true; for (let i = 0; i < 24; i++) { s.think = 0; cornersPlay.step!(g, 1); } s.now = false; }
/** What a seller or a lookout in the street is doing, for their card. */
export const sellingNow = (g: Game, who: number) => {
  const { sim } = g, c = worked(sim).find(q => pitchAt(sim, q)!.who === who); if (c !== undefined) return onCorner(sim, sim.state.people[who]) ? `Selling ${waresOf(pitchAt(sim, c)!)} on ${g.city.corners[c].name}` : '';
  const w = Object.keys(sim.state.x.corners.looks).map(Number).find(q => lookoutAt(sim, q)?.id === who); return w !== undefined && working(sim, sim.state.people[who]) ? `Keeping a lookout on ${g.city.corners[w].name}` : '';
};
