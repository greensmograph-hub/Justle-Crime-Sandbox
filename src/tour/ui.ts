/** The tour's screens: the list with its marks, and the card that stays up while you test. It only builds the page; main.ts builds the worlds. */
import { CHECKS, type Check } from './checks';
import { report, tally } from './report';
import { box, loadMarks, markOf, saveMarks, TOUR_SAVE, type Mark, type Marks } from './store';

export interface TourHooks {
  jump(c: Check): void; resume(): void; menu(part: 'options' | 'setup'): void; quit(): void;
  playing(): boolean; touring(): boolean; /** The list opened or closed, so the mouse can be let go or taken back. */ shown(open: boolean): void; say(text: string): void;
}
declare const __VERSION__: string;
const WORD: Record<Mark | 'retest', string> = { works: '✓ works', broken: '✗ broken', retest: '↻ retest' };
const SIGN = { works: '✓', broken: '✗', retest: '↻' };
type Child = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Child[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }
function button(text: string, cls: string, run: () => void) { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; }

export class Tour {
  private marks: Marks = loadMarks(box); private root = el('div'); private card = el('div'); private msg = '';
  constructor(private hooks: TourHooks) {
    this.root.id = 'tour'; this.root.hidden = true; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Test tour'); this.card.id = 'tourcard'; this.card.hidden = true;
    document.body.append(this.card, this.root);
    if (!CHECKS.some(c => c.id === this.marks.current)) this.marks.current = CHECKS[0].id;
  }
  get isOpen() { return !this.root.hidden; }
  private get now() { return CHECKS.find(c => c.id === this.marks.current)!; }
  private keep() { saveMarks(box, this.marks); }

  open(note = false) { const was = this.isOpen; this.root.hidden = false; this.msg = ''; this.draw(); if (!was) this.hooks.shown(true); this.root.querySelector<HTMLElement>(note ? 'textarea' : '[aria-current=true]')?.focus(); }
  close() { if (!this.isOpen) return; this.root.hidden = true; this.root.replaceChildren(); this.drawCard(); this.hooks.shown(false); }
  /** Keys come here first. True means the game must not see this one. */
  onKey(e: KeyboardEvent): boolean {
    if (this.isOpen) { if (e.code === 'Escape' || e.code === 'F1') { e.preventDefault(); this.close(); } return true; }
    if (!this.hooks.playing() || !this.hooks.touring() || !['F1', 'F2', 'F3', 'F4'].includes(e.code)) return false;
    e.preventDefault(); if (e.repeat) return true;
    if (e.code === 'F1') this.open();
    else if (e.code === 'F2') { this.mark('works'); this.hooks.say(`Marked as working: ${this.now.title}. F4 goes to the next one.`); }
    else if (e.code === 'F3') { this.mark('broken'); this.open(true); }
    else this.next();
    return true;
  }
  private mark(mark: Mark | undefined, id = this.marks.current) { Object.assign(this.marks.notes[id] ??= {}, { mark, v: __VERSION__ }); this.keep(); this.drawCard(); }
  private markOf(id: string) { return markOf(this.marks.notes[id], __VERSION__); }
  /** The next check nobody has marked on this version, going round from here. */
  private next() {
    const at = CHECKS.indexOf(this.now), rest = [...CHECKS.slice(at + 1), ...CHECKS.slice(0, at)], c = rest.find(c => { const m = this.markOf(c.id); return !m || m === 'retest'; });
    if (!c) { this.hooks.say('Everything is marked. F1 shows the list and the report.'); return; }
    this.marks.current = c.id; this.keep(); if (c.go) this.go(c); else this.open();
  }
  private go(c: Check) {
    this.marks.current = c.id; this.keep(); this.root.hidden = true; this.root.replaceChildren();
    if (c.go) this.hooks.jump(c); else if (c.menu) this.hooks.menu(c.menu);
    this.drawCard();
  }

  drawCard() {
    const show = this.hooks.touring() && this.hooks.playing(), c = this.now, m = this.markOf(c.id); this.card.hidden = !show; if (!show) return;
    this.card.replaceChildren(el('b', '', c.title), ...(m ? [el('em', m, WORD[m])] : []), el('p', '', c.todo), el('p', 'expect', `Should happen: ${c.expect}`),
      el('small', '', el('kbd', '', 'F1'), 'list ', el('kbd', '', 'F2'), 'works ', el('kbd', '', 'F3'), 'broken ', el('kbd', '', 'F4'), 'next'));
  }
  private draw() {
    const scroll = this.root.querySelector('nav')?.scrollTop ?? 0, c = this.now, note = this.marks.notes[c.id], t = tally(CHECKS, this.marks, __VERSION__), list = el('nav'), playing = this.hooks.playing();
    let group = '';
    for (const q of CHECKS) {
      if (q.group !== group) list.append(el('h3', '', (group = q.group)));
      const m = this.markOf(q.id), b = button('', m ?? '', () => { this.marks.current = q.id; this.keep(); this.msg = ''; this.draw(); this.root.querySelector<HTMLElement>('[aria-current=true]')?.focus(); });
      b.append(el('i', '', m ? SIGN[m] : '·'), q.title); b.setAttribute('aria-current', String(q.id === c.id)); if (m) b.setAttribute('aria-label', `${q.title}, ${m}`); list.append(b);
    }
    const write = el('textarea'); write.rows = 4; write.placeholder = 'What went wrong, or anything you noticed'; write.value = note?.note ?? ''; write.setAttribute('aria-label', `Your note on ${c.title}`);
    write.oninput = () => { (this.marks.notes[c.id] ??= {}).note = write.value; this.keep(); };
    const now = this.markOf(c.id), old = now === 'retest' ? [el('p', 'retest', `Marked ${note!.mark} on ${note!.v ?? 'an older version'}. Test it again on ${__VERSION__}. Your note is kept.`)] : [];
    const flip = (m: Mark) => { const b = button(m === 'works' ? 'Works' : 'Broken', `mark ${m}`, () => { this.mark(now === m ? undefined : m, c.id); this.draw(); }); b.setAttribute('aria-pressed', String(now === m)); return b; };
    const jump = c.go || c.menu ? [button(c.go ? 'Jump to it' : c.menu === 'options' ? 'Open Options' : 'Open New game', 'go', () => this.go(c))] : [];
    const detail = el('section', '', el('h2', '', c.title), el('h4', '', 'What to do'), el('p', '', c.todo), el('h4', '', 'What should happen'), el('p', '', c.expect),
      el('div', 'acts', ...jump, ...(playing ? [button('Back to the game', 'plain', () => this.close())] : [])), ...old, el('div', 'acts', flip('works'), flip('broken')), write);
    const resume = !playing && box.getItem(TOUR_SAVE) ? [button('Resume the tour game', 'plain', () => { this.root.hidden = true; this.root.replaceChildren(); this.hooks.resume(); this.drawCard(); })] : [];
    const foot = el('footer', '', el('p', '', this.msg || 'A tour game has its own save. Your real game is not touched.'), ...resume,
      button('Copy report', 'plain', () => this.copy()), button('Save report', 'plain', () => this.download()),
      button(playing ? 'Quit to the main menu' : 'Close', 'plain', () => { if (playing) this.hooks.quit(); else this.close(); }));
    this.root.replaceChildren(el('div', 'sheetbox', el('header', '', el('h1', '', 'Test tour'), el('p', '', `Version ${__VERSION__} · ${t.works} work · ${t.broken} broken · ${t.retest} to retest · ${t.left} to go`)), el('div', 'cols', list, detail), foot));
    list.scrollTop = scroll; this.root.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
  }
  private copy() {
    const text = report(CHECKS, this.marks, __VERSION__), done = (ok: boolean) => { this.msg = ok ? 'Report copied. Paste it into the chat.' : 'Copying did not work. Use Save report.'; if (this.isOpen) this.draw(); };
    navigator.clipboard?.writeText(text).then(() => done(true), () => done(false)) ?? done(false);
  }
  private download() {
    const a = el('a'), url = URL.createObjectURL(new Blob([report(CHECKS, this.marks, __VERSION__)], { type: 'text/plain' })); a.href = url; a.download = 'justle-tour-report.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
