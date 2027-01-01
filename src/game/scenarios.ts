/**
 * Scenarios offered in the New game steps, loaded from JSON files in src/scenarios/.
 * Supports both grouped multi-length scenarios (like Grow house) and standalone JSON scenarios.
 */
import { money } from '../core/money';
import { dist2 } from '../core/rng';
import { CURB, lotFrame, lotOf, lotPoint, outwardYaw } from '../world/city';
import { placeY, planOf, replan, roomsOf } from '../world/interior';
import { tenantOf } from '../world/tenants';
import { giveWeapon } from '../sim/arms';
import { add as addBicycle } from '../sim/bicycles';
import { fieldOffice } from '../sim/feds';
import { isHideout } from '../sim/rivals';
import type { Length } from '../sim/lengths';
import type { Level } from '../sim/options';
import { applyOneShotEffect, evalCondition, formatGoalProgress, renderText, resolvePlaceLot } from '../sim/scenarioBlocks';
import { endAllActiveEvents, eventGoalOverride } from '../sim/scenarioEvents';
import { MENU_SCENARIOS, menuScenarioOf, scenarioDefOf, type MenuScenarioEntry } from '../sim/scenarioRegistry';
import type { ScenarioFile, ScenarioGoal } from '../sim/scenarioTypes';
import type { Sim } from '../sim/sim';
import { isStraight } from '../sim/straight';
import { isTieredTech } from '../sim/tiers';
import { cousin } from '../sim/story';
import { atHome } from '../tour/checks';
import { face, front, furnish, own, owner, shops } from '../tour/stage';
import { standOne } from './dolly';
import type { Game } from './game';

export interface OfferedScenario {
  id: string;
  name: string;
  note: string;
  brief: string;
  kit: string;
  cash: number;
  bank: number;
  rivals: Level;
  entry: MenuScenarioEntry;
}

export const OFFERED: OfferedScenario[] = MENU_SCENARIOS.map(entry => {
  const first = entry.variants[0];
  return {
    id: entry.id,
    name: entry.name,
    note: entry.note,
    brief: first.brief,
    kit: first.kit,
    cash: first.start.cash,
    bank: first.start.bank ?? 0,
    rivals: (first.start.rivals ?? 0) as Level,
    entry,
  };
});

export const offered = (id: string) => OFFERED.find(s => s.id === id);

/** First goal's numeric target, if it is a `statAtLeast` condition. */
function firstGoalTarget(def: ScenarioFile): number | undefined {
  const g = def.goals[0];
  if (!g) return undefined;
  if ('type' in g.when && g.when.type === 'statAtLeast') return g.when.value;
  return undefined;
}

function resolveDef(sim: Sim): ScenarioFile | undefined {
  const run = sim.state.x.scenario;
  return scenarioDefOf(run.id, run.length);
}

/** Makes a new game into this scenario: what is true of the city. Call before the street is built. */
export function setUpScenario(sim: Sim, id: string, length?: Length) {
  if (!id) return;
  const def = scenarioDefOf(id, length);
  if (!def) return;
  const st = def.start;

  if (st.bank !== undefined) sim.state.bank = st.bank;
  if (st.hour !== undefined) sim.state.hour = st.hour;

  // Optionally move the starting safehouse into a small apartment unit instead of the ground-floor storefront.
  let homePlace = sim.city.home;
  let homeUnit: number | undefined;
  if (st.homeUnit) {
    const origin = lotPoint(sim.city.lots[sim.city.home], 0);
    const fitsGrow = (place: number) => roomsOf(sim.city, place).some(r => (r.u1 - r.u0) >= 3.2 && (r.v1 - r.v0) >= 3.2);
    const allUnits = sim.city.lots.flatMap(l => [...planOf(sim.city, l.id).units.values()])
      .filter(u => lotOf(u.place) !== sim.city.home && !isHideout(sim, u.place) && u.place !== fieldOffice(sim) && !tenantOf(sim.city, u.place) && !sim.bizAt(u.place) && fitsGrow(u.place));
    const exact = allUnits.filter(u => u.kind === st.homeUnit);
    const pool = exact.length ? exact : allUnits.filter(u => u.kind === 'studio' || u.kind === 'flat');
    pool.sort((a, b) => {
      const pa = lotPoint(sim.city.lots[lotOf(a.place)], 0), pb = lotPoint(sim.city.lots[lotOf(b.place)], 0);
      return dist2(pa.x, pa.z, origin.x, origin.z) - dist2(pb.x, pb.z, origin.x, origin.z);
    });
    const pick = pool[0];
    if (pick && sim.buyFlat(pick.place, true).ok) {
      homeUnit = pick.place;
      homePlace = pick.place;
      const oldFurn = sim.state.furn.filter(f => f.lot === sim.city.home).sort((a, b) => (a.kind === 'planter' ? -1 : b.kind === 'planter' ? 1 : 0));
      const moveFurn = st.bedOnly ? oldFurn.filter(f => f.kind === 'bed' || f.kind === 'twinbed') : oldFurn;
      sim.state.furn = sim.state.furn.filter(f => f.lot !== sim.city.home);
      for (const old of moveFurn) {
        const kind = old.kind === 'bed' ? 'twinbed' : old.kind;
        const placed = furnish(sim, homePlace, kind);
        if (placed) {
          if (isTieredTech(kind)) Object.assign(placed, { tier: 1 as const });
          if (old.kind === 'planter') Object.assign(placed, { crop: old.crop, wet: old.wet, left: old.left, done: old.done });
        }
      }
      const room = roomsOf(sim.city, homePlace)[0];
      if (room) {
        const [cx, cz] = lotFrame(sim.city.lots[lotOf(homePlace)]).at((room.u0 + room.u1) / 2, (room.v0 + room.v1) / 2);
        const cy = placeY(sim.city, homePlace) + 0.15;
        for (const c of sim.state.crates) { c.x = cx; c.y = cy; c.z = cz; }
      }
      sim.removePlace(sim.city.home);
      const oldLot = sim.city.lots[sim.city.home];
      if (oldLot && oldLot.biz === 'home') { oldLot.biz = null; oldLot.name = ''; replan(sim.city, sim.city.home); }
      // Clear ghost player turf from the removed default safehouse corner; buyFlat already seeded homeUnit's corner.
      if (oldLot) {
        const oldCorner = oldLot.corner, newCorner = sim.city.lots[lotOf(homePlace)].corner;
        if (oldCorner !== newCorner) sim.state.influence[oldCorner][0] = 0;
        for (const n of sim.city.corners[oldCorner].adj) if (n !== newCorner) sim.state.influence[n][0] = 0;
      }
    }
  } else if (st.bedOnly) {
    sim.state.furn = sim.state.furn.filter(f => f.lot !== homePlace || f.kind === 'bed' || f.kind === 'twinbed');
  }

  if (st.pestsClearDays !== undefined) sim.state.x.pests.clear[homePlace] = sim.state.day + st.pestsClearDays;

  // Items
  if (st.items?.bag) {
    for (const [k, n] of Object.entries(st.items.bag)) {
      if (n) sim.state.bag[k as keyof typeof sim.state.bag] = (sim.state.bag[k as keyof typeof sim.state.bag] ?? 0) + n;
    }
  }
  if (st.items?.home) {
    const h = sim.bizAt(homePlace);
    if (h) {
      for (const [k, n] of Object.entries(st.items.home)) {
        if (n) h.store[k as keyof typeof h.store] = (h.store[k as keyof typeof h.store] ?? 0) + n;
      }
    }
  }

  // Weapons
  for (const w of st.weapons ?? []) giveWeapon(sim, w.id, w.ammo ?? 0);

  // Shops (owned or trusted)
  let ownedShopLot: number | undefined;
  for (const grp of st.shops ?? []) {
    const matches = shops(sim, (b, k) => {
      if (!grp.kinds.includes(k)) return false;
      if (b.status !== 'free') return false;
      if (grp.excludeStraight && isStraight(sim, b)) return false;
      if (grp.trust === 'deal' && owner(sim, b).rel >= 8) return false;
      return true;
    }).slice(0, grp.count);
    for (const b of matches) {
      if (grp.owned) {
        own(sim, b);
        b.closedUntil = 0;
        ownedShopLot ??= b.lot;
      } else if (grp.trust) {
        const p = owner(sim, b);
        p.rel = sim.trustFor(grp.trust, p) + 2;
        p.met = true;
      }
    }
  }

  // Furniture
  for (const f of st.furniture ?? []) {
    const lot = f.at === 'ownedShop' && ownedShopLot !== undefined ? ownedShopLot : homePlace;
    const placed = furnish(sim, lot, f.kind);
    if (placed) {
      if (homeUnit !== undefined && isTieredTech(f.kind)) Object.assign(placed, { tier: 1 as const });
      if (f.done !== undefined) placed.done = f.done;
      if (f.left !== undefined) placed.left = f.left;
    }
  }

  // People ready to work for you
  if (st.people?.length) {
    const at = lotPoint(sim.city.lots[lotOf(homePlace)], 0);
    const gap = (lot: number) => {
      const q = lotPoint(sim.city.lots[lot], 0);
      return (q.x - at.x) ** 2 + (q.z - at.z) ** 2;
    };
    const taken = new Set<number>();
    for (const grp of st.people) {
      const list = sim.state.people
        .filter(q => q.job === grp.role && !q.crew && q.lot < 1000 && !taken.has(q.id))
        .sort((a, b) => gap(a.lot) - gap(b.lot))
        .slice(0, grp.count);
      for (const p of list) {
        taken.add(p.id);
        if (grp.trust) { p.rel = sim.trustFor(grp.trust, p) + 2; p.met = true; }
        if (grp.assign) sim.assign(p, grp.assign, ownedShopLot ?? homePlace);
      }
    }
  }

  const useLegacyId = !!def.legacy && id === def.legacy.id;
  sim.state.x.scenario = {
    id: useLegacyId ? def.legacy!.id : def.id,
    from: sim.now(),
    won: 0,
    length: useLegacyId ? def.legacy!.length : def.length,
    want: firstGoalTarget(def),
    done: 0,
    told: {},
    kin: cousin(sim)?.first,
    ...(homeUnit !== undefined ? { homeUnit } : {}),
  };

  for (const ef of def.cityChanges ?? []) applyOneShotEffect(sim, ef);
}

/** A run's name: its story's, or the group/scenario name for a game begun before there were stories. */
export const runName = (sim: Sim) => {
  const run = sim.state.x.scenario;
  const def = resolveDef(sim);
  if (!def) return run.id;
  if (!run.told && def.group) return def.group.name;
  return def.title;
};

/** And what is on the street: where the player stands and what is waiting outside. */
export function setScenarioStreet(g: Game) {
  const def = resolveDef(g.sim);
  if (!def) return;
  const st = def.start;
  const homePlace = g.sim.state.x.scenario?.homeUnit ?? g.city.home;
  const homeLot = g.city.lots[lotOf(homePlace)];
  if (st.place?.at === 'home') {
    if (homePlace > 999) {
      const room = roomsOf(g.city, homePlace)[0];
      if (room) {
        const [x, z] = lotFrame(homeLot).at((room.u0 + room.u1) / 2, (room.v0 + room.v1) / 2);
        Object.assign(g.player, { x, y: placeY(g.city, homePlace), z });
        g.interiors.update(g.player);
      }
    } else {
      atHome(g);
    }
    if (st.place.face) {
      const f = g.sim.state.furn.find(q => q.kind === st.place!.face && q.lot === homePlace);
      if (f) face(g, g.furnPoint(f));
    }
  }
  for (const v of st.vehicles ?? []) {
    if (v.kind === 'handtruck') {
      if (homePlace > 999) {
        const door = front(homeLot, 1.8, 1.4);
        standOne(g, door.x, door.z, CURB, outwardYaw(homeLot) + 0.5);
      } else {
        const p = g.player, side = 1.2, out = 2.2, c = Math.cos(p.yaw), n = Math.sin(p.yaw);
        standOne(g, p.x + c * side - n * out, p.z - n * side - c * out, p.y, p.yaw + 0.5);
      }
    } else if (v.kind === 'bicycle') {
      const kerb = front(homeLot, 2.6, 3);
      addBicycle(g.sim, {
        grade: v.grade ?? 0,
        x: kerb.x,
        z: kerb.z,
        yaw: outwardYaw(homeLot) + Math.PI / 2,
        fit: { frame: 5, ...v.fit },
      });
    } else if (v.kind === 'car') {
      const h = lotPoint(homeLot, 0);
      const parked = g.city.parked.filter(q => !q.kind).sort((a, b) => dist2(a.x, a.z, h.x, h.z) - dist2(b.x, b.z, h.x, h.z))[0];
      if (parked) {
        g.sim.state.x.needs.ride = { kind: (v.carKind as 'hatch') ?? 'hatch', color: 3, damage: 0, x: parked.x, z: parked.z, yaw: parked.yaw };
      }
    }
  }
  if (st.place?.waypoint) {
    const target = shops(g.sim, (_, k) => k === st.place!.waypoint!.shopKind)[0];
    if (target) g.waypoint = { ...lotPoint(g.sim.lot(target), 0), label: st.place.waypoint.label };
  }
  g.sim.feed.length = 0;
}

/** Goal summary line for the New game steps. */
export function goalLine(id: string, length?: Length): string {
  const def = scenarioDefOf(id, length);
  if (!def) return '';
  if (def.goals.length === 1) return def.goals[0].summary ?? def.goals[0].text;
  return def.goals.map((g, i) => {
    const s = g.summary ?? g.text;
    return i === 0 ? s : s[0].toLowerCase() + s.slice(1);
  }).join(', then ');
}

export function firstGoal(id: string): string {
  const def = scenarioDefOf(id, 'quick') ?? menuScenarioOf(id)?.variants[0];
  return def?.goals[0]?.summary ?? def?.goals[0]?.text ?? '';
}

function wantOf(sim: Sim, def: ScenarioFile): number {
  const run = sim.state.x.scenario;
  return run.want ?? def.legacy?.firstGoalWas ?? firstGoalTarget(def) ?? 0;
}

function goalMet(sim: Sim, def: ScenarioFile, goal: ScenarioGoal, idx: number): boolean {
  const mod = eventGoalOverride(sim, goal.id);
  if ((mod.targetMultiplier !== 1 || mod.targetDelta !== 0) && 'type' in goal.when && goal.when.type === 'statAtLeast') {
    const base = goal.when.useLegacyWant ? wantOf(sim, def) : goal.when.value;
    const adjusted = Math.max(1, Math.round(base * mod.targetMultiplier + mod.targetDelta));
    return (sim.state.stats[goal.when.stat] ?? 0) >= adjusted;
  }
  if (idx === 0 && 'type' in goal.when && goal.when.type === 'statAtLeast' && goal.when.useLegacyWant) {
    return (sim.state.stats[goal.when.stat] ?? 0) >= wantOf(sim, def);
  }
  return evalCondition(sim, goal.when);
}

function goalDisplay(sim: Sim, def: ScenarioFile, goal: ScenarioGoal, idx: number): { text: string; hint: string } {
  const mod = eventGoalOverride(sim, goal.id);
  let text = mod.overrideText ? renderText(sim, mod.overrideText, { title: def.title }) : renderText(sim, goal.text, { title: def.title, goalWant: wantOf(sim, def) });
  // Preserve legacy $3,000 display for pre-raise saves on goal 0.
  if (idx === 0 && !mod.overrideText && 'type' in goal.when && goal.when.type === 'statAtLeast' && goal.when.useLegacyWant) {
    const w = wantOf(sim, def);
    if (w !== goal.when.value) text = text.replace(money(goal.when.value), money(w));
  }
  const hint = mod.overrideHint ? renderText(sim, mod.overrideHint, { title: def.title }) : formatGoalProgress(sim, goal.progress);
  return { text, hint };
}

/** The goal to show on screen, while one is still to be met. */
export function scenarioGoal(sim: Sim): { text: string; hint: string } | null {
  const run = sim.state.x.scenario;
  const def = resolveDef(sim);
  if (!def || run.won || run.lost) return null;
  const idx = run.done ?? 0;
  const goal = def.goals[idx];
  if (!goal) return null;
  return goalDisplay(sim, def, goal, idx);
}

/** Moves on as goals are met, saying so once. 'next' when a new goal has come up, 'end' when the run is over. */
export function watchScenario(sim: Sim): 'next' | 'end' | null {
  const run = sim.state.x.scenario;
  const def = resolveDef(sim);
  if (!def || run.won || run.lost) return null;
  const total = def.goals.length;
  const day = () => Math.floor((sim.now() - run.from) / 24) + 1;
  let moved = false;

  while ((run.done ?? 0) < total && goalMet(sim, def, def.goals[run.done ?? 0], run.done ?? 0)) {
    const completed = def.goals[run.done ?? 0];
    run.done = (run.done ?? 0) + 1;
    run.goalDoneAt ??= {};
    run.goalDoneAt[completed.id] = sim.now();
    for (const ef of completed.onComplete ?? []) applyOneShotEffect(sim, ef);
    moved = true;
  }

  if (run.done === total) {
    run.won = day();
    run.show = true;
    endAllActiveEvents(sim);
    sim.say(`${runName(sim)} complete: ${endLine(sim)}. The city is still yours. Carry on.`, 'good');
    return 'end';
  }

  for (const rule of def.loseWhen ?? []) {
    if (evalCondition(sim, rule.when)) {
      run.lost = day();
      run.show = true;
      endAllActiveEvents(sim);
      const ctx = { title: runName(sim), day: run.lost };
      run.loseEndLine = renderText(sim, rule.endLine, ctx);
      sim.say(renderText(sim, rule.say, ctx), 'bad');
      return 'end';
    }
  }

  if (moved) {
    const next = goalDisplay(sim, def, def.goals[run.done!], run.done!);
    sim.say(`Next goal: ${next.text.toLowerCase()}`, 'good');
  }
  return moved ? 'next' : null;
}

/** How a finished run went, to follow its name. */
export function endLine(sim: Sim): string {
  const run = sim.state.x.scenario;
  const def = resolveDef(sim);
  if (run.lost) {
    if (run.loseEndLine) return run.loseEndLine;
    const rule = def?.loseWhen?.[0];
    return rule ? renderText(sim, rule.endLine, { title: runName(sim), day: run.lost }) : `the run was lost on day ${run.lost}`;
  }
  const last = def?.goals[def.goals.length - 1];
  const ctx = { title: runName(sim), day: run.won, goalWant: def ? wantOf(sim, def) : run.want };
  if (last) {
    for (const alt of last.endLineIf ?? []) {
      if (evalCondition(sim, alt.when)) return `${renderText(sim, alt.text, ctx)} by day ${run.won}`;
    }
    if (last.endLine) return `${renderText(sim, last.endLine, ctx)} by day ${run.won}`;
  }
  return `you finished on day ${run.won}`;
}

/** Applies waypoints queued by scenario effects (such as marking the nearest corner crew after Goal 1). */
export function pointTheWay(g: Game) {
  const s = g.sim.state;
  const r = s.x.scenario;
  if (r.pendingWaypoints?.length) {
    while (r.pendingWaypoints.length) {
      const wp = r.pendingWaypoints.shift()!;
      if (wp.onlyIfNoBackedCrew && Object.keys(s.x.rise.crews).length) continue;
      if (wp.target === 'nearestCrew') {
        const at = g.player;
        const spots = s.x.rivals.crews
          .filter(c => !c.hustle && c.state === 'here')
          .map(c => lotPoint(g.city.lots[c.lot], 2))
          .sort((a, b) => (a.x - at.x) ** 2 + (a.z - at.z) ** 2 - ((b.x - at.x) ** 2 + (b.z - at.z) ** 2));
        if (spots[0]) g.waypoint = { ...spots[0], label: wp.label };
      } else if (wp.target === 'shopKind' && wp.shopKind) {
        const target = shops(g.sim, (_, k) => k === wp.shopKind)[0];
        if (target) g.waypoint = { ...lotPoint(g.sim.lot(target), 0), label: wp.label };
      } else if (wp.target === 'place' && wp.placeKey) {
        const lot = resolvePlaceLot(g.sim, wp.placeKey);
        if (lot !== undefined) g.waypoint = { ...lotPoint(g.city.lots[lot], 0), label: wp.label };
      }
    }
    return;
  }
  // Legacy fallback only for pre-JSON Grow house saves (id === 'weed') without goalDoneAt.
  if (r.id !== 'weed' || r.goalDoneAt || (r.done ?? 0) !== 1 || r.won || Object.keys(s.x.rise.crews).length) return;
  const at = g.player;
  const spots = s.x.rivals.crews
    .filter(c => !c.hustle && c.state === 'here')
    .map(c => lotPoint(g.city.lots[c.lot], 2))
    .sort((a, b) => (a.x - at.x) ** 2 + (a.z - at.z) ** 2 - ((b.x - at.x) ** 2 + (b.z - at.z) ** 2));
  if (spots[0]) g.waypoint = { ...spots[0], label: 'A corner crew' };
}
