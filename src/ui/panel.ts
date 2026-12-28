import type { Result } from '../sim/sim';
import { icon, type Icon } from './icons';
import { rich, type Tone } from './tone';
import { CHOICES, Convo, drawTalk, groups, quoted, type Spoken, type Talk } from './talk';

/** on: draws a switch, for picking one of several. main: the solid button, for the step a screen is about. tone: a colour stripe. icon: the goods it deals in. */
export interface Action { label: string; note?: string; off?: boolean; on?: boolean; main?: boolean; tone?: Tone; /** The note is written in the tone's colour too, for something wrong. */ alert?: boolean; icon?: Icon; /** What you say in a conversation, when the label would sound like a form. */ say?: string; /** In a conversation: true makes it one of the numbered replies, threats included, and false keeps it off them. */ choice?: boolean; run: () => Result | string | void }
/** One square of a slot grid. The label shows under the grid when it is pointed at. */
export interface Slot { icon: Icon; n?: number; label: string; key?: string; on?: boolean; off?: boolean; /** Colour of the bottom edge. */ tone?: Tone; run?: Action['run'] }
/** A small fact set in a box. */
export interface Chip { text: string; tone?: Tone }
/** How full something is, with its number beside it. */
export interface Meter { label: string; n: number; of: number; value: string; tone?: Tone }
/** A button small enough to sit in a grid: a name, a few facts, and the rest shown when it is pointed at. */
export interface Tile extends Action { chips?: Chip[]; detail?: string }
export type Row = { h: string; n?: number | string; tone?: Tone } | { p: string } | /** A sum in large figures. */ { total: string; tone?: Tone } | /** An explanation, kept behind the ? of its section. */ { tip: string | HTMLElement } | { chips: Chip[] } | { meters: Meter[] } | { tiles: Tile[] } | /** Picks what the rest of the page shows. */ { seg: Action[] } | /** Two columns of short words. */ { pairs: [string, string][]; keys?: boolean } | { mem: [string, string] } | { row: Action[] } | { el: HTMLElement } | { slots: Slot[]; room?: number } | { banner: HTMLElement } | Action;
export interface View { title: string; sub?: string; tone?: Tone; /** Dresses the panel up as something else: a computer's desktop, or the map across the whole screen, on its own or (plan) with a column beside it. */ skin?: 'pc' | 'atm' | 'rack' | 'chart' | 'plan' | /** The end of a goal or a story. */ 'finale' | /** A column at the left, with the street in view beside it. */ 'bay'; /** What the button that shuts the screen says. */ close?: string; /** One column, however long. */ single?: boolean; tabs?: { name: string; tone?: Tone; on: boolean; go: () => void; /** A picture above the name. */ art?: string }[]; rows: Row[]; msg?: string; /** A way out of the game, kept in the footer beside Close. */ leave?: { label: string; run: () => void }; /** The new phone design: a rail of sections down the left, see hub.ts. */ hub?: Hub }
export interface RailItem { name: string; tone: Tone; on: boolean; badge?: number; go: () => void }
export interface Hub { rail: RailItem[]; /** The large figures at the top right. */ stats: { label: string; value: string; tone?: Tone }[]; /** The column between the rail and the page. */ list?: HTMLElement; /** Takes the place of the rows. */ body?: HTMLElement; /** A second button in the footer. */ swap?: { label: string; run: () => void } }

const h = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', text = '') => { const e = document.createElement(t); e.className = c; if (text) e.append(rich(text)); return e; };
/** A banner is a chart across the whole width, above the columns. */
/** Roughly how tall a row draws, for sharing sections between two columns. */
const tall = (r: Row): number => ('h' in r ? 56 : 'tip' in r ? 0 : 'chips' in r ? 34 : 'meters' in r ? 27 * r.meters.length : 'tiles' in r ? 60 * Math.ceil(r.tiles.length / 2) : 'seg' in r ? 44 : 'pairs' in r ? 26 * r.pairs.length : 'p' in r ? 12 + 22 * Math.ceil(r.p.length / 52) : 'mem' in r ? 24 : 'total' in r ? 68 : 'banner' in r ? 0 : 'el' in r ? (r.el instanceof HTMLCanvasElement ? (430 * r.el.height) / r.el.width : 15 * r.el.children.length + 12) : 'slots' in r ? 40 + 68 * Math.ceil(Math.max(r.slots.length, r.room ?? 0) / 6) : 'row' in r ? 54 : r.note ? 58 : 44);

/** One reusable screen for every conversation and phone page. It redraws after each action. */
export class Panel {
  private make: (() => View) | null = null; private msg = ''; /** What colour the message is in on the new phone: red for a no, green for done. */ private msgTone = ''; private wide = false; private split = '';
  constructor(private el: HTMLElement, private onClose: () => void, private onAct: (ok: boolean) => void, /** The mouse on a computer's desktop. */ private onClick: () => void = () => {}) {}
  private pc = false; /** Screens that make their own sounds. */ private quiet = false;
  /** Sections whose explanation is open. */ private told = new Set<string>();
  get isOpen() { return !!this.make; }
  /** What is open now, for coming back to it. */
  get view() { return this.make; }
  /** Whether a screen opened from another remembers the way back, as the new menu design does. */
  stacking: () => boolean = () => false;
  private trail: { make: () => View; title: string }[] = []; private title = ''; private rail: RailItem[] = [];
  get canBack() { return !!this.make && this.trail.length > 0; }
  /** The conversation on screen, if that is what this is. */
  private convo: Convo | null = null; private logs = new Map<string, Spoken[]>(); private hurried: (() => void) | null = null;
  get talking() { return !!this.make && !!this.convo; }
  /** Opens a screen as a conversation. Screens opened from it stay in the same window. */
  converse(make: () => View, talk: Talk) {
    let log = this.logs.get(talk.key); if (!log) this.logs.set(talk.key, log = []);
    this.trail = []; this.make = null; this.convo = new Convo(talk, log); this.open(make);
    if (!talk.open || !this.convo) return;
    // A short screen of buttons needs no tab: what it says goes in the talk, and the buttons are the numbered replies.
    const rows = this.make!().rows;
    if (rows.filter(r => 'label' in r && !r.off).length < CHOICES && rows.every(r => 'label' in r || 'p' in r || 'h' in r || 'tip' in r)) for (const r of rows) { if ('p' in r && !quoted(r.p) && !log.some(l => l.text === r.p)) this.convo.add({ by: '', text: r.p }); }
    else this.convo.sheet = groups(rows)[0]?.name ?? null;
    this.draw();
  }
  /** Adds what somebody says, from a button that has its own words for it. */
  hear(...lines: Spoken[]) { this.convo?.add(...lines); }
  /** The numbered reply, from the keyboard. */
  choose(n: number) { if (!this.make || !this.convo) return false; const a = this.convo.replies(groups(this.make().rows))[n]; if (!a) return false; this.onClick(); this.act(a.run, a); return true; }
  hurry() { this.hurried?.(); }
  /** Puts away an open tab. */
  shutSheet() { if (!this.convo?.sheet || !this.make) return false; this.convo.sheet = null; this.draw(); return true; }
  back() { const last = this.trail.pop(); if (!last) return this.close(); this.make = last.make; this.msg = ''; this.draw(true); }
  /** Jumps to the nth section of the rail, when one is showing. */
  jump(n: number) { const r = this.rail[n]; if (!this.make || !r) return false; this.onClick(); this.msg = ''; r.go(); this.draw(true); return true; }
  /** Opens a screen with nothing behind it, such as the phone. */
  root(make: () => View, msg = '') { this.trail = []; this.make = null; this.endTalk(); this.open(make, msg); }
  private endTalk() { const c = this.convo; this.convo = null; this.hurried?.(); this.hurried = null; c?.talk.left?.(); }
  open(make: () => View, msg = '') {
    if (this.make && this.stacking()) this.trail.push({ make: this.make, title: this.title }); else this.trail = [];
    this.make = make; this.msg = msg; this.draw(true);
    // A screen opened from a conversation shows what it holds.
    if (this.convo && this.trail.length) { this.convo.sheet = groups(make().rows)[0]?.name ?? null; this.draw(); }
  }
  close() { if (!this.make) return; this.make = null; this.trail = []; this.rail = []; this.endTalk(); this.el.hidden = true; this.el.replaceChildren(); this.onClose(); }
  /** For a screen that draws its own buttons: the click, then what the button does. */
  press(run: Action['run']) { this.onClick(); this.act(run); }
  /** Does what a button does: runs it, says what came of it and redraws. */ act(run: Action['run'], from?: Action) { const talk = this.convo, r = talk && from ? talk.press(from, run) : run(); if (!this.make) return; if (typeof r === 'string') { this.msg = r; this.msgTone = 't-you'; } else if (r) { this.msg = r.text; this.msgTone = r.ok ? 't-cash' : 't-bad'; if (!this.quiet || !r.ok) this.onAct(r.ok); } this.draw(); }
  private button(a: Action) {
    const b = h('button', a.main && !a.off ? 'act main' : 'act'), text = h('span'); b.disabled = !!a.off; if (a.tone) b.classList.add('toned', a.tone); if (a.alert) b.classList.add('alert');
    if (a.icon) { const i = h('img'); i.src = icon(a.icon); i.alt = ''; b.append(i); }
    text.append(h('b', '', a.label)); if (a.note) text.append(h('small', '', a.note)); b.append(text);
    if (a.on !== undefined) { b.setAttribute('aria-pressed', String(a.on)); b.append(h('i', 'switch')); }
    b.onclick = () => { if (this.pc) this.onClick(); this.act(a.run, a); }; return b;
  }
  private tile(t: Tile) {
    const b = this.button({ label: t.label, note: t.note, off: t.off, on: undefined, tone: t.tone, icon: t.icon, say: t.say, run: t.run }); b.classList.add('tile');
    const text = b.querySelector('span')!;
    if (t.chips?.length) text.append(this.chips(t.chips, 'span'));
    // A button that is off cannot be pointed at everywhere, so the wrapper carries the detail.
    const wrap = h('div', 'tilebox'); wrap.append(b);
    if (t.detail) { wrap.append(h('div', 'detail', t.detail)); b.setAttribute('aria-description', t.detail); }
    return wrap;
  }
  private chips(list: Chip[], tag: 'div' | 'span' = 'div') { const d = h(tag, 'chips'); d.append(...list.map(c => h('em', c.tone ?? '', c.text))); return d; }
  private meter(m: Meter) {
    const d = h('div', `gauge ${m.tone ?? 'you'}`), track = h('span', 'track'), fill = h('i'); fill.style.width = `${m.of > 0 ? Math.max(0, Math.min(100, (m.n / m.of) * 100)) : 0}%`; track.append(fill);
    d.append(h('span', 'name', m.label), track, h('span', 'value', m.value)); return d;
  }
  private grid(slots: Slot[], room = 0) {
    const box = h('div', 'slots'), says = h('p', 'says', slots.length ? 'Point at a square to see what it is.' : 'Nothing here.'), out = document.createDocumentFragment();
    for (const s of slots) {
      const b = h('button', s.tone ? `slot ${s.tone}` : 'slot'), i = h('img'); i.src = icon(s.icon); i.alt = ''; b.append(i); if (s.n !== undefined) b.append(h('b', '', String(s.n))); if (s.key) b.append(h('small', '', s.key));
      b.setAttribute('aria-label', s.label); if (s.on !== undefined) b.setAttribute('aria-pressed', String(s.on)); if (s.off || !s.run) b.setAttribute('aria-disabled', 'true');
      b.onpointerenter = b.onfocus = () => { says.replaceChildren(rich(s.label)); };
      b.onclick = () => { if (s.run && !s.off) this.act(s.run, { label: s.label.split(/[.,]/)[0], run: s.run }); }; box.append(b);
    }
    for (let i = slots.length; i < room; i++) box.append(h('div', 'slot'));
    out.append(box, says); return out;
  }
  /** One box of rows, under its heading. */
  private section(rows: Row[], key: string) {
      const box = h('section');
      for (const r of rows) {
        if ('h' in r) { if (r.h) { const t = h('h3', r.tone, r.h); if (r.n !== undefined) t.append(h('span', '', String(r.n))); box.append(t); } }
        else if ('total' in r) box.append(h('p', `total ${r.tone ?? ''}`, r.total)); else if ('p' in r) box.append(h('p', '', r.p)); else if ('tip' in r) continue;
        else if ('chips' in r) box.append(this.chips(r.chips)); else if ('meters' in r) box.append(...r.meters.map(m => this.meter(m)));
        else if ('tiles' in r) { const d = h('div', 'tiles'); d.append(...r.tiles.map(t => this.tile(t))); box.append(d); }
        else if ('seg' in r) { const d = h('div', 'seg'); d.append(...r.seg.map(a => { const b = h('button', a.tone ?? '', a.label); b.setAttribute('aria-pressed', String(!!a.on)); b.onclick = () => this.act(a.run, a); return b; })); box.append(d); }
        else if ('pairs' in r) { const d = h('div', r.keys ? 'pairs keys' : 'pairs'); for (const [a, b] of r.pairs) d.append(h(r.keys ? 'kbd' : 'b', '', a), h('span', '', b)); box.append(d); }
        else if ('el' in r) box.append(r.el); else if ('slots' in r) box.append(this.grid(r.slots, r.room));
        else if ('banner' in r) continue; else if ('mem' in r) { const d = h('div', 'mem'); d.append(h('b', '', r.mem[0]), h('span', '', r.mem[1])); box.append(d); }
        else if ('row' in r) { const d = h('div', 'row'); d.append(...r.row.map(a => this.button(a))); box.append(d); } else box.append(this.button(r));
      }
      const tips = rows.flatMap(r => ('tip' in r ? [r.tip] : [])); if (!tips.length) return box;
      const open = this.told.has(key), q = h('button', 'ask', '?');
      q.setAttribute('aria-expanded', String(open)); q.setAttribute('aria-label', 'What is this?'); q.title = 'What is this?';
      q.onclick = () => { if (open) this.told.delete(key); else this.told.add(key); this.draw(); };
      const head = box.querySelector('h3'); if (head) head.append(q); else box.prepend(q);
      if (open) box.append(...tips.map(t => { if (typeof t !== 'string') return t; return h('p', 'tip', t); }));
      return box;
  }
  private draw(fresh = false) {
    if (!this.make) return;
    const v = this.make(); this.pc = v.skin === 'pc' || v.skin === 'atm'; this.quiet = this.pc || v.skin === 'rack';
    // Opening a screen that is already behind this one goes back to it, rather than stacking a second copy.
    if (fresh) { const at = this.trail.findIndex(t => t.title === v.title); if (at >= 0) this.trail.length = at; }
    this.title = v.title; this.rail = v.hub?.rail ?? [];
    this.hurried?.(); this.hurried = null;
    // Some screens a conversation leads to, such as a club's books, are their own thing.
    if (this.convo && !v.skin && !v.hub) {
      this.el.className = `talk ${v.tone ?? 'goal'}`; this.el.setAttribute('aria-label', v.title); this.el.hidden = false;
      if (v.msg && this.convo.log[this.convo.log.length - 1]?.text !== v.msg) this.convo.add({ by: '', text: v.msg });
      this.hurried = drawTalk(this.el, this.convo, v.rows, { title: v.title, msg: this.msg, close: v.close ?? 'Leave', back: this.trail.length ? () => this.back() : undefined,
        press: a => { this.onClick(); this.act(a.run, a); }, section: rows => this.section(rows, `talk ${v.title} ${'h' in rows[0] ? rows[0].h : ''}`), shut: () => this.close(), redraw: () => this.draw() });
      return;
    }
    const old = this.el.querySelector('.scroll')?.scrollTop ?? 0, listed = this.el.querySelector('.hublist')?.scrollTop ?? 0, side = this.el.querySelector('.col')?.scrollTop ?? 0, crewed = this.el.querySelector('.crewlist')?.scrollTop ?? 0, filed = this.el.querySelector('.dossiers')?.scrollTop ?? 0, packed = [...this.el.querySelectorAll('.mecol')].map(e => e.scrollTop), racked = this.el.querySelector('.mecloset')?.scrollTop ?? 0, focus = [...this.el.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    const head = h('header'), body = h('div', 'scroll'), foot = h('footer'), x = h('button', '', v.close ?? 'Close');
    head.append(h('h2', '', v.title)); if (v.sub) head.append(h('p', 'sub', v.sub));
    x.onclick = () => { if (this.pc) this.onClick(); this.close(); }; const msg = this.msg || v.msg || ''; foot.append(h('p', `msg${(v.hub || v.skin === 'rack') && this.msg ? ` ${this.msgTone}` : ''}`, msg), x);
    if (v.leave) { const b = h('button', 'leave', v.leave.label); b.onclick = v.leave.run; x.before(b); }
    if (v.hub?.swap) { const b = h('button', 'leave', v.hub.swap.label); b.onclick = v.hub.swap.run; x.before(b); }
    if (this.trail.length) { const b = h('button', 'back', '← Back'); b.onclick = () => this.back(); x.before(b); }
    // Every heading starts a box of its own.
    const parts: Row[][] = [];
    const banners = v.rows.flatMap(r => ('banner' in r ? [r.banner] : []));
    for (const r of v.rows) { if ('banner' in r) continue; if ('h' in r || !parts.length) parts.push([]); parts[parts.length - 1].push(r); }
    const size = parts.map(p => p.reduce((n, r) => n + tall(r), 36)), all = size.reduce((a, b) => a + b, 0);
    if (fresh) {
      this.wide = !!v.tabs || banners.length > 0 || !!v.skin || (parts.length > 2 && all > 520);
      // Two columns, read down the left and then the right, cut where the taller one is shortest. Kept while the screen is open so nothing jumps.
      let best = Infinity, sum = 0; this.split = '';
      if (this.wide && !v.skin && !v.single) for (let i = 1; i < parts.length; i++) { sum += size[i - 1]; const t = Math.max(sum, all - sum), first = parts[i][0]; if (t < best && 'h' in first) { best = t; this.split = first.h; } }
    }
    body.append(...banners.map(b => { const d = h('section', 'banner'); d.append(b); return d; }));
    if (v.single) this.split = '';
    let col = h('div', 'col'); body.append(col);
    parts.forEach((rows, i) => {
      const first = rows[0];
      if (i && this.split && 'h' in first && first.h === this.split) body.append(col = h('div', 'col'));
      col.append(this.section(rows, `${v.tabs?.find(t => t.on)?.name ?? v.title} ${'h' in first ? first.h : ''}`));
    });
    const screen: HTMLElement[] = [head];
    if (v.tabs) { const n = h('nav'); for (const t of v.tabs) { const b = h('button', t.tone, t.name); b.setAttribute('aria-current', String(t.on)); if (t.art) { const i = h('img'); i.src = t.art; i.alt = ''; b.prepend(i); } b.onclick = () => { if (this.pc) this.onClick(); this.msg = ''; t.go(); this.draw(true); }; n.append(b); } screen.push(n); }
    if (v.hub) {
      const hub = v.hub, stats = h('div', 'hubstats');
      for (const s of hub.stats) stats.append(h('div', `stat ${s.tone ?? 'plain'}`, ''));
      hub.stats.forEach((s, i) => stats.children[i].append(h('small', '', s.label), h('b', '', s.value)));
      head.append(stats);
      const rail = h('nav', 'rail');
      hub.rail.forEach((r, i) => {
        const b = h('button', r.tone, ''); b.append(h('span', '', r.name)); if (r.badge) b.append(h('em', '', String(r.badge)));
        b.title = `${r.name} (${i + 1})`; b.setAttribute('aria-current', String(r.on)); b.onclick = () => this.jump(i); rail.append(b);
      });
      const main = h('div', 'hub'); main.append(rail); if (hub.list) main.append(hub.list);
      if (hub.body) { const d = h('div', 'hubbody'); d.append(hub.body); main.append(d); } else main.append(body);
      screen.push(main, foot);
    } else screen.push(body, foot);
    this.el.className = `${v.tone ?? 'goal'}${this.wide || v.hub ? ' wide' : ''}${v.skin ? ` ${v.skin}` : ''}${v.hub ? ' hubbed' : ''}`; this.el.setAttribute('aria-label', v.title); this.el.replaceChildren(...screen); this.el.hidden = false;
    if (!fresh) { body.scrollTop = old; const list = this.el.querySelector('.hublist'); if (list) list.scrollTop = listed; const hands = this.el.querySelector('.crewlist'); if (hands) hands.scrollTop = crewed; const files = this.el.querySelector('.dossiers'); if (files) files.scrollTop = filed; this.el.querySelectorAll('.mecol').forEach((e, i) => { e.scrollTop = packed[i] ?? 0; }); const rack = this.el.querySelector('.mecloset'); if (rack) rack.scrollTop = racked; if (v.skin === 'plan') col.scrollTop = side; [...this.el.querySelectorAll('button')][focus]?.focus({ preventScroll: true }); }
  }
}
