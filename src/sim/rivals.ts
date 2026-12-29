import { hangoutAt } from './hangouts';
import { money } from '../core/money';
import { BOSS, fear, mindOf, remember, vassal } from './bosses';
import { quiet } from './leverage';
import { noteGangBackedRetaliation } from './detective';
import { noteGangCrime } from './infra';
import { eventRaidModifiers } from './scenarioEvents';
import { RIVALS as MOOD } from './options';
import { JOBS, crewFull, startsOnDays, within } from './schedule';
import { Rng, clamp, dist2 } from '../core/rng';
import { lotOf, lotPoint } from '../world/city';
import { mainRoom, planOf } from '../world/interior';
import { makeNamer } from '../world/names';
import { WEAPONS, type WeaponId } from './arms';
import { GANGS, ITEMS, NEMESIS, RIVALS, type Gang, type Item } from './data';
import type { Feature } from './features';
import { fieldOffice } from './feds';
import { officeAt } from './council';
import { roomAt } from './hall';
import { wholesaleAt } from './wholesale';
import { isTied } from './tied';
import { buried, crowned, fileOf, heir, livesOn, working } from './nemesis';
import { activePrinciple, gangLootItems, layingLow, principleWeapon, rebuilding } from './gangops';
import { chill } from './chain';
import { listener } from './outreach';
import type { Biz, Faction, Person, Result, Sim } from './sim';
import { yardBy } from './handoff';
import { attacked, called, riseOf } from './rise';
import { bossDown } from './turning';
import { fallen } from './war';
import { pickVenue, seatWord, venueName, wayIn, type Meet } from './sitdown';

/**
 * Rival gangs and corner crews. Each gang is a boss and named people who can die for good, a safehouse with its savings, and shops.
 * They grow, fight each other, and deal with the player through treaties, wars and sit-downs. Corner crews hold one corner, and only
 * the ones the player gets behind ever grow, see rise.ts.
 */
export type Temper = 'hothead' | 'greedy' | 'careful' | 'proud';
/** `price`: what they ask for a deal. `war`: how easily anger turns into one. */
export const TEMPERS: Record<Temper, { label: string; note: string; price: number; war: number }> = {
  hothead: { label: 'Hothead', note: 'Starts wars easily, and only talks peace when it is losing', price: 1, war: 1.6 },
  greedy: { label: 'Greedy', note: 'Everything can be arranged, for more money', price: 1.45, war: 0.8 },
  careful: { label: 'Careful', note: 'Would rather have a deal than a fight', price: 0.8, war: 0.5 },
  proud: { label: 'Proud', note: 'Only sides with somebody who holds real turf', price: 1.15, war: 1 },
};
export interface Member { who: number; boss: boolean; /** The shop they stand at by day, or -1 to stay in the safehouse. */ post: number; gun: WeaponId | null; /** In a cell until this hour. */ cell: number }
export type Deal = 'turf' | 'peace' | 'pact';
export const DEALS: Record<Deal, { label: string; note: string }> = {
  turf: { label: 'Keep our distance', note: 'Neither side opens anything on the corners where the other has a place, or right next to them' },
  peace: { label: 'No attacks', note: 'They leave your places and your people alone, and you leave theirs' },
  pact: { label: 'War together', note: 'No attacks between you, and they go after another gang with you' },
};
export interface Treaty { kind: Deal; until: number; against: Gang | 0 }
export interface Outfit {
  gang: Gang; temper: Temper; /** Everybody still alive. */ members: Member[]; lair: number; /** The player knows where the safehouse is. */ found: boolean; treaties: Treaty[];
  /** The day a war with the player began, or 0, and how it is going: above zero is good for the player. */ war: number; score: number;
  /** A sit-down they want: what for, and until when. */ wants: { kind: Deal; against: Gang | 0; until: number } | null;
  /** The day the last of them fell, or 0, and whether the safehouse has been emptied since. */ gone: number; looted: boolean;
}
export interface Talk extends Meet { gang: Gang; at: number; until: number; theirs: { kind: Deal; against: Gang | 0 } | null; told: boolean; /** The player turned up. */ met: boolean;
  /** They mean to jump the player, and who the player is bringing, see outreach.ts. */ trap?: boolean; backup?: number }
export interface CornerCrew { corner: number; /** The shop they hang around in front of. */ lot: number; boss: number; /** Set on a hustle crew, and what they go by online. They hold no corner: `corner` only says whose district they are in, see hangouts.ts. */ hustle?: string; taste: 'fists' | 'money'; /** The player may sell on their corner. */ paid: boolean; /** They leave the shopkeepers alone. */ calm: boolean; lead: number; /** Where they keep their things. */ stash: number; /** Up to 0.40 a hit they were paid for was kept here. It is in rough.ts now. */ hit?: Gang | 0; /** Rival gang that vassalized/backed this corner crew as a street satellite, or 0. */ patron?: Gang | 0; state: 'here' | 'beaten' | 'gone' }
export interface Rivals {
  outfits: Outfit[]; crews: CornerCrew[]; /** What the player's word is worth, 0 to 100. */ word: number; talk: Talk | null;
  /** The day two gangs last fought, by "1-2". */ feuds: Record<string, number>; /** What is in each strongbox not opened yet. */ boxes: number[];
  /** Goods on the way: from a corner crew, or from a gang after a deal. */ drops: { lot: number; at: number; item: Item; n: number; gang?: Gang }[];
}
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Rivals => sim.state.x.rivals;
const pair = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;

// ---------- lookups ----------
export const outfitOf = (sim: Sim, g: Gang) => of(sim).outfits[g - 1];
export const person = (sim: Sim, m: Member) => sim.state.people[m.who];
export const bossOf = (o: Outfit) => o.members.find(m => m.boss);
export const shopsOf = (sim: Sim, g: Faction) => sim.state.biz.filter(b => b.faction === g);
export const the = (sim: Sim, g: Gang) => `The ${sim.factionName(g)}`;
/** The same in the middle of a sentence. */
export const low = (sim: Sim, g: Gang) => `the ${sim.factionName(g)}`;
export const memberBy = (sim: Sim, who: number) => { for (const o of of(sim).outfits) { const m = o.members.find(q => q.who === who); if (m) return { o, m }; } return null; };
export const crewsHere = (sim: Sim) => of(sim).crews.filter(c => c.state === 'here');
export const crewBy = (sim: Sim, who: number) => of(sim).crews.find(c => c.boss === who);
export const crewAt = (sim: Sim, corner: number) => of(sim).crews.find(c => !c.hustle && c.state === 'here' && (c.corner === corner || !!riseOf(sim, c)?.more.includes(corner)));
export const crewName = (sim: Sim, c: CornerCrew) => c.hustle ?? `the ${sim.city.corners[c.corner].name.split(/ (?:&|and|\/) /)[0]} crew`;
/** Whether a corner crew stands in the way: of selling here, or with `hold` of taking a shop over. */
export function crewBars(sim: Sim, b: Biz, hold = false) { const c = crewAt(sim, sim.lot(b).corner); return !!c && (hold || !c.paid); }
export const lairAt = (sim: Sim, place: number) => of(sim).outfits.find(o => o.lair === place && !(o.gone && o.looted));
export const stashAt = (sim: Sim, place: number) => of(sim).crews.find(c => c.stash === place && c.state !== 'gone');
/** A gang's or a crew's hideout, one of the smugglers' rooms, or a council office: nobody else gets to use those, and they are not for sale. */
export const isHideout = (sim: Sim, place: number) => !!lairAt(sim, place) || hangoutAt(sim, place) !== null || !!stashAt(sim, place) || roomAt(sim, place) !== null || officeAt(sim, place) !== null || wholesaleAt(sim, place) >= 0;
export const dealWith = (sim: Sim, g: Gang, kind: Deal) => outfitOf(sim, g).treaties.find(t => t.kind === kind && t.until > sim.now());
/** A gang the player has struck that has no shop left. */
export const starving = (sim: Sim, g: Gang) => !shopsOf(sim, g).length && Object.keys(mindOf(sim, g).blows).length > 0;
/** A treaty that says no violence, or a gang that works for the player. */
export const atPeace = (sim: Sim, g: Gang) => vassal(sim, g) || !!(dealWith(sim, g, 'peace') ?? dealWith(sim, g, 'pact'));
/** Where somebody in a gang is right now: a shop, the safehouse, a sit-down or a cell. */
export function whereIs(sim: Sim, o: Outfit, m: Member): number | 'lair' | 'talk' | 'cell' {
  const now = sim.now(), t = of(sim).talk, h = sim.state.hour; if (m.cell > now) return 'cell';
  if (t?.gang === o.gang && m.boss && now >= t.at) return 'talk';
  // The boss keeps off the street. Anybody who wants to see them goes through their people, see chain.ts.
  const b = !m.boss && m.post >= 0 && within(h, JOBS.gang) ? sim.bizAt(m.post) : undefined;
  return b?.faction === o.gang && !sim.offline(b) ? m.post : 'lair';
}
export const atHome = (sim: Sim, o: Outfit) => o.members.filter(m => whereIs(sim, o, m) === 'lair');
export const postedAt = (sim: Sim, b: Biz) => (b.faction > 0 ? outfitOf(sim, b.faction as Gang).members.filter(m => whereIs(sim, outfitOf(sim, b.faction as Gang), m) === b.lot) : []);
/** How two gangs stand with each other. */
export const fighting = (sim: Sim, a: Gang, b: Gang) => (of(sim).feuds[pair(a, b)] ?? -99) > sim.state.day - 6;
export const wordName = (n: number) => (n < RIVALS.worthless ? 'worth nothing' : n < RIVALS.trusted ? 'doubted' : n < 75 ? 'good' : 'solid');
/** Whether a corner is on, or right next to, one where this side has a place. */
export function borders(sim: Sim, corner: number, f: Faction, skip = -1) {
  const near = new Set([corner, ...sim.city.corners[corner].adj]); return sim.state.biz.some(b => b.faction === f && b.lot !== skip && b.status !== 'shut' && near.has(sim.lot(b).corner));
}
const at = (sim: Sim, lot: number) => lotPoint(sim.city.lots[lotOf(lot)], 0);
const gap = (sim: Sim, a: number, b: number) => { const p = at(sim, a), q = at(sim, b); return Math.sqrt(dist2(p.x, p.z, q.x, q.z)); };
const anger = (sim: Sim, g: Gang, n: number) => { const h = sim.state.hostility; h[g] = clamp(h[g] + n, 0, 100); };

// ---------- setting up ----------
function newFace(sim: Sim, rng: Rng, lot: number): Person {
  const s = sim.state, names = makeNamer(rng), id = s.people.length;
  const p: Person = { id, first: names.first(), last: names.surname(), family: 20000 + id, job: 'gang', lot, rel: 0, favors: 0, progress: 0, links: [], memory: [], met: false, chatDay: -1, leanDay: -9, look: rng.int(0, 1e6), crew: null, post: -1 };
  s.people.push(p); return p;
}
const GUNS: readonly (readonly [WeaponId | null, number])[] = [[null, 3], ['blade', 2], ['bat', 2], ['pistol', 4], ['snub', 3], ['shotgun', 1], ['smg', 1]];
function join(sim: Sim, rng: Rng, o: Outfit, boss = false) { const p = newFace(sim, rng, o.lair), gun = boss ? rng.pick(['pistol', 'snub', 'smg'] as const) : rng.weighted(GUNS); o.members.push({ who: p.id, boss, post: -1, gun, cell: 0 }); return p; }
/** A flat, loft or warehouse near a shop that nobody else uses. */
function hideout(sim: Sim, rng: Rng, near: number, wide: boolean): number {
  const { city } = sim, office = fieldOffice(sim), out: number[] = [];
  for (const l of [...city.lots].sort((a, b) => gap(sim, a.id, near) - gap(sim, b.id, near))) {
    if (l.id === city.home || l.mark) continue;
    for (const u of planOf(city, l.id).units.values()) {
      if (!(wide ? ['loft', 'warehouse', 'flat'] : ['flat', 'studio', 'lockup']).includes(u.kind) || u.place === office || sim.bizAt(u.place) || isHideout(sim, u.place)) continue;
      const r = mainRoom(city, u.place); if (!wide || (r.u1 - r.u0) * (r.v1 - r.v0) > 20) out.push(u.place);
    }
    if (out.length >= 10) break;
  }
  return out.length ? rng.pick(out) : -1;
}
/** Spawns a splinter corner crew led by an exiled Boss or Underboss on an open corner. Returns the corner id, or -1 if none free. */
export function spawnSplinterCrew(sim: Sim, who: number): number {
  const r = of(sim), { state: s, city, rng } = sim, p = s.people[who];
  if (!p) return -1;
  const taken = new Set(r.crews.filter(c => c.state === 'here').map(c => c.corner));
  const candidates = city.corners.filter(c => !c.roads && !taken.has(c.id) && s.biz.some(b => sim.lot(b).corner === c.id && b.status !== 'shut') && s.biz.every(b => b.lot >= 1000 || sim.lot(b).corner !== c.id || b.faction <= 0));
  if (!candidates.length) return -1;
  const corner = rng.pick(candidates);
  const lot = s.biz.find(b => sim.lot(b).corner === corner.id && b.status !== 'shut')!.lot;
  const stash = hideout(sim, rng, lot, false);
  p.job = 'gang'; p.lot = stash >= 0 ? stash : lot;
  r.crews.push({ corner: corner.id, lot, boss: who, taste: 'fists', paid: false, calm: false, lead: -9, stash: stash >= 0 ? stash : lot, state: 'here' });
  return corner.id;
}

/** Everybody gets a shop to stand at. One of them minds the safehouse, unless there are too few. */
export function posts(sim: Sim, o: Outfit) {
  const shops = shopsOf(sim, o.gang).filter(b => b.status !== 'shut').sort((a, b) => Number(['bar', 'diner'].includes(sim.kind(b))) - Number(['bar', 'diner'].includes(sim.kind(a))) || a.lot - b.lot), boss = bossOf(o);
  // Whoever matters least stays in, so the people with a job can be found.
  const weight = (m: Member) => { const j = fileOf(sim, m.who)?.job; return j === 'right' ? 2 : j ? 1 : 0; }, rest = o.members.filter(m => !m.boss).sort((a, b) => weight(a) - weight(b));
  if (boss) boss.post = -1;
  rest.forEach((m, i) => { m.post = shops.length && (i || rest.length < 3) ? shops[(i + (shops.length > 1 ? 1 : 0)) % shops.length].lot : -1; });
}
function settle(sim: Sim, rng: Rng, g: Gang) {
  const { state: s, city } = sim, held = s.biz.filter(b => b.faction >= 0), open = s.biz.filter(b => b.faction === -1 && b.status === 'free' && b.owner >= 0 && sim.kind(b) !== 'bank' && !city.corners[sim.lot(b).corner].roads && !s.people[b.owner].met && !s.people[b.owner].crew && gap(sim, b.lot, city.home) > 95);
  if (!open.length) return;
  const room = (b: Biz) => Math.min(...held.map(h => gap(sim, h.lot, b.lot) * (h.faction ? 1 : 0.8))), seat = open.reduce((a, b) => (room(b) > room(a) ? b : a));
  for (const b of open.sort((a, c) => gap(sim, a.lot, seat.lot) - gap(sim, c.lot, seat.lot)).slice(0, 3)) {
    b.status = 'gang'; b.faction = g; b.protect = false; const c = sim.lot(b).corner, v = s.influence[c]; v[g] = Math.max(v[g], 6);
    for (const n of city.corners[c].adj) s.influence[n][g] = Math.max(s.influence[n][g], 2.6);
  }
}
/** Two older gangs, two newer ones, and a handful of crews that hold one corner each. Saves from before any of this get them on loading. */
function ready(sim: Sim) {
  const r = of(sim), { state: s, city } = sim;
  // Up to 0.22 they met on the pavement outside a shop. One arranged in an older save moves indoors.
  if (r.talk && !r.talk.venue) { const m = pickVenue(sim, shopsOf(sim, r.talk.gang)[0]?.lot ?? city.home); r.talk = m && { ...r.talk, ...m }; }
  if (r.outfits.length) return;
  const rng = new Rng(s.seed ^ 0x7a31c5d), tempers = rng.shuffle(Object.keys(TEMPERS) as Temper[]);
  for (const g of GANGS) {
    if (g > 2 && !s.biz.some(b => b.faction === g)) settle(sim, rng, g);
    const o: Outfit = { gang: g, temper: tempers[g - 1], members: [], lair: -1, found: false, treaties: [], war: 0, score: 0, wants: null, gone: 0, looted: false };
    r.outfits.push(o); o.lair = hideout(sim, rng, shopsOf(sim, g)[0]?.lot ?? city.home, true);
    join(sim, rng, o, true); for (let i = 0; i < RIVALS.start[g - 1]; i++) join(sim, rng, o); posts(sim, o);
  }
  const spots = rng.shuffle(city.corners.filter(c => { if (c.roads) return false; const shops = s.biz.filter(b => sim.lot(b).corner === c.id); return shops.filter(b => b.status === 'free').length > 1 && shops.every(b => b.faction === -1 && !s.people[b.owner]?.met && sim.kind(b) !== 'bank' && gap(sim, b.lot, city.home) > 110) && sim.control(c.id) < 0; }));
  for (const c of spots) {
    if (r.crews.length >= RIVALS.crews) break; if (r.crews.some(q => c.adj.includes(q.corner))) continue;
    const lot = rng.pick(s.biz.filter(b => sim.lot(b).corner === c.id && b.status === 'free')).lot, stash = hideout(sim, rng, lot, false); if (stash < 0) continue;
    r.crews.push({ corner: c.id, lot, boss: newFace(sim, rng, stash).id, taste: r.crews.length % 2 ? 'money' : 'fists', paid: false, calm: false, lead: -9, stash, state: 'here' });
  }
}

// ---------- anger, war and broken deals ----------
export function startWar(sim: Sim, g: Gang, text: string) {
  const o = outfitOf(sim, g); if (o.war || o.gone) return;
  o.war = sim.state.day; o.score = 0; o.wants = null; sim.state.hostility[g] = 100; sim.bump('wars'); sim.report(text); sim.say(text, 'bad');
}
function endWar(sim: Sim, o: Outfit, cool: number) { o.war = 0; o.score = 0; sim.state.hostility[o.gang] = Math.min(sim.state.hostility[o.gang], cool); }
/** The player went back on a deal. Everybody hears about it, and the gang takes it as war. */
export function breakDeals(sim: Sim, g: Gang, why: string, kinds: Deal[] = ['turf', 'peace', 'pact']) {
  const o = outfitOf(sim, g), r = of(sim), cut = o.treaties.filter(t => t.until > sim.now() && kinds.includes(t.kind)); if (!cut.length) return false;
  o.treaties = []; r.word = Math.max(0, r.word - RIVALS.broke); remember(sim, g, 'broke'); startWar(sim, g, `${the(sim, g)} say you broke your word: ${why}`); return true;
}
/** A gang that works for the player stops doing so the moment the player turns on it. */
function revolt(sim: Sim, g: Gang) { if (!vassal(sim, g)) return; mindOf(sim, g).works = 0; startWar(sim, g, `You turned on your own. ${the(sim, g)} don't work for you any more`); }
/** The player laid hands on one of them. */
export function crossed(sim: Sim, g: Gang, n: number) {
  const r = of(sim), o = outfitOf(sim, g); anger(sim, g, n); chill(sim, g); revolt(sim, g); noteGangBackedRetaliation(sim, g);
  if (r.talk?.gang === g && sim.now() >= r.talk.at) { r.talk = null; o.treaties = []; r.word = Math.max(0, r.word - RIVALS.broke); startWar(sim, g, `You drew blood at a sit-down. ${the(sim, g)} want you dead, and nobody trusts your word`); }
  else breakDeals(sim, g, 'you attacked their people', ['peace', 'pact']);
}
/** Somebody in a gang is dead. The next in line takes over, and the name lives on as long as anybody does. */
export function die(sim: Sim, o: Outfit, m: Member, byPlayer: boolean) {
  const p = person(sim, m), r = of(sim), led = !!working(sim, o.gang, 'right'); buried(sim, o, m, byPlayer); o.members = o.members.filter(q => q !== m);
  if (byPlayer) { sim.bump('fallen'); o.score += m.boss ? 40 : 18; anger(sim, o.gang, m.boss ? 40 : 15); revolt(sim, o.gang); remember(sim, o.gang, m.boss ? 'killedBoss' : 'killed'); }
  if (!o.members.length) {
    o.gone = sim.state.day; sim.bump('gangs'); o.looted = false; o.war = 0; o.treaties = []; o.wants = null; if (r.talk?.gang === o.gang) r.talk = null;
    sim.report(`${the(sim, o.gang)} have nobody left`); sim.say(`${sim.name(p)} was the last of ${low(sim, o.gang)}. Empty their safehouse before somebody else picks up the name`, byPlayer ? 'good' : 'info'); return;
  }
  if (m.boss) {
    const next = heir(sim, o); next.boss = true; crowned(sim, next); next.gun ??= 'pistol'; o.temper = new Rng(p.look + next.who).pick(Object.keys(TEMPERS) as Temper[]);
    if (r.talk?.gang === o.gang) r.talk = null;
    const text = `${sim.name(p)}, who ran ${low(sim, o.gang)}, is dead. ${sim.name(person(sim, next))} is in charge now`; sim.report(text); sim.say(text, byPlayer ? 'good' : 'info');
    if (byPlayer && !o.war && led) startWar(sim, o.gang, `${the(sim, o.gang)} are at war with you over ${p.first}`);
  } else sim.report(`${sim.name(p)} of ${low(sim, o.gang)} was killed`, [p]);
}
/** The player took somebody down in a safehouse, or in the street, where they might live through it. Says whether they do. */
export function fell(sim: Sim, who: number, street = false): boolean {
  const q = memberBy(sim, who); if (q) { if (street && livesOn(sim, q.o, q.m)) return true; die(sim, q.o, q.m, true); return false; }
  const c = crewBy(sim, who); if (c?.state === 'here' && !bossDown(sim, c)) { c.state = 'beaten'; sim.bump('crews'); sim.say(c.hustle ? `${c.hustle} is finished. Nobody will be posting under that name again` : `${cap(called(sim, c))} ${riseOf(sim, c)?.name ? 'are' : 'is'} finished. Their things are in ${sim.lotName(c.stash)}`, 'good'); }
  return false;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** A shop became the player's: taken from a gang, or opened close to one. */
function claimed(sim: Sim, b: Biz, from: Faction | -1) {
  if (from > 0) { const g = from as Gang, o = outfitOf(sim, g); o.score += 14; revolt(sim, g); noteGangBackedRetaliation(sim, g); breakDeals(sim, g, `you took ${sim.lotName(b.lot)}`); posts(sim, o); remember(sim, g, 'shop'); }
  if (b.lot > 999) return;
  for (const o of of(sim).outfits) if (o.gang !== from && dealWith(sim, o.gang, 'turf') && borders(sim, sim.lot(b).corner, o.gang)) breakDeals(sim, o.gang, `you opened ${sim.lotName(b.lot)} beside them`);
}
/** Which gangs would call it a broken deal if the player opened this shop. */
export const wouldBreak = (sim: Sim, b: Biz) => of(sim).outfits.filter(o => (b.faction === o.gang && o.treaties.some(t => t.until > sim.now())) || (b.faction !== o.gang && dealWith(sim, o.gang, 'turf') && borders(sim, sim.lot(b).corner, o.gang))).map(o => o.gang);

// ---------- sit-downs ----------
/** Sets a sit-down with the boss, at a table somewhere neutral. Getting the boss to agree to one is in chain.ts. */
export function askTalk(sim: Sim, g: Gang): Result {
  const r = of(sim), o = outfitOf(sim, g), boss = bossOf(o), now = sim.now();
  if (r.talk) return no(`You already have a sit-down with ${low(sim, r.talk.gang)}.`);
  if (!boss || boss.cell > now) return no('There is nobody to sit down with right now.');
  if (r.word < RIVALS.worthless && !o.wants) return no('"Why? Your word is worth nothing."');
  const m = pickVenue(sim, shopsOf(sim, g)[0]?.lot ?? sim.city.home);
  if (!m) return no('Nowhere in town is neutral enough.');
  const start = now + (o.wants ? 2 : RIVALS.wait); r.talk = { gang: g, ...m, at: start, until: start + RIVALS.stay, theirs: o.wants && { kind: o.wants.kind, against: o.wants.against }, told: false, met: false }; o.wants = null;
  return ok(`${sim.name(person(sim, boss))} will be at a ${seatWord(m)} ${venueName(sim, m)}, from ${clock(start)} to ${clock(start + RIVALS.stay)}. ${wayIn(m)}`);
}
/** The room they meant to use turned out to be full. They wait at least three more hours, somewhere else, and the player hears where. */
export function moveTalk(sim: Sim): { x: number; z: number; label: string } | null {
  const r = of(sim), t = r.talk, m = t && pickVenue(sim, shopsOf(sim, t.gang)[0]?.lot ?? sim.city.home, t); if (!t || !m) return null;
  Object.assign(t, m, { until: Math.max(t.until, sim.now() + 3) }); sim.say(`${sim.name(person(sim, bossOf(outfitOf(sim, t.gang))!))} moved the sit-down. They are at a ${seatWord(m)} ${venueName(sim, m)} now`, 'info');
  return { x: m.x, z: m.z, label: `Sit-down ${venueName(sim, m)}` };
}
export const clock = (t: number) => { const h = Math.floor(t % 24); return `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`; };
export interface Term { kind: Deal; against: Gang | 0; /** What the deal is worth to them in dollars, or what they would pay for it when it is below zero. */ price: number; no?: string }
/** What could be agreed at the table right now. */
export function terms(sim: Sim, g: Gang): Term[] {
  const r = of(sim), o = outfitOf(sim, g), { hostility, gangCash } = sim.state, t = TEMPERS[o.temper], offer = r.talk?.gang === g ? r.talk.theirs : null, out: Term[] = [];
  const price = (kind: Deal) => { const n = RIVALS[kind] * t.price * (0.7 + hostility[g] / 125) * (1.3 - r.word / 200) * (o.war && kind === 'peace' ? 1.4 - o.score / 45 : 1); return n < 0 ? -Math.min(Math.round(-n / 50) * 50, 2500, Math.floor(gangCash[g] / 50) * 50) : Math.round(n / 50) * 50; };
  const refuse = (kind: Deal, against: Gang | 0): string | undefined => {
    const have = dealWith(sim, g, kind); if (have) return have.against === against ? `Agreed, ${daysLeft(sim, have)} left` : `They already stand with you against ${low(sim, have.against as Gang)}`;
    if (kind === 'peace' && dealWith(sim, g, 'pact')) return 'Part of your war together';
    if (r.word < RIVALS.worthless) return 'They don\'t believe a word you say';
    if (o.war && kind !== 'peace') return 'Not while you are at war';
    if (o.war && o.temper === 'hothead' && o.score < 15) return 'Not until they are losing';
    if (kind !== 'pact') return undefined;
    if (r.word < RIVALS.trusted) return 'They want to see you keep a deal first';
    if (hostility[g] > 50) return 'Too much bad blood';
    if (o.temper === 'proud' && sim.corners(0) < 6) return 'Hold 6 corners first';
    return against && atPeace(sim, against) && dealWith(sim, against, 'pact') ? 'You are on the same side as them' : undefined;
  };
  for (const kind of ['turf', 'peace'] as Deal[]) out.push({ kind, against: 0, price: offer?.kind === kind ? 0 : price(kind), no: refuse(kind, 0) });
  for (const q of of(sim).outfits) if (q.gang !== g && !q.gone) { const theirs = offer?.kind === 'pact' && offer.against === q.gang; out.push({ kind: 'pact', against: q.gang, price: theirs ? -Math.min(RIVALS.pact, Math.floor(gangCash[g] / 50) * 50) : price('pact'), no: theirs ? undefined : refuse('pact', q.gang) }); }
  return out;
}
export const daysLeft = (sim: Sim, t: Treaty) => { const h = Math.max(0, t.until - sim.now()), d = Math.max(1, Math.round(h / 24)); return `${d} ${d === 1 ? 'day' : 'days'}`; };
/** The two shake hands on a deal. What it cost is settled in barter.ts. Returns what was agreed, as a sentence. */
export function seal(sim: Sim, g: Gang, kind: Deal, against: Gang | 0): string {
  const s = sim.state, o = outfitOf(sim, g), r = of(sim); if (o.war) endWar(sim, o, 30); else s.hostility[g] = Math.min(s.hostility[g], kind === 'turf' ? 40 : 20);
  o.treaties = o.treaties.filter(q => q.until > sim.now()); o.treaties.push({ kind, against, until: sim.now() + RIVALS.days * 24 }); sim.bump('treaties');
  if (r.talk?.gang === g) r.talk.theirs = null;
  if (kind === 'pact' && against) { anger(sim, against, 25); r.feuds[pair(g, against)] = s.day; }
  const text = kind === 'turf' ? `You and the ${sim.factionName(g)} keep your distance for ${RIVALS.days} days` : kind === 'peace' ? `You and the ${sim.factionName(g)} are at peace for ${RIVALS.days} days` : `You and the ${sim.factionName(g)} stand together against the ${sim.factionName(against as Gang)} for ${RIVALS.days} days`;
  sim.report(text); return text;
}

// ---------- safehouses ----------
export function learnLair(sim: Sim, g: Gang): Result {
  const o = outfitOf(sim, g); if (o.lair < 0) return no('Nobody knows.'); o.found = true;
  return ok(`${the(sim, g)} sleep in ${sim.lotName(o.lair)}. It's marked on your map.`);
}
/** Call in a favor for the address. */
export function askLair(sim: Sim, p: Person, g: Gang): Result { if (p.favors < 1) return no(`${p.first} doesn't owe you a favor.`); p.favors--; return learnLair(sim, g); }
/** Everybody inside is down, so what they kept there is the player's. Returns what turns up in the room. If any of them are left they move, and they are furious. */
export function emptyLair(sim: Sim, o: Outfit): { boxes: number; goods: { item: Item; n: number }[]; gun: WeaponId | null } {
  const s = sim.state, r = of(sim), { rng } = sim, shops = shopsOf(sim, o.gang).map(b => b.lot), take = Math.min(Math.round(s.gangCash[o.gang] * RIVALS.share), RIVALS.box * 3), boxes = Math.max(1, Math.ceil(take / RIVALS.box));
  s.gangCash[o.gang] -= take; for (let i = 0; i < boxes; i++) r.boxes.push(Math.round(take / boxes)); sim.bump('lairs');
  const goods = gangLootItems(sim, o.gang, rng);
  if (o.gone) { o.looted = true; o.found = false; scatter(sim, o); remember(sim, o.gang, 'robbed'); fallen(sim, o.gang, shops); }
  else {
    const rng2 = new Rng(s.seed ^ (s.day * 7919 + o.gang)); o.score += 25; o.found = false; const left = o.lair; o.lair = -1; const next = hideout(sim, rng2, shopsOf(sim, o.gang)[0]?.lot ?? left, true); o.lair = next >= 0 ? next : left; for (const m of o.members) person(sim, m).lot = o.lair;
    if (!breakDeals(sim, o.gang, 'you robbed their safehouse')) startWar(sim, o.gang, `${the(sim, o.gang)} want blood for their safehouse`); anger(sim, o.gang, 40); revolt(sim, o.gang); remember(sim, o.gang, 'robbed');
  }
  return { boxes, goods, gun: rng.chance(0.6) ? rng.pick(['shotgun', 'smg', 'carbine', 'magnum', 'rifle', 'snub'] as const) : null };
}
/** With nobody left and nothing to come back to, their shops go free. */
function scatter(sim: Sim, o: Outfit) {
  for (const b of shopsOf(sim, o.gang)) { b.faction = -1; b.status = 'free'; } sim.state.influence.forEach(v => { v[o.gang] = 0; }); sim.state.hostility[o.gang] = 0;
  const text = `The ${sim.factionName(o.gang)} are finished, and their corners are up for grabs`; sim.report(text); sim.say(text, 'good');
}
/** What the next strongbox to be opened holds. */
export function openBox(sim: Sim): Result { const n = of(sim).boxes.shift() ?? 300; sim.state.dirty += n; sim.bump('earned', n); return ok(`${money(n)} inside.`); }
/** Police went through one of their places. Somebody spends three days in a cell. Returns who. */
export function pinch(sim: Sim, g: Gang): string | null {
  const o = outfitOf(sim, g), free = o.members.filter(m => m.cell <= sim.now()); if (!free.length) return null;
  const m = sim.rng.pick(free); m.cell = sim.now() + 72; const p = person(sim, m); sim.report(`Police picked up ${sim.name(p)} of ${low(sim, g)}`); return sim.name(p);
}

// ---------- corner crews ----------
export function permit(sim: Sim, c: CornerCrew): Result {
  if (sim.state.dirty < RIVALS.permit) return no(`They want ${money(RIVALS.permit)}.`);
  sim.state.dirty -= RIVALS.permit; c.paid = true; sim.feel(sim.state.people[c.boss], 3, 'You paid to work their corner'); return ok('"Sell what you like. Just remember whose corner it is."');
}
export function calmDown(sim: Sim, c: CornerCrew): Result {
  if (sim.state.dirty < RIVALS.calm) return no(`They want ${money(RIVALS.calm)}.`);
  sim.state.dirty -= RIVALS.calm; c.calm = true;
  for (const b of sim.state.biz) if (sim.lot(b).corner === c.corner && b.owner >= 0) sim.feel(sim.state.people[b.owner], 6, 'You got the corner crew off their back', false);
  return ok('"Fine. They can keep their windows." The shopkeepers here will hear about it.');
}
export function buyTip(sim: Sim, c: CornerCrew, g: Gang): Result {
  if (sim.state.dirty < RIVALS.tip) return no(`They want ${money(RIVALS.tip)}.`);
  sim.state.dirty -= RIVALS.tip; sim.feel(sim.state.people[c.boss], 2, 'You paid for what they know'); return learnLair(sim, g);
}
export const joinPrice = (sim: Sim, c: CornerCrew) => Math.round(new Rng(sim.state.people[c.boss].look).range(...RIVALS.join) / 10) * 10;
export function hireCrew(sim: Sim, c: CornerCrew): Result {
  const p = sim.state.people[c.boss], cost = joinPrice(sim, c);
  if (p.rel < 10) return no(`${p.first} needs to trust you more.`); if (p.favors < 1) return no(`${p.first} doesn't owe you a favor yet.`);
  if (crewFull(sim)) return no('Hold more corners to run a bigger crew.'); if (sim.state.dirty < cost) return no(`You need ${money(cost)}.`);
  sim.state.dirty -= cost; p.favors--; c.state = 'gone'; p.job = 'street'; p.crew = 'idle'; p.post = sim.city.home; startsOnDays(sim, p); return ok(`${p.first} works for you now, for ${money(sim.wage(p))} a day. The corner is open.`);
}
export function sendOff(sim: Sim, c: CornerCrew): Result {
  const p = sim.state.people[c.boss]; if (p.favors < 1) return no(`${p.first} doesn't owe you a favor yet.`); if (sim.state.dirty < RIVALS.leave) return no(`You need ${money(RIVALS.leave)}.`);
  sim.state.dirty -= RIVALS.leave; p.favors--; c.state = 'gone'; sim.report(`${sim.name(p)} left the corner to open a boxing gym upstate`, [p]); return ok(`"A gym, huh? I always wanted a gym." The corner is open.`);
}
/** Poaches a corner crew away from a rival gang that vassalized them ($450 + 10 trust). */
export function poachPatronCrew(sim: Sim, c: CornerCrew): Result {
  const old = c.patron;
  if (!old) return no('No gang is backing this crew.');
  const p = sim.state.people[c.boss], cost = 450;
  if (p.rel < 10) return no(`${p.first} needs at least 10 trust before breaking with the ${sim.factionName(old)}.`);
  if (sim.state.dirty < cost) return no(`Buying them out from the ${sim.factionName(old)} takes ${money(cost)}.`);
  sim.state.dirty -= cost;
  c.patron = 0;
  sim.feel(p, 5, 'You bought them out from a gang');
  anger(sim, old, 15);
  remember(sim, old, 'poached');
  sim.report(`${cap(called(sim, c))} broke ties with ${low(sim, old)}`);
  return ok(`"${the(sim, old)} never paid like this." ${p.first}'s crew cut ties with them.`);
}
/** What a beaten crew left behind. Like any break-in it is only there once. */
export function emptyStash(sim: Sim, c: CornerCrew): { cash: number; goods: { item: Item; n: number }[]; gun: WeaponId | null } {
  const { rng } = sim, cash = rng.int(180, 460); if (c.state === 'here') { sim.feel(sim.state.people[c.boss], -20, 'You robbed their stash'); c.paid = false; }
  c.stash = -1; sim.state.dirty += cash; const item = rng.pick(['hot', 'weed', 'hooch'] as Item[]);
  return { cash, goods: [{ item, n: Math.max(1, Math.round(ITEMS[item].crate * 0.5)) }], gun: rng.chance(0.4) ? rng.pick(['crowbar', 'blade', 'baton', 'snub'] as const) : null };
}

// ---------- every morning ----------
/** How hard the gangs push, as chosen for this game. */
const pushOf = (sim: Sim) => MOOD[sim.options.rivals].push;
function grow(sim: Sim, o: Outfit) {
  // A gang the player has struck and left with no shop can't simply open another, or take one: that is how it is starved.
  if (vassal(sim, o.gang) || starving(sim, o.gang)) return;
  const s = sim.state, g = o.gang, r = of(sim), { rng } = sim, turf = new Set(sim.city.corners.filter(c => sim.control(c.id) === g).map(c => c.id));
  for (const b of shopsOf(sim, g)) turf.add(sim.lot(b).corner);
  if (s.gangCash[g] > RIVALS.growCost && rng.chance(RIVALS.grow * pushOf(sim))) {
    const open = s.biz.filter(b => { const c = b.lot < 1000 ? sim.lot(b).corner : -1; return b.faction === -1 && b.status === 'free' && sim.kind(b) !== 'bank' && s.people[b.owner].rel < 15 && !isTied(sim, b.lot) && turf.has(c) && !crewAt(sim, c) && !(dealWith(sim, g, 'turf') && borders(sim, c, 0)); });
    if (open.length) { const b = rng.pick(open); b.status = 'gang'; b.faction = g; b.protect = false; s.gangCash[g] -= RIVALS.growCost; sim.report(`${the(sim, g)} moved in on ${sim.lotName(b.lot)}`, [s.people[b.owner]]); }
  }
  const hireBoost = rebuilding(sim, g) ? 2.2 : 1;
  if (o.members.length < RIVALS.most && s.gangCash[g] > RIVALS.hireCost * (rebuilding(sim, g) ? 1.2 : 2) && rng.chance(RIVALS.hire * pushOf(sim) * hireBoost * (working(sim, g, 'hirer') ? 1 : NEMESIS.slow))) { s.gangCash[g] -= RIVALS.hireCost; const p = join(sim, rng, o); o.members[o.members.length - 1].gun = working(sim, g, 'armorer') ? principleWeapon(sim, g, rng) : (['bat', 'crowbar', 'blade', 'machete'] as WeaponId[])[p.look % 4]; }
  const crew = crewsHere(sim).find(c => !c.hustle && !c.patron && sim.city.corners[c.corner].adj.some(n => turf.has(n)));
  if (crew && rng.chance(RIVALS.oust * 1.4)) {
    if (riseOf(sim, crew)?.standing === 'with') attacked(sim, crew, g);
    else if (s.gangCash[g] >= 400 && (activePrinciple(sim, g) !== 'hustler' || rng.chance(0.5))) {
      s.gangCash[g] -= 250;
      crew.patron = g;
      sim.report(`${the(sim, g)} took ${crewName(sim, crew)} under their wing as a satellite crew`, [s.people[crew.boss]]);
    } else {
      crew.state = 'gone'; noteGangCrime(sim, g, crew.lot, 'violence', 3, false); sim.report(`${the(sim, g)} ran ${crewName(sim, crew)} off their corner`, [s.people[crew.boss]]);
    }
  }
  // Where two gangs meet, the richer one pushes. A pact with the player makes it a real war.
  // A gang laying low from Fed heat or rebuilding its leadership pauses offensive border clashes.
  if (layingLow(sim, g) || rebuilding(sim, g)) return;
  const pact = dealWith(sim, g, 'pact');
  for (const q of r.outfits) {
    if (q === o || q.gone) continue; const joint = pact?.against === q.gang, prey = shopsOf(sim, q.gang).filter(b => joint || s.influence[sim.lot(b).corner][g] > 1);
    if (!prey.length || !(joint || s.gangCash[g] > s.gangCash[q.gang]) || !rng.chance(joint ? 0.4 : RIVALS.clash)) continue;
    const b = rng.pick(prey), dead = q.members.length > 1 && rng.chance(joint ? 0.5 : 0.3) ? rng.pick(q.members.filter(m => !m.boss)) : null;
    b.faction = g; s.gangCash[g] = Math.max(0, s.gangCash[g] - 300); r.feuds[pair(g, q.gang)] = s.day; if (q.war) q.score += 10; noteGangCrime(sim, g, b.lot, 'violence', dead ? 8 : 4, !!dead); sim.report(`${the(sim, g)} took ${sim.lotName(b.lot)} from the ${sim.factionName(q.gang)}`); if (dead) die(sim, q, dead, false); posts(sim, q);
  }
}
/** How they feel about the player this morning, and what they do about it. */
function mood(sim: Sim, o: Outfit) {
  const s = sim.state, g = o.gang, r = of(sim), { rng } = sim, boss = bossOf(o)!, meets = sim.city.corners.some(c => sim.control(c.id) === g && (s.influence[c.id][0] > 1 || c.adj.some(n => sim.control(n) === 0)));
  for (const t of o.treaties.filter(q => q.until <= sim.now())) { r.word = Math.min(100, r.word + RIVALS.kept); remember(sim, g, 'kept'); sim.say(`Your deal with the ${sim.factionName(g)} (${DEALS[t.kind].label.toLowerCase()}) ran its course. Your word is worth more for it`); }
  o.treaties = o.treaties.filter(q => q.until > sim.now()); if (o.wants && o.wants.until <= sim.now()) o.wants = null;
  if (atPeace(sim, g)) anger(sim, g, -8); else if (o.war) { s.hostility[g] = Math.max(s.hostility[g], 75); if (s.day - o.war >= RIVALS.warDays) { endWar(sim, o, 55); sim.say(`The war with the ${sim.factionName(g)} has burned out, for now`); } }
  else anger(sim, g, meets ? (dealWith(sim, g, 'turf') ? 1 : 5) * pushOf(sim) : -2);
  if (atPeace(sim, g) || boss.cell > sim.now()) return;
  // A boss who hates the player still keeps quiet if they are scared enough.
  if (!o.war && s.day >= 5 && s.hostility[g] >= RIVALS.warAt && fear(sim, g) < BOSS.scared && !quiet(sim, g) && rng.chance(RIVALS.warOdds * TEMPERS[o.temper].war)) startWar(sim, g, `${sim.name(person(sim, boss))} says ${low(sim, g)} and you can't share this city. It's war`);
  // They come to the table themselves when a war goes badly, or when they need a friend against somebody else.
  if (o.wants || r.talk || sim.corners(0) < 3 || r.word < RIVALS.worthless) return;
  const foe = r.outfits.find(q => q !== o && !q.gone && fighting(sim, g, q.gang)), want: Deal | null = o.war ? (o.score >= 45 ? 'peace' : null) : foe && s.hostility[g] < 45 && s.gangCash[g] > RIVALS.pact && r.word >= RIVALS.trusted && rng.chance(0.07) ? 'pact' : meets && o.temper !== 'hothead' && s.hostility[g] < 60 && !dealWith(sim, g, 'turf') && rng.chance(0.06) ? 'turf' : null;
  if (want) { o.wants = { kind: want, against: want === 'pact' ? foe!.gang : 0, until: sim.now() + 72 }; // With somebody of the player's to walk up to, the word comes through them instead, see outreach.ts.
    if (!listener(sim)) sim.say(`${sim.name(person(sim, boss))} of ${low(sim, g)} wants a sit-down. Answer on your phone, under Rivals`, 'good'); }
}
function raids(sim: Sim) {
  const s = sim.state, able = of(sim).outfits.filter(o => !o.gone && !atPeace(sim, o.gang) && !quiet(sim, o.gang) && !layingLow(sim, o.gang) && !rebuilding(sim, o.gang) && !eventRaidModifiers(sim, o.gang).paused).sort((a, b) => s.hostility[b.gang] - s.hostility[a.gang])[0]; if (s.raid || s.day < MOOD[sim.options.rivals].raidDay || !able) return;
  const mod = eventRaidModifiers(sim, able.gang);
  if (mod.paused) return;
  const targets = sim.owned().filter(b => sim.kind(b) !== 'home' && !sim.isClosed(b)); if (targets.length && sim.rng.chance((able.war ? RIVALS.warRaid : (s.hostility[able.gang] - 25) / 140) * pushOf(sim) * mod.mult * (working(sim, able.gang, 'enforcer') ? 1 : NEMESIS.tame))) sim.callRaid(able.gang, sim.rng.pick(targets));
}
function crewsMorning(sim: Sim) {
  const s = sim.state;
  for (const c of crewsHere(sim)) {
    if (c.patron) {
      if (outfitOf(sim, c.patron).gone) c.patron = 0;
      else {
        s.gangCash[c.patron] += 75;
        s.influence[c.corner][c.patron] = Math.min(10, (s.influence[c.corner][c.patron] ?? 0) + 0.8);
      }
    }
    if (c.hustle) continue;
    if (!c.calm) for (const b of s.biz) if (b.owner >= 0 && b.status !== 'shut' && sim.lot(b).corner === c.corner) b.till -= 12;
  }
}
function day(sim: Sim) {
  const r = of(sim), rng = sim.rng;
  for (const o of r.outfits) {
    if (!o.gone) { grow(sim, o); mood(sim, o); posts(sim, o); }
    else if (!o.looted && sim.state.day - o.gone >= RIVALS.revive) {
      o.gone = 0; o.temper = rng.pick(Object.keys(TEMPERS) as Temper[]); for (let i = 0; i < 4; i++) join(sim, rng, o, !i); posts(sim, o); sim.state.hostility[o.gang] = 70;
      const text = `${sim.name(person(sim, bossOf(o)!))} has picked up the ${sim.factionName(o.gang)} name, and what was left in their safehouse`; sim.report(text); sim.say(text, 'bad');
    }
  }
  crewsMorning(sim); raids(sim);
}
function hour(sim: Sim) {
  const r = of(sim), t = r.talk, now = sim.now(), s = sim.state;
  if (t) {
    if (!t.told && now >= t.at) { t.told = true; sim.say(`${sim.name(person(sim, bossOf(outfitOf(sim, t.gang))!))} is waiting at a ${seatWord(t)} ${venueName(sim, t)}`, 'good'); }
    if (now >= t.until) { r.talk = null; if (!t.met) { r.word = Math.max(0, r.word - RIVALS.stoodUp); anger(sim, t.gang, 12); remember(sim, t.gang, 'stoodUp'); sim.say(`You stood up the ${sim.factionName(t.gang)}. They won't forget it`, 'bad'); } }
  }
  for (const d of r.drops.filter(q => q.at <= now)) { // A gang leaves it behind the building, with one of theirs. A corner crew leaves it at the kerb.
    const q = d.gang ? yardBy(sim.city, d.lot).crate : lotPoint(sim.city.lots[lotOf(d.lot)], -1.6); s.crates.push({ id: s.nextId++, item: d.item, furn: null, n: d.n, x: q.x, y: 0.2, z: q.z, drop: { x: q.x, z: q.z } }); sim.say(`Your crate of ${ITEMS[d.item].name.toLowerCase()} is ${d.gang ? 'behind' : 'outside'} ${sim.directions(d.lot)}`, 'good'); }
  r.drops = r.drops.filter(q => q.at > now);
}

export const rivals = {
  fresh: (): Rivals => ({ outfits: [], crews: [], word: RIVALS.word, talk: null, feuds: {}, boxes: [], drops: [] }),
  ready, day, hour, claimed,
  refuses: (sim, ask, p) => { const b = p.job === 'owner' && ask !== 'hire' ? sim.bizAt(p.lot) : undefined, c = b && b.faction === -1 && crewAt(sim, sim.lot(b).corner); return c && (ask !== 'deal' || !c.paid) ? `${cap(called(sim, c))} runs this corner. Deal with them first.` : null; },
} satisfies Feature<Rivals>;
/** Whether they have a gun rather than something to swing. */
export const armedWith = (m: Member) => !!m.gun && WEAPONS[m.gun].slot === 'gun';
