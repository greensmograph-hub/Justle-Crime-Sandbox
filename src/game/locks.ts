import { isPersistedOpen, persistOpen } from '../sim/burglary';
import { shuttered } from '../sim/rundown';
import { emptyFlat, flatAt, onView } from '../sim/landlord';
import { jobAt } from '../sim/reno';
import { pushed } from '../sim/dolly';
import { stashOpen } from './stash';
import { cartelOpen } from './cartel';
import { brokerOpen } from './brokers';
import { READER_SAYS, readerLocked } from './fob';
import { hasFob, hasScanner } from '../sim/fobs';
import { scanFob } from './scan';
import { planOf, unitOf } from '../world/interior';
import { accountOf, chained, hoursLeft, inPlace } from '../sim/lease';
import { ChainCut } from '../ui/chaincut';
import { crowbarOut, cuttersOut, hasWeapon } from '../sim/arms';
import { ring } from './breaking';
import { customName } from '../sim/names';
import { tenantOf } from '../world/tenants';
import { dist2 } from '../core/rng';
import type { Door } from '../render/doors';
import { specOf } from '../sim/data';
import { lairAt } from '../sim/rivals';
import { lotOf } from '../world/city';
import { officeAt } from '../sim/council';
import { callAt } from '../sim/pests';
import { ROOMS, roomAt } from '../sim/hall';
import { wholesaleAt } from '../sim/wholesale';
import { JOBS, within } from '../sim/schedule';
import { hasKey } from '../sim/street';
import { startPick } from './pick';
import { picksLeft } from '../sim/picks';
import { onLot, shopLevel } from '../world/city';
import type { Game, Near, Target } from './game';
import { fieldOffice } from '../sim/feds';
import { officeOpened } from './feds';
import { hideoutOpened } from './rivals';
import { lettingOut } from './schedule';
import { expected } from './sitdown';
import { HANGOUTS, hangoutAt } from '../sim/hangouts';
import { bankDoor, bankLocked, lockGrade } from './heist';
import { banksOf } from '../sim/heist';
import { knockLabel, knock } from './visits';
import { awaitedIn } from '../sim/visits';
import { isStorage, listingAt, openTo, othersAt, saleOn, unitName } from '../sim/storage';
import { startAuction } from './storage';

export const officeHours = (hour: number) => within(hour, JOBS.office);
/** Evening/night hours when NPC clubs and speakeasies are open (6 PM to 4 AM). */
export const clubHours = (hour: number) => hour >= 18 || hour < 4;

/** Whether a building's street/back lobby door should let the player through without picking or scanning. */
function buildingOpen(g: Game, lot: number): boolean {
  const l = g.city.lots[lot];
  if (onLot(l, g.player.x, g.player.z)) return true; // always opens from the inside
  if (hasFob(g.sim, lot)) return true;
  if (awaitedIn(g.sim, lot)) return true;
  if (g.sim.state.biz.some(b => b.faction === 0 && lotOf(b.lot) === lot)) return true;
  for (const u of planOf(g.city, lot).units.values()) {
    const k = { id: u.place, kind: 'unit' as const, place: u.place };
    if ((u.kind === 'club' && clubHours(g.sim.state.hour)) || hasKey(g.sim, u.place) || roomAt(g.sim, u.place) || wholesaleAt(g.sim, u.place) >= 0 || officeAt(g.sim, u.place) !== null || hangoutAt(g.sim, u.place) !== null || onView(g.sim, u.place) || callAt(g.sim, u.place)?.taken || expected(g, k) || stashOpen(g, k) || cartelOpen(g, k) || brokerOpen(g, k)) return true;
    if (officeHours(g.sim.state.hour) && tenantOf(g.city, u.place) && u.place !== fieldOffice(g.sim)) return true;
  }
  return false;
}

/** Doors and their locks: what the player can do with one, who gets through it, and breaking in. */
export function isLocked(g: Game, d: Door): boolean {
  const k = d.lock; if (k?.kind === 'fob') return readerLocked(g, d);
  if (k?.kind === 'entry' || k?.kind === 'entryFob') return !g.unlocked.has(k.id) && !isPersistedOpen(g.sim, k.id) && !buildingOpen(g, d.lot);
  if (k?.kind === 'unit') { if (chained(g.sim, k.place)) return !inside(g, k.place); }
  if (!k || g.unlocked.has(k.id) || isPersistedOpen(g.sim, k.id) || expected(g, k) || stashOpen(g, k) || cartelOpen(g, k) || brokerOpen(g, k)) return false;
  const b = g.sim.bizAt(k.place), bank = bankLocked(g, d); if (bank !== null) return bank;
  // Behind a gate there is no lock to get at.
  if (k.kind === 'shop' && b && shuttered(g.sim, b) && !inside(g, k.place)) return true;
  // A storage unit opens for whoever rents it or bought what is in it, and nobody is ever shut inside one.
  if (k.kind === 'unit' && isStorage(g.sim, k.place)) return !openTo(g.sim, k.place) && !inside(g, k.place);
  // The hall, the freight office and the council offices are open day and night, and a firm's door for business by day.
  if (k.kind === 'unit' && (roomAt(g.sim, k.place) || wholesaleAt(g.sim, k.place) >= 0 || officeAt(g.sim, k.place) !== null || hangoutAt(g.sim, k.place) !== null)) return false;
  // The landlord has keys to an empty flat, and to one being worked on.
  if (k.kind === 'unit' && (emptyFlat(g.sim, k.place) || (flatAt(g.sim, k.place) && jobAt(g.sim, k.place)))) return false;
  // A building on sale that the player has the keys to for a look round.
  if (k.kind === 'unit' && onView(g.sim, k.place)) return false;
  // Somebody who called about pests lets you in.
  if (k.kind === 'unit' && !b && callAt(g.sim, k.place)?.taken) return false;
  // Somebody whose lease ran out while they were in there can still walk out.
  if (k.kind === 'unit' && !b && inside(g, k.place)) return false;
  // NPC clubs stay locked during daytime hours and open from 6 PM to 4 AM (owned clubs are always open to you).
  if (k.kind === 'unit' && unitOf(g.city, k.place)?.kind === 'club') return b?.faction === 0 ? false : !clubHours(g.sim.state.hour) && !inside(g, k.place);
  if (k.kind === 'unit') return !b && !(officeHours(g.sim.state.hour) && tenantOf(g.city, k.place) && k.place !== fieldOffice(g.sim));
  if (b?.faction === 0) return false;
  if (k.kind !== 'shop') return true; // shops keep their back rooms locked
  if (!b || b.status === 'shut') return true;
  // The front is locked for the night, though nobody is ever locked in.
  if (!g.sim.afterHours(b) || lettingOut(g, k.place)) return false;
  const p = g.player, r = g.roomAt(p.x, p.z, p.y); return !(r?.lot === k.place && (r.kind === 'shop' || r.kind === 'stock'));
}
const bankDoorOf = (g: Game, place: number) => banksOf(g.city).some(l => l.id === lotOf(place));
const inside = (g: Game, place: number) => inPlace(g.sim, place, g.player);
export const lockName = (g: Game, d: Door) => { const k = d.lock!; if (k.kind === 'entry' || k.kind === 'entryFob') return d.o.type === 'back' ? 'Back door' : 'Building entry'; if (k.kind === 'unit') { const own = customName(g.sim, k.place); if (own) return own; if (isStorage(g.sim, k.place)) return unitName(g.sim, k.place); const u = unitOf(g.city, k.place)!, o = lairAt(g.sim, k.place); if (o?.found) return `Safehouse of the ${g.sim.factionName(o.gang)}`; if (officeAt(g.sim, k.place) !== null) return 'Council office'; const hang = hangoutAt(g.sim, k.place); if (hang) return HANGOUTS[hang]; return k.place === fieldOffice(g.sim) ? 'Federal field office' : tenantOf(g.city, k.place)?.name ?? `${specOf(u).label} ${u.name}`; } return k.kind === 'vault' ? 'Strongroom' : k.kind === 'stock' ? 'Stockroom' : g.sim.lotName(k.place); };

/** Starts the lock game on a door. */
export function pickLock(g: Game, door: Door) {
  const gated = door.lock?.kind === 'shop' ? g.sim.bizAt(door.lock.place) : undefined; if (gated && shuttered(g.sim, gated)) { g.hooks.toast('Gated and padlocked for good. Nobody is coming back here soon.', 'info'); return; }
  const lock = door.lock; if (!lock || g.mini) return;
  if (startPick(g, lockGrade(g, door), lockName(g, door), o => {
    g.lockAt = null;
    if (o === 'lost') { g.hooks.toast('The pick snapped, and it was loud', 'bad'); if (bankDoor(g, door, false)) return; if (home(g, door)) callPolice(g, door); else g.commit(4); }
    if (o === 'won') breakIn(g, door);
  }, otherWay(g, door))) { g.lockAt = door; g.lockSeen = 0; }
}
/** How else to get through a door, for somebody with nothing to pick it with. */
export function otherWay(g: Game, door: Door): string | undefined {
  const k = door.lock!;
  if (k.kind === 'unit' && hasKey(g.sim, k.place)) return 'You have a stolen key to it';
  if (k.kind === 'vault') return bankDoorOf(g, k.place) ? 'A teller with a gun on them will unlock it' : undefined;
  const b = k.kind === 'shop' ? g.sim.bizAt(k.place) : undefined;
  return b && b.status !== 'shut' ? 'Or come back when it is open' : undefined;
}
const home = (g: Game, door: Door) => { const k = door.lock!; return g.crowd.list.find(b => b.mode !== 'down' && (k.kind === 'unit' ? b.place === k.place : b.kind === 'clerk' && b.lot === k.place)); };
function callPolice(g: Game, door: Door) {
  const a = home(g, door); if (!a) return;
  g.hooks.toast(a.kind === 'clerk' ? 'The shopkeeper heard you and is calling the police' : 'Someone is home, and they are calling the police', 'bad'); setTimeout(() => { if (a.mode !== 'down' && g.crowd.list.includes(a)) g.setWanted(1); }, 5000);
}
/** Starts on the chain of an eviction or foreclosure. Police who see it come over, as at a lock. */
export function cutChain(g: Game, door: Door) {
  const k = door.lock; if (!k || k.kind !== 'unit' || g.mini || !chained(g.sim, k.place) || !cuttersOut(g.sim, g.weapon)) return;
  g.lockAt = door; g.lockSeen = 0;
  g.startMini(new ChainCut(lockName(g, door), n => g.sfx(n)), o => {
    g.lockAt = null;
    if (o === 'lost') { g.hooks.toast('The cutters slipped and the chain clanged down the hall', 'bad'); g.commit(3); }
    const a = accountOf(g.sim, k.place); if (o !== 'won' || !a) return;
    a.cut = true; g.doors.set(door, true, g.player); g.sfx('latch'); g.hooks.toast(`The chain is off. You have ${hoursLeft(g.sim, a)} hours to get your things out`, 'good'); g.hooks.save();
  });
}
/** Whether a locked door can be forced open with a crowbar (never key-fobbed, vault, bank, chained, shuttered, or steel rollup doors). */
export function canPry(g: Game, d: Door): boolean {
  const k = d.lock;
  if (!k || !isLocked(g, d)) return false;
  if (k.kind === 'fob' || k.kind === 'entryFob' || k.kind === 'vault') return false;
  if (d.o.type === 'rollup' || bankDoorOf(g, k.place)) return false;
  if (k.kind === 'unit' && chained(g.sim, k.place)) return false;
  if (k.kind === 'shop') { const b = g.sim.bizAt(k.place); if (b && shuttered(g.sim, b)) return false; }
  return true;
}
/** Forces a locked door open with a crowbar: instant entry, but loud with a high risk of alerting nearby police and witnesses. */
export function pryDoor(g: Game, d: Door) {
  if (!canPry(g, d) || !hasWeapon(g.sim, 'crowbar') || g.mini) return;
  const at = { x: d.x, z: d.z };
  g.sfx('crash', 0.95, { ...at, y: d.y + 1 });
  g.body.kick(0.05);
  breakIn(g, d, false);
  // Loud bang: any nearby officer hears it immediately, nearby civilians flee, and witnesses ring the police.
  const heardCop = g.crowd.list.some(a => a.kind === 'cop' && a.mode !== 'down' && Math.abs(a.y - d.y) < 3.5 && dist2(a.x, a.z, d.x, d.z) < 24 ** 2);
  if (heardCop) { g.hooks.toast('An officer heard you forcing the door!', 'bad'); g.setWanted(1); }
  else g.commit(15, undefined, () => ring(g, at));
  for (const a of g.crowd.list) if (a.kind === 'civ' && a.mode === 'walk' && Math.abs(a.y - d.y) < 2.5 && dist2(a.x, a.z, d.x, d.z) < 12 ** 2) { a.mode = 'flee'; a.hold = 6; }
}
/** `quiet` for somebody who has the key: nobody in the hall thinks twice. */
function breakIn(g: Game, door: Door, quiet = false) {
  const k = door.lock!; if (bankDoor(g, door, true) || k.kind === 'vault' || k.kind === 'fob' || k.kind === 'entryFob') return;
  g.unlocked.add(k.id); persistOpen(g.sim, k.id); g.doors.set(door, true, g.player); g.sfx('latch');
  if (k.kind === 'entry') { g.hooks.toast("You're in.", 'good'); if (!quiet) g.commit(6); return; }
  const b = k.kind === 'shop' ? g.sim.bizAt(k.place) : undefined;
  // Nobody sleeps in a storage unit. The cameras and the guard are what catch you, see game/storage.ts.
  if (k.kind === 'unit' && isStorage(g.sim, k.place)) { othersAt(g.sim, k.place); g.sim.bump('burglaries'); g.sfx('rollup', 1, door); g.hooks.toast("The door goes up. None of this is yours", 'good'); if (!quiet) g.commit(5); return; }
  if (k.place === fieldOffice(g.sim)) officeOpened(g);
  else if (hideoutOpened(g, k.place)) return;
  // A business that is only shut for the night has its things where they were left, see security.ts.
  else if (b && b.status !== 'shut') { g.sim.bump('burglaries'); g.hooks.toast("You're in. Whatever you take from here belongs to somebody", 'good'); }
  else { const r = g.sim.burgle(k.place, k.kind); if (r.ok) g.say(r); else g.hooks.toast(r.text); }
  callPolice(g, door); if (!quiet) g.commit(9);
}
/** Police who see somebody at a lock come over. */
export function lockStep(g: Game, dt: number) {
  const d = g.lockAt; if (!d || (g.lockSeen += dt) < 0.5) return;
  g.lockSeen = 0; const p = g.player;
  if (dist2(d.x, d.z, p.x, p.z) > 9) { g.endMini('quit'); return; }
  if (g.crowd.list.some(a => a.kind === 'cop' && a.mode !== 'down' && Math.abs(a.y - p.y) < 1.5 && dist2(a.x, a.z, p.x, p.z) < 200 && g.walls.clear(a.x, a.z, p.x, p.z, p.y))) { g.endMini('quit'); g.setWanted(1); }
}
/** Swings the doors, and lets people through the ones that are not locked. */
export function doorStep(g: Game, dt: number) {
  const p = g.player, foot = !g.driving && !g.drone.on, way = g.doors.heading(p);
  const folk = [{ x: p.x, y: foot ? p.y : -99, z: p.z, ...way, opens: false }], push = foot && pushed(g.sim);
  if (push) folk.push({ x: push.x, y: push.y, z: push.z, ...way, opens: false });
  for (const a of g.crowd.list) if (a.mode !== 'down') { const go = a.mode === 'fight' || a.mode === 'flee' || !!a.visit || !!a.errand; folk.push({ x: a.x, y: a.y, z: a.z, dx: go ? -Math.sin(a.yaw) : 0, dz: go ? -Math.cos(a.yaw) : 0, opens: go }); }
  g.doors.update(dt, folk, d => isLocked(g, d), (n, d) => g.sfx(n, 1, d));
}
/** What the player can do with the doors in reach. */
export function doorTargets(g: Game, near: Near, out: Target[]) {
  const p = g.player, inside = (d: Door) => onLot(g.city.lots[d.lot], p.x, p.z);
  for (const d of g.doors.all.values()) {
    if (Math.abs(d.y - p.y) > 1.5 || !near(d.x, d.z, 2.2)) continue;
    const { type } = d.o, k = d.lock, locked = isLocked(g, d); if (type === 'shop' && !locked) continue; // these push open
    // A stair fob reader opens from the floor side, or via fob scanner if you carry one.
    if (k?.kind === 'fob') {
      const scan = locked && hasScanner(g.sim);
      out.push({ ...g.doors.point(d), door: true, label: scan ? 'Scan stair fob reader' : locked ? 'Try the stair door' : d.open ? 'Close the door' : 'Open the door', act: () => {
        if (!locked) { g.doors.set(d, !d.open, p); if (d.open) g.sfx('latch'); return; }
        if (!scan) { g.sfx('tick'); g.hooks.toast(READER_SAYS, 'bad'); return; }
        if (g.mini) return;
        scanFob(g, 0.55, o => {
          if (o === 'lost') { g.hooks.toast('The scanner lost the signal', 'bad'); g.commit(4); }
          if (o !== 'won') return;
          g.unlocked.add(k.id); g.doors.set(d, true, p); g.sfx('latch'); g.hooks.toast('Copied the fob signal. The stair door clicked open', 'good'); g.commit(5);
        });
      } });
      continue;
    }
    if (locked && k?.kind === 'entryFob') {
      const scan = hasScanner(g.sim);
      out.push({ ...g.doors.point(d), door: true, label: scan ? `Scan key fob reader (${type === 'back' ? 'back door' : 'entry'})` : `Locked · key fob required (${type === 'back' ? 'back door' : 'entry'})`, act: () => {
        if (!scan) { g.sfx('tick'); g.hooks.toast('This door is key-fobbed. You need a building fob or a fob scanner (sold at phone & chop shops).', 'bad'); return; }
        if (g.mini) return;
        scanFob(g, 0.55, o => {
          if (o === 'lost') { g.hooks.toast('The scanner lost the signal', 'bad'); g.commit(4); }
          if (o !== 'won') return;
          g.unlocked.add(k.id); persistOpen(g.sim, k.id); g.doors.set(d, true, p); g.sfx('latch'); g.hooks.toast('Copied the fob signal. The door clicked open', 'good'); g.commit(5);
        });
      } });
      continue;
    }
    const mine = !!k && !locked && g.sim.bizAt(k.place)?.faction === 0, room = k?.kind === 'unit' ? roomAt(g.sim, k.place) : null, seat = k?.kind === 'unit' && officeAt(g.sim, k.place) !== null;
    // A unit on the block is looked into and bid on from its door.
    if (locked && k?.kind === 'unit' && saleOn(g.sim) && listingAt(g.sim, k.place)?.state === 'open') { out.push({ ...g.doors.point(d), door: true, label: `Look in and bid (${unitName(g.sim, k.place)})`, act: () => startAuction(g, d), alt: { label: 'Try the lock', act: () => { g.sfx('tick'); g.hooks.door(d); } } }); continue; }
    // A home is knocked on first. Whatever else can be done with its door is the second thing.
    const call = locked ? knockLabel(g, d) : null;
    if (call) { out.push({ ...g.doors.point(d), door: true, label: call, act: () => knock(g, d), alt: hasKey(g.sim, k!.place) ? { label: 'Use the stolen key', act: () => breakIn(g, d, true) } : { label: flatAt(g.sim, k!.place) ? 'Try the lock' : 'Try the lock, rent or buy', act: () => { g.sfx('tick'); g.hooks.door(d); } } }); continue; }
    const buzzed = !locked && (k?.kind === 'entry' || k?.kind === 'entryFob') && !hasFob(g.sim, d.lot) && awaitedIn(g.sim, d.lot);
    out.push({ ...g.doors.point(d), door: true, label: locked && type === 'rollup' ? `Try ${unitName(g.sim, k!.place)} · ${picksLeft(g.sim)}` : locked && k!.kind === 'entry' ? `Try ${type === 'back' ? 'the back door' : 'the lobby door'} · ${picksLeft(g.sim)}` : locked && k!.kind === 'unit' && chained(g.sim, k!.place) ? `Chained. ${unitOf(g.city, k!.place)!.name}` : locked ? `${`Try ${k!.kind === 'unit' ? unitOf(g.city, k!.place)!.name : k!.kind === 'shop' ? (type === 'staff' ? 'the back door' : 'the front door') : k!.kind === 'vault' ? 'the vault door' : 'the stockroom door'}`} · ${picksLeft(g.sim)}` : d.open ? 'Close the door' : mine ? 'Open your door' : room ? ROOMS[room] : seat ? 'Council office' : { street: shopLevel(g.city.lots[d.lot]) ? `Go in. ${g.sim.lotName(d.lot)} is on the 2nd floor` : buzzed ? 'Go in (buzzed in)' : 'Go in', back: inside(d) ? 'Go out the back' : buzzed ? 'Go in the back way (buzzed in)' : 'Go in the back way', roof: 'Go out on the roof', staff: 'Open the staff door' }[type as string] ?? 'Open the door', act: () => { if (locked) { g.sfx('tick'); g.hooks.door(d); } else { d.closer = false; g.doors.set(d, !d.open, p); if (d.open) g.sfx('latch'); } }, alt: locked && k!.kind === 'unit' && hasKey(g.sim, k!.place) ? { label: 'Use the stolen key', act: () => breakIn(g, d, true) } : locked && canPry(g, d) && crowbarOut(g.sim, g.weapon) ? { label: 'Force open with crowbar (loud)', act: () => pryDoor(g, d) } : undefined });
  }
}
