import { tenantOf } from '../world/tenants';
import { money } from '../core/money';
import { Rng, clamp, dist2 } from '../core/rng';
import { hasLobby, lotOf, lotPoint, type City, type Lot } from '../world/city';
import { makeNamer } from '../world/names';
import { planOf } from '../world/interior';
import { officeAt } from './council';
import { GANGS, specOf, type Gang } from './data';
import { evidence, fieldOffice } from './feds';
import type { Feature } from './features';
import { activePrinciple } from './gangops';
import { LAWS, LAW_KEYS, changed, law, lawOf, type LawId } from './laws';
import { streetPosts } from './precinct';
import { isHideout, outfitOf, shopsOf } from './rivals';
import type { Person, Result, Sim } from './sim';

/**
 * Ward politics. Every district is a ward with a seat on the council. Every two weeks the seats are up: candidates are
 * named, campaigns run, and the city votes. Whoever the player backed brings influence, and influence changes laws.
 */
export type Phase = 'council' | 'quiet' | 'nominate' | 'campaign' | 'vote';
export const ELECTION = {
  /** Days in a cycle, and the day of it on which each part begins. */ days: 14, quiet: 5, nominate: 8, campaign: 10, vote: 14, /** Hours of the rally and the count. */ rally: 19, count: 20,
  /** What a donation can be, and from which size it can blow up. */ gifts: [300, 800, 2000, 4000], loud: 2000, scandal: 0.3,
  /** Posters: points for each, and how many a day. Hands shaken at a rally: points for each, and how many. */ poster: 0.4, posters: 8, hand: 0.5, hands: 10,
  word: [1, 2], front: [1, 3], /** What rivals win back each day. */ foes: [1, 3], luck: 3, /** Heat a seat of yours can take off the ward, once a cycle. */ calm: 40, mayor: 6,
};
export type StyleId = 'blunt' | 'folksy' | 'crooked' | 'connected' | 'stickler' | 'green' | 'speaker' | 'steady' | 'hardnosed' | 'shy';
/** sway: how much influence their win is worth. cost: how much of a donation they need for the same effect. */
export const STYLES: Record<StyleId, { label: string; note: string; sway: number; cost: number }> = {
  blunt: { label: 'Blunt', note: 'Says what they think, sometimes on camera', sway: 1.1, cost: 1.4 }, folksy: { label: 'Folksy', note: 'Everybody likes them, nobody owes them', sway: 0.7, cost: 0.8 },
  crooked: { label: 'Crooked', note: 'Cheap and useful, until the papers look', sway: 1.1, cost: 0.8 }, connected: { label: 'Connected', note: 'Knows everybody who matters, and costs like it', sway: 1.8, cost: 1.8 },
  stickler: { label: 'Stickler', note: 'Clean, careful and slow', sway: 0.7, cost: 0.8 }, green: { label: 'Newcomer', note: 'Means well and has no idea', sway: 0.6, cost: 0.8 },
  speaker: { label: 'Great speaker', note: 'Fills a hall, and wants a big one', sway: 0.9, cost: 1.5 }, steady: { label: 'Steady', note: 'No surprises', sway: 1, cost: 1 },
  hardnosed: { label: 'Hard-nosed', note: 'Wins ugly', sway: 1.6, cost: 1.6 }, shy: { label: 'Shy', note: 'Would rather be reading', sway: 0.9, cost: 0.9 },
};
const STYLE_KEYS = Object.keys(STYLES) as StyleId[];
export interface Politician { first: string; last: string; look: number; style: StyleId }
export type ActKind = 'flyers' | 'cookout' | 'dinner' | 'speech' | 'pork' | 'block' | 'print' | 'radio' | 'rally' | 'hall' | 'snoop' | 'leak';
/** One a day in each ward. win: points gained, or taken off the strongest opponent when `foe` is set. */
export interface Act { label: string; note: string; cost: number; win: [number, number]; foe?: boolean; styles?: StyleId[] }
export const ACTS: Record<ActKind, Act> = {
  flyers: { label: 'Hand out flyers', note: 'Every letterbox in the ward', cost: 120, win: [2, 3] },
  cookout: { label: 'Hold a cookout', note: 'Free food and a short speech', cost: 300, win: [5, 7], styles: ['green', 'speaker', 'shy'] },
  dinner: { label: 'Host a charity dinner', note: 'Shake the right hands', cost: 250, win: [4, 6], styles: ['folksy', 'stickler', 'speaker'] },
  speech: { label: 'Speak at the council', note: 'Only whoever holds the seat', cost: 0, win: [3, 4] },
  pork: { label: 'Announce new money for the ward', note: 'Only a well connected seat holder', cost: 0, win: [6, 8], styles: ['connected'] },
  block: { label: 'Bring them home to your block', note: 'Only in the ward you live in', cost: 0, win: [4, 6] },
  print: { label: 'Buy newspaper ads', note: 'Needs the Street Advertising Act', cost: 350, win: [4, 6] },
  radio: { label: 'Buy radio ads', note: 'Needs the Broadcast Advertising Act', cost: 600, win: [7, 10] },
  rally: { label: 'Hold a street rally', note: 'At 7 PM. Turn up and shake hands to win more', cost: 900, win: [5, 8] },
  hall: { label: 'Rent the big hall', note: 'One long evening of speeches', cost: 1200, win: [6, 10], styles: ['speaker', 'folksy'] },
  snoop: { label: 'Hire private detectives', note: 'Takes points off the strongest opponent', cost: 450, win: [5, 6], foe: true, styles: ['hardnosed', 'crooked', 'connected'] },
  leak: { label: 'Leak what you found', note: 'Papers from an opponent’s own home', cost: 0, win: [6, 10], foe: true },
};
export const ACT_KEYS = Object.keys(ACTS) as ActKind[];
export interface Ward {
  seat: Politician; /** You put them there. */ loyal: boolean; /** Cycle in which they last did you a favor. */ asked: number;
  /** Candidates, the seat holder first, and what the polls say of each. */ field: Politician[]; polls: number[];
  /** Who you back, or -1. */ back: number; given: number; budget: number; /** Day of the last campaign event. */ acted: number; acts: number;
  /** Day a rally is held, and hands shaken there. */ rally: number; hands: number; /** Buildings with your posters on, and how many went up on which day. */ posters: number[]; pasted: [number, number];
  /** The opponent you have papers on, or -1. */ dirt: number; /** Fronts and shopkeepers who have spoken up. */ spoke: number[]; log: string[];
  /** Rival gang currently funding a candidate in this ward election. */ gangBack?: { gang: Gang; index: number } | null;
  /** Rival gang that currently controls this council seat, or 0. */ gangSeat?: Gang | 0;
}
export interface Politics { wards: Ward[]; influence: number; /** The last cycle that was counted. */ counted: number; /** The cycle whose candidates have been named. */ named: number; results: string[]; /** Seats won with your help, ever. */ wins: number }
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const nameOf = (p: Politician) => `${p.first} ${p.last}`;

// ---------- the calendar ----------
export const cycleOf = (day: number) => Math.floor((day - 1) / ELECTION.days);
/** 1 to 14. */
export const dayOf = (day: number) => ((day - 1) % ELECTION.days) + 1;
export function phase(sim: Sim): Phase {
  const d = dayOf(sim.state.day), E = ELECTION; if (d === E.vote) return pol(sim).counted >= cycleOf(sim.state.day) ? 'quiet' : 'vote';
  return d < E.quiet ? 'council' : d < E.nominate ? 'quiet' : d < E.campaign ? 'nominate' : 'campaign';
}
/** Whether candidates are out in the street and can still be helped. */
export const running = (sim: Sim) => ['nominate', 'campaign', 'vote'].includes(phase(sim));
export const canAct = (sim: Sim) => ['campaign', 'vote'].includes(phase(sim));
/** Days until a day of the cycle comes round. */
export const until = (sim: Sim, day: number) => (day - dayOf(sim.state.day) + ELECTION.days) % ELECTION.days;

// ---------- wards ----------
const pol = (sim: Sim) => sim.state.x.politics;
const clear = (seat: Politician, loyal: boolean, asked = -1, gangSeat: Gang | 0 = 0): Ward => ({ seat, loyal, asked, field: [seat], polls: [100], back: -1, given: 0, budget: 0, acted: 0, acts: 0, rally: 0, hands: 0, posters: [], pasted: [0, 0], dirt: -1, spoke: [], log: [], gangBack: null, gangSeat });
const someone = (rng: Rng, taken: StyleId[] = []): Politician => { const n = makeNamer(rng); return { first: n.first(), last: n.surname(), look: rng.int(0, 1e6), style: rng.pick(STYLE_KEYS.filter(k => !taken.includes(k))) }; };
/** Every ward, by district. Names the candidates if it is time and nobody has. */
export function wards(sim: Sim): Ward[] {
  const p = pol(sim), s = sim.state; if (!p.wards.length) { const rng = new Rng(s.seed ^ 0x7a11c1), used: StyleId[] = []; p.wards = sim.city.districts.map(() => { const q = someone(rng, used); used.push(q.style); return clear(q, false); }); }
  if (running(sim) && p.named < cycleOf(s.day)) nominate(sim); return p.wards;
}
export const wardOf = (sim: Sim, district: number) => wards(sim)[district];
/** Influence for winning here: busy wards count for more. */
export function worth(sim: Sim, district: number, who: Politician) { const shops = sim.state.biz.filter(b => b.lot < 1000 && sim.district(b.lot) === district).length; return Math.round(clamp(5 + shops / 5, 6, 14) * STYLES[who.style].sway); }
/** Where a candidate stands in the street: the seat holder's office first, then the others. */
export const standOf = (sim: Sim, district: number, i: number): Lot => { const p = streetPosts(sim, district); return p[(1 + i) % p.length]; };
export const rallyAt = (sim: Sim, district: number): Lot => { const p = streetPosts(sim, district); return p[4 % p.length]; };
const halls = new WeakMap<City, Lot | undefined>();
/** City Hall stands on its own square. A small city with no room for one has its council in the clock tower, or else the lobby of its tallest office building. */
export function cityHall(sim: Sim): Lot | undefined {
  const c = sim.city; if (!halls.has(c)) halls.set(c, c.lots.find(l => l.mark === 'cityhall') ?? c.lots.find(l => l.mark === 'clocktower') ?? c.lots.filter(l => !l.grown && hasLobby(l) && !l.biz && planOf(c, l.id).use === 'offices').sort((a, b) => b.floors - a.floors || a.id - b.id)[0]);
  return halls.get(c);
}
export const hallName = (sim: Sim) => { const l = cityHall(sim); return !l || l.mark === 'cityhall' ? 'City Hall' : l.mark ? 'the clock tower' : `the lobby of ${sim.lotName(l.id)}`; };
/** Where an opponent lives: a home in the ward that isn't the player's. */
export function homeOf(sim: Sim, district: number, who: Politician): number {
  const lots = sim.city.lots.filter(l => !l.grown && !l.mark && l.id !== sim.city.home && sim.district(l.id) === district); if (!lots.length) return -1;
  for (let i = 0; i < lots.length; i++) { const l = lots[(who.look + i) % lots.length], u = [...planOf(sim.city, l.id).units.values()].filter(q => ['flat', 'studio', 'loft', 'penthouse'].includes(q.kind) && !sim.bizAt(q.place) && officeAt(sim, q.place) === null); if (u.length) return u[who.look % u.length].place; }
  return -1;
}
/** The strongest candidate other than yours. */
export const foeOf = (w: Ward) => w.polls.reduce((b, n, i) => (i !== w.back && (b < 0 || n > w.polls[b]) ? i : b), -1);
/** Moves one candidate's share of the vote, and everybody else's to match. */
export function swing(w: Ward, i: number, n: number) {
  const was = w.polls[i], to = clamp(was + n, 3, 94), rest = (100 - to) / Math.max(1, 100 - was); w.polls = w.polls.map((v, j) => (j === i ? to : v * rest)); return to - was;
}
function nominate(sim: Sim) {
  const p = pol(sim), s = sim.state; p.named = cycleOf(s.day);
  const rng = new Rng((s.seed ^ Math.imul(p.named + 5, 0x3c6ef35)) >>> 0);
  for (let d = 0; d < p.wards.length; d++) {
    const w = p.wards[d];
    const prevGang = w.gangSeat && !outfitOf(sim, w.gangSeat).gone ? w.gangSeat : 0;
    Object.assign(w, clear(w.seat, w.loyal, w.asked, prevGang)); const n = rng.chance(0.55) ? 2 : 1, used = [w.seat.style];
    for (let i = 0; i < n; i++) { const q = someone(rng, used); used.push(q.style); w.field.push(q); }
    w.polls = n === 1 ? [53, 47] : [42, 31, 27]; swing(w, 0, rng.range(-5, 6));
    // Strongest rich gang in this ward backs a candidate in the election.
    const sponsor = GANGS
      .filter(g => !outfitOf(sim, g).gone && s.gangCash[g] >= 700 && shopsOf(sim, g).some(b => sim.district(b.lot) === d))
      .sort((a, b) => s.gangCash[b] - s.gangCash[a])[0];
    if (sponsor) {
      const idx = prevGang === sponsor ? 0 : w.field.length - 1;
      s.gangCash[sponsor] -= 400;
      w.gangBack = { gang: sponsor, index: idx };
      swing(w, idx, 3);
      note(w, `Street money behind ${nameOf(w.field[idx])}`);
    }
  }
  // What was only meant to last until now.
  const l = s.x.laws; for (const id of LAW_KEYS) if (lawOf(id).temp && id in l.passed) { delete l.passed[id]; } l.claims = 0;
}
const note = (w: Ward, text: string) => { w.log.unshift(text); w.log.length = Math.min(w.log.length, 5); };
const pts = (n: number) => `${n < 0 ? '-' : '+'}${Math.abs(n).toFixed(Math.abs(n) < 1 ? 1 : 0)}`;

// ---------- backing somebody ----------
/** Cash for a candidate. The first donation picks your side in this ward, and there is no changing it. */
export function donate(sim: Sim, district: number, i: number, gift: number): Result {
  const w = wardOf(sim, district), who = w.field[i], s = sim.state; if (!running(sim) || !who) return no('Nobody is running right now.');
  if (w.back >= 0 && w.back !== i) return no(`You already back ${nameOf(w.field[w.back])} here.`); if (s.dirty < gift) return no(`You need ${money(gift)} in cash.`);
  s.dirty -= gift; w.back = i; w.given += gift; w.budget += Math.round((gift * law(sim).donation) / STYLES[who.style].cost); sim.bump('donated', gift);
  if (gift >= ELECTION.loud && sim.rng.chance(ELECTION.scandal)) {
    const n = swing(w, i, -sim.rng.range(2, 7)); note(w, `Questions about a large donation (${pts(n)})`); evidence(sim, 'bribe', `${money(gift)} in cash for ${nameOf(who)}'s campaign`, 0.4);
    return ok(`${who.first} takes it, but somebody talks to the papers. It costs them ${Math.round(-n)} points.`);
  }
  return ok(`${who.first} shakes your hand. The campaign has ${money(w.budget)} to spend.`);
}
/** Why an event can't be held, or null. */
export function blocked(sim: Sim, district: number, k: ActKind): string | null {
  const w = wardOf(sim, district), a = ACTS[k], who = w.field[w.back], r = law(sim); if (!who) return 'Back somebody first';
  if (a.styles && !a.styles.includes(who.style)) return 'Not their style'; if ((k === 'speech' || k === 'pork') && w.back !== 0) return 'Only whoever holds the seat';
  if (k === 'block' && sim.district(sim.city.home) !== district) return 'Only in the ward you live in'; if ((k === 'print' && !r.print) || (k === 'radio' && !r.radio)) return a.note; if (k === 'leak' && w.dirt < 0) return 'You have nothing on anybody here';
  if (k === 'rally' && dayOf(sim.state.day) === ELECTION.vote && sim.state.hour >= ELECTION.rally) return 'Too late for that';
  if (w.budget < a.cost) return `The campaign needs ${money(a.cost)}`; return null;
}
export function campaign(sim: Sim, district: number, k: ActKind): Result {
  const w = wardOf(sim, district), a = ACTS[k], s = sim.state, why = blocked(sim, district, k); if (why) return no(`${why}.`); if (!canAct(sim)) return no(`Campaigning starts in ${until(sim, ELECTION.campaign)} days.`);
  if (w.acted === s.day) return no('One event a day. Try again tomorrow.'); if (w.rally >= s.day) return no('Everybody is busy with the rally.');
  w.acted = s.day; w.acts++; w.budget -= a.cost; const n = sim.rng.range(...a.win);
  if (k === 'rally') { w.rally = s.hour >= ELECTION.rally ? s.day + 1 : s.day; w.hands = 0; return ok(`The rally is ${w.rally === s.day ? 'tonight' : 'tomorrow'} at 7 PM, outside ${sim.lotName(rallyAt(sim, district).id)}. Be there.`); }
  if (a.foe) { const j = k === 'leak' ? w.dirt : foeOf(w), got = swing(w, j, -n); if (k === 'leak') w.dirt = -1; note(w, `${a.label} (${nameOf(w.field[j])} ${pts(got)})`); if (k === 'leak') sim.report(`Private papers sink ${nameOf(w.field[j])} in the polls`); return ok(`${nameOf(w.field[j])} drops ${Math.round(-got)} points.`); }
  const got = swing(w, w.back, n); note(w, `${a.label} (${pts(got)})`); return ok(`Up ${got.toFixed(1)} points, to ${Math.round(w.polls[w.back])}%.`);
}
// By hand, on top of the daily event.
export const postersLeft = (sim: Sim, district: number) => { const w = wardOf(sim, district); return !canAct(sim) || w.back < 0 ? 0 : ELECTION.posters - (w.pasted[0] === sim.state.day ? w.pasted[1] : 0); };
export function putPoster(sim: Sim, district: number, lot: number): Result {
  const w = wardOf(sim, district); if (postersLeft(sim, district) < 1) return no('No posters left today.'); if (w.posters.includes(lot)) return no('There is one here already.');
  w.pasted = [sim.state.day, w.pasted[0] === sim.state.day ? w.pasted[1] + 1 : 1]; w.posters.push(lot); swing(w, w.back, ELECTION.poster); return ok(`${ELECTION.posters - w.pasted[1]} posters left today.`);
}
export const rallyOn = (sim: Sim, district: number) => { const w = pol(sim).wards[district], h = sim.state.hour; return !!w && w.back >= 0 && w.rally === sim.state.day && h >= ELECTION.rally - 1 && h < ELECTION.rally + 1; };
export function shakeHand(sim: Sim, district: number): Result {
  const w = wardOf(sim, district); if (!rallyOn(sim, district)) return no('The rally is over.'); if (w.hands >= ELECTION.hands) return no('You have met everybody worth meeting.');
  w.hands++; const n = swing(w, w.back, ELECTION.hand); return ok(`"You have my vote." ${pts(n)}`);
}
/** A shopkeeper who owes you talks to their customers. */
export function speakUp(sim: Sim, p: Person, district: number): Result {
  const w = wardOf(sim, district); if (!canAct(sim) || w.back < 0) return no('You back nobody here.'); if (p.favors < 1) return no(`${p.first} doesn't owe you a favor.`); if (w.spoke.includes(p.lot)) return no('Everybody here has heard it.');
  p.favors--; w.spoke.push(p.lot); const n = swing(w, w.back, sim.rng.range(ELECTION.word[0], ELECTION.word[1])); return ok(`${p.first} will tell everybody who comes in. ${pts(n)} in the polls.`);
}
/** Each of your places in the ward can lean on its neighbours once, after the campaign has held an event. */
export const frontsIn = (sim: Sim, district: number) => sim.owned().filter(b => b.lot < 1000 && sim.kind(b) !== 'home' && sim.district(b.lot) === district && !wardOf(sim, district).spoke.includes(b.lot));
export function useFront(sim: Sim, district: number): Result {
  const w = wardOf(sim, district), b = frontsIn(sim, district)[0]; if (!canAct(sim) || w.back < 0) return no('You back nobody here.'); if (!w.acts) return no('Hold an event first, so they have something to talk about.'); if (!b) return no('No place of yours here has anything left to say.');
  w.spoke.push(b.lot); const n = swing(w, w.back, sim.rng.range(ELECTION.front[0], ELECTION.front[1])); note(w, `${sim.lotName(b.lot)} spoke up (${pts(n)})`); return ok(`${sim.lotName(b.lot)} puts a sign in the window. ${pts(n)} in the polls.`);
}
/** Going through an opponent's papers at home. */
export function findDirt(sim: Sim, district: number, i: number): Result {
  const w = wardOf(sim, district); if (!running(sim) || w.back < 0 || i === w.back || !w.field[i]) return no('Nothing here is any use to you.'); if (w.dirt === i) return no('You have what you need.');
  w.dirt = i; sim.crime(district, 4); return ok(`Letters, receipts, photographs. ${nameOf(w.field[i])} would hate to see these in the paper.`);
}

// ---------- as days pass ----------
interface Slip { styles: StyleId[]; odds: number; hit: [number, number]; text: string }
const SLIPS: Slip[] = [
  { styles: ['crooked', 'folksy', 'hardnosed'], odds: 0.09, hit: [1, 8], text: 'Donor scandal' }, { styles: ['blunt', 'hardnosed'], odds: 0.07, hit: [6, 10], text: 'Caught on a live microphone' },
  { styles: ['blunt', 'shy'], odds: 0.16, hit: [1, 2], text: 'Forgot the words' }, { styles: ['crooked', 'connected', 'hardnosed'], odds: 0.06, hit: [3, 6], text: 'Ethics hearing' }, { styles: ['connected', 'crooked', 'hardnosed'], odds: 0.05, hit: [2, 5], text: 'Family trouble in the papers' },
];
/** The others campaign as well, and everybody makes mistakes. */
function campaigns(sim: Sim) {
  const s = sim.state, rng = new Rng((s.seed ^ Math.imul(s.day + 71, 0x1b873593)) >>> 0);
  pol(sim).wards.forEach((w, d) => {
    if (w.field.length < 2) return;
    // Whoever has nobody's help drifts. Against you, the strongest opponent works hardest.
    if (w.back >= 0) swing(w, foeOf(w), rng.range(ELECTION.foes[0], ELECTION.foes[1])); else swing(w, rng.int(0, w.field.length - 1), rng.range(-3, 4));
    // Gang-backed candidates get daily campaign funding while their sponsor has cash.
    const gb = w.gangBack;
    if (gb && !outfitOf(sim, gb.gang).gone && s.gangCash[gb.gang] >= 250 && gb.index !== w.back && w.field[gb.index]) {
      s.gangCash[gb.gang] -= 150;
      const boost = swing(w, gb.index, rng.range(1.5, 3.5));
      note(w, `Gang funding boosted ${nameOf(w.field[gb.index])} (${pts(boost)})`);
    }
    w.field.forEach((q, i) => { for (const e of SLIPS) if (e.styles.includes(q.style) && rng.chance(e.odds)) { const n = swing(w, i, -rng.range(...e.hit)); note(w, `${nameOf(q)}: ${e.text.toLowerCase()} (${pts(n)})`); if (i === w.back) sim.say(`${e.text}: ${nameOf(q)} loses ${Math.max(1, Math.round(-n))} points in ${sim.city.districts[d].name}`, 'bad'); } });
  });
}
function count(sim: Sim) {
  const p = pol(sim), s = sim.state, rng = new Rng((s.seed ^ Math.imul(s.day + 7, 0x2545f491)) >>> 0), all = wards(sim); p.counted = cycleOf(s.day); p.results = []; let gain = 0, won = 0, tried = 0;
  p.wards = all.map((w, d) => {
    const shares = w.polls.map(v => v + rng.range(-ELECTION.luck, ELECTION.luck)), i = shares.indexOf(Math.max(...shares)), who = w.field[i], yours = w.back === i; if (w.back >= 0) tried++;
    const gangWon: Gang | 0 = !yours && w.gangBack?.index === i && !outfitOf(sim, w.gangBack.gang).gone ? w.gangBack.gang : (!yours && !i && w.gangSeat && !outfitOf(sim, w.gangSeat).gone ? w.gangSeat : 0);
    const n = yours ? worth(sim, d, who) : 0; gain += n; if (yours) { won++; p.wins++; }
    p.results.push(`${sim.city.districts[d].name}: ${nameOf(who)}${i ? ' takes the seat' : ' keeps the seat'}${yours ? `. Your candidate, +${n} influence` : gangWon ? `. Backed by the ${sim.factionName(gangWon)}` : w.back >= 0 ? `. ${nameOf(w.field[w.back])} lost` : ''}`);
    if (gangWon) {
      // Gang-controlled ward seat leans on rival/player heat in that ward according to their principle.
      const pr = activePrinciple(sim, gangWon);
      if (pr === 'oldschool' || pr === 'whitecollar') s.heat[d] = clamp(s.heat[d] + 8, 0, 100);
      sim.report(`The ${sim.factionName(gangWon)} put ${nameOf(who)} on the council in ${sim.city.districts[d].name}`);
    }
    // Someone you helped before still owes you if they win again without you, but only until then.
    return clear(who, yours || (w.loyal && !i && w.back < 0), w.asked, gangWon);
  });
  if (changed(sim, 'mayor')) gain += ELECTION.mayor; p.influence += gain;
  sim.report('The votes are counted. The new council meets tomorrow');
  if (tried) sim.say(`Election night: you won ${won} of ${tried} ${tried === 1 ? 'ward' : 'wards'} and ${gain} influence. The council meets for the next ${ELECTION.quiet - 1} days`, won ? 'good' : 'bad'); else if (gain) sim.say(`Your mayor brings you ${gain} influence`, 'good');
}
/** A seat you filled settles the ward down, once a cycle. */
export function askSeat(sim: Sim, district: number): Result {
  const w = wardOf(sim, district), s = sim.state; if (!w.loyal) return no(`${nameOf(w.seat)} owes you nothing.`); if (w.asked >= cycleOf(s.day)) return no('They have stuck their neck out enough. Ask after the next election.');
  w.asked = cycleOf(s.day); s.heat[district] = Math.max(0, s.heat[district] - ELECTION.calm); return ok(`${nameOf(w.seat)} makes some calls. ${sim.city.districts[district].name} calms down.`);
}

// ---------- the council ----------
export const seats = (sim: Sim) => wards(sim).filter(w => w.loyal).length;
/** Why a law can't be changed today, or null. */
export function lawBlock(sim: Sim, id: LawId): string | null {
  const l = lawOf(id); if (changed(sim, id)) return 'Done'; if (l.seats && seats(sim) < l.seats) return `You hold ${seats(sim)} of the ${l.seats} seats it takes`;
  if (phase(sim) !== 'council') return `The council meets again in ${until(sim, 1)} days`; if (pol(sim).influence < l.cost) return `Takes ${l.cost} influence`; return null;
}
/** Laws worth showing: those about a part of the game that exists. */
/** Laws about something the game does not have yet stay hidden. A feature that keeps nothing in the save is only a stub. */
export const lawList = (sim: Sim) => LAW_KEYS.filter(id => { const l = lawOf(id); return !l.about || Object.keys((sim.state.x as unknown as Record<string, object>)[l.about] ?? {}).length > 0; });
/** Repeals a standing law, or passes a new one. */
export function changeLaw(sim: Sim, id: LawId): Result {
  const why = lawBlock(sim, id), l = lawOf(id), s = sim.state, x = s.x.laws; if (why) return no(`${why}.`); pol(sim).influence -= l.cost;
  if (l.standing) x.repealed[id] = s.day; else { if (l.group) for (const o of LAW_KEYS) if (lawOf(o).group === l.group) delete x.passed[o]; x.passed[id] = s.day; }
  if (l.grant) s.bank += l.grant; if (l.claim) x.claims++; sim.bump('laws');
  sim.report(`The council votes: ${LAWS[id].name} ${l.standing ? 'is repealed' : 'passes'}`); return ok(`${l.name} ${l.standing ? 'is history' : 'is law'}. ${l.note}.`);
}
/** Empty properties the Vacant Property Order can hand over: shops that went under, then plain units near home. */
export function vacant(sim: Sim): { place: number; note: string }[] {
  const h = lotPoint(sim.city.lots[sim.city.home], 0), far = (lot: number) => { const p = lotPoint(sim.city.lots[lotOf(lot)], 0); return dist2(p.x, p.z, h.x, h.z); };
  const shops = sim.state.biz.filter(b => b.status === 'shut' && b.faction < 0).sort((a, b) => far(a.lot) - far(b.lot)).slice(0, 3).map(b => ({ place: b.lot, note: `Shut down · worth ${money(sim.buyValue(b))}` }));
  const units = [...sim.city.lots].sort((a, b) => far(a.id) - far(b.id)).slice(0, 40).flatMap(l => [...planOf(sim.city, l.id).units.values()]).filter(u => !sim.bizAt(u.place) && u.place !== fieldOffice(sim) && !isHideout(sim, u.place) && !tenantOf(sim.city, u.place) && specOf(u).cost <= 3200).sort((a, b) => specOf(b).cost - specOf(a).cost);
  const seen = new Set<string>(), few = units.filter(u => !seen.has(u.kind) && seen.add(u.kind)).slice(0, 3); return [...shops, ...few.map(u => ({ place: u.place, note: `Empty · worth ${money(sim.unitCost(u.place))}` }))];
}
export function claimVacant(sim: Sim, place: number): Result {
  const x = sim.state.x.laws; if (x.claims < 1) return no('Nothing left to claim.'); if (!vacant(sim).some(v => v.place === place)) return no('That one is taken.');
  const b = sim.bizAt(place); if (b) sim.signOver(b, 'owned'); else { const r = sim.buyFlat(place, true); if (!r.ok) return r; } x.claims--; return ok(`The city signs ${sim.lotName(place)} over to you.`);
}

export const politics = {
  fresh: (): Politics => ({ wards: [], influence: 0, counted: -1, named: -1, results: [], wins: 0 }),
  hour(sim) {
    const s = sim.state, E = ELECTION, d = dayOf(s.day); if (d < E.nominate) return; const all = wards(sim);
    if (s.hour === E.rally + 1) all.forEach((w, i) => { if (w.rally !== s.day || w.back < 0) return; const n = swing(w, w.back, sim.rng.range(...ACTS.rally.win)); w.rally = 0; note(w, `Street rally (${pts(n + w.hands * E.hand)})`); sim.say(`The rally in ${sim.city.districts[i].name} won ${Math.round(n + w.hands * E.hand)} points`, 'good'); });
    if (d === E.vote && s.hour >= E.count && pol(sim).counted < cycleOf(s.day)) count(sim);
  },
  day(sim) {
    const d = dayOf(sim.state.day), E = ELECTION, p = pol(sim); if (d > E.campaign && d <= E.vote) { wards(sim); campaigns(sim); }
    if (d === E.nominate) { wards(sim); sim.report('Candidates are named for every ward'); sim.say('Candidates are out in every ward. Open the City page on your phone to back somebody'); }
    if (d === E.campaign && p.wards.some(w => w.back >= 0)) sim.say('Campaigning has started. Hold one event a day in each ward you back');
    if (d === E.vote && p.wards.some(w => w.back >= 0)) sim.say('Election day. The votes are counted at 8 PM');
    if (d === E.quiet - 1 && p.influence >= 8) sim.say(`The council's last day. You have ${p.influence} influence to spend at ${hallName(sim)}`, 'bad');
  },
} satisfies Feature<Politics>;
