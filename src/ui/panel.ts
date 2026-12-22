import type { Result } from '../sim/sim';

export interface Action { label: string; note?: string; off?: boolean; run: () => Result | string | void }
export type Row = { h: string } | { p: string } | { mem: [string, string] } | { row: Action[] } | { el: HTMLElement } | Action;
export interface View { title: string; sub?: string; tabs?: { name: string; on: boolean; go: () => void }[]; rows: Row[]; msg?: string }

/** One reusable screen for every conversation and phone page. It redraws after each action. */
export class Panel {
  private make: (() => View) | null = null; private msg = '';
  constructor(private el: HTMLElement, private onClose: () => void, private onAct: (ok: boolean) => void) {}
  get isOpen() { return !!this.make; }
  open(make: () => View, msg = '') { this.make = make; this.msg = msg; this.draw(true); }
  close() { if (!this.make) return; this.make = null; this.el.hidden = true; this.el.replaceChildren(); this.onClose(); }
  private draw(fresh = false) {
    if (!this.make) return;
    const v = this.make(), old = this.el.querySelector('.scroll')?.scrollTop ?? 0, focus = [...this.el.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    const h = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', text = '') => { const e = document.createElement(t); e.className = c; e.textContent = text; return e; };
    const head = h('header'), left = h('div'), x = h('button', '', 'Close');
    left.append(h('h2', '', v.title)); if (v.sub) left.append(h('p', 'sub', v.sub));
    x.onclick = () => this.close(); head.append(left, x);
    const body = h('div', 'scroll');
    const button = (a: Action) => {
      const b = h('button', 'act'); b.disabled = !!a.off; b.append(h('span', '', a.label)); if (a.note) b.append(h('span', '', a.note));
      b.onclick = () => { const r = a.run(); if (!this.make) return; if (typeof r === 'string') this.msg = r; else if (r) { this.msg = r.text; this.onAct(r.ok); } this.draw(); };
      return b;
    };
    for (const r of v.rows) {
      if ('h' in r) body.append(h('h3', '', r.h)); else if ('p' in r) body.append(h('p', '', r.p)); else if ('el' in r) body.append(r.el);
      else if ('mem' in r) { const d = h('div', 'mem'); d.append(h('b', '', r.mem[0]), h('span', '', r.mem[1])); body.append(d); }
      else if ('row' in r) { const d = h('div', 'row'); d.append(...r.row.map(button)); body.append(d); } else body.append(button(r));
    }
    const parts: HTMLElement[] = [head];
    if (v.tabs) { const n = h('nav'); for (const t of v.tabs) { const b = h('button', '', t.name); b.setAttribute('aria-current', String(t.on)); b.onclick = () => { this.msg = ''; t.go(); this.draw(true); }; n.append(b); } parts.push(n); }
    parts.push(body); if (this.msg || v.msg) parts.push(h('div', 'msg', this.msg || v.msg));
    this.el.replaceChildren(...parts); this.el.hidden = false;
    if (!fresh) { body.scrollTop = old; [...this.el.querySelectorAll('button')][focus]?.focus({ preventScroll: true }); }
  }
}
