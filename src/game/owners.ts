import { dist2, hashSeed } from '../core/rng';
import { dexterity } from '../sim/needs';
import {
  completeFixJob,
  ownerTodayLot,
  ownerVisitingNow,
  ownersOf,
  repairGearMods,
  severityLabel,
} from '../sim/owners';
import type { Job } from '../sim/sim';
import { lotPoint } from '../world/city';
import { REPAIR_NAMES, Repair } from './handyRules';
import { Handy } from '../ui/handy';
import type { Play } from './features';
import type { Game } from './game';

/** Launches the Handy repair mini-game for a 'fix' ped job (shopkeeper or property owner). */
export function startFixJob(g: Game, j: Job) {
  if (j.kind !== 'fix' || j.done) return;
  const fault = j.fault ?? 'fuses';
  const sev = j.sev ?? 1;
  const { steadyBonus, mods } = repairGearMods(g.sim, fault, sev);
  const steady = dexterity(g.sim) + steadyBonus;
  const rules = new Repair(fault, hashSeed(`fix:${g.sim.state.seed}:${j.id}:${g.sim.state.day}`), steady, mods);
  const title = `${REPAIR_NAMES[fault]} (${severityLabel(sev)})`;
  g.startMini(new Handy(rules, title, (n, v) => g.sfx(n, v)), o => {
    if (o === 'won') {
      const r = completeFixJob(g.sim, j, rules.score);
      if (r.ok) { g.sfx('cash', 0.7); g.hooks.toast(r.text, 'good'); }
    } else if (o === 'lost') {
      g.hooks.toast('Repair botched — take a breather or grab better tools and try again.', 'bad');
    }
  });
}

let tick = 0;

/** Spawns Property Owner peds outside their building of the day during visiting hours (9 AM – 6 PM). */
export const ownersPlay: Play = {
  step(g, dt) {
    if ((tick -= dt) > 0) return;
    tick = 1.0;
    const { sim } = g, p = g.player;
    const open = ownerVisitingNow(sim);
    for (const o of ownersOf(sim).list) {
      const key = `owner:${o.who}`;
      const existing = g.crowd.list.find(a => a.kept === key);
      const lot = ownerTodayLot(sim, o);
      const spot = lotPoint(g.city.lots[lot], 1.6);
      const near = open && dist2(spot.x, spot.z, p.x, p.z) < 62 ** 2;
      if (!near) {
        if (existing && dist2(existing.x, existing.z, p.x, p.z) > 72 ** 2) {
          g.crowd.list = g.crowd.list.filter(a => a !== existing);
        } else if (existing && !open && dist2(existing.x, existing.z, p.x, p.z) > 25 ** 2) {
          g.crowd.list = g.crowd.list.filter(a => a !== existing);
        }
        continue;
      }
      if (existing) {
        // Move if the day rolled over and they rotated to another building.
        if (existing.lot !== lot && dist2(existing.x, existing.z, p.x, p.z) > 24 ** 2) {
          existing.x = spot.x; existing.z = spot.z; existing.lot = lot;
        }
        continue;
      }
      const person = sim.state.people[o.who];
      if (!person) continue;
      const a = g.crowd.make('civ', spot.x, spot.z, person);
      a.kept = key;
      a.role = 'owner';
      a.lot = lot;
      a.title = o.uptown ? 'property owner' : 'landlord';
      a.wears = o.uptown
        ? { top: 'suit', topColor: 0x262c38, bottom: 'slacks', bottomColor: 0x20242e, shoe: 'loafer', shoes: 0x2a1c14, watch: 0xd8b048 }
        : { top: 'leather', topColor: 0x3c2e26, bottom: 'slacks', bottomColor: 0x2e3038, shoe: 'loafer', shoes: 0x201c1a };
      a.pose = { clip: 'wait' };
    }
  },
};
