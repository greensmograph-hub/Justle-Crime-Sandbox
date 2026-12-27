/** The messages that popped up at the top of the screen, kept in the save so they can be read again on the phone. */
import type { State } from './sim';

export interface Notice { day: number; hour: number; text: string; tone: 'info' | 'good' | 'bad'; /** How many times it came that day. */ n: number; read?: boolean }
/** How many are kept, and how many show before the older ones are asked for. */
export const NOTICES = { keep: 60, show: 15 };

/** Writes one down, newest first. The same words again on the same day join the line already there. */
export function note(s: State, text: string, tone: Notice['tone']) {
  const list = (s.notices ??= []), at = list.findIndex(q => q.day === s.day && q.text === text && q.tone === tone), [had] = at < 0 ? [] : list.splice(at, 1);
  list.unshift({ day: s.day, hour: s.hour, text, tone, n: (had?.n ?? 0) + 1 });
  if (list.length > NOTICES.keep) list.length = NOTICES.keep;
}
export const unread = (s: State) => s.notices?.filter(q => !q.read).length ?? 0;
export const markRead = (s: State) => { for (const q of s.notices ?? []) q.read = true; };
export const when = (q: Notice) => { const h = Math.floor(q.hour); return `Day ${q.day} · ${h % 12 || 12}:${String(Math.floor((q.hour % 1) * 60)).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const toneOf = (q: Notice) => (q.tone === 'good' ? 'cash' : q.tone === 'bad' ? 'bad' : 'you');
