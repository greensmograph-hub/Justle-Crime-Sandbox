/** A search on screen: a bar that fills under the crosshair, and what turns up popping out over it. */
import type { Ware } from '../sim/burglary';
import { icon } from './icons';

let bar: HTMLElement | null = null;
export function searchBar(s: { label: string; k: number } | null) {
  if (!s) { bar?.remove(); bar = null; return; }
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'rummage'; bar.className = 'ui-card';
    bar.append(document.createElement('span'), document.createElement('b')); bar.lastElementChild!.append(document.createElement('i'));
    document.getElementById('cross')!.after(bar);
  }
  bar.firstElementChild!.textContent = s.label;
  (bar.lastElementChild!.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, s.k)})`;
}

/** The most pictures to throw up at once. */
const MOST = 8;
export function popFound(took: Ware[]) {
  if (!took.length) return;
  document.getElementById('found')?.remove();
  const box = document.createElement('div'); box.id = 'found';
  took.slice(0, MOST).forEach((ware, i) => {
    const img = document.createElement('img'); img.src = icon(ware); img.alt = ''; img.style.animationDelay = `${i * 70}ms`; box.append(img);
  });
  document.getElementById('cross')!.after(box);
  setTimeout(() => box.remove(), 1100 + MOST * 70);
}
