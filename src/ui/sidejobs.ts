/**
 * UI offers, HUD progress readouts, and specialist job rows for the 9 expanded side jobs.
 */
import type { Game } from '../game/game';
import { servePapers } from '../game/sidejobs';
import { money, type Person } from '../sim/sim';
import {
  SIDE_JOB_META,
  claimSideJob,
  shopSideJobs,
  sideJobsOf,
  takeSideJob,
  type SideJob,
  type SideJobKind,
} from '../sim/sidejobs';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Row } from './panel';

/** Computes the current map waypoint for a side job. */
export function sideJobSpot(g: Game, j: SideJob): { x: number; z: number; label: string } {
  if (j.kind === 'haul' && !j.pickedUp && j.fromLot !== undefined) {
    return { ...lotPoint(g.city.lots[lotOf(j.fromLot)], 0), label: `Pickup (${g.sim.lotName(j.fromLot)})` };
  }
  if ((j.kind === 'flyer' || j.kind === 'drop') && j.spots) {
    const next = j.spots.find(s => !s.done) ?? j.spots[0];
    if (next) return { x: next.x, z: next.z, label: j.kind === 'flyer' ? 'Flyer spot' : 'Dead drop' };
  }
  if (j.kind === 'repo' && j.carX !== undefined && j.carZ !== undefined) {
    return { x: j.carX, z: j.carZ, label: `Repo ${j.carKind ?? 'car'}` };
  }
  if (j.kind === 'tail' && j.spots?.[0]) {
    return { x: j.spots[0].x, z: j.spots[0].z, label: 'Tail target' };
  }
  return { ...lotPoint(g.city.lots[lotOf(j.targetLot)], 0), label: g.sim.lotName(j.targetLot) };
}

/** Reusable specialist job offer rows (for Lawyers, Property Owners, Info Brokers). */
export function specialistSideJobRows(
  g: Game,
  kinds: readonly SideJobKind[],
  opts: { giver?: Person; giverName: string; giverLot: number; heading?: string },
): Row[] {
  const { sim } = g, S = sideJobsOf(sim), giverId = opts.giver?.id ?? -1;
  const rows: Row[] = [];
  for (const kind of kinds) {
    const active = S.list.find(j => j.giver === giverId && j.kind === kind);
    if (active) {
      if (active.done) {
        rows.push({
          label: `Collect ${money(active.pay)} · ${SIDE_JOB_META[kind].label}`,
          main: true,
          run: () => { const r = claimSideJob(sim, active.id); if (r.ok) g.sfx('cash'); return r; },
        });
      }
      continue;
    }
    const takenToday = S.takenDay[`${giverId}:${kind}`] === sim.state.day;
    const meta = SIDE_JOB_META[kind];
    rows.push({
      label: `${meta.emoji} ${meta.label} (${money(meta.pay[0])}–${money(meta.pay[1])})`,
      note: takenToday ? 'Already did one today' : `${meta.clean ? 'Honest work' : 'Quiet street work'} · +${meta.trust} trust`,
      off: takenToday,
      run: () => {
        const r = takeSideJob(sim, kind, opts);
        if (r.ok && r.job) {
          g.waypoint = sideJobSpot(g, r.job);
          g.sfx('pickup');
        }
        return r;
      },
    });
  }
  if (!rows.length) return [];
  return opts.heading ? [{ h: opts.heading, tone: 'goal' }, ...rows] : rows;
}

export const sideJobsScreen: Screen = {
  shop(g, b, p) {
    if (b.owner !== p.id || b.faction > 0) return [];
    const kinds = shopSideJobs(g.sim, g.sim.kind(b), p);
    if (!kinds.length) return [];
    return specialistSideJobRows(g, kinds, {
      giver: p,
      giverName: g.sim.name(p),
      giverLot: b.lot,
      heading: 'Extra work',
    });
  },

  talk(g, p, a) {
    const job = sideJobsOf(g.sim).list.find(j => !j.done && j.kind === 'papers' && j.targetPerson === p.id);
    if (!job) return [];
    return [
      { h: 'Legal notice', tone: 'goal' },
      {
        label: `📄 Serve legal papers to ${p.first}`,
        main: true,
        run: () => {
          servePapers(g, job, a);
          return `Served papers to ${g.sim.name(p)}. Collect ${money(job.pay)} in Jobs.`;
        },
      },
    ];
  },

  hud(g) {
    const out: { text: string; tone?: 'goal' | 'cash' | 'bad' }[] = [];
    for (const j of sideJobsOf(g.sim).list) {
      if (j.done) continue;
      if (j.kind === 'watch' && j.progress > 0) {
        out.push({ text: `Door watch: ${Math.floor(j.progress)}s / ${j.need}s`, tone: 'goal' });
      } else if (j.kind === 'tail' && j.progress > 0) {
        out.push({ text: `Tailing target: ${Math.floor(j.progress)}s / ${j.need}s`, tone: 'goal' });
      }
    }
    return out;
  },
};
