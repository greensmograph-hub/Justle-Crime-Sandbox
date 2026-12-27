import { memberOf } from './crew';
import { stageOf } from './feds';
import { standsOut } from './flash';
import { dirtAt } from './dirt';
import { pestsAt } from './pests';
import { quirksOf, type Quirk } from './persona';
import { energyOf, neatness } from './wellbeing';
import type { Biz, Person, Sim } from './sim';

/**
 * What people have to say. Every signal looks at what the game knows about one moment and offers lines for it, and the
 * most pressing ones get said: first what is happening to them, then what is about you, then the city, then small talk.
 * A feature adds its own by pushing to SIGNALS. Nothing here changes the game. Everybody speaking is an adult.
 */
export type Kind = 'street' | 'owner' | 'crew' | 'goon' | 'cop' | 'other';
export interface Moment {
  sim: Sim; p: Person | null; kind: Kind; district: number;
  /** What the player looks like to them just now. */ wanted?: boolean; armed?: boolean; dirty?: boolean; carrying?: boolean;
}
/** 3 happening to them, 2 about you, 1 the city, 0 small talk. A tag marks talk worth catching. */
export interface Remark { text: string; rank: 0 | 1 | 2 | 3; tag?: string; /** A hello, said only when the talk opens. */ hello?: boolean }
export type Signal = (m: Moment) => Remark | Remark[] | null | undefined | false;

type Rank = Remark['rank'];
const of = (rank: Rank, texts: string[], tag?: string): Remark[] => texts.map(text => ({ text, rank, tag }));
const hi = (rank: Rank, texts: string[]): Remark[] => texts.map(text => ({ text, rank, hello: true }));
const shopOf = (m: Moment): Biz | null => (m.p && m.p.job === 'owner' ? m.sim.bizAt(m.p.lot) ?? null : null);
const known = (m: Moment) => !!m.p && (m.p.met || m.p.rel !== 0);

/** How they greet you, by how they feel about you. */
const hello: Signal = m => {
  const { p, kind } = m, r = p?.rel ?? 0;
  if (kind === 'cop') return hi(0, ['Something I can help you with?', 'Make it quick.', 'You lost, pal?']);
  if (kind === 'goon') return hi(0, r >= 8 ? ['Look who it is. What do you need?', 'You’re all right. Talk.'] : ['Do I know you?', 'You’re on the wrong block to be chatting.', 'Say your piece.']);
  if (kind === 'crew') return hi(0, r >= 15 ? ['Hey, boss. Good timing.', 'Boss. What are we doing?'] : ['Yeah, boss?', 'You need me?', 'What’s up?']);
  if (r <= -25) return hi(2, ['You’ve got some nerve.', 'Not you. Anybody but you.', 'Say it from over there.']);
  if (r <= -8) return hi(2, ['What do you want now?', 'I’m watching my pockets.', 'Make it fast.']);
  if (kind === 'owner') return hi(0, r >= 30 ? ['There’s my favorite! Come on in.', 'For you, the door’s never shut.'] : r >= 8 ? ['Good to see you again.', 'Back already? What’ll it be?'] : ['What can I get you?', 'Help you find something?', 'Looking or buying?']);
  if (r >= 30) return hi(0, ['Family! Get over here.', 'You know I’d do anything for you, right?']);
  if (r >= 8) return hi(0, ['Hey, you. What’s good?', 'There you are. I was just thinking about you.']);
  return hi(0, known(m) ? ['Oh. It’s you again.', 'Hey. What’s up?'] : ['Do I know you?', 'Yeah?', 'If you’re selling religion, I’m full up.']);
};

/** The last strong thing they remember about you. */
const remembered: Signal = m => {
  const mem = m.p?.memory.find(q => Math.abs(q.delta) >= 4 && m.sim.state.day - q.day <= 6); if (!mem) return;
  const what = mem.text.charAt(0).toLowerCase() + mem.text.slice(1).replace(/\.$/, '');
  return of(2, mem.delta > 0 ? [`I haven’t forgotten: ${what}. That meant something.`] : [`Don’t think I forgot: ${what}.`]);
};

const TEMPER: Record<Quirk, string[]> = {
  greedy: ['Talk’s free. Barely.', 'Everything’s got a price, sweetheart.'], generous: ['You eaten? You look like you haven’t eaten.', 'Whatever I’ve got, we’ll work it out.'],
  brave: ['Nobody on this block scares me.', 'Somebody’s got to say it to their faces.'], timid: ['Not so loud, okay?', 'I don’t want any trouble.'],
  hothead: ['Don’t start with me today.', 'Some guy just cut me in line. I almost lost it.'], calm: ['No rush. It’ll keep.', 'Breathe. Most things sort themselves out.'],
  crooked: ['If it fell off a truck, I didn’t see which truck.', 'Cash is quieter than checks.'], upright: ['I pay my taxes and I sleep fine.', 'Keep it clean around me.'],
  discreet: ['I didn’t see anything. I never do.', 'What’s said here stays here.'], loudmouth: ['Stop me if you’ve heard this one. You haven’t.', 'You will not believe what I just heard.'],
  loyal: ['I stick by my people.', 'You do right by me, I don’t forget it.'], grudge: ['Some people still owe me an apology from ’94.', 'I remember everything. Everything.'],
  grafter: ['No rest. Bills don’t.', 'I’ve done more before noon than most do all week.'], idler: ['I’d help, but I’m on a break.', 'Tomorrow’s a fine day for that.'],
};
const temper: Signal = m => (m.p ? quirksOf(m.p).flatMap(q => of(0, TEMPER[q])) : null);

const ties: Signal = m => {
  const l = m.p?.links.find(q => m.sim.state.people[q.id]?.met && Math.abs(m.sim.state.people[q.id].rel) >= 8); if (!l) return;
  const q = m.sim.state.people[l.id], name = q.first, how = q.family === m.p!.family ? 'My family' : l.good ? 'Word from a friend' : 'Word is';
  return of(2, q.rel > 0 && l.good ? [`${how}: ${name} says you treat people right.`] : q.rel < 0 && l.good ? [`${name} told me what you did. I’m keeping my eye on you.`] : q.rel < 0 ? [`You and ${name} don’t get along? That makes two of us.`] : []);
};

const energy: Signal = m => {
  if (!m.p) return; const e = energyOf(m.sim, m.p);
  return e < 30 ? of(3, ['I’ve been up way too long. Talk before I fall over.', 'I need my bed.', 'My eyes are closing on their own.']) : e < 50 ? of(1, ['I could use a coffee.', 'My feet are killing me.']) : e > 92 && of(0, ['Slept like a log. Feels illegal.']);
};

const hour: Signal = m => {
  const h = m.sim.state.hour, owner = m.kind === 'owner';
  if (h < 5 || h >= 23) return of(1, owner ? ['I should’ve locked up an hour ago.', 'Late one. You and the roaches.'] : ['Little late to be out, isn’t it?', 'Nothing good happens at this hour.']);
  if (h < 10) return of(0, owner ? ['First customer. Don’t make me open the register twice.', 'Coffee’s still brewing.'] : ['Too early for this.', 'Morning. Allegedly.']);
  return h >= 17 && h < 23 && of(0, owner ? ['Almost closing time. Almost.', 'Evening rush did me in.'] : ['Finally off my feet for the night.', 'Good night for it.']);
};

const look: Signal = m => {
  const out: Remark[] = [];
  if (m.wanted) out.push(...of(3, m.kind === 'cop' ? ['Hold it. I’ve heard your description on the radio.'] : ['There’s sirens looking for you. Not here. Please.', 'You bring cops to my door, I never saw you.'], 'Heads up'));
  if (m.armed) out.push(...of(2, m.kind === 'goon' ? ['You came heavy. Bad idea on this block.'] : m.kind === 'crew' ? ['Expecting company, boss?'] : ['Put that away before somebody calls it in.', 'Whoa. Is that thing loaded?']));
  if (m.dirty) out.push(...of(2, ['You smell like you slept in a dumpster.', 'Wash that shirt. I’m begging.']));
  if (m.carrying) out.push(...of(1, ['What’s in the box?', 'That looks heavy. Don’t tell me what it is.']));
  if (standsOut(m.sim, m.district) > 0) out.push(...of(2, ['Dressed like that around here? Somebody’s going to notice.', 'Look at you, shining. Watch your back walking home.']));
  if (m.p && neatness(m.sim, m.p).clean < 0.6) out.push(...of(0, ['Don’t mind the clothes. Laundry day keeps moving.']));
  return out;
};

const heat: Signal = m => {
  const n = m.sim.state.heat[m.district] ?? 0, paid = (m.sim.state.bribedUntil[m.district] ?? 0) > m.sim.now();
  if (m.kind === 'cop') return paid ? of(2, ['We’re square. I don’t see a thing.']) : n > 40 ? of(3, ['This block’s hot and the captain wants a collar.'], 'Warning') : of(0, ['Quiet shift. Keep it that way.']);
  return n > 60 ? of(3, ['Cops on every corner today. Watch what you’re holding.', 'They’re pulling people over for nothing out there.'], 'Warning') : n > 35 && of(1, ['Same patrol car’s been around three times.', 'Police are sniffing around.'], 'Heads up');
};

/** The morning's headlines, as somebody would pass them on. */
const headline: Signal = m => {
  const t = m.sim.state.news[0]; if (!t || m.kind === 'cop') return;
  const text = t.replace(/^Day \d+:\s*/, '').replace(/\.$/, '');
  return of(1, [`You catch the news? ${text}.`, `Channel 9 says: ${text}.`], 'News');
};

const shop: Signal = m => {
  const b = shopOf(m); if (!b) return;
  if (b.faction === 0) return of(1, b.status === 'front' ? ['Envelope’s behind the register whenever you want it.', 'We’re doing fine, boss. Looks real from the street.'] : ['Your place is running fine, boss.']);
  const out: Remark[] = [];
  if (b.faction > 0) out.push(...of(3, [`I answer to the ${m.sim.factionName(b.faction as 1)} now. Watch what you say in here.`]));
  if (b.closedUntil > m.sim.now()) out.push(...of(3, ['Look at this place. I’m still sweeping up glass.', 'Don’t ask. We’re barely open.']));
  if (b.till < 150) out.push(...of(3, ['Register’s empty and rent’s due.', 'One more slow week and I’m done.']));
  if (b.protect) out.push(...of(2, ['I’ve got your envelope. Same as always.', 'Paid up, aren’t we?']));
  const short = m.sim.uses(b).find(i => (b.demand[i] ?? 0) > 0);
  if (short) out.push(...of(1, ['I’m running low back there. Know anybody who delivers?'], 'Wants supplies'));
  return out;
};

const vermin: Signal = m => {
  if (!m.p) return; const lot = m.kind === 'crew' ? m.p.post : m.p.job === 'owner' ? m.p.lot : -1; if (lot < 0) return;
  const pests = pestsAt(m.sim, lot);
  if (pests) return of(3, pests.rats >= pests.bugs ? ['Something with a tail just ran over my shoe.', 'We’ve got rats. Big ones.'] : ['The roaches pay more rent than I do.', 'Bugs everywhere. I’m itching just talking about it.'], 'Trouble');
  return dirtAt(m.sim, lot) > 0.6 && of(1, ['This floor’s sticking to my shoes.', 'Somebody has got to clean this place.']);
};

const crew: Signal = m => {
  if (m.kind !== 'crew' || !m.p) return; const x = memberOf(m.sim, m.p), out: Remark[] = [];
  if (x.jail > m.sim.now()) out.push(...of(3, ['Get me out of here, boss. The food’s a crime.', 'I didn’t say a word. Not one.']));
  if (x.health < 60) out.push(...of(3, x.doctor ? ['Doc says rest. I say I’m bored.', 'Still sore, but the doc’s got me.'] : ['I’m hurt, boss. It’s not nothing.', 'I need a doctor, not a pep talk.'], 'Hurt'));
  if (x.points > 0) out.push(...of(2, ['I’ve been learning some things. Got a minute to talk about it?']));
  out.push(...of(0, ['Same old. Keeping busy.', 'Nothing you need to worry about.', 'Work’s work.']));
  return out;
};

const pressure: Signal = m => {
  const { sim } = m, out: Remark[] = [], raid = sim.state.raid;
  if (raid && (m.kind === 'crew' || shopOf(m)?.faction === 0)) out.push(...of(3, ['Somebody’s coming for us. I can feel it.', 'Heard there’s a car full of guys headed our way.'], 'Warning'));
  if (stageOf(sim) >= 2 && m.kind === 'crew') out.push(...of(2, ['Two suits in a gray sedan. Third day running.'], 'Heads up'));
  if (m.kind !== 'cop' && sim.state.hostility.some(h => h > 60)) out.push(...of(1, ['Stay off the gang corners. People are talking about you.', 'There’s guys asking where you sleep.'], 'Warning'));
  return out;
};

const street: Signal = m => (m.kind === 'goon' ? of(0, ['This is our corner.', 'Long night.', 'Boss wants it quiet.'])
  : m.kind === 'cop' ? of(0, ['Ten more hours of this.', 'Somebody’s always double parked.'])
    : m.kind === 'owner' ? of(0, ['Slow one today.', 'Exact change helps.', 'Delivery guy was late again.', 'Who keeps leaving fingerprints on the glass?'])
      : m.kind === 'crew' ? null : of(0, ['Rent went up again.', 'You see the game last night?', 'That bus is never on time.', 'This block has changed.', 'Payday can’t come soon enough.', 'Lotto’s up to nine million. I’m feeling it.']));

export const SIGNALS: Signal[] = [hello, remembered, temper, ties, energy, hour, look, heat, headline, shop, vermin, crew, pressure, street];

/** Everything they could say right now. */
export const remarks = (m: Moment): Remark[] => SIGNALS.flatMap(f => f(m) || []);

const one = <T>(list: T[], rnd: () => number) => list[Math.floor(rnd() * list.length)];
/** The most pressing thing not yet said. Small talk gets a word in now and then ahead of the city's business. */
export function pick(list: Remark[], said: ReadonlySet<string>, rnd: () => number = Math.random): Remark | undefined {
  const free = list.filter(r => !r.hello && !said.has(r.text)); if (!free.length) return;
  const top = Math.max(...free.map(r => r.rank)), floor = top > 1 ? top : rnd() < 0.5 ? 0 : top;
  return one(free.filter(r => r.rank === floor).length ? free.filter(r => r.rank === floor) : free.filter(r => r.rank === top), rnd);
}
/** How a talk opens: a hello, then the one thing most on their mind. */
export function opening(m: Moment, rnd: () => number = Math.random): Remark[] {
  const list = remarks(m), hellos = list.filter(r => r.hello), first = hellos.length ? one(hellos, rnd) : undefined;
  const next = pick(list, new Set(first ? [first.text] : []), rnd);
  return [first, next].filter((r): r is Remark => !!r);
}

/** What they say when there is nothing in particular to answer with. */
export function reply(m: Moment, ok: boolean, rnd: () => number = Math.random): string {
  const warm = (m.p?.rel ?? 0) >= 8, cold = (m.p?.rel ?? 0) <= -8;
  if (m.kind === 'crew') return one(ok ? ['You got it, boss.', 'On it.', 'Sure thing.', 'Consider it done.'] : ['Can’t do that one, boss.', 'No can do.', 'Not right now.'], rnd);
  return one(ok ? (cold ? ['Fine.', 'Whatever you say.'] : warm ? ['For you? Sure.', 'Anytime.', 'Now you’re talking.'] : ['All right.', 'Done.', 'Okay, then.']) : (cold ? ['No. And don’t ask again.', 'Not a chance.'] : warm ? ['I wish I could. Not today.', 'Can’t, and I hate saying it.'] : ['No can do.', 'Not happening.', 'I don’t think so.']), rnd);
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
