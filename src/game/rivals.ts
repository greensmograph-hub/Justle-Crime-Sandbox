import { dist2 } from '../core/rng';
import { WEAPONS, giveWeapon, type WeaponId } from '../sim/arms';
import { NEMESIS, type Gang, type Item } from '../sim/data';
import { dexterity } from '../sim/needs';
import { dig, fileOf, working } from '../sim/nemesis';
import { atHome, crossed, dealWith, emptyLair, emptyStash, lairAt, learnLair, openBox, outfitOf, stashAt, type Outfit } from '../sim/rivals';
import { called, helper } from '../sim/rise';
import { laidUp } from '../sim/rough';
import { hallOf } from '../sim/hangouts';
import { JOBS, within } from '../sim/schedule';
import type { Crate } from '../sim/sim';
import { LockPick } from '../ui/lockpick';
import { lotFrame, lotOf, lotPoint, outwardYaw } from '../world/city';
import { mainRoom, placeLevel, placeY, roomsOf } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { GRADES, shaky } from './lockpick';
import { breathing, makeSure, shout } from './nemesis';
import { DRESS } from './rise';
import { unseen } from './schedule';

/** Rival gangs at street level: corner crews, ambushes, friends in a fight, and safehouses. The rules are in src/sim/rivals.ts. */
interface Live { think: number; /** Seconds until the next ambush, and until friends come again. */ ambush: number; help: number; /** The safehouse floor that is loaded and has its people in. */ nest: string; /** Seconds the drone has watched each gang's building. */ watched: number[] }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { think: 0, ambush: 150, help: 0, nest: '', watched: [] }); return s; };
const AMBUSH = [260, 460], NEAR = 45, FAR = 62;

const kept = (g: Game, key: string) => g.crowd.list.filter(a => a.kept === key);
const dismiss = (g: Game, key: string) => { g.crowd.list = g.crowd.list.filter(a => a.kept !== key || a.mode === 'down'); };
/** Somebody on the pavement in front of a shop, `side` metres along from its door. */
export function beside(g: Game, lot: number, side: number, out = 1.5) {
  const l = g.city.lots[lotOf(lot)], o = lotPoint(l, -out), yaw = outwardYaw(l), q = { x: o.x + Math.cos(yaw) * side, z: o.z - Math.sin(yaw) * side }; g.walls.resolve(q, 0.35, 0.15); return { ...q, yaw };
}
export function outside(g: Game, lot: number, side: number, gang: 0 | Gang, key: string, out = 1.5): Actor { const q = beside(g, lot, side, out), a = g.crowd.goon(q.x, q.z, gang, lot); a.yaw = q.yaw; a.kept = key; return a; }
const away = (g: Game, lot: number) => { const q = lotPoint(g.city.lots[lotOf(lot)], 0); return Math.sqrt(dist2(q.x, q.z, g.player.x, g.player.z)); };

/** A crew's leader and a friend, in front of the shop on their corner. */
export function corners(g: Game) {
  for (const c of g.sim.state.x.rivals.crews) {
    const key = `crew${c.corner}`, d = away(g, c.lot), there = kept(g, key).filter(a => a.mode !== 'down'), hours = hallOf(g.sim) < 0 ? JOBS.corner : JOBS.street;
    // Hustle crews are never on the pavement, and at night the others are at the pool hall, see hangouts.ts.
    if (c.hustle) continue; if (c.state !== 'here' || laidUp(g.sim, c) || d > FAR || (!within(g.sim.state.hour, hours) && there.every(a => unseen(g, a)))) { if (there.length && !there.some(a => a.mode === 'fight' && d < FAR)) dismiss(g, key); continue; }
    if (d > NEAR || kept(g, key).length || !within(g.sim.state.hour, hours)) continue;
    g.crowd.name(outside(g, c.lot, 3.4, 0, key), c.boss, c.taste === 'fists' ? 'bat' : 'blade', false); outside(g, c.lot, 4.6, 0, key, 2.1).yaw += 1.2;
  }
}
// ---------- fights ----------
/** At war they come looking for the player, wherever that is. */
function hunt(g: Game, s: Live, dt: number) {
  const foe = g.sim.state.x.rivals.outfits.filter(o => o.war && o.members.length), p = g.player; if (!foe.length) return;
  if (g.wanted || g.mini || g.driving || g.drone.on || g.sim.state.raid?.active || g.roomAt(p.x, p.z, p.y) || (s.ambush -= dt) > 0) return;
  s.ambush = AMBUSH[0] + Math.random() * (AMBUSH[1] - AMBUSH[0]); const o = foe[Math.floor(Math.random() * foe.length)], q = g.crowd.streetPoint(p.x, p.z, 24), home = atHome(g.sim, o).filter(m => !m.boss), strong = working(g.sim, o.gang, 'enforcer'), lead = home.find(m => m === strong) ?? home[0], f = lead && fileOf(g.sim, lead.who);
  for (let i = 0; i < (strong ? 3 : 2); i++) { const at = { x: q.x + (i - 1) * 0.9, z: q.z }; g.walls.resolve(at, 0.35, 0.15); const a = g.crowd.goon(at.x, at.z, o.gang, -1); a.kept = 'hunt'; if (!i && lead) g.crowd.name(a, lead.who, lead.gun, false); else a.arms = i === 1 ? 'pistol' : 'bat'; a.mode = 'fight'; }
  g.hooks.toast(`The ${g.sim.factionName(o.gang)} have found you`, 'bad'); if (f && (f.scars || f.wins)) shout(g, f);
}
/** A gang that stands with the player against another sends two people when it comes to blows, and so does a crew that owes them enough. */
function friends(g: Game, s: Live) {
  const fight = g.crowd.list.find(a => a.kind === 'goon' && a.gang && a.mode === 'fight' && Math.abs(a.y - g.player.y) < 2 && dist2(a.x, a.z, g.player.x, g.player.z) < 900);
  if (!fight) { if (s.help < 90) for (const a of kept(g, 'ally')) if (dist2(a.x, a.z, g.player.x, g.player.z) > 300) a.kept = 'gone'; dismiss(g, 'gone'); return; }
  const ally = g.sim.state.x.rivals.outfits.find(o => !o.gone && dealWith(g.sim, o.gang, 'pact')?.against === fight.gang), crew = ally ? null : helper(g.sim); if ((!ally && !crew) || s.help > 0 || g.roomAt(g.player.x, g.player.z, g.player.y)) return;
  s.help = 150; const q = g.crowd.streetPoint(g.player.x, g.player.z, 9);
  for (const i of [-0.6, 0.6]) { const at = { x: q.x + i, z: q.z }; g.walls.resolve(at, 0.35, 0.15); const a = g.crowd.make('guard', at.x, at.z, null); a.gang = ally?.gang ?? 0; a.kept = 'ally'; a.hp = 100; if (crew) a.at = { ...a.at, dress: DRESS[crew.r.color % DRESS.length] }; }
  const who = ally ? `the ${g.sim.factionName(ally.gang)}` : called(g.sim, crew!.c); g.hooks.toast(`${who[0].toUpperCase()}${who.slice(1)} are with you`, 'good');
}
/** Friends run to whoever is attacking, from further off than a guard who minds a door. */
function charge(g: Game, dt: number) {
  for (const a of kept(g, 'ally')) { if (a.mode === 'down') continue; const foe = g.crowd.list.find(b => b.kind === 'goon' && b.mode === 'fight' && b.gang !== a.gang && dist2(a.x, a.z, b.x, b.z) < 1600); if (foe && dist2(a.x, a.z, foe.x, foe.z) > 200) g.crowd.go(a, foe, 4.2, dt); }
}

// ---------- safehouses ----------
/** A clear spot in a room of theirs. */
function spot(g: Game, place: number, i: number) {
  const f = lotFrame(g.city.lots[lotOf(place)]), rooms = roomsOf(g.city, place).filter(r => (r.u1 - r.u0) * (r.v1 - r.v0) > 5), r = i % 3 && rooms.length ? mainRoom(g.city, place) : rooms[(i / 3) % rooms.length | 0] ?? mainRoom(g.city, place), y = placeY(g.city, place);
  for (let t = 0; ; t++) { const u = r.u0 + 0.7 + Math.random() * Math.max(0.1, r.u1 - r.u0 - 1.4), v = r.v0 + 0.7 + Math.random() * Math.max(0.1, r.v1 - r.v0 - 1.4), [x, z] = f.at(u, v), q = { x, z }; if (!g.walls.resolve(q, 0.35, y) || t > 14) return { ...q, y }; }
}
const nestOf = (g: Game, place: number) => `${lotOf(place)}:${placeLevel(g.city, place)}`;
/** Whoever is at home turns up when the floor loads, in place of ordinary residents. */
function household(g: Game, s: Live) {
  const { sim, player: p } = g, o = sim.state.x.rivals.outfits.find(q => q.lair >= 0 && !(q.gone && q.looted) && g.interiors.active.get(lotOf(q.lair))?.floors.has(placeLevel(g.city, q.lair)));
  for (const c of sim.state.x.rivals.crews) if (c.stash >= 0) g.crowd.list = g.crowd.list.filter(a => a.place !== c.stash);
  if (!o) { s.nest = ''; return; }
  const nest = nestOf(g, o.lair), key = `${nest}:${o.lair}`; g.crowd.list = g.crowd.list.filter(a => a.place !== o.lair || a.kind === 'goon');
  if (s.nest !== key) {
    s.nest = key; if (!o.gone) { const home = atHome(sim, o), n = Math.max(2, home.length + 1); for (let i = 0; i < n; i++) { const m = home[i], q = spot(g, o.lair, i), a = g.crowd.goon(q.x, q.z, o.gang, o.lair); a.y = a.floor = q.y; a.nest = nest; a.place = o.lair; a.yaw = Math.random() * 6; if (m) g.crowd.name(a, m.who, m.gun, m.boss); else a.arms = 'bat'; } }
  }
  const crew = g.crowd.list.filter(a => a.kind === 'goon' && a.place === o.lair && a.mode !== 'down'), inside = Math.abs(p.y - placeY(g.city, o.lair)) < 1.5 && g.roomAt(p.x, p.z, p.y)?.lot === o.lair;
  if (!inside) return;
  if (crew.length) { if (crew.some(a => a.mode === 'stand')) { for (const a of crew) { a.wronged = true; a.mode = 'fight'; } crossed(sim, o.gang, 10); g.hooks.toast(`"Who let you in?"`, 'bad'); } return; }
  search(g, o);
}
function lay(g: Game, place: number, item: Item, n: number, i: number) { const s = g.sim.state, q = spot(g, place, i + 1); s.crates.push({ id: s.nextId++, item, furn: null, n, x: q.x, y: q.y + 0.05, z: q.z }); }
function arm(g: Game, id: WeaponId, rounds: number) { giveWeapon(g.sim, id, rounds); return `${WEAPONS[id].name.toLowerCase()}${rounds ? ` and ${rounds} rounds` : ''}`; }
function search(g: Game, o: Outfit) {
  const place = o.lair, all = !!o.gone, found = emptyLair(g.sim, o); for (let i = 0; i < found.boxes; i++) lay(g, place, 'strongbox', 1, i); found.goods.forEach((c, i) => lay(g, place, c.item, c.n, i + found.boxes));
  const gun = found.gun ? `. You take a ${arm(g, found.gun, 24)}` : ''; g.sfx('cash');
  g.hooks.toast(`${found.boxes === 1 ? 'Their strongbox is' : `${found.boxes} strongboxes are`} yours. Carry ${found.boxes === 1 ? 'it' : 'them'} home or crack ${found.boxes === 1 ? 'it' : 'them'} here${gun}`, 'good');
  if (!all) g.hooks.toast('The rest of them will move somewhere new', 'info');
}
/** A lock was picked or a key turned. True if the place belongs to a gang or a crew, and ordinary burglary does not apply. */
export function hideoutOpened(g: Game, place: number): boolean {
  const o = lairAt(g.sim, place), c = o ? undefined : stashAt(g.sim, place);
  if (o) { const n = g.crowd.list.filter(a => a.kind === 'goon' && a.place === place && a.mode !== 'down').length; o.found = true; g.hooks.toast(n ? `This is where the ${g.sim.factionName(o.gang)} sleep. ${n} of them are in` : `The ${g.sim.factionName(o.gang)} are all out`, n ? 'bad' : 'good'); return true; }
  if (!c) return false;
  const found = emptyStash(g.sim, c); found.goods.forEach((q, i) => lay(g, place, q.item, q.n, i)); g.sfx('cash');
  g.hooks.toast(`Their stash: $${found.cash}${found.gun ? `, a ${arm(g, found.gun, WEAPONS[found.gun].slot === 'gun' ? 12 : 0)}` : ''} and a crate`, 'good'); return true;
}
/** Forcing a strongbox takes a steady hand, wherever it was put down. */
export function crackBox(g: Game, c: Crate) {
  if (g.mini) return;
  g.startMini(new LockPick(shaky(GRADES.good, dexterity(g.sim)), 'Strongbox', n => g.sfx(n)), o => {
    if (o === 'lost') { g.hooks.toast('The pick snapped', 'bad'); g.commit(3); } if (o !== 'won') return;
    const s = g.sim.state, i = s.crates.indexOf(c); if (i < 0) return; s.crates.splice(i, 1); g.say(openBox(g.sim)); g.sfx('cash'); g.settle(c.x, c.z);
  });
}
/** Hovering over a building for a few seconds shows who comes and goes. */
function scout(g: Game, s: Live, dt: number) {
  if (!g.drone.on) { s.watched = []; return; }
  for (const o of g.sim.state.x.rivals.outfits) {
    if (o.found || o.lair < 0 || o.gone || !atHome(g.sim, o).length) continue; const l = g.city.lots[lotOf(o.lair)], d = g.drone; if (dist2((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2, d.x, d.z) > 15 * 15) { s.watched[o.gang] = 0; continue; }
    if ((s.watched[o.gang] = (s.watched[o.gang] ?? 0) + dt) > 3) g.say(learnLair(g.sim, o.gang));
  }
}

// ---------- the fallen ----------
function pockets(g: Game, a: Actor) {
  const { sim } = g, named = !!a.person, boss = a.role === 'boss', job = a.person && fileOf(sim, a.person.id)?.job, n = Math.round((boss ? 260 : job === 'money' ? 420 : named ? 70 : 12) * (1 + Math.random())), got = [`$${n}`]; a.searched = true; sim.state.dirty += n; sim.bump('earned', n);
  if (a.arms && (named || Math.random() < 0.25)) got.push(`a ${arm(g, a.arms, WEAPONS[a.arms].slot === 'gun' ? 8 : 0)}`); else if (a.arms && WEAPONS[a.arms].slot === 'gun') { sim.state.weapons.ammo += 6; got.push('6 rounds'); }
  g.sfx('cash', 0.6); g.hooks.toast(`You find ${got.length > 1 ? `${got.slice(0, -1).join(', ')} and ${got[got.length - 1]}` : got[0]}`, 'good');
  if (a.gang && named && !outfitOf(sim, a.gang).found && Math.random() < (boss ? 0.8 : 0.35)) { g.hooks.toast('There is an address on them, too', 'good'); g.say(learnLair(sim, a.gang)); }
  // Their phone is full of people.
  if (a.gang && (named || Math.random() < 0.3)) { const news = dig(sim, a.gang, named ? NEMESIS.phone : 1, a.person?.id); if (news.length) g.hooks.toast(`From their phone: ${news.join('. ')}`, 'good'); }
}

export const rivalsPlay: Play = {
  step(g, dt) {
    const s = live(g); s.help = Math.max(0, s.help - dt); hunt(g, s, dt); charge(g, dt); scout(g, s, dt);
    if ((s.think -= dt) > 0) return; s.think = 0.4; corners(g); friends(g, s); household(g, s);
    // The ones who lost the player's trail go home.
    g.crowd.list = g.crowd.list.filter(a => a.kept !== 'hunt' || a.mode !== 'stand');
  },
  targets(g, near, out) {
    for (const a of g.crowd.list) if (a.mode === 'down' && a.kind === 'goon' && (!a.searched || breathing(g, a)) && Math.abs(a.y - g.player.y) < 1.2 && near(a.x, a.z, 1.9)) out.push({ x: a.x, y: a.y + 0.3, z: a.z, label: `Search ${a.person ? a.person.first : 'the body'}`, act: () => pockets(g, a), ...(breathing(g, a) ? a.searched ? { label: `Make sure ${a.person!.first} stays down`, act: () => makeSure(g, a) } : { alt: { label: 'Make sure they stay down', act: () => makeSure(g, a) } } : {}) });
  },
  home(g) { const s = live(g); s.ambush = AMBUSH[1]; s.nest = ''; },
};
