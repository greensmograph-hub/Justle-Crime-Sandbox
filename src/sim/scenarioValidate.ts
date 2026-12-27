/**
 * Static validator for scenario JSON files.
 * Checks schema shape, unknown blocks, misspelled IDs (items, furniture, weapons, shops),
 * unreachable beats, impossible goals, event cycles, and bad text tokens.
 */
import type { BizKind, DistrictKind } from '../world/city';
import { BIZ, FURN_KEYS, GANGS, ITEM_KEYS } from './data';
import {
  CONDITION_TYPES,
  ONE_SHOT_EFFECT_TYPES,
  ONGOING_EFFECT_TYPES,
  SCENARIO_FORMAT_VERSION,
  WEAPON_IDS,
  type Condition,
  type ScenarioFile,
} from './scenarioTypes';

export interface ValidationIssue {
  file: string;
  field: string;
  message: string;
  allowed?: string;
}

const BIZ_KEYS = Object.keys(BIZ) as BizKind[];
const DISTRICT_KINDS: DistrictKind[] = ['downtown', 'oldtown', 'projects', 'industrial', 'rowhouse', 'suburb'];
const LENGTHS = ['quick', 'medium', 'full'];
const ROLES = ['idle', 'guard', 'runner', 'operator', 'manager', 'hacker'];
const OUTCOMES = ['won', 'settled', 'lost'];
const TONES = ['info', 'good', 'bad'];
const TRIGGER_TYPES = ['dayHour', 'randomDay', 'onGoal', 'afterEvent', 'when'];
const DURATION_TYPES = ['once', 'hours', 'days', 'until', 'forever'];
const SCOPE_TYPES = ['city', 'district', 'gangTurf', 'shop'];
const PROGRESS_TYPES = ['stat', 'crewRaising', 'warProgress', 'static'];
const ALL_EFFECT_TYPES = [...ONE_SHOT_EFFECT_TYPES, ...ONGOING_EFFECT_TYPES];
const BUILTIN_TOKENS = new Set(['cousin', 'cousin.full', 'cousin.shop', 'title', 'day', 'amount', 'scope', 'goal.want']);

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

/** Detects simple static contradictions like `all: [X, { not: X }]` or `all: []` / `any: []`. */
function isContradictory(cond: unknown): string | null {
  if (!isObj(cond)) return null;
  if (Array.isArray(cond.all)) {
    const pos = new Set<string>();
    const neg = new Set<string>();
    for (const c of cond.all) {
      const sub = isContradictory(c);
      if (sub) return sub;
      if (isObj(c) && 'not' in c) neg.add(stableJson(c.not));
      else pos.add(stableJson(c));
    }
    for (const p of pos) if (neg.has(p)) return 'condition contradicts itself (requires a condition and its negation at the same time)';
  }
  if (Array.isArray(cond.any)) {
    if (cond.any.length === 0) return '"any" has no branches and can never be true';
    if (cond.any.every(c => isContradictory(c) !== null)) return 'every branch of "any" is impossible';
  }
  if ('not' in cond && isObj(cond.not) && Array.isArray(cond.not.all) && cond.not.all.length === 0) {
    return '"not" of an empty "all" is always false';
  }
  return null;
}

/** Collects all `daysSinceBeat` beat IDs referenced inside a condition. */
function beatDeps(cond: unknown, out: string[] = []): string[] {
  if (!isObj(cond)) return out;
  if (Array.isArray(cond.all)) for (const c of cond.all) beatDeps(c, out);
  if (Array.isArray(cond.any)) for (const c of cond.any) beatDeps(c, out);
  if ('not' in cond) beatDeps(cond.not, out);
  if (cond.type === 'daysSinceBeat' && typeof cond.beat === 'string') out.push(cond.beat);
  return out;
}

export function validateScenario(data: unknown, file = '<memory>'): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const err = (field: string, message: string, allowed?: string) => issues.push({ file, field, message, allowed });

  if (!isObj(data)) {
    err('(root)', 'scenario file must be a JSON object');
    return issues;
  }

  if (data.formatVersion !== SCENARIO_FORMAT_VERSION) {
    err('formatVersion', `unsupported formatVersion "${String(data.formatVersion)}"`, String(SCENARIO_FORMAT_VERSION));
  }

  for (const k of ['id', 'title', 'note', 'blurb', 'brief', 'kit'] as const) {
    if (typeof data[k] !== 'string' || !(data[k] as string).trim()) {
      err(k, `"${k}" must be a non-empty string`);
    }
  }
  if (typeof data.parDays !== 'number' || !Number.isFinite(data.parDays) || data.parDays <= 0) {
    err('parDays', '"parDays" must be a positive number');
  }
  if (data.length !== undefined && !LENGTHS.includes(String(data.length))) {
    err('length', `unknown length "${String(data.length)}"`, LENGTHS.join(', '));
  }
  if (data.group !== undefined) {
    if (!isObj(data.group)) err('group', '"group" must be an object');
    else {
      for (const k of ['id', 'name', 'note'] as const) {
        if (typeof data.group[k] !== 'string' || !(data.group[k] as string).trim()) err(`group.${k}`, `"group.${k}" must be a non-empty string`);
      }
    }
  }

  // Collect IDs for cross-reference checks.
  const goalIds = new Set<string>();
  const beatIds = new Set<string>();
  const eventIds = new Set<string>();
  const savedGangs = new Set<string>();
  const savedPlaces = new Set<string>();
  const goalsArr = Array.isArray(data.goals) ? data.goals : [];
  const beatsArr = Array.isArray(data.beats) ? data.beats : [];
  const eventsArr = Array.isArray(data.events) ? data.events : [];

  for (let i = 0; i < goalsArr.length; i++) {
    const g = goalsArr[i];
    if (isObj(g) && typeof g.id === 'string') {
      if (goalIds.has(g.id)) err(`goals[${i}].id`, `duplicate goal id "${g.id}"`);
      goalIds.add(g.id);
    }
  }
  for (let i = 0; i < beatsArr.length; i++) {
    const b = beatsArr[i];
    if (isObj(b) && typeof b.id === 'string') {
      if (beatIds.has(b.id)) err(`beats[${i}].id`, `duplicate beat id "${b.id}"`);
      beatIds.add(b.id);
    }
  }
  for (let i = 0; i < eventsArr.length; i++) {
    const ev = eventsArr[i];
    if (isObj(ev) && typeof ev.id === 'string') {
      if (eventIds.has(ev.id)) err(`events[${i}].id`, `duplicate event id "${ev.id}"`);
      eventIds.add(ev.id);
    }
  }

  // Pre-scan effects to collect saved gang/place keys.
  const scanEffectsForRefs = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const e of list) {
      if (!isObj(e)) continue;
      if ((e.type === 'lockUpGang' || e.type === 'pickGang') && typeof e.saveAs === 'string') savedGangs.add(e.saveAs);
      if (e.type === 'placeEncounter' && typeof e.id === 'string') savedPlaces.add(e.id);
    }
  };
  scanEffectsForRefs(data.cityChanges);
  for (const g of goalsArr) if (isObj(g)) scanEffectsForRefs(g.onComplete);
  for (const b of beatsArr) if (isObj(b)) { scanEffectsForRefs(b.prepare); scanEffectsForRefs(b.then); }
  for (const ev of eventsArr) if (isObj(ev)) { scanEffectsForRefs(ev.effects); scanEffectsForRefs(ev.endEffects); }

  // Helper: check text tokens.
  const checkText = (field: string, text: unknown) => {
    if (typeof text !== 'string') return;
    const re = /\{([a-zA-Z0-9_.-]+)\}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const tok = m[1];
      if (BUILTIN_TOKENS.has(tok)) continue;
      if (tok.startsWith('gang.') || tok.startsWith('boss.')) {
        const rest = tok.slice(5);
        const key = rest.endsWith('.cap') ? rest.slice(0, -4) : rest;
        if (!savedGangs.has(key) && !GANGS.includes(Number(key) as 1 | 2 | 3 | 4)) {
          err(field, `token "{${tok}}" refers to gang key "${key}" which is never saved by pickGang or lockUpGang`);
        }
        continue;
      }
      if (tok.startsWith('place.')) {
        const key = tok.slice(6);
        if (!savedPlaces.has(key)) {
          err(field, `token "{${tok}}" refers to place key "${key}" which is never saved by placeEncounter`);
        }
        continue;
      }
      err(field, `unknown text token "{${tok}}"`, 'cousin, cousin.full, cousin.shop, gang.<key>, boss.<key>, place.<key>, goal.want, day, title, amount, scope');
    }
  };

  // Helper: check condition tree.
  const checkCondition = (field: string, cond: unknown, opts?: { allowGoalCount?: number }) => {
    if (!isObj(cond)) {
      err(field, 'condition must be an object');
      return;
    }
    if ('all' in cond) {
      if (!Array.isArray(cond.all)) err(`${field}.all`, '"all" must be an array of conditions');
      else cond.all.forEach((c, i) => checkCondition(`${field}.all[${i}]`, c, opts));
      const contra = isContradictory(cond);
      if (contra) err(field, contra);
      return;
    }
    if ('any' in cond) {
      if (!Array.isArray(cond.any)) err(`${field}.any`, '"any" must be an array of conditions');
      else cond.any.forEach((c, i) => checkCondition(`${field}.any[${i}]`, c, opts));
      const contra = isContradictory(cond);
      if (contra) err(field, contra);
      return;
    }
    if ('not' in cond) {
      checkCondition(`${field}.not`, cond.not, opts);
      return;
    }

    const type = cond.type;
    if (typeof type !== 'string' || !(CONDITION_TYPES as readonly string[]).includes(type)) {
      err(`${field}.type`, `unknown condition type "${String(type)}"`, CONDITION_TYPES.join(', '));
      return;
    }
    switch (type) {
      case 'statAtLeast':
        if (typeof cond.stat !== 'string' || !cond.stat) err(`${field}.stat`, 'must be a non-empty stat name');
        if (typeof cond.value !== 'number' || cond.value < 0) err(`${field}.value`, 'must be a non-negative number');
        break;
      case 'daysPassed':
        if (typeof cond.days !== 'number' || cond.days < 0) err(`${field}.days`, 'must be a non-negative number');
        break;
      case 'daysSinceBeat':
        if (typeof cond.beat !== 'string' || !beatIds.has(cond.beat)) {
          err(`${field}.beat`, `unknown beat id "${String(cond.beat)}"`, [...beatIds].join(', ') || '(no beats defined)');
        }
        if (typeof cond.days !== 'number' || cond.days < 0) err(`${field}.days`, 'must be a non-negative number');
        break;
      case 'goalsReached':
        if (typeof cond.count !== 'number' || cond.count < 0) err(`${field}.count`, 'must be a non-negative number');
        else if (opts?.allowGoalCount !== undefined && cond.count > opts.allowGoalCount) {
          err(`${field}.count`, `asks for ${cond.count} goals reached, but scenario only has ${opts.allowGoalCount} goal(s)`);
        }
        break;
      case 'cashAtLeast':
        if (typeof cond.amount !== 'number' || cond.amount < 0) err(`${field}.amount`, 'must be a non-negative number');
        break;
      case 'hasItem':
        if (typeof cond.item !== 'string' || !(ITEM_KEYS as readonly string[]).includes(cond.item)) {
          err(`${field}.item`, `unknown item "${String(cond.item)}"`, ITEM_KEYS.slice(0, 12).join(', ') + ', ...');
        }
        if (cond.count !== undefined && (typeof cond.count !== 'number' || cond.count < 1)) err(`${field}.count`, 'must be >= 1');
        break;
      case 'hasWeapon':
        if (typeof cond.weapon !== 'string' || !(WEAPON_IDS as readonly string[]).includes(cond.weapon)) {
          err(`${field}.weapon`, `unknown weapon "${String(cond.weapon)}"`, WEAPON_IDS.join(', '));
        }
        break;
      case 'ownsFurniture':
        if (typeof cond.kind !== 'string' || !(FURN_KEYS as readonly string[]).includes(cond.kind)) {
          err(`${field}.kind`, `unknown furniture kind "${String(cond.kind)}"`, FURN_KEYS.slice(0, 12).join(', ') + ', ...');
        }
        if (cond.count !== undefined && (typeof cond.count !== 'number' || cond.count < 1)) err(`${field}.count`, 'must be >= 1');
        break;
      case 'ownsPlaces':
      case 'crewCount':
        if (typeof cond.count !== 'number' || cond.count < 0) err(`${field}.count`, 'must be a non-negative number');
        if (type === 'crewCount' && cond.role !== undefined && !ROLES.includes(String(cond.role))) {
          err(`${field}.role`, `unknown role "${String(cond.role)}"`, ROLES.join(', '));
        }
        break;
      case 'hasBackedCrew':
        if (cond.minStage !== undefined && ![0, 1, 2].includes(Number(cond.minStage))) err(`${field}.minStage`, 'must be 0, 1, or 2', '0, 1, 2');
        break;
      case 'gangGone':
        if (typeof cond.gang === 'number') {
          if (!GANGS.includes(cond.gang as 1 | 2 | 3 | 4)) err(`${field}.gang`, `invalid gang id ${cond.gang}`, '1, 2, 3, 4');
        } else if (typeof cond.gang !== 'string' || !savedGangs.has(cond.gang)) {
          err(`${field}.gang`, `gang key "${String(cond.gang)}" is not saved by any effect`, [...savedGangs, '1', '2', '3', '4'].join(', '));
        }
        break;
      case 'warOutcome':
        if (!Array.isArray(cond.outcomes) || cond.outcomes.length === 0) err(`${field}.outcomes`, 'must be a non-empty array', OUTCOMES.join(', '));
        else {
          for (const o of cond.outcomes) {
            if (!OUTCOMES.includes(String(o))) err(`${field}.outcomes`, `unknown war outcome "${String(o)}"`, OUTCOMES.join(', '));
          }
        }
        break;
      case 'heatAtLeast':
      case 'fedsFileAtLeast':
        if (typeof cond.value !== 'number' || cond.value < 0 || cond.value > 100) err(`${field}.value`, 'must be between 0 and 100');
        break;
      case 'encounterDown':
        if (typeof cond.id !== 'string' || !savedPlaces.has(cond.id)) {
          err(`${field}.id`, `encounter "${String(cond.id)}" is never placed by placeEncounter`);
        }
        break;
      case 'eventActive':
      case 'eventEnded':
      case 'eventCountAtLeast':
        if (typeof cond.event !== 'string' || !eventIds.has(cond.event)) {
          err(`${field}.event`, `unknown event id "${String(cond.event)}"`, [...eventIds].join(', ') || '(no events defined)');
        }
        if (type === 'eventCountAtLeast' && (typeof cond.count !== 'number' || cond.count < 1)) err(`${field}.count`, 'must be >= 1');
        break;
    }
  };

  // Helper: check effect.
  const checkEffect = (field: string, e: unknown, allowOngoing: boolean) => {
    if (!isObj(e)) {
      err(field, 'effect must be an object');
      return;
    }
    const allowed = allowOngoing ? ALL_EFFECT_TYPES : ONE_SHOT_EFFECT_TYPES;
    if (typeof e.type !== 'string' || !(allowed as readonly string[]).includes(e.type)) {
      err(`${field}.type`, `unknown or disallowed effect "${String(e.type)}"`, allowed.join(', '));
      return;
    }
    switch (e.type) {
      case 'giveItem':
        if (typeof e.item !== 'string' || !(ITEM_KEYS as readonly string[]).includes(e.item)) err(`${field}.item`, `unknown item "${String(e.item)}"`);
        if (typeof e.count !== 'number') err(`${field}.count`, 'must be a number');
        break;
      case 'giveWeapon':
        if (typeof e.weapon !== 'string' || !(WEAPON_IDS as readonly string[]).includes(e.weapon)) err(`${field}.weapon`, `unknown weapon "${String(e.weapon)}"`, WEAPON_IDS.join(', '));
        break;
      case 'giveCash':
        if (typeof e.amount !== 'number') err(`${field}.amount`, 'must be a number');
        break;
      case 'changeTrust':
        if (!['cousin', 'nearestShop', 'nearestStreet'].includes(String(e.who))) err(`${field}.who`, `unknown target "${String(e.who)}"`, 'cousin, nearestShop, nearestStreet');
        if (typeof e.delta !== 'number') err(`${field}.delta`, 'must be a number');
        break;
      case 'changeHeat':
      case 'pressFedsFile':
        if (typeof e.delta !== 'number') err(`${field}.delta`, 'must be a number');
        break;
      case 'replaceCousin':
        if (typeof e.first !== 'string' || typeof e.last !== 'string') err(field, '"first" and "last" must be strings');
        checkText(`${field}.report`, e.report);
        break;
      case 'startRecurring':
        if (typeof e.id !== 'string' || !e.id) err(`${field}.id`, 'must be a non-empty string');
        if (!['cashShare', 'heat'].includes(String(e.kind))) err(`${field}.kind`, `unknown recurring kind "${String(e.kind)}"`, 'cashShare, heat');
        if (typeof e.everyDays !== 'number' || e.everyDays < 1) err(`${field}.everyDays`, 'must be >= 1');
        checkText(`${field}.message`, e.message);
        if (e.stopWhen !== undefined) checkCondition(`${field}.stopWhen`, e.stopWhen);
        break;
      case 'addWaypoint':
        if (!['shopKind', 'nearestCrew', 'place'].includes(String(e.target))) err(`${field}.target`, `unknown waypoint target "${String(e.target)}"`, 'shopKind, nearestCrew, place');
        if (e.target === 'shopKind' && !(BIZ_KEYS as readonly string[]).includes(String(e.shopKind))) err(`${field}.shopKind`, `unknown shop kind "${String(e.shopKind)}"`, BIZ_KEYS.join(', '));
        checkText(`${field}.label`, e.label);
        break;
      case 'say':
        if (typeof e.text !== 'string') err(`${field}.text`, 'must be a string');
        checkText(`${field}.text`, e.text);
        if (e.tone !== undefined && !TONES.includes(String(e.tone))) err(`${field}.tone`, `unknown tone "${String(e.tone)}"`, TONES.join(', '));
        break;
      case 'offerJob':
        if (e.item !== undefined && !(ITEM_KEYS as readonly string[]).includes(String(e.item))) err(`${field}.item`, `unknown item "${String(e.item)}"`);
        break;
      case 'modifyPrice':
      case 'modifyDemand':
        if (typeof e.multiplier !== 'number' || e.multiplier <= 0) err(`${field}.multiplier`, 'must be a positive number');
        if (Array.isArray(e.items)) {
          for (const it of e.items) if (!(ITEM_KEYS as readonly string[]).includes(String(it))) err(`${field}.items`, `unknown item "${String(it)}"`);
        }
        break;
      case 'supplyShortage':
        if (!Array.isArray(e.items) || e.items.length === 0) err(`${field}.items`, 'must be a non-empty array of item ids');
        else for (const it of e.items) if (!(ITEM_KEYS as readonly string[]).includes(String(it))) err(`${field}.items`, `unknown item "${String(it)}"`);
        break;
      case 'tempLaw':
        for (const k of ['legal', 'banned'] as const) {
          if (Array.isArray(e[k])) {
            for (const it of e[k] as unknown[]) if (!(ITEM_KEYS as readonly string[]).includes(String(it))) err(`${field}.${k}`, `unknown item "${String(it)}"`);
          }
        }
        break;
      case 'shopHours':
        if (Array.isArray(e.kinds)) {
          for (const k of e.kinds) if (!(BIZ_KEYS as readonly string[]).includes(String(k))) err(`${field}.kinds`, `unknown shop kind "${String(k)}"`, BIZ_KEYS.join(', '));
        }
        break;
      case 'jobPay':
        if (typeof e.multiplier !== 'number' || e.multiplier <= 0) err(`${field}.multiplier`, 'must be a positive number');
        break;
    }
  };

  // Validate start
  if (!isObj(data.start)) {
    err('start', '"start" must be an object');
  } else {
    const st = data.start;
    if (typeof st.cash !== 'number' || st.cash < 0) err('start.cash', 'must be a non-negative number');
    if (st.bank !== undefined && (typeof st.bank !== 'number' || st.bank < 0)) err('start.bank', 'must be a non-negative number');
    if (st.rivals !== undefined && ![0, 1, 2].includes(Number(st.rivals))) err('start.rivals', 'must be 0, 1, or 2', '0, 1, 2');
    if (st.hour !== undefined && (typeof st.hour !== 'number' || st.hour < 0 || st.hour >= 24)) err('start.hour', 'must be between 0 and 23');
    if (isObj(st.items)) {
      for (const loc of ['bag', 'home'] as const) {
        const map = st.items[loc];
        if (isObj(map)) {
          for (const [k, v] of Object.entries(map)) {
            if (!(ITEM_KEYS as readonly string[]).includes(k)) err(`start.items.${loc}.${k}`, `unknown item "${k}"`);
            if (typeof v !== 'number' || v < 0) err(`start.items.${loc}.${k}`, 'count must be a non-negative number');
          }
        }
      }
    }
    if (Array.isArray(st.weapons)) {
      st.weapons.forEach((w, i) => {
        if (!isObj(w) || !(WEAPON_IDS as readonly string[]).includes(String(w.id))) {
          err(`start.weapons[${i}].id`, `unknown weapon "${String(isObj(w) ? w.id : w)}"`, WEAPON_IDS.join(', '));
        }
      });
    }
    if (Array.isArray(st.furniture)) {
      st.furniture.forEach((f, i) => {
        if (!isObj(f) || !(FURN_KEYS as readonly string[]).includes(String(f.kind))) {
          err(`start.furniture[${i}].kind`, `unknown furniture kind "${String(isObj(f) ? f.kind : f)}"`);
        }
      });
    }
    if (Array.isArray(st.shops)) {
      st.shops.forEach((s, i) => {
        if (!isObj(s) || !Array.isArray(s.kinds)) err(`start.shops[${i}]`, 'must have a "kinds" array');
        else {
          for (const k of s.kinds) {
            if (!(BIZ_KEYS as readonly string[]).includes(String(k))) err(`start.shops[${i}].kinds`, `unknown shop kind "${String(k)}"`, BIZ_KEYS.join(', '));
          }
        }
      });
    }
    if (isObj(st.place)) {
      if (st.place.face !== undefined && !(FURN_KEYS as readonly string[]).includes(String(st.place.face))) {
        err('start.place.face', `unknown furniture kind "${String(st.place.face)}"`);
      }
      if (isObj(st.place.waypoint) && !(BIZ_KEYS as readonly string[]).includes(String(st.place.waypoint.shopKind))) {
        err('start.place.waypoint.shopKind', `unknown shop kind "${String(st.place.waypoint.shopKind)}"`, BIZ_KEYS.join(', '));
      }
    }
  }

  // Validate cityChanges
  if (data.cityChanges !== undefined) {
    if (!Array.isArray(data.cityChanges)) err('cityChanges', 'must be an array');
    else data.cityChanges.forEach((e, i) => checkEffect(`cityChanges[${i}]`, e, false));
  }

  // Validate goals
  if (!Array.isArray(data.goals) || data.goals.length === 0) {
    err('goals', '"goals" must be a non-empty array');
  } else {
    data.goals.forEach((g, i) => {
      if (!isObj(g)) { err(`goals[${i}]`, 'goal must be an object'); return; }
      if (typeof g.id !== 'string' || !g.id) err(`goals[${i}].id`, 'must be a non-empty string');
      if (typeof g.text !== 'string' || !g.text) err(`goals[${i}].text`, 'must be a non-empty string');
      checkText(`goals[${i}].text`, g.text);
      checkText(`goals[${i}].endLine`, g.endLine);
      checkCondition(`goals[${i}].when`, g.when, { allowGoalCount: goalsArr.length });
      if (!isObj(g.progress) || !PROGRESS_TYPES.includes(String(g.progress.type))) {
        err(`goals[${i}].progress.type`, `unknown progress type "${String(isObj(g.progress) ? g.progress.type : g.progress)}"`, PROGRESS_TYPES.join(', '));
      }
      if (Array.isArray(g.endLineIf)) {
        g.endLineIf.forEach((alt, j) => {
          if (!isObj(alt)) err(`goals[${i}].endLineIf[${j}]`, 'must be an object');
          else { checkCondition(`goals[${i}].endLineIf[${j}].when`, alt.when); checkText(`goals[${i}].endLineIf[${j}].text`, alt.text); }
        });
      }
      if (Array.isArray(g.onComplete)) g.onComplete.forEach((e, j) => checkEffect(`goals[${i}].onComplete[${j}]`, e, false));
    });
  }

  // Validate loseWhen
  if (Array.isArray(data.loseWhen)) {
    data.loseWhen.forEach((r, i) => {
      if (!isObj(r)) { err(`loseWhen[${i}]`, 'must be an object'); return; }
      checkCondition(`loseWhen[${i}].when`, r.when, { allowGoalCount: goalsArr.length });
      checkText(`loseWhen[${i}].say`, r.say);
      checkText(`loseWhen[${i}].endLine`, r.endLine);
    });
  }

  // Validate beats + reachability cycle check
  const beatDepMap = new Map<string, string[]>();
  if (Array.isArray(data.beats)) {
    data.beats.forEach((b, i) => {
      if (!isObj(b)) { err(`beats[${i}]`, 'beat must be an object'); return; }
      if (typeof b.id !== 'string' || !b.id) err(`beats[${i}].id`, 'must be a non-empty string');
      if (typeof b.from !== 'string' || !b.from) err(`beats[${i}].from`, 'must be a non-empty string');
      if (typeof b.text !== 'string' || !b.text) err(`beats[${i}].text`, 'must be a non-empty string');
      checkText(`beats[${i}].from`, b.from);
      checkText(`beats[${i}].text`, b.text);
      if (b.when !== undefined) {
        checkCondition(`beats[${i}].when`, b.when, { allowGoalCount: goalsArr.length });
        if (typeof b.id === 'string') beatDepMap.set(b.id, beatDeps(b.when));
      }
      if (Array.isArray(b.prepare)) b.prepare.forEach((e, j) => checkEffect(`beats[${i}].prepare[${j}]`, e, false));
      if (Array.isArray(b.then)) b.then.forEach((e, j) => checkEffect(`beats[${i}].then[${j}]`, e, false));
    });
  }
  // Cycle detection on beat dependencies
  for (const id of beatDepMap.keys()) {
    const seen = new Set<string>([id]);
    const stack = [...(beatDepMap.get(id) ?? [])];
    while (stack.length) {
      const cur = stack.pop()!;
      if (cur === id) {
        err(`beats`, `beat "${id}" can never come up because its daysSinceBeat chain loops back to itself`);
        break;
      }
      if (seen.has(cur)) continue;
      seen.add(cur);
      for (const next of beatDepMap.get(cur) ?? []) stack.push(next);
    }
  }

  // Validate events + cycle check
  const eventDepMap = new Map<string, string>();
  if (Array.isArray(data.events)) {
    data.events.forEach((ev, i) => {
      if (!isObj(ev)) { err(`events[${i}]`, 'event must be an object'); return; }
      if (typeof ev.id !== 'string' || !ev.id) err(`events[${i}].id`, 'must be a non-empty string');
      if (typeof ev.title !== 'string' || !ev.title) err(`events[${i}].title`, 'must be a non-empty string');
      if (!isObj(ev.start) || !TRIGGER_TYPES.includes(String(ev.start.type))) {
        err(`events[${i}].start.type`, `unknown trigger type "${String(isObj(ev.start) ? ev.start.type : ev.start)}"`, TRIGGER_TYPES.join(', '));
      } else {
        const tr = ev.start;
        if (tr.type === 'dayHour' && (typeof tr.day !== 'number' || tr.day < 1)) err(`events[${i}].start.day`, 'must be >= 1');
        if (tr.type === 'randomDay') {
          if (typeof tr.minDay !== 'number' || typeof tr.maxDay !== 'number' || tr.minDay < 1 || tr.minDay > tr.maxDay) {
            err(`events[${i}].start`, 'minDay must be >= 1 and <= maxDay');
          }
        }
        if (tr.type === 'onGoal' && (typeof tr.goalId !== 'string' || !goalIds.has(tr.goalId))) {
          err(`events[${i}].start.goalId`, `unknown goal id "${String(tr.goalId)}"`, [...goalIds].join(', '));
        }
        if (tr.type === 'afterEvent') {
          if (typeof tr.event !== 'string' || !eventIds.has(tr.event)) err(`events[${i}].start.event`, `unknown event id "${String(tr.event)}"`, [...eventIds].join(', '));
          else if (typeof ev.id === 'string') eventDepMap.set(ev.id, tr.event);
        }
        if (tr.type === 'when') checkCondition(`events[${i}].start.condition`, tr.condition, { allowGoalCount: goalsArr.length });
        if (tr.onlyIf !== undefined) checkCondition(`events[${i}].start.onlyIf`, tr.onlyIf, { allowGoalCount: goalsArr.length });
      }
      if (!isObj(ev.duration) || !DURATION_TYPES.includes(String(ev.duration.type))) {
        err(`events[${i}].duration.type`, `unknown duration type "${String(isObj(ev.duration) ? ev.duration.type : ev.duration)}"`, DURATION_TYPES.join(', '));
      } else {
        if (ev.duration.type === 'hours' && (typeof ev.duration.hours !== 'number' || ev.duration.hours <= 0)) err(`events[${i}].duration.hours`, 'must be > 0');
        if (ev.duration.type === 'days' && (typeof ev.duration.days !== 'number' || ev.duration.days <= 0)) err(`events[${i}].duration.days`, 'must be > 0');
        if (ev.duration.type === 'until') checkCondition(`events[${i}].duration.condition`, ev.duration.condition, { allowGoalCount: goalsArr.length });
      }
      if (ev.scope !== undefined) {
        if (!isObj(ev.scope) || !SCOPE_TYPES.includes(String(ev.scope.type))) {
          err(`events[${i}].scope.type`, `unknown scope type "${String(isObj(ev.scope) ? ev.scope.type : ev.scope)}"`, SCOPE_TYPES.join(', '));
        } else if (ev.scope.type === 'district' && typeof ev.scope.district === 'string' && ev.scope.district !== 'home' && !DISTRICT_KINDS.includes(ev.scope.district as DistrictKind)) {
          err(`events[${i}].scope.district`, `unknown district "${ev.scope.district}"`, ['home', ...DISTRICT_KINDS].join(', '));
        }
      }
      if (!Array.isArray(ev.effects)) err(`events[${i}].effects`, 'must be an array');
      else ev.effects.forEach((ef, j) => checkEffect(`events[${i}].effects[${j}]`, ef, true));
      if (Array.isArray(ev.endEffects)) ev.endEffects.forEach((ef, j) => checkEffect(`events[${i}].endEffects[${j}]`, ef, false));
      for (const msgKey of ['warn', 'onStart', 'onEnd'] as const) {
        const msg = ev[msgKey];
        if (!isObj(msg)) continue;
        checkText(`events[${i}].${msgKey}.headline`, msg.headline);
        if (isObj(msg.notice)) {
          checkText(`events[${i}].${msgKey}.notice.text`, msg.notice.text);
          if (msg.notice.tone !== undefined && !TONES.includes(String(msg.notice.tone))) err(`events[${i}].${msgKey}.notice.tone`, `unknown tone "${String(msg.notice.tone)}"`, TONES.join(', '));
        }
        if (isObj(msg.call)) {
          checkText(`events[${i}].${msgKey}.call.from`, msg.call.from);
          checkText(`events[${i}].${msgKey}.call.text`, msg.call.text);
        }
      }
    });
  }
  for (const id of eventDepMap.keys()) {
    const seen = new Set<string>([id]);
    let cur: string | undefined = eventDepMap.get(id);
    while (cur) {
      if (cur === id) { err('events', `event "${id}" has a circular afterEvent dependency`); break; }
      if (seen.has(cur)) break;
      seen.add(cur);
      cur = eventDepMap.get(cur);
    }
  }

  // Validate closing
  if (!Array.isArray(data.closing) || data.closing.length === 0) {
    err('closing', '"closing" must be a non-empty array');
  } else {
    data.closing.forEach((line, i) => {
      if (typeof line === 'string') checkText(`closing[${i}]`, line);
      else if (isObj(line) && typeof line.text === 'string') {
        if (line.when !== undefined) checkCondition(`closing[${i}].when`, line.when as Condition, { allowGoalCount: goalsArr.length });
        checkText(`closing[${i}].text`, line.text);
      } else {
        err(`closing[${i}]`, 'closing line must be a string or { when?, text }');
      }
    });
  }

  return issues;
}

export function formatIssues(issues: ValidationIssue[]): string {
  return issues
    .map(i => `${i.file} -> ${i.field}: ${i.message}${i.allowed ? ` (allowed: ${i.allowed})` : ''}`)
    .join('\n');
}

export function isValidScenario(data: unknown, file?: string): data is ScenarioFile {
  return validateScenario(data, file).length === 0;
}
