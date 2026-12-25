/**
 * The three stories of Grow house, one for each length. They share a start and nothing else: The Debt, New Blood and War
 * For The City.
 */
import { dist2 } from '../../core/rng';
import { money } from '../../core/money';
import { lotPoint } from '../../world/city';
import { GANGS, type Gang } from '../data';
import { pressFile } from '../feds';
import type { Length } from '../lengths';
import type { Beat, Plot } from '../plot';
import { backed } from '../rise';
import { bossOf, low, outfitOf, person, posts, shopsOf, the } from '../rivals';
import type { Sim } from '../sim';
import { cousin } from '../story';
import { aftermath, warNow } from '../war';

const stat = (sim: Sim, k: string) => sim.state.stats[k] ?? 0, run = (sim: Sim) => sim.state.x.scenario;
const sold = (n: number) => (sim: Sim) => stat(sim, 'weedCash') >= n;
/** Goals reached so far, see lengths.ts. */
const reached = (n: number) => (sim: Sim) => (run(sim).done ?? 0) >= n;
const since = (sim: Sim, id: string, days: number) => { const at = run(sim).told?.[id]; return at !== undefined && sim.state.day - at >= days; };
/** The cousin's name, kept from the start, since the bar may change hands. */
const kin = (sim: Sim) => run(sim).kin ?? cousin(sim)?.first ?? 'your cousin';
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// ---------- The Debt ----------
const DEBT: Plot = {
  title: 'The Debt', blurb: 'Your cousin owes a loan shark $5,000, and the bar is what they will take. You have one planter and you know how to use it.',
  beats: [
    { id: 'open', from: sim => `${kin(sim)}, from the bar`, text: '"I\'m in it deep. I borrowed five grand off Sal Dorsey to keep the doors open, and Sal wants it back. If I don\'t have it, Sal takes the bar. You grow. I\'ll buy what I can. Please."' },
    { id: 'visit', when: sold(1200), from: sim => `${kin(sim)}, from the bar`, text: '"One of Sal\'s people came in and sat at the end of the bar all night. Didn\'t order a thing. Kept looking at the register. How are we doing?"' },
    { id: 'shark', when: sold(2600), from: 'Sal Dorsey', text: '"You\'re the one with the plants. Don\'t look surprised, people talk. Halfway, I hear. I like halfway. I\'d like the bar better."' },
    { id: 'close', when: sold(4000), from: sim => `${kin(sim)}, from the bar`, text: '"We\'re nearly there. I can smell it. Well, I can smell you. Don\'t get caught now."' },
  ],
  closing: sim => [`What the weed brought in covers Sal. ${kin(sim)} counts it twice on the bar, and Sal leaves without a drink.`, `The bar stays in the family. "Your money's no good here," ${kin(sim)} says, and means it for about a week.`],
};

// ---------- New Blood ----------
/** The gang whose shop is nearest home, which the city took away overnight. */
function lockUp(sim: Sim) {
  const home = lotPoint(sim.city.lots[sim.city.home], 0), gap = (lot: number) => { const p = lotPoint(sim.city.lots[lot], 0); return dist2(p.x, p.z, home.x, home.z); };
  const near = GANGS.filter(g => !outfitOf(sim, g).gone).flatMap(g => shopsOf(sim, g).filter(b => b.lot < 1000).map(b => ({ g, d: gap(b.lot) }))).sort((a, b) => a.d - b.d)[0];
  if (!near) return;
  const o = outfitOf(sim, near.g);
  for (const b of shopsOf(sim, near.g)) { b.faction = -1; b.status = 'free'; b.protect = false; }
  for (const s of sim.state.influence) s[near.g] = 0;
  for (const m of o.members) person(sim, m).job = 'gone';
  o.members = []; o.gone = 1; o.looted = true; o.treaties = []; o.wants = null; o.war = 0; posts(sim, o);
  run(sim).locked = near.g;
}
const locked = (sim: Sim) => { const g = run(sim).locked as Gang | undefined; return g ? low(sim, g) : 'the old gang'; };
const NEW_BLOOD: Plot = {
  title: 'New Blood', blurb: 'The gang that ran your neighborhood was locked up overnight. Everybody wants what they left, and nobody has heard of you yet.',
  setup: lockUp,
  beats: [
    { id: 'open', from: 'The morning news', text: sim => `Police and federal agents took ${locked(sim)} in one night, every one of them. Their shops opened this morning with nobody to pay. Somebody will move in. It might as well be you.` },
    { id: 'word', when: reached(1), from: sim => `${kin(sim)}, from the bar`, text: '"People are asking who you are. That empty ground won\'t stay empty. You need people on a corner. Find a crew that\'s hungry, and feed them."' },
    { id: 'backed', when: sim => backed(sim).some(q => !q.c.hustle), from: 'A voice you don\'t know', text: '"So you\'re the new blood. We had our eye on those blocks. Keep your little friends polite."' },
    { id: 'name', when: sim => backed(sim).some(q => !q.c.hustle && q.r.stage >= 1), from: sim => `${kin(sim)}, from the bar`, text: '"They\'ve got a name now, your people. Heard it twice today. Once from a cop."' },
  ],
  closing: sim => [`Where ${locked(sim)} stood, your people stand. The shopkeepers have learned the new name without being told twice.`, 'Nobody calls you new anymore.'],
};

// ---------- War For The City ----------
const LEAD = 'Agent Mercer', ROGUE = 'Agent Kroll';
export const AGENT = { name: ROGUE, /** How often Kroll takes a share, how much of the cash on you, and the most. */ every: 3, share: 0.1, most: 400, /** Where the file goes when Kroll is put down. */ file: 15 };
const target = (sim: Sim) => run(sim).target as Gang | undefined;
const mark = (sim: Sim) => { const g = target(sim), b = g ? bossOf(outfitOf(sim, g)) : undefined; return b ? sim.name(person(sim, b)) : 'their boss'; };
const theirs = (sim: Sim) => { const g = target(sim); return g ? low(sim, g) : 'the biggest gang in town'; };
/** The strongest gang there is, which the agents want replaced. */
function aim(sim: Sim) {
  const size = (g: Gang) => shopsOf(sim, g).length + outfitOf(sim, g).members.length;
  run(sim).target = GANGS.filter(g => !outfitOf(sim, g).gone).sort((a, b) => size(b) - size(a))[0];
}
/** The cousin is found, and somebody else takes over the bar, which goes on buying. */
function death(sim: Sim) {
  const p = cousin(sim); if (!p) return;
  run(sim).kin = p.first; sim.report(`${sim.name(p)} was found dead behind ${sim.lotName(p.lot)}`);
  p.first = 'Dolores'; p.last = 'Vance'; p.look += 7919; p.memory = []; p.met = true; p.rel = sim.trustFor('deal', p) + 2;
}
/** Kroll does their drinking somewhere. */
function hideout(sim: Sim) {
  const home = lotPoint(sim.city.lots[sim.city.home], 0), far = (lot: number) => { const p = lotPoint(sim.city.lots[lot], 0); return dist2(p.x, p.z, home.x, home.z); };
  const bar = sim.state.biz.filter(b => b.lot < 1000 && b.lot !== sim.city.home && b.faction === -1 && ['bar', 'diner'].includes(sim.kind(b)) && b.owner !== cousin(sim)?.id).sort((a, b) => far(b.lot) - far(a.lot))[0] ?? sim.state.biz.find(b => b.lot < 1000 && b.lot !== sim.city.home);
  if (bar) run(sim).agent = { lot: bar.lot, down: 0 };
}
/** The target goes on the other side, whatever they had promised. */
function mustFight(sim: Sim) {
  const w = warNow(sim), g = target(sim); if (!w || !g || outfitOf(sim, g).gone) return;
  w.sides[g] = 'against'; w.target = g;
}
const WAR_BEATS: Beat[] = [
  { id: 'open', from: sim => `${kin(sim)}, from the bar`, text: '"Good, you\'re growing. Sell me what you like, I\'ll pay fair. Just do me one thing. If anybody comes around asking about me, you don\'t know a thing."' },
  { id: 'strange', when: sim => sold(1500)(sim) || since(sim, 'open', 3), from: sim => `${kin(sim)}, late at night`, text: '"If something happens to me, look under the till. No. Forget it. I\'ve had too much. Forget I called."' },
  { id: 'dead', when: sim => reached(1)(sim) || since(sim, 'strange', 3), from: 'The morning news', text: sim => `${kin(sim)} was found behind the bar this morning. The police are calling it a robbery. Nothing was taken from the register.`, then: death },
  { id: 'deal', when: sim => since(sim, 'dead', 1), from: `${LEAD}, federal`, text: sim => `"Your cousin was telling us things for a year. Now you will. We want ${mark(sim)} finished and ${theirs(sim)} with them, and we want somebody we own standing where they stood. The others are collateral. Say no and we take your plants, your money and you. This is Agent Kroll. Kroll will look after you."`, then: sim => { run(sim).leash = sim.state.day; } },
  { id: 'note', when: sim => since(sim, 'deal', 1), from: 'Under the till', text: sim => `Dolores, who runs the bar now, found a note in ${kin(sim)}'s hand: "Kroll takes a cut. Kroll is not on anybody's books. Mercer doesn't know. Don't trust Kroll."` },
  { id: 'muscle', when: sim => reached(1)(sim) && since(sim, 'deal', 1), from: LEAD, text: '"You can\'t take a city by yourself. Find a corner crew and make something of them. Guns are your problem. I never heard of them."' },
  { id: 'war', when: sim => !!warNow(sim), from: LEAD, text: sim => `"It's started. Good. ${cap(mark(sim))} is the one that matters. Don't let them talk you into a truce."`, then: mustFight },
  { id: 'kroll', when: sim => { const w = warNow(sim); return !!w && sim.state.day - w.since >= 1; }, from: 'A number you don\'t know', text: sim => { const a = run(sim).agent; return `"Kroll drinks at ${a ? sim.lotName(a.lot) : 'a bar across town'} while your war is on, with two friends and no badge. Nobody would look very hard for who did it. That's all I'm saying."`; } },
];
// Where Kroll drinks is settled before the call that says so.
const kroll = WAR_BEATS.find(b => b.id === 'kroll')!, when = kroll.when!;
kroll.when = sim => { if (!when(sim)) return false; if (!run(sim).agent) hideout(sim); return !!run(sim).agent; };
const CITY: Plot = {
  title: 'War For The City', blurb: 'Your cousin has been talking to federal agents, and it gets them killed. The agents put you in their place: take over the city and bring down the boss they want, while they hold your leash.',
  setup: aim,
  beats: WAR_BEATS,
  closing: sim => {
    const a = aftermath(sim), gone = run(sim).agent?.down, down = run(sim).lost;
    if (down || a?.outcome === 'lost') return [`${LEAD} doesn't return your calls. ${cap(mark(sim))} is still standing, and knows who sent you.`, gone ? 'At least Kroll will not be taking another cent.' : 'Kroll still knows where you live.'];
    return [
      a?.outcome === 'settled' ? `You forced a peace. ${cap(mark(sim))} is still breathing, and ${LEAD} says that was not the deal.` : `${cap(the(sim, target(sim) ?? 1))} are finished as a power, and you stand where ${mark(sim)} stood, just as ${LEAD} ordered.`,
      gone ? 'Kroll is gone, and the leash with them. Somebody at the federal building is asking who did it.' : `Kroll is still alive, and still wants a share. Every ${AGENT.every} days, for as long as you have something to take.`,
      `That leaves you at the top of their list. ${kin(sim)} could have told you how this goes.`,
    ];
  },
};

export const GROW_HOUSE: Record<Length, Plot> = { quick: DEBT, medium: NEW_BLOOD, full: CITY };

/** Kroll takes a share every few days, until somebody stops them. */
export function leash(sim: Sim) {
  const r = run(sim); if (r.leash === undefined || r.agent?.down || sim.state.day - r.leash < AGENT.every) return;
  r.leash = sim.state.day;
  const n = Math.min(AGENT.most, Math.floor((sim.state.dirty * AGENT.share) / 5) * 5); if (n < 5) return;
  sim.state.dirty -= n; sim.say(`${ROGUE} sent somebody for their share: ${money(n)}`, 'bad');
}
/** Kroll is down. Their share stops, and the file grows. */
export function krollDown(sim: Sim) {
  const a = run(sim).agent; if (!a || a.down) return;
  a.down = sim.state.day; delete run(sim).leash;
  pressFile(sim, Math.min(100, sim.state.x.feds.file + AGENT.file), 'A federal agent, put down in a bar fight nobody saw');
  sim.say(`${ROGUE} is down. Nobody will be coming for a share, but the agents will want to know who did it`, 'good');
}
