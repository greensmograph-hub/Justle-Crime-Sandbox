/**
 * Adverts that change with the game: candidates at election time, the winners' thanks, laws in force, police notices in
 * districts that run hot, the player's own places, and a space to let where an advertised shop has closed.
 * Nothing here is saved. It is worked out from the state, so an old save shows the right adverts at once.
 */
import { Rng } from '../core/rng';
import { lotOf } from '../world/city';
import { letAd, shopAd, type Ad, type Hung } from '../world/ads';
import { clubLots } from './clubs';
import { clubSpots, kindName } from './nightlife';
import { addressOf } from '../world/address';
import { LAWS, type LawId } from './laws';
import { dayOf, nameOf, phase, running, wards, type Politician } from './politics';
import type { Sim } from './sim';

/** Heat at which the police ask the public for help, and at which they stop again. */
export const NOTICE = { on: 55, off: 40 };
/** What the city tells people about a law. Only laws that a passer-by would care about are here. */
const TOLD: Partial<Record<LawId, string>> = { weed: 'Adults may now buy and carry it', spirits: 'Home distillers may now sell', media: 'Copies are legal to sell', gaming: 'Card rooms may now stay open', relief: 'Shopkeepers, ask about supplies', rebate: 'Money back on your first home', vacant: 'Empty lots, new owners', fund: 'Grants for small shops' };
/** Campaign lines, by the candidate's way of working. */
const PLEDGE: Record<Politician['style'], [string, string]> = {
  blunt: ['Says it straight', 'No speeches. Results'], folksy: ['One of your own', 'A neighbor on the council'], crooked: ['Gets things done', 'Knows how it works'], connected: ['Friends all over town', 'One call away'], stickler: ['By the book', 'Every dollar counted'],
  green: ['A fresh start', 'New face, new ideas'], speaker: ['A voice for this ward', 'Heard at City Hall'], steady: ['Steady hands', 'Same as ever, thankfully'], hardnosed: ['Tough on trouble', 'Safe streets first'], shy: ['Works, not words', 'Quietly on your side'],
};
const POLL = [0x1f4a8a, 0xa82c34, 0x23683f, 0x5a2f7a], BASE = { lettering: 'block', caps: true, frame: 'bare' } as const;
const voteAd = (who: Politician, i: number, ward: string, day: number, won: boolean): Ad => ({ key: `v:${won ? 'w' : i}:${ward}:${nameOf(who)}`, kind: 'vote', look: { ...BASE, board: POLL[(i + who.look) % POLL.length], ink: 0xffffff, accent: 0xf0d060, logo: 'star' }, head: nameOf(who), line: won ? 'Thank you, neighbors' : PLEDGE[who.style][who.look % 2], foot: won ? `Council, ${ward}` : `${ward} votes day ${day}`, face: who.look });
const cityAd = (key: string, head: string, line: string, foot: string, police = false): Ad => ({ key, kind: 'notice', look: { ...BASE, board: police ? 0xe8c030 : 0xe8e8e0, ink: police ? 0x18181c : 0x1c3a5a, accent: police ? 0x18181c : 0x2f7d54, logo: police ? 'eye' : 'scales' }, head, line, foot });

/** Flyers are pasted over the two posters nearest each club, if there are any within a short walk. */
const FLYER_REACH = 90, FLYER_CLUBS = 8;
const pasted = new WeakMap<Sim, Map<number, number>>();
/** Which hung adverts are club flyers, and for which building. It does not change while a game is played. */
export function flyersOf(sim: Sim, hung: readonly Hung[]): Map<number, number> {
  let out = pasted.get(sim); if (out) return out;
  pasted.set(sim, (out = new Map()));
  // Only so many clubs print them: the newer kinds first, then the cellars in turn.
  const all = [...clubSpots(sim)].sort((a, b) => Number(!!b.nightspot) - Number(!!a.nightspot)).slice(0, FLYER_CLUBS);
  for (const l of all) {
    const x = (l.x0 + l.x1) / 2, z = (l.z0 + l.z1) / 2, far = (h: Hung) => Math.hypot(h.x - x, h.z - z);
    for (const [i] of hung.map((h, i) => [i, h] as const).filter(([i, h]) => h.where === 'poster' && !h.torn && !out!.has(i) && far(h) < FLYER_REACH).sort((a, b) => far(a[1]) - far(b[1])).slice(0, 2)) out.set(i, l.id);
  }
  return out;
}
const flyer = (sim: Sim, id: number): Ad => {
  const l = sim.city.lots[id], name = l.nightspot ? l.name : 'Downstairs';
  return { key: `n:club${id}`, kind: 'notice', look: { board: 0x1a1220, ink: 0xffe040, accent: 0xff4a90, logo: 'star', lettering: 'block', caps: true, frame: 'bare' }, head: name, line: `${kindName(l)}. Tonight`, foot: addressOf(sim.city, id).text };
};

const hot = new WeakMap<Sim, boolean[]>();
/** What hangs instead of the usual adverts. `key` changes whenever that does, and `ads` is only worth calling then. */
export function liveAds(sim: Sim, hung: readonly Hung[]): { key: string; ads(): Map<number, Ad> } {
  const s = sim.state, when = phase(sim), vote = running(sim), thanks = when === 'council' && s.x.politics.counted >= 0, was = hot.get(sim) ?? [], heat = s.heat.map((h, d) => h >= (was[d] ? NOTICE.off : NOTICE.on)); hot.set(sim, heat);
  const told = (Object.keys(TOLD) as LawId[]).filter(id => id in s.x.laws.passed), clubs = clubLots(sim), mine = s.biz.filter(b => b.faction === 0 && b.status === 'owned' && b.lot < 1000 && b.lot !== sim.city.home && sim.kind(b) !== 'home').map(b => b.lot), shut = new Set(s.biz.filter(b => b.status === 'shut').map(b => b.lot));
  const key = [vote ? `v${s.day - dayOf(s.day)}` : thanks ? `t${s.day - dayOf(s.day)}` : '', heat.map(Number).join(''), told, clubs, mine, [...shut]].join('|');
  return { key, ads: () => {
    const out = new Map<number, Ad>(), free = (keep: (h: Hung, i: number) => boolean) => hung.flatMap((h, i) => (!out.has(i) && !h.torn && keep(h, i) ? [i] : [])), district = (d: number) => sim.city.districts[d].name;
    // A shop that has gone takes its adverts with it.
    hung.forEach((h, i) => { if (h.ad.kind === 'shop' && shut.has(h.ad.lot!)) out.set(i, letAd); });
    const rng = new Rng(s.seed ^ 0x51ab3), order = hung.map(() => rng.next());
    if (vote || thanks) sim.city.districts.forEach((_, d) => {
      const w = wards(sim)[d], spots = free(h => h.district === d).sort((a, b) => order[a] - order[b]), take = Math.ceil(spots.length * (vote ? 0.45 : 0.15)), day = s.day - dayOf(s.day) + 14, field = vote ? w.field : [w.seat];
      spots.slice(0, take).forEach((i, n) => out.set(i, voteAd(field[n % field.length], n % field.length, district(d), day, !vote)));
    });
    heat.forEach((on, d) => { if (!on) return; const spots = free(h => h.district === d && h.where !== 'poster').concat(free(h => h.district === d && h.where === 'poster')); if (spots.length) out.set(spots[0], cityAd('n:tip', 'Seen something?', 'Call the tip line. No names', 'City police', true)); });
    told.forEach((id, n) => { const spots = free(h => h.where === 'bus'); const i = spots[(n * 5 + 2) % (spots.length || 1)]; if (i !== undefined) out.set(i, cityAd(`n:${id}`, LAWS[id].name, TOLD[id]!, 'City Hall')); });
    for (const [i, id] of flyersOf(sim, hung)) if (!out.has(i)) out.set(i, flyer(sim, id));
    // Your own places, closest first. A club comes before the rest.
    const own = [...clubs, ...mine.filter(l => !clubs.includes(l))].slice(0, 4);
    for (const l of own) if (lotOf(l) === l) { const lot = sim.city.lots[l], x = (lot.x0 + lot.x1) / 2, z = (lot.z0 + lot.z1) / 2, spots = free(() => true).sort((a, b) => Math.hypot(hung[a].x - x, hung[a].z - z) - Math.hypot(hung[b].x - x, hung[b].z - z)), ad = { ...shopAd(sim.city, lot), key: `m:${l}:${clubs.includes(l)}`, ...(clubs.includes(l) && { line: 'Open late. Ask at the door' }) }; for (const i of spots.slice(0, 2)) out.set(i, ad); }
    return out;
  } };
}
