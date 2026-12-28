import { words } from '../dialogue';
import { fieldOffice } from '../sim/feds';
import { onView } from '../sim/landlord';
import { callAt } from '../sim/pests';
import { isHideout } from '../sim/rivals';
import { VISITS } from '../sim/visits';
import { lotOf } from '../world/city';
import { placeLevel } from '../world/interior';
import { tenantOf } from '../world/tenants';
import type { Actor } from './actors';
import { say } from './chatter';
import type { Play } from './features';
import type { Game } from './game';

/**
 * Walking into a firm's office with no business there. The people in it say so and think less of the player. Nobody calls
 * the police over it: getting through a locked door is its own crime, and somebody's home is in visits.ts.
 */
export const WALKIN = { /** Seconds in view before they take it up, so a step through the wrong door costs nothing. */ grace: 1.5, /** Trust each of them loses, once a day. */ trust: 4 };
export const WALKED_IN = 'You walked into the office uninvited';

interface Visit { key: string; t: number; done: boolean }
const visits = new WeakMap<Game, Visit>();

/** The firm whose own rooms a place is, or null for anywhere else, the player's own places included. */
function firmAt(g: Game, place: number) {
  if (place < 1000 || g.sim.bizAt(place) || isHideout(g.sim, place) || place === fieldOffice(g.sim)) return null;
  return tenantOf(g.city, place);
}
/** Whether the player has a reason to be among these people: asked over about pests, shown round, doing a job for one of them, or a friend of one. */
function expected(g: Game, staff: Actor[]) {
  return staff.some(a => callAt(g.sim, a.place)?.taken || onView(g.sim, a.place) || (a.person && (a.person.rel >= VISITS.invite || g.sim.state.jobs.some(j => !j.done && j.giver === a.person!.id))));
}

function step(g: Game, dt: number) {
  const p = g.player, r = g.roomAt(p.x, p.z, p.y), firm = r && firmAt(g, r.lot);
  if (!r || !firm) { visits.delete(g); return; }
  // A firm with several suites, or several floors, is met floor by floor.
  const level = placeLevel(g.city, r.lot), key = `${r.building}:${level}:${firm.name}`;
  let v = visits.get(g); if (v?.key !== key) visits.set(g, (v = { key, t: 0, done: false }));
  if (v.done) return;
  const staff = g.crowd.list.filter(a => a.nest && a.mode !== 'down' && a.place >= 1000 && lotOf(a.place) === r.building && placeLevel(g.city, a.place) === level && firmAt(g, a.place)?.name === firm.name);
  const sees = staff.filter(a => a.mode === 'stand' && Math.abs(a.y - p.y) < 1.5 && g.walls.clear(a.x, a.z, p.x, p.z, p.y)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
  if (!sees.length || (v.t += dt) < WALKIN.grace) return;
  v.done = true;
  if (expected(g, staff)) return;
  const lines = words('office.walkin'), who = sees[0];
  who.greet = 2.5; say(g, who, lines[Math.floor(Math.random() * lines.length)], 'status');
  const day = g.sim.state.day, sore = staff.flatMap(a => a.person ?? []).filter(q => !q.memory.some(m => m.day === day && m.text === WALKED_IN));
  // Kept inside the room: nobody's friends hear about it.
  for (const q of sore) g.sim.feel(q, -WALKIN.trust, WALKED_IN, false);
  if (sore.length) g.hooks.toast(`Walking in uninvited went down badly at ${firm.name}`, 'bad');
}

export const walkinPlay: Play = { step, home(g) { visits.delete(g); } };
