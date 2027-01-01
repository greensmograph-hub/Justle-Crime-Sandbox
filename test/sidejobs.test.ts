import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import {
  SIDE_JOB_META,
  claimSideJob,
  sideJobsOf,
  takeSideJob,
  type SideJobKind,
} from '../src/sim/sidejobs';
import { entries } from '../src/ui/jobs';
import type { Game } from '../src/game/game';

const ALL_KINDS: SideJobKind[] = ['clean', 'haul', 'flyer', 'watch', 'repo', 'sabotage', 'drop', 'papers', 'tail'];

describe('0.93.1 Expanded City Side Jobs (all 9 types)', () => {
  it('can create, track in Jobs menu, complete, and claim payout for every job kind', () => {
    const sim = new Sim(9310);
    const owner = sim.state.people.find(p => p.job === 'owner' && sim.bizAt(p.lot))!;
    const g = { sim, city: sim.city, waypoint: null } as unknown as Game;

    for (const kind of ALL_KINDS) {
      const res = takeSideJob(sim, kind, { giver: owner, giverName: sim.name(owner), giverLot: owner.lot });
      expect(res.ok, `failed to take ${kind}: ${res.text}`).toBe(true);
      const j = res.job!;
      expect(j.kind).toBe(kind);
      expect(j.pay).toBeGreaterThan(0);

      // Visible as a job chip in the Jobs menu
      const chip = entries(g).find(e => e.id === `sj_${j.id}`);
      expect(chip, `missing job chip for ${kind}`).toBeTruthy();
      expect(chip!.emoji).toBe(SIDE_JOB_META[kind].emoji);
      expect(chip!.at).toBeTruthy();

      // Complete and claim payout
      j.progress = j.need;
      j.done = true;
      const before = sim.state.dirty;
      const claim = claimSideJob(sim, j.id);
      expect(claim.ok).toBe(true);
      expect(sim.state.dirty).toBe(before + j.pay);
      expect(sideJobsOf(sim).list.find(x => x.id === j.id)).toBeUndefined();
    }
  });
});
