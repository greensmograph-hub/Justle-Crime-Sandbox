/**
 * Auto-discovers scenario JSON files in src/scenarios/*.json (bundled at build time, zero network).
 * Invalid files are skipped with a console warning so a broken file never crashes the game.
 */
import type { Length } from './lengths';
import type { ScenarioFile } from './scenarioTypes';
import { formatIssues, validateScenario } from './scenarioValidate';

const rawModules = import.meta.glob('../scenarios/*.json', { eager: true }) as Record<string, { default?: unknown } | unknown>;

const loaded: ScenarioFile[] = [];
const byId = new Map<string, ScenarioFile>();
const byLegacy = new Map<string, ScenarioFile>();

/** Order: Grow house lengths first (quick, medium, full), then alphabetical by title. */
const LENGTH_ORDER: Record<Length, number> = { quick: 0, medium: 1, full: 2 };

for (const [path, mod] of Object.entries(rawModules)) {
  if (path.endsWith('scenario.schema.json')) continue;
  const data = mod && typeof mod === 'object' && 'default' in mod ? (mod as { default: unknown }).default : mod;
  const issues = validateScenario(data, path);
  if (issues.length) {
    console.warn(`[scenarios] Skipping invalid scenario file ${path}:\n${formatIssues(issues)}`);
    continue;
  }
  const def = data as ScenarioFile;
  if (byId.has(def.id)) {
    console.warn(`[scenarios] Duplicate scenario id "${def.id}" in ${path}, skipping.`);
    continue;
  }
  loaded.push(def);
  byId.set(def.id, def);
  if (def.legacy) {
    byLegacy.set(`${def.legacy.id}:${def.legacy.length}`, def);
  }
}

loaded.sort((a, b) => {
  const ga = a.group?.id ?? a.id;
  const gb = b.group?.id ?? b.id;
  if (ga !== gb) return ga === 'weed' ? -1 : gb === 'weed' ? 1 : a.title.localeCompare(b.title);
  const la = a.length ? LENGTH_ORDER[a.length] : 99;
  const lb = b.length ? LENGTH_ORDER[b.length] : 99;
  return la - lb || a.title.localeCompare(b.title);
});

export const SCENARIO_DEFS: readonly ScenarioFile[] = loaded;
export const LISTED_SCENARIOS: readonly ScenarioFile[] = loaded.filter(s => s.listed !== false);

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
  if (byId.has(id)) return byId.get(id);
  const len = length ?? 'quick';
  if (byLegacy.has(`${id}:${len}`)) return byLegacy.get(`${id}:${len}`);
  const group = groupMap.get(id);
  if (group) return group.variants.find(v => v.length === len) ?? group.variants[0];
  return undefined;
}
