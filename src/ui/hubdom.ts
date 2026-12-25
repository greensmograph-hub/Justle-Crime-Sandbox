/** The two small builders the new phone's pages are made with. */
import { rich } from './tone';
import type { Action, Panel } from './panel';

type Child = Node | string;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Child[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids) e.append(typeof k === 'string' ? rich(k) : k); return e; }
export function press(panel: Panel, cls: string, run: Action['run'], ...kids: Child[]) { const b = el('button', cls, ...kids); b.type = 'button'; b.onclick = e => { e.stopPropagation(); panel.act(run); }; return b; }
