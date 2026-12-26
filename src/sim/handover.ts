import { money } from '../core/money';
import { clamp } from '../core/rng';
import { vanish, memberOf, type Skill } from './crew';
import { stageOf } from './feds';
import type { Bend, Feature } from './features';
import { addWay, passOn, recordRun } from './endings';
import { me } from './needs';
import { backed } from './rise';
import type { Person, Result, Sim } from './sim';
import { about, cannot, standIns, standing, type Fit } from './standin';
import { warNow, type WayOut } from './war';

/**
 * Handing the game to somebody in the crew. The old boss walks away, the federal case against the outfit loses most of its
 * point, and the player carries on as the one who took over. How loyal and skilled they are decides what comes with it.
 * Nothing here knows about any one war or product: any ending can call `handOver`.
 */
export interface Boss { id: number; first: string; last: string; /** The number their looks come from. */ seed: number; since: number; skills: Partial<Record<Skill, number>> }
/** The records of earlier bosses are kept with the other endings, see `pastBosses`. */
export interface Handover { /** Who the player is now, or null for whoever started. */ boss: Boss | null; /** The handover still to be shown on screen (ui/torch.ts), or null once seen. */ scene: Torch | null }
/** What the scene of passing it on shows. */
export interface Torch { name: string; first: string; seed: number; old: string; fit: Fit; /** The federal file before and after. */ from: number; to: number; lost: number; walked: string[] }

export const HANDOVER: Record<Fit, {
  /** Share of the federal file and of district heat that is left. Never over half. */ chase: number;
  /** Share of people's good opinion that carries over to the new boss. */ trust: number;
  /** Share of the cash on hand that goes missing. */ lost: number;
  /** Crew under this much trust walk out, and at most this share of the others. */ walk: [under: number, most: number];
  /** What the crew and backed corner crews think of it, and how much bolder the gangs get. */ shock: number; bolder: number;
  /** Share of what the old boss had learned that they passed on. */ lessons: number;
}> = {
  smooth: { chase: 0.25, trust: 0.75, lost: 0, walk: [0, 0], shock: 0, bolder: 0, lessons: 1 },
  shaky: { chase: 0.4, trust: 0.5, lost: 0.1, walk: [20, 0.25], shock: 6, bolder: 10, lessons: 0.5 },
  rough: { chase: 0.5, trust: 0.25, lost: 0.25, walk: [30, 0.5], shock: 12, bolder: 25, lessons: 0 },
};
/** Extra trust from the new boss's own friends. */
export const FRIENDS = 10;

export const bossNow = (sim: Sim) => { const b = sim.state.x.handover.boss; return b ? { seed: b.seed, first: b.first } : null; };
/** Why the player can't step down just now, or null. */
export function held(sim: Sim): string | null {
  if (warNow(sim)) return 'Not in the middle of a war.'; if (sim.state.raid?.active) return 'Not while your place is being raided.';
  return standIns(sim).length ? null : 'Nobody on your payroll is free and fit to take over.';
}
/** Whether they are the one talking to the agents, which nobody can see coming. It turns any handover rough. */
const fitOf = (sim: Sim, p: Person): Fit => (sim.state.x.feds.rat === p.id ? 'rough' : standing(sim, p).fit);

/** Good opinion of the old boss only partly carries over, and half of any grudge is let go. */
function inherit(p: Person, share: number) {
  const k = (n: number) => (n > 0 ? share : 0.5), cut = (n: number) => Math.trunc(n * k(n)) || 0;
  p.rel = cut(p.rel); p.favors = Math.floor(p.favors * share);
  for (const m of p.memory) { if (m.held !== undefined) m.held = cut(m.held); m.delta = cut(m.delta); }
  p.memory = p.memory.filter(m => m.delta);
}

export function handOver(sim: Sim, id: number): Result {
  const s = sim.state, p = s.people[id], why = held(sim) ?? (p ? cannot(sim, p) : 'Nobody by that name.'); if (why) return { ok: false, text: why };
  const fit = fitOf(sim, p), H = HANDOVER[fit], x = s.x.handover, name = sim.name(p), learned = { ...memberOf(sim, p).skills };
  const old = x.boss ? `${x.boss.first} ${x.boss.last}` : 'The first boss';
  const record = recordRun(sim, { way: 'handover', title: `${old} stepped down`, text: `${old} handed it all to ${name} on day ${s.day}` });
  // Whoever takes over is not one of those left behind.
  record.crew = record.crew.filter(q => q.name !== name); record.behind = record.behind.filter(n => n !== name);
  const friends = p.links.filter(l => l.good).map(l => s.people[l.id]);
  vanish(sim, p);
  x.boss = { id: p.id, first: p.first, last: p.last, seed: p.look, since: s.day, skills: learned };

  const others = sim.crew(), most = Math.ceil(others.length * H.walk[1]);
  const gone = others.filter(q => q.rel < H.walk[0]).sort((a, b) => a.rel - b.rel).slice(0, most);
  for (const q of gone) q.crew = null;
  for (const q of s.people) if (q !== p && q.job !== 'gone' && !q.crew) inherit(q, H.trust);
  if (H.shock) { for (const q of sim.crew()) sim.feel(q, -H.shock, 'The old boss is gone', false); for (const { r } of backed(sim)) r.loyalty = Math.max(0, r.loyalty - H.shock); }
  for (const q of friends) if (q.job !== 'gone') sim.feel(q, FRIENDS, `${p.first} runs it now`, false);
  for (let g = 1; g < s.hostility.length; g++) s.hostility[g] = clamp(s.hostility[g] + H.bolder, 0, 100);
  const lost = Math.round(s.dirty * H.lost); s.dirty -= lost;

  const lessons = s.x.missions.skills, keys = Object.keys(lessons) as (keyof typeof lessons)[];
  for (const k of keys.slice(Math.round(keys.length * H.lessons))) delete lessons[k];
  s.x.story.past = 'nobody';
  const self = me(sim); self.energy = 100; self.cups = 0; self.fed = null; delete self.warm; delete self.reps; delete self.jumped; self.worn = {}; self.clean = 1; self.cut = 0; s.health = 100;

  // The chase was after the old boss. What is left of it is what sticks to the outfit.
  const before = Math.round(s.x.feds.file);
  passOn(sim, record);
  const f = s.x.feds; f.file = Math.floor(f.file * H.chase); f.indicted = false; f.search = null; f.watch = -1; f.rat = -1; f.hint = false; f.proof.length = Math.min(f.proof.length, 1); f.told = stageOf(sim);
  s.heat = s.heat.map(h => h * H.chase);

  x.scene = { name, first: p.first, seed: p.look, old, fit, from: before, to: f.file, lost, walked: gone.map(q => q.first) };
  const left = gone.length ? ` ${gone.map(q => q.first).join(' and ')} walked out.` : '';
  const how = fit === 'smooth' ? 'It went smoothly.' : fit === 'shaky' ? 'It was a bumpy week.' : 'It went badly.';
  const text = `You are ${name} now. ${how}${left}${lost ? ` ${money(lost)} went missing on the way.` : ''} The federal file is down to ${f.file}.`;
  sim.say(text, fit === 'rough' ? 'bad' : 'good'); return { ok: true, text };
}

/** What saying yes will mean, as far as anybody can tell. */
function warning(sim: Sim, p: Person) {
  const fit = standing(sim, p).fit, H = HANDOVER[fit];
  const cost = fit === 'smooth' ? 'Most people who like you will take to them.' : fit === 'shaky' ? 'Expect to lose some cash, some goodwill and maybe a few of the crew.' : 'Expect to lose a quarter of your cash, most of your goodwill and as much as half the crew.';
  return `You walk away and carry on as ${sim.name(p)}. The federal file drops to ${fit === 'smooth' ? 'a quarter' : `${Math.round(H.chase * 100)}%`} of what it is. ${cost}`;
}
export const HANDOVER_WAY: WayOut = {
  label: 'Hand it to somebody in the crew', note: 'The feds lose the trail they were on. You carry on as them',
  off: held, take: () => ({ ok: false, text: 'Pick who takes over.' }),
  choices: sim => standIns(sim).map(q => ({ label: `Hand it to ${sim.name(q.p)}`, note: about(sim, q), warn: warning(sim, q.p), take: s => handOver(s, q.p.id) })),
};

export const handover = {
  fresh: (): Handover => ({ boss: null, scene: null }),
  ready(): void { addWay(HANDOVER_WAY); },
  // What they were good at on the payroll, they are good at in charge.
  bend(sim: Sim, what: Bend): number {
    const k = sim.state.x.handover?.boss?.skills; if (!k) return 1;
    return what === 'price' ? 1 + 0.02 * (k.talker ?? 0) : what === 'heat' ? 1 - 0.04 * (k.careful ?? 0) : what === 'work' ? 1 + 0.02 * (k.quick ?? 0) : what === 'wage' ? 1 - 0.02 * (k.solid ?? 0) : 1;
  },
} satisfies Feature<Handover>;
