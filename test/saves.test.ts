import { describe, expect, it } from 'vitest';
import { Sim, type State } from '../src/sim/sim';
import {
  BACKUP_GAP_MS,
  SaveStore,
  checksum,
  packSave,
  unpackSave,
  validateState,
  type SaveBackend,
  type SaveSummary,
} from '../src/sim/saves';

function memoryBackend(): SaveBackend & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get: k => map.get(k) ?? null,
    set: (k, v) => { map.set(k, v); return true; },
    remove: k => { map.delete(k); },
  };
}

const summary = (s: State): SaveSummary => ({
  day: s.day,
  hour: s.hour,
  cash: s.dirty,
  bank: s.bank,
  corners: 0,
  total: 12,
  seed: s.seed,
  scenario: '',
});

const snap = (seed = 7): State => JSON.parse(JSON.stringify(new Sim(seed).snapshot())) as State;

describe('multi-slot crash-resilient save system', () => {
  it('creates separate save slots without overwriting earlier ones', () => {
    let clock = 1_000_000;
    const store = new SaveStore(memoryBackend(), () => (clock += 1000));
    const s1 = snap(11); s1.day = 3; s1.dirty = 450;
    const s2 = snap(22); s2.day = 9; s2.dirty = 2900;

    const m1 = store.create('First run', s1, summary(s1))!;
    const m2 = store.create('Second run', s2, summary(s2))!;

    expect(m1.id).not.toBe(m2.id);
    expect(store.list().map(m => m.name)).toEqual(['Second run', 'First run']);
    expect(store.load(m1.id)?.state.day).toBe(3);
    expect(store.load(m2.id)?.state.day).toBe(9);
  });

  it('automatically recovers from the rolling backup when the primary save is truncated or corrupted', () => {
    let clock = 1_000_000;
    const backend = memoryBackend();
    const store = new SaveStore(backend, () => clock);

    const s1 = snap(5); s1.day = 4; s1.dirty = 800;
    const meta = store.create('Test run', s1, summary(s1))!;

    // Advance past BACKUP_GAP_MS and save day 5; day 4 becomes the rolling backup.
    clock += BACKUP_GAP_MS + 5_000;
    const s2 = snap(5); s2.day = 5; s2.dirty = 1200;
    expect(store.save(meta.id, s2, summary(s2)).ok).toBe(true);
    expect(store.status(meta.id)).toBe('ok');

    // Simulate a CTD mid-write leaving truncated JSON in the primary slot.
    backend.set(`slot-${meta.id}`, '{"fmt":1,"hash":"deadbeef","state":{"version":4');
    expect(store.status(meta.id)).toBe('backup-only');

    const loaded = store.load(meta.id);
    expect(loaded).not.toBeNull();
    expect(loaded!.recovered).toBe(true);
    expect(loaded!.state.day).toBe(4);
    expect(loaded!.state.dirty).toBe(800);
  });

  it('detects checksum mismatches (bit-rot or partial overwrite) and falls back to backup', () => {
    let clock = 1_000_000;
    const backend = memoryBackend();
    const store = new SaveStore(backend, () => clock);

    const s1 = snap(9); s1.day = 2; s1.dirty = 300;
    const meta = store.create('Checksum run', s1, summary(s1))!;

    // Tamper with the primary JSON without updating its hash.
    const raw = backend.get(`slot-${meta.id}`)!;
    const tampered = raw.replace('"dirty":300', '"dirty":999');
    backend.set(`slot-${meta.id}`, tampered);

    expect(unpackSave(tampered)).toBeNull();
    expect(store.status(meta.id)).toBe('backup-only');
    const loaded = store.load(meta.id);
    expect(loaded?.recovered).toBe(true);
    expect(loaded?.state.dirty).toBe(300);
  });

  it('refuses to overwrite a good save when in-memory state is corrupted (e.g. NaN coordinates)', () => {
    let clock = 1_000_000;
    const store = new SaveStore(memoryBackend(), () => (clock += 1000));
    const good = snap(13); good.day = 6;
    const meta = store.create('Clean run', good, summary(good))!;

    const bad = snap(13);
    bad.at = { x: Number.NaN, y: 0, z: 0, yaw: 0 };
    expect(validateState(bad)).toBe(false);

    const res = store.save(meta.id, bad, summary(bad));
    expect(res.ok).toBe(false);
    expect(store.load(meta.id)?.state.day).toBe(6);
  });

  it('preserves the rolling backup across rapid consecutive autosaves', () => {
    let clock = 1_000_000;
    const store = new SaveStore(memoryBackend(), () => clock);

    const s1 = snap(17); s1.day = 1;
    const meta = store.create('Rapid test', s1, summary(s1))!;

    // Rapid autosave 10 seconds later should NOT clobber the initial backup.
    clock += 10_000;
    const s2 = snap(17); s2.day = 2;
    store.save(meta.id, s2, summary(s2));
    expect(store.load(meta.id, { useBackup: true })?.state.day).toBe(1);

    // After BACKUP_GAP_MS, saving day 3 promotes day 2 to backup.
    clock += BACKUP_GAP_MS + 1_000;
    const s3 = snap(17); s3.day = 3;
    store.save(meta.id, s3, summary(s3));
    expect(store.load(meta.id)?.state.day).toBe(3);
    expect(store.load(meta.id, { useBackup: true })?.state.day).toBe(2);
  });

  it('migrates a legacy single-slot justle-save-4 automatically and supports rename, export, import, and delete', () => {
    const store = new SaveStore(memoryBackend());
    const legacy = snap(31); legacy.day = 12; legacy.dirty = 5400;
    const migrated = store.migrateLegacy(JSON.stringify(legacy), summary);
    expect(migrated).not.toBeNull();
    expect(store.list()).toHaveLength(1);
    expect(store.load(migrated!.id)?.state.day).toBe(12);

    // Migrating a second time is a no-op once slots exist.
    expect(store.migrateLegacy(JSON.stringify(legacy), summary)).toBeNull();

    // Rename
    expect(store.rename(migrated!.id, 'My Main Run')).toBe(true);
    expect(store.meta(migrated!.id)?.name).toBe('My Main Run');

    // Export & Import into a new separate slot
    const exported = store.exportSlot(migrated!.id)!;
    expect(exported).toContain(checksum(JSON.stringify(legacy)));
    const imported = store.importSave(exported, summary, 'Imported Copy');
    expect(imported.ok).toBe(true);
    expect(store.list()).toHaveLength(2);

    // Delete original, imported copy remains intact
    store.remove(migrated!.id);
    expect(store.list()).toHaveLength(1);
    expect(store.list()[0].name).toBe('Imported Copy');
  });

  it('keeps pre-ending snapshots isolated per slot', () => {
    const store = new SaveStore(memoryBackend());
    const a = snap(41); a.day = 20;
    const b = snap(42); b.day = 30;
    const ma = store.create('Slot A', a, summary(a))!;
    const mb = store.create('Slot B', b, summary(b))!;

    expect(store.keepBeforeEnding(ma.id, a, summary(a))).toBe(true);
    expect(store.loadBeforeEnding(ma.id)?.day).toBe(20);
    expect(store.loadBeforeEnding(mb.id)).toBeNull();
    expect(packSave(ma, a).length).toBeGreaterThan(20);
  });
});
