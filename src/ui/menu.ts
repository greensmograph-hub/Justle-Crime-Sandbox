import { hashSeed } from '../core/rng';
import { DAY_LENGTHS as DAY, DEFAULTS, type Level, type Options } from '../sim/options';
import { cornersToWin, money, turf } from '../sim/sim';
import { MAPS, type MapKind } from '../world/terrain';
import { ARRESTS, type ArrestLevel } from '../sim/needs';
import { ANYWHERE, CITIES, CITY_KEYS, HOMES, HOME_KEYS, KIN, PASTS, PAST_KEYS, PLAIN, type Start } from '../sim/story';
import { generateCity, lotPoint, type City } from '../world/city';
import { nameShops } from '../world/shopnames';
import { CityMap, mark } from './map';
import { OFFERED, goalLine, offered } from '../game/scenarios';
import { LENGTHS, type Length } from '../sim/lengths';
import type { SaveMeta } from '../sim/saves';

declare const __VERSION__: string;

export interface SaveSlotView extends SaveMeta {
  status: 'ok' | 'backup-only' | 'corrupt';
  hasBackup: boolean;
}

/** The title screen, the new game steps and the options. It only builds the page; main.ts starts the games. */
export interface Prefs { lines: number; sound: boolean }
const PREFS = 'justle-prefs', LINES = [270, 400, 540, 720];
export function loadPrefs(): Prefs {
  try { const p = JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Partial<Prefs>; return { lines: LINES.includes(p.lines!) ? p.lines! : 540, sound: p.sound !== false }; } catch { return { lines: 540, sound: true }; }
}
export function savePrefs(p: Prefs) { try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch { /* private mode: the choice lasts until the page closes */ } }

export interface MenuHooks {
  saved: SaveSlotView | null;
  saves(): SaveSlotView[];
  resume(): void;
  load(id: string, useBackup?: boolean): { ok: boolean; error?: string; recovered?: boolean };
  renameSave(id: string, name: string): boolean;
  deleteSave(id: string): void;
  exportSave(id: string): string | null;
  importSave(raw: string): { ok: boolean; error?: string };
  /** `forTour` starts a test game that leaves the real save alone. `scenario` is empty for an open game. */
  start(seed: string, options: Options & Start, forTour: boolean, scenario: string, length: Length, saveName?: string): void;
  tour(): void;
  lines(): number; setLines(n: number): void; sound(): boolean; setSound(on: boolean): void;
}

interface Choice<T> { value: T; name: string; note: string }
const SIZES: Choice<number>[] = [{ value: 5, name: 'Small', note: 'A short walk anywhere' }, { value: 7, name: 'Medium', note: 'The usual city' }, { value: 9, name: 'Large', note: 'Bring a car' }];
const MAP: Choice<MapKind>[] = (Object.keys(MAPS) as MapKind[]).map(value => ({ value, ...MAPS[value] }));
const CASH: Choice<number>[] = [{ value: 180, name: '$180', note: 'Start from nothing' }, { value: 1000, name: '$1,000', note: 'A head start' }, { value: 5000, name: '$5,000', note: 'Machines on day one' }];
const BANK: Choice<number>[] = [{ value: 0, name: 'Nothing', note: 'Earn it, then deposit it' }, { value: 2500, name: '$2,500', note: 'Enough for a small unit' }, { value: 10000, name: '$10,000', note: 'Buy businesses early' }];
const RIVAL: Choice<Level>[] = [{ value: 0, name: 'Quiet', note: 'Gangs start small and raid late' }, { value: 1, name: 'Normal', note: 'Four gangs, the two older ones with five fronts each' }, { value: 2, name: 'Ruthless', note: 'The older gangs hold eight each, raids from day 3' }];
const DETECTIVES: Choice<number>[] = [{ value: 1, name: 'One', note: 'A challenge enough' }, { value: 2, name: 'Two', note: 'They work together, or against each other' }, { value: 3, name: 'Three', note: 'The hardest' }];
const LAW: Choice<Level>[] = [{ value: 0, name: 'Relaxed', note: 'Heat builds slowly, fades fast' }, { value: 1, name: 'Normal', note: 'The usual precinct' }, { value: 2, name: 'Strict', note: 'Heat builds fast and lingers' }];
const WIN: Choice<number>[] = [{ value: 0.25, name: 'Quarter', note: 'A short game' }, { value: 0.5, name: 'Half', note: 'The usual goal' }, { value: 0.75, name: 'Three quarters', note: 'A long war' }];
const TYPE: Choice<Start['city']>[] = CITY_KEYS.map(value => ({ value, name: CITIES[value].name, note: CITIES[value].note }));
const FROM: Choice<Start['from']>[] = [{ value: null, name: ANYWHERE.name, note: ANYWHERE.note }, ...HOME_KEYS.map(value => ({ value, name: HOMES[value].name, note: `${HOMES[value].note} People from places like it warm to you ${Math.round((KIN - 1) * 100)}% faster.`.trim() }))];
const PAST: Choice<Start['past']>[] = PAST_KEYS.map(value => ({ value, name: PASTS[value].name, note: PASTS[value].note }));
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
type Step = 'Game' | 'City' | 'You' | 'Money' | 'Challenge' | 'Start';
const STEPS: Step[] = ['Game', 'City', 'You', 'Money', 'Challenge', 'Start'];
const GAMES: Choice<string>[] = [{ value: '', name: 'Open city', note: 'Make your own way' }, ...OFFERED.map(s => ({ value: s.id, name: s.name, note: s.note }))];
const WORDS = 'brick,neon,harbor,static,copper,velvet,concrete,midnight,rust,signal'.split(',');
const randomSeed = () => `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${Math.floor(Math.random() * 900 + 100)}`;
const KEYS: [string, string][] = [['WASD', 'Move or drive'], ['Mouse', 'Look'], ['E', 'Use, talk, get in or out'], ['Click', 'Hit, shoot, throw or place'], ['B', 'Mop and pest sprayer'], ['Shift', 'Sprint'], ['Space', 'Jump, climb or handbrake'], ['C', 'Crouch or slide'], ['Tab', 'Phone'], ['M', 'Map']];

type Child = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Child[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }
function button(text: string, cls: string, key: string, run: () => void) { const b = el('button', cls, text); b.type = 'button'; b.dataset.key = key; b.onclick = run; return b; }

function formatSavedAt(ms: number): string {
  if (!ms) return '';
  try {
    const d = new Date(ms);
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

export class MainMenu {
  private view: 'title' | 'saves' | 'setup' | 'options' | 'help' = 'title'; private step = 0; private options: Options & Start = { ...DEFAULTS, ...PLAIN }; private seed = randomSeed(); private scenario = ''; private length: Length = 'quick'; private saveName = '';
  private city: { of: string; city: City; map: CityMap } | null = null; private busy = false; private forTour = false;
  private renamingId: string | null = null; private confirmDeleteId: string | null = null; private savesMsg = ''; private savesMsgBad = false;
  constructor(private root: HTMLElement, private hooks: MenuHooks) {
    addEventListener('keydown', e => {
      if (e.code !== 'Escape' || !this.root.offsetParent || this.busy || this.view === 'title') return;
      if (this.renamingId) { this.renamingId = null; this.draw(); return; }
      if (this.view === 'setup' && this.step > 0) this.go('setup', this.step - 1); else this.go('title');
    });
    this.draw();
  }
  private go(view: MainMenu['view'], step = 0) {
    if (view === 'title') this.forTour = false;
    if (view !== 'saves') { this.renamingId = null; this.confirmDeleteId = null; this.savesMsg = ''; }
    this.view = view; this.step = step; this.draw();
  }
  /** Opens a part of the menu from outside. */
  show(view: 'options' | 'setup', forTour = false) { this.forTour = forTour; this.go(view); }

  /** Rebuilt on every choice. The button that had the keyboard keeps it. */
  private draw() {
    const had = (document.activeElement as HTMLElement | null)?.dataset.key, scroll = this.root.querySelector('.sheet')?.scrollTop ?? 0;
    this.root.replaceChildren(...(this.view === 'title' ? this.title() : [this.view === 'saves' ? this.savesView() : this.view === 'setup' ? this.setup() : this.view === 'options' ? this.settings() : this.help()]));
    const sheet = this.root.querySelector('.sheet'); if (sheet) sheet.scrollTop = scroll;
    if (!this.renamingId) (this.root.querySelector<HTMLElement>(had ? `[data-key="${had}"]` : '[data-first]') ?? this.root.querySelector<HTMLElement>('[data-first]'))?.focus();
  }

  private title(): Node[] {
    const all = this.hooks.saves(), latest = all[0] ?? this.hooks.saved, playable = latest && latest.status !== 'corrupt';
    const row = el('div', 'title-row'), add = (text: string, key: string, run: () => void, main = false) => { const b = button(text, main ? 'go' : 'plainbtn', key, run); if (main) b.dataset.first = ''; row.append(b); };
    if (playable) add('Continue', 'continue', () => this.hooks.resume(), true);
    if (all.length > 0) add(all.length > 1 ? `Load game (${all.length})` : 'Load game', 'saves', () => this.go('saves'));
    add('New game', 'new', () => { this.saveName = ''; this.go('setup'); }, !playable);
    add('Options', 'options', () => this.go('options'));
    add('How to play', 'help', () => this.go('help'));
    add('Test tour', 'tour', () => this.hooks.tour());
    // Only the desktop app can close itself. A browser tab is closed by its owner.
    if (navigator.userAgent.includes('Electron')) add('Quit', 'quit', () => window.close());
    const version = el('p', 'version', `Version ${__VERSION__}`);
    if (!latest) return [row, version];
    const recovery = latest.status === 'backup-only' ? ' (will recover from backup)' : latest.status === 'corrupt' ? ' (corrupted — open Load game)' : '';
    const corners = latest.total > 0 ? `, ${latest.corners} of ${latest.total} corners` : '';
    return [row, el('p', 'saved', `Latest save: ${latest.name} — day ${latest.day}, ${money(latest.cash)} cash, ${money(latest.bank)} banked${corners}${recovery}.`), version];
  }

  private savesView() {
    const all = this.hooks.saves();
    const list = el('div', 'saves-list');
    if (!all.length) {
      list.append(el('p', '', 'No saved games yet. Start a new game or import a save file.'));
    }
    for (const s of all) {
      const card = el('div', `save-card${s.status === 'corrupt' ? ' corrupt' : ''}`);
      const head = el('div', 'save-head');
      if (this.renamingId === s.id) {
        const input = el('input');
        input.type = 'text'; input.maxLength = 40; input.value = s.name; input.className = 'save-rename-input';
        const saveBtn = button('Save', 'go', `rn-ok-${s.id}`, () => {
          if (this.hooks.renameSave(s.id, input.value)) { this.renamingId = null; this.savesMsg = 'Renamed.'; this.savesMsgBad = false; }
          this.draw();
        });
        const cancelBtn = button('Cancel', 'plainbtn', `rn-no-${s.id}`, () => { this.renamingId = null; this.draw(); });
        input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); saveBtn.click(); } };
        const form = el('div', 'save-name-row', input, saveBtn, cancelBtn);
        head.append(form);
        queueMicrotask(() => { input.focus(); input.select(); });
      } else {
        const titleBox = el('div', 'save-title', el('b', '', s.name));
        if (s.status === 'backup-only') titleBox.append(el('span', 'save-badge warn', 'Backup recovery'));
        else if (s.status === 'corrupt') titleBox.append(el('span', 'save-badge bad', 'Corrupted'));
        head.append(titleBox, el('small', 'save-time', formatSavedAt(s.updatedAt)));
      }
      const corners = s.total > 0 ? ` · ${s.corners}/${s.total} corners` : '';
      const mode = s.scenario ? `${s.scenario} · ` : '';
      const info = el('p', 'save-meta', `${mode}Day ${s.day} · ${money(s.cash)} cash · ${money(s.bank)} banked${corners}`);

      const acts = el('div', 'save-acts');
      const loadBtn = button(s.status === 'backup-only' ? 'Recover backup' : 'Load', 'go', `load-${s.id}`, () => {
        const r = this.hooks.load(s.id, s.status === 'backup-only');
        if (!r.ok) { this.savesMsg = r.error ?? 'Could not load this save.'; this.savesMsgBad = true; this.draw(); }
      });
      loadBtn.disabled = s.status === 'corrupt';
      if (s === all[0] && s.status !== 'corrupt') loadBtn.dataset.first = '';
      acts.append(loadBtn);

      if (s.status === 'ok' && s.hasBackup) {
        acts.append(button('Load backup', 'plainbtn', `bak-${s.id}`, () => {
          const r = this.hooks.load(s.id, true);
          if (!r.ok) { this.savesMsg = r.error ?? 'Backup unavailable.'; this.savesMsgBad = true; this.draw(); }
        }));
      }
      if (this.renamingId !== s.id) {
        acts.append(button('Rename', 'plainbtn', `rn-${s.id}`, () => { this.renamingId = s.id; this.confirmDeleteId = null; this.draw(); }));
      }
      if (s.status !== 'corrupt') {
        acts.append(button('Export', 'plainbtn', `exp-${s.id}`, () => {
          const raw = this.hooks.exportSave(s.id);
          if (!raw) { this.savesMsg = 'Could not export save.'; this.savesMsgBad = true; this.draw(); return; }
          const blob = new Blob([raw], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${s.name.replace(/[^a-zA-Z0-9._-]+/g, '_') || 'justle-save'}.justle.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          this.savesMsg = `Exported "${s.name}".`; this.savesMsgBad = false; this.draw();
        }));
      }
      if (this.confirmDeleteId === s.id) {
        const yes = button('Confirm delete', 'plainbtn danger', `del-yes-${s.id}`, () => {
          this.hooks.deleteSave(s.id);
          this.confirmDeleteId = null;
          this.savesMsg = `Deleted "${s.name}".`; this.savesMsgBad = false;
          this.draw();
        });
        const no = button('Keep', 'plainbtn', `del-no-${s.id}`, () => { this.confirmDeleteId = null; this.draw(); });
        acts.append(yes, no);
      } else {
        acts.append(button('Delete', 'plainbtn', `del-${s.id}`, () => { this.confirmDeleteId = s.id; this.renamingId = null; this.draw(); }));
      }
      card.append(head, info, acts);
      list.append(card);
    }

    const fileInput = el('input');
    fileInput.type = 'file'; fileInput.accept = '.json,application/json'; fileInput.hidden = true;
    fileInput.onchange = () => {
      const f = fileInput.files?.[0]; if (!f) return;
      f.text().then(text => {
        const res = this.hooks.importSave(text);
        if (res.ok) { this.savesMsg = 'Imported save into a new slot.'; this.savesMsgBad = false; }
        else { this.savesMsg = res.error ?? 'Import failed.'; this.savesMsgBad = true; }
        this.draw();
      });
    };
    const importBtn = button('Import save', 'plainbtn', 'import-save', () => fileInput.click());
    const backBtn = button('Back', 'plainbtn', 'back', () => this.go('title'));
    if (!all.length) backBtn.dataset.first = '';
    const notice = this.savesMsg ? [el('p', this.savesMsgBad ? 'warn' : 'save-ok', this.savesMsg)] : [];
    return this.sheet('Saved games', ...notice, list, fileInput, el('footer', '', backBtn, importBtn));
  }

  private sheet(title: string, ...kids: Child[]) { return el('section', 'sheet', el('h2', 'ui-title', title), ...kids); }
  private field<T>(key: string, title: string, choices: Choice<T>[], now: T, pick: (v: T) => void) {
    const row = el('div', 'choices'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', title);
    choices.forEach((c, i) => {
      const b = button('', '', `${key}${i}`, () => { pick(c.value); this.draw(); }); b.append(el('b', '', c.name), el('small', '', c.note));
      b.setAttribute('aria-pressed', String(c.value === now)); row.append(b);
    });
    return el('div', 'field', el('h3', '', title), row);
  }

  /** A scenario sets your money, so there is nothing to choose about it. */
  private steps() { return this.scenario ? STEPS.filter(s => s !== 'Money') : STEPS; }
  private chosenVariant() {
    const s = offered(this.scenario);
    if (!s) return undefined;
    return s.entry.variants.length > 1
      ? (s.entry.variants.find(v => v.length === this.length) ?? s.entry.variants[0])
      : s.entry.variants[0];
  }
  private gameStep() {
    const s = offered(this.scenario), v = this.chosenVariant();
    const lengths = s && s.entry.variants.length > 1
      ? [this.field('length', 'How long a game', s.entry.variants.map(q => ({
          value: (q.length ?? 'quick') as Length,
          name: `${LENGTHS[q.length ?? 'quick'].name}: ${q.title}`,
          note: goalLine(s.id, q.length ?? 'quick'),
        })), this.length, val => { this.length = val; })]
      : [];
    return el('div', '', this.field('game', 'What kind of game', GAMES, this.scenario, val => {
      this.scenario = val;
      const picked = offered(val);
      this.options.rivals = picked?.rivals ?? DEFAULTS.rivals;
      if (picked && picked.entry.variants.length > 1 && !picked.entry.variants.some(q => q.length === this.length)) {
        this.length = picked.entry.variants[0].length ?? 'quick';
      }
    }), ...(s && v ? [...lengths, el('div', 'field', el('p', '', v.blurb), el('p', '', v.brief), el('h3', '', 'You start with'), el('p', '', v.kit))] : [el('div', 'field', el('p', '', 'The whole city from the first day, with your own money and rules.'))]));
  }

  private setup() {
    const o = this.options, steps = this.steps(), list = el('ol', 'steps', ...steps.map((s, i) => { const li = el('li', '', `${i + 1}. ${s}`); if (i === this.step) li.setAttribute('aria-current', 'step'); return li; }));
    const body = { Game: () => this.gameStep(), City: () => this.cityStep(), You: () => this.youStep(), Money: () => el('div', '', this.field('cash', 'Cash in your pocket', CASH, o.cash, v => { o.cash = v; }), this.field('bank', 'Money in the bank', BANK, o.bank, v => { o.bank = v; })),
      Challenge: () => el('div', '', this.field('rivals', 'Rival gangs', RIVAL, o.rivals, v => { o.rivals = v; }), this.field('law', 'Police', LAW, o.police, v => { o.police = v; }), this.field('detectives', 'City detectives', DETECTIVES, o.detectives ?? 1, v => { o.detectives = v; }), this.field('arrest', 'If the police catch you', (Object.keys(ARRESTS) as ArrestLevel[]).map(value => ({ value, name: ARRESTS[value].name, note: ARRESTS[value].note })), o.arrest, v => { o.arrest = v; }), this.field('day', 'Length of a day', DAY, o.day, v => { o.day = v; }),
        this.field('win', 'Turf needed to win', WIN.map(w => ({ ...w, note: `${cornersToWin(turf(this.preview().city), w.value)} corners` })), o.win, v => { o.win = v; })),
      Start: () => this.review() }[steps[this.step]]();
    const last = this.step === steps.length - 1, back = button('Back', 'plainbtn', 'back', () => (this.step ? this.go('setup', this.step - 1) : this.go('title')));
    const next = button(this.busy ? 'Building the city' : last ? 'Start game' : 'Next', 'go', 'next', () => (last ? this.begin() : this.go('setup', this.step + 1)));
    next.dataset.first = ''; next.disabled = this.busy;
    return this.sheet('New game', list, body, el('footer', '', back, next));
  }

  private preview() {
    const o = this.options, of = `${this.seed}/${o.size}/${o.map}/${o.city}/${o.from}`;
    if (this.city?.of !== of) { const city = generateCity(hashSeed(this.seed.trim() || 'justle'), o.size, o.map, true, true, o.city, o.from, true, true, true); nameShops(city); this.city = { of, city, map: new CityMap(city) }; }
    return this.city;
  }
  private cityStep() {
    const input = el('input'); input.id = 'seed'; input.maxLength = 24; input.autocomplete = 'off'; input.spellcheck = false; input.value = this.seed; input.dataset.key = 'seed'; input.setAttribute('aria-label', 'City seed');
    const figure = el('figure'), paint = () => {
      const { city, map } = this.preview(), cv = el('canvas'), side = Math.max(map.base.width, map.base.height);
      cv.width = cv.height = side;
      const g = cv.getContext('2d')!, dx = (side - map.base.width) / 2, dy = (side - map.base.height) / 2, home = city.lots[city.home], p = lotPoint(home, 3), [x, y] = map.px(p.x, p.z);
      g.fillStyle = '#0c2f4d'; g.fillRect(0, 0, side, side); g.drawImage(map.base, dx, dy); mark(g, 'yours', x + dx, y + dy, side / 45);
      figure.replaceChildren(cv, el('figcaption', '', `${turf(city)} corners, ${city.lots.filter(l => l.biz && l.biz !== 'home').length} businesses. The square is your place.`));
    };
    // The map redraws on leaving the box, not on every letter, so typing keeps the cursor.
    input.onchange = () => { this.seed = input.value.trim() || randomSeed(); input.value = this.seed; paint(); };
    paint();
    const reroll = button('New seed', 'plainbtn', 'reroll', () => { this.seed = randomSeed(); this.draw(); });
    return el('div', 'split', el('div', '', this.field('map', 'Map', MAP, this.options.map, v => { this.options.map = v; }), this.field('size', 'City size', SIZES, this.options.size, v => { this.options.size = v; }), this.field('type', 'Kind of city', TYPE, this.options.city, v => { this.options.city = v; }),
      el('div', 'field', el('h3', '', 'City seed'), el('div', 'seedrow', input, reroll), el('p', '', 'The same map, size, kind of city, home and seed always build the same city.'))), figure);
  }

  private youStep() {
    const o = this.options;
    return el('div', '', this.field('from', 'Where you grew up', FROM, o.from, v => { o.from = v; }), this.field('past', 'Who you were', PAST, o.past, v => { o.past = v; }),
      button('Surprise me', 'plainbtn', 'surprise', () => { this.seed = randomSeed(); o.city = pick(CITY_KEYS); o.from = pick(FROM).value; o.past = pick(PAST_KEYS); this.draw(); }));
  }

  private review() {
    const o = this.options, name = <T>(c: Choice<T>[], v: T) => c.find(x => x.value === v)!.name, list = el('dl', 'summary'), corners = turf(this.preview().city);
    const s = offered(this.scenario), v = this.chosenVariant();
    const gameLabel = s && v ? (s.entry.variants.length > 1 ? `${s.name}, ${LENGTHS[v.length ?? this.length].name.toLowerCase()}: ${v.title}` : v.title) : name(GAMES, this.scenario);
    const cashVal = v ? v.start.cash : o.cash;
    const bankVal = v ? (v.start.bank ?? 0) : o.bank;
    for (const [k, val] of [['Game', gameLabel], ['City', `${name(TYPE, o.city)}, ${name(MAP, o.map)}, ${name(SIZES, o.size).toLowerCase()}, seed ${this.seed}`], ['You', `${name(PAST, o.past)}, from ${name(FROM, o.from).toLowerCase()}`], ['Cash', s ? money(cashVal) : name(CASH, o.cash)], ['Bank', s ? (bankVal ? money(bankVal) : name(BANK, 0)) : name(BANK, o.bank)], ['Rival gangs', name(RIVAL, o.rivals)], ['Police', name(LAW, o.police)], ['Day', name(DAY, o.day)],
      s && v ? ['Goal', goalLine(v.id)] : ['To win', `Hold ${cornersToWin(corners, o.win)} of ${corners} corners`]]) list.append(el('dt', '', k), el('dd', '', val));
    const defaultName = s && v ? `${v.title} · ${this.seed}` : `Open city · ${this.seed}`;
    const nameInput = el('input');
    nameInput.id = 'saveName'; nameInput.type = 'text'; nameInput.maxLength = 40; nameInput.autocomplete = 'off';
    nameInput.placeholder = defaultName; nameInput.value = this.saveName; nameInput.dataset.key = 'saveName';
    nameInput.oninput = () => { this.saveName = nameInput.value; };
    const nameField = this.forTour ? [] : [el('div', 'field save-name-field', el('h3', '', 'Save name'), nameInput, el('p', '', 'Saved in its own slot — your other saved games are not touched.'))];
    return el('div', '', list, ...nameField, ...(this.forTour ? [el('p', 'warn', 'A test tour game. Your saved games are not touched.')] : []));
  }
  private begin() {
    this.busy = true; this.draw();
    // A moment for the button to say so before the city is built.
    const s = offered(this.scenario), v = this.chosenVariant(), options = { ...this.options, ...(v && { cash: v.start.cash, bank: v.start.bank ?? 0 }) };
    const startId = s && v && s.entry.variants.length === 1 ? v.id : this.scenario;
    const startLen = (v?.length ?? this.length) as Length;
    const fallbackName = s && v ? `${v.title} · ${this.seed.trim() || 'justle'}` : `Open city · ${this.seed.trim() || 'justle'}`;
    const chosenName = this.saveName.trim() || fallbackName;
    setTimeout(() => { this.hooks.start(this.seed.trim() || 'justle', options, this.forTour, startId, startLen, chosenName); this.busy = false; }, 30);
  }

  private back() { const b = button('Back', 'go', 'back', () => this.go('title')); b.dataset.first = ''; return el('footer', '', b); }
  private settings() {
    return this.sheet('Options', el('div', 'field'),
      this.field('lines', 'Picture', LINES.map(n => ({ value: n, name: `${n} lines`, note: n === 540 ? 'The usual picture' : n < 540 ? 'Chunkier and faster' : 'Sharper' })), this.hooks.lines(), v => this.hooks.setLines(v)),
      this.field('sound', 'Sound', [{ value: true, name: 'On', note: 'Effects and radio' }, { value: false, name: 'Off', note: 'Silent' }], this.hooks.sound(), v => this.hooks.setSound(v)),
      this.back());
  }
  private help() {
    return this.sheet('How to play', el('p', '', 'Grow, make and sell. Win people over, take corners, and keep the police and four rival gangs off your back. The goal on screen shows what to do next.'),
      el('ul', 'keys', ...KEYS.map(([k, t]) => el('li', '', el('kbd', '', k), t))), this.back());
  }
}
