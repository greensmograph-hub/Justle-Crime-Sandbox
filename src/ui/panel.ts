import type { Result } from '../sim/sim';
import { icon, type Icon } from './icons';
import { rich, type Tone } from './tone';

/** on: draws a switch, for picking one of several. main: the solid button, for the step a screen is about. tone: a colour stripe. icon: the goods it deals in. */
export interface Action { label: string; note?: string; off?: boolean; on?: boolean; main?: boolean; tone?: Tone; icon?: Icon; run: () => Result | string | void }
/** One square of a slot grid. The label shows under the grid when it is pointed at. */
export interface Slot { icon: Icon; n?: number; label: string; key?: string; on?: boolean; off?: boolean; /** Colour of the bottom edge. */ tone?: Tone; run?: Action['run'] }
export type Row = { h: string; n?: number | string; tone?: Tone } | { p: string } | { mem: [string, string] } | { row: Action[] } | { el: HTMLElement } | { slots: Slot[]; room?: number } | { banner: HTMLElement } | Action;
export interface View { title: string; sub?: string; tone?: Tone; /** Dresses the panel up as something else: a computer's desktop, or the map across the whole screen. */ skin?: 'pc' | 'chart'; /** What the button that shuts the screen says. */ close?: string; tabs?: { name: string; tone?: Tone; on: boolean; go: () => void; /** A picture above the name. */ art?: string }[]; rows: Row[]; msg?: string; /** A way out of the game, kept in the footer beside Close. */ leave?: { label: string; run: () => void } }

const h = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', text = '') => { const e = document.createElement(t); e.className = c; if (text) e.append(rich(text)); return e; };
/** A banner is a chart across the whole width, above the columns. */
/** Roughly how tall a row draws, for sharing sections between two columns. */
const tall = (r: Row) => ('h' in r ? 56 : 'p' in r ? 12 + 22 * Math.ceil(r.p.length / 52) : 'mem' in r ? 24 : 'banner' in r ? 0 : 'el' in r ? (r.el instanceof HTMLCanvasElement ? (430 * r.el.height) / r.el.width : 15 * r.el.children.length + 12) : 'slots' in r ? 40 + 68 * Math.ceil(Math.max(r.slots.length, r.room ?? 0) / 6) : 'row' in r ? 54 : r.note ? 58 : 44);

/** One reusable screen for every conversation and phone page. It redraws after each action. */
export class Panel {
  private make: (() => View) | null = null; private msg = ''; private wide = false; private split = '';
  constructor(private el: HTMLElement, private onClose: () => void, private onAct: (ok: boolean) => void, /** The mouse on a computer's desktop. */ private onClick: () => void = () => {}) {}
  private pc = false;
  get isOpen() { return !!this.make; }
  /** What is open now, for coming back to it. */
  get view() { return this.make; }
  open(make: () => View, msg = '') { this.make = make; this.msg = msg; this.draw(true); }
  close() { if (!this.make) return; this.make = null; this.el.hidden = true; this.el.replaceChildren(); this.onClose(); }
  private act(run: Action['run']) { const r = run(); if (!this.make) return; if (typeof r === 'string') this.msg = r; else if (r) { this.msg = r.text; if (!this.pc || !r.ok) this.onAct(r.ok); } this.draw(); }
  private button(a: Action) {
    const b = h('button', a.main && !a.off ? 'act main' : 'act'), text = h('span'); b.disabled = !!a.off; if (a.tone) b.classList.add('toned', a.tone);
    if (a.icon) { const i = h('img'); i.src = icon(a.icon); i.alt = ''; b.append(i); }
    text.append(h('b', '', a.label)); if (a.note) text.append(h('small', '', a.note)); b.append(text);
    if (a.on !== undefined) { b.setAttribute('aria-pressed', String(a.on)); b.append(h('i', 'switch')); }
    b.onclick = () => { if (this.pc) this.onClick(); this.act(a.run); }; return b;
  }
  private grid(slots: Slot[], room = 0) {
    const box = h('div', 'slots'), says = h('p', 'says', slots.length ? 'Point at a square to see what it is.' : 'Nothing here.'), out = document.createDocumentFragment();
    for (const s of slots) {
      const b = h('button', s.tone ? `slot ${s.tone}` : 'slot'), i = h('img'); i.src = icon(s.icon); i.alt = ''; b.append(i); if (s.n !== undefined) b.append(h('b', '', String(s.n))); if (s.key) b.append(h('small', '', s.key));
      b.setAttribute('aria-label', s.label); if (s.on !== undefined) b.setAttribute('aria-pressed', String(s.on)); if (s.off || !s.run) b.setAttribute('aria-disabled', 'true');
      b.onpointerenter = b.onfocus = () => { says.replaceChildren(rich(s.label)); };
      b.onclick = () => { if (s.run && !s.off) this.act(s.run); }; box.append(b);
    }
    for (let i = slots.length; i < room; i++) box.append(h('div', 'slot'));
    out.append(box, says); return out;
  }
  private draw(fresh = false) {
    if (!this.make) return;
    const v = this.make(); this.pc = v.skin === 'pc';
    const old = this.el.querySelector('.scroll')?.scrollTop ?? 0, focus = [...this.el.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    const head = h('header'), body = h('div', 'scroll'), foot = h('footer'), x = h('button', '', v.close ?? 'Close');
    head.append(h('h2', '', v.title)); if (v.sub) head.append(h('p', 'sub', v.sub));
    x.onclick = () => { if (this.pc) this.onClick(); this.close(); }; const msg = this.msg || v.msg || ''; foot.append(h('p', 'msg', msg), x);
    if (v.leave) { const b = h('button', 'leave', v.leave.label); b.onclick = v.leave.run; x.before(b); }
    // Every heading starts a box of its own.
    const parts: Row[][] = [];
    const banners = v.rows.flatMap(r => ('banner' in r ? [r.banner] : []));
    for (const r of v.rows) { if ('banner' in r) continue; if ('h' in r || !parts.length) parts.push([]); parts[parts.length - 1].push(r); }
    const size = parts.map(p => p.reduce((n, r) => n + tall(r), 36)), all = size.reduce((a, b) => a + b, 0);
    if (fresh) {
      this.wide = !!v.tabs || banners.length > 0 || !!v.skin || (parts.length > 2 && all > 520);
      // Two columns, read down the left and then the right, cut where the taller one is shortest. Kept while the screen is open so nothing jumps.
      let best = Infinity, sum = 0; this.split = '';
      if (this.wide && !v.skin) for (let i = 1; i < parts.length; i++) { sum += size[i - 1]; const t = Math.max(sum, all - sum), first = parts[i][0]; if (t < best && 'h' in first) { best = t; this.split = first.h; } }
    }
    body.append(...banners.map(b => { const d = h('section', 'banner'); d.append(b); return d; }));
    let col = h('div', 'col'); body.append(col);
    parts.forEach((rows, i) => {
      const first = rows[0];
      if (i && this.split && 'h' in first && first.h === this.split) body.append(col = h('div', 'col'));
      const box = h('section'); col.append(box);
      for (const r of rows) {
        if ('h' in r) { if (r.h) { const t = h('h3', r.tone, r.h); if (r.n !== undefined) t.append(h('span', '', String(r.n))); box.append(t); } }
        else if ('p' in r) box.append(h('p', '', r.p)); else if ('el' in r) box.append(r.el); else if ('slots' in r) box.append(this.grid(r.slots, r.room));
        else if ('banner' in r) continue; else if ('mem' in r) { const d = h('div', 'mem'); d.append(h('b', '', r.mem[0]), h('span', '', r.mem[1])); box.append(d); }
        else if ('row' in r) { const d = h('div', 'row'); d.append(...r.row.map(a => this.button(a))); box.append(d); } else box.append(this.button(r));
      }
    });
    const screen: HTMLElement[] = [head];
    if (v.tabs) { const n = h('nav'); for (const t of v.tabs) { const b = h('button', t.tone, t.name); b.setAttribute('aria-current', String(t.on)); if (t.art) { const i = h('img'); i.src = t.art; i.alt = ''; b.prepend(i); } b.onclick = () => { if (this.pc) this.onClick(); this.msg = ''; t.go(); this.draw(true); }; n.append(b); } screen.push(n); }
    screen.push(body, foot);
    this.el.className = `${v.tone ?? 'goal'}${this.wide ? ' wide' : ''}${v.skin ? ` ${v.skin}` : ''}`; this.el.setAttribute('aria-label', v.title); this.el.replaceChildren(...screen); this.el.hidden = false;
    if (!fresh) { body.scrollTop = old; [...this.el.querySelectorAll('button')][focus]?.focus({ preventScroll: true }); }
  }
}
