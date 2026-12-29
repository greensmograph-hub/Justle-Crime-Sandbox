/**
 * What is on the Jobs page of the new phone: everything the player has taken on, how far along each is in a word and a
 * colour, and where it is. No DOM in here, so it is tested on its own. The page itself is in jobpane.ts.
 */
import type { Game } from '../game/game';
import { DRY, buyerOf, dryBuyer } from '../sim/drybuyer';
import { bustText, hoursFor as bustHours, type Bust } from '../sim/bust';
import { ITEMS } from '../sim/data';
import { of as exporterOf, yardOf } from '../sim/exporter';
import type { HotelDesk } from '../sim/hotels';
import { bigPlace, bigSpot, bigText, hoursLeft, type Big } from '../sim/missions';
import { pestsOf, type Call } from '../sim/pests';
import { errands, jobOf as outingOf } from '../sim/rough';
import { crewsHere } from '../sim/rivals';
import { money, type Job as Errand } from '../sim/sim';
import type { Gig } from '../sim/online';
import { lotOf, lotPoint } from '../world/city';
import type { Level } from './stations';

export type Stage = 'plan' | 'underway' | 'done';
export interface Spot { x: number; z: number; label: string }
export type Work =
  | { kind: 'errand'; job: Errand } | { kind: 'bust'; bust: Bust } | { kind: 'pest'; call: Call } | { kind: 'hotel'; desk: HotelDesk }
  | { kind: 'exporter' } | { kind: 'pillows' } | { kind: 'big'; big: Big } | { kind: 'render'; gig: Gig };
export interface Entry { id: string; emoji: string; title: string; status: string; level: Level; stage: Stage; at?: Spot; work: Work }
/** Hours left at which a job turns red. */
export const SOON = 6;
const RANK: Record<Level, number> = { bad: 0, bank: 1, cash: 2, you: 3 };
export const lotSpot = (g: Game, lot: number): Spot => ({ ...lotPoint(g.city.lots[lotOf(lot)], 0), label: g.sim.lotName(lot) });
export const left = (g: Game, due: number) => Math.max(0, Math.round(due - g.sim.now()));
/** The corner crew out breaking a place for this job, if one is. */
export const crewOn = (g: Game, j: Bust) => crewsHere(g.sim).find(c => outingOf(g.sim, c)?.errand === `bust:${j.id}`);
/** Whether a crew could still be sent: nobody has been. */
export const canSend = (g: Game, j: Bust) => errands(g.sim, 'bust').some(e => e.key === `bust:${j.id}`);

/** `going` holds the jobs the player has said they will see to themselves, which the game keeps no note of. */
export function entries(g: Game, going: ReadonlySet<string> = new Set()): Entry[] {
  const { sim } = g, s = sim.state, out: Entry[] = [];
  const add = (id: string, emoji: string, title: string, stage: Stage, [level, status]: [Level, string], work: Work, at?: Spot) => out.push({ id, emoji, title, stage, level, status, work, at });
  /** Red when time is nearly up, otherwise what was asked for. */
  const clock = (hours: number, level: Level, word: string): [Level, string] => (hours < SOON ? ['bad', 'Expiring soon'] : [level, word]);
  for (const j of s.jobs) {
    const dest = (j.kind === 'errand' || j.kind === 'scout') && j.got ? s.people[j.giver].lot : j.target;
    const icon = j.kind === 'collect' || j.kind === 'tab' ? '💵' : j.kind === 'warn' ? '⚠️' : j.kind === 'scout' ? '👁️' : j.kind === 'fix' ? '🔧' : j.kind === 'pest' ? '🪳' : '📦';
    const ready = (j.kind === 'errand' || j.kind === 'scout') && !!j.got;
    add(`j${j.id}`, icon, sim.jobText(j), ready ? 'done' : 'underway', ready ? ['cash', 'Ready to turn in'] : clock(left(g, j.due), 'you', 'In progress'), { kind: 'errand', job: j }, lotSpot(g, dest));
  }
  for (const j of s.x.bust.jobs) {
    const id = `b${j.id}`, hours = bustHours(sim, j), out_ = !!crewOn(g, j), stage: Stage = j.done ? 'done' : out_ || going.has(id) ? 'underway' : 'plan';
    add(id, '🔨', j.done ? bustText(sim, j) : `Bust up ${sim.lotName(j.lot)}`, stage, j.done ? ['cash', 'Ready to collect'] : clock(hours, stage === 'plan' ? 'bank' : 'you', stage === 'plan' ? 'Choose how to hit' : out_ ? 'Crew is out' : 'In progress'), { kind: 'bust', bust: j }, lotSpot(g, j.done ? s.people[j.giver].lot : j.lot));
  }
  const P = pestsOf(sim);
  for (const c of P.calls) {
    const sent = Object.values(P.errands).some(e => e.place === c.place), taken = c.taken || sent;
    add(`p${c.place}`, '🪳', `Spray ${sim.lotName(c.place)}`, taken ? 'underway' : 'plan', taken ? ['you', sent ? 'Crew is out' : 'In progress'] : ['bank', 'Open call'], { kind: 'pest', call: c }, lotSpot(g, c.place));
  }
  for (const h of s.x.missions.hotels) {
    const d = h.deal; if (!d) continue; const full = d.got >= d.n;
    add(`h${h.lot}`, '🏨', `${sim.lotName(h.lot)} · ${ITEMS[d.item].name}`, full ? 'done' : 'underway', full ? ['cash', 'Order filled'] : left(g, d.due) < SOON * 2 ? ['bad', 'Due soon'] : d.missed ? ['bank', 'Came up short'] : ['you', `${d.got} / ${d.n} delivered`], { kind: 'hotel', desk: h }, lotSpot(g, h.lot));
  }
  const pillows = dryBuyer(sim).offer;
  if (pillows) add('pillows', '🛏️', `Dry weed for ${buyerOf(sim)!.first}`, 'underway', [s.day >= pillows.until ? 'bad' : 'bank', s.day >= pillows.until ? 'Gone tomorrow' : pillows.got ? `${pillows.got} handed over` : 'Waiting for you'], { kind: 'pillows' }, lotSpot(g, pillows.lot));
  const x = exporterOf(sim);
  if (x.vouched) {
    const open = x.list.filter(w => w.state === 'open' || w.state === 'taken').length, y = yardOf(sim.city);
    add('exporter', '🚗', 'The Exporter', 'underway', sim.now() < x.shut ? ['bank', 'Lot shut'] : open ? ['bank', `${open} ${open === 1 ? 'car' : 'cars'} wanted`] : ['you', 'Waiting for a list'], { kind: 'exporter' }, { x: y.x, z: y.z, label: 'The Exporter' });
  }
  for (const j of s.x.missions.jobs) {
    const hours = hoursLeft(sim, j), spot = bigSpot(sim, j);
    add(`m${j.id}`, '💼', bigText(sim, j), j.ready ? 'done' : 'underway', j.ready ? ['cash', 'Pick your reward'] : j.kind === 'guard' ? (hours < 4 ? ['bad', 'They are coming'] : ['bank', 'Be there at 8 PM']) : clock(hours, 'you', 'In progress'), { kind: 'big', big: j }, { x: spot.x, z: spot.z, label: sim.lotName(j.ready ? s.people[j.giver].lot : bigPlace(sim, j)) });
  }
  for (const q of s.online.gigs.filter(q => q.taken)) add(`g${q.id}`, '🖥️', `Render for ${q.client}`, 'underway', clock(left(g, q.due), 'you', `${Math.floor(q.frames - q.left)} / ${q.frames} frames`), { kind: 'render', gig: q });
  return out.sort((a, b) => RANK[a.level] - RANK[b.level]);
}
export const payText = (g: Game, e: Entry) => { const w = e.work; return w.kind === 'errand' ? money(w.job.pay) : w.kind === 'bust' ? money(w.bust.pay) : w.kind === 'pest' ? money(w.call.pay) : w.kind === 'render' ? money(w.gig.pay) : w.kind === 'pillows' ? `${money(DRY.each)} each` : ''; };
