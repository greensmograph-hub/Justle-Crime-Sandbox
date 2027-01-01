/**
 * What is on the Jobs page of the new phone: everything the player has taken on, how far along each is in a word and a
 * colour, and where it is. No DOM in here, so it is tested on its own. The page itself is in jobpane.ts.
 */
import type { Game } from '../game/game';
import { boardingSpot } from '../game/leaving';
import { BULK_IDS, BULK_SPECS, bulkAccount, bulkPerson, type BulkId } from '../sim/bulkbuyers';
import { SIDE_JOB_META, sideJobsOf, type SideJob } from '../sim/sidejobs';
import { sideJobSpot } from './sidejobs';
import { CARTELS, accountOf, type CartelId } from '../sim/cartel';
import { of as carTroubleOf } from '../sim/cartrouble';
import { DRY, buyerOf, dryBuyer } from '../sim/drybuyer';
import { bustText, hoursFor as bustHours, type Bust } from '../sim/bust';
import { ITEMS } from '../sim/data';
import { nameOfSleuth, sleuths, type Sleuth } from '../sim/detective';
import { of as exporterOf, yardOf } from '../sim/exporter';
import type { HotelDesk } from '../sim/hotels';
import { ROUTES, planOf as leavePlanOf, type Route } from '../sim/leaving';
import { bigPlace, bigSpot, bigText, hoursLeft, type Big } from '../sim/missions';
import { pestsOf, type Call } from '../sim/pests';
import { spotOf as raceSpotOf, type Meet as RaceMeet } from '../sim/racing';
import { errands, jobOf as outingOf } from '../sim/rough';
import { crewsHere, type Talk } from '../sim/rivals';
import { due as sparkleDue, type Residency } from '../sim/sparkle';
import { lotStore, saleOn } from '../sim/storage';
import { money, type Job as Errand, type Person } from '../sim/sim';
import type { Gig } from '../sim/online';
import { awaited, meetingLot, meetingVenue } from '../sim/visits';
import { warNow, type Flash } from '../sim/war';
import { lotOf, lotPoint } from '../world/city';
import type { Level } from './stations';

export type Stage = 'plan' | 'underway' | 'done';
export interface Spot { x: number; z: number; label: string }
export type Work =
  | { kind: 'errand'; job: Errand } | { kind: 'bust'; bust: Bust } | { kind: 'pest'; call: Call } | { kind: 'hotel'; desk: HotelDesk }
  | { kind: 'exporter' } | { kind: 'pillows' } | { kind: 'big'; big: Big } | { kind: 'render'; gig: Gig }
  | { kind: 'meet'; who: Person; until: number; venue: number | null }
  | { kind: 'pickup'; cartel: CartelId; index: number }
  | { kind: 'sparkle'; lot: number; res: Residency }
  | { kind: 'war'; flash: Flash }
  | { kind: 'sitdown'; talk: Talk }
  | { kind: 'race'; meet: RaceMeet }
  | { kind: 'cartrouble'; mode: 'left' | 'boss' }
  | { kind: 'storage'; wonCount: number; auction: boolean }
  | { kind: 'detective'; sleuth: Sleuth; lot: number; warn: boolean }
  | { kind: 'escape'; route: Route }
  | { kind: 'bulk'; bulkId: BulkId }
  | { kind: 'side'; job: SideJob };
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

  // Introduced peds & "who's looking for work" meetups (public venues or home visits).
  for (const id in s.x.visits.waiting) {
    const w = s.x.visits.waiting[id], p = s.people[+id];
    if (!p || w.seen || !awaited(sim, p)) continue;
    const venue = meetingVenue(sim, p), lot = meetingLot(sim, p);
    const readyHire = p.rel >= sim.trustFor('hire', p);
    const spot: Spot = { ...lotPoint(g.city.lots[lot], 0), label: venue !== null ? `Meet ${p.first} at ${sim.lotName(venue)}` : `${p.first}'s home` };
    add(`v${p.id}`, '🤝', readyHire ? `Meet ${sim.name(p)} (recruit)` : `Meet ${sim.name(p)}`, 'underway', clock(left(g, w.until), readyHire ? 'cash' : 'you', venue !== null ? `At ${sim.lotName(venue)}` : 'Waiting at home'), { kind: 'meet', who: p, until: w.until, venue }, spot);
  }

  // Cartel Brick & Glint salt shipments waiting for pickup.
  for (const id of Object.keys(CARTELS) as CartelId[]) {
    const ships = accountOf(sim, id).ship ?? [];
    ships.forEach((q, idx) => {
      if (q.n <= 0) return;
      const what = id === 'brick' ? 'Brick' : 'Glint salts';
      add(`c${id}${idx}`, '📦', `Pick up ${q.n} ${what}`, 'done', ['cash', 'Ready for pickup'], { kind: 'pickup', cartel: id, index: idx }, { x: q.spot.x, z: q.spot.z, label: `${what} pickup` });
    });
  }

  // Sparkle club residency drops due tonight.
  for (const key of Object.keys(s.x.sparkle.residency)) {
    const lot = +key; if (!sparkleDue(sim, lot)) continue;
    const res = s.x.sparkle.residency[lot];
    add(`sp${lot}`, '✨', `Sparkle drop · ${sim.lotName(lot)}`, 'underway', ['bank', 'Drop due tonight'], { kind: 'sparkle', lot, res }, lotSpot(g, lot));
  }

  // Gang war active flashpoints.
  const flash = warNow(sim)?.flash;
  if (flash && !flash.done) {
    add(`w${flash.lot}`, '🔥', `Flashpoint · ${sim.lotName(flash.lot)}`, 'underway', clock(left(g, flash.until), 'bad', 'Active flashpoint'), { kind: 'war', flash }, lotSpot(g, flash.lot));
  }

  // Arranged gang boss sit-down.
  const talk = s.x.rivals.talk;
  if (talk && talk.until > sim.now()) {
    const live = sim.now() >= talk.at;
    add(`sd${talk.gang}`, '🕶️', `Sit-down · ${sim.factionName(talk.gang)}`, 'underway', live ? ['bank', 'Waiting now'] : ['you', `Starts in ${left(g, talk.at)}h`], { kind: 'sitdown', talk }, { x: talk.x, z: talk.z, label: `Sit-down (${sim.factionName(talk.gang)})` });
  }

  // Street racing meet (once heard about).
  const raceMeet = s.x.racing.meet;
  if (raceMeet && s.x.racing.heard && sim.now() < raceMeet.until) {
    const sp = raceSpotOf(sim, raceMeet), live = sim.now() >= raceMeet.from;
    add(`rc${raceMeet.spot}`, '🏁', `Street race · ${sp.name}`, 'underway', live ? ['bank', 'Racing now'] : ['you', `Starts in ${left(g, raceMeet.from)}h`], { kind: 'race', meet: raceMeet }, { x: sp.x, z: sp.z, label: sp.name });
  }

  // Abandoned player car recovery & stolen gang boss car trouble.
  const ct = carTroubleOf(sim);
  if (ct.left) {
    add('ct_left', '🚘', 'Recover your car', 'underway', ['bank', 'Left in the street'], { kind: 'cartrouble', mode: 'left' }, { x: ct.left.x, z: ct.left.z, label: 'Your car' });
  }
  if (ct.boss?.taken) {
    add('ct_boss', '🚘', `Return ${sim.factionName(ct.boss.gang)} boss's car`, 'underway', ['bad', 'Boss is looking'], { kind: 'cartrouble', mode: 'boss' }, { x: ct.boss.x, z: ct.boss.z, label: `${sim.factionName(ct.boss.gang)} car drop` });
  }

  // Storage auctions & won storage units to clear.
  const storeLot = lotStore(sim);
  if (storeLot && (saleOn(sim) || s.x.storage.won.length > 0)) {
    const won = s.x.storage.won, auction = saleOn(sim);
    const soonest = won.length ? Math.min(...won.map(w => w.until)) : 0;
    add('storage', '🔓', won.length ? `Clear won storage (${won.length})` : 'Storage auction', won.length ? 'done' : 'underway', won.length ? clock(left(g, soonest), 'cash', 'Ready to clear') : ['bank', 'Auction live'], { kind: 'storage', wonCount: won.length, auction }, lotSpot(g, storeLot.id));
  }

  // Detective visits / summons waiting at a building.
  for (const d of sleuths(sim)) {
    const lot = d.visit?.lot; if (lot === undefined) continue;
    const warn = d.visit!.why === 'warn';
    add(`det${d.id}`, '🕵️', `${nameOfSleuth(d)} wants a word`, 'underway', warn ? ['bad', 'Warning'] : ['bank', 'Waiting for you'], { kind: 'detective', sleuth: d, lot, warn }, lotSpot(g, lot));
  }

  // Active escape / get-out-of-town boarding route.
  const esc = leavePlanOf(sim);
  if (esc?.out && esc.route) {
    const q = boardingSpot(g, esc.route);
    add('escape', '✈️', `Get out of town · ${ROUTES[esc.route].name}`, 'done', ['bad', 'Ready to board'], { kind: 'escape', route: esc.route }, { x: q.x, z: q.z, label: ROUTES[esc.route].name });
  }

  // Revealed Bulk Crate Buyer active orders.
  for (const id of BULK_IDS) {
    const acc = bulkAccount(sim, id), o = acc.known ? acc.order : null;
    if (!o) continue;
    const p = bulkPerson(sim, id), name = p ? p.first : BULK_SPECS[id].role;
    add(`bk_${id}`, '📦', `Bulk order · ${name} (${ITEMS[o.item].name})`, 'underway', clock(left(g, o.until), 'cash', `${o.got} / ${o.crates} crates`), { kind: 'bulk', bulkId: id }, { ...lotPoint(g.city.lots[o.lot], 0), label: `${name} · Bulk Buyer` });
  }

  // Expanded side jobs (clean, haul, flyer, watch, repo, sabotage, drop, papers, tail).
  for (const j of sideJobsOf(sim).list) {
    const meta = SIDE_JOB_META[j.kind];
    const prog = j.kind === 'watch' || j.kind === 'tail' ? `${Math.floor(j.progress)}s / ${j.need}s` : j.need > 1 ? `${j.progress} / ${j.need}` : 'In progress';
    add(`sj_${j.id}`, meta.emoji, j.title, j.done ? 'done' : 'underway', j.done ? ['cash', 'Ready to collect'] : clock(left(g, j.due), 'you', prog), { kind: 'side', job: j }, sideJobSpot(g, j));
  }

  return out.sort((a, b) => RANK[a.level] - RANK[b.level]);
}
export const payText = (g: Game, e: Entry) => { const w = e.work; return w.kind === 'errand' ? money(w.job.pay) : w.kind === 'bust' ? money(w.bust.pay) : w.kind === 'pest' ? money(w.call.pay) : w.kind === 'render' ? money(w.gig.pay) : w.kind === 'pillows' ? `${money(DRY.each)} each` : ''; };
