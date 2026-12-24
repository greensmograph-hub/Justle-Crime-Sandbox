/** The tour's screens: the list with its marks, the scenarios on their own tab, and the card that stays up while you test. It only builds the page; main.ts builds the worlds. */
import { CHECKS, type Check } from './checks';
import { report, tally } from './report';
import { SCENARIOS, scenarioReport, type Scenario, type Task } from './scenarios';
import { box, loadMarks, markOf, RUN_SAVE, saveMarks, TOUR_SAVE, type Mark, type Marks } from './store';

export interface TourHooks {
  jump(c: Check): void; resume(): void; menu(part: 'options' | 'setup'): void; quit(): void;
  playing(): boolean; touring(): boolean;
  /** Starts a scenario afresh, or picks up the run that was saved. */ start(s: Scenario): void; carryOn(): void;
  /** The scenario being played, if one is, with the tasks it has met and how its goal stands. */ run(): { scenario: Scenario; done: Record<string, number>; day: number; have: number; lines: string[] } | null;
  /** The list opened or closed, so the mouse can be let go or taken back. */ shown(open: boolean): void; say(text: string): void;
}
declare const __VERSION__: string;
const WORD: Record<Mark | 'retest', string> = { works: '✓ works', broken: '✗ broken', retest: '↻ retest' };
const SIGN = { works: '✓', broken: '✗', retest: '↻' };
type Child = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Child[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }
function button(text: string, cls: string, run: () => void) { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; }

export class Tour {
  private marks: Marks = loadMarks(box); private tab: 'checks' | 'scenarios' = 'checks'; private sel = SCENARIOS[0].tasks[0].id; /** The task last ticked off and not yet marked. */ private fresh: Task | null = null; private root = el('div'); private card = el('div'); private msg = '';
  constructor(private hooks: TourHooks) {
    this.root.id = 'tour'; this.root.hidden = true; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Test tour'); this.card.id = 'tourcard'; this.card.hidden = true;
    document.body.append(this.card, this.root);
    if (!CHECKS.some(c => c.id === this.marks.current)) this.marks.current = CHECKS[0].id;
  }
  get isOpen() { return !this.root.hidden; }
  private get now() { return CHECKS.find(c => c.id === this.marks.current)!; }
  private keep() { saveMarks(box, this.marks); }

  open(note = false) { const was = this.isOpen; if (!was && this.hooks.playing()) this.tab = this.hooks.run() ? 'scenarios' : 'checks'; this.root.hidden = false; this.msg = ''; this.draw(); if (!was) this.hooks.shown(true); this.root.querySelector<HTMLElement>(note ? 'textarea' : '[aria-current=true]')?.focus(); }
  close() { if (!this.isOpen) return; this.root.hidden = true; this.root.replaceChildren(); this.drawCard(); this.hooks.shown(false); }
  /** Keys come here first. True means the game must not see this one. */
  onKey(e: KeyboardEvent): boolean {
    if (this.isOpen) { if (e.code === 'Escape' || e.code === 'F1') { e.preventDefault(); this.close(); } return true; }
    if (!this.hooks.playing() || !this.hooks.touring() || !['F1', 'F2', 'F3', 'F4'].includes(e.code)) return false;
    e.preventDefault(); if (e.repeat) return true;
    const run = this.hooks.run();
    if (run && e.code !== 'F1') {
      const t = this.aim(run); if (e.code === 'F4') { this.say4(run); return true; }
      this.mark(e.code === 'F2' ? 'works' : 'broken', t.id); this.fresh = null; this.sel = t.id; this.drawCard();
      if (e.code === 'F2') this.hooks.say(`Marked as working: ${t.title}.`); else this.open(true);
    } else if (e.code === 'F1') this.open();
    else if (e.code === 'F2') { this.mark('works'); this.hooks.say(`Marked as working: ${this.now.title}. F4 goes to the next one.`); }
    else if (e.code === 'F3') { this.mark('broken'); this.open(true); }
    else this.next();
    return true;
  }
  /** What F2 and F3 speak about: the task just ticked off, or else the one on the card. */
  private aim(run: NonNullable<ReturnType<TourHooks['run']>>) { return this.fresh ?? this.ahead(run); }
  private ahead({ scenario, done }: NonNullable<ReturnType<TourHooks['run']>>) { const left = scenario.tasks.filter(t => done[t.id] === undefined); return left.find(t => t.id === this.sel) ?? left[0] ?? scenario.tasks[scenario.tasks.length - 1]; }
  /** F4 in a scenario shows the next task still to do, since they can be done in any order. */
  private say4(run: NonNullable<ReturnType<TourHooks['run']>>) {
    const left = run.scenario.tasks.filter(t => run.done[t.id] === undefined), at = left.indexOf(this.ahead(run));
    this.fresh = null; if (left.length) this.sel = left[(at + 1) % left.length].id; this.drawCard();
  }
  /** Keeps the numbers of the run for the report, and shows any task that has just been met. */
  progress(met: Task[]) {
    const run = this.hooks.run(); if (!run) return;
    this.marks.runs[run.scenario.id] = run.lines; this.keep();
    for (const t of met) { this.fresh = t; this.hooks.say(`Task done: ${t.title}. F2 if it worked, F3 if something was wrong.`); }
    this.drawCard();
    if (met.some(t => t.id === `${run.scenario.id}.goal`)) { this.sel = `${run.scenario.id}.goal`; this.open(); }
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
    const run = this.hooks.playing() ? this.hooks.run() : null;
    if (run) { this.runCard(run); return; }
    const show = this.hooks.touring() && this.hooks.playing(), c = this.now, m = this.markOf(c.id); this.card.hidden = !show; if (!show) return;
    this.card.replaceChildren(el('b', '', c.title), ...(m ? [el('em', m, WORD[m])] : []), el('p', '', c.todo), el('p', 'expect', `Should happen: ${c.expect}`),
      el('small', '', el('kbd', '', 'F1'), 'list ', el('kbd', '', 'F2'), 'works ', el('kbd', '', 'F3'), 'broken ', el('kbd', '', 'F4'), 'next'));
  }
  private runCard(run: NonNullable<ReturnType<TourHooks['run']>>) {
    const { scenario, done } = run, t = this.ahead(run), left = scenario.tasks.filter(q => done[q.id] === undefined).length;
    this.card.hidden = false;
    this.card.replaceChildren(el('b', '', `${scenario.title} · ${scenario.tasks.length - left} of ${scenario.tasks.length} tasks`),
      ...(this.fresh ? [el('p', 'fresh', `Just done: ${this.fresh.title}. F2 or F3 marks it.`)] : []),
      ...(left ? [el('p', '', el('b', '', t.title), t.todo), el('p', 'expect', `Should happen: ${t.expect}`)] : [el('p', '', 'Every task is done. F1 has the numbers and the report.')]),
      el('small', '', el('kbd', '', 'F1'), 'tasks ', el('kbd', '', 'F2'), 'works ', el('kbd', '', 'F3'), 'broken ', el('kbd', '', 'F4'), 'another task'));
  }
  private tabs() {
    const tab = (id: 'checks' | 'scenarios', text: string) => { const b = button(text, 'tab', () => { this.tab = id; this.msg = ''; this.draw(); this.root.querySelector<HTMLElement>('[aria-selected=true]')?.focus(); }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(this.tab === id)); return b; };
    const bar = el('div', 'tabs', tab('checks', 'Checks'), tab('scenarios', 'Scenarios')); bar.setAttribute('role', 'tablist'); return bar;
  }
  private note(id: string, title: string) {
    const write = el('textarea'); write.rows = 4; write.placeholder = 'What went wrong, or anything you noticed'; write.value = this.marks.notes[id]?.note ?? ''; write.setAttribute('aria-label', `Your note on ${title}`);
    write.oninput = () => { (this.marks.notes[id] ??= {}).note = write.value; this.keep(); };
    return write;
  }
  private flips(id: string) {
    const now = this.markOf(id), flip = (m: Mark) => { const b = button(m === 'works' ? 'Works' : 'Broken', `mark ${m}`, () => { this.mark(now === m ? undefined : m, id); if (this.fresh?.id === id) this.fresh = null; this.draw(); }); b.setAttribute('aria-pressed', String(now === m)); return b; };
    return el('div', 'acts', flip('works'), flip('broken'));
  }
  private frame(sub: string, list: HTMLElement, detail: HTMLElement, buttons: HTMLElement[]) {
    const playing = this.hooks.playing(), foot = el('footer', '', el('p', '', this.msg || 'Tour and scenario games have their own saves. Your real game is not touched.'), ...buttons,
      button('Copy report', 'plain', () => this.copy()), button('Save report', 'plain', () => this.download()),
      button(playing ? 'Quit to the main menu' : 'Close', 'plain', () => { if (playing) this.hooks.quit(); else this.close(); }));
    this.root.replaceChildren(el('div', 'sheetbox', el('header', '', el('h1', '', 'Test tour'), this.tabs(), el('p', '', sub)), el('div', 'cols', list, detail), foot));
  }
  private drawScenarios() {
    const scroll = this.root.querySelector('nav')?.scrollTop ?? 0, run = this.hooks.run(), list = el('nav'), scenario = SCENARIOS.find(s => s.tasks.some(t => t.id === this.sel)) ?? SCENARIOS[0];
    const mine = run?.scenario.id === scenario.id ? run : null, task = scenario.tasks.find(t => t.id === this.sel) ?? scenario.tasks[0];
    for (const s of SCENARIOS) {
      list.append(el('h3', '', s.title));
      for (const t of s.tasks) {
        const m = this.markOf(t.id), met = run?.scenario.id === s.id && run.done[t.id] !== undefined, b = button('', m ?? '', () => { this.sel = t.id; this.msg = ''; this.draw(); this.root.querySelector<HTMLElement>('[aria-current=true]')?.focus(); });
        b.append(el('i', '', m ? SIGN[m] : met ? '●' : '·'), t.title); b.setAttribute('aria-current', String(t.id === task.id)); b.setAttribute('aria-label', `${t.title}${met ? ', done' : ''}${m ? `, ${m}` : ''}`); list.append(b);
      }
    }
    const playing = this.hooks.playing(), shut = () => { this.root.hidden = true; this.root.replaceChildren(); };
    const start = () => { shut(); this.fresh = null; this.sel = scenario.tasks[0].id; delete this.marks.runs[scenario.id]; this.keep(); this.hooks.start(scenario); this.drawCard(); };
    const saved = !playing || !run ? box.getItem(RUN_SAVE) : null;
    const acts = el('div', 'acts', ...(saved ? [button('Continue the run', 'go', () => { shut(); this.hooks.carryOn(); this.drawCard(); })] : []), button(mine || saved ? 'Start over' : 'Start', mine || saved ? 'plain' : 'go', start), ...(playing ? [button('Back to the game', 'plain', () => this.close())] : []));
    const last = mine?.lines ?? this.marks.runs[scenario.id];
    const detail = el('section', '', el('h2', '', scenario.title), el('p', '', scenario.brief), el('h4', '', 'You start with'), el('p', '', scenario.kit), acts,
      ...(last ? [el('h4', '', mine ? 'This run' : 'Last run'), el('ul', 'run', ...last.map(l => el('li', '', l)))] : []),
      el('h4', '', `Task: ${task.title}`), el('p', '', task.todo), el('p', 'expect', `Should happen: ${task.expect}`), this.flips(task.id), this.note(task.id, task.title));
    this.frame(`Version ${__VERSION__} · ${mine ? `${scenario.goal.text}: ${scenario.goal.show(mine.have)} so far, day ${mine.day}` : scenario.goal.text}`, list, detail, []);
    list.scrollTop = scroll;
  }
  private draw() {
    if (this.tab === 'scenarios') { this.drawScenarios(); return; }
    const scroll = this.root.querySelector('nav')?.scrollTop ?? 0, c = this.now, note = this.marks.notes[c.id], t = tally(CHECKS, this.marks, __VERSION__), list = el('nav'), playing = this.hooks.playing();
    let group = '';
    for (const q of CHECKS) {
      if (q.group !== group) list.append(el('h3', '', (group = q.group)));
      const m = this.markOf(q.id), b = button('', m ?? '', () => { this.marks.current = q.id; this.keep(); this.msg = ''; this.draw(); this.root.querySelector<HTMLElement>('[aria-current=true]')?.focus(); });
      b.append(el('i', '', m ? SIGN[m] : '·'), q.title); b.setAttribute('aria-current', String(q.id === c.id)); if (m) b.setAttribute('aria-label', `${q.title}, ${m}`); list.append(b);
    }
    const now = this.markOf(c.id), old = now === 'retest' ? [el('p', 'retest', `Marked ${note!.mark} on ${note!.v ?? 'an older version'}. Test it again on ${__VERSION__}. Your note is kept.`)] : [];
    const jump = c.go || c.menu ? [button(c.go ? 'Jump to it' : c.menu === 'options' ? 'Open Options' : 'Open New game', 'go', () => this.go(c))] : [];
    const detail = el('section', '', el('h2', '', c.title), el('h4', '', 'What to do'), el('p', '', c.todo), el('h4', '', 'What should happen'), el('p', '', c.expect),
      el('div', 'acts', ...jump, ...(playing ? [button('Back to the game', 'plain', () => this.close())] : [])), ...old, this.flips(c.id), this.note(c.id, c.title));
    const resume = !playing && box.getItem(TOUR_SAVE) ? [button('Resume the tour game', 'plain', () => { this.root.hidden = true; this.root.replaceChildren(); this.hooks.resume(); this.drawCard(); })] : [];
    this.frame(`Version ${__VERSION__} · ${t.works} work · ${t.broken} broken · ${t.retest} to retest · ${t.left} to go`, list, detail, resume);
    list.scrollTop = scroll; this.root.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
  }
  private text() { return report(CHECKS, this.marks, __VERSION__) + scenarioReport(this.marks); }
  private copy() {
    const text = this.text(), done = (ok: boolean) => { this.msg = ok ? 'Report copied. Paste it into the chat.' : 'Copying did not work. Use Save report.'; if (this.isOpen) this.draw(); };
    navigator.clipboard?.writeText(text).then(() => done(true), () => done(false)) ?? done(false);
  }
  private download() {
    const a = el('a'), url = URL.createObjectURL(new Blob([this.text()], { type: 'text/plain' })); a.href = url; a.download = 'justle-tour-report.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
