/** What the test tour keeps: its own saved game and your marks, apart from the real save. Plain data, so it can be tested. */
export const REAL_SAVE = 'justle-save-4', TOUR_SAVE = 'justle-tour-save', TOUR_MARKS = 'justle-tour', RUN_SAVE = 'justle-scenario-save';
export type Mark = 'works' | 'broken';
/** v: the game version the mark was made on. Marks from before this was kept have none. */
export interface Note { mark?: Mark; note?: string; v?: string }
export interface Marks { notes: Record<string, Note>; /** The check being tested now. */ current: string; /** The numbers from the last run of each scenario, ready for the report. */ runs: Record<string, string[]> }
export interface Box { getItem(k: string): string | null; setItem(k: string, v: string): void }

/** localStorage can throw in private windows. The game then plays on without saving. */
export const box: Box = {
  getItem: k => { try { return localStorage.getItem(k); } catch { return null; } },
  setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
export function loadMarks(from: Box): Marks {
  try { const m = JSON.parse(from.getItem(TOUR_MARKS) ?? '{}') as Partial<Marks>; return { notes: m.notes ?? {}, current: m.current ?? '', runs: m.runs ?? {} }; } catch { return { notes: {}, current: '', runs: {} }; }
}
/** The mark as it counts in this version: one made on an older version wants testing again. */
export function markOf(n: Note | undefined, version: string): Mark | 'retest' | undefined { return n?.mark ? (n.v === version ? n.mark : 'retest') : undefined; }
export const saveMarks = (to: Box, m: Marks) => to.setItem(TOUR_MARKS, JSON.stringify(m));
/** The key a game is saved under. A tour or scenario game can never write over the real one, or over each other. */
export const saveSlot = (touring: boolean, scenario = false) => (scenario ? RUN_SAVE : touring ? TOUR_SAVE : REAL_SAVE);
