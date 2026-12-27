import { tell, yours, type Moment, type Remark } from '../sim/banter';
import { answer } from '../sim/answers';
import { rich, type Tone } from './tone';
import type { Action, Chip, Row } from './panel';

/**
 * The conversation window: what is said on the right, replies numbered under it, and the things you bring up on tabs
 * beside it. It draws the same rows as any other screen, so a feature's buttons turn up here without doing anything.
 */
export interface Speaker { /** Never 'you'. */ id: string; name: string; tone?: Tone }
export interface Spoken {
  /** A speaker's id, 'you', or '' for something that happens and nobody says. */ by: string; text: string;
  /** Marks talk worth catching. */ hello?: boolean; tag?: { text: string; tone?: Tone }; /** What came of it. */ result?: { text: string; tone?: Tone };
}
export interface Talk {
  /** What was said is kept under this, so coming back picks the talk up again. */ key: string;
  /** Who is in it, the one you walked up to first. More than one makes it a table. */ who: Speaker[];
  role: string; /** A picture of them, in place of their initials. */ face?: () => string | undefined; pills?: () => Chip[]; trust?: () => { n: number; word: string };
  /** For lines picked from what the game knows, and for watching what a button changed. */ moment?: () => Moment;
  /** Said once, when nothing has been yet. */ greet?: () => Spoken[];
  /** A line by somebody has started to show, for a camera or a light to follow. */ speaking?: (id: string) => void;
  /** The window shut. */ left?: () => void;
  /** Opens with the first tab showing, for screens that are mostly lists. */ open?: boolean;
}

export const CHOICES = 5, KEPT = 40;
export interface Group { name: string; rows: Row[] }

/** Each heading is a tab. What is known about them all goes on one. */
export function groups(rows: Row[]): Group[] {
  const out: Group[] = [];
  let at: Group | undefined;
  const into = (name: string) => { at = out.find(g => g.name === name); if (!at) out.push(at = { name, rows: [] }); return at; };
  for (const r of rows) {
    if ('h' in r) {
      const known = /^(What |How they|Who they)/.test(r.h);
      into(known ? 'Known' : r.h || 'More'); if (known) at!.rows.push(r);
      continue;
    }
    (at ?? into('Talk')).rows.push(r);
  }
  return out.filter(g => g.rows.length);
}

const actions = (rows: Row[]): Action[] => rows.flatMap(r => ('tiles' in r ? r.tiles : 'label' in r ? [r] : []));
/**
 * The numbered replies: whatever asks to be one, then the likeliest. Nothing that looks like a threat gets in by itself,
 * so it cannot be said by hitting a number without looking.
 */
export function choices(list: Group[]): Action[] {
  const all = list.flatMap(g => actions(g.rows)), asked = all.filter(a => a.choice && !a.off);
  const safe = (g: Group) => (g.name === 'Known' ? [] : actions(g.rows).filter(a => !a.off && !a.choice && a.choice !== false && a.tone !== 'bad' && a.on === undefined));
  const first = list[0] ? safe(list[0]).slice(0, 3) : [], rest = list.slice(1).flatMap(g => safe(g).slice(0, 1)), more = list[0] ? safe(list[0]).slice(3) : [];
  return [...asked, ...first, ...rest, ...more].slice(0, CHOICES);
}

/** A line that starts in quotes is somebody talking: what they say, and whatever is told after it. */
export function speech(t: string): { said: string; then: string } | null {
  const m = t.trim().match(/^["“]([^"“”]+)["”]\s*([\s\S]*)$/); return m ? { said: m[1], then: m[2] } : null;
}
export const quoted = (t: string) => !!speech(t);
/** A remark as a line in the talk, with its mark. */
export const spoken = (by: string, r: Remark): Spoken => ({ by, hello: r.hello, text: r.text, tag: r.tag ? { text: r.tag, tone: r.tag === 'Warning' || r.tag === 'Hurt' || r.tag === 'Trouble' ? 'bad' : 'bank' } : undefined });
/** Buttons that are only passing the time, which they answer with whatever is on their mind. */
const CHAT = /^(Stop and talk|Catch up|Pass the time)/i;

const money = (n: number) => `${n > 0 ? '+' : '−'}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
/** What a button changed, for the badge on the answer. */
export function tally(m: Moment | undefined) {
  if (!m) return () => undefined as Spoken['result'];
  const at = () => ({ rel: m.p?.rel ?? 0, cash: m.sim.state.dirty + m.sim.state.bank }), was = at();
  return (): Spoken['result'] => {
    const now = at(), rel = now.rel - was.rel, cash = now.cash - was.cash, bits = [cash && money(cash), rel && `${rel > 0 ? '+' : ''}${rel} Trust`].filter(Boolean);
    return bits.length ? { text: bits.join(' · '), tone: rel < 0 || (cash < 0 && !rel) ? 'bad' : 'cash' } : undefined;
  };
}

/** One conversation as it stands: what has been said and which tab is open. */
export class Convo {
  sheet: string | null = null; /** Lines added by the button being run. */ private heard = 0;
  constructor(public talk: Talk, public log: Spoken[]) {
    if (!log.length) this.add(...(talk.greet?.() ?? []));
  }
  /** The thing on their mind they haven't said yet. */
  private news(): Spoken | null {
    const m = this.talk.moment?.(), r = m && tell(m, new Set(this.log.map(l => l.text)));
    return r ? spoken(this.talk.who[0].id, r) : null;
  }
  /** Asking costs nothing and changes nothing. It is how you hear them out. */
  ask(): Action | null {
    if (!this.talk.moment || this.talk.who.length > 1) return null;
    return { label: 'What’s new with you?', say: 'So what’s new with you?', run: () => { this.add(this.news() ?? { by: this.talk.who[0].id, text: 'That’s all I got.' }); } };
  }
  /** What the numbered replies are, with room kept for asking. */
  replies(list: Group[]): Action[] { const ask = this.ask(), picks = choices(list); return ask ? [...picks.slice(0, CHOICES - 1), ask] : picks; }
  open(line: Spoken) { const rest = this.log.filter(l => !l.hello); this.log.length = 0; this.log.push(line, ...rest); }
  add(...lines: Spoken[]) { this.heard += lines.filter(l => l.by && l.by !== 'you').length; this.log.push(...lines); if (this.log.length > KEPT) this.log.splice(0, this.log.length - KEPT); }
  /** Runs a button and writes down both sides of it. A button that only turns a page says nothing. */
  press(a: Action, run: Action['run']) {
    const changed = tally(this.talk.moment?.()), at = this.log.length; this.heard = 0;
    const r = run();
    const result = changed(), text = typeof r === 'string' ? r : r ? r.text : '', ok = typeof r === 'object' && r ? r.ok : true;
    if (!text && !result && !this.heard) return r;
    // What you said goes ahead of anything the button had them answer.
    this.log.splice(at, 0, { by: 'you', text: a.say ?? yours(a.label) });
    if (this.heard) { if (result) this.log[this.log.length - 1].result ??= result; return r; }
    const who = this.talk.who[0].id, m = this.talk.moment?.();
    const words = speech(text), chat = ok && CHAT.test(a.label) ? this.news() : null;
    if (words) { this.add({ by: who, text: words.said, result }); if (words.then) this.add({ by: '', text: words.then }); }
    else if (chat) { this.add({ ...chat, result }); if (text) this.add({ by: '', text }); }
    else {
      const badge = result ?? (ok ? undefined : { text: 'Turned down', tone: 'bad' as const });
      if (m) this.add({ by: who, text: answer(m, a.label, text, ok), result: badge });
      if (text) this.add({ by: '', text, result: m ? undefined : badge });
    }
    return r;
  }
}

const h = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', text = '') => { const e = document.createElement(t); e.className = c; if (text) e.append(rich(text)); return e; };
/** Lines already shown once, which are not typed out again. */
const shown = new WeakSet<Spoken>();

export interface Draw {
  title: string; msg: string; close: string; back?: () => void;
  press: (a: Action) => void; section: (rows: Row[]) => HTMLElement; shut: () => void; redraw: () => void;
}

/** Draws the window into the panel. Returns what finishes the typing at once. */
export function drawTalk(el: HTMLElement, c: Convo, rows: Row[], d: Draw): () => void {
  const t = c.talk, main = t.who[0], list = groups(rows);
  // What the screen itself has in quotes is them talking.
  for (const g of list) g.rows = g.rows.filter(r => {
    const words = 'p' in r ? speech(r.p) : null; if (!words) return true;
    const had = (t: string) => c.log.some(l => l.text === t);
    // A hello of the screen's own opens the talk, ahead of anything else.
    if (!had(words.said)) { if (c.log.length && c.log.every(l => l.by === main.id)) c.open({ by: main.id, text: words.said }); else c.add({ by: main.id, text: words.said }); }
    if (words.then && !had(words.then)) c.add({ by: '', text: words.then });
    return false;
  });
  const tabs = list.filter(g => g.rows.length);
  if (c.sheet && !tabs.some(g => g.name === c.sheet)) c.sheet = tabs[0]?.name ?? null;

  const old = el.querySelector('.tsheet')?.scrollTop ?? 0, held = [...el.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
  const col = h('div', 'tcol'), head = h('header', 'thead'), feed = h('div', 'tfeed'), tray = h('div', 'ttray'), foot = h('footer');
  const last = [...c.log].reverse().find(l => l.by && l.by !== 'you'), now = t.who.find(s => s.id === last?.by) ?? main;
  const face = h('div', `tface ${t.who.length > 1 ? now.tone ?? '' : ''}`, (t.who.length > 1 ? now : main).name.split(/\s+/).map(w => w[0]).join('').slice(0, 2));
  const picture = t.who.length === 1 ? t.face?.() : undefined;
  if (picture) { const i = h('img'); i.src = picture; i.alt = ''; face.replaceChildren(i); }
  const name = h('div', 'tname'); name.append(h('h2', '', d.title || main.name), h('p', 'sub', t.role));
  const pills = h('div', 'tpills'), trust = t.trust?.();
  if (trust) {
    const bar = h('span', `ttrust ${trust.n < 0 ? 'bad' : 'cash'}`), fill = h('i'); fill.style.width = `${Math.min(100, Math.abs(trust.n) * 100 / 40)}%`;
    bar.append(fill, h('b', '', `${trust.word} (${trust.n > 0 ? '+' : ''}${trust.n})`)); pills.append(bar);
  }
  pills.append(...(t.pills?.() ?? []).map(p => h('em', p.tone ?? '', p.text))); name.append(pills); head.append(face, name);

  let typing: { el: HTMLElement; text: string } | null = null;
  const fresh = [...c.log].reverse().find(l => l.by && l.by !== 'you' && !shown.has(l));
  for (const l of c.log) {
    const who = t.who.find(s => s.id === l.by), p = h('div', `tline ${l.by === 'you' ? 'me' : l.by ? who?.tone ?? '' : 'note'}`);
    if (l.tag) p.append(h('span', `ttag ${l.tag.tone ?? 'bank'}`, l.tag.text));
    const said = h('p'), words = h('span', 'twords', l.by ? `“${l.text}”` : l.text);
    if (l.by) said.append(h('b', '', `${l.by === 'you' ? 'You' : t.who.length > 1 ? who?.name ?? l.by : d.title || main.name} — `));
    said.append(words); if (l.result) said.append(h('em', `tres ${l.result.tone ?? ''}`, l.result.text)); p.append(said); feed.append(p);
    if (l === fresh) typing = { el: words, text: `“${l.text}”` };
    shown.add(l);
  }

  const picks = c.replies(tabs);
  picks.forEach((a, i) => {
    const b = h('button', `tpick ${a.tone ?? ''}`); b.append(h('kbd', '', String(i + 1)), h('b', '', a.label)); if (a.note) b.append(h('small', '', a.note));
    b.onclick = () => d.press(a); tray.append(b);
  });
  const x = h('button', '', d.close); x.onclick = d.shut;
  // What the feed already says is not said again underneath.
  if (!c.log.some(l => l.text === d.msg)) foot.append(h('p', 'msg', d.msg));
  if (d.back) { const b = h('button', 'back', '← Back'); b.onclick = d.back; foot.append(b); }
  foot.append(x); col.append(head, feed, tray, foot);

  const rail = h('nav', 'trail');
  for (const g of tabs) { const b = h('button', '', g.name); b.setAttribute('aria-current', String(c.sheet === g.name)); b.onclick = () => { c.sheet = c.sheet === g.name ? null : g.name; d.redraw(); }; rail.append(b); }
  const parts: HTMLElement[] = [rail, col], open = tabs.find(g => g.name === c.sheet);
  if (open) { const sheet = h('div', 'tsheet'); sheet.append(d.section(/^(What |How they|Who they)/.test((open.rows[0] as { h?: string }).h ?? '') ? open.rows : [{ h: open.name }, ...open.rows])); parts.unshift(sheet); }
  el.replaceChildren(...parts);
  const sheet = el.querySelector('.tsheet'); if (sheet) sheet.scrollTop = old;
  [...el.querySelectorAll('button')][held]?.focus({ preventScroll: true });
  if (now) t.speaking?.(now.id);

  // Their newest line types itself out. A click or Space finishes it, and buttons never wait for it.
  let timer = 0;
  const done = () => { if (timer) { clearInterval(timer); timer = 0; typing!.el.textContent = typing!.text; feed.scrollTop = feed.scrollHeight; } };
  if (typing) {
    const { el: words, text } = typing; let n = 0; words.textContent = '';
    timer = setInterval(() => { n += 3; if (n >= text.length) done(); else { words.textContent = text.slice(0, n); feed.scrollTop = feed.scrollHeight; } }, 16) as unknown as number;
  }
  feed.onclick = done; feed.scrollTop = feed.scrollHeight;
  return done;
}
