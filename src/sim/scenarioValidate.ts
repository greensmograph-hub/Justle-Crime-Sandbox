/**
 * Static validator for scenario JSON files.
 * Checks schema shape, unknown fields (catches typos like "beets", "wen"), unknown blocks,
 * misspelled IDs (items, furniture, weapons, shops, stats, deeds, vehicles, roles),
 * non-array list fields, unreachable beats, impossible goals, event cycles, and bad text tokens.
 */
import type { BizKind, DistrictKind } from '../world/city';
import { BIZ, FURN_KEYS, GANGS, ITEM_KEYS } from './data';
import {
  CONDITION_TYPES,
  DEED_IDS,
  KNOWN_STATS,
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
const VEHICLE_KINDS = ['handtruck', 'bicycle', 'car'];
const PERSON_ROLES = ['street'];
const OUTCOMES = ['won', 'settled', 'lost'];
const TONES = ['info', 'good', 'bad'];
const TRIGGER_TYPES = ['dayHour', 'randomDay', 'onGoal', 'afterEvent', 'when'];
const DURATION_TYPES = ['once', 'hours', 'days', 'until', 'forever'];
const SCOPE_TYPES = ['city', 'district', 'exceptDistrict', 'gangTurf', 'shop'];
const PROGRESS_TYPES = ['stat', 'crewRaising', 'warProgress', 'static'];
const ALL_EFFECT_TYPES = [...ONE_SHOT_EFFECT_TYPES, ...ONGOING_EFFECT_TYPES];
const BUILTIN_TOKENS = new Set(['cousin', 'cousin.full', 'cousin.shop', 'title', 'day', 'amount', 'scope', 'goal.want']);

// Allowed keys per object type (catches typos like "beets" or "wen").
const ROOT_KEYS = new Set([
  '$schema', 'formatVersion', 'id', 'title', 'note', 'blurb', 'brief', 'kit',
  'group', 'length', 'parDays', 'legacy', 'listed', 'start', 'cityChanges',
  'goals', 'loseWhen', 'beats', 'events', 'closing',
]);
const GROUP_KEYS = new Set(['id', 'name', 'note']);
const LEGACY_KEYS = new Set(['id', 'length', 'firstGoalWas']);
const START_KEYS = new Set([
  'cash', 'bank', 'rivals', 'hour', 'pestsClearDays', 'homeUnit', 'bedOnly', 'items', 'weapons',
  'furniture', 'vehicles', 'shops', 'people', 'place',
]);
const GOAL_KEYS = new Set(['id', 'text', 'summary', 'when', 'progress', 'endLine', 'endLineIf', 'onComplete']);
const LOSE_KEYS = new Set(['when', 'say', 'endLine']);
const BEAT_KEYS = new Set(['id', 'from', 'text', 'when', 'prepare', 'then']);
const EVENT_KEYS = new Set(['id', 'title', 'start', 'warn', 'duration', 'repeat', 'scope', 'effects', 'endEffects', 'onStart', 'onEnd']);
const REPEAT_KEYS = new Set(['everyDays', 'everyHours', 'maxTimes', 'stopWhen']);
const MSG_KEYS = new Set(['hoursBefore', 'daysBefore', 'headline', 'notice', 'call']);

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

export function isValidStatName(stat: string): boolean {
  if (KNOWN_STATS.has(stat)) return true;
  if (stat.startsWith('sold:')) return (ITEM_KEYS as readonly string[]).includes(stat.slice(5));
  if (stat.startsWith('proof:') || stat.startsWith('ending:') || stat.startsWith('ships:')) return stat.length > 7;
  return false;
}

function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

/** Detects simple static contradictions like `all: [X, { not: X }]` or `any: []`. */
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

  const checkKeys = (field: string, obj: Record<string, unknown>, allowed: ReadonlySet<string>) => {
    for (const k of Object.keys(obj)) {
      if (!allowed.has(k)) {
        err(field === '(root)' ? k : `${field}.${k}`, `unknown field "${k}"`, [...allowed].join(', '));
      }
    }
  };

  if (!isObj(data)) {
    err('(root)', 'scenario file must be a JSON object');
    return issues;
  }

  checkKeys('(root)', data, ROOT_KEYS);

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
  if (data.listed !== undefined && typeof data.listed !== 'boolean') {
    err('listed', '"listed" must be a boolean');
  }
  if (data.group !== undefined) {
    if (!isObj(data.group)) err('group', '"group" must be an object');
    else {
      checkKeys('group', data.group, GROUP_KEYS);
      for (const k of ['id', 'name', 'note'] as const) {
        if (typeof data.group[k] !== 'string' || !(data.group[k] as string).trim()) err(`group.${k}`, `"group.${k}" must be a non-empty string`);
      }
    }
  }
  if (data.legacy !== undefined) {
    if (!isObj(data.legacy)) err('legacy', '"legacy" must be an object');
    else {
      checkKeys('legacy', data.legacy, LEGACY_KEYS);
      if (typeof data.legacy.id !== 'string' || !data.legacy.id) err('legacy.id', 'must be a non-empty string');
      if (!LENGTHS.includes(String(data.legacy.length))) err('legacy.length', `unknown length "${String(data.legacy.length)}"`, LENGTHS.join(', '));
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

  const checkGangRef = (field: string, ref: unknown, allowAny = false) => {
    if (allowAny && ref === 'any') return;
    if (typeof ref === 'number') {
      if (!GANGS.includes(ref as 1 | 2 | 3 | 4)) err(field, `invalid gang id ${ref}`, '1, 2, 3, 4');
    } else if (typeof ref !== 'string' || !savedGangs.has(ref)) {
      err(field, `unknown gang "${String(ref)}"`, [...savedGangs, ...(allowAny ? ['any'] : []), '1', '2', '3', '4'].join(', '));
    }
  };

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
      checkKeys(field, cond, new Set(['all']));
      if (!Array.isArray(cond.all)) err(`${field}.all`, '"all" must be an array of conditions');
      else cond.all.forEach((c, i) => checkCondition(`${field}.all[${i}]`, c, opts));
      const contra = isContradictory(cond);
      if (contra) err(field, contra);
      return;
    }
    if ('any' in cond) {
      checkKeys(field, cond, new Set(['any']));
      if (!Array.isArray(cond.any)) err(`${field}.any`, '"any" must be an array of conditions');
      else cond.any.forEach((c, i) => checkCondition(`${field}.any[${i}]`, c, opts));
      const contra = isContradictory(cond);
      if (contra) err(field, contra);
      return;
    }
    if ('not' in cond) {
      checkKeys(field, cond, new Set(['not']));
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
        checkKeys(field, cond, new Set(['type', 'stat', 'value', 'useLegacyWant']));
        if (typeof cond.stat !== 'string' || !isValidStatName(cond.stat)) {
          err(`${field}.stat`, `unknown stat "${String(cond.stat)}"`, 'weedCash, shineCash, cornerCash, rentIn, earned, racing, sold:<item>, ...');
        }
        if (typeof cond.value !== 'number' || cond.value < 0) err(`${field}.value`, 'must be a non-negative number');
        break;
      case 'daysPassed':
        checkKeys(field, cond, new Set(['type', 'days']));
        if (typeof cond.days !== 'number' || cond.days < 0) err(`${field}.days`, 'must be a non-negative number');
        break;
      case 'daysSinceBeat':
        checkKeys(field, cond, new Set(['type', 'beat', 'days']));
        if (typeof cond.beat !== 'string' || !beatIds.has(cond.beat)) {
          err(`${field}.beat`, `unknown beat id "${String(cond.beat)}"`, [...beatIds].join(', ') || '(no beats defined)');
        }
        if (typeof cond.days !== 'number' || cond.days < 0) err(`${field}.days`, 'must be a non-negative number');
        break;
      case 'goalsReached':
        checkKeys(field, cond, new Set(['type', 'count']));
        if (typeof cond.count !== 'number' || cond.count < 0) err(`${field}.count`, 'must be a non-negative number');
        else if (opts?.allowGoalCount !== undefined && cond.count > opts.allowGoalCount) {
          err(`${field}.count`, `asks for ${cond.count} goals reached, but scenario only has ${opts.allowGoalCount} goal(s)`);
        }
        break;
      case 'cashAtLeast':
        checkKeys(field, cond, new Set(['type', 'amount', 'includeBank']));
        if (typeof cond.amount !== 'number' || cond.amount < 0) err(`${field}.amount`, 'must be a non-negative number');
        break;
      case 'hasItem':
        checkKeys(field, cond, new Set(['type', 'item', 'count', 'where']));
        if (typeof cond.item !== 'string' || !(ITEM_KEYS as readonly string[]).includes(cond.item)) {
          err(`${field}.item`, `unknown item "${String(cond.item)}"`, ITEM_KEYS.slice(0, 12).join(', ') + ', ...');
        }
        if (cond.count !== undefined && (typeof cond.count !== 'number' || cond.count < 1)) err(`${field}.count`, 'must be >= 1');
        if (cond.where !== undefined && !['bag', 'home', 'any'].includes(String(cond.where))) err(`${field}.where`, `unknown location "${String(cond.where)}"`, 'bag, home, any');
        break;
      case 'hasWeapon':
        checkKeys(field, cond, new Set(['type', 'weapon']));
        if (typeof cond.weapon !== 'string' || !(WEAPON_IDS as readonly string[]).includes(cond.weapon)) {
          err(`${field}.weapon`, `unknown weapon "${String(cond.weapon)}"`, WEAPON_IDS.join(', '));
        }
        break;
      case 'ownsFurniture':
        checkKeys(field, cond, new Set(['type', 'kind', 'count', 'at']));
        if (typeof cond.kind !== 'string' || !(FURN_KEYS as readonly string[]).includes(cond.kind)) {
          err(`${field}.kind`, `unknown furniture kind "${String(cond.kind)}"`, FURN_KEYS.slice(0, 12).join(', ') + ', ...');
        }
        if (cond.count !== undefined && (typeof cond.count !== 'number' || cond.count < 1)) err(`${field}.count`, 'must be >= 1');
        if (cond.at !== undefined && !['home', 'any'].includes(String(cond.at))) err(`${field}.at`, `unknown location "${String(cond.at)}"`, 'home, any');
        break;
      case 'ownsPlaces':
      case 'cornersHeldAtLeast':
        checkKeys(field, cond, new Set(['type', 'count']));
        if (typeof cond.count !== 'number' || cond.count < 0) err(`${field}.count`, 'must be a non-negative number');
        break;
      case 'crewCount':
        checkKeys(field, cond, new Set(['type', 'count', 'role']));
        if (typeof cond.count !== 'number' || cond.count < 0) err(`${field}.count`, 'must be a non-negative number');
        if (cond.role !== undefined && !ROLES.includes(String(cond.role))) {
          err(`${field}.role`, `unknown role "${String(cond.role)}"`, ROLES.join(', '));
        }
        break;
      case 'hasBackedCrew':
        checkKeys(field, cond, new Set(['type', 'minStage', 'standing']));
        if (cond.minStage !== undefined && ![0, 1, 2].includes(Number(cond.minStage))) err(`${field}.minStage`, 'must be 0, 1, or 2', '0, 1, 2');
        if (cond.standing !== undefined && !['with', 'any'].includes(String(cond.standing))) err(`${field}.standing`, `unknown standing "${String(cond.standing)}"`, 'with, any');
        break;
      case 'gangGone':
        checkKeys(field, cond, new Set(['type', 'gang']));
        checkGangRef(`${field}.gang`, cond.gang, false);
        break;
      case 'gangOpinionAtLeast':
      case 'gangOpinionAtMost':
        checkKeys(field, cond, new Set(['type', 'gang', 'value']));
        checkGangRef(`${field}.gang`, cond.gang, true);
        if (typeof cond.value !== 'number' || cond.value < -100 || cond.value > 100) err(`${field}.value`, 'must be between -100 and 100');
        break;
      case 'gangHostilityAtLeast':
        checkKeys(field, cond, new Set(['type', 'gang', 'value']));
        checkGangRef(`${field}.gang`, cond.gang, true);
        if (typeof cond.value !== 'number' || cond.value < 0 || cond.value > 100) err(`${field}.value`, 'must be between 0 and 100');
        break;
      case 'bossDeed':
        checkKeys(field, cond, new Set(['type', 'gang', 'deed']));
        checkGangRef(`${field}.gang`, cond.gang, true);
        if (typeof cond.deed !== 'string' || !(DEED_IDS as readonly string[]).includes(cond.deed)) {
          err(`${field}.deed`, `unknown boss deed "${String(cond.deed)}"`, DEED_IDS.join(', '));
        }
        break;
      case 'warActive':
        checkKeys(field, cond, new Set(['type', 'minDays']));
        if (cond.minDays !== undefined && (typeof cond.minDays !== 'number' || cond.minDays < 0)) err(`${field}.minDays`, 'must be a non-negative number');
        break;
      case 'warEnded':
      case 'runLost':
        checkKeys(field, cond, new Set(['type']));
        break;
      case 'warOutcome':
        checkKeys(field, cond, new Set(['type', 'outcomes']));
        if (!Array.isArray(cond.outcomes) || cond.outcomes.length === 0) err(`${field}.outcomes`, 'must be a non-empty array', OUTCOMES.join(', '));
        else {
          for (const o of cond.outcomes) {
            if (!OUTCOMES.includes(String(o))) err(`${field}.outcomes`, `unknown war outcome "${String(o)}"`, OUTCOMES.join(', '));
          }
        }
        break;
      case 'heatAtLeast':
        checkKeys(field, cond, new Set(['type', 'value', 'where']));
        if (typeof cond.value !== 'number' || cond.value < 0 || cond.value > 100) err(`${field}.value`, 'must be between 0 and 100');
        if (cond.where !== undefined && !['home', 'max'].includes(String(cond.where))) err(`${field}.where`, `unknown location "${String(cond.where)}"`, 'home, max');
        break;
      case 'fedsFileAtLeast':
        checkKeys(field, cond, new Set(['type', 'value']));
        if (typeof cond.value !== 'number' || cond.value < 0 || cond.value > 100) err(`${field}.value`, 'must be between 0 and 100');
        break;
      case 'encounterDown':
        checkKeys(field, cond, new Set(['type', 'id']));
        if (typeof cond.id !== 'string' || !savedPlaces.has(cond.id)) {
          err(`${field}.id`, `encounter "${String(cond.id)}" is never placed by placeEncounter`);
        }
        break;
      case 'flagSet':
        checkKeys(field, cond, new Set(['type', 'flag']));
        if (typeof cond.flag !== 'string' || !cond.flag) err(`${field}.flag`, 'must be a non-empty string');
        break;
      case 'eventActive':
      case 'eventEnded':
        checkKeys(field, cond, new Set(['type', 'event']));
        if (typeof cond.event !== 'string' || !eventIds.has(cond.event)) {
          err(`${field}.event`, `unknown event id "${String(cond.event)}"`, [...eventIds].join(', ') || '(no events defined)');
        }
        break;
      case 'eventCountAtLeast':
        checkKeys(field, cond, new Set(['type', 'event', 'count']));
        if (typeof cond.event !== 'string' || !eventIds.has(cond.event)) {
          err(`${field}.event`, `unknown event id "${String(cond.event)}"`, [...eventIds].join(', ') || '(no events defined)');
        }
        if (typeof cond.count !== 'number' || cond.count < 1) err(`${field}.count`, 'must be >= 1');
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
        checkKeys(field, e, new Set(['type', 'item', 'count', 'where']));
        if (typeof e.item !== 'string' || !(ITEM_KEYS as readonly string[]).includes(e.item)) err(`${field}.item`, `unknown item "${String(e.item)}"`);
        if (typeof e.count !== 'number') err(`${field}.count`, 'must be a number');
        if (e.where !== undefined && !['bag', 'home'].includes(String(e.where))) err(`${field}.where`, `unknown location "${String(e.where)}"`, 'bag, home');
        break;
      case 'giveWeapon':
        checkKeys(field, e, new Set(['type', 'weapon', 'ammo']));
        if (typeof e.weapon !== 'string' || !(WEAPON_IDS as readonly string[]).includes(e.weapon)) err(`${field}.weapon`, `unknown weapon "${String(e.weapon)}"`, WEAPON_IDS.join(', '));
        break;
      case 'giveCash':
        checkKeys(field, e, new Set(['type', 'amount', 'bank']));
        if (typeof e.amount !== 'number') err(`${field}.amount`, 'must be a number');
        break;
      case 'changeTrust':
        checkKeys(field, e, new Set(['type', 'who', 'delta', 'reason']));
        if (!['cousin', 'nearestShop', 'nearestStreet'].includes(String(e.who))) err(`${field}.who`, `unknown target "${String(e.who)}"`, 'cousin, nearestShop, nearestStreet');
        if (typeof e.delta !== 'number') err(`${field}.delta`, 'must be a number');
        break;
      case 'changeHeat':
        checkKeys(field, e, new Set(['type', 'delta', 'where']));
        if (typeof e.delta !== 'number') err(`${field}.delta`, 'must be a number');
        if (e.where !== undefined && !['home', 'all', 'scope'].includes(String(e.where))) err(`${field}.where`, `unknown location "${String(e.where)}"`, 'home, all, scope');
        break;
      case 'pressFedsFile':
        checkKeys(field, e, new Set(['type', 'delta', 'reason']));
        if (typeof e.delta !== 'number') err(`${field}.delta`, 'must be a number');
        break;
      case 'lockUpGang':
        checkKeys(field, e, new Set(['type', 'which', 'saveAs']));
        if (!['nearestHome', 'strongest'].includes(String(e.which)) && !GANGS.includes(Number(e.which) as 1 | 2 | 3 | 4)) {
          err(`${field}.which`, `unknown gang selector "${String(e.which)}"`, 'nearestHome, strongest, 1, 2, 3, 4');
        }
        break;
      case 'pickGang':
        checkKeys(field, e, new Set(['type', 'which', 'saveAs', 'mustFall']));
        if (!['nearestHome', 'strongest'].includes(String(e.which)) && !GANGS.includes(Number(e.which) as 1 | 2 | 3 | 4)) {
          err(`${field}.which`, `unknown gang selector "${String(e.which)}"`, 'nearestHome, strongest, 1, 2, 3, 4');
        }
        if (typeof e.saveAs !== 'string' || !e.saveAs) err(`${field}.saveAs`, 'must be a non-empty string');
        break;
      case 'replaceCousin':
        checkKeys(field, e, new Set(['type', 'first', 'last', 'keepDealing', 'report']));
        if (typeof e.first !== 'string' || typeof e.last !== 'string') err(field, '"first" and "last" must be strings');
        checkText(`${field}.report`, e.report);
        break;
      case 'placeEncounter':
        checkKeys(field, e, new Set(['type', 'id', 'name', 'friendTitle', 'friends', 'where', 'hp', 'arms', 'onlyDuringWar', 'fileOnDown', 'fileReason', 'downMessage', 'stopRecurring']));
        if (typeof e.id !== 'string' || !e.id) err(`${field}.id`, 'must be a non-empty string');
        if (typeof e.name !== 'string' || !e.name) err(`${field}.name`, 'must be a non-empty string');
        if (!['farBar', 'nearBar', 'scopeShop'].includes(String(e.where))) err(`${field}.where`, `unknown location "${String(e.where)}"`, 'farBar, nearBar, scopeShop');
        break;
      case 'startRecurring':
        checkKeys(field, e, new Set(['type', 'id', 'kind', 'everyDays', 'share', 'max', 'amount', 'message', 'tone', 'stopWhen']));
        if (typeof e.id !== 'string' || !e.id) err(`${field}.id`, 'must be a non-empty string');
        if (!['cashShare', 'heat'].includes(String(e.kind))) err(`${field}.kind`, `unknown recurring kind "${String(e.kind)}"`, 'cashShare, heat');
        if (typeof e.everyDays !== 'number' || e.everyDays < 1) err(`${field}.everyDays`, 'must be >= 1');
        checkText(`${field}.message`, e.message);
        if (e.stopWhen !== undefined) checkCondition(`${field}.stopWhen`, e.stopWhen);
        break;
      case 'stopRecurring':
        checkKeys(field, e, new Set(['type', 'id']));
        if (typeof e.id !== 'string' || !e.id) err(`${field}.id`, 'must be a non-empty string');
        break;
      case 'addWaypoint':
        checkKeys(field, e, new Set(['type', 'target', 'shopKind', 'placeKey', 'label', 'onlyIfNoBackedCrew']));
        if (!['shopKind', 'nearestCrew', 'place'].includes(String(e.target))) err(`${field}.target`, `unknown waypoint target "${String(e.target)}"`, 'shopKind, nearestCrew, place');
        if (e.target === 'shopKind' && !(BIZ_KEYS as readonly string[]).includes(String(e.shopKind))) err(`${field}.shopKind`, `unknown shop kind "${String(e.shopKind)}"`, BIZ_KEYS.join(', '));
        checkText(`${field}.label`, e.label);
        break;
      case 'setFlag':
        checkKeys(field, e, new Set(['type', 'flag', 'value']));
        if (typeof e.flag !== 'string' || !e.flag) err(`${field}.flag`, 'must be a non-empty string');
        break;
      case 'say':
        checkKeys(field, e, new Set(['type', 'text', 'tone']));
        if (typeof e.text !== 'string') err(`${field}.text`, 'must be a string');
        checkText(`${field}.text`, e.text);
        if (e.tone !== undefined && !TONES.includes(String(e.tone))) err(`${field}.tone`, `unknown tone "${String(e.tone)}"`, TONES.join(', '));
        break;
      case 'triggerRaid':
        checkKeys(field, e, new Set(['type', 'gang']));
        if (e.gang !== undefined) checkGangRef(`${field}.gang`, e.gang, false);
        break;
      case 'offerJob':
        checkKeys(field, e, new Set(['type', 'kind', 'item', 'count', 'pay', 'hours']));
        if (e.kind !== undefined && !['deliver', 'fetch', 'collect'].includes(String(e.kind))) err(`${field}.kind`, `unknown job kind "${String(e.kind)}"`, 'deliver, fetch, collect');
        if (e.item !== undefined && !(ITEM_KEYS as readonly string[]).includes(String(e.item))) err(`${field}.item`, `unknown item "${String(e.item)}"`);
        break;
      case 'modifyPrice':
        checkKeys(field, e, new Set(['type', 'items', 'multiplier', 'side']));
        if (typeof e.multiplier !== 'number' || e.multiplier <= 0) err(`${field}.multiplier`, 'must be a positive number');
        if (e.side !== undefined && !['sell', 'buy', 'both'].includes(String(e.side))) err(`${field}.side`, `unknown side "${String(e.side)}"`, 'sell, buy, both');
        if (e.items !== undefined) {
          if (!Array.isArray(e.items)) err(`${field}.items`, 'must be an array');
          else for (const it of e.items) if (!(ITEM_KEYS as readonly string[]).includes(String(it))) err(`${field}.items`, `unknown item "${String(it)}"`);
        }
        break;
      case 'modifyDemand':
        checkKeys(field, e, new Set(['type', 'items', 'multiplier']));
        if (typeof e.multiplier !== 'number' || e.multiplier <= 0) err(`${field}.multiplier`, 'must be a positive number');
        if (e.items !== undefined) {
          if (!Array.isArray(e.items)) err(`${field}.items`, 'must be an array');
          else for (const it of e.items) if (!(ITEM_KEYS as readonly string[]).includes(String(it))) err(`${field}.items`, `unknown item "${String(it)}"`);
        }
        break;
      case 'supplyShortage':
        checkKeys(field, e, new Set(['type', 'items', 'costMultiplier']));
        if (!Array.isArray(e.items) || e.items.length === 0) err(`${field}.items`, 'must be a non-empty array of item ids');
        else for (const it of e.items) if (!(ITEM_KEYS as readonly string[]).includes(String(it))) err(`${field}.items`, `unknown item "${String(it)}"`);
        if (e.costMultiplier !== undefined && (typeof e.costMultiplier !== 'number' || e.costMultiplier <= 0)) err(`${field}.costMultiplier`, 'must be a positive number');
        break;
      case 'extraPolice':
        checkKeys(field, e, new Set(['type', 'cops', 'heatMultiplier', 'heatPerDay']));
        break;
      case 'tempLaw':
        checkKeys(field, e, new Set(['type', 'legal', 'banned', 'rules']));
        for (const k of ['legal', 'banned'] as const) {
          if (e[k] !== undefined) {
            if (!Array.isArray(e[k])) err(`${field}.${k}`, 'must be an array');
            else for (const it of e[k] as unknown[]) if (!(ITEM_KEYS as readonly string[]).includes(String(it))) err(`${field}.${k}`, `unknown item "${String(it)}"`);
          }
        }
        break;
      case 'shopHours':
        checkKeys(field, e, new Set(['type', 'closed', 'shutFrom', 'openAt', 'kinds']));
        if (e.kinds !== undefined) {
          if (!Array.isArray(e.kinds)) err(`${field}.kinds`, 'must be an array');
          else for (const k of e.kinds) if (!(BIZ_KEYS as readonly string[]).includes(String(k))) err(`${field}.kinds`, `unknown shop kind "${String(k)}"`, BIZ_KEYS.join(', '));
        }
        break;
      case 'gangMood':
        checkKeys(field, e, new Set(['type', 'gang', 'opinionDelta', 'hostilityPerDay', 'raidsPaused', 'raidChanceMultiplier', 'reason']));
        if (e.gang !== undefined && e.gang !== 'all') checkGangRef(`${field}.gang`, e.gang, false);
        break;
      case 'crowdPresence':
        checkKeys(field, e, new Set(['type', 'footfallMultiplier', 'nightlifeMultiplier']));
        break;
      case 'jobPay':
        checkKeys(field, e, new Set(['type', 'multiplier']));
        if (typeof e.multiplier !== 'number' || e.multiplier <= 0) err(`${field}.multiplier`, 'must be a positive number');
        break;
      case 'modifyGoal':
        checkKeys(field, e, new Set(['type', 'goalId', 'targetMultiplier', 'targetDelta', 'overrideText', 'overrideHint']));
        if (e.goalId !== undefined && (typeof e.goalId !== 'string' || !goalIds.has(e.goalId))) {
          err(`${field}.goalId`, `unknown goal id "${String(e.goalId)}"`, [...goalIds].join(', '));
        }
        checkText(`${field}.overrideText`, e.overrideText);
        checkText(`${field}.overrideHint`, e.overrideHint);
        break;
    }
  };

  // Validate start
  if (!isObj(data.start)) {
    err('start', '"start" must be an object');
  } else {
    const st = data.start;
    checkKeys('start', st, START_KEYS);
    if (typeof st.cash !== 'number' || st.cash < 0) err('start.cash', 'must be a non-negative number');
    if (st.bank !== undefined && (typeof st.bank !== 'number' || st.bank < 0)) err('start.bank', 'must be a non-negative number');
    if (st.rivals !== undefined && ![0, 1, 2].includes(Number(st.rivals))) err('start.rivals', 'must be 0, 1, or 2', '0, 1, 2');
    if (st.hour !== undefined && (typeof st.hour !== 'number' || st.hour < 0 || st.hour >= 24)) err('start.hour', 'must be between 0 and 23');
    if (st.items !== undefined) {
      if (!isObj(st.items)) err('start.items', 'must be an object');
      else {
        checkKeys('start.items', st.items, new Set(['bag', 'home']));
        for (const loc of ['bag', 'home'] as const) {
          const map = st.items[loc];
          if (map !== undefined) {
            if (!isObj(map)) err(`start.items.${loc}`, 'must be an object');
            else {
              for (const [k, v] of Object.entries(map)) {
                if (!(ITEM_KEYS as readonly string[]).includes(k)) err(`start.items.${loc}.${k}`, `unknown item "${k}"`);
                if (typeof v !== 'number' || v < 0) err(`start.items.${loc}.${k}`, 'count must be a non-negative number');
              }
            }
          }
        }
      }
    }
    if (st.weapons !== undefined) {
      if (!Array.isArray(st.weapons)) err('start.weapons', 'must be an array');
      else st.weapons.forEach((w, i) => {
        if (!isObj(w)) err(`start.weapons[${i}]`, 'must be an object');
        else {
          checkKeys(`start.weapons[${i}]`, w, new Set(['id', 'ammo']));
          if (!(WEAPON_IDS as readonly string[]).includes(String(w.id))) err(`start.weapons[${i}].id`, `unknown weapon "${String(w.id)}"`, WEAPON_IDS.join(', '));
        }
      });
    }
    if (st.furniture !== undefined) {
      if (!Array.isArray(st.furniture)) err('start.furniture', 'must be an array');
      else st.furniture.forEach((f, i) => {
        if (!isObj(f)) err(`start.furniture[${i}]`, 'must be an object');
        else {
          checkKeys(`start.furniture[${i}]`, f, new Set(['kind', 'at', 'done', 'left']));
          if (!(FURN_KEYS as readonly string[]).includes(String(f.kind))) err(`start.furniture[${i}].kind`, `unknown furniture kind "${String(f.kind)}"`);
        }
      });
    }
    if (st.vehicles !== undefined) {
      if (!Array.isArray(st.vehicles)) err('start.vehicles', 'must be an array');
      else st.vehicles.forEach((v, i) => {
        if (!isObj(v)) err(`start.vehicles[${i}]`, 'must be an object');
        else {
          checkKeys(`start.vehicles[${i}]`, v, new Set(['kind', 'at', 'grade', 'fit', 'carKind']));
          if (!VEHICLE_KINDS.includes(String(v.kind))) err(`start.vehicles[${i}].kind`, `unknown vehicle kind "${String(v.kind)}"`, VEHICLE_KINDS.join(', '));
          if (v.at !== undefined && !['homeDoor', 'homeKerb'].includes(String(v.at))) err(`start.vehicles[${i}].at`, `unknown placement "${String(v.at)}"`, 'homeDoor, homeKerb');
          if (v.grade !== undefined && ![0, 1, 2].includes(Number(v.grade))) err(`start.vehicles[${i}].grade`, 'must be 0, 1, or 2', '0, 1, 2');
        }
      });
    }
    if (st.shops !== undefined) {
      if (!Array.isArray(st.shops)) err('start.shops', 'must be an array');
      else st.shops.forEach((s, i) => {
        if (!isObj(s)) err(`start.shops[${i}]`, 'must be an object');
        else {
          checkKeys(`start.shops[${i}]`, s, new Set(['count', 'kinds', 'near', 'trust', 'excludeStraight', 'owned']));
          if (typeof s.count !== 'number' || s.count < 1) err(`start.shops[${i}].count`, 'must be >= 1');
          if (!Array.isArray(s.kinds) || s.kinds.length === 0) err(`start.shops[${i}].kinds`, 'must be a non-empty array');
          else for (const k of s.kinds) {
            if (!(BIZ_KEYS as readonly string[]).includes(String(k))) err(`start.shops[${i}].kinds`, `unknown shop kind "${String(k)}"`, BIZ_KEYS.join(', '));
          }
        }
      });
    }
    if (st.people !== undefined) {
      if (!Array.isArray(st.people)) err('start.people', 'must be an array');
      else st.people.forEach((p, i) => {
        if (!isObj(p)) err(`start.people[${i}]`, 'must be an object');
        else {
          checkKeys(`start.people[${i}]`, p, new Set(['count', 'role', 'near', 'trust', 'assign']));
          if (typeof p.count !== 'number' || p.count < 1) err(`start.people[${i}].count`, 'must be >= 1');
          if (!PERSON_ROLES.includes(String(p.role))) err(`start.people[${i}].role`, `unknown person role "${String(p.role)}"`, PERSON_ROLES.join(', '));
          if (p.assign !== undefined && !ROLES.includes(String(p.assign))) err(`start.people[${i}].assign`, `unknown crew role "${String(p.assign)}"`, ROLES.join(', '));
        }
      });
    }
    if (st.place !== undefined) {
      if (!isObj(st.place)) err('start.place', 'must be an object');
      else {
        checkKeys('start.place', st.place, new Set(['at', 'face', 'waypoint']));
        if (st.place.at !== 'home') err('start.place.at', `unknown start location "${String(st.place.at)}"`, 'home');
        if (st.place.face !== undefined && !(FURN_KEYS as readonly string[]).includes(String(st.place.face))) {
          err('start.place.face', `unknown furniture kind "${String(st.place.face)}"`);
        }
        if (st.place.waypoint !== undefined) {
          if (!isObj(st.place.waypoint)) err('start.place.waypoint', 'must be an object');
          else {
            checkKeys('start.place.waypoint', st.place.waypoint, new Set(['shopKind', 'label']));
            if (!(BIZ_KEYS as readonly string[]).includes(String(st.place.waypoint.shopKind))) {
              err('start.place.waypoint.shopKind', `unknown shop kind "${String(st.place.waypoint.shopKind)}"`, BIZ_KEYS.join(', '));
            }
          }
        }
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
      checkKeys(`goals[${i}]`, g, GOAL_KEYS);
      if (typeof g.id !== 'string' || !g.id) err(`goals[${i}].id`, 'must be a non-empty string');
      if (typeof g.text !== 'string' || !g.text) err(`goals[${i}].text`, 'must be a non-empty string');
      checkText(`goals[${i}].text`, g.text);
      checkText(`goals[${i}].endLine`, g.endLine);
      checkCondition(`goals[${i}].when`, g.when, { allowGoalCount: goalsArr.length });
      if (!isObj(g.progress) || !PROGRESS_TYPES.includes(String(g.progress.type))) {
        err(`goals[${i}].progress.type`, `unknown progress type "${String(isObj(g.progress) ? g.progress.type : g.progress)}"`, PROGRESS_TYPES.join(', '));
      } else {
        checkKeys(`goals[${i}].progress`, g.progress, new Set(['type', 'stat', 'format', 'suffix', 'text']));
        if (g.progress.type === 'stat' && (typeof g.progress.stat !== 'string' || !isValidStatName(g.progress.stat))) {
          err(`goals[${i}].progress.stat`, `unknown stat "${String(g.progress.stat)}"`);
        }
      }
      if (g.endLineIf !== undefined) {
        if (!Array.isArray(g.endLineIf)) err(`goals[${i}].endLineIf`, 'must be an array');
        else g.endLineIf.forEach((alt, j) => {
          if (!isObj(alt)) err(`goals[${i}].endLineIf[${j}]`, 'must be an object');
          else {
            checkKeys(`goals[${i}].endLineIf[${j}]`, alt, new Set(['when', 'text']));
            checkCondition(`goals[${i}].endLineIf[${j}].when`, alt.when);
            checkText(`goals[${i}].endLineIf[${j}].text`, alt.text);
          }
        });
      }
      if (g.onComplete !== undefined) {
        if (!Array.isArray(g.onComplete)) err(`goals[${i}].onComplete`, 'must be an array');
        else g.onComplete.forEach((e, j) => checkEffect(`goals[${i}].onComplete[${j}]`, e, false));
      }
    });
  }

  // Validate loseWhen
  if (data.loseWhen !== undefined) {
    if (!Array.isArray(data.loseWhen)) err('loseWhen', 'must be an array');
    else data.loseWhen.forEach((r, i) => {
      if (!isObj(r)) { err(`loseWhen[${i}]`, 'must be an object'); return; }
      checkKeys(`loseWhen[${i}]`, r, LOSE_KEYS);
      checkCondition(`loseWhen[${i}].when`, r.when, { allowGoalCount: goalsArr.length });
      checkText(`loseWhen[${i}].say`, r.say);
      checkText(`loseWhen[${i}].endLine`, r.endLine);
    });
  }

  // Validate beats + reachability cycle check
  const beatDepMap = new Map<string, string[]>();
  if (data.beats !== undefined) {
    if (!Array.isArray(data.beats)) err('beats', 'must be an array');
    else data.beats.forEach((b, i) => {
      if (!isObj(b)) { err(`beats[${i}]`, 'beat must be an object'); return; }
      checkKeys(`beats[${i}]`, b, BEAT_KEYS);
      if (typeof b.id !== 'string' || !b.id) err(`beats[${i}].id`, 'must be a non-empty string');
      if (typeof b.from !== 'string' || !b.from) err(`beats[${i}].from`, 'must be a non-empty string');
      if (typeof b.text !== 'string' || !b.text) err(`beats[${i}].text`, 'must be a non-empty string');
      checkText(`beats[${i}].from`, b.from);
      checkText(`beats[${i}].text`, b.text);
      if (b.when !== undefined) {
        checkCondition(`beats[${i}].when`, b.when, { allowGoalCount: goalsArr.length });
        if (typeof b.id === 'string') beatDepMap.set(b.id, beatDeps(b.when));
      }
      if (b.prepare !== undefined) {
        if (!Array.isArray(b.prepare)) err(`beats[${i}].prepare`, 'must be an array');
        else b.prepare.forEach((e, j) => checkEffect(`beats[${i}].prepare[${j}]`, e, false));
      }
      if (b.then !== undefined) {
        if (!Array.isArray(b.then)) err(`beats[${i}].then`, 'must be an array');
        else b.then.forEach((e, j) => checkEffect(`beats[${i}].then[${j}]`, e, false));
      }
    });
  }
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
  if (data.events !== undefined) {
    if (!Array.isArray(data.events)) err('events', 'must be an array');
    else data.events.forEach((ev, i) => {
      if (!isObj(ev)) { err(`events[${i}]`, 'event must be an object'); return; }
      checkKeys(`events[${i}]`, ev, EVENT_KEYS);
      if (typeof ev.id !== 'string' || !ev.id) err(`events[${i}].id`, 'must be a non-empty string');
      if (typeof ev.title !== 'string' || !ev.title) err(`events[${i}].title`, 'must be a non-empty string');
      if (!isObj(ev.start) || !TRIGGER_TYPES.includes(String(ev.start.type))) {
        err(`events[${i}].start.type`, `unknown trigger type "${String(isObj(ev.start) ? ev.start.type : ev.start)}"`, TRIGGER_TYPES.join(', '));
      } else {
        const tr = ev.start;
        if (tr.type === 'dayHour') {
          checkKeys(`events[${i}].start`, tr, new Set(['type', 'day', 'hour', 'onlyIf']));
          if (typeof tr.day !== 'number' || tr.day < 1) err(`events[${i}].start.day`, 'must be >= 1');
        } else if (tr.type === 'randomDay') {
          checkKeys(`events[${i}].start`, tr, new Set(['type', 'minDay', 'maxDay', 'hour', 'onlyIf']));
          if (typeof tr.minDay !== 'number' || typeof tr.maxDay !== 'number' || tr.minDay < 1 || tr.minDay > tr.maxDay) {
            err(`events[${i}].start`, 'minDay must be >= 1 and <= maxDay');
          }
        } else if (tr.type === 'onGoal') {
          checkKeys(`events[${i}].start`, tr, new Set(['type', 'goalId', 'afterDays', 'afterHours', 'onlyIf']));
          if (typeof tr.goalId !== 'string' || !goalIds.has(tr.goalId)) err(`events[${i}].start.goalId`, `unknown goal id "${String(tr.goalId)}"`, [...goalIds].join(', '));
        } else if (tr.type === 'afterEvent') {
          checkKeys(`events[${i}].start`, tr, new Set(['type', 'event', 'after', 'afterDays', 'afterHours', 'onlyIf']));
          if (typeof tr.event !== 'string' || !eventIds.has(tr.event)) err(`events[${i}].start.event`, `unknown event id "${String(tr.event)}"`, [...eventIds].join(', '));
          else if (typeof ev.id === 'string') eventDepMap.set(ev.id, tr.event);
        } else if (tr.type === 'when') {
          checkKeys(`events[${i}].start`, tr, new Set(['type', 'condition', 'onlyIf']));
          checkCondition(`events[${i}].start.condition`, tr.condition, { allowGoalCount: goalsArr.length });
        }
        if (tr.onlyIf !== undefined) checkCondition(`events[${i}].start.onlyIf`, tr.onlyIf, { allowGoalCount: goalsArr.length });
      }
      if (!isObj(ev.duration) || !DURATION_TYPES.includes(String(ev.duration.type))) {
        err(`events[${i}].duration.type`, `unknown duration type "${String(isObj(ev.duration) ? ev.duration.type : ev.duration)}"`, DURATION_TYPES.join(', '));
      } else {
        if (ev.duration.type === 'once' || ev.duration.type === 'forever') checkKeys(`events[${i}].duration`, ev.duration, new Set(['type']));
        if (ev.duration.type === 'hours') {
          checkKeys(`events[${i}].duration`, ev.duration, new Set(['type', 'hours']));
          if (typeof ev.duration.hours !== 'number' || ev.duration.hours <= 0) err(`events[${i}].duration.hours`, 'must be > 0');
        }
        if (ev.duration.type === 'days') {
          checkKeys(`events[${i}].duration`, ev.duration, new Set(['type', 'days']));
          if (typeof ev.duration.days !== 'number' || ev.duration.days <= 0) err(`events[${i}].duration.days`, 'must be > 0');
        }
        if (ev.duration.type === 'until') {
          checkKeys(`events[${i}].duration`, ev.duration, new Set(['type', 'condition']));
          checkCondition(`events[${i}].duration.condition`, ev.duration.condition, { allowGoalCount: goalsArr.length });
        }
      }
      if (ev.repeat !== undefined) {
        if (!isObj(ev.repeat)) err(`events[${i}].repeat`, 'must be an object');
        else {
          checkKeys(`events[${i}].repeat`, ev.repeat, REPEAT_KEYS);
          if (ev.repeat.stopWhen !== undefined) checkCondition(`events[${i}].repeat.stopWhen`, ev.repeat.stopWhen, { allowGoalCount: goalsArr.length });
        }
      }
      if (ev.scope !== undefined) {
        if (!isObj(ev.scope) || !SCOPE_TYPES.includes(String(ev.scope.type))) {
          err(`events[${i}].scope.type`, `unknown scope type "${String(isObj(ev.scope) ? ev.scope.type : ev.scope)}"`, SCOPE_TYPES.join(', '));
        } else if (ev.scope.type === 'city') {
          checkKeys(`events[${i}].scope`, ev.scope, new Set(['type']));
        } else if (ev.scope.type === 'district' || ev.scope.type === 'exceptDistrict') {
          checkKeys(`events[${i}].scope`, ev.scope, new Set(['type', 'district']));
          if (typeof ev.scope.district === 'string' && ev.scope.district !== 'home' && !DISTRICT_KINDS.includes(ev.scope.district as DistrictKind)) {
            err(`events[${i}].scope.district`, `unknown district "${ev.scope.district}"`, ['home', ...DISTRICT_KINDS].join(', '));
          } else if (typeof ev.scope.district !== 'string' && (typeof ev.scope.district !== 'number' || ev.scope.district < 0)) {
            err(`events[${i}].scope.district`, 'must be "home", a district kind, or a non-negative district index');
          }
        } else if (ev.scope.type === 'gangTurf') {
          checkKeys(`events[${i}].scope`, ev.scope, new Set(['type', 'gang']));
          checkGangRef(`events[${i}].scope.gang`, ev.scope.gang, false);
        } else if (ev.scope.type === 'shop') {
          checkKeys(`events[${i}].scope`, ev.scope, new Set(['type', 'shop']));
          if (ev.scope.shop !== 'cousin' && ev.scope.shop !== 'nearestHome' && !(BIZ_KEYS as readonly string[]).includes(String(ev.scope.shop))) {
            err(`events[${i}].scope.shop`, `unknown shop "${String(ev.scope.shop)}"`, ['cousin', 'nearestHome', ...BIZ_KEYS].join(', '));
          }
        }
      }
      if (!Array.isArray(ev.effects)) err(`events[${i}].effects`, 'must be an array');
      else ev.effects.forEach((ef, j) => checkEffect(`events[${i}].effects[${j}]`, ef, true));
      if (ev.endEffects !== undefined) {
        if (!Array.isArray(ev.endEffects)) err(`events[${i}].endEffects`, 'must be an array');
        else ev.endEffects.forEach((ef, j) => checkEffect(`events[${i}].endEffects[${j}]`, ef, false));
      }
      for (const msgKey of ['warn', 'onStart', 'onEnd'] as const) {
        const msg = ev[msgKey];
        if (msg === undefined) continue;
        if (!isObj(msg)) { err(`events[${i}].${msgKey}`, 'must be an object'); continue; }
        checkKeys(`events[${i}].${msgKey}`, msg, MSG_KEYS);
        checkText(`events[${i}].${msgKey}.headline`, msg.headline);
        if (msg.notice !== undefined) {
          if (!isObj(msg.notice)) err(`events[${i}].${msgKey}.notice`, 'must be an object');
          else {
            checkKeys(`events[${i}].${msgKey}.notice`, msg.notice, new Set(['text', 'tone']));
            checkText(`events[${i}].${msgKey}.notice.text`, msg.notice.text);
            if (msg.notice.tone !== undefined && !TONES.includes(String(msg.notice.tone))) err(`events[${i}].${msgKey}.notice.tone`, `unknown tone "${String(msg.notice.tone)}"`, TONES.join(', '));
          }
        }
        if (msg.call !== undefined) {
          if (!isObj(msg.call)) err(`events[${i}].${msgKey}.call`, 'must be an object');
          else {
            checkKeys(`events[${i}].${msgKey}.call`, msg.call, new Set(['from', 'text']));
            checkText(`events[${i}].${msgKey}.call.from`, msg.call.from);
            checkText(`events[${i}].${msgKey}.call.text`, msg.call.text);
          }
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
        checkKeys(`closing[${i}]`, line, new Set(['when', 'text']));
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
