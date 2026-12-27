/**
 * Scenario Events engine and live world-modifier queries.
 *
 * Stacking rules when multiple active events modify the same thing:
 * - Multipliers (price, demand, supply cost, heat gain, footfall, nightlife, job pay, raid chance):
 *   multiply together, clamped to [0.1, 5.0].
 * - Additive values (extra cops, daily heat drift, boss opinion offset, goal target delta):
 *   sum together.
 * - Booleans / restrictions (shop closed, curfew, supply shortage, raids paused, law gaming/commission):
 *   logical OR (applies if any active event enforces it).
 * - Temporary law item lists (legal vs banned):
 *   union of legal items, union of banned items; if both legalize and ban the same item, ban wins.
 * - Goal text/hint overrides:
 *   most recently started active event wins.
 */
import { clamp, dist2, hashSeed, Rng } from '../core/rng';
import { lotOf, lotPoint, type BizKind } from '../world/city';
import type { Gang, Item } from './data';
import type { Bend } from './features';
import type { Rules } from './laws';
import { note as recordNotice } from './notices';
import { within } from './schedule';
import {
  applyOneShotEffect,
  evalCondition,
  isOngoingEffect,
  pickGangByRule,
  renderText,
  resolveGangRef,
} from './scenarioBlocks';
import { scenarioDefOf } from './scenarioRegistry';
import type {
  ActiveEventState,
  EventMessage,
  EventScope,
  EventTracker,
  OneShotEffect,
  OngoingEventEffect,
  ScenarioEvent,
  ScenarioFile,
} from './scenarioTypes';
import type { Biz, Sim } from './sim';
import { cousin } from './story';

const MULT_MIN = 0.1;
const MULT_MAX = 5.0;
const clampMult = (n: number) => clamp(n, MULT_MIN, MULT_MAX);

const runOf = (sim: Sim) => sim.state.x.scenario;

function activeDef(sim: Sim): ScenarioFile | undefined {
  const r = runOf(sim);
  return r.id ? scenarioDefOf(r.id, r.length) : undefined;
}

/** Resolves an EventScope into a concrete persisted scope object. */
export function resolveScope(sim: Sim, scope?: EventScope): ActiveEventState['scope'] {
  if (!scope || scope.type === 'city') return { kind: 'city', label: 'the city' };
  if (scope.type === 'district' || scope.type === 'exceptDistrict') {
    let d = sim.district(sim.city.home);
    if (typeof scope.district === 'number') {
      d = clamp(scope.district, 0, sim.city.districts.length - 1);
    } else if (scope.district !== 'home') {
      const idx = sim.city.districts.findIndex(q => q.kind === scope.district);
      if (idx >= 0) d = idx;
    }
    const name = sim.city.districts[d]?.name ?? 'the district';
    return {
      kind: scope.type,
      district: d,
      label: scope.type === 'exceptDistrict' ? `everywhere outside ${name}` : name,
    };
  }
  if (scope.type === 'gangTurf') {
    const g = resolveGangRef(sim, scope.gang) ?? pickGangByRule(sim, 'strongest');
    return { kind: 'gangTurf', gang: g, label: g ? `${sim.factionName(g)} turf` : 'gang turf' };
  }
  // shop
  let lot: number | undefined;
  if (scope.shop === 'cousin') {
    lot = cousin(sim)?.lot;
  } else if (scope.shop === 'nearestHome') {
    const home = lotPoint(sim.city.lots[sim.city.home], 0);
    const gap = (l: number) => { const p = lotPoint(sim.city.lots[l], 0); return dist2(p.x, p.z, home.x, home.z); };
    lot = sim.state.biz.filter(b => b.lot < 1000 && b.lot !== sim.city.home && b.status !== 'shut').sort((a, b) => gap(a.lot) - gap(b.lot))[0]?.lot;
  } else {
    const home = lotPoint(sim.city.lots[sim.city.home], 0);
    const gap = (l: number) => { const p = lotPoint(sim.city.lots[l], 0); return dist2(p.x, p.z, home.x, home.z); };
    lot = sim.state.biz.filter(b => b.lot < 1000 && sim.kind(b) === scope.shop && b.status !== 'shut').sort((a, b) => gap(a.lot) - gap(b.lot))[0]?.lot;
  }
  return { kind: 'shop', lot, label: lot !== undefined ? sim.lotName(lot) : 'a local shop' };
}

/** Districts covered by an active event's scope (used by heatPerDay and extraCops). */
export function scopeDistricts(sim: Sim, scope: ActiveEventState['scope']): number[] {
  const all = sim.city.districts.map((_, i) => i);
  if (scope.kind === 'city') return all;
  if (scope.kind === 'district') return scope.district !== undefined ? [scope.district] : [];
  if (scope.kind === 'exceptDistrict') return scope.district !== undefined ? all.filter(d => d !== scope.district) : all;
  if (scope.kind === 'shop') return scope.lot !== undefined ? [sim.district(scope.lot)] : [];
  // gangTurf: districts containing a corner controlled by the gang or a shop belonging to the gang
  if (scope.gang === undefined) return [];
  const set = new Set<number>();
  for (const c of sim.city.corners) if (sim.control(c.id) === scope.gang) set.add(c.district);
  for (const b of sim.state.biz) if (b.faction === scope.gang) set.add(sim.district(b.lot));
  return [...set];
}

export function inScopeDistrict(sim: Sim, scope: ActiveEventState['scope'], district: number): boolean {
  if (scope.kind === 'city') return true;
  if (scope.kind === 'district') return scope.district === district;
  if (scope.kind === 'exceptDistrict') return scope.district !== district;
  if (scope.kind === 'shop') return scope.lot !== undefined && sim.district(scope.lot) === district;
  return scopeDistricts(sim, scope).includes(district);
}

/** Tests whether a business or lot falls inside an active event's scope. */
export function inScopeBiz(sim: Sim, scope: ActiveEventState['scope'], b: Biz): boolean {
  if (scope.kind === 'city') return true;
  if (scope.kind === 'district') return sim.district(b.lot) === scope.district;
  if (scope.kind === 'exceptDistrict') return sim.district(b.lot) !== scope.district;
  if (scope.kind === 'gangTurf') {
    if (scope.gang === undefined) return false;
    return b.faction === scope.gang || sim.control(sim.lot(b).corner) === scope.gang;
  }
  return scope.lot !== undefined && lotOf(b.lot) === lotOf(scope.lot);
}

export function inScopeLot(sim: Sim, scope: ActiveEventState['scope'], lot?: number): boolean {
  if (scope.kind === 'city') return true;
  if (lot === undefined) return false;
  if (scope.kind === 'district') return sim.district(lot) === scope.district;
  if (scope.kind === 'exceptDistrict') return sim.district(lot) !== scope.district;
  if (scope.kind === 'shop') return scope.lot !== undefined && lotOf(lot) === lotOf(scope.lot);
  if (scope.kind === 'gangTurf') {
    if (scope.gang === undefined) return false;
    const corner = sim.city.lots[lotOf(lot)]?.corner;
    const biz = sim.bizAt(lot);
    return (biz?.faction === scope.gang) || (corner !== undefined && sim.control(corner) === scope.gang);
  }
  return false;
}

export function inScopeCorner(sim: Sim, scope: ActiveEventState['scope'], corner: number): boolean {
  if (scope.kind === 'city') return true;
  const c = sim.city.corners[corner];
  if (!c) return false;
  if (scope.kind === 'district') return c.district === scope.district;
  if (scope.kind === 'exceptDistrict') return c.district !== scope.district;
  if (scope.kind === 'gangTurf') return scope.gang !== undefined && sim.control(corner) === scope.gang;
  return scope.lot !== undefined && sim.city.lots[lotOf(scope.lot)]?.corner === corner;
}

function deliverMessage(sim: Sim, def: ScenarioFile, msg: EventMessage | undefined, scopeLabel: string) {
  if (!msg) return;
  const ctx = { title: def.title, scope: scopeLabel };
  if (msg.headline) sim.report(renderText(sim, msg.headline, ctx));
  if (msg.notice) {
    const text = renderText(sim, msg.notice.text, ctx);
    const tone = msg.notice.tone ?? 'info';
    sim.say(text, tone);
    recordNotice(sim.state, text, tone);
  }
  if (msg.call) {
    const r = runOf(sim);
    r.queuedScenes ??= [];
    r.queuedScenes.push({
      from: renderText(sim, msg.call.from, ctx),
      text: renderText(sim, msg.call.text, ctx),
    });
  }
}

/** Returns all currently active (eventState, eventDef) pairs for the running scenario. */
function activePairs(sim: Sim): { state: ActiveEventState; def: ScenarioEvent }[] {
  const r = runOf(sim);
  if (!r.events?.length) return [];
  const sc = activeDef(sim);
  if (!sc?.events?.length) return [];
  const out: { state: ActiveEventState; def: ScenarioEvent }[] = [];
  for (const st of r.events) {
    if (!st.active) continue;
    const def = sc.events.find(e => e.id === st.id);
    if (def) out.push({ state: st, def });
  }
  return out;
}

// ---------- Scheduling & Lifecycle ----------

function computeScheduledHour(sim: Sim, ev: ScenarioEvent, tracker: EventTracker): number | null {
  const r = runOf(sim);
  const tr = ev.start;

  // Repeats after the first occurrence
  if (tracker.count > 0) {
    if (!ev.repeat) return null;
    if (ev.repeat.maxTimes !== undefined && tracker.count >= ev.repeat.maxTimes) return null;
    if (ev.repeat.stopWhen && evalCondition(sim, ev.repeat.stopWhen)) return null;
    const interval = (ev.repeat.everyDays ?? 0) * 24 + (ev.repeat.everyHours ?? 0);
    if (interval <= 0 || tracker.lastStart === undefined) return null;
    return tracker.lastStart + interval;
  }

  switch (tr.type) {
    case 'dayHour':
      return tr.day * 24 + (tr.hour ?? 8);
    case 'randomDay': {
      if (tracker.scheduledAt !== undefined) return tracker.scheduledAt;
      const rng = new Rng(hashSeed(`event ${sim.state.seed} ${r.id} ${ev.id}`));
      const day = rng.int(tr.minDay, tr.maxDay);
      tracker.scheduledAt = day * 24 + (tr.hour ?? 8);
      return tracker.scheduledAt;
    }
    case 'onGoal': {
      const at = r.goalDoneAt?.[tr.goalId];
      if (at === undefined) return null;
      return at + (tr.afterDays ?? 0) * 24 + (tr.afterHours ?? 0);
    }
    case 'afterEvent': {
      const other = r.eventLog?.[tr.event];
      const base = tr.after === 'start' ? other?.lastStart : other?.lastEnd;
      if (base === undefined) return null;
      return base + (tr.afterDays ?? 0) * 24 + (tr.afterHours ?? 0);
    }
    case 'when':
      return evalCondition(sim, tr.condition) ? sim.now() : null;
  }
}

function startEvent(sim: Sim, sc: ScenarioFile, ev: ScenarioEvent, tracker: EventTracker) {
  const r = runOf(sim);
  r.events ??= [];
  const scope = resolveScope(sim, ev.scope);
  const now = sim.now();
  let endsAt: number | null = null;
  if (ev.duration.type === 'hours') endsAt = now + ev.duration.hours;
  else if (ev.duration.type === 'days') endsAt = now + ev.duration.days * 24;
  else if (ev.duration.type === 'once') endsAt = now;

  tracker.count++;
  tracker.lastStart = now;
  tracker.warned = false;

  // Apply one-shot effects immediately
  for (const ef of ev.effects) {
    if (!isOngoingEffect(ef)) applyOneShotEffect(sim, ef as OneShotEffect, scope);
  }
  deliverMessage(sim, sc, ev.onStart, scope.label);

  if (ev.duration.type === 'once') {
    tracker.lastEnd = now;
    for (const ef of ev.endEffects ?? []) applyOneShotEffect(sim, ef, scope);
    deliverMessage(sim, sc, ev.onEnd, scope.label);
    return;
  }

  r.events.push({
    id: ev.id,
    startedAt: now,
    endsAt,
    scope,
    active: true,
  });
}

function endEvent(sim: Sim, sc: ScenarioFile, st: ActiveEventState, ev: ScenarioEvent, tracker: EventTracker) {
  const now = sim.now();
  st.active = false;
  st.endedAt = now;
  tracker.lastEnd = now;
  // Despawn any temporary encounter placed by this event's effects if still up
  for (const ef of ev.effects) {
    if (ef.type === 'placeEncounter' && runOf(sim).encounters?.[ef.id] && !runOf(sim).encounters![ef.id].down) {
      delete runOf(sim).encounters![ef.id];
    }
  }
  for (const ef of ev.endEffects ?? []) applyOneShotEffect(sim, ef, st.scope);
  deliverMessage(sim, sc, ev.onEnd, st.scope.label);
}

/** Ends every active event immediately (used when a scenario run is won or lost). */
export function endAllActiveEvents(sim: Sim) {
  const r = runOf(sim);
  if (!r.id || !r.events?.length) return;
  const sc = activeDef(sim);
  r.eventLog ??= {};
  for (const st of r.events) {
    if (!st.active) continue;
    const ev = sc?.events?.find(e => e.id === st.id);
    if (!ev || !sc) {
      st.active = false;
      st.endedAt = sim.now();
      continue;
    }
    const tracker = (r.eventLog[ev.id] ??= { count: 1 });
    endEvent(sim, sc, st, ev, tracker);
  }
}

/** Called every sim hour to advance warnings, starts, and ends of scenario events. */
export function tickScenarioEventsHour(sim: Sim) {
  const r = runOf(sim);
  if (!r.id) return;
  const sc = activeDef(sim);
  if (!sc?.events?.length) return;
  r.events ??= [];
  r.eventLog ??= {};

  // If the run is already over, end all remaining active events (including "forever" and "until") and do not start new ones.
  if (r.won || r.lost) {
    endAllActiveEvents(sim);
    return;
  }

  const now = sim.now();

  // 1. Check active events for expiration / end condition.
  for (const st of r.events) {
    if (!st.active) continue;
    const ev = sc.events.find(e => e.id === st.id);
    if (!ev) { st.active = false; continue; }
    const tracker = (r.eventLog[ev.id] ??= { count: 1 });
    const expired = st.endsAt !== null && now >= st.endsAt;
    const condMet = ev.duration.type === 'until' && evalCondition(sim, ev.duration.condition);
    if (expired || condMet) endEvent(sim, sc, st, ev, tracker);
  }

  // 2. Check scheduled / triggered events for warnings and starts
  for (const ev of sc.events) {
    if (r.events.some(st => st.id === ev.id && st.active)) continue;
    const tracker = (r.eventLog[ev.id] ??= { count: 0 });
    const at = computeScheduledHour(sim, ev, tracker);
    if (at === null) continue;

    // Advance warning (if configured and we have a future scheduled hour)
    if (ev.warn && !tracker.warned && at > now) {
      const lead = (ev.warn.daysBefore ?? 0) * 24 + (ev.warn.hoursBefore ?? 0);
      if (lead > 0 && now >= at - lead) {
        if (!ev.start.onlyIf || evalCondition(sim, ev.start.onlyIf)) {
          const previewScope = resolveScope(sim, ev.scope);
          deliverMessage(sim, sc, ev.warn, previewScope.label);
          tracker.warned = true;
        }
      }
    }

    if (now >= at) {
      if (ev.start.onlyIf && !evalCondition(sim, ev.start.onlyIf)) {
        // Player condition not met at trigger time: skip this occurrence so fixed-day events don't fire late
        if (ev.start.type === 'dayHour' || ev.start.type === 'randomDay') {
          tracker.count++;
          tracker.lastStart = now;
          tracker.lastEnd = now;
        }
        continue;
      }
      startEvent(sim, sc, ev, tracker);
    }
  }
}

/** Called once a day for daily ongoing event drifts (heatPerDay, hostilityPerDay). */
export function tickScenarioEventsDay(sim: Sim) {
  for (const { state, def } of activePairs(sim)) {
    for (const ef of def.effects) {
      if (ef.type === 'extraPolice' && ef.heatPerDay) {
        for (const d of scopeDistricts(sim, state.scope)) {
          sim.state.heat[d] = clamp(sim.state.heat[d] + ef.heatPerDay, 0, 100);
        }
      }
      if (ef.type === 'gangMood' && ef.hostilityPerDay) {
        const gangs: Gang[] =
          ef.gang === 'all' || !ef.gang
            ? [1, 2, 3, 4]
            : (() => { const g = resolveGangRef(sim, ef.gang); return g ? [g] : []; })();
        for (const g of gangs) sim.state.hostility[g] = clamp(sim.state.hostility[g] + ef.hostilityPerDay, 0, 100);
      }
    }
  }
}

// ---------- Live World-Modifier Queries ----------

/** Price multiplier when the player sells to a shop (`sim.price`). */
export function eventPriceMult(sim: Sim, b: Biz, item: Item): number {
  let mult = 1;
  for (const { state, def } of activePairs(sim)) {
    if (!inScopeBiz(sim, state.scope, b)) continue;
    for (const ef of def.effects) {
      if (ef.type === 'modifyPrice' && (ef.side ?? 'sell') !== 'buy' && (!ef.items || ef.items.includes(item))) {
        mult *= ef.multiplier;
      }
    }
  }
  return clampMult(mult);
}

/** Price multiplier when selling on a corner (`cornerPrice`). */
export function eventCornerPriceMult(sim: Sim, corner: number, item: Item): number {
  let mult = 1;
  for (const { state, def } of activePairs(sim)) {
    if (!inScopeCorner(sim, state.scope, corner)) continue;
    for (const ef of def.effects) {
      if (ef.type === 'modifyPrice' && (ef.side ?? 'sell') !== 'buy' && (!ef.items || ef.items.includes(item))) {
        mult *= ef.multiplier;
      }
    }
  }
  return clampMult(mult);
}

/** Price multiplier when selling hand-to-hand on the street (`sim.sellStreet`). */
export function eventStreetPriceMult(sim: Sim, lot: number, item: Item): number {
  return eventSellPriceMult(sim, item, lot);
}

/**
 * General sell-price multiplier for any sales channel (street, Sparkle hand/residency, hotels, rail, air).
 * Scoped events match `lot` (if given), else `district` (if given), else only city-wide events apply.
 */
export function eventSellPriceMult(sim: Sim, item: Item, lot?: number, district?: number): number {
  let mult = 1;
  for (const { state, def } of activePairs(sim)) {
    if (lot !== undefined) {
      if (!inScopeLot(sim, state.scope, lot)) continue;
    } else if (district !== undefined) {
      if (!inScopeDistrict(sim, state.scope, district)) continue;
    } else if (state.scope.kind !== 'city') {
      continue;
    }
    for (const ef of def.effects) {
      if (ef.type === 'modifyPrice' && (ef.side ?? 'sell') !== 'buy' && (!ef.items || ef.items.includes(item))) {
        mult *= ef.multiplier;
      }
    }
  }
  return clampMult(mult);
}

/** Price multiplier when the player buys supplies from a shop (`sim.shelfPrice`). */
export function eventShelfPriceMult(sim: Sim, b: Biz, item: Item): number {
  let mult = 1;
  for (const { state, def } of activePairs(sim)) {
    if (!inScopeBiz(sim, state.scope, b)) continue;
    for (const ef of def.effects) {
      if (ef.type === 'modifyPrice' && (ef.side === 'buy' || ef.side === 'both') && (!ef.items || ef.items.includes(item))) {
        mult *= ef.multiplier;
      }
      if (ef.type === 'supplyShortage' && ef.costMultiplier && ef.items.includes(item)) {
        mult *= ef.costMultiplier;
      }
    }
  }
  return clampMult(mult);
}

/** Demand multiplier for shop daily demand refresh (`sim.economy`). */
export function eventDemandMult(sim: Sim, b: Biz, item: Item): number {
  let mult = 1;
  for (const { state, def } of activePairs(sim)) {
    if (!inScopeBiz(sim, state.scope, b)) continue;
    for (const ef of def.effects) {
      if (ef.type === 'modifyDemand' && (!ef.items || ef.items.includes(item))) {
        mult *= ef.multiplier;
      }
    }
  }
  return clampMult(mult);
}

/** True if any active event causes a supply shortage for `item` (optionally scoped to shop `b` or `lot`). */
export function eventSupplyShortage(sim: Sim, item: Item, b?: Biz, lot?: number): boolean {
  for (const { state, def } of activePairs(sim)) {
    if (b && !inScopeBiz(sim, state.scope, b)) continue;
    if (!b && lot !== undefined && !inScopeLot(sim, state.scope, lot)) continue;
    for (const ef of def.effects) {
      if (ef.type === 'supplyShortage' && ef.items.includes(item)) return true;
    }
  }
  return false;
}

/** Extra police officers from active events (additive, scoped by district when provided). */
export function eventExtraCops(sim: Sim, district?: number): number {
  let cops = 0;
  for (const { state, def } of activePairs(sim)) {
    if (district !== undefined && !inScopeDistrict(sim, state.scope, district)) continue;
    for (const ef of def.effects) {
      if (ef.type === 'extraPolice' && ef.cops) cops += ef.cops;
    }
  }
  return Math.max(0, Math.round(cops));
}

/** Whether any active event shuts shop `b` at the current hour. */
export function eventShopClosed(sim: Sim, b: Biz): boolean {
  if (b.faction === 0) return false;
  const k: BizKind = sim.kind(b);
  const hour = sim.state.hour;
  for (const { state, def } of activePairs(sim)) {
    if (!inScopeBiz(sim, state.scope, b)) continue;
    for (const ef of def.effects) {
      if (ef.type !== 'shopHours') continue;
      if (ef.kinds && !ef.kinds.includes(k)) continue;
      if (ef.closed) return true;
      if (ef.shutFrom !== undefined && ef.openAt !== undefined) {
        if (within(hour, [ef.shutFrom, ef.openAt])) return true;
      }
    }
  }
  return false;
}

/** Footfall multiplier from active `crowdPresence` events. */
export function eventFootfallMult(sim: Sim, b: Biz): number {
  let mult = 1;
  for (const { state, def } of activePairs(sim)) {
    if (!inScopeBiz(sim, state.scope, b)) continue;
    for (const ef of def.effects) {
      if (ef.type === 'crowdPresence' && ef.footfallMultiplier) mult *= ef.footfallMultiplier;
    }
  }
  return clampMult(mult);
}

/** Feature `bend` hook for scenario events (`heat`, `nightlife`, `job`). Scoped events are skipped when no lot is given. */
export function eventBend(sim: Sim, what: Bend, lot?: number): number {
  let mult = 1;
  for (const { state, def } of activePairs(sim)) {
    if (lot === undefined) {
      if (state.scope.kind !== 'city') continue;
    } else if (!inScopeLot(sim, state.scope, lot)) {
      continue;
    }
    for (const ef of def.effects) {
      if (what === 'heat' && ef.type === 'extraPolice' && ef.heatMultiplier) mult *= ef.heatMultiplier;
      if (what === 'nightlife' && ef.type === 'crowdPresence' && ef.nightlifeMultiplier) mult *= ef.nightlifeMultiplier;
      if (what === 'job' && ef.type === 'jobPay') mult *= ef.multiplier;
    }
  }
  return clampMult(mult);
}

/**
 * Crime heat multiplier for one district from events that cover only part of the city. City-wide ones already come
 * through `eventBend`, so they are left out here.
 */
export function eventDistrictHeatMult(sim: Sim, district: number): number {
  let mult = 1;
  for (const { state, def } of activePairs(sim)) {
    if (state.scope.kind === 'city' || !inScopeDistrict(sim, state.scope, district)) continue;
    for (const ef of def.effects) if (ef.type === 'extraPolice' && ef.heatMultiplier) mult *= ef.heatMultiplier;
  }
  return clampMult(mult);
}

/** Temporary law rule overlay applied on top of `laws.ts`. Ban wins over legal on conflicts. */
export function applyEventLawOverlay(sim: Sim, base: Rules): Rules {
  const pairs = activePairs(sim);
  if (!pairs.length) return base;
  let touched = false;
  const legal = new Set<Item>(base.legal);
  const banned = new Set<Item>();
  const r: Rules = { ...base, legal: [...base.legal] };
  const rec = r as unknown as Record<string, unknown>;

  for (const { def } of pairs) {
    for (const ef of def.effects) {
      if (ef.type !== 'tempLaw') continue;
      touched = true;
      if (ef.legal) for (const it of ef.legal) legal.add(it);
      if (ef.banned) for (const it of ef.banned) banned.add(it);
      if (ef.rules) {
        for (const [k, v] of Object.entries(ef.rules)) {
          if (typeof v === 'number') rec[k] = clampMult((rec[k] as number) * v);
          else if (typeof v === 'boolean') rec[k] = Boolean(rec[k]) || v;
        }
      }
    }
  }
  if (!touched) return base;
  for (const it of banned) legal.delete(it);
  r.legal = [...legal];
  return r;
}

/** Temporary boss opinion offset from active `gangMood` events (additive). */
export function eventBossOpinion(sim: Sim, g: Gang): { delta: number; reasons: { why: string; n: number }[] } {
  let delta = 0;
  const reasons: { why: string; n: number }[] = [];
  for (const { def } of activePairs(sim)) {
    for (const ef of def.effects) {
      if (ef.type !== 'gangMood' || !ef.opinionDelta) continue;
      const applies = ef.gang === 'all' || !ef.gang || resolveGangRef(sim, ef.gang) === g;
      if (!applies) continue;
      delta += ef.opinionDelta;
      reasons.push({ why: ef.reason ?? def.title, n: ef.opinionDelta });
    }
  }
  return { delta, reasons };
}

/** Whether raids are paused by any active event, and combined raid chance multiplier. */
export function eventRaidModifiers(sim: Sim, g?: Gang): { paused: boolean; mult: number } {
  let paused = false;
  let mult = 1;
  for (const { def } of activePairs(sim)) {
    for (const ef of def.effects) {
      if (ef.type !== 'gangMood') continue;
      if (g !== undefined && ef.gang && ef.gang !== 'all' && resolveGangRef(sim, ef.gang) !== g) continue;
      if (ef.raidsPaused) paused = true;
      if (ef.raidChanceMultiplier) mult *= ef.raidChanceMultiplier;
    }
  }
  return { paused, mult: clampMult(mult) };
}

/** Active goal modifiers (target multiplier/delta stack; latest-started text/hint override wins). */
export function eventGoalOverride(sim: Sim, goalId: string): { targetMultiplier: number; targetDelta: number; overrideText?: string; overrideHint?: string } {
  let targetMultiplier = 1;
  let targetDelta = 0;
  let overrideText: string | undefined;
  let overrideHint: string | undefined;
  let latestStart = -1;

  for (const { state, def } of activePairs(sim)) {
    for (const ef of def.effects) {
      if (ef.type !== 'modifyGoal') continue;
      if (ef.goalId && ef.goalId !== goalId) continue;
      if (ef.targetMultiplier) targetMultiplier *= ef.targetMultiplier;
      if (ef.targetDelta) targetDelta += ef.targetDelta;
      if (state.startedAt >= latestStart && (ef.overrideText || ef.overrideHint)) {
        latestStart = state.startedAt;
        if (ef.overrideText) overrideText = ef.overrideText;
        if (ef.overrideHint) overrideHint = ef.overrideHint;
      }
    }
  }
  return { targetMultiplier: clampMult(targetMultiplier), targetDelta, overrideText, overrideHint };
}

/** Active ongoing effects list (useful for tests & debugging). */
export function activeEventEffects(sim: Sim): OngoingEventEffect[] {
  return activePairs(sim).flatMap(p => p.def.effects.filter(isOngoingEffect));
}
