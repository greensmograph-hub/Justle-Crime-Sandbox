/**
 * Expanded city job ecosystem (0.93.1): 9 distinct honest, street, and specialist jobs
 * tracked directly in the phone Jobs menu with 3D world markers and interactive gameplay:
 *
 *  Honest / Early-Game:
 *   - clean:    Scrub spills/mess inside a shop using your mop/broom (clean rep, +6 trust)
 *   - haul:     Pick up 1–2 crates from a supplier/neighbor and haul them to the giver's shop
 *   - flyer:    Wheatpaste 4 promo flyers at marked street spots in the district
 *   - watch:    Work a short evening bouncer/door shift at a bar, club, diner, or liquor store
 *
 *  Gritty Street / Shady:
 *   - repo:     Locate and boost a debtor's parked car, drive it back to the giver's garage/lot
 *   - sabotage: Slip into a rival shop and cut their security camera or breaker box
 *   - drop:     Stash a hot package at a marked alley/backyard dead-drop without cops seeing
 *
 *  Specialist / Social Web:
 *   - papers:   Track down a named ped (home or public spot) and serve legal papers
 *   - tail:     Follow a marked target ped at a safe distance until they reach their meet spot
 */
import { money } from '../core/money';
import { dist2, hashSeed, Rng } from '../core/rng';
import type { CarKind } from '../game/carPhysics';
import { lotOf, lotPoint, type BizKind } from '../world/city';
import type { Feature } from './features';
import { keepsClean } from './straight';
import type { Person, Result, Sim } from './sim';
import { expectAt, livesAt, meetingLot } from './visits';

export type SideJobKind =
  | 'clean' | 'haul' | 'flyer' | 'watch'
  | 'repo' | 'sabotage' | 'drop'
  | 'papers' | 'tail';

export interface JobSpot { x: number; z: number; done: boolean }

export interface SideJob {
  id: number;
  kind: SideJobKind;
  giver: number;
  giverName: string;
  giverLot: number;
  targetLot: number;
  /** Secondary lot for pickup (haul). */
  fromLot?: number;
  /** Target ped id for papers / tail. */
  targetPerson?: number;
  /** Multi-point spots for flyer / drop / tail route. */
  spots?: JobSpot[];
  /** Target vehicle details for repo. */
  carKind?: CarKind;
  carColor?: number;
  carX?: number;
  carZ?: number;
  /** Whether a haul pickup has been loaded. */
  pickedUp?: boolean;
  progress: number;
  need: number;
  pay: number;
  trust: number;
  due: number;
  done: boolean;
  clean: boolean;
  title: string;
  hint: string;
}

export interface SideJobsState {
  list: SideJob[];
  nextId: number;
  /** Prevents offering the same giver+kind twice on the same day. */
  takenDay: Record<string, number>;
}

export interface SideJobMeta {
  emoji: string;
  label: string;
  clean: boolean;
  shops: readonly BizKind[];
  pay: [number, number];
  trust: number;
  hours: number;
}

export const SIDE_JOB_META: Record<SideJobKind, SideJobMeta> = {
  clean: {
    emoji: '🧹', label: 'Clean-up shift', clean: true,
    shops: ['diner', 'bar', 'laundry', 'gym', 'barber', 'corner'],
    pay: [75, 115], trust: 6, hours: 24,
  },
  haul: {
    emoji: '📦', label: 'Crate haul', clean: true,
    shops: ['corner', 'garden', 'diner', 'liquor', 'print', 'streetwear', 'garage'],
    pay: [110, 165], trust: 5, hours: 24,
  },
  flyer: {
    emoji: '🪧', label: 'Flyer run', clean: true,
    shops: ['records', 'streetwear', 'tattoo', 'bar', 'arcade', 'gym', 'cycles'],
    pay: [85, 125], trust: 5, hours: 24,
  },
  watch: {
    emoji: '🛡️', label: 'Door watch shift', clean: true,
    shops: ['bar', 'liquor', 'diner', 'corner', 'arcade'],
    pay: [120, 170], trust: 6, hours: 20,
  },
  repo: {
    emoji: '🚗', label: 'Repo job', clean: false,
    shops: ['garage', 'chop', 'pawn', 'checks'],
    pay: [260, 420], trust: 7, hours: 30,
  },
  sabotage: {
    emoji: '✂️', label: 'Quiet sabotage', clean: false,
    shops: ['bar', 'pawn', 'chop', 'liquor', 'streetwear', 'phones', 'video'],
    pay: [210, 320], trust: 6, hours: 24,
  },
  drop: {
    emoji: '🎒', label: 'Alley dead drop', clean: false,
    shops: ['corner', 'bar', 'laundry', 'pawn', 'tattoo', 'garage'],
    pay: [155, 240], trust: 5, hours: 20,
  },
  papers: {
    emoji: '📄', label: 'Serve legal papers', clean: true,
    shops: [],
    pay: [140, 210], trust: 6, hours: 36,
  },
  tail: {
    emoji: '👁️', label: 'Tail & watch', clean: false,
    shops: [],
    pay: [220, 340], trust: 6, hours: 28,
  },
};

export const MAX_SIDE_JOBS = 4;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const sideJobsOf = (sim: Sim): SideJobsState => sim.state.x.sidejobs;

const REPO_CARS: readonly CarKind[] = ['sedan', 'hatch', 'coupe', 'wagon', 'pickup', 'executive'];
const REPO_COLORS = [0x9a2a2a, 0x264b78, 0x2f5e3e, 0xd4a438, 0x2c2e34, 0xd8d4cc, 0x5c3a6e];

/** Picks a nearby commercial lot distinct from `fromLot`. */
function nearbyShop(sim: Sim, fromLot: number, rng: Rng, minDist = 45, maxDist = 280): number {
  const at = lotPoint(sim.city.lots[lotOf(fromLot)], 0);
  const list = sim.state.biz
    .filter(b => b.lot !== fromLot && b.status !== 'shut' && b.faction <= 0 && sim.kind(b) !== 'bank' && sim.kind(b) !== 'home')
    .map(b => {
      const p = lotPoint(sim.city.lots[lotOf(b.lot)], 0);
      return { lot: b.lot, d: Math.hypot(p.x - at.x, p.z - at.z) };
    })
    .filter(x => x.d >= minDist && x.d <= maxDist)
    .sort((a, b) => a.d - b.d);
  if (list.length) return rng.pick(list.slice(0, 12)).lot;
  const fallback = sim.state.biz.find(b => b.lot !== fromLot && b.status !== 'shut' && sim.kind(b) !== 'home');
  return fallback ? fallback.lot : fromLot;
}

/** Picks `count` street/curb spots near `fromLot` for flyer runs. */
function streetSpots(sim: Sim, fromLot: number, count: number, rng: Rng): JobSpot[] {
  const at = lotPoint(sim.city.lots[lotOf(fromLot)], 0);
  const candidates = sim.city.lots
    .filter(l => l.id !== fromLot && !l.mark && !l.slant && !l.grown)
    .map(l => {
      const p = lotPoint(l, -1.6);
      return { x: p.x, z: p.z, d: Math.hypot(p.x - at.x, p.z - at.z) };
    })
    .filter(q => q.d >= 24 && q.d <= 170);
  const out: JobSpot[] = [];
  for (const q of rng.shuffle(candidates)) {
    if (out.every(o => dist2(o.x, o.z, q.x, q.z) > 22 * 22)) {
      out.push({ x: q.x, z: q.z, done: false });
      if (out.length >= count) break;
    }
  }
  while (out.length < count) {
    const a = (out.length / count) * Math.PI * 2;
    out.push({ x: at.x + Math.cos(a) * 30, z: at.z + Math.sin(a) * 30, done: false });
  }
  return out;
}

/** Picks an alley or quiet back-lot spot for a dead drop. */
function alleySpot(sim: Sim, fromLot: number, rng: Rng): JobSpot {
  const at = lotPoint(sim.city.lots[lotOf(fromLot)], 0);
  const alleys = sim.city.alleys
    .map(a => ({ x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 }))
    .filter(p => { const d = Math.hypot(p.x - at.x, p.z - at.z); return d >= 45 && d <= 260; });
  if (alleys.length) return { ...rng.pick(alleys), done: false };
  const lot = nearbyShop(sim, fromLot, rng, 55, 220);
  const p = lotPoint(sim.city.lots[lotOf(lot)], -2);
  return { x: p.x, z: p.z, done: false };
}

/** Returns which side job kinds a shopkeeper can offer today. */
export function shopSideJobs(sim: Sim, kind: BizKind, p: Person): SideJobKind[] {
  if (p.rel < -4) return [];
  const clean = keepsClean(sim, p);
  const pool = (Object.keys(SIDE_JOB_META) as SideJobKind[]).filter(k => {
    const m = SIDE_JOB_META[k];
    if (!m.shops.includes(kind)) return false;
    if (clean && !m.clean) return false;
    return true;
  });
  if (!pool.length) return [];
  // Deterministically offer up to 2 distinct side jobs per shop per day.
  const rng = new Rng(hashSeed(`sideoffer ${sim.state.seed} ${p.id} ${sim.state.day}`));
  return rng.shuffle(pool).slice(0, Math.min(2, pool.length));
}

/** Starts a new side job of `kind` from `giver`. */
export function takeSideJob(
  sim: Sim,
  kind: SideJobKind,
  opts: { giver?: Person; giverName: string; giverLot: number },
): Result & { job?: SideJob } {
  const S = sideJobsOf(sim);
  if (S.list.length >= MAX_SIDE_JOBS) return no(`Finish one of your active side jobs first (max ${MAX_SIDE_JOBS}).`);
  const giverId = opts.giver?.id ?? -1;
  const key = `${giverId}:${kind}`;
  if (S.takenDay[key] === sim.state.day) return no(`You already took a ${SIDE_JOB_META[kind].label.toLowerCase()} from ${opts.giverName} today.`);
  if (S.list.some(j => j.giver === giverId && j.kind === kind)) return no('You already have this job active.');

  const meta = SIDE_JOB_META[kind];
  const rng = new Rng(hashSeed(`sidejob ${sim.state.seed} ${S.nextId} ${sim.state.day} ${kind}`));
  const basePay = rng.int(meta.pay[0], meta.pay[1]);
  const pay = Math.round(basePay * sim.bend('job', opts.giver, opts.giverLot));
  const id = S.nextId++;
  const due = sim.now() + meta.hours;
  const fromLot = lotOf(opts.giverLot);

  let job: SideJob;

  if (kind === 'clean') {
    job = {
      id, kind, giver: giverId, giverName: opts.giverName, giverLot: fromLot, targetLot: fromLot,
      progress: 0, need: 4, pay, trust: meta.trust, due, done: false, clean: true,
      title: `Clean up ${sim.lotName(fromLot)}`,
      hint: `Go inside ${sim.lotName(fromLot)} and clean all 4 mess spots (press E or use mop/broom).`,
    };
  } else if (kind === 'haul') {
    const pickup = nearbyShop(sim, fromLot, rng, 65, 280);
    job = {
      id, kind, giver: giverId, giverName: opts.giverName, giverLot: fromLot, targetLot: fromLot, fromLot: pickup,
      pickedUp: false, progress: 0, need: 2, pay, trust: meta.trust, due, done: false, clean: true,
      title: `Haul crates to ${sim.lotName(fromLot)}`,
      hint: `Pick up the 2 supply crates outside ${sim.lotName(pickup)} and bring them to ${sim.lotName(fromLot)}.`,
    };
  } else if (kind === 'flyer') {
    const spots = streetSpots(sim, fromLot, 4, rng);
    job = {
      id, kind, giver: giverId, giverName: opts.giverName, giverLot: fromLot, targetLot: fromLot, spots,
      progress: 0, need: spots.length, pay, trust: meta.trust, due, done: false, clean: true,
      title: `Flyer run for ${sim.lotName(fromLot)}`,
      hint: `Paste promo flyers at all ${spots.length} marked street spots around the neighborhood.`,
    };
  } else if (kind === 'watch') {
    job = {
      id, kind, giver: giverId, giverName: opts.giverName, giverLot: fromLot, targetLot: fromLot,
      progress: 0, need: 45, pay, trust: meta.trust, due, done: false, clean: true,
      title: `Door watch at ${sim.lotName(fromLot)}`,
      hint: `Hold down the entrance at ${sim.lotName(fromLot)} for your shift (45s) and handle any troublemaker.`,
    };
  } else if (kind === 'repo') {
    const spotLot = nearbyShop(sim, fromLot, rng, 90, 320);
    const carPt = lotPoint(sim.city.lots[lotOf(spotLot)], -3.5);
    const carKind = rng.pick(REPO_CARS), carColor = rng.pick(REPO_COLORS);
    job = {
      id, kind, giver: giverId, giverName: opts.giverName, giverLot: fromLot, targetLot: fromLot,
      carKind, carColor, carX: carPt.x, carZ: carPt.z,
      progress: 0, need: 1, pay, trust: meta.trust, due, done: false, clean: false,
      title: `Repo ${carKind} for ${sim.lotName(fromLot)}`,
      hint: `Find the parked ${carKind} near ${sim.lotName(spotLot)}, boost it, and drive it back to ${sim.lotName(fromLot)}.`,
    };
  } else if (kind === 'sabotage') {
    const target = nearbyShop(sim, fromLot, rng, 55, 260);
    job = {
      id, kind, giver: giverId, giverName: opts.giverName, giverLot: fromLot, targetLot: target,
      progress: 0, need: 1, pay, trust: meta.trust, due, done: false, clean: false,
      title: `Sabotage ${sim.lotName(target)}`,
      hint: `Slip into ${sim.lotName(target)} and cut their camera/breaker box without getting caught.`,
    };
  } else if (kind === 'drop') {
    const spot = alleySpot(sim, fromLot, rng);
    job = {
      id, kind, giver: giverId, giverName: opts.giverName, giverLot: fromLot, targetLot: fromLot, spots: [spot],
      progress: 0, need: 1, pay, trust: meta.trust, due, done: false, clean: false,
      title: `Alley dead drop for ${opts.giverName}`,
      hint: 'Take the package to the marked alley spot and stash it out of sight of police.',
    };
  } else if (kind === 'papers') {
    const candidates = sim.state.people.filter(q => q.job === 'street' && !q.crew && q.id !== giverId && livesAt(sim, q) !== null);
    const target = candidates.length ? rng.pick(candidates) : undefined;
    if (!target) return no('No one on the docket to serve right now.');
    expectAt(sim, target);
    const meetAt = meetingLot(sim, target);
    job = {
      id, kind, giver: giverId, giverName: opts.giverName, giverLot: fromLot, targetLot: meetAt, targetPerson: target.id,
      progress: 0, need: 1, pay, trust: meta.trust, due, done: false, clean: true,
      title: `Serve papers to ${sim.name(target)}`,
      hint: `Track down ${sim.name(target)} at ${sim.lotName(meetAt)} (${sim.directions(meetAt)}) and hand over the legal notice.`,
    };
  } else {
    // tail
    const startLot = nearbyShop(sim, fromLot, rng, 55, 220);
    const endLot = nearbyShop(sim, startLot, rng, 80, 260);
    const a = lotPoint(sim.city.lots[lotOf(startLot)], -2), b = lotPoint(sim.city.lots[lotOf(endLot)], -2);
    job = {
      id, kind, giver: giverId, giverName: opts.giverName, giverLot: fromLot, targetLot: startLot,
      spots: [{ x: a.x, z: a.z, done: false }, { x: b.x, z: b.z, done: false }],
      progress: 0, need: 25, pay, trust: meta.trust, due, done: false, clean: false,
      title: `Tail target near ${sim.lotName(startLot)}`,
      hint: `Spot the target outside ${sim.lotName(startLot)} and follow them from 8–32m without blowing cover (25s).`,
    };
  }

  S.takenDay[key] = sim.state.day;
  S.list.push(job);
  return { ok: true, text: `${job.title} — ${money(job.pay)}. Tracked in your Jobs menu.`, job };
}

/** Claims payout & trust for a completed side job (or auto-completes on site). */
export function claimSideJob(sim: Sim, id: number): Result {
  const S = sideJobsOf(sim);
  const idx = S.list.findIndex(j => j.id === id);
  if (idx < 0) return no('Job no longer active.');
  const j = S.list[idx];
  if (!j.done) return no('Finish the job first.');
  S.list.splice(idx, 1);
  sim.state.dirty += j.pay;
  sim.bump('jobs');
  sim.bump('earned', j.pay);
  if (j.giver >= 0 && sim.state.people[j.giver]) {
    sim.feel(sim.state.people[j.giver], j.trust, `Completed ${SIDE_JOB_META[j.kind].label.toLowerCase()}`);
  }
  return ok(`Paid ${money(j.pay)} for ${j.title.toLowerCase()}.${j.giver >= 0 ? ` (+${j.trust} trust)` : ''}`);
}

/** Marks a side job failed/cancelled. */
export function failSideJob(sim: Sim, id: number, reason: string) {
  const S = sideJobsOf(sim);
  const idx = S.list.findIndex(j => j.id === id);
  if (idx < 0) return;
  const j = S.list[idx];
  S.list.splice(idx, 1);
  if (j.giver >= 0 && sim.state.people[j.giver]) {
    sim.feel(sim.state.people[j.giver], -4, `Blew ${SIDE_JOB_META[j.kind].label.toLowerCase()}`);
  }
  sim.say(`Job failed: ${j.title} — ${reason}`, 'bad');
}

export const sidejobs = {
  fresh: (): SideJobsState => ({ list: [], nextId: 1, takenDay: {} }),
  hour(sim) {
    const S = sideJobsOf(sim), now = sim.now();
    for (let i = S.list.length - 1; i >= 0; i--) {
      const j = S.list[i];
      if (!j.done && now >= j.due) {
        S.list.splice(i, 1);
        if (j.giver >= 0 && sim.state.people[j.giver]) {
          sim.feel(sim.state.people[j.giver], -4, 'Let a side job expire');
        }
        sim.say(`Side job expired: ${j.title}`, 'bad');
      }
    }
  },
} satisfies Feature<SideJobsState>;
