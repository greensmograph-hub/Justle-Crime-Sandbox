import { money } from '../core/money';
import { noteForensics } from './detective';
import { dropSceneTrace, markCrimeScene, noteMajorIncident } from './infra';
import { crewBust } from './bust';
import { Rng, clamp } from '../core/rng';
import { WEAPONS, dropWeapon, giveWeapon, weaponsOwned, type WeaponId } from './arms';
import { ITEMS, type Gang, type Item } from './data';
import type { Feature } from './features';
import { breakDeals, crewsHere, die, learnLair, low, outfitOf, person, shopsOf, the, type CornerCrew } from './rivals';
import { hallText } from './hangouts';
import { shopOf } from './gambling';
import { squeeze } from './squeeze';
import { dig } from './nemesis';
import { called, edge, jobDone, tally } from './rise';
import { FLEET, haul, load, vanOf, type Van } from './routes';
import type { Person, Result, Sim } from './sim';
import { knownCrew, knownGang, seeCrew } from './unlocks';

/**
 * What corner crews do for money. They are few, badly equipped and not very good, so a job goes wrong more often than not
 * unless the player lends them something. The player hears about them from people they know, or walks into them. What a crew is
 * and the corner it holds are in rivals.ts.
 */
export type Work = 'hit' | 'rob' | 'hold' | 'find' | 'scam' | 'scrub' | 'dig' | 'press' | 'bust' | 'collect';
export type Gear = 'gun' | 'swing' | 'car' | 'phones' | 'parts' | 'discs';
export interface WorkSpec {
  label: string; note: string; cost: number; /** Chance with nothing but their hands. */ base: number; /** What each thing adds. */ gear: Partial<Record<Gear, number>>;
  /** Only hustle crews do it, and they do nothing else. */ hustle?: boolean;
  /** Only crews who like a fight do it. */ fists?: boolean; /** What they say they are short of. */ ask: string;
}
export const WORK: Record<Work, WorkSpec> = {
  hit: { label: 'Go after somebody', note: 'One of a gang\'s people', cost: 500, base: 0.22, gear: { gun: 0.27, swing: 0.1, car: 0.16, phones: 0.06 }, fists: true, ask: '"They have guns. We have a bat with a crack in it."' },
  rob: { label: 'Rob a gang\'s shop', note: 'You get most of what they bring back', cost: 150, base: 0.34, gear: { gun: 0.16, swing: 0.12, car: 0.22, phones: 0.05 }, ask: '"Getting in is easy. Getting away on foot is not."' },
  hold: { label: 'Stand on a corner for you', note: 'Your name on a corner next to theirs for a few days', cost: 200, base: 0.45, gear: { gun: 0.14, swing: 0.13, phones: 0.12, car: 0.06 }, ask: '"Somebody will come and test us. We need something in our hands."' },
  find: { label: 'Find me something cheap', note: 'A crate, dropped here', cost: 140, base: 0.5, gear: { car: 0.24, phones: 0.14 }, ask: '"There is a truck we know about. We have nothing to follow it with."' },
  scam: { label: 'Run a hustle online', note: 'Cash by morning, if nobody catches on', cost: 150, base: 0.34, hustle: true, gear: { phones: 0.18, parts: 0.2, car: 0.08 }, ask: '"Half our kit is held together with tape."' },
  scrub: { label: 'Lose a paper trail', note: 'Cools the district that wants you most', cost: 200, base: 0.3, hustle: true, gear: { phones: 0.2, parts: 0.18 }, ask: '"Not from our own numbers. We need clean phones."' },
  dig: { label: 'Dig up a gang', note: 'Names, habits and where they sleep', cost: 120, base: 0.4, hustle: true, gear: { car: 0.2, phones: 0.16, parts: 0.1 }, ask: '"Somebody has to sit outside their place. In what?"' },
  press: { label: 'Run off a batch', note: 'Copied goods, a crate dropped outside their place', cost: 140, base: 0.45, hustle: true, gear: { discs: 0.22, car: 0.12, phones: 0.1 }, ask: '"Our burner is dying and we are down to three blank discs."' },
  bust: { label: 'Bust a place up', note: 'A job somebody gave you. You get most of the pay', cost: 80, base: 0.45, gear: { swing: 0.2, gun: 0.14, car: 0.14, phones: 0.06 }, ask: '"Glass breaks easy. It is getting gone before the police that is hard."' },
  collect: { label: 'Collect a debt', note: 'One owed to you, or a job somebody gave you. You get most of it', cost: 30, base: 0.42, gear: { gun: 0.22, swing: 0.16, car: 0.1, phones: 0.06 }, ask: '"Nobody pays somebody they are not afraid of."' },
};
export const GEAR: Record<Gear, string> = { gun: 'A gun', swing: 'Something to swing', car: 'A car', phones: 'Two burner phones', parts: 'Six phone parts', discs: 'Twenty blank discs' };
export const ROUGH = {
  /** How much better or worse one crew is than another, how much a day can change that, and what trust and work done together add at most. */ nerve: 0.16, luck: 0.09, trust: 0.08, practice: 0.09,
  /** The best they ever get. */ most: 0.88, /** Rounds that go with a gun, and what else goes with a job. */ rounds: 6, phones: 2, parts: 6, discs: 20,
  /** What an online hustle brings back, and what losing a paper trail takes off a district's heat and the federal file. */ scam: [300, 720] as [number, number], scrub: 40, file: 6,
  /** What the player gets from a robbery, before the crew's share. */ loot: [260, 680] as [number, number], share: 0.7,
  /** Days a corner is held, and the respect it brings. */ days: 5, respect: 3.2,
  /** Days off the street after a bad beating, and after an arrest. */ hurt: 2, jailed: 3, /** Chance the gang finds out who paid. */ traced: 0.25,
  /** Trust at which people talk about them, and the chance each morning that a friend brings it up. */ talk: 10, friend: 20, gossip: 0.22, /** Metres within which people know the crew around them. */ near: 260,
};
export interface Outing { corner: number; work: Work; /** The gang it is aimed at, or 0. */ gang: Gang | 0; /** The corner to stand on, or -1. */ where: number; gun: WeaponId | null; swing: WeaponId | null; /** The player's own car, while they have it. */ car: Van | null; phones: boolean; parts?: boolean; discs?: boolean; /** What a bust up or a collection is after, see `errands`. */ errand?: string }
export interface Hold { corner: number; where: number; until: number }
export interface Rough { jobs: Outing[]; holds: Hold[]; /** Off the street until then, by corner. */ out: Record<string, number>; /** Jobs that went well, by corner. */ done: Record<string, number> }
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Rough => sim.state.x.rough, cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const jobOf = (sim: Sim, c: CornerCrew) => of(sim).jobs.find(j => j.corner === c.corner);
/** Whether a crew is in a cell or licking its wounds. */
export const laidUp = (sim: Sim, c: CornerCrew) => (of(sim).out[c.corner] ?? 0) > sim.now();
/** What a crew of this sort can be asked to do. */
export const worksOf = (c: CornerCrew) => (Object.keys(WORK) as Work[]).filter(w => !WORK[w].hustle === !c.hustle && (!WORK[w].fists || c.taste === 'fists'));
/** The district with the most on the player. */
const hottest = (sim: Sim) => sim.state.heat.reduce((a, h, d, all) => (h > all[a] ? d : a), 0);
const boss = (sim: Sim, c: CornerCrew): Person => sim.state.people[c.boss];

// ---------- odds ----------
/** How good a crew is at this, before anything the player lends them. It differs between crews and grows with practice, trust and the size of the crew. */
export function skill(sim: Sim, c: CornerCrew, w: Work) {
  const p = boss(sim, c), rng = new Rng(p.look ^ Math.imul(Object.keys(WORK).indexOf(w) + 1, 0x35c9a1)), nerve = rng.range(-ROUGH.nerve, ROUGH.nerve), done = of(sim).done[c.corner] ?? 0;
  return WORK[w].base * (1 + nerve * 2) + clamp(p.rel / 100, 0, 1) * ROUGH.trust + Math.min(ROUGH.practice, done * 0.03) + edge(sim, c, w);
}
const helps = (w: Work, has: Gear[]) => { const g = WORK[w].gear; return has.reduce((n, k) => n + (k === 'swing' && has.includes('gun') ? 0 : g[k] ?? 0), 0); };
/** The chance as the player hears it. The day adds or takes a little that nobody can see coming. */
export const odds = (sim: Sim, c: CornerCrew, w: Work, has: Gear[] = []) => clamp(skill(sim, c, w) + helps(w, has), 0.08, ROUGH.most);
export const oddsWord = (n: number) => (n < 0.3 ? 'They will probably mess this up' : n < 0.5 ? 'Could go either way, more likely wrong' : n < 0.7 ? 'Could work' : 'They like their chances');
export const carried = (j: Outing): Gear[] => [...(j.gun ? ['gun' as const] : []), ...(j.swing ? ['swing' as const] : []), ...(j.car ? ['car' as const] : []), ...(j.phones ? ['phones' as const] : []), ...(j.parts ? ['parts' as const] : []), ...(j.discs ? ['discs' as const] : [])];

// ---------- errands ----------
export interface Errand { key: string; label: string; note: string }
/** What a crew can be sent to bust up or collect: jobs the player has taken, and for collections their own debtors too. */
export function errands(sim: Sim, w: Work): Errand[] {
  const s = sim.state, taken = new Set(of(sim).jobs.map(j => j.errand));
  const all: Errand[] = w === 'bust' ? s.x.bust.jobs.filter(j => !j.done).map(j => ({ key: `bust:${j.id}`, label: sim.lotName(j.lot), note: `For ${s.people[j.giver].first} · ${money(j.pay)}` }))
    : w === 'collect' ? [
      ...s.jobs.filter(j => j.kind === 'collect' && !j.done).map(j => ({ key: `job:${j.id}`, label: sim.lotName(j.target), note: `For ${s.people[j.giver].first} · ${money(j.pay)}` })),
      ...s.x.gambling.regulars.filter(r => r.debt >= 1 && !r.promise).map(r => ({ key: `debt:${r.who}`, label: sim.name(s.people[r.who]), note: `Owes you ${money(Math.round(r.debt))}` })),
    ] : [];
  return all.filter(q => !taken.has(q.key));
}
/** The crew got there. Returns what the player hears, or null when there was nothing left to do. */
function runErrand(sim: Sim, errand: string): string | null {
  const [kind, n] = errand.split(':'), id = Number(n), s = sim.state;
  if (kind === 'bust') return crewBust(sim, id, ROUGH.share);
  if (kind === 'job') {
    const j = s.jobs.find(q => q.id === id && !q.done); if (!j) return null; const before = s.dirty; j.loud ??= 'lean'; if (!sim.finishJob(j).ok) return null;
    const mine = Math.round((s.dirty - before) * ROUGH.share); s.dirty = before + mine; return `They collected it. Your end is ${money(mine)}`;
  }
  const r = s.x.gambling.regulars.find(q => q.who === id && q.debt >= 1 && !q.promise); if (!r) return null;
  const p = s.people[r.who], mine = Math.round(r.debt * ROUGH.share); r.debt = 0; r.stuck = -1; r.leaned = false; s.dirty += mine; sim.bump('earned', mine); sim.bump('debts'); sim.feel(p, -8, 'You sent people round about a debt'); squeeze(sim, shopOf(sim, r), p, 'lean', mine);
  return `${sim.name(p)} paid up. Your end is ${money(mine)}`;
}

// ---------- what the player can lend ----------
/** The cheapest one the player has, so they don't hand over their best. */
export function spareGear(sim: Sim) {
  const cheap = (slot: 'gun' | 'melee') => weaponsOwned(sim, slot).filter(k => k !== 'cutters').sort((a, b) => (WEAPONS[a].price || 999) - (WEAPONS[b].price || 999))[0] ?? null;
  return { gun: sim.state.weapons.ammo >= ROUGH.rounds ? cheap('gun') : null, swing: cheap('melee'), car: haul(sim).vans.filter(v => !v.run && !v.taken && v.wear < 0.9 && !load(v) && !v.cash).sort((a, b) => FLEET[a.kind].cost - FLEET[b.kind].cost)[0] ?? null, phones: sim.carrying('burners') >= ROUGH.phones, parts: sim.carrying('parts') >= ROUGH.parts, discs: sim.carrying('discs') >= ROUGH.discs };
}
/** Gangs they could be sent after. */
export const targets = (sim: Sim, w: Work): Gang[] => sim.state.x.rivals.outfits.filter(o => !o.gone && knownGang(sim, o.gang) && (w === 'hit' ? o.members.length > 1 : w === 'dig' || shopsOf(sim, o.gang).length > 0)).map(o => o.gang);
/** Corners next to theirs, and their own, that nobody holds. */
export const corners = (sim: Sim, c: CornerCrew) => [c.corner, ...sim.city.corners[c.corner].adj].filter(q => sim.control(q) < 0 && !of(sim).holds.some(h => h.where === q) && !of(sim).jobs.some(j => j.where === q));
/** Why they won't do it now, or null. */
export function refuses(sim: Sim, c: CornerCrew, w: Work): string | null {
  if (!worksOf(c).includes(w)) return 'They don\'t do that kind of work'; if (laidUp(sim, c)) return 'They are in no state to work'; if (jobOf(sim, c) || sim.state.x.scores?.runs.some(r => r.corner === c.corner)) return 'They are already on a job';
  if (w === 'scrub' && sim.state.heat[hottest(sim)] < 1 && sim.state.x.feds.file < 1) return 'There is nothing on you to lose'; if ((w === 'find' || w === 'press') && c.lead > sim.state.day - 3) return 'Nothing right now. Give it a few days'; if (w === 'hold' && of(sim).holds.some(h => h.corner === c.corner)) return 'They are standing on a corner for you already';
  if ((w === 'bust' || w === 'collect') && !errands(sim, w).length) return w === 'bust' ? 'You have no bust up job to give them' : 'Nobody owes anything that you could send them after'; if (w === 'hold' && !corners(sim, c).length) return 'There is no free corner near them'; return sim.state.dirty < WORK[w].cost ? `They want ${money(WORK[w].cost)}` : null;
}
/** Takes what the player is lending off them and puts it on the job. */
export function lend(sim: Sim, j: Outing, has: Gear[], spare = spareGear(sim)) {
  const s = sim.state;
  j.gun = has.includes('gun') ? spare.gun : null; j.swing = has.includes('swing') ? spare.swing : null; j.phones = has.includes('phones'); j.parts = has.includes('parts'); j.discs = has.includes('discs');
  if (j.gun) { dropWeapon(sim, j.gun); s.weapons.ammo -= ROUGH.rounds; } if (j.swing) dropWeapon(sim, j.swing); if (j.phones) sim.spend('burners', ROUGH.phones); if (j.parts) sim.spend('parts', ROUGH.parts); if (j.discs) sim.spend('discs', ROUGH.discs);
  if (has.includes('car')) { j.car = spare.car; const h = haul(sim); h.vans = h.vans.filter(v => v !== spare.car); }
}
/** Sends them out with whatever the player lends. They do it overnight. */
export function send(sim: Sim, c: CornerCrew, w: Work, gang: Gang | 0, has: Gear[] = [], where = -1, errand?: string): Result {
  const why = refuses(sim, c, w), s = sim.state, spare = spareGear(sim); if (why) return no(`${why}.`); const after = w === 'hit' || w === 'rob' || w === 'dig'; if (after && !targets(sim, w).includes(gang as Gang)) return no('"Go after who?"');
  const sent = w === 'bust' || w === 'collect'; if (sent && !errands(sim, w).some(q => q.key === errand)) return no('"Go where?"');
  for (const k of has) if (!spare[k]) return no(`You have no ${GEAR[k].toLowerCase().replace(/^an? /, '')} to lend them.`);
  s.dirty -= WORK[w].cost; if (w === 'find' || w === 'press') c.lead = s.day; const free = corners(sim, c);
  const j: Outing = { corner: c.corner, work: w, gang: after ? gang : 0, where: w === 'hold' ? (free.includes(where) ? where : free[0]) : -1, gun: null, swing: null, car: null, phones: false, errand: sent ? errand : undefined };
  lend(sim, j, has, spare);
  of(sim).jobs.push(j); return ok(`"By tomorrow morning. You never talked to us."${has.length ? ' You get your things back if it goes well.' : ''}`);
}

// ---------- how it went ----------
export const lent = (j: Outing) => [j.gun && `your ${WEAPONS[j.gun].name.toLowerCase()}`, j.swing && `your ${WEAPONS[j.swing].name.toLowerCase()}`, j.car && 'your car'].filter(Boolean) as string[];
const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] ?? '');
export function giveBack(sim: Sim, j: Outing) {
  if (j.gun) giveWeapon(sim, j.gun, sim.rng.int(0, ROUGH.rounds)); if (j.swing) giveWeapon(sim, j.swing);
  if (j.car) { j.car.wear = Math.min(1, j.car.wear + 0.08); if (j.car.driver >= 0 && vanOf(sim, j.car.driver)) j.car.driver = -1; haul(sim).vans.push(j.car); }
}
/** The gang works out who paid for it. */
export function traced(sim: Sim, g: Gang, work?: Work) {
  const h = sim.state.hostility; if (outfitOf(sim, g).gone || !sim.rng.chance(ROUGH.traced)) return; h[g] = Math.min(100, h[g] + 30);
  sim.say(`${the(sim, g)} know who paid for it`, 'bad'); breakDeals(sim, g, 'you paid for a job on them', ['peace', 'pact']);
  if (work === 'hit') noteMajorIncident(sim, 'violence', 3);
  else if (work === 'rob' || work === 'bust') noteMajorIncident(sim, 'damage', 2.5);
}
function settle(sim: Sim, c: CornerCrew, j: Outing) {
  const s = sim.state, { rng } = sim, p = boss(sim, c), x = of(sim), back = lent(j), returned = back.length ? `. You have ${list(back)} back` : '';
  if (rng.chance(clamp(odds(sim, c, j.work, carried(j)) + rng.range(-ROUGH.luck, ROUGH.luck), 0.05, 0.95))) {
    // Somebody else may have got there first. They still want their things back where they were.
    if (j.errand) { const said = runErrand(sim, j.errand); giveBack(sim, j); if (said === null) { sim.say(`${p.first}'s people found the job already over${returned}`, 'info'); return; } x.done[c.corner] = (x.done[c.corner] ?? 0) + 1; sim.feel(p, 3, 'A job for you went well'); jobDone(sim, c, true); sim.say(`${p.first}: ${said}${returned}`, 'good'); return; }
    x.done[c.corner] = (x.done[c.corner] ?? 0) + 1; giveBack(sim, j); sim.feel(p, 3, 'A job for you went well'); jobDone(sim, c, true);
    if (j.work === 'hit') {
      const o = outfitOf(sim, j.gang as Gang), prey = o.members.filter(m => !m.boss); if (!prey.length) { sim.say(`${p.first} found nobody to go after${returned}`, 'info'); return; }
      const m = prey.find(q => q.who === s.x.nemesis.mark) ?? rng.pick(prey), name = sim.name(person(sim, m)); die(sim, o, m, false); if (o.war) o.score += 15;
      const hitLot = shopsOf(sim, j.gang as Gang)[0]?.lot ?? c.lot;
      dropSceneTrace(sim, hitLot, 'blood', 'crew'); dropSceneTrace(sim, hitLot, 'casing', 'crew');
      noteForensics(sim, sim.district(hitLot), 4);
      sim.say(`${p.first} got to ${name}${returned}`, 'good');
    } else if (j.work === 'rob') {
      const g = j.gang as Gang, take = Math.min(s.gangCash[g], rng.int(...ROUGH.loot)), mine = Math.round((take * ROUGH.share) / 5) * 5; s.gangCash[g] -= take; s.dirty += mine; sim.bump('earned', mine);
      const robLot = shopsOf(sim, g)[0]?.lot ?? c.lot;
      markCrimeScene(sim, robLot, 10); noteForensics(sim, sim.district(robLot), 3);
      sim.say(`${p.first} robbed ${low(sim, g)} and brought you ${money(mine)}${returned}`, 'good');
    } else if (j.work === 'hold') { const v = s.influence[j.where]; v[0] = Math.max(v[0], ROUGH.respect); x.holds.push({ corner: c.corner, where: j.where, until: sim.now() + ROUGH.days * 24 }); sim.say(`${p.first}'s people stand on ${sim.city.corners[j.where].name} in your name for ${ROUGH.days} days${returned}`, 'good'); }
    else if (j.work === 'scam') { const mine = Math.round((rng.int(...ROUGH.scam) * ROUGH.share) / 5) * 5; s.dirty += mine; sim.bump('earned', mine); sim.say(`${p.first}'s hustle paid. Your end is ${money(mine)}${returned}`, 'good'); }
    else if (j.work === 'scrub') { const d = hottest(sim), feds = s.x.feds; s.heat[d] = Math.max(0, s.heat[d] - ROUGH.scrub); feds.file = Math.max(0, feds.file - ROUGH.file); sim.say(`${p.first} lost some paperwork. ${sim.city.districts[d].name} has less on you${returned}`, 'good'); }
    else if (j.work === 'dig') {
      const g = j.gang as Gang, o = outfitOf(sim, g), got = dig(sim, g, 2, -1, rng), lair = !o.found && o.lair >= 0; if (lair) learnLair(sim, g);
      sim.say(`${p.first} dug up what there was on ${low(sim, g)}. ${got.join('. ')}${got.length ? '. ' : ''}${lair ? `They sleep in ${sim.lotName(o.lair)}` : got.length ? 'It is on your board' : 'Nothing you did not know'}${returned}`, 'good');
    } else if (j.work === 'press') {
      const item = rng.pick(['bootlegs', 'knockoffs', 'ids'] as Item[]), n = Math.min(ITEMS[item].crate, Math.max(2, Math.round((WORK.press.cost * rng.range(1.8, 2.8)) / ITEMS[item].price)));
      s.x.rivals.drops.push({ lot: c.lot, at: sim.now() + 2, item, n }); sim.say(`${p.first} ran you off a batch. It will be outside ${sim.lotName(c.lot)} in two hours${returned}`, 'good');
    }
    else {
      const item = rng.pick(['hot', 'parts', 'hooch', 'weed', 'tees', 'soil'] as Item[]), n = Math.min(ITEMS[item].crate, Math.max(2, Math.round((WORK.find.cost * rng.range(1.6, 2.6)) / ITEMS[item].price)));
      s.x.rivals.drops.push({ lot: c.lot, at: sim.now() + 2, item, n }); sim.say(`${p.first} found something. It will be outside ${sim.lotName(c.lot)} in two hours${returned}`, 'good');
    }
    if (j.gang) traced(sim, j.gang, j.work); return;
  }
  wentWrong(sim, c, j);
}
/** It went wrong: they are hurt, picked up, scared off or lost, and what was lent is gone. */
export function wentWrong(sim: Sim, c: CornerCrew, j: Outing) {
  const { rng } = sim, p = boss(sim, c), x = of(sim), district = sim.city.corners[c.corner].district, back = lent(j);
  const lost = back.length ? ` ${cap(list(back))} ${back.length > 1 || /s$/.test(back[0]) ? 'are' : 'is'} gone` : '', roll = rng.next(); jobDone(sim, c, false);
  if (roll < 0.4) { x.out[c.corner] = sim.now() + ROUGH.hurt * 24; sim.say(c.hustle ? `${p.first}'s people got traced, and are lying low for ${ROUGH.hurt} days.${lost}` : `${p.first}'s people took a beating, and are off the street for ${ROUGH.hurt} days.${lost}`, 'bad'); }
  else if (roll < 0.65) { x.out[c.corner] = sim.now() + ROUGH.jailed * 24; sim.crime(district, 8); sim.say(`Police picked up ${p.first} on your job. They are out in ${ROUGH.jailed} days, and that district is watching you.${lost}`, 'bad'); }
  else if (roll < 0.85) sim.say(`${p.first} lost their nerve, and your money with it.${lost}`, 'bad');
  else sim.say(c.hustle ? `${p.first}'s machine died halfway through. Nothing got done.${lost}` : `${p.first} went to the wrong place. Nobody got hurt, and nothing got done.${lost}`, 'bad');
  if (j.gang) traced(sim, j.gang, j.work);
}

// ---------- hearing about them ----------
const where = (sim: Sim, lot: number) => sim.city.corners[sim.city.lots[lot % 1000].corner];
/** A crew the player has not come across that somebody could tell them about: one near them, or near a friend of theirs. */
export function knowsOf(sim: Sim, p: Person): CornerCrew | null {
  // Hustle crews are not talked about on the street, see hangouts.ts.
  if (p.job === 'gang' || p.lot < 0) return null; const from = [p, ...p.links.filter(l => l.good).map(l => sim.state.people[l.id])].filter(q => q.lot >= 0).map(q => where(sim, q.lot));
  const away = (c: CornerCrew) => { const o = sim.city.corners[c.corner]; return Math.min(...from.map(q => Math.hypot(q.x - o.x, q.z - o.z))); };
  return crewsHere(sim).filter(c => !c.hustle && !knownCrew(sim, c.corner) && away(c) < ROUGH.near).sort((a, b) => away(a) - away(b))[0] ?? null;
}
const described = (sim: Sim, c: CornerCrew) => `${sim.name(boss(sim, c))} and a friend hang around ${sim.directions(c.lot)}. ${c.taste === 'fists' ? 'They like a fight' : 'They like money'}${hallText(sim)}`;
/** Asks somebody who trusts the player who does odd jobs around here. */
export function askCrew(sim: Sim, p: Person): Result {
  const c = knowsOf(sim, p); if (p.rel < ROUGH.talk) return no('"I don\'t know what you mean."'); if (!c) return no('"Nobody I know of."'); seeCrew(sim, c.corner); return ok(`"${described(sim, c)}. They're cheap, and they're not very good."`);
}

// ---------- time ----------
function day(sim: Sim) {
  const x = of(sim), now = sim.now(), jobs = x.jobs; x.jobs = [];
  for (const j of jobs) { const c = sim.state.x.rivals.crews.find(q => q.corner === j.corner); if (c?.state !== 'here') { giveBack(sim, j); continue; } const moved = tally(sim, c); settle(sim, c, j); const after = moved(); if (after) sim.say(`${cap(called(sim, c))}${after}`, 'info'); }
  x.holds = x.holds.filter(h => { const c = sim.state.x.rivals.crews.find(q => q.corner === h.corner); if (h.until > now && c?.state === 'here') return true; sim.say(`Nobody stands on ${sim.city.corners[h.where].name} for you any more`, 'info'); return false; });
  for (const k in x.out) if (x.out[k] <= now) delete x.out[k];
  // Friends bring it up on their own. Its own chance for each day, so the rest of the city goes on as it would have.
  const rng = new Rng(sim.state.seed ^ Math.imul(sim.state.day, 0x51a3d7)); if (!crewsHere(sim).some(c => !c.hustle && !knownCrew(sim, c.corner)) || !rng.chance(ROUGH.gossip)) return;
  const friends = sim.state.people.filter(p => p.met && !p.crew && p.job !== 'gone' && p.rel >= ROUGH.friend && knowsOf(sim, p)); if (!friends.length) return;
  const p = rng.pick(friends), c = knowsOf(sim, p)!; seeCrew(sim, c.corner); sim.say(`${sim.name(p)} told you about some people. ${described(sim, c)}`, 'info');
}
/** A hit paid for before this was kept on the crew itself. */
function ready(sim: Sim) { for (const c of sim.state.x.rivals.crews) if (c.hit) { of(sim).jobs.push({ corner: c.corner, work: 'hit', gang: c.hit, where: -1, gun: null, swing: null, car: null, phones: false }); c.hit = 0; } }
export const rough = {
  fresh: (): Rough => ({ jobs: [], holds: [], out: {}, done: {} }), ready, day,
  turf(sim, target) { for (const h of of(sim)?.holds ?? []) target[h.where][0] += ROUGH.respect; },
} satisfies Feature<Rough>;
