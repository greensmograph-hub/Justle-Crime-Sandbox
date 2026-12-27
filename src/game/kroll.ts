/**
 * Scenario street encounters (including Agent Kroll in War For The City).
 * Reads active encounters from `sim.state.x.scenario.encounters` (with fallback to legacy `run.agent`).
 */
import { dist2 } from '../core/rng';
import { pressFile } from '../sim/feds';
import { getEncounter } from '../sim/scenarioBlocks';
import type { EncounterState } from '../sim/scenarioTypes';
import type { Sim } from '../sim/sim';
import { warNow } from '../sim/war';
import { lotPoint } from '../world/city';
import type { Play } from './features';
import type { Game } from './game';
import { outside } from './rivals';

const NEAR = 45, FAR = 62, SIGHT = 12;

function activeEncounters(sim: Sim): EncounterState[] {
  const r = sim.state.x.scenario;
  const list: EncounterState[] = [];
  if (r.encounters) {
    for (const enc of Object.values(r.encounters)) {
      if (!enc.down && (!enc.onlyDuringWar || warNow(sim))) list.push(enc);
    }
  } else if (r.agent && !r.agent.down && warNow(sim)) {
    const legacy = getEncounter(sim, 'agent');
    if (legacy) list.push(legacy);
  }
  return list;
}

export function encounterDown(sim: Sim, enc: EncounterState) {
  const r = sim.state.x.scenario;
  if (enc.down) return;
  enc.down = sim.state.day;
  if (r.encounters?.[enc.id]) r.encounters[enc.id].down = sim.state.day;
  if (enc.id === 'agent' && r.agent) r.agent.down = sim.state.day;
  if (enc.stopRecurring) {
    if (r.recurring) r.recurring = r.recurring.filter(q => q.id !== enc.stopRecurring);
    if (enc.stopRecurring === 'leash') delete r.leash;
  }
  if (enc.fileOnDown > 0) {
    pressFile(sim, Math.min(100, sim.state.x.feds.file + enc.fileOnDown), enc.fileReason ?? `${enc.name}, put down in a street fight`);
  }
  if (enc.downMessage) sim.say(enc.downMessage, 'good');
}

export function krollOut(g: Game) {
  const active = activeEncounters(g.sim);
  const activeKeys = new Set(active.map(e => (e.id === 'agent' ? 'kroll' : `enc:${e.id}`)));

  // Clean up despawned encounters that are no longer active
  g.crowd.list = g.crowd.list.filter(m => {
    if (!m.kept) return true;
    const isLegacyKroll = m.kept === 'kroll' || m.kept === 'krollside';
    const isEnc = m.kept.startsWith('enc:');
    if (!isLegacyKroll && !isEnc) return true;
    if (m.mode === 'down') return true;
    const baseKey = isLegacyKroll ? 'kroll' : m.kept.replace(/:side$/, '');
    return activeKeys.has(baseKey);
  });

  for (const enc of active) {
    const key = enc.id === 'agent' ? 'kroll' : `enc:${enc.id}`;
    const sideKey = enc.id === 'agent' ? 'krollside' : `enc:${enc.id}:side`;
    const there = g.crowd.list.filter(q => q.kept === key || q.kept === sideKey);
    const q = lotPoint(g.city.lots[enc.lot], 0);
    const d = Math.hypot(q.x - g.player.x, q.z - g.player.z);

    if (there.some(m => m.kept === key && m.mode === 'down')) {
      encounterDown(g.sim, enc);
      continue;
    }
    if (d > FAR) {
      g.crowd.list = g.crowd.list.filter(m => (m.kept !== key && m.kept !== sideKey) || m.mode === 'down');
      continue;
    }
    if (!there.length && d < NEAR) {
      const count = 1 + enc.friends;
      for (let i = 0; i < count; i++) {
        const side = -4.2 - i * 1.4;
        const m = outside(g, enc.lot, side, 0, i ? sideKey : key, 2 + (i % 2));
        m.arms = enc.arms;
        m.title = i ? enc.friendTitle : enc.name;
        if (!i) m.hp = enc.hp;
      }
      continue;
    }
    for (const m of there) {
      if (m.mode === 'stand' && Math.abs(m.y - g.player.y) < 1.5 && dist2(m.x, m.z, g.player.x, g.player.z) < SIGHT ** 2 && g.weapon && !g.sheltered()) {
        m.mode = 'fight';
      }
    }
  }
}

const thinking = new WeakMap<Game, number>();
export const krollPlay: Play = {
  step(g, dt) {
    const t = (thinking.get(g) ?? 0) - dt;
    if (t > 0) { thinking.set(g, t); return; }
    thinking.set(g, 0.5);
    krollOut(g);
  },
  markers(g) {
    const marks: { x: number; y: number; z: number; kind: 'mark' }[] = [];
    for (const enc of activeEncounters(g.sim)) {
      const q = lotPoint(g.city.lots[enc.lot], -2);
      marks.push({ x: q.x, y: 2.4, z: q.z, kind: 'mark' });
    }
    return marks;
  },
};
