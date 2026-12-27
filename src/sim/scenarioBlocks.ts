/**
 * Shared scenario building blocks: conditions, one-shot effects, goal progress hints, and text tokens.
 * Each block is one small, named, tested function in one place. No code inside JSON, no eval.
 */
import { money } from '../core/money';
import { clamp, dist2 } from '../core/rng';
import { lotOf, lotPoint } from '../world/city';
import { giveWeapon, hasWeapon } from './arms';
import { mindOf, opinion } from './bosses';
import { GANGS, ITEMS, type Gang } from './data';
import { pressFile } from './feds';
import { GANG_GOAL, WAR_GOAL } from './lengths';
import { backed } from './rise';
import { bossOf, low, outfitOf, person, posts, shopsOf, the } from './rivals';
import type { Biz, Sim } from './sim';
import { cousin } from './story';
import { aftermath, warNow } from './war';
import {
  CONDITION_TYPES,
  ONE_SHOT_EFFECT_TYPES,
  ONGOING_EFFECT_TYPES,
  type ActiveEventState,
  type Condition,
  type EncounterState,
  type GoalProgress,
  type OneShotEffect,
  type OngoingEventEffect,
  type ScenarioEffect,
} from './scenarioTypes';

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const runOf = (sim: Sim) => sim.state.x.scenario;

// ---------- Gang / Place / Encounter Resolution ----------

export function resolveGangRef(sim: Sim, ref: string | Gang | undefined): Gang | undefined {
  if (typeof ref === 'number') return GANGS.includes(ref) ? ref : undefined;
  if (!ref) return undefined;
  const r = runOf(sim);
  if (ref === 'locked' && r.locked) return r.locked as Gang;
  if (ref === 'target' && r.target) return r.target as Gang;
  const saved = r.gangs?.[ref];
  return saved && GANGS.includes(saved as Gang) ? (saved as Gang) : undefined;
}

export function resolvePlaceLot(sim: Sim, key: string): number | undefined {
  const r = runOf(sim);
  if (key === 'agent' && r.agent) return r.agent.lot;
  if (r.encounters?.[key]) return r.encounters[key].lot;
  return r.places?.[key];
}

export function saveGangRef(sim: Sim, key: string, gang: Gang) {
  const r = runOf(sim);
  r.gangs ??= {};
  r.gangs[key] = gang;
  if (key === 'locked') r.locked = gang;
  if (key === 'target') r.target = gang;
}

export function getEncounter(sim: Sim, id: string): EncounterState | undefined {
  const r = runOf(sim);
  if (r.encounters?.[id]) return r.encounters[id];
  if (id === 'agent' && r.agent) {
    return {
      id: 'agent',
      name: 'Agent Kroll',
      friendTitle: 'a friend of Kroll',
      friends: 2,
      lot: r.agent.lot,
      hp: 130,
      arms: 'pistol',
      onlyDuringWar: true,
      fileOnDown: 15,
      fileReason: 'A federal agent, put down in a bar fight nobody saw',
      downMessage: 'Agent Kroll is down. Nobody will be coming for a share, but the agents will want to know who did it',
      stopRecurring: 'leash',
      down: r.agent.down,
    };
  }
  return undefined;
}

export function pickGangByRule(sim: Sim, which: 'strongest' | 'nearestHome' | Gang): Gang | undefined {
  if (typeof which === 'number') return GANGS.includes(which) && !outfitOf(sim, which).gone ? which : undefined;
  const active = GANGS.filter(g => !outfitOf(sim, g).gone);
  if (!active.length) return undefined;
  if (which === 'strongest') {
    const size = (g: Gang) => shopsOf(sim, g).length + outfitOf(sim, g).members.length;
    return [...active].sort((a, b) => size(b) - size(a))[0];
  }
  const home = lotPoint(sim.city.lots[sim.city.home], 0);
  const gap = (lot: number) => {
    const p = lotPoint(sim.city.lots[lotOf(lot)], 0);
    return dist2(p.x, p.z, home.x, home.z);
  };
  const near = active
    .flatMap(g => shopsOf(sim, g).filter(b => b.lot < 1000).map(b => ({ g, d: gap(b.lot) })))
    .sort((a, b) => a.d - b.d)[0];
  return near?.g ?? active[0];
}

// ---------- Text Token Renderer ----------

export interface TextContext {
  title?: string;
  day?: number;
  amount?: number;
  scope?: string;
  goalWant?: number;
}

/** Replaces `{token}` placeholders using live game names (cousin, gangs, bosses, shops, goals). */
export function renderText(sim: Sim, template: string, ctx: TextContext = {}): string {
  const r = runOf(sim);
  const kinFirst = () => r.kin ?? cousin(sim)?.first ?? 'your cousin';
  return template.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (match, token: string) => {
    if (token === 'cousin') return kinFirst();
    if (token === 'cousin.full') {
      const p = cousin(sim);
      return p ? sim.name(p) : kinFirst();
    }
    if (token === 'cousin.shop') {
      const p = cousin(sim);
      return p ? sim.lotName(p.lot) : 'the bar';
    }
    if (token === 'title') return ctx.title ?? r.id;
    if (token === 'day') return String(ctx.day ?? sim.state.day);
    if (token === 'amount') return ctx.amount !== undefined ? money(ctx.amount) : '$0';
    if (token === 'scope') return ctx.scope ?? 'the city';
    if (token === 'goal.want') return money(ctx.goalWant ?? r.want ?? 0);

    if (token.startsWith('gang.')) {
      const rest = token.slice(5);
      const isCap = rest.endsWith('.cap');
      const key = isCap ? rest.slice(0, -4) : rest;
      const g = resolveGangRef(sim, key);
      if (!g) return key === 'locked' ? (isCap ? 'The old gang' : 'the old gang') : isCap ? 'The biggest gang in town' : 'the biggest gang in town';
      return isCap ? cap(the(sim, g)) : low(sim, g);
    }
    if (token.startsWith('boss.')) {
      const rest = token.slice(5);
      const isCap = rest.endsWith('.cap');
      const key = isCap ? rest.slice(0, -4) : rest;
      const g = resolveGangRef(sim, key);
      const b = g ? bossOf(outfitOf(sim, g)) : undefined;
      const name = b ? sim.name(person(sim, b)) : 'their boss';
      return isCap ? cap(name) : name;
    }
    if (token.startsWith('place.')) {
      const key = token.slice(6);
      const lot = resolvePlaceLot(sim, key);
      return lot !== undefined ? sim.lotName(lot) : 'a bar across town';
    }
    return match;
  });
}

// ---------- Condition Blocks ----------

type LeafCondition = Exclude<Condition, { all: Condition[] } | { any: Condition[] } | { not: Condition }>;
export type ConditionType = LeafCondition['type'];
type ConditionFn<T extends ConditionType> = (sim: Sim, cond: Extract<LeafCondition, { type: T }>) => boolean;

export const CONDITION_HANDLERS: { [K in ConditionType]: ConditionFn<K> } = {
  statAtLeast(sim, c) {
    const want = c.useLegacyWant ? (runOf(sim).want ?? c.value) : c.value;
    return (sim.state.stats[c.stat] ?? 0) >= want;
  },
  daysPassed(sim, c) {
    const elapsed = Math.floor((sim.now() - runOf(sim).from) / 24);
    return elapsed >= c.days;
  },
  daysSinceBeat(sim, c) {
    const at = runOf(sim).told?.[c.beat];
    return at !== undefined && sim.state.day - at >= c.days;
  },
  goalsReached(sim, c) {
    return (runOf(sim).done ?? 0) >= c.count;
  },
  cashAtLeast(sim, c) {
    const total = sim.state.dirty + (c.includeBank ? sim.state.bank : 0);
    return total >= c.amount;
  },
  hasItem(sim, c) {
    const need = c.count ?? 1;
    const where = c.where ?? 'any';
    const inBag = sim.state.bag[c.item] ?? 0;
    const atHome = sim.bizAt(sim.city.home)?.store[c.item] ?? 0;
    if (where === 'bag') return inBag >= need;
    if (where === 'home') return atHome >= need;
    return inBag + atHome >= need;
  },
  hasWeapon(sim, c) {
    return hasWeapon(sim, c.weapon);
  },
  ownsFurniture(sim, c) {
    const need = c.count ?? 1;
    const at = c.at ?? 'any';
    const list = sim.state.furn.filter(f => {
      if (f.kind !== c.kind) return false;
      if (at === 'home') return f.lot === sim.city.home;
      return sim.bizAt(f.lot)?.faction === 0;
    });
    return list.length >= need;
  },
  ownsPlaces(sim, c) {
    return sim.owned().length >= c.count;
  },
  crewCount(sim, c) {
    const crew = sim.crew();
    const list = c.role ? crew.filter(p => p.crew === c.role) : crew;
    return list.length >= c.count;
  },
  hasBackedCrew(sim, c) {
    const minStage = c.minStage ?? 0;
    const standing = c.standing ?? 'any';
    return backed(sim).some(q => !q.c.hustle && q.r.stage >= minStage && (standing === 'any' || q.r.standing === standing));
  },
  gangGone(sim, c) {
    const g = resolveGangRef(sim, c.gang);
    return g !== undefined && !!outfitOf(sim, g).gone;
  },
  gangOpinionAtLeast(sim, c) {
    const list: Gang[] = c.gang === 'any' ? [...GANGS] : (() => { const g = resolveGangRef(sim, c.gang); return g ? [g] : []; })();
    return list.some(g => !outfitOf(sim, g).gone && opinion(sim, g).total >= c.value);
  },
  gangOpinionAtMost(sim, c) {
    const list: Gang[] = c.gang === 'any' ? [...GANGS] : (() => { const g = resolveGangRef(sim, c.gang); return g ? [g] : []; })();
    return list.some(g => !outfitOf(sim, g).gone && opinion(sim, g).total <= c.value);
  },
  gangHostilityAtLeast(sim, c) {
    const list: Gang[] = c.gang === 'any' ? [...GANGS] : (() => { const g = resolveGangRef(sim, c.gang); return g ? [g] : []; })();
    return list.some(g => !outfitOf(sim, g).gone && (sim.state.hostility[g] ?? 0) >= c.value);
  },
  bossDeed(sim, c) {
    const list: Gang[] = c.gang === 'any' ? [...GANGS] : (() => { const g = resolveGangRef(sim, c.gang); return g ? [g] : []; })();
    return list.some(g => mindOf(sim, g).deeds.some(d => d.is === c.deed));
  },
  cornersHeldAtLeast(sim, c) {
    return sim.corners(0) >= c.count;
  },
  warActive(sim, c) {
    const w = warNow(sim);
    if (!w) return false;
    return c.minDays === undefined || sim.state.day - w.since >= c.minDays;
  },
  warEnded(sim) {
    return !!aftermath(sim);
  },
  warOutcome(sim, c) {
    const a = aftermath(sim);
    return !!a && c.outcomes.includes(a.outcome);
  },
  heatAtLeast(sim, c) {
    const where = c.where ?? 'max';
    if (where === 'home') return (sim.state.heat[sim.district(sim.city.home)] ?? 0) >= c.value;
    return Math.max(0, ...sim.state.heat) >= c.value;
  },
  fedsFileAtLeast(sim, c) {
    return sim.state.x.feds.file >= c.value;
  },
  encounterDown(sim, c) {
    const enc = getEncounter(sim, c.id);
    return !!enc && enc.down > 0;
  },
  flagSet(sim, c) {
    return !!runOf(sim).flags?.[c.flag];
  },
  eventActive(sim, c) {
    return !!runOf(sim).events?.some(e => e.id === c.event && e.active);
  },
  eventEnded(sim, c) {
    return (runOf(sim).eventLog?.[c.event]?.lastEnd ?? -1) >= 0;
  },
  eventCountAtLeast(sim, c) {
    return (runOf(sim).eventLog?.[c.event]?.count ?? 0) >= c.count;
  },
  runLost(sim) {
    return !!runOf(sim).lost;
  },
};

export { CONDITION_TYPES };

/** Evaluates any condition tree (`all`, `any`, `not`, or leaf block). */
export function evalCondition(sim: Sim, cond: Condition): boolean {
  if ('all' in cond) return cond.all.every(c => evalCondition(sim, c));
  if ('any' in cond) return cond.any.some(c => evalCondition(sim, c));
  if ('not' in cond) return !evalCondition(sim, cond.not);
  const fn = CONDITION_HANDLERS[cond.type] as (s: Sim, c: LeafCondition) => boolean;
  return fn ? fn(sim, cond) : false;
}

// ---------- One-Shot Effect Blocks ----------

export type OneShotEffectType = OneShotEffect['type'];
export type OngoingEffectType = OngoingEventEffect['type'];
export { ONGOING_EFFECT_TYPES };

export function isOngoingEffect(e: ScenarioEffect): e is OngoingEventEffect {
  return (ONGOING_EFFECT_TYPES as readonly string[]).includes(e.type);
}

type EffectFn<T extends OneShotEffectType> = (
  sim: Sim,
  effect: Extract<OneShotEffect, { type: T }>,
  scope?: ActiveEventState['scope'],
) => void;

function pickHideoutLot(sim: Sim, where: 'farBar' | 'nearBar' | 'scopeShop', scope?: ActiveEventState['scope']): number | undefined {
  if (where === 'scopeShop' && scope?.lot !== undefined) return scope.lot;
  const home = lotPoint(sim.city.lots[sim.city.home], 0);
  const dist = (lot: number) => {
    const p = lotPoint(sim.city.lots[lot], 0);
    return dist2(p.x, p.z, home.x, home.z);
  };
  const candidates = sim.state.biz
    .filter(b => b.lot < 1000 && b.lot !== sim.city.home && b.faction === -1 && ['bar', 'diner'].includes(sim.kind(b)) && b.owner !== cousin(sim)?.id)
    .sort((a, b) => (where === 'farBar' ? dist(b.lot) - dist(a.lot) : dist(a.lot) - dist(b.lot)));
  const pick = candidates[0] ?? sim.state.biz.find(b => b.lot < 1000 && b.lot !== sim.city.home);
  return pick?.lot;
}

export const EFFECT_HANDLERS: { [K in OneShotEffectType]: EffectFn<K> } = {
  giveCash(sim, e) {
    if (e.bank) sim.state.bank = Math.max(0, sim.state.bank + e.amount);
    else sim.state.dirty = Math.max(0, sim.state.dirty + e.amount);
  },
  giveItem(sim, e) {
    const where = e.where ?? 'bag';
    if (where === 'home') {
      const home = sim.bizAt(sim.city.home);
      if (home) home.store[e.item] = Math.max(0, (home.store[e.item] ?? 0) + e.count);
    } else {
      sim.state.bag[e.item] = Math.max(0, (sim.state.bag[e.item] ?? 0) + e.count);
    }
  },
  giveWeapon(sim, e) {
    giveWeapon(sim, e.weapon, e.ammo ?? 0);
  },
  changeTrust(sim, e) {
    const home = lotPoint(sim.city.lots[sim.city.home], 0);
    const gap = (lot: number) => {
      const p = lotPoint(sim.city.lots[lotOf(lot)], 0);
      return dist2(p.x, p.z, home.x, home.z);
    };
    const p =
      e.who === 'cousin'
        ? cousin(sim)
        : e.who === 'nearestShop'
          ? sim.state.people.filter(q => q.job === 'owner' && q.lot !== sim.city.home && q.lot < 1000).sort((a, b) => gap(a.lot) - gap(b.lot))[0]
          : sim.state.people.filter(q => q.job === 'street' && !q.crew && q.lot < 1000).sort((a, b) => gap(a.lot) - gap(b.lot))[0];
    if (p) sim.feel(p, e.delta, e.reason ?? 'Scenario event', false);
  },
  changeHeat(sim, e, scope) {
    const where = e.where ?? 'home';
    if (where === 'all') {
      for (let d = 0; d < sim.state.heat.length; d++) sim.state.heat[d] = clamp(sim.state.heat[d] + e.delta, 0, 100);
      return;
    }
    const d = where === 'scope' && scope?.district !== undefined ? scope.district : sim.district(sim.city.home);
    if (d >= 0 && d < sim.state.heat.length) sim.state.heat[d] = clamp(sim.state.heat[d] + e.delta, 0, 100);
  },
  pressFedsFile(sim, e) {
    pressFile(sim, Math.min(100, sim.state.x.feds.file + e.delta), e.reason);
  },
  lockUpGang(sim, e) {
    const g = pickGangByRule(sim, e.which);
    if (!g) return;
    const o = outfitOf(sim, g);
    for (const b of shopsOf(sim, g)) {
      b.faction = -1;
      b.status = 'free';
      b.protect = false;
    }
    for (const s of sim.state.influence) s[g] = 0;
    for (const m of o.members) person(sim, m).job = 'gone';
    o.members = [];
    o.gone = 1;
    o.looted = true;
    o.treaties = [];
    o.wants = null;
    o.war = 0;
    posts(sim, o);
    if (e.saveAs) saveGangRef(sim, e.saveAs, g);
  },
  pickGang(sim, e) {
    const g = pickGangByRule(sim, e.which);
    if (!g) return;
    saveGangRef(sim, e.saveAs, g);
    if (e.mustFall) runOf(sim).mustFall = g;
  },
  replaceCousin(sim, e) {
    const p = cousin(sim);
    if (!p) return;
    const r = runOf(sim);
    r.kin = p.first;
    const msg = e.report ? renderText(sim, e.report) : `${sim.name(p)} was found dead behind ${sim.lotName(p.lot)}`;
    sim.report(msg);
    p.first = e.first;
    p.last = e.last;
    p.look += 7919;
    p.memory = [];
    p.met = true;
    if (e.keepDealing !== false) p.rel = sim.trustFor('deal', p) + 2;
  },
  placeEncounter(sim, e, scope) {
    const r = runOf(sim);
    if (e.id === 'agent' && r.agent) return;
    if (r.encounters?.[e.id]) return;
    const lot = pickHideoutLot(sim, e.where, scope);
    if (lot === undefined) return;
    r.encounters ??= {};
    r.encounters[e.id] = {
      id: e.id,
      name: e.name,
      friendTitle: e.friendTitle ?? `a friend of ${e.name}`,
      friends: e.friends ?? 2,
      lot,
      hp: e.hp ?? 130,
      arms: e.arms ?? 'pistol',
      onlyDuringWar: e.onlyDuringWar ?? false,
      fileOnDown: e.fileOnDown ?? 0,
      fileReason: e.fileReason,
      downMessage: e.downMessage,
      stopRecurring: e.stopRecurring,
      down: 0,
    };
    r.places ??= {};
    r.places[e.id] = lot;
    if (e.id === 'agent') r.agent = { lot, down: 0 };
  },
  startRecurring(sim, e) {
    const r = runOf(sim);
    r.recurring ??= [];
    if (r.recurring.some(q => q.id === e.id)) return;
    r.recurring.push({
      id: e.id,
      kind: e.kind,
      everyDays: e.everyDays,
      lastDay: sim.state.day,
      share: e.share,
      max: e.max,
      amount: e.amount,
      message: e.message,
      tone: e.tone,
      stopWhen: e.stopWhen,
    });
    if (e.id === 'leash') r.leash = sim.state.day;
  },
  stopRecurring(sim, e) {
    const r = runOf(sim);
    if (r.recurring) r.recurring = r.recurring.filter(q => q.id !== e.id);
    if (e.id === 'leash') delete r.leash;
  },
  addWaypoint(sim, e) {
    const r = runOf(sim);
    r.pendingWaypoints ??= [];
    r.pendingWaypoints.push({
      target: e.target,
      shopKind: e.shopKind,
      placeKey: e.placeKey,
      label: renderText(sim, e.label),
      onlyIfNoBackedCrew: e.onlyIfNoBackedCrew,
    });
  },
  setFlag(sim, e) {
    const r = runOf(sim);
    r.flags ??= {};
    r.flags[e.flag] = e.value ?? true;
  },
  say(sim, e, scope) {
    sim.say(renderText(sim, e.text, { scope: scope?.label }), e.tone ?? 'info');
  },
  triggerRaid(sim, e) {
    if (sim.state.raid) return;
    const gang = (typeof e.gang === 'number' ? e.gang : resolveGangRef(sim, e.gang)) ?? pickGangByRule(sim, 'strongest');
    if (!gang) return;
    const targets = sim.owned().filter(b => b.lot !== sim.city.home);
    const target: Biz | undefined = targets[0] ?? sim.bizAt(sim.city.home);
    if (target) sim.callRaid(gang, target);
  },
  offerJob(sim, e) {
    const giver = cousin(sim) ?? sim.state.people.find(p => p.job === 'owner' && p.lot !== sim.city.home);
    const targetBiz = sim.state.biz.find(b => b.lot < 1000 && b.lot !== sim.city.home && b.owner !== giver?.id && b.status !== 'shut');
    if (!giver || !targetBiz) return;
    const kind = e.kind ?? 'deliver';
    const item = e.item ?? 'weed';
    const n = e.count ?? 4;
    const pay = e.pay ?? Math.max(120, Math.round(ITEMS[item].price * n * 1.5));
    const hours = e.hours ?? 26;
    sim.state.jobs.push({
      id: sim.state.nextJob++,
      giver: giver.id,
      kind,
      target: targetBiz.lot,
      item,
      n,
      pay,
      due: sim.now() + hours,
      done: false,
    });
    sim.say(`New job from ${sim.name(giver)}: ${sim.jobText(sim.state.jobs[sim.state.jobs.length - 1])}`, 'info');
  },
};

export { ONE_SHOT_EFFECT_TYPES };

export function applyOneShotEffect(sim: Sim, effect: OneShotEffect, scope?: ActiveEventState['scope']) {
  const fn = EFFECT_HANDLERS[effect.type] as (s: Sim, e: OneShotEffect, sc?: ActiveEventState['scope']) => void;
  if (fn) fn(sim, effect, scope);
}

// ---------- Goal Progress Hints ----------

export function formatGoalProgress(sim: Sim, progress: GoalProgress): string {
  switch (progress.type) {
    case 'stat': {
      const n = sim.state.stats[progress.stat] ?? 0;
      const shown = progress.format === 'money' ? money(n) : String(n);
      return `${shown}${progress.suffix ?? ''}`;
    }
    case 'crewRaising':
      return GANG_GOAL.hint(sim);
    case 'warProgress':
      return WAR_GOAL.hint(sim);
    case 'static':
      return renderText(sim, progress.text);
  }
}
