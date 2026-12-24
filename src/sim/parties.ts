import { hashSeed, Rng } from '../core/rng';
import { money } from '../core/money';
import { lotOf, shopLevel } from '../world/city';
import { planOf } from '../world/interior';
import { BIZ } from './data';
import { level } from './flash';
import { apart, unitsNear } from './missions';
import { RANKS, rank } from './needs';
import { QUIRKS, notice } from './persona';
import { learnSkill, skill, taughtBy } from './skills';
import type { Person, Result, Sim } from './sim';

/** Evenings out, after City of Gangsters' neighborhood events. An invitation, a real room with guests in it at a set hour, and contacts or a skill to take home. How many people make time for the player depends on their style. */
export type PartyKind = 'dinner' | 'lunch' | 'poker' | 'opening';
export interface Party { kind: PartyKind; /** A flat, or the shop of whoever is hosting. */ place: number; host: number; /** The hour it starts, counted like `sim.now()`. */ at: number; cost: number; guests: number[]; /** The player said they would come. */ going: boolean; /** Paid at the door. */ inside: boolean; met: number[]; /** How many more people will make time for the player. */ talks: number; taught: boolean }
export const PARTIES: Record<PartyKind, { name: string; hour: number; note: string }> = {
  dinner: { name: 'Dinner party', hour: 19, note: 'Good food and better introductions' }, lunch: { name: 'Lunch club', hour: 12, note: 'Shopkeepers swapping work and gossip' }, poker: { name: 'Poker night', hour: 21, note: 'A friendly game in the back of a bar' }, opening: { name: 'Gallery opening', hour: 19, note: 'New work on the walls and money in the room' },
};
export const PARTY = { hours: 4, guests: 5, /** Trust from being introduced by the host. */ meet: 10, talks: 2, gap: 4, chance: 0.35, dinner: 80, perCorner: 15, most: 500, lunch: 120, poker: 250, opening: 150 };
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

export const partyOn = (sim: Sim) => { const p = sim.state.x.missions.party; return !!p && sim.now() >= p.at && sim.now() < p.at + PARTY.hours; };
/** The party in this place right now, if the player is expected or inside. */
export const partyAt = (sim: Sim, place: number) => { const p = sim.state.x.missions.party; return p && p.place === place && p.going && partyOn(sim) ? p : null; };
export const partyName = (sim: Sim, p: Party) => `${sim.state.people[p.host].first}'s ${PARTIES[p.kind].name.toLowerCase()}`;
export function partyWhen(sim: Sim, p: Party) { const day = Math.floor(p.at / 24) - sim.state.day, h = PARTIES[p.kind].hour; return `${day < 1 ? 'today' : day === 1 ? 'tomorrow' : `in ${day} days`} at ${h > 12 ? `${h - 12} pm` : 'noon'}`; }

/** Sets up the next one, near a place if given. False when nobody is hosting. */
export function planParty(sim: Sim, rng: Rng, near?: number): boolean {
  const s = sim.state, m = s.x.missions; if (m.party) return false;
  const shops = (k: string) => s.biz.filter(b => b.lot < 1000 && b.faction === -1 && b.status === 'free' && sim.kind(b) === k && s.people[b.owner].rel > -8 && (near === undefined || apart(sim, b.lot, near) < 260)).map(b => ({ place: b.lot, host: b.owner }));
  const flats = () => { const q = rng.shuffle(s.people.filter(p => p.job === 'street' && !p.crew && p.rel > -5 && !sim.city.lots[lotOf(p.lot)].mark && (near === undefined || apart(sim, p.lot, near) < 260) && !m.hotels.some(h => h.who === p.id))); for (const p of q.slice(0, 12)) { const u = unitsNear(sim, p.lot, 1, k => ['flat', 'loft', 'penthouse'].includes(k)).filter(x => x.level < 4)[0]; if (u) return [{ place: u.place, host: p.id }]; } return []; };
  const taken = s.x.gambling.regulars.map(r => r.who);
  // Whether it may be an opening comes from dice of its own, so the rest of the city's luck is as it was.
  const art = new Rng(hashSeed(`opening ${s.seed} ${s.day} ${rng.state}`)).chance(0.25), usual = rng.shuffle<PartyKind>(['dinner', 'lunch', 'poker']);
  for (const kind of art ? ['opening' as PartyKind, ...usual] : usual) {
    const list = kind === 'dinner' ? flats() : shops(kind === 'opening' ? 'gallery' : kind === 'lunch' ? 'diner' : 'bar'); if (!list.length) continue;
    const { place, host } = rng.pick(list), h = s.people[host];
    // Friends of the host first, then shopkeepers from around there who don't know the player well yet.
    const fits = (p: Person) => p.id !== host && p.job !== 'gang' && p.job !== 'gone' && !p.crew && p.rel > -15 && !taken.includes(p.id) && (p.job !== 'owner' || sim.bizAt(p.lot)?.faction === -1), score = (p: Person) => (h.links.some(l => l.id === p.id && l.good) ? -200 : 0) + (p.job === 'owner' ? 0 : 150) + (p.rel >= sim.trustFor('deal', p) ? 250 : 0) + apart(sim, p.lot, place) + (p.id % 7) * 15;
    const guests = s.people.filter(p => fits(p) && !h.links.some(l => l.id === p.id && !l.good)).sort((a, b) => score(a) - score(b)).slice(0, PARTY.guests).map(p => p.id); if (guests.length < 3) continue;
    const cost = kind === 'dinner' ? Math.min(PARTY.most, PARTY.dinner + PARTY.perCorner * sim.corners(0)) : PARTY[kind], day = s.hour < PARTIES[kind].hour - 5 ? s.day : s.day + 1;
    m.party = { kind, place, host, at: day * 24 + PARTIES[kind].hour, cost, guests, going: false, inside: false, met: [], talks: 0, taught: false }; h.met = true; return true;
  }
  return false;
}
export function dailyParties(sim: Sim) {
  const s = sim.state, m = s.x.missions; if (m.party || s.day < m.nextParty || !sim.rng.chance(PARTY.chance) || !planParty(sim, sim.rng)) return;
  const p = m.party as Party | null; if (p) sim.say(`You're invited to ${partyName(sim, p)}, ${partyWhen(sim, p)}. Answer on your phone, under People.`, 'good');
}
export function hourlyParties(sim: Sim) {
  const m = sim.state.x.missions, p = m.party; if (!p) return; const h = sim.state.people[p.host], t = sim.now() - p.at;
  const b = p.place < 1000 ? sim.bizAt(p.place) : undefined, off = h.crew || (sim.bizAt(p.place)?.faction ?? -1) >= 0 || (b && (b.status === 'shut' || b.owner !== p.host || sim.offline(b)));
  if (off && !p.inside) { if (p.going) sim.say(`${partyName(sim, p)} is off.`); end(sim); return; }
  if (p.going && t >= -2 && t < -1) sim.say(`${partyName(sim, p)} starts in two hours at ${sim.lotName(p.place)}.`);
  if (t < PARTY.hours) return;
  if (p.going && !p.inside) { sim.feel(h, -5, 'You never turned up'); sim.say(`You missed ${partyName(sim, p)}.`, 'bad'); } end(sim);
}
function end(sim: Sim) { const m = sim.state.x.missions; m.party = null; m.nextParty = sim.state.day + PARTY.gap; }

export function accept(sim: Sim, going = true): Result {
  const p = sim.state.x.missions.party; if (!p || p.inside) return no('Too late for that.'); p.going = going;
  return ok(going ? `"See you ${partyWhen(sim, p)}. Bring ${money(p.cost)} and dress well."` : 'Maybe next time.');
}
/** Pays at the door. From here on people will talk to the player. */
export function join(sim: Sim): Result {
  const p = sim.state.x.missions.party; if (!p || !p.going || !partyOn(sim)) return no('Nothing going on here.'); if (p.inside) return no("You're already in.");
  if (sim.state.dirty < p.cost) return no(`You need ${money(p.cost)}.`);
  sim.state.dirty -= p.cost; p.inside = true; p.talks = Math.min(p.guests.length, PARTY.talks + RANKS.indexOf(rank(sim)) + level(sim).talks); sim.feel(sim.state.people[p.host], 6, `You came to their ${PARTIES[p.kind].name.toLowerCase()}`); sim.bump('parties');
  return ok(`You're in. Dressed like that, ${p.talks} people will give you a minute.`);
}
export const isGuest = (sim: Sim, who: Person) => { const p = sim.state.x.missions.party; return !!p && p.inside && partyOn(sim) && p.guests.includes(who.id); };
export function mingle(sim: Sim, who: Person): Result {
  const p = sim.state.x.missions.party; if (!p || !isGuest(sim, who)) return no('Another time.'); if (p.met.includes(who.id)) return no(`You already talked to ${who.first}.`);
  if (p.talks < 1) return no('Everybody is deep in conversation. Come better dressed next time.');
  p.talks--; p.met.push(who.id); const host = sim.state.people[p.host]; sim.feel(who, PARTY.meet, `${host.first} introduced you`, false); const q = notice(sim, who);
  return ok(`${host.first} introduces you. ${who.job === 'owner' ? `${who.first} runs ${sim.lotName(who.lot)}, a ${BIZ[sim.kind(sim.bizAt(who.lot)!)].label.toLowerCase()}.` : ''}${q ? ` ${who.first} seems ${QUIRKS[q].seems}.` : ''}`.trim());
}
/** What the host has for a guest who made an effort: a skill, or else a favor. */
export const hostGift = (sim: Sim) => { const p = sim.state.x.missions.party; return p ? taughtBy(sim, p.kind) : undefined; };
export function thankHost(sim: Sim): Result {
  const p = sim.state.x.missions.party; if (!p || !p.inside || !partyOn(sim) || p.taught) return no('Another time.'); const h = sim.state.people[p.host]; if (!p.met.length) return no(`"Go and say hello to somebody first."`);
  const id = hostGift(sim); p.taught = true; if (id) { learnSkill(sim, id, h); return ok(`${h.first} takes you aside. ${skill(id).note}.`); }
  h.favors = Math.min(3, h.favors + 1); return ok(`"I'm glad you came. I owe you one."`);
}
export const partyLevel = (sim: Sim, p: Party) => (p.place < 1000 && sim.city.lots[p.place].biz ? shopLevel(sim.city.lots[p.place]) : planOf(sim.city, lotOf(p.place)).units.get(p.place)?.level ?? 0);
