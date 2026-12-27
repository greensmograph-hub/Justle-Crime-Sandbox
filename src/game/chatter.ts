import { dist2 } from '../core/rng';
import { energyOf } from '../sim/wellbeing';
import { remarks, tell, type Moment } from '../sim/banter';
import { memberOf } from '../sim/crew';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { commuting } from './schedule';
import { doing, held } from './posts';

/**
 * The short lines that pop up over people's heads: what has just happened to them, what they are off to do, and the small
 * talk of the street. Nothing here changes the game, and nothing is saved. src/ui/chatter.ts draws them.
 */
export interface Bubble { text: string; /** Seconds left, and how long it lasts in all. */ t: number; all: number; tone: 'talk' | 'alarm' | 'status' }
export const CHATTER = {
  /** How near somebody must be to be read, in metres. */ near: 16, /** Lines on screen at once. */ most: 4, /** Seconds between bits of small talk, and as much again by chance. */ every: 5, /** Seconds before the same person speaks again. */ again: 25, /** Seconds before an answer. */ reply: 1.8,
};

type Who = 'civ' | 'clerk' | 'goon' | 'cop' | 'guard';
const SMALL: Record<Who, string[]> = {
  civ: ['Rent went up again.', 'My feet are killing me.', 'You see the game last night?', 'I need a coffee.', 'Where did I park?', 'That bus is never on time.', 'Call you back.', 'Smells like rain.', 'Payday can’t come soon enough.', 'I’m not walking that way.', 'Mm-hm. Mm-hm.', '♪ la da dee ♪', 'Did I lock the door?', 'This block has changed.'],
  clerk: ['Slow one today.', 'We’re running low again.', 'Who keeps leaving fingerprints?', 'Take your time.', 'Exact change helps.', 'I should count the till.'],
  goon: ['Keep it moving.', 'What are you looking at?', 'This is our corner.', 'Boss wants it quiet.', 'I don’t know you.', 'Long night.'],
  cop: ['Dispatch, all quiet.', 'Move along.', 'Ten more hours of this.', 'Somebody’s double parked.', 'Copy that.'],
  guard: ['All clear.', 'Nobody gets past.', 'My knees. Standing all day.', 'I’ve got eyes on it.'],
};
/** An opening line and what gets said back, for two people close enough to hear each other. */
const BANTER: [string, string][] = [
  ['You hear about the raid?', 'I heard nothing. So did you.'], ['How’s your mother?', 'Still asking about you.'], ['Lend me twenty?', 'You still owe me forty.'], ['Lunch?', 'Only if you’re buying.'],
  ['Cops are thick today.', 'So keep your voice down.'], ['New place any good?', 'The pie is.'], ['You look tired.', 'You look worse.'], ['Seen my cousin?', 'Owes you too, huh?'],
];
const NIGHT = ['Should’ve been home hours ago.', 'Streetlight’s out again.', 'Don’t walk alone this late.', 'One more drink, I said.'];
const MORNING = ['Too early for this.', 'Coffee first.', 'Running late.', 'Morning.'];
const FLEE = ['Run!', 'Somebody help!', 'Not me!', 'Call the cops!', 'Get down!'];
const FIGHT: Partial<Record<Who, string[]>> = { goon: ['Wrong corner!', 'Get over here!', 'You’re done!'], cop: ['Stop right there!', 'Police! Hands!', 'Don’t make me chase you!'], guard: ['Back off!', 'Not on my watch!'], civ: ['You want some?', 'Hey! Back off!'], clerk: ['Get out of my shop!'] };
const HELD = ['Don’t shoot!', 'Take it. Take it all.', 'I’ve got kids!', 'Easy, easy...'];

const whoOf = (a: Actor): Who => (a.kind === 'goon' || a.kind === 'cop' || a.kind === 'clerk' ? a.kind : a.kind === 'guard' || a.kind === 'security' ? 'guard' : 'civ');
const one = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

interface State { said: Map<Actor, Bubble>; was: WeakMap<Actor, string>; quiet: WeakMap<Actor, number>; next: number; look: number; clock: number; reply: { a: Actor; text: string; t: number } | null }
const states = new WeakMap<Game, State>();
const of = (g: Game) => { let s = states.get(g); if (!s) states.set(g, (s = { said: new Map(), was: new WeakMap(), quiet: new WeakMap(), next: 2, look: 0, clock: 0, reply: null })); return s; };
export const bubbles = (g: Game): ReadonlyMap<Actor, Bubble> => of(g).said;

/** Near enough to read, on the same floor, with no wall in between. */
export const heard = (g: Game, a: Actor) => { const p = g.player; return dist2(a.x, a.z, p.x, p.z) < CHATTER.near ** 2 && Math.abs(a.y - p.y) < 2 && g.walls.clear(p.x, p.z, a.x, a.z, Math.max(a.y, p.y)); };

/** Puts a line over somebody's head. Something urgent pushes small talk out of the way. */
export function say(g: Game, a: Actor, text: string, tone: Bubble['tone'] = 'talk'): boolean {
  const s = of(g);
  if (!s.said.has(a) && s.said.size >= CHATTER.most) {
    const idle = tone === 'talk' ? undefined : [...s.said].find(([, b]) => b.tone === 'talk'); if (!idle) return false; s.said.delete(idle[0]);
  }
  const all = 2 + text.length * 0.05; s.said.set(a, { text, t: all, all, tone }); s.quiet.set(a, s.clock + CHATTER.again); return true;
}

/** What has changed about somebody since the last look, as a line, or nothing. */
function news(g: Game, a: Actor, s: State): [string, Bubble['tone']] | null {
  const who = whoOf(a), job = a.person && held(g, a) ? doing(g, a.person) : '', hurt = !!a.person?.crew && memberOf(g.sim, a.person).health < 70;
  const key = `${a.mode}|${job}|${hurt ? 'hurt' : ''}|${commuting(g, a) ? 'home' : ''}`, had = s.was.get(a); s.was.set(a, key);
  if (had === undefined || had === key) return null;
  const [mode, task, wound, trip] = had.split('|');
  if (a.mode !== mode) {
    if (a.mode === 'flee') return [`❗ ${one(FLEE)}`, 'alarm'];
    if (a.mode === 'fight') return [`💢 ${one(FIGHT[who] ?? FIGHT.civ!)}`, 'alarm'];
    if (a.mode === 'held') return [`✋ ${one(HELD)}`, 'alarm'];
    if (mode === 'fight' && a.mode !== 'down') return ['Yeah, keep running.', 'status'];
  }
  if (hurt && !wound) return ['🩹 I’m hurt, boss.', 'alarm'];
  if (job && job !== task) return [job, 'status'];
  if (commuting(g, a) && !trip) return [a.kind === 'goon' ? 'Shift’s over.' : 'Heading out. 👋', 'status'];
  return null;
}

/** Something to say for nobody's benefit, to do with the hour and how they are. */
function small(g: Game, a: Actor): string {
  const { sim } = g, hour = sim.state.hour, p = a.person;
  if (p && energyOf(sim, p) < 30 && Math.random() < 0.6) return one(['💤 I’m beat.', '💤 *yawn*', 'I need my bed.']);
  if (a.kind === 'goon' && a.gang && sim.state.hostility[a.gang] > 40) return one(['I know that face.', 'You’ve got nerve, coming here.', 'Watch yourself.']);
  if (a.kind === 'cop' && g.localHeat() > 40) return one(['I’ve got my eye on this block.', 'Somebody round here is busy.']);
  if (a.kind === 'civ' && p?.met && p.rel > 30 && Math.random() < 0.5) return one(['Hey, good to see you. 👋', 'There they are!', 'Stop by sometime.']);
  if (a.kind === 'civ' && Math.random() < 0.3) { if (hour >= 22 || hour < 5) return one(NIGHT); if (hour >= 5 && hour < 10) return one(MORNING); }
  // Now and then it is what is actually going on with them, the same things they would tell you face to face.
  if (p && Math.random() < 0.45) {
    const who = whoOf(a), m: Moment = { sim, p, kind: p.crew ? 'crew' : who === 'goon' || who === 'cop' ? who : p.job === 'owner' ? 'owner' : 'street', district: g.corner().district };
    const r = tell(m, new Set(), Math.random, remarks(m).filter(r => r.rank > 0 && r.text.length <= BUBBLE));
    if (r) return r.text;
  }
  return one(SMALL[whoOf(a)]);
}

/** The longest line that still reads at a glance over somebody's head. */
export const BUBBLE = 48;
const calm = (a: Actor) => a.mode === 'walk' || a.mode === 'stand';

export const chatterPlay: Play = {
  step(g, dt) {
    const s = of(g); s.clock += dt;
    const here = new Set(g.crowd.list);
    for (const [a, b] of s.said) if ((b.t -= dt) <= 0 || !here.has(a) || a.mode === 'down') s.said.delete(a);
    if (s.reply && (s.reply.t -= dt) <= 0) { const { a, text } = s.reply; s.reply = null; if (here.has(a) && calm(a) && heard(g, a)) say(g, a, text); }
    if ((s.look -= dt) > 0) return; s.look = 0.25;
    const p = g.player, near = g.crowd.list.filter(a => a.mode !== 'down' && dist2(a.x, a.z, p.x, p.z) < CHATTER.near ** 2 && heard(g, a));
    for (const a of near) { const n = news(g, a, s); if (n) say(g, a, n[0], n[1]); }
    if ((s.next -= 0.25) > 0) return; s.next = CHATTER.every * (1 + Math.random());
    const free = near.filter(a => calm(a) && !a.kept && !a.use && (s.quiet.get(a) ?? 0) <= s.clock); if (!free.length) return;
    const a = one(free), b = a.kind === 'civ' ? free.find(o => o !== a && o.kind === 'civ' && dist2(a.x, a.z, o.x, o.z) < 36) : undefined;
    if (b && Math.random() < 0.6) { const [ask, answer] = one(BANTER); if (say(g, a, ask)) s.reply = { a: b, text: answer, t: CHATTER.reply }; }
    else say(g, a, small(g, a));
  },
  home(g) { const s = of(g); s.said.clear(); s.reply = null; },
};
