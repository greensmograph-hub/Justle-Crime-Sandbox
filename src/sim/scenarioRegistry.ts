/**
 * Auto-discovers scenario JSON files in src/scenarios/*.json (bundled as raw strings at build time, zero network).
 * A JSON syntax error or schema error in one file never breaks the build or crashes the game:
 * that scenario is skipped with a warning while valid scenarios still load.
 */
import type { Length } from './lengths';
import type { ScenarioFile } from './scenarioTypes';
import { formatIssues, validateScenario } from './scenarioValidate';

const rawModules = import.meta.glob('../scenarios/*.json', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

/** Order: Grow house lengths first (quick, medium, full), then alphabetical by title. */
const LENGTH_ORDER: Record<Length, number> = { quick: 0, medium: 1, full: 2 };

export interface LoadedScenarios {
  defs: ScenarioFile[];
  byId: Map<string, ScenarioFile>;
  byLegacy: Map<string, ScenarioFile>;
  errors: { file: string; message: string }[];
}

/** Parses and validates raw JSON strings into scenarios, skipping broken files safely. */
export function loadScenariosFromRaw(rawMap: Record<string, string>, warn = true): LoadedScenarios {
  const defs: ScenarioFile[] = [];
  const byId = new Map<string, ScenarioFile>();
  const byLegacy = new Map<string, ScenarioFile>();
  const errors: { file: string; message: string }[] = [];

  for (const [path, raw] of Object.entries(rawMap)) {
    if (path.endsWith('scenario.schema.json')) continue;
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push({ file: path, message: `invalid JSON: ${msg}` });
      if (warn) console.warn(`[scenarios] Skipping ${path}: invalid JSON (${msg})`);
      continue;
    }
    const issues = validateScenario(data, path);
    if (issues.length) {
      const formatted = formatIssues(issues);
      errors.push({ file: path, message: formatted });
      if (warn) console.warn(`[scenarios] Skipping invalid scenario file ${path}:\n${formatted}`);
      continue;
    }
    const def = data as ScenarioFile;
    if (byId.has(def.id)) {
      const msg = `Duplicate scenario id "${def.id}" in ${path}`;
      errors.push({ file: path, message: msg });
      if (warn) console.warn(`[scenarios] ${msg}, skipping.`);
      continue;
    }
    defs.push(def);
    byId.set(def.id, def);
    if (def.legacy) {
      byLegacy.set(`${def.legacy.id}:${def.legacy.length}`, def);
    }
  }

  defs.sort((a, b) => {
    const ga = a.group?.id ?? a.id;
    const gb = b.group?.id ?? b.id;
    if (ga !== gb) return ga === 'weed' ? -1 : gb === 'weed' ? 1 : a.title.localeCompare(b.title);
    const la = a.length ? LENGTH_ORDER[a.length] : 99;
    const lb = b.length ? LENGTH_ORDER[b.length] : 99;
    return la - lb || a.title.localeCompare(b.title);
  });

  return { defs, byId, byLegacy, errors };
}

const initial = loadScenariosFromRaw(rawModules);

export const SCENARIO_DEFS: readonly ScenarioFile[] = initial.defs;
export const LISTED_SCENARIOS: readonly ScenarioFile[] = initial.defs.filter(s => s.listed !== false);

export interface MenuScenarioEntry {
  /** Group id (e.g. 'weed') for grouped scenarios, or the scenario's own id for standalone scenarios. */
  id: string;
  name: string;
  note: string;
  /** Ordered scenarios under this entry (1 for standalone, 1-3 for grouped). */
  variants: ScenarioFile[];
}

const groupMap = new Map<string, MenuScenarioEntry>();
for (const def of LISTED_SCENARIOS) {
  const key = def.group?.id ?? def.id;
  let entry = groupMap.get(key);
  if (!entry) {
    entry = {
      id: key,
      name: def.group?.name ?? def.title,
      note: def.group?.note ?? def.note,
      variants: [],
    };
    groupMap.set(key, entry);
  }
  entry.variants.push(def);
}

export const MENU_SCENARIOS: readonly MenuScenarioEntry[] = [...groupMap.values()];

export function menuScenarioOf(id: string): MenuScenarioEntry | undefined {
  return groupMap.get(id);
}

/** Looks up a scenario by its direct id, or by legacy (id, length) pair. */
export function scenarioDefOf(id: string, length?: Length): ScenarioFile | undefined {
  if (!id) return undefined;
  if (initial.byId.has(id)) return initial.byId.get(id);
  const len = length ?? 'quick';
  if (initial.byLegacy.has(`${id}:${len}`)) return initial.byLegacy.get(`${id}:${len}`);
  const group = groupMap.get(id);
  if (group) return group.variants.find(v => v.length === len) ?? group.variants[0];
  return undefined;
}
