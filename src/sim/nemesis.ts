import { money } from '../core/money';
import { Rng, clamp } from '../core/rng';
import { WEAPONS } from './arms';
import { GANGS, NEMESIS, type Gang, type Item } from './data';
import type { Feature } from './features';
import { atPeace, borders, bossOf, die, memberBy, outfitOf, person, type CornerCrew, type Member, type Outfit } from './rivals';
import type { Person, Result, Sim } from './sim';
import { lotOf } from '../world/city';
import { flipQuote } from './gangflavor';
import { revealGangOps } from './gangops';
import { knownGang, seeGang } from './unlocks';

/**
 * The people in rival gangs. Everybody has a job in the gang, something they are good at and a weak spot. Taking somebody
 * out costs the gang what they did for it. Some live through it and come back with a scar and a grudge, and whoever puts the
 * player down makes a name for themselves. What the player has found out about each of them is kept here too, for the
 * corkboard. src/sim/rivals.ts has the gangs themselves, and src/game/nemesis.ts the street.
 */
export type Job = 'right' | 'enforcer' | 'operator' | 'runner' | 'manager' | 'hirer' | 'money' | 'armorer';
/** What each of them does, in the order the jobs are filled, and what the gang is short of while nobody has it. */
export const JOBS: Record<Job, { label: string; note: string; lost: string }> = {
  right: { label: 'Right hand', note: 'Takes over if the boss dies or gets locked up, and leads the war that follows', lost: 'If the boss goes down now, nobody is ready to avenge them' },
  enforcer: { label: 'Enforcer', note: 'Leads their ambushes and raids', lost: 'Ambushes are smaller, and raids fewer' },
  operator: { label: 'Operator', note: 'Runs their grow rooms, stills, and workbenches', lost: 'Active production batches stalled out' },
  runner: { label: 'Runner', note: 'Moves finished stock from production to their shops and corners', lost: 'Their shops and corners are running dry of stock' },
  manager: { label: 'Manager', note: 'Oversees their production chains and supply efficiency', lost: 'Their production output dropped in half' },
  hirer: { label: 'Recruiter', note: 'Finds the gang new people', lost: 'The gang hires far more slowly' },
  money: { label: 'Money man', note: 'Carries a lot of cash, and knows where the rest is', lost: 'A quarter of their savings went missing' },
  armorer: { label: 'Armorer', note: 'Gets guns for new people', lost: 'New people come without guns' },
};
const JOB_KEYS = Object.keys(JOBS) as Job[];

/** Production rackets a rival gang can set up and run autonomously. */
export type Racket = 'weed' | 'moonshine' | 'counterfeit' | 'phones' | 'bills' | 'brick' | 'sparkle';
export const RACKETS: Record<Racket, { label: string; item: Item; setupCost: number; units: number; value: number; hard?: boolean }> = {
  weed: { label: 'Weed grow', item: 'weed', setupCost: 350, units: 8, value: 26 },
  moonshine: { label: 'Moonshine still', item: 'hooch', setupCost: 420, units: 7, value: 32 },
  counterfeit: { label: 'Counterfeit clothes', item: 'knockoffs', setupCost: 500, units: 6, value: 42 },
  phones: { label: 'Burner phones', item: 'burners', setupCost: 560, units: 5, value: 52 },
  bills: { label: 'Printed bills', item: 'sheets', setupCost: 700, units: 4, value: 78 },
  brick: { label: 'Brick cutting', item: 'brick', setupCost: 650, units: 4, value: 95, hard: true },
  sparkle: { label: 'Sparkle lab', item: 'sparkle', setupCost: 780, units: 4, value: 110, hard: true },
};

/** Boss & Underboss principles: what rackets a leader will run and what lines they refuse to cross. */
export type Principle = 'oldschool' | 'hustler' | 'whitecollar' | 'neighborhood';
export const PRINCIPLES: Record<Principle, { label: string; motto: string; allows: Racket[]; forbids: string; note: string }> = {
  oldschool: {
    label: 'Old-school',
    motto: 'No hard stuff',
    allows: ['weed', 'moonshine', 'counterfeit'],
    forbids: 'Refuses Brick and Sparkle',
    note: 'Sticks to weed, moonshine, and knockoffs; hates anyone flooding their turf with hard drugs.',
  },
  hustler: {
    label: 'Money talks',
    motto: 'No limits',
    allows: ['brick', 'sparkle', 'weed'],
    forbids: 'No lines they won\'t cross',
    note: 'Pushes high-margin Brick and Sparkle aggressively, even if it brings the Feds.',
  },
  whitecollar: {
    label: 'Clean fronts',
    motto: 'Keep it quiet',
    allows: ['counterfeit', 'phones', 'bills'],
    forbids: 'Avoids street drug corners',
    note: 'Runs counterfeits, burner phones, and fake bills through quiet storefronts to stay off the radar.',
  },
  neighborhood: {
    label: 'Keep the block',
    motto: 'Protect the ward',
    allows: ['weed', 'moonshine', 'counterfeit'],
    forbids: 'Won\'t wreck home-ward shops or push Brick',
    note: 'Lives off weed, hooch, and protection while keeping their own neighborhood intact.',
  },
};
export const PRINCIPLE_KEYS = Object.keys(PRINCIPLES) as Principle[];
export type Strong = 'tough' | 'quick' | 'deadeye' | 'guarded';
export const STRONG: Record<Strong, { label: string; note: string }> = {
  tough: { label: 'Tough', note: 'Takes a lot more to put down' }, quick: { label: 'Fast', note: 'Runs you down' },
  deadeye: { label: 'Good shot', note: 'Hits more often' }, guarded: { label: 'Never alone', note: 'Always has somebody at their side' },
};
export type Weak = 'coward' | 'knee' | 'drinker' | 'greedy';
export const WEAK: Record<Weak, { label: string; note: string }> = {
  coward: { label: 'Coward', note: 'Runs once they are hurt' }, knee: { label: 'Bad knee', note: 'Slow on their feet' },
  drinker: { label: 'Drinks', note: 'Shaky and easy to put down after 6 PM' }, greedy: { label: 'Can be bought', note: 'Talks about the others for money' },
};
export type Fact = 'name' | 'job' | 'post' | 'gun' | 'strong' | 'weak' | 'code';
export const FACTS: Fact[] = ['name', 'job', 'post', 'gun', 'strong', 'weak'];
const factsFor = (sim: Sim, f: File): Fact[] => (isBoss(sim, f) || f.job === 'right' ? [...FACTS, 'code'] : FACTS);
export interface File {
  who: number; gang: Gang; job: Job | null; /** 1 to 5. Harder to beat with each. */ level: number; strong: Strong; weak: Weak;
  /** Personal code of conduct (governs gang rackets when Boss or Right Hand). */ principle?: Principle;
  /** Informant status: feeding the police/Feds or feeding the player live intel. */ snitch?: 'cops' | 'player' | null;
  /** The player knows this person exists, and what else they know. */ seen: boolean; know: Fact[];
  /** Times they lived through it, and times they put the player down. */ scars: number; wins: number; /** 0 to 100. They come looking for the player when it is high. */ grudge: number;
  /** In hospital. */ hurt: boolean; /** What people call them since. */ alias: string; /** The day they died, or 0. */ dead: number; /** What happened between them and the player, newest first. */ past: string[];
}
export interface Nemesis {
  files: File[]; /** The one the player is after, or -1. */ mark: number; /** Somebody with a grudge who is out looking for the player, or -1. */ due: number;
  /** Who is fighting the player right now: their gang, and who, or -1 for a face nobody knows. */ foe: { gang: Gang; who: number } | null;
}
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Nemesis => sim.state.x.nemesis;
const ALIASES = ['Stitches', 'Lucky', 'Scar', 'Nine Lives', 'Patches', 'Ghost', 'Half-Dead', 'Bullet', 'Lazarus', 'Hardhead'];

// ---------- lookups ----------
export const fileOf = (sim: Sim, who: number) => of(sim).files.find(f => f.who === who);
/** Everybody in a gang who is still alive. */
export const filesOf = (sim: Sim, g: Gang) => of(sim).files.filter(f => f.gang === g && !f.dead);
/** Whether somebody in the gang does this job right now. Somebody in a cell or a hospital does not. */
export function working(sim: Sim, g: Gang, job: Job): Member | null {
  const o = outfitOf(sim, g); return o.members.find(m => m.cell <= sim.now() && fileOf(sim, m.who)?.job === job) ?? null;
}
const knows = (f: File, k: Fact) => f.know.includes(k);
/** What the board says about somebody. Their gang's boss is known by name to everybody. */
export function known(sim: Sim, f: File, k: Fact) { return knows(f, k) || ((k === 'name' || k === 'job') && isBoss(sim, f) && knownGang(sim, f.gang)); }
export const isBoss = (sim: Sim, f: File) => bossOf(outfitOf(sim, f.gang))?.who === f.who;
/** Whether they are on the board at all. Nobody is until the player has come across their gang. */
export const onBoard = (sim: Sim, f: File) => knownGang(sim, f.gang) && (f.seen || isBoss(sim, f));
export const fullName = (sim: Sim, f: File) => { const p = sim.state.people[f.who]; return f.alias ? `${p.first} "${f.alias}" ${p.last}` : sim.name(p); };
export const boardName = (sim: Sim, f: File) => (known(sim, f, 'name') ? fullName(sim, f) : 'Name unknown');
export const jobName = (sim: Sim, f: File) => (isBoss(sim, f) ? 'Boss' : f.job ? JOBS[f.job].label : 'Soldier');
/** Where the player knows them to spend the day. */
export function haunt(sim: Sim, f: File): { text: string; place: number } | null {
  const q = memberBy(sim, f.who); if (!q || !known(sim, f, 'post')) return null;
  if (q.m.post >= 0 && !q.m.boss) return { text: `Outside ${sim.directions(q.m.post)}, 10 AM to 10 PM`, place: q.m.post };
  return q.o.found ? { text: `At their safehouse, ${sim.directions(q.o.lair)}`, place: q.o.lair } : { text: q.m.boss ? 'Never leaves their safehouse, wherever that is' : 'Minds their safehouse, wherever that is', place: -1 };
}
/** One thing about somebody, as a sentence. */
export function factText(sim: Sim, f: File, k: Fact): string {
  const n = known(sim, f, 'name') ? fullName(sim, f) : `Somebody in the ${sim.factionName(f.gang)}`, m = memberBy(sim, f.who)?.m;
  if (k === 'name') return `${n} is one of the ${sim.factionName(f.gang)}`;
  if (k === 'job') return isBoss(sim, f) ? `${n} runs the ${sim.factionName(f.gang)}` : f.job ? `${n} is their ${JOBS[f.job].label.toLowerCase()}` : `${n} is only a soldier`;
  if (k === 'post') return m && m.post >= 0 && !m.boss ? `${n} spends the day outside ${sim.lotName(m.post)}` : m?.boss ? `${n} stays in their safehouse` : `${n} minds their safehouse`;
  if (k === 'gun') return m?.gun ? `${n} carries a ${WEAPONS[m.gun].name.toLowerCase()}` : `${n} goes unarmed`;
  if (k === 'code') { const pr = PRINCIPLES[principleOf(sim, f)]; return `${n} lives by "${pr.motto}" (${pr.label.toLowerCase()} — ${pr.forbids.toLowerCase()})`; }
  return k === 'strong' ? `${n}: ${STRONG[f.strong].label.toLowerCase()}. ${STRONG[f.strong].note}` : `${n}: ${WEAK[f.weak].label.toLowerCase()}. ${WEAK[f.weak].note}`;
}

/** Deterministic principle for any gang member (backfills older saves seamlessly). */
export function principleOf(sim: Sim, f: File): Principle {
  if (f.principle) return f.principle;
  const p = sim.state.people[f.who];
  f.principle = PRINCIPLE_KEYS[Math.abs((p?.look ?? f.who) ^ (f.gang * 2654435761)) % PRINCIPLE_KEYS.length];
  return f.principle;
}
/** Active principle of a gang's current Boss (defaults to oldschool if gone). */
export function bossPrinciple(sim: Sim, g: Gang): Principle {
  const b = bossOf(outfitOf(sim, g));
  const f = b && fileOf(sim, b.who);
  return f ? principleOf(sim, f) : 'oldschool';
}
/** Principle of a gang's Right Hand (Underboss), or null if vacant. */
export function underbossPrinciple(sim: Sim, g: Gang): Principle | null {
  const r = working(sim, g, 'right') ?? outfitOf(sim, g).members.find(m => fileOf(sim, m.who)?.job === 'right');
  const f = r && fileOf(sim, r.who);
  return f ? principleOf(sim, f) : null;
}

// ---------- setting up ----------
function open(sim: Sim, o: Outfit, m: Member): File {
  const p = person(sim, m), rng = new Rng(p.look ^ Math.imul(m.who + 1, 0x2f6e2b1)), strong = rng.pick(Object.keys(STRONG) as Strong[]);
  const weak = rng.pick((Object.keys(WEAK) as Weak[]).filter(w => !(strong === 'quick' && w === 'knee')));
  const principle = PRINCIPLE_KEYS[(o.gang - 1 + (m.boss ? 0 : rng.int(0, PRINCIPLE_KEYS.length - 1))) % PRINCIPLE_KEYS.length];
  return { who: m.who, gang: o.gang, job: null, level: m.boss ? 3 : rng.int(1, 2), strong, weak, principle, seen: false, know: p.met ? ['name'] : [], scars: 0, wins: 0, grudge: 0, hurt: false, alias: '', dead: 0, past: [] };
}
/** Everybody in a gang gets a file. At the start of a game every job is taken by somebody. Later an empty one waits for `fill`. */
function enroll(sim: Sim, all: boolean) {
  const x = of(sim), have = new Set(x.files.map(f => f.who));
  for (const o of sim.state.x.rivals.outfits) {
    const first = all || !x.files.some(f => f.gang === o.gang && !f.dead);
    for (const m of o.members) if (!have.has(m.who)) { const f = open(sim, o, m); f.seen = f.know.length > 0; x.files.push(f); }
    if (first) while (fill(sim, o.gang));
  }
}
/** The best soldier moves up into the first job that is free. */
function fill(sim: Sim, g: Gang): File | null {
  const mine = filesOf(sim, g), job = JOB_KEYS.find(j => !mine.some(f => f.job === j)), up = mine.filter(f => !f.job && !f.hurt && !isBoss(sim, f)).sort((a, b) => b.level + b.wins - a.level - a.wins || a.who - b.who)[0];
  if (!job || !up) return null; up.job = job; up.level = Math.min(5, up.level + 1); up.know = up.know.filter(k => k !== 'job'); return up;
}

// ---------- finding out ----------
/** Notes something down. Returns the news as a sentence, or null if it was known already. */
export function learn(sim: Sim, f: File, k: Fact): string | null {
  seeGang(sim, f.gang); f.seen = true; if (known(sim, f, k)) return null; f.know.push(k);
  if (k === 'code') revealGangOps(sim, f.gang);
  return factText(sim, f, k);
}
/** Came close enough to know the face again. Says whether it was new. */
export function spot(sim: Sim, who: number, at: number): boolean {
  const f = fileOf(sim, who); if (!f) return false; const was = onBoard(sim, f); f.seen = true; seeGang(sim, f.gang);
  if (at >= 0 && memberBy(sim, who)?.m.post === at) learn(sim, f, 'post'); return !was;
}
/** Somebody talks about a gang: this many things the player did not know, about people already on the board first. */
export function dig(sim: Sim, g: Gang, n: number, skip = -1, rng = sim.rng): string[] {
  const out: string[] = [];
  while (out.length < n) {
    const left = filesOf(sim, g).filter(f => f.who !== skip && factsFor(sim, f).some(k => !known(sim, f, k))); if (!left.length) break;
    // A name comes before anything else about somebody.
    const f = rng.weighted(left.map(q => [q, q.seen ? 3 : 1] as const)), k = known(sim, f, 'name') ? rng.pick(factsFor(sim, f).filter(q => !known(sim, f, q))) : 'name', t = learn(sim, f, k); if (t) out.push(t);
  }
  return out;
}
const told = (list: string[]) => (list.length ? `${list.join('. ')}.` : '');
/** Somebody nearby who owes the player says what they know. */
export function askAbout(sim: Sim, p: Person, g: Gang): Result {
  if (p.favors < 1) return no(`${p.first} doesn't owe you a favor.`); const got = dig(sim, g, NEMESIS.favor); if (!got.length) return no('You know as much as they do.');
  p.favors--; return ok(told(got));
}
/** A corner crew sells it. */
export function buyNames(sim: Sim, c: CornerCrew, g: Gang): Result {
  if (sim.state.dirty < NEMESIS.names) return no(`They want ${money(NEMESIS.names)}.`); const got = dig(sim, g, NEMESIS.sold); if (!got.length) return no('You know as much as they do.');
  sim.state.dirty -= NEMESIS.names; sim.feel(sim.state.people[c.boss], 2, 'You paid for what they know'); return ok(told(got));
}
export const sellPrice = (f: File) => NEMESIS.buy * f.level;
/** Cost to flip a vulnerable rival gang member into a permanent informant for you. */
export const flipPrice = (f: File) => 400 * f.level;
/** Flips a vulnerable rival member (greedy, coward, or in a high-friction gang) into your informant. */
export function flipSnitch(sim: Sim, f: File, friction = 0): Result {
  if (f.dead) return no('Too late for that.');
  if (isBoss(sim, f)) return no('The boss is not going to rat out their own outfit.');
  if (f.snitch === 'player') return no('They are already feeding you intel.');
  const vulnerable = f.weak === 'greedy' || f.weak === 'coward' || friction >= 40;
  if (!vulnerable) return no('They won\'t flip — look for someone greedy, cowardly, or in a gang tearing itself apart.');
  const cost = flipPrice(f);
  if (sim.state.dirty < cost) return no(`They want ${money(cost)} to flip.`);
  sim.state.dirty -= cost;
  f.snitch = 'player';
  learn(sim, f, 'name'); learn(sim, f, 'weak');
  const o = outfitOf(sim, f.gang);
  o.found = true;
  revealGangOps(sim, f.gang);
  const b = bossOf(o); if (b) { const bf = fileOf(sim, b.who); if (bf) learn(sim, bf, 'code'); }
  const r = working(sim, f.gang, 'right'); if (r) { const rf = fileOf(sim, r.who); if (rf) learn(sim, rf, 'code'); }
  const got = dig(sim, f.gang, 2, f.who);
  return ok(`${flipQuote(f.weak, friction)} ${fullName(sim, f)} is now your informant — lair, rackets, and codes uncovered.${got.length ? ` ${told(got)}` : ''}`);
}
/** One of them sells the others out. */
export function buyOut(sim: Sim, f: File): Result {
  const cost = sellPrice(f); if (f.weak !== 'greedy') return no('"You think I\'m for sale?"'); if (sim.state.dirty < cost) return no(`They want ${money(cost)}.`);
  const got = dig(sim, f.gang, NEMESIS.bought, f.who); if (!got.length) return no('"I already told you everything."');
  sim.state.dirty -= cost; learn(sim, f, 'weak'); return ok(`"You didn't hear it from me." ${told(got)}`);
}
/** Whether the player knows there is nothing more to find out about a gang. */
export const allKnown = (sim: Sim, g: Gang) => filesOf(sim, g).every(f => factsFor(sim, f).every(k => known(sim, f, k)));

// ---------- fights ----------
const note = (sim: Sim, f: File, text: string) => { f.past.unshift(`Day ${sim.state.day}: ${text}`); f.past.length = Math.min(f.past.length, 4); };
/** How somebody fights today. `hp` and `pace` multiply, `aim` adds to the chance of a hit. */
export function form(sim: Sim, f: File): { hp: number; pace: number; aim: number } {
  const drunk = f.weak === 'drinker' && (sim.state.hour >= 18 || sim.state.hour < 6);
  return { hp: (f.strong === 'tough' ? 1.6 : 1) * (drunk ? 0.65 : 1) * (1 + (f.level - 1) * 0.1), pace: f.strong === 'quick' ? 1.3 : f.weak === 'knee' ? 0.65 : 1, aim: (f.strong === 'deadeye' ? 0.15 : 0) - (drunk ? 0.15 : 0) };
}
/** Put down in the street. Some of them are carried off alive, if the gang still has people to carry them. The chance shrinks each time. */
export function livesOn(sim: Sim, o: Outfit, m: Member): boolean {
  const f = fileOf(sim, m.who); if (!f || m.boss || f.hurt || o.members.length < 3 || !sim.rng.chance(NEMESIS.lives[f.scars] ?? 0)) return false;
  f.hurt = true; m.cell = sim.now() + NEMESIS.hospital; learn(sim, f, 'name'); note(sim, f, 'You put them down, and left them breathing'); o.score += 9; return true;
}
/** The player makes sure. */
export function finish(sim: Sim, who: number): boolean { const q = memberBy(sim, who), f = fileOf(sim, who); if (!q || !f?.hurt) return false; f.hurt = false; die(sim, q.o, q.m, true); return true; }
/** Called by rivals.ts when somebody dies, before anybody takes their place. */
export function buried(sim: Sim, o: Outfit, m: Member, byPlayer: boolean) {
  const x = of(sim), f = fileOf(sim, m.who); if (!f) return; const seen = onBoard(sim, f) || byPlayer;
  if (byPlayer) { f.seen = true; if (!knows(f, 'name')) f.know.push('name'); }
  f.dead = sim.state.day; f.hurt = false; note(sim, f, byPlayer ? 'You killed them' : 'Killed by somebody else'); if (x.due === m.who) x.due = -1;
  if (x.mark === m.who) { x.mark = -1; sim.say(`${fullName(sim, f)} is crossed off your board`, 'good'); }
  if (f.job === 'money') sim.state.gangCash[o.gang] = Math.round(sim.state.gangCash[o.gang] * NEMESIS.savings);
  if (f.job && seen && o.members.length > 1) { if (byPlayer && !knows(f, 'job')) f.know.push('job'); sim.say(`That was the ${JOBS[f.job].label.toLowerCase()} of the ${sim.factionName(o.gang)}. ${JOBS[f.job].lost}`, byPlayer ? 'good' : 'info'); }
  // The board has room for the last few of each gang.
  const gone = x.files.filter(q => q.gang === o.gang && q.dead && onBoard(sim, q)).slice(0, -NEMESIS.crossed); x.files = x.files.filter(q => !gone.includes(q) && !(q.dead && !q.seen));
}
/** A gang that breaks up, or one person of it who drops out, without anybody dying in front of the player: their files are closed. */
export function scattered(sim: Sim, g: Gang, how: string, who = -1) {
  const x = of(sim); for (const f of x.files) if (f.gang === g && !f.dead && (who < 0 || f.who === who)) { f.dead = sim.state.day; f.hurt = false; note(sim, f, how); if (x.due === f.who) x.due = -1; if (x.mark === f.who) x.mark = -1; }
}
/** The one who takes over from a dead boss. */
export const heir = (sim: Sim, o: Outfit) => o.members.find(m => fileOf(sim, m.who)?.job === 'right') ?? o.members[0];
export function crowned(sim: Sim, m: Member) { const f = fileOf(sim, m.who); if (!f) return; f.job = null; f.level = Math.max(3, f.level); f.know = f.know.filter(k => k !== 'job' && k !== 'post'); }
/** Somebody put the player down, and everybody hears about it. An unknown face makes a name for themselves. */
function triumph(sim: Sim): string | void {
  const x = of(sim), foe = x.foe; x.foe = null; if (!foe) return; const o = outfitOf(sim, foe.gang); if (o.gone) return;
  const mine = filesOf(sim, foe.gang).filter(f => !f.hurt), f = mine.find(q => q.who === foe.who) ?? mine.filter(q => !q.seen && !isBoss(sim, q))[0] ?? mine.find(q => !isBoss(sim, q)); if (!f) return;
  f.wins++; f.level = Math.min(5, f.level + 1); f.grudge = 0; learn(sim, f, 'name'); learn(sim, f, 'gun'); note(sim, f, 'They put you down'); if (x.due === f.who) x.due = -1;
  const up = !f.job && !isBoss(sim, f) && JOB_KEYS.find(j => !mine.some(q => q.job === j)); if (up) { f.job = up; learn(sim, f, 'job'); }
  sim.report(`${fullName(sim, f)} is telling everybody how they put you down`); return `${fullName(sim, f)} of the ${sim.factionName(f.gang)} did this${up ? `, and is their ${JOBS[up].label.toLowerCase()} now` : ''}.`;
}
/** The first thing somebody says when they come for the player. */
export function taunt(sim: Sim, f: File): string {
  if (f.scars) return f.scars > 1 ? 'You keep trying. I keep getting up.' : 'Remember me? You should have made sure.';
  if (f.wins) return 'Back for more? I put you down once already.';
  return f.strong === 'quick' ? 'Go on, run. I like it when they run.' : f.weak === 'drinker' ? 'I had a few, and I still don\'t like you.' : 'Nothing personal. Well, a little.';
}
/** The player picks somebody to go after. */
export function markFile(sim: Sim, f: File): Result {
  const x = of(sim); if (x.mark === f.who) { x.mark = -1; return ok('You let it go.'); } x.mark = f.who; const h = haunt(sim, f);
  return ok(h && h.place >= 0 ? `${h.text}. Marked on your map.` : isBoss(sim, f) ? 'The boss keeps off the street. Find their safehouse, or have their people set up a meeting.' : 'You don\'t know where to find them yet. Watch their shops, or ask around.');
}

// ---------- time ----------
function hour(sim: Sim) {
  for (const f of of(sim).files) {
    if (!f.hurt) continue; const q = memberBy(sim, f.who); if (!q || q.m.cell > sim.now()) continue;
    f.hurt = false; f.scars++; f.level = Math.min(5, f.level + 1); f.grudge = 100; const rng = new Rng(sim.state.people[f.who].look + f.scars), left = ALIASES.filter(a => !of(sim).files.some(o => o.alias === a)); f.alias ||= rng.pick(left.length ? left : ALIASES);
    // A blow like that changes people.
    if (rng.chance(0.4)) { f.strong = 'tough'; f.know = f.know.filter(k => k !== 'strong'); } note(sim, f, 'Back on the street, looking for you');
    sim.say(`${fullName(sim, f)} of the ${sim.factionName(f.gang)} is out of hospital, and wants you dead`, 'bad');
  }
}
function day(sim: Sim) {
  // Its own chance for each day, so the rest of the city goes on as it would have.
  const x = of(sim), rng = new Rng(sim.state.seed ^ Math.imul(sim.state.day, 0x3c6ef35)); enroll(sim, false);
  for (const g of GANGS) {
    const o = outfitOf(sim, g); if (o.gone) continue;
    if (rng.chance(NEMESIS.promote)) { const f = fill(sim, g); if (f && known(sim, f, 'name')) { learn(sim, f, 'job'); sim.say(`${fullName(sim, f)} moved up. ${factText(sim, f, 'job')} now`, 'info'); } }
    if (!knownGang(sim, g) || allKnown(sim, g)) continue;
    // People who like the player and live near a gang notice things.
    const friends = sim.state.biz.filter(b => b.owner >= 0 && b.lot < 1000 && b.faction <= 0 && sim.state.people[b.owner].rel >= NEMESIS.friend && borders(sim, sim.lot(b).corner, g)).map(b => sim.state.people[b.owner]);
    if (friends.length && rng.chance(Math.min(0.75, 0.25 + friends.length * 0.1))) { const p = rng.pick(friends), got = dig(sim, g, 1, -1, rng); if (got.length) sim.say(`${sim.name(p)} heard something. ${got[0]}`, 'info'); }
  }
  // Those with a score to settle come looking, unless their gang has promised not to.
  for (const f of x.files) f.grudge = clamp(f.grudge - 4, 0, 100);
  if (x.due < 0) { const mad = x.files.filter(f => !f.dead && !f.hurt && f.grudge >= NEMESIS.mad && !atPeace(sim, f.gang) && (memberBy(sim, f.who)?.m.cell ?? 0) <= sim.now()); if (mad.length && rng.chance(NEMESIS.hunts)) x.due = rng.pick(mad).who; }
}

export const nemesis = {
  fresh: (): Nemesis => ({ files: [], mark: -1, due: -1, foe: null }),
  ready: sim => enroll(sim, !of(sim).files.length), hour, day, downed: triumph,
} satisfies Feature<Nemesis>;
/** Gangs somebody at this corner could know about. */
export const heardOf = (sim: Sim, lot: number) => GANGS.filter(g => !outfitOf(sim, g).gone && knownGang(sim, g) && borders(sim, sim.city.lots[lotOf(lot)].corner, g) && !allKnown(sim, g));
