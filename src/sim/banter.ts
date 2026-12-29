import { words } from '../dialogue';
import { memberOf } from './crew';
import type { BizKind } from '../world/city';
import { debtorOf } from './gambling';
import { law } from './laws';
import { sceneOf } from './scenes';
import { stageOf } from './feds';
import { standsOut } from './flash';
import { dirtAt } from './dirt';
import { rentalOf } from './landlord';
import { pestsAt } from './pests';
import { heard, passedOn, recall, remember } from './said';
import { CITY } from './talkcity';
import { VOICES, type Voice } from './voices';
import { quirksOf, type Quirk } from './persona';
import { energyOf, neatness } from './wellbeing';
import type { Biz, Person, Sim } from './sim';

/**
 * What people have to say. Every signal looks at what the game knows about one moment and offers lines for it, and the
 * most pressing ones get said: first what is happening to them, then what is about you, then the city, then small talk.
 * A feature adds its own by pushing to SIGNALS. Nothing here changes the game but the memory of what
 * each person has said. Everybody speaking is an adult.
 */
export type Kind = 'street' | 'owner' | 'crew' | 'goon' | 'cop' | 'other';
export interface Moment {
  sim: Sim; p: Person | null; kind: Kind; district: number; /** The street corner they are on. */ corner?: number;
  /** What one of yours is busy with. */ doing?: string; /** Out on the floor of a club or at a gambling table. */ venue?: 'club' | 'tables';
  /** What the player looks like to them just now. */ wanted?: boolean; /** Knocked about, or met in their own home. */ hurt?: boolean; home?: boolean; /** Somebody with their own way of talking. */ voice?: Voice; armed?: boolean; dirty?: boolean; carrying?: boolean;
}
/** 3 happening to them, 2 about you, 1 the city, 0 small talk. A tag marks talk worth catching. */
export interface Remark { text: string; rank: 0 | 1 | 2 | 3; tag?: string; /** A hello, said only when the talk opens. */ hello?: boolean; /** What it is about, where two wordings are the same news. */ key?: string; /** Talk of the town: once two people have said it in a day, the rest find something else. */ town?: boolean }
export type Signal = (m: Moment) => Remark | Remark[] | null | undefined | false;

type Rank = Remark['rank'];
/** Lines for one thing: past small talk they share a key, so that only one of them gets said. */
const of = (rank: Rank, texts: string[], tag?: string): Remark[] => texts.map(text => ({ text, rank, tag, key: rank ? texts[0] : undefined }));
const town = (list: Remark[]) => list.map(r => ({ ...r, town: true }));
const hi = (rank: Rank, texts: string[]): Remark[] => texts.map(text => ({ text, rank, hello: true }));
const shopOf = (m: Moment): Biz | null => (m.p && m.p.job === 'owner' ? m.sim.bizAt(m.p.lot) ?? null : null);
const known = (m: Moment) => !!m.p && (m.p.met || m.p.rel !== 0);

/** How they greet you, by how they feel about you. */
const hello: Signal = m => {
  const { p, kind } = m, r = p?.rel ?? 0;
  if (kind === 'cop') return hi(0, words('hello.cop'));
  if (kind === 'goon') return hi(0, r >= 8 ? words('hello.goon.friendly') : words('hello.goon'));
  if (kind === 'crew') return hi(0, r >= 15 ? words('hello.crew.close') : words('hello.crew'));
  if (r <= -25) return hi(2, words('hello.hates'));
  if (r <= -8) return hi(2, words('hello.dislikes'));
  if (kind === 'owner') return hi(0, r >= 30 ? words('hello.owner.favorite') : r >= 8 ? words('hello.owner.friendly') : words('hello.owner'));
  if (r >= 30) return hi(0, words('hello.street.family'));
  if (r >= 8) return hi(0, words('hello.street.friendly'));
  return hi(0, known(m) ? words('hello.street.known') : words('hello.street.stranger'));
};

/** The last strong thing they remember about you. */
const remembered: Signal = m => {
  const mem = m.p?.memory.find(q => Math.abs(q.delta) >= 4 && m.sim.state.day - q.day <= 6); if (!mem) return;
  const what = mem.text.charAt(0).toLowerCase() + mem.text.slice(1).replace(/\.$/, '');
  return of(2, mem.delta > 0 ? words('remembered.good', { memory: what }) : words('remembered.bad', { memory: what }));
};

const TEMPER: Record<Quirk, string[]> = {
  greedy: words('temper.greedy'), generous: words('temper.generous'),
  brave: words('temper.brave'), timid: words('temper.timid'),
  hothead: words('temper.hothead'), calm: words('temper.calm'),
  crooked: words('temper.crooked'), upright: words('temper.upright'),
  discreet: words('temper.discreet'), loudmouth: words('temper.loudmouth'),
  loyal: words('temper.loyal'), grudge: words('temper.grudge'),
  grafter: words('temper.grafter'), idler: words('temper.idler'),
};
const temper: Signal = m => (m.p ? quirksOf(m.p).flatMap(q => of(0, TEMPER[q])) : null);

const ties: Signal = m => {
  const l = m.p?.links.find(q => m.sim.state.people[q.id]?.met && Math.abs(m.sim.state.people[q.id].rel) >= 8); if (!l) return;
  const q = m.sim.state.people[l.id], name = q.first, mine = q.family === m.p!.family;
  if (q.rel > 0 && l.good) return town(of(2, mine ? words('ties.good.family', { name }) : words('ties.good.friend', { name })).map(r => ({ ...r, key: `word of ${q.id}` })));
  if (q.rel < 0 && l.good) return of(2, m.p!.rel >= 8 ? words('ties.sore.friendly', { name }) : words('ties.sore', { name }));
  return q.rel < 0 && of(2, words('ties.rivals', { name }));
};

const energy: Signal = m => {
  if (!m.p) return; const e = energyOf(m.sim, m.p);
  return e < 30 ? of(3, words('energy.exhausted')) : e < 50 ? of(1, words('energy.tired')) : e > 92 && of(0, words('energy.rested'));
};

const hour: Signal = m => {
  const h = m.sim.state.hour, owner = m.kind === 'owner';
  if (m.kind === 'cop' || m.kind === 'goon') return (h < 5 || h >= 23) ? of(1, m.kind === 'cop' ? words('hour.cop.late') : words('hour.goon.late')) : h < 10 ? of(0, words('hour.tough.morning')) : h >= 17 && of(0, m.kind === 'cop' ? words('hour.cop.evening') : words('hour.goon.evening'));
  if (h < 5 || h >= 23) return of(1, owner ? words('hour.owner.late') : words('hour.late'));
  if (h < 10) return of(0, owner ? words('hour.owner.morning') : words('hour.morning'));
  return h >= 17 && h < 23 && of(0, owner ? words('hour.owner.evening') : words('hour.evening'));
};

const look: Signal = m => {
  const out: Remark[] = [];
  if (m.wanted) out.push(...of(3, m.kind === 'cop' ? words('look.wanted.cop') : words('look.wanted'), 'Heads up'));
  if (m.armed) out.push(...of(2, m.kind === 'goon' ? words('look.armed.goon') : m.kind === 'crew' ? words('look.armed.crew') : words('look.armed')));
  if (m.dirty) out.push(...of(2, words('look.dirty')));
  if (m.carrying) out.push(...of(1, words('look.carrying')));
  if (standsOut(m.sim, m.district) > 0) out.push(...of(2, words('look.flashy')));
  if (m.p && neatness(m.sim, m.p).clean < 0.6) out.push(...of(0, words('look.laundry')));
  return out;
};

const heat: Signal = m => {
  const n = m.sim.state.heat[m.district] ?? 0, paid = (m.sim.state.bribedUntil[m.district] ?? 0) > m.sim.now();
  const dName = m.sim.city.districts[m.district]?.name ?? 'this district';
  if (m.kind === 'cop') return paid ? of(2, words('heat.cop.paid')) : n > 40 ? of(3, words('heat.cop.hot'), 'Warning') : of(0, words('heat.cop.quiet'));
  if (n > 60) {
    return of(3, [
      ...words('heat.high'),
      `Sirens haven't stopped in ${dName} all day. Every corner has a cruiser crawling past.`,
      `Place is practically on lockdown in ${dName}—keep your head down and your pockets clean.`,
    ], 'Warning');
  }
  if (n > 35) {
    return of(2, [
      ...words('heat.warm'),
      `Police have been sweeping ${dName} heavy lately. Twice as many beat cops as last week.`,
      `Heat is up around ${dName}. Folks are keeping their blinds shut.`,
    ], 'Heads up');
  }
  if (n >= 15) {
    return town(of(1, [
      `Saw a couple extra patrol cars circling ${dName} today.`,
      `Cops are starting to sniff around ${dName}—nothing crazy yet, just eyes open.`,
    ]));
  }
  return town(of(0, [
    `Nice and quiet in ${dName} lately—hardly seen a patrol car all week.`,
    `No police heat to speak of around ${dName} right now.`,
  ]));
};

/** The morning's headlines, as somebody would pass them on. */
const headline: Signal = m => {
  const t = m.sim.state.news[0]; if (!t || m.kind === 'cop' || m.kind === 'goon') return;
  const text = t.replace(/^Day \d+:\s*/, '').replace(/\.$/, '');
  return town(of(1, words('headline', { headline: text }), 'News').map(r => ({ ...r, key: text })));
};

/** Trade-specific banter lines spoken by shop owners about their own kind of business. */
const BIZ_BANTER: Partial<Record<BizKind, string[]>> = {
  corner: ['Half the block lives on coffee and scratchers from this counter.', 'Somebody tried paying for a soda with a Canadian quarter again.', 'Stocking the cooler at six in the morning keeps me honest.'],
  garden: ['People buy potting soil by the pallet lately. Must be a lot of houseplants.', 'Keep your lamps vented and your soil dry between pours—that is all I say.', 'Never ask a regular what they are growing. Just ring up the dirt.'],
  print: ['Good paper is getting harder to source without somebody asking why.', 'Toner stains never come out of cuffs. Learned that the hard way.', 'Half my print runs are menus, the other half I do not read too closely.'],
  gallery: ['People will pay four figures for a blank canvas if the lighting is right.', 'You sell the story first, the frame second.', 'Wine and quiet music—that is how you move art in this town.'],
  bar: ['Pour heavy for the regulars, pour exact for the strangers.', 'Every deal in this neighborhood gets hashed out in my back booth.', 'I wipe down the taps and mind my own business.'],
  diner: ['Coffee stays hot till close, pie runs out by nine.', 'You hear the whole city\'s business if you keep the mugs filled.', 'Grease trap needs clearing again, same as every Friday.'],
  laundry: ['Quarters jam the dryers, lint jams the vents—still beats a boss.', 'People forget more cash in jacket pockets than you would believe.', 'Clean clothes open doors faster than a polite voice.'],
  pawn: ['Everybody swears their watch is solid gold until I pull out the scale.', 'I give fair money for honest metal and ask no names on the rest.', 'Three days before rent is due, this counter never stops moving.'],
  garage: ['Half the cars rolling in here are held together with wire and prayers.', 'You can tell how somebody drives just by listening to their brakes.', 'Clean oil, tight belts—simple work if people did not wait till it smoked.'],
  barber: ['Sit in my chair twenty minutes and you leave looking like money.', 'A sharp line-up buys you respect before you even say hello.', 'I hear everything in this shop, and I repeat about ten percent of it.'],
  phones: ['Burners move faster than contract plans in this zip code.', 'Half my customers pay cash and never want a receipt.', 'Cracked screens keep the lights on.'],
  video: ['Nobody rewinds the tapes anymore. Zero manners left in this city.', 'Late fees add up faster than people think.', 'Action shelf is wiped clean every Friday night.'],
  streetwear: ['Limited drops sell out before the shutters finish rolling up.', 'Fresh kicks change how the whole block looks at you.', 'If it looks cheap on the hanger, nobody wears it twice.'],
  jewelry: ['Real stones catch the light from across the room.', 'Keep the cases locked and the buzzer under your thumb—rule one.', 'People buy gold when they want the street to know they arrived.'],
  chop: ['Four bolts, twenty minutes, and a car is just parts on a shelf.', 'I do not ask where the VIN went and you do not ask where the parts go.', 'Hydraulic lift is earning its keep this week.'],
  clicks: ['Racks run hot, power bill runs higher, clicks keep rolling in.', 'Swap the SIMs before the carriers notice the pattern.', 'Quiet room, humming fans, steady money.'],
  miner: ['Sounds like a jet engine in the back, heats the whole building for free.', 'Difficulty goes up, electric bill goes up—still beats hauling crates.', 'Keep the rigs cool or you are just smelting silicon.'],
  render: ['Clients want cinema frames by morning and never want to pay rush rates.', 'One blown drive sets a whole contract back two days.', 'Steady power and cold air—that is the whole business.'],
  gas: ['Pump three sticks if you do not jiggle the handle.', 'Night shift sees every kind of car this city has to offer.', 'Snacks make more margin than the fuel ever will.'],
  liquor: ['Top shelf looks pretty, bottom shelf pays the lease.', 'Weekends start on Thursday around here.', 'Glass behind the counter, eyes on the door.'],
  gym: ['Heavy bag takes a beating every evening. Keeps tempers off the street.', 'Everybody wants to look tough; few want to put in the rounds.', 'Chalk dust and sweat—smells like rent paid on time.'],
  tattoo: ['Walk-ins always want something huge until the needle buzzes.', 'Good ink costs money; cheap ink costs twice as much to cover.', 'Steady hands and clean tubes, nothing else matters.'],
  records: ['Original pressings never lose value if you keep them out of the sun.', 'Diggers will spend two hours in the crates for one B-side.', 'CDs are fine, but wax has warmth you cannot fake.'],
  arcade: ['Cabinets eat quarters all night and never ask for a raise.', 'Joystick on the fighter cabinet takes a beating every weekend.', 'Kids spend their lunch money, night crowd spends their tips.'],
  cycles: ['True the rims, grease the chain, and a bike will outlast a sedan.', 'Half the city rides bikes because parking is a racket.', 'Lock it with real steel or somebody walks off with it in ten seconds.'],
  checks: ['Two percent at the window, cash in your hand, no waiting on a bank.', 'Fridays the line goes out to the curb.', 'Keep the safe bolted and the glass thick.'],
};

const shop: Signal = m => {
  const b = shopOf(m); if (!b) return;
  if (b.faction === 0) return of(1, b.status === 'front' ? words('shop.yours.front') : words('shop.yours'));
  const out: Remark[] = [];
  if (b.faction > 0) out.push(...of(3, words('shop.taken', { gang: m.sim.factionName(b.faction as 1) })));
  if (b.closedUntil > m.sim.now()) out.push(...of(3, words('shop.smashed')));
  if (b.till < 150) out.push(...of(3, words('shop.broke')));
  if (b.protect) out.push(...of(2, words('shop.protected')));
  const short = m.sim.uses(b).find(i => (b.demand[i] ?? 0) > 0);
  if (short) out.push(...of(1, words('shop.short'), 'Wants supplies'));
  const lines = BIZ_BANTER[m.sim.kind(b)];
  if (lines?.length) out.push(...of(1, lines));
  return out;
};

const vermin: Signal = m => {
  if (!m.p) return; const lot = m.kind === 'crew' ? m.p.post : m.p.job === 'owner' ? m.p.lot : -1; if (lot < 0) return;
  const pests = pestsAt(m.sim, lot);
  if (pests) return of(3, pests.rats >= pests.bugs ? words('vermin.rats') : words('vermin.bugs'), 'Trouble');
  return dirtAt(m.sim, lot) > 0.6 && of(1, words('vermin.dirt'));
};

const crew: Signal = m => {
  if (m.kind !== 'crew' || !m.p) return; const x = memberOf(m.sim, m.p), out: Remark[] = [];
  if (x.jail > m.sim.now()) out.push(...of(3, words('crew.jail')));
  if (x.health < 60) out.push(...of(3, x.doctor ? words('crew.hurt.seen') : words('crew.hurt'), 'Hurt'));
  if (x.points > 0) out.push(...of(2, words('crew.learned')));
  return out;
};

const pressure: Signal = m => {
  const { sim } = m, out: Remark[] = [], raid = sim.state.raid;
  if (raid && (m.kind === 'crew' || shopOf(m)?.faction === 0)) out.push(...of(3, words('pressure.raid'), 'Warning'));
  if (stageOf(sim) >= 2 && m.kind === 'crew') out.push(...of(2, words('pressure.feds'), 'Heads up'));
  if (m.kind !== 'cop' && m.kind !== 'goon' && sim.state.hostility.some(h => h > 60)) out.push(...town(of(1, words('pressure.gangs'), 'Warning')));
  return out;
};

const street: Signal = m => (m.kind === 'goon' ? of(0, words('street.goon'))
  : m.kind === 'cop' ? of(0, words('street.cop'))
    : m.kind === 'owner' ? town(of(0, words('street.owner')))
      : m.kind === 'crew' ? of(0, words('street.crew')) : town(of(0, [...(m.p && rentalOf(m.sim, m.p.id) !== null ? [] : words('street.person.renter-skips')), ...words('street.person')])));

/** Whose corner this is, what has taken it over, and what has been closed off. */
const block: Signal = m => {
  const c = m.corner; if (c === undefined || m.kind === 'cop') return;
  const { sim } = m, out: Remark[] = [], held = sim.control(c), good = sceneOf(sim, c)?.good;
  if (held > 0 && m.kind !== 'goon') { const who = sim.factionName(held as 1); out.push(...town(of(1, words('block.held', { gang: who })))); if (sim.state.hostility[held] > 60) out.push(...town(of(3, words('block.held.asking', { gang: who }), 'Warning'))); }
  if (held === 0) out.push(...town(of(m.kind === 'crew' ? 1 : 2, m.kind === 'crew' ? words('block.yours.crew') : m.kind === 'goon' ? words('block.yours.goon') : words('block.yours'))));
  if (good) out.push(...town(of(1, /chip/.test(good) ? words('block.chips') : /vapes/.test(good) ? words('block.vapes') : /weed/.test(good) ? words('block.weed') : words('block.other'))));
  return out;
};

const laws: Signal = m => {
  const { sim } = m, legal = law(sim).legal;
  return legal.includes('weed') ? town(of(1, m.kind === 'cop' ? words('law.weed.cop') : words('law.weed'), 'News')) : null;
};

const doing: Signal = m => (m.doing ? of(2, words('doing', { task: m.doing })) : null);

const venue: Signal = m => (m.venue === 'club' ? of(3, words('venue.club')) : m.venue === 'tables' ? of(3, words('venue.tables')) : null);

const debts: Signal = m => {
  const d = m.p && debtorOf(m.sim, m.p); return d && d.debt > 0 && of(3, words('debts'), 'Owes you');
};

export const SIGNALS: Signal[] = [hello, remembered, temper, ties, energy, hour, look, heat, headline, shop, vermin, crew, pressure, block, laws, doing, venue, debts, street, ...CITY];

/** Everything they could say right now. */
export function remarks(m: Moment): Remark[] {
  const all = SIGNALS.flatMap(f => f(m) || []);
  // Somebody with a voice of their own keeps to it, unless something is wrong.
  return m.voice ? [...all.filter(r => r.hello || r.rank === 3), ...of(2, VOICES[m.voice]).map(r => ({ ...r, key: undefined }))] : all;
}

const one = <T>(list: T[], rnd: () => number) => list[Math.floor(rnd() * list.length)];
/** What a remark is remembered as. */
export const keyOf = (r: Remark) => r.key ?? r.text;
/**
 * The most pressing thing not yet said. Small talk gets a word in now and then ahead of the city's business. `before` is
 * what they have said on earlier days, oldest first: none of it comes up again until there is nothing else, and then the
 * oldest goes first.
 */
export function pick(list: Remark[], said: ReadonlySet<string>, rnd: () => number = Math.random, before: readonly string[] = []): Remark | undefined {
  const open = list.filter(r => !r.hello && !said.has(r.text) && !said.has(keyOf(r))); if (!open.length) return;
  const free = open.filter(r => !before.includes(keyOf(r)));
  if (!free.length) return open.reduce((a, r) => (before.indexOf(keyOf(r)) < before.indexOf(keyOf(a)) ? r : a));
  const top = Math.max(...free.map(r => r.rank)), floor = top > 1 ? top : rnd() < 0.5 ? 0 : top;
  return one(free.filter(r => r.rank === floor).length ? free.filter(r => r.rank === floor) : free.filter(r => r.rank === top), rnd);
}
/** The thing on their mind, written down as said. */
export function tell(m: Moment, said: ReadonlySet<string> = new Set(), rnd: () => number = Math.random, list: Remark[] = remarks(m)): Remark | undefined {
  const before = m.p ? recall(m.sim, m.p.id) : [], fresh = list.filter(r => !r.town || heard(m.sim, keyOf(r)) < 2);
  const r = pick(fresh.length ? fresh : list, said, rnd, before);
  if (r && m.p) remember(m.sim, m.p.id, keyOf(r));
  if (r?.town) passedOn(m.sim, keyOf(r));
  return r;
}
/** How a talk opens: a hello, then the one thing most on their mind. */
export function opening(m: Moment, rnd: () => number = Math.random): Remark[] {
  const list = remarks(m), before = m.p ? recall(m.sim, m.p.id) : [], all = list.filter(r => r.hello), hellos = all.filter(r => !before.includes(r.text));
  const first = all.length ? (hellos.length ? one(hellos, rnd) : all.reduce((a, r) => (before.indexOf(r.text) < before.indexOf(a.text) ? r : a))) : undefined;
  if (first && m.p) remember(m.sim, m.p.id, first.text);
  const next = tell(m, new Set(first ? [first.text] : []), rnd, list);
  return [first, next].filter((r): r is Remark => !!r);
}

/** What you say when you press something, in your own words where the button's own would sound like a form. */
const YOURS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Stop and talk|^Catch up|^Pass the time/i, () => 'Got a minute? How’s it going?'], [/^Slip them (\$[\d,]+)/i, m => `Here. ${m[1]}, for nothing in particular.`],
  [/^Come work for me/i, () => 'I could use somebody like you. Want a job?'], [/^Buy them a coffee/i, () => 'Coffee’s on me.'], [/^Buy them a drink/i, () => 'Let me get you a drink.'],
  [/^Offer them some (.+)/i, m => `You interested in some ${m[1]}?`], [/^Crate of (\d+ .+)/i, m => `Let me get a crate of ${m[1]}.`], [/^Make a contribution/i, () => 'For the policemen’s ball.'],
  [/^Let them go/i, () => 'It’s not working out. I’m letting you go.'], [/^Are you talking to/i, () => 'Look at me. Are you talking to the agents?'],
  [/^Empty the register/i, () => 'Open the register. All of it.'], [/^Make this place my front/i, () => 'How would you like a silent partner?'], [/^Buy the business/i, () => 'What would you take for the whole place?'],
  [/^Lend (\$[\d,]+)/i, m => `Take ${m[1]}. Pay me when you can.`], [/^Ask for work/i, () => 'Got anything that needs doing?'], [/^Offer them some money/i, () => 'Maybe we can work something out.'],
  [/^Deposit/i, () => 'I’d like to make a deposit.'], [/^Withdraw/i, () => 'I need to take some out.'], [/^Night off/i, () => 'Take the night off.'], [/^Send a?\s?doctor/i, () => 'I’m sending a doctor over.'],
  [/^Pay bail/i, () => 'I’m posting your bail.'], [/^Pay (\+?\d+%)/i, m => `Call it a raise: ${m[1]}.`],
];
export function yours(label: string): string {
  const plain = label.replace(/\s*·.*$/, '').trim();
  for (const [re, say] of YOURS) { const m = plain.match(re); if (m) return say(m); }
  return /[.?!]$/.test(plain) ? plain : `${plain}.`;
}
