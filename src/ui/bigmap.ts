/** The map across the whole screen: drag to move, scroll to zoom, click for a marker, right-click to save a pin. Given a round, clicks plan it instead. */
import { customName } from '../sim/names';
import { directory } from '../world/tenants';
import { lotOf, lotPoint, onLot, type BizKind, type Lot } from '../world/city';
import { addressOf } from '../world/address';
import { BIZ, GANGS, ITEMS, type Gang, type Item } from '../sim/data';
import { carLotsOf, onCarLot } from '../world/carlots';
import { knownCrew, knownGang, knowsHeat, knowsMarket, knowsWealth, seenHolder } from '../sim/unlocks';
import { hoursText, openAt } from '../sim/burglary';
import { money, type Faction } from '../sim/sim';
import { badge, mark, swatch, type CityMap, type Layer, type Mark, type Place } from './map';
import { CREW_TURF, TONES, sideTone, type Tone } from './tone';
import { crewAt, crewName } from '../sim/rivals';
import { tillOf } from '../sim/fronts';
import type { Game } from '../game/game';
import { taxiSide } from './taxi';
import { wholesaleSide } from './wholesale';
import { shutTo } from '../sim/wholesale';

export const MAX_PINS = 20;
const wealth = (w: number) => (w > 1.2 ? 'rich' : w > 0.95 ? 'comfortable' : w > 0.75 ? 'getting by' : 'struggling');
type Pin = { x: number; z: number; label: string };
type Spot = { x: number; z: number };

/** Saves a pin, or says why not. */
export function addPin(game: Game, p: Pin) {
  const pins = (game.sim.state.pins ??= []);
  if (pins.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 3)) return false;
  if (pins.length >= MAX_PINS) pins.shift();
  pins.push({ x: p.x, z: p.z, label: p.label }); return true;
}

/** A delivery round being planned on the map. */
export interface Round {
  /** In order. `picked` is the one whose orders are open. */ stops(): (Spot & { name: string; off: boolean; picked: boolean })[];
  /** The way the van goes, all the way round. */ line(): [number, number][];
  /** Places that are not buildings and are not on the round yet. */ spots(): (Spot & { name: string; add(): void })[];
  /** Whether a van can call at this building. */ can(lot: Lot): boolean;
  /** A building was clicked, or a spot where there is nothing. */ add(lot: Lot | undefined): void;
  /** A numbered stop was clicked. */ open(i: number): void;
  /** What the pointer says over a building that will do. Left out, it talks about a van's stops. */ hint?: string;
}
type Flag = { text: string; tone?: Tone };
/** The card by the pointer. `district` is the area it is in, shown under its own heading. */
type Card = { icon?: Place; title: string; type: string; flags: Flag[]; facts: [string, string][]; hint?: string; district?: number };

const LAYERS: [Layer, string, (Mark | Faction)[]][] = [
  ['yours', 'Your places', ['yours']], ['rivals', 'Rivals', ['rival', 'lair', 'crew', 'goon']], ['people', 'People you know', ['known', 'shut']],
  ['jobs', 'Jobs, pickups', ['job', 'envelope']], ['police', 'Police', ['cop']], ['turf', 'Turf', [0]], ['names', 'Names', []],
];
const el = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', ...kids: (Node | string)[]) => { const e = document.createElement(t); e.className = c; e.append(...kids); return e; };
const press = (label: string | Node, run: () => void, c = '') => { const b = el('button', c, label); b.type = 'button'; b.onclick = run; return b; };

export class BigMap {
  readonly el = el('div', 'bigmap');
  private view = el('div', 'view'); private cv = el('canvas'); private side = el('aside'); private tip = el('div', 'tip');
  /** Screen pixels to a base-map pixel, and the base-map point in the middle. */
  private zoom = 0; private cx = 0; private cy = 0; private w = 0; private h = 0;
  private said = ''; /** What has been typed in the shop search. */ private query = ''; private hide = new Set<Layer>(); private only = new Set<Place>(); private districtsOpen = false;
  private mouse: { x: number; y: number } | null = null; private drag: { x: number; y: number; moved: boolean } | null = null;
  /** Set before each refresh when this map is for planning. */
  round: Round | null = null;
  private stops: ReturnType<Round['stops']> = []; private line: [number, number][] = []; private spots: ReturnType<Round['spots']> = []; private filters = false;
  private running = false; private held = new Set<string>(); private last = 0;

  constructor(private g: Game, private map: CityMap, private planning = false, how = 'Click a building to add a stop · Click a number for its orders · Drag to move · Scroll to zoom') {
    this.cv.setAttribute('aria-label', `City map. Drag to move, scroll to zoom, ${planning ? 'click a building to add a stop' : 'click to set a marker'}, right-click to save a pin.`);
    this.tip.hidden = true;
    const tools = el('div', 'tools', press('+', () => this.zoomBy(1.4)), press('−', () => this.zoomBy(1 / 1.4)), press('Whole city', () => this.whole()), press('Find me', () => this.findMe()));
    if (planning) {
      this.el.classList.add('plan'); this.side.hidden = true;
      const b = press('Filters', () => { this.filters = !this.filters; this.side.hidden = !this.filters; b.setAttribute('aria-pressed', String(this.filters)); }); b.setAttribute('aria-pressed', 'false'); tools.append(b);
    }
    this.view.append(this.cv, tools, el('div', 'how', planning ? how : 'Drag to move · Scroll to zoom · Click for a marker · Right-click for a pin'), this.tip);
    this.el.append(this.view, this.side);
    this.cv.onpointerdown = e => { if (e.button !== 0) return; this.cv.setPointerCapture(e.pointerId); this.drag = { x: e.clientX, y: e.clientY, moved: false }; };
    this.cv.onpointermove = e => {
      const d = this.drag; this.mouse = this.local(e);
      if (!d) return;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
      this.cx -= (e.clientX - d.x) / this.zoom; this.cy -= (e.clientY - d.y) / this.zoom; d.x = e.clientX; d.y = e.clientY; d.moved = true; this.clamp();
    };
    this.cv.onpointerup = e => { const d = this.drag; this.drag = null; if (e.button === 0 && d && !d.moved) this.click(this.local(e)); };
    this.cv.onpointercancel = () => { this.drag = null; };
    this.cv.onpointerleave = () => { this.mouse = null; };
    this.cv.oncontextmenu = e => { e.preventDefault(); this.pinAt(this.local(e)); };
    this.cv.onwheel = e => { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), this.local(e)); };
  }

  // ---------- where you are looking ----------
  private local(e: MouseEvent) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private base(p: { x: number; y: number }) { return { x: this.cx + (p.x - this.w / 2) / this.zoom, y: this.cy + (p.y - this.h / 2) / this.zoom }; }
  private screen(x: number, z: number): [number, number] { const [a, b] = this.map.px(x, z); return [(a - this.cx) * this.zoom + this.w / 2, (b - this.cy) * this.zoom + this.h / 2]; }
  private get fit() { return Math.min(this.w / this.map.base.width, this.h / this.map.base.height) || 1; }
  private clamp() {
    this.zoom = Math.max(this.fit, Math.min(Math.max(6, this.fit * 4), this.zoom));
    const keep = (c: number, view: number, size: number) => { const half = view / 2 / this.zoom; return half * 2 >= size ? size / 2 : Math.max(half, Math.min(size - half, c)); };
    this.cx = keep(this.cx, this.w, this.map.base.width); this.cy = keep(this.cy, this.h, this.map.base.height);
  }
  private zoomBy(k: number, at = { x: this.w / 2, y: this.h / 2 }) {
    const was = this.base(at); this.zoom = Math.max(this.fit, Math.min(Math.max(6, this.fit * 4), this.zoom * k));
    this.cx = was.x - (at.x - this.w / 2) / this.zoom; this.cy = was.y - (at.y - this.h / 2) / this.zoom; this.clamp();
  }
  private whole() { this.zoom = this.fit; this.cx = this.map.base.width / 2; this.cy = this.map.base.height / 2; this.clamp(); }
  private findMe() { [this.cx, this.cy] = this.map.px(this.g.player.x, this.g.player.z); this.zoom = Math.max(this.zoom, this.fit * 2.2); this.clamp(); }

  // ---------- markers and pins ----------
  private pinUnder(p: { x: number; y: number }) { return (this.g.sim.state.pins ?? []).find(q => { const [x, y] = this.screen(q.x, q.z); return Math.abs(p.x - x) < 11 && p.y > y - 26 && p.y < y + 7; }); }
  private at(p: { x: number; y: number }): Pin {
    const pin = this.pinUnder(p); if (pin) return { ...pin };
    const b = this.base(p); return this.map.pick(b.x, b.y);
  }
  private near<T extends Spot>(list: T[], p: { x: number; y: number }) { for (let i = list.length - 1; i >= 0; i--) { const [x, y] = this.screen(list[i].x, list[i].z); if (Math.hypot(p.x - x, p.y - y) < 14) return i; } return -1; }
  private world(p: { x: number; y: number }): Spot { const b = this.base(p); return this.map.world(b.x, b.y); }
  private plan(p: { x: number; y: number }, r: Round) {
    const i = this.near(this.stops, p); if (i >= 0) { r.open(i); return; }
    const s = this.near(this.spots, p); if (s >= 0) { this.spots[s].add(); return; }
    const { x, z } = this.world(p); r.add(this.g.city.lots.find(o => onLot(o, x, z) && r.can(o)));
  }
  private click(p: { x: number; y: number }) {
    if (this.round) { this.plan(p, this.round); return; }
    const w = this.g.waypoint;
    if (w) { const [x, y] = this.screen(w.x, w.z); if (Math.hypot(p.x - x, p.y - y) < 12) { this.g.waypoint = null; this.refresh(); return; } }
    this.g.waypoint = this.at(p); this.refresh();
  }
  private pinAt(p: { x: number; y: number }) {
    const pin = this.pinUnder(p), pins = this.g.sim.state.pins;
    if (pin && pins) pins.splice(pins.indexOf(pin), 1); else addPin(this.g, this.at(p));
    this.refresh();
  }

  // ---------- the column beside it ----------
  /** Redraws the column, and starts the map moving again if the screen has just been opened. */
  refresh() {
    const { sim } = this.g, w = this.g.waypoint, pins = sim.state.pins ?? [], old = this.side.scrollTop;
    const head = (t: string, n = '') => el('h3', '', t, el('span', '', n));
    const icons = (items: (Mark | Faction)[]) => el('span', 'icons', ...items.map(k => swatch(k)));
    if (this.round) { this.stops = this.round.stops(); this.line = this.round.line(); this.spots = this.round.spots(); }
    const going: Node[] = w ? [el('p', '', `Going to ${w.label}`), el('div', 'pair', press('Clear', () => { this.g.waypoint = null; this.refresh(); }), press('Save as pin', () => { addPin(this.g, w); this.refresh(); }))] : [el('p', '', 'Click anywhere to set a marker.')];
    const saved: Node[] = pins.map((q, i) => el('div', 'pinrow',
      press(el('span', '', q.label), () => { this.g.waypoint = { ...q }; [this.cx, this.cy] = this.map.px(q.x, q.z); this.clamp(); this.refresh(); }, 'go'),
      press('×', () => { pins.splice(i, 1); this.refresh(); }, 'drop')));
    if (!pins.length) saved.push(el('p', '', 'Right-click the map to save a place.'));
    const layers = LAYERS.map(([k, name, marks]) => { const b = press(name, () => { if (!this.hide.delete(k)) this.hide.add(k); this.refresh(); }, 'chip'); b.prepend(icons(marks)); b.setAttribute('aria-pressed', String(!this.hide.has(k))); return b; });
    const kinds = new Map<Place, number>(); for (const l of this.g.city.lots) { const k = l.civic ?? l.biz; if (k) kinds.set(k, (kinds.get(k) ?? 0) + 1); }
    const name = (k: Place) => (k === 'police' ? 'Police station' : k === 'clinic' ? 'Clinic' : k === 'home' ? 'Home' : BIZ[k as BizKind].label);
    // Found by the shop's name or by something it sells.
    const words = (k: Place) => [name(k), ...(k === 'police' || k === 'clinic' || k === 'home' ? [] : BIZ[k as BizKind].sells.map(i => ITEMS[i].name))].join(' ').toLowerCase();
    const shops = [...kinds].sort(([a], [b]) => name(a).localeCompare(name(b))).map(([k, n]) => {
      const c = document.createElement('canvas'), art = badge(k, 20); c.width = c.height = art.width; c.getContext('2d')!.drawImage(art, 0, 0);
      const b = press(name(k), () => { if (!this.only.delete(k)) this.only.add(k); this.refresh(); }, 'chip shop'); b.prepend(c); b.append(el('small', '', String(n))); b.setAttribute('aria-pressed', String(this.only.has(k))); b.dataset.words = words(k); return b;
    });
    const sift = () => { for (const b of shops) b.hidden = !b.dataset.words!.includes(this.query.trim().toLowerCase()); };
    const search = el('input', 'shopsearch'); search.type = 'text'; search.placeholder = 'Search soil, SIM cards...'; search.value = this.query; search.setAttribute('aria-label', 'Search shops by name or goods'); search.oninput = () => { this.query = search.value; sift(); }; sift();
    const crewCorners = this.g.city.corners.filter(c => {
      if (seenHolder(sim, c.id) >= 0) return false;
      const crew = crewAt(sim, c.id);
      return !!crew && knownCrew(sim, crew.corner);
    }).length;
    const sides = [
      ...([0, ...GANGS.filter(f => knownGang(sim, f))] as Faction[]).map(f => el('div', 'sideline', swatch(f), el('span', '', sim.factionName(f)), el('b', '', String(sim.corners(f))))),
      ...(crewCorners > 0 ? [el('div', 'sideline', swatch(CREW_TURF), el('span', '', 'Corner crews'), el('b', '', String(crewCorners)))] : []),
    ];
    const key = el('div', 'keyline', swatch('goal'), 'Marker', swatch('car'), 'Your car', swatch('raid'), 'Raid');
    const districts = el('details', '', el('summary', '', 'Districts'), ...this.g.city.districts.map(d => el('p', '', this.district(d.id))));
    districts.open = this.districtsOpen; districts.ontoggle = () => { this.districtsOpen = districts.open; };
    const find = [head('Find a shop'), search, ...(this.only.size ? [press('Show all shops', () => { this.only.clear(); this.refresh(); }, 'all')] : []), ...shops];
    // What can be called for or found from here: a taxi, the wholesalers.
    const calls: Node[] = [taxiSide(this.g), wholesaleSide(this.g)].flatMap(x => (x ? [head(x.head), ...x.notes.map(n => el('p', '', n)), ...x.acts.map(a => { const b = press(a.label, () => { const r = a.run(); this.said = typeof r === 'string' ? r : r ? r.text : ''; this.refresh(); }, 'all'); b.disabled = !!a.off; if (a.note) b.append(el('small', '', ` · ${a.note}`)); return b; })] : []));
    if (this.said) calls.push(el('p', 'said', this.said));
    this.side.replaceChildren(...(this.planning ? [...find, head('Show'), ...layers] : [
      head('Marker'), ...going,
      ...calls,
      head('Pins', pins.length ? String(pins.length) : ''), ...saved,
      head('Show'), ...layers, key,
      ...find,
      head('Turf'), ...sides, districts]));
    this.side.scrollTop = old;
    // A redraw of the screen around the map takes it out and puts it back, which loses the column's place.
    queueMicrotask(() => { this.side.scrollTop = old; });
    if (!this.running) { this.running = true; requestAnimationFrame(this.start); }
  }
  private knowsHeat(id: number) { return knowsHeat(this.g.sim, id, this.g.corner().district); }
  private knowsWealth(id: number) { return knowsWealth(this.g.sim, id, this.g.corner().district); }
  private district(id: number) {
    const { sim } = this.g, m = sim.state.market[id], top = (Object.keys(m) as Item[]).sort((a, b) => m[b]! - m[a]!)[0];
    const moneyText = this.knowsWealth(id) ? wealth(sim.state.wealth[id]) : 'unknown wealth';
    const bestText = knowsMarket(sim, id) ? `${ITEMS[top].name.toLowerCase()} at ${money(ITEMS[top].price * m[top]!)}` : 'unknown';
    return `${this.g.city.districts[id].name}: ${moneyText}, heat ${this.knowsHeat(id) ? Math.round(sim.state.heat[id]) : 'unknown'}. Best price: ${bestText}`;
  }

  // ---------- drawing ----------
  private keys = (e: KeyboardEvent) => {
    const k = e.code, moves = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
    if (!this.el.isConnected || (e.target instanceof HTMLInputElement && e.type === 'keydown')) return;
    if (e.type === 'keyup') { this.held.delete(k); return; }
    if (moves.includes(k)) { this.held.add(k); e.preventDefault(); }
    else if (k === 'Equal' || k === 'NumpadAdd') this.zoomBy(1.3); else if (k === 'Minus' || k === 'NumpadSubtract') this.zoomBy(1 / 1.3);
    else if (k === 'Digit0') this.whole(); else if (k === 'KeyC') this.findMe();
  };
  /** The first frame after opening: centred on you, at the zoom you last used. */
  private start = (now: number) => {
    if (!this.el.isConnected) { this.running = false; return; }
    this.size(); addEventListener('keydown', this.keys); addEventListener('keyup', this.keys); this.last = now; this.drag = null; this.mouse = null;
    if (this.round) this.frameRound();
    else if (!this.zoom) this.whole(); else { [this.cx, this.cy] = this.map.px(this.g.player.x, this.g.player.z); this.clamp(); }
    this.frame(now);
  };
  /** A round just opened is shown all at once, streets and all. */
  private frameRound() {
    if (!this.stops.length) { this.whole(); return; }
    const at = [...this.stops.map(s => this.map.px(s.x, s.z)), ...this.line.map(([x, z]) => this.map.px(x, z))], xs = at.map(a => a[0]), ys = at.map(a => a[1]), lo = [Math.min(...xs), Math.min(...ys)], hi = [Math.max(...xs), Math.max(...ys)], room = 260;
    this.zoom = Math.min(this.fit * 3, this.w / (hi[0] - lo[0] + room), this.h / (hi[1] - lo[1] + room)); this.cx = (lo[0] + hi[0]) / 2; this.cy = (lo[1] + hi[1]) / 2; this.clamp();
  }
  private size() {
    const w = this.view.clientWidth, h = this.view.clientHeight, d = window.devicePixelRatio || 1;
    if (w === this.w && h === this.h && this.cv.width === Math.round(w * d)) return false;
    this.w = w; this.h = h; this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); return true;
  }
  private frame = (now: number) => {
    if (!this.el.isConnected) { this.running = false; this.held.clear(); removeEventListener('keydown', this.keys); removeEventListener('keyup', this.keys); return; }
    const dt = Math.min(0.05, (now - this.last) / 1000), on = (a: string, b: string) => (this.held.has(a) || this.held.has(b) ? 1 : 0); this.last = now;
    if (this.size()) this.clamp();
    const dx = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'), dy = on('ArrowDown', 'KeyS') - on('ArrowUp', 'KeyW');
    if (dx || dy) { this.cx += (dx * 700 * dt) / this.zoom; this.cy += (dy * 700 * dt) / this.zoom; this.clamp(); }
    this.draw(); this.hover(); requestAnimationFrame(this.frame);
  };
  private draw() {
    const g = this.cv.getContext('2d')!, d = window.devicePixelRatio || 1, z = this.zoom, { sim, city } = this.g;
    const world = () => g.setTransform(d * z, 0, 0, d * z, d * (this.w / 2 - this.cx * z), d * (this.h / 2 - this.cy * z)), flat = () => g.setTransform(d, 0, 0, d, 0, 0);
    flat(); g.fillStyle = '#081c2e'; g.fillRect(0, 0, this.w, this.h); g.imageSmoothingEnabled = false;
    world(); g.drawImage(this.map.base, 0, 0); if (!this.hide.has('turf')) this.map.turf(g, this.g, z);
    flat();
    const ownedUnits = new Set(sim.owned().filter(u => u.lot >= 1000).map(u => lotOf(u.lot)));
    for (const l of city.lots) {
      const kind = l.civic ?? l.biz, hasUnit = ownedUnits.has(l.id);
      if (!kind && !hasUnit) continue;
      const [x, y, room] = this.lot(l); if (x < -30 || y < -30 || x > this.w + 30 || y > this.h + 30) continue;
      const size = Math.min(29, Math.floor(room));
      if (kind) {
        const picked = this.only.has(kind), b = l.biz ? sim.bizAt(l.id) : null;
        // Too small to read, or not what you asked to see: a dot says only that something is there.
        if ((this.only.size && !picked) || (!picked && size < 11)) { g.fillStyle = this.only.size ? '#8a8a92' : '#fff'; g.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4); }
        else {
          const art = badge(kind, picked ? Math.max(20, size) : size), half = art.width / 2;
          g.drawImage(art, Math.round(x - half), Math.round(y - half));
          if (picked) { g.lineWidth = 2; g.strokeStyle = TONES.goal; g.strokeRect(Math.round(x - half) - 2, Math.round(y - half) - 2, art.width + 4, art.width + 4); }
        }
        const o = Math.max(6, Math.min(14, size / 2));
        if (b) {
          const known = b.owner >= 0 && sim.state.people[b.owner]?.met;
          const theirs = b.faction > 0 && knownGang(sim, b.faction as Gang);
          if (b.faction === 0 ? !this.hide.has('yours') : theirs && !this.hide.has('rivals')) mark(g, b.faction ? 'rival' : 'yours', x + o, y - o, 5, TONES[sideTone(b.faction)]);
          else if (b.faction < 0 && known && !this.hide.has('people')) mark(g, b.status === 'shut' ? 'shut' : 'known', x + o, y - o, 3.5);
        }
        if (hasUnit && b?.faction !== 0 && !this.hide.has('yours')) mark(g, 'yours', x - o, y - o, 5, TONES.you);
      } else if (hasUnit && !this.hide.has('yours')) {
        mark(g, 'yours', x, y, 5, TONES.you);
      }
    }
    // Car lots: show a distinct dealership marker on the map so players can find used/mid/luxury lots easily.
    if (!this.only.size) {
      for (const cl of carLotsOf(city)) {
        const [x, y] = this.screen((cl.x0 + cl.x1) / 2, (cl.z0 + cl.z1) / 2);
        if (x < -30 || y < -30 || x > this.w + 30 || y > this.h + 30) continue;
        mark(g, 'car', x, y, 6.5, TONES.bank);
      }
    }
    if (!this.hide.has('names')) this.names(g);
    // The wholesalers, once there is a way in.
    if (!shutTo(sim)) for (const place of sim.state.x.wholesale.rooms) {
      if (place < 0) continue;
      const [x, y] = this.lot(city.lots[lotOf(place)]);
      g.fillStyle = TONES.bank; g.fillRect(x - 9, y - 24, 18, 16); g.fillStyle = '#000'; g.font = '16px "Jersey 10", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('W', x, y - 16);
    }
    world(); this.map.marks(g, this.g, z, this.hide, false);
    flat();
    if (this.round) this.drawRound(g);
    // You, on top of everything, pointing the way you face.
    const p = this.g.player, [x, y] = this.screen(p.x, p.z);
    g.save(); g.translate(x, y); g.rotate(-p.yaw); g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.lineWidth = 4; g.strokeStyle = '#000'; g.lineJoin = 'round'; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore();
  }
  /** The way round, the places it could also call, and the stops by number. */
  private drawRound(g: CanvasRenderingContext2D) {
    g.lineJoin = g.lineCap = 'round';
    if (this.line.length) for (const [color, w] of [['#000', 9], [TONES.goal, 5]] as const) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); this.line.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](...this.screen(x, z))); g.stroke(); }
    g.font = '22px "Jersey 10", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const disc = (x: number, y: number, r: number, fill: string, edge: string) => { g.fillStyle = fill; g.strokeStyle = edge; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); };
    for (const s of this.spots) { const [x, y] = this.screen(s.x, s.z); disc(x, y, 11, '#000', TONES.goal); g.fillStyle = TONES.goal; g.fillText('+', x, y + 1); g.lineWidth = 4; g.strokeStyle = '#000'; g.strokeText(s.name, x, y + 22); g.fillStyle = '#fff'; g.fillText(s.name, x, y + 22); }
    this.stops.forEach((s, i) => { const [x, y] = this.screen(s.x, s.z); disc(x, y, s.picked ? 15 : 12, s.off ? '#777' : TONES.goal, s.picked ? '#fff' : '#000'); g.fillStyle = '#000'; g.fillText(String(i + 1), x, y + 1); });
  }
  /** Where a building is on screen, and how big a picture fits on it. */
  private lot(l: Lot): [number, number, number] {
    const [x, y] = this.screen((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2);
    return [x, y, Math.min(l.x1 - l.x0, l.z1 - l.z0) * this.map.k * this.zoom * 0.95];
  }
  /** District names from far off, landmarks closer in, shop names closer still. A name that would cover another is left out. */
  private names(g: CanvasRenderingContext2D) {
    const taken: [number, number, number, number][] = [], near = this.zoom / this.fit;
    const write = (text: string, x: number, y: number, size: number, alpha = 1) => {
      g.font = `${size}px "Jersey 10", Arial`; const w = g.measureText(text).width / 2 + 3, box: [number, number, number, number] = [x - w, y - size / 2, x + w, y + size / 2];
      if (box[2] < 0 || box[0] > this.w || box[3] < 0 || box[1] > this.h || taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) return;
      taken.push(box); g.globalAlpha = alpha; g.lineWidth = 4; g.strokeStyle = '#000'; g.lineJoin = 'round'; g.strokeText(text, x, y); g.fillStyle = '#fff'; g.fillText(text, x, y); g.globalAlpha = 1;
    };
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (near < 3) for (const d of this.g.city.districts) write(d.name, ...this.screen(d.x, d.z), 34, 0.9);
    if (near > 1.5) {
      for (const m of this.g.city.landmarks) write(m.name, ...this.screen(m.x, m.z), 22);
      for (const cl of carLotsOf(this.g.city)) { const [x, y] = this.screen((cl.x0 + cl.x1) / 2, (cl.z0 + cl.z1) / 2); write(cl.name, x, y + 16, 20); }
    }
    if (this.zoom > 3.2 || this.only.size) for (const l of this.g.city.lots) {
      const kind = l.civic ?? l.biz; if (!kind || (this.only.size && !this.only.has(kind))) continue;
      const [x, y, room] = this.lot(l); write(customName(this.g.sim, l.id) ?? (l.biz === 'home' ? 'Home' : l.name), x, y + Math.min(29, Math.max(20, room)) / 2 + 10, 19);
    }
  }
  /** A card by the pointer that says what is under it. */
  private hover() {
    const p = this.mouse; if (!p || this.drag?.moved) { this.tip.hidden = true; this.cv.style.cursor = this.drag ? 'grabbing' : ''; return; }
    const b = this.base(p), { x, z } = this.map.world(b.x, b.y), l = this.g.city.lots.find(q => (q.biz || q.civic) && onLot(q, x, z));
    const under = l ?? this.g.city.lots.find(q => onLot(q, x, z)), r = this.round, i = r ? this.near(this.stops, p) : -1, spot = r && i < 0 ? this.near(this.spots, p) : -1;
    const card: Card | null = i >= 0 ? { title: this.stops[i].name, type: `Stop ${i + 1}${this.stops[i].off ? ', skipped' : ''}`, flags: [], facts: [], hint: r!.hint ? '' : 'Click for its orders' }
      : spot >= 0 ? { title: this.spots[spot].name, type: '', flags: [], facts: [], hint: 'Click to add a stop' } : this.about(p, under, { x, z });
    if (card && r && i < 0 && spot < 0 && under) card.hint = r.can(under) ? r.hint ?? 'Click to add a stop' : 'Nothing for a van to do here';
    const underCarLot = carLotsOf(this.g.city).some(q => onCarLot(q, x, z, 2));
    this.tip.hidden = !card; this.cv.style.cursor = (r ? i >= 0 || spot >= 0 || (!!under && r.can(under)) : !!l || underCarLot || !!this.pinUnder(p)) ? 'pointer' : '';
    if (!card) return;
    const key = JSON.stringify(card);
    if (this.tip.dataset.card !== key) { this.tip.dataset.card = key; this.tip.replaceChildren(...this.build(card)); }
    // To the right and below the pointer, unless that runs off the map.
    const w = this.tip.offsetWidth, h = this.tip.offsetHeight;
    this.tip.style.left = `${Math.max(4, p.x + 16 + w > this.w ? p.x - 16 - w : p.x + 16)}px`; this.tip.style.top = `${Math.max(4, p.y + 16 + h > this.h ? p.y - 16 - h : p.y + 16)}px`;
  }
  /** What the card says about this spot: the business and how things stand with it, then the district, kept apart. */
  private about(p: { x: number; y: number }, l: Lot | undefined, at: Spot): Card | null {
    const { sim, city } = this.g, pin = this.round ? undefined : this.pinUnder(p);
    if (pin) return { title: pin.label, type: 'Your pin', flags: [], facts: [], hint: 'Click to go there · Right-click to remove' };
    const close = (q: Spot) => { const [x, y] = this.screen(q.x, q.z); return Math.hypot(p.x - x, p.y - y) < 12; };
    const here = (lot: number) => close(lotPoint(city.lots[lotOf(lot)], 0));
    const flags: Flag[] = [], facts: [string, string][] = [];
    if (sim.state.raid && (here(sim.state.raid.biz) || (l && lotOf(sim.state.raid.biz) === l.id))) flags.push({ text: 'Being raided', tone: 'bad' });
    const jobs = this.hide.has('jobs') ? [] : sim.state.jobs.filter(j => here(j.target) || (l && lotOf(j.target) === l.id));
    for (const j of jobs) { flags.push({ text: 'Job here', tone: 'bank' }); facts.push(['Job', sim.jobText(j)]); }
    let title = '', type = '', icon: Place | undefined;
    if (l) {
      const at = addressOf(city, l.id).text, what = l.civic || !l.biz ? '' : l.biz === 'home' ? 'Your safehouse' : BIZ[l.biz].label;
      icon = l.civic ?? l.biz ?? undefined; title = customName(sim, l.id) ?? (l.biz === 'home' ? 'Home' : l.name || at);
      type = title === at ? '' : what ? `${what} · ${at}` : at;
      const b = l.biz && l.biz !== 'home' ? sim.bizAt(l.id) : null;
      if (l.biz && l.biz !== 'home') {
        const open = !!b && b.faction === 0 ? true : openAt(l.biz, sim.state.hour), shut = !!b && (b.status === 'shut' || sim.offline(b));
        flags.push(shut ? { text: 'Shut down', tone: 'bad' } : open ? { text: 'Open now', tone: 'cash' } : { text: 'Closed now' });
        facts.push(['Hours', hoursText(l.biz)]);
      }
      if (b && l.biz !== 'bank') {
        const owner = sim.state.people[b.owner];
        if (b.faction === 0) flags.unshift({ text: b.status === 'front' ? 'Your front' : 'You own it', tone: 'you' });
        else if (b.faction > 0) { if (knownGang(sim, b.faction as Gang)) flags.unshift({ text: sim.factionName(b.faction as Faction), tone: sideTone(b.faction) }); }
        else {
          flags.unshift({ text: 'Independent' });
          if (b.protect) flags.push({ text: 'Pays you', tone: 'cash' });
          if (owner?.met && sim.canDeal(b)) flags.push({ text: 'Will trade', tone: 'cash' });
        }
        const n = tillOf(sim, b.lot); if (n >= 1) flags.push({ text: `${money(n)} envelope`, tone: 'cash' }); else if (n <= -1) flags.push({ text: `${money(-n)} short`, tone: 'bad' });
        if (b.faction !== 0 && owner) facts.push(['Owner', owner.met ? sim.name(owner) : 'Not met yet'], ...(owner.met ? [['Trust', sim.trustWord(owner.rel)] as [string, string]] : []));
      }
      if (l.biz) {
        const f = seenHolder(sim, l.corner), rawCrew = f < 0 ? crewAt(sim, l.corner) : undefined, crew = rawCrew && knownCrew(sim, rawCrew.corner) ? rawCrew : undefined;
        facts.push(['Turf', f >= 0 ? (f === 0 ? 'Yours' : sim.factionName(f as Faction)) : crew ? crewName(sim, crew) : 'Nobody’s']);
      }
    } else {
      const cl = carLotsOf(city).find(q => onCarLot(q, at.x, at.z, 2));
      if (cl) {
        title = cl.name;
        type = ['Used car lot', 'Mid-range dealership', 'Luxury showroom'][cl.tier] ?? 'Car lot';
      }
    }
    if (l) for (const t of directory(city, l)) facts.push([t.suite, t.name]);
    // The district nearest, for what the old panel listed under the map. It is about the area, not the business, so it sits apart.
    const d = city.corners.reduce((a, c) => (Math.hypot(c.x - at.x, c.z - at.z) < Math.hypot(a.x - at.x, a.z - at.z) ? c : a)).district;
    const far = city.country, inTown = (!!far && at.x > far.roadX[0] && at.x < far.roadX[far.roadX.length - 1] && at.z > far.roadZ[0] && at.z < far.roadZ[far.roadZ.length - 1]) || at.x > city.roadX[0] && at.x < city.roadX[city.roadX.length - 1] && at.z > city.roadZ[0] && at.z < city.roadZ[city.roadZ.length - 1];
    if (!l && !flags.length && !inTown) return null;
    return { icon, title, type, flags, facts, district: d };
  }
  private build(c: Card): Node[] {
    const out: Node[] = [];
    if (c.title) {
      const names = el('div', '', el('b', '', c.title), ...(c.type ? [el('span', 'type', c.type)] : [])), head = el('div', 'head', names);
      if (c.icon) { const art = badge(c.icon, 29), cv = document.createElement('canvas'); cv.width = cv.height = art.width; cv.getContext('2d')!.drawImage(art, 0, 0); head.prepend(cv); }
      out.push(head);
    }
    if (c.flags.length) out.push(el('div', 'chips', ...c.flags.map(f => el('em', f.tone ?? '', f.text))));
    if (c.facts.length) out.push(el('dl', '', ...c.facts.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)])));
    if (c.hint) out.push(el('span', 'type', c.hint));
    if (c.district !== undefined) {
      const { sim, city } = this.g, id = c.district, m = sim.state.market[id], top = (Object.keys(m) as Item[]).sort((a, b) => m[b]! - m[a]!)[0];
      const heat = this.knowsHeat(id) ? `${Math.round(sim.state.heat[id])} of 100` : 'Unknown';
      const moneyVal = this.knowsWealth(id) ? wealth(sim.state.wealth[id]) : 'Unknown';
      const bestVal = knowsMarket(sim, id) ? `${ITEMS[top].name}, ${money(ITEMS[top].price * m[top]!)}` : 'Unknown';
      out.push(el('div', 'area', el('span', 'type', 'District'), el('b', '', city.districts[id].name),
        el('dl', '', el('dt', '', 'Money'), el('dd', '', moneyVal), el('dt', '', 'Heat'), el('dd', '', heat), el('dt', '', 'Sells best'), el('dd', '', bestVal))));
    }
    return out;
  }
}
