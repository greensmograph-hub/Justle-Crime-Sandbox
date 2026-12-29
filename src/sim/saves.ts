import type { State } from './sim';

/**
 * Multi-slot, crash-resilient save store.
 *
 * Each save slot keeps a primary file and a rolling backup file, both wrapped
 * in a checksummed envelope and validated before writing or loading.
 * - On desktop (Electron), writes go through atomic temp-file -> fsync -> rename
 *   via `window.justleSaves`, preventing LevelDB/localStorage corruption on CTDs.
 * - In a browser, it uses localStorage with the same envelope, checksum, validation
 *   and rolling backup protection.
 */

export const SAVE_FORMAT = 1;
export const INDEX_KEY = 'index';
/** Minimum age (ms) of the previous primary before an autosave promotes it to backup. */
export const BACKUP_GAP_MS = 60_000;

export interface SaveSummary {
  day: number;
  hour: number;
  cash: number;
  bank: number;
  corners: number;
  total: number;
  seed: number;
  scenario: string;
  version?: string;
}

export interface SaveMeta extends SaveSummary {
  id: string;
  name: string;
  updatedAt: number;
}

export interface SaveEnvelope {
  fmt: number;
  hash: string;
  savedAt: number;
  meta: SaveMeta;
  state: State;
}

export interface SaveBackend {
  get(key: string): string | null;
  set(key: string, value: string): boolean;
  remove(key: string): void;
}

export interface LoadResult {
  state: State;
  meta: SaveMeta;
  recovered: boolean;
}

/** Optional bridge injected by desktop/preload.cjs when running in Electron. */
export interface DesktopSaveBridge {
  get(key: string): string | null;
  set(key: string, value: string): boolean;
  remove(key: string): void;
}

declare global {
  interface Window {
    justleSaves?: DesktopSaveBridge;
  }
}

/** FNV-1a 32-bit checksum encoded as 8-char hex. Fast and deterministic. */
export function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Validates that a parsed object is a structurally sane v4 game State. */
export function validateState(value: unknown): value is State {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<State>;
  if (s.version !== 4) return false;
  if (typeof s.seed !== 'number' || !Number.isFinite(s.seed)) return false;
  if (typeof s.day !== 'number' || !Number.isFinite(s.day) || s.day < 1) return false;
  if (typeof s.hour !== 'number' || !Number.isFinite(s.hour)) return false;
  if (typeof s.dirty !== 'number' || !Number.isFinite(s.dirty)) return false;
  if (typeof s.bank !== 'number' || !Number.isFinite(s.bank)) return false;
  if (!Array.isArray(s.people) || !Array.isArray(s.biz) || !Array.isArray(s.furn)) return false;
  if (s.at !== null && s.at !== undefined) {
    if (
      typeof s.at !== 'object' ||
      !Number.isFinite(s.at.x) ||
      !Number.isFinite(s.at.y) ||
      !Number.isFinite(s.at.z) ||
      !Number.isFinite(s.at.yaw)
    ) {
      return false;
    }
  }
  return true;
}

/** Browser localStorage backend with a dedicated key prefix. */
export function localStorageBackend(prefix = 'justle-slot:'): SaveBackend {
  return {
    get(key) {
      try { return localStorage.getItem(prefix + key); } catch { return null; }
    },
    set(key, value) {
      try { localStorage.setItem(prefix + key, value); return true; } catch { return false; }
    },
    remove(key) {
      try { localStorage.removeItem(prefix + key); } catch { /* ignore */ }
    },
  };
}

/** Picks Electron's atomic file bridge when available, otherwise localStorage. */
export function defaultBackend(): SaveBackend {
  if (typeof window !== 'undefined' && window.justleSaves) {
    const bridge = window.justleSaves;
    return {
      get: k => { try { return bridge.get(k); } catch { return null; } },
      set: (k, v) => { try { return !!bridge.set(k, v); } catch { return false; } },
      remove: k => { try { bridge.remove(k); } catch { /* ignore */ } },
    };
  }
  return localStorageBackend();
}

/** Serializes a validated State into a checksummed SaveEnvelope string. */
export function packSave(meta: SaveMeta, state: State, now = Date.now()): string {
  const stateJson = JSON.stringify(state);
  const hash = checksum(stateJson);
  const envelope: SaveEnvelope = { fmt: SAVE_FORMAT, hash, savedAt: now, meta, state };
  return JSON.stringify(envelope);
}

/** Parses and verifies either a SaveEnvelope or a raw legacy v4 State string. */
export function unpackSave(raw: string | null): { state: State; meta?: SaveMeta; savedAt?: number } | null {
  if (!raw) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return null; }
  if (!parsed || typeof parsed !== 'object') return null;

  const maybeEnv = parsed as Partial<SaveEnvelope>;
  if (maybeEnv.fmt === SAVE_FORMAT && maybeEnv.state && typeof maybeEnv.hash === 'string') {
    if (!validateState(maybeEnv.state)) return null;
    const expected = checksum(JSON.stringify(maybeEnv.state));
    if (expected !== maybeEnv.hash) return null;
    return { state: maybeEnv.state, meta: maybeEnv.meta, savedAt: maybeEnv.savedAt };
  }

  // Raw legacy v4 State (e.g., from justle-save-4 or manual raw export)
  if (validateState(parsed)) return { state: parsed };
  return null;
}

const slotKey = (id: string) => `slot-${id}`;
const backupKey = (id: string) => `slot-${id}.bak`;
const beforeKey = (id: string) => `slot-${id}.before-ending`;

const cleanId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '');

export class SaveStore {
  constructor(
    private backend: SaveBackend = defaultBackend(),
    private now: () => number = () => Date.now(),
  ) {}

  private readIndex(): SaveMeta[] {
    const raw = this.backend.get(INDEX_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (m): m is SaveMeta =>
          !!m && typeof m === 'object' && typeof m.id === 'string' && typeof m.name === 'string' && typeof m.day === 'number',
      );
    } catch {
      return [];
    }
  }

  private writeIndex(list: SaveMeta[]): boolean {
    const sorted = [...list].sort((a, b) => b.updatedAt - a.updatedAt);
    return this.backend.set(INDEX_KEY, JSON.stringify(sorted));
  }

  /** Lists all saved games, newest first. */
  list(): SaveMeta[] {
    return this.readIndex().sort((a, b) => b.updatedAt - a.updatedAt);
  }

  /** Returns the most recently saved slot, if any. */
  latest(): SaveMeta | null {
    return this.list()[0] ?? null;
  }

  /** Finds metadata for one slot. */
  meta(id: string): SaveMeta | null {
    const safe = cleanId(id);
    return this.readIndex().find(m => m.id === safe) ?? null;
  }

  /** Creates a brand-new separate save slot with a unique ID. */
  create(name: string, state: State, summary: SaveSummary): SaveMeta | null {
    if (!validateState(state)) return null;
    const t = this.now();
    const rand = Math.floor(Math.random() * 0xffff).toString(36).padStart(3, '0');
    const id = `${t.toString(36)}-${rand}`;
    const trimmed = name.trim() || `Day ${summary.day}`;
    const meta: SaveMeta = { ...summary, id, name: trimmed, updatedAt: t };
    const packed = packSave(meta, state, t);
    if (!this.backend.set(slotKey(id), packed)) return null;
    // Also seed the initial backup immediately so even an early CTD has a clean fallback.
    this.backend.set(backupKey(id), packed);
    const index = this.readIndex().filter(m => m.id !== id);
    index.push(meta);
    this.writeIndex(index);
    return meta;
  }

  /**
   * Saves state to an existing slot (or creates it if missing).
   * Refuses to write if `state` fails validation, and promotes the previous
   * good primary to the rolling backup before overwriting primary.
   */
  save(
    id: string,
    state: State,
    summary: SaveSummary,
    opts?: { forceBackup?: boolean; name?: string },
  ): { ok: boolean; meta?: SaveMeta; error?: string } {
    const safe = cleanId(id);
    if (!safe) return { ok: false, error: 'Invalid save slot ID.' };
    if (!validateState(state)) return { ok: false, error: 'Game state failed validation; save skipped to protect existing file.' };

    const t = this.now();
    const index = this.readIndex();
    const existingMeta = index.find(m => m.id === safe);
    const name = (opts?.name ?? existingMeta?.name ?? `Day ${summary.day}`).trim() || `Day ${summary.day}`;
    const meta: SaveMeta = { ...summary, id: safe, name, updatedAt: t };

    // Promote current primary to rolling backup if it is valid and either:
    // - caller requested forceBackup (manual save / before risky action), OR
    // - no valid backup exists yet, OR
    // - the existing primary is older than BACKUP_GAP_MS.
    const prevRaw = this.backend.get(slotKey(safe));
    const prevUnpacked = unpackSave(prevRaw);
    if (prevRaw && prevUnpacked) {
      const bakUnpacked = unpackSave(this.backend.get(backupKey(safe)));
      const bakTime = bakUnpacked?.savedAt ?? bakUnpacked?.meta?.updatedAt ?? 0;
      if (opts?.forceBackup || !bakUnpacked || t - bakTime >= BACKUP_GAP_MS) {
        this.backend.set(backupKey(safe), prevRaw);
      }
    }

    const packed = packSave(meta, state, t);
    if (!this.backend.set(slotKey(safe), packed)) {
      return { ok: false, error: 'Storage full or unavailable.' };
    }

    const nextIndex = index.filter(m => m.id !== safe);
    nextIndex.push(meta);
    this.writeIndex(nextIndex);
    return { ok: true, meta };
  }

  /**
   * Loads a save slot. If the primary is corrupted or missing, automatically
   * falls back to the rolling backup and flags `recovered: true`.
   */
  load(id: string, opts?: { useBackup?: boolean }): LoadResult | null {
    const safe = cleanId(id);
    if (!safe) return null;
    const indexMeta = this.meta(safe);

    const buildMeta = (unpacked: { state: State; meta?: SaveMeta; savedAt?: number }): SaveMeta =>
      unpacked.meta ?? indexMeta ?? {
        id: safe,
        name: `Save ${safe}`,
        day: unpacked.state.day,
        hour: unpacked.state.hour,
        cash: unpacked.state.dirty,
        bank: unpacked.state.bank,
        corners: 0,
        total: 0,
        seed: unpacked.state.seed,
        scenario: '',
        updatedAt: unpacked.savedAt ?? this.now(),
      };

    if (opts?.useBackup) {
      const bak = unpackSave(this.backend.get(backupKey(safe)));
      if (!bak) return null;
      return { state: bak.state, meta: buildMeta(bak), recovered: true };
    }

    const primary = unpackSave(this.backend.get(slotKey(safe)));
    if (primary) {
      return { state: primary.state, meta: buildMeta(primary), recovered: false };
    }

    const bak = unpackSave(this.backend.get(backupKey(safe)));
    if (bak) {
      return { state: bak.state, meta: buildMeta(bak), recovered: true };
    }

    return null;
  }

  /** Returns whether a valid rolling backup exists for this slot. */
  hasBackup(id: string): boolean {
    const safe = cleanId(id);
    return !!unpackSave(this.backend.get(backupKey(safe)));
  }

  /** Checks the integrity of a slot's primary and backup copies. */
  status(id: string): 'ok' | 'backup-only' | 'corrupt' {
    const safe = cleanId(id);
    if (unpackSave(this.backend.get(slotKey(safe)))) return 'ok';
    if (unpackSave(this.backend.get(backupKey(safe)))) return 'backup-only';
    return 'corrupt';
  }

  /** Renames a save slot in both the index and the slot's metadata. */
  rename(id: string, newName: string): boolean {
    const safe = cleanId(id);
    const trimmed = newName.trim();
    if (!trimmed) return false;
    const index = this.readIndex();
    const target = index.find(m => m.id === safe);
    if (!target) return false;
    target.name = trimmed;
    this.writeIndex(index);
    return true;
  }

  /** Deletes a save slot and its backup/pre-ending copies. */
  remove(id: string): void {
    const safe = cleanId(id);
    this.backend.remove(slotKey(safe));
    this.backend.remove(backupKey(safe));
    this.backend.remove(beforeKey(safe));
    const next = this.readIndex().filter(m => m.id !== safe);
    this.writeIndex(next);
  }

  /** Saves a pre-ending snapshot for a specific slot. */
  keepBeforeEnding(id: string, state: State, summary: SaveSummary): boolean {
    const safe = cleanId(id);
    if (!safe || !validateState(state)) return false;
    const t = this.now();
    const meta: SaveMeta = { ...summary, id: safe, name: this.meta(safe)?.name ?? 'Before ending', updatedAt: t };
    return this.backend.set(beforeKey(safe), packSave(meta, state, t));
  }

  /** Loads the pre-ending snapshot for a specific slot, if present and valid. */
  loadBeforeEnding(id: string): State | null {
    const safe = cleanId(id);
    if (!safe) return null;
    return unpackSave(this.backend.get(beforeKey(safe)))?.state ?? null;
  }

  /** Returns the raw exportable JSON string for a slot (falling back to backup if primary is damaged). */
  exportSlot(id: string): string | null {
    const safe = cleanId(id);
    const primary = this.backend.get(slotKey(safe));
    if (primary && unpackSave(primary)) return primary;
    const bak = this.backend.get(backupKey(safe));
    if (bak && unpackSave(bak)) return bak;
    return null;
  }

  /** Imports an exported save envelope or raw v4 State into a brand-new slot. */
  importSave(
    raw: string,
    makeSummary: (state: State) => SaveSummary,
    nameOverride?: string,
  ): { ok: true; meta: SaveMeta } | { ok: false; error: string } {
    const unpacked = unpackSave(raw);
    if (!unpacked) return { ok: false, error: 'File is not a valid Justle World save (corrupted or unsupported version).' };
    const summary = makeSummary(unpacked.state);
    const name = (nameOverride ?? unpacked.meta?.name ?? `Imported · Day ${summary.day}`).trim();
    const created = this.create(name, unpacked.state, summary);
    if (!created) return { ok: false, error: 'Could not store imported save.' };
    return { ok: true, meta: created };
  }

  /**
   * Migrates a legacy single-slot `justle-save-4` string into the multi-slot store
   * if the store currently has no slots. Never deletes the legacy key.
   */
  migrateLegacy(legacyRaw: string | null, makeSummary: (state: State) => SaveSummary): SaveMeta | null {
    if (this.list().length > 0 || !legacyRaw) return null;
    const unpacked = unpackSave(legacyRaw);
    if (!unpacked) return null;
    const summary = makeSummary(unpacked.state);
    const name = summary.scenario ? `${summary.scenario} (migrated)` : `Saved game (migrated)`;
    return this.create(name, unpacked.state, summary);
  }
}
