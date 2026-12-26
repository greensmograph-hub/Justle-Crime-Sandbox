import type { Sfx } from '../audio';
import type { Game } from '../game/game';
import type { MiniGame, Outcome } from '../game/minigame';
import type { Nail } from '../game/upgrades';
import { BIZ, BUILD, FURN, ITEMS, UPGRADES, type FurnKind, type Item } from '../sim/data';
import { money, type Biz, type Sim } from '../sim/sim';
import { knows, skill } from '../sim/skills';
import { blocked, callOff, cantImprove, count, deliver, hoursLeft, improve, improvement, listGoods, plansFor, rackWaiting, sideOf, sideRound, siteAt, skillFor, slots, startUpgrade, takeWaiting, tearOut, workName, type Goods } from '../sim/upgrades';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Panel, Row } from './panel';
import { TONES } from './tone';

const low = (k: Item) => ITEMS[k].name.toLowerCase(), hours = (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'}`;
const ahead = (g: Game) => { const p = g.player; return { x: p.x - Math.sin(p.yaw) * 0.8, y: p.y + 1, z: p.z - Math.cos(p.yaw) * 0.8 }; };
/** The nearest shop that has some of this. */
function seller(g: Game, k: Item): Biz | undefined {
  const { sim } = g, far = (b: Biz) => { const q = lotPoint(sim.lot(b), 0); return Math.hypot(q.x - g.player.x, q.z - g.player.z); };
  return sim.state.biz.filter(b => b.faction <= 0 && b.status !== 'shut' && !sim.isClosed(b) && BIZ[sim.kind(b)].sells.includes(k) && sim.spare(b, k) > 0).sort((a, b) => far(a) - far(b))[0];
}
/** Goods lying ready at a place, a crate at a time. */
function waitingRows(g: Game, b: Biz): Row[] {
  const { sim } = g, w = siteAt(sim, b.lot)?.waiting ?? {}, all = (Object.keys(w) as Item[]).filter(k => w[k]); if (!all.length) return [];
  return [...all.map(k => ({ icon: k, label: `Take ${Math.min(w[k]!, ITEMS[k].crate)} ${low(k)}`, note: `${w[k]} waiting`, off: !!sim.state.hand, run: () => takeWaiting(sim, b.lot, k, ahead(g)) })),
    ...(sim.storeRoom(b) > 0 ? [{ label: 'Put it all on the racks', note: `Room for ${sim.storeRoom(b)}`, run: () => rackWaiting(sim, b) }] : [])];
}
const owning = (sim: Sim, b: Biz) => b.faction === 0 && b.status === 'owned';
/** Who could teach a skill, in words. */
const teachers = (id: Parameters<typeof skill>[0]) => skill(id).from.filter((k): k is keyof typeof BIZ => k in BIZ).map(k => BIZ[k].label.toLowerCase()).join(' or ');

/** The workbench: what is being built, what could be, and what is in place. */
export function openBench(g: Game, panel: Panel, lot: number) {
  const { sim } = g, b = sim.bizAt(lot)!;
  panel.open(() => {
    const s = siteAt(sim, lot), w = s?.work, has = s?.has ?? [], rows: Row[] = [], room = slots(sim, lot);
    if (w) {
      const miss = (Object.keys(w.need) as Item[]).filter(k => w.need[k]), got = miss.some(k => sim.carrying(k) || b.store[k]);
      rows.push({ h: workName(sim, w), tone: 'goal', n: miss.length ? 'needs materials' : `${hours(hoursLeft(sim, lot))} left` });
      if (miss.length) rows.push(...miss.map(k => { const from = seller(g, k); return { icon: k, label: `${w.need[k]} ${low(k)}`, note: from ? `Sold at ${sim.lotName(from.lot)}, ${money(sim.shelfPrice(from, k))} each. Press to mark it` : 'Sold out everywhere for now', off: !from, run: () => { g.waypoint = { ...lotPoint(sim.lot(from!), 0), label: sim.lotName(from!.lot) }; return 'Marked on your map.'; } }; }),
        { label: 'Hand over what is here', main: got, off: !got, note: 'From your hands and the racks', run: () => { const r = deliver(sim, lot); if (r.ok) g.sfx('drop'); return r; } });
      else rows.push({ p: `${w.turns < BUILD.turns ? 'Work on it yourself at the bench to finish sooner. ' : ''}Crew posted here make it go half as fast again.` });
      rows.push({ label: 'Call it off', tone: 'bad', note: 'You keep the materials and lose the cash', run: () => callOff(sim, lot) });
    }
    const ready = waitingRows(g, b); if (ready.length) rows.push({ h: 'Ready to take', tone: 'cash' }, ...ready);
    rows.push({ h: 'Upgrades for this place', tone: 'bank', n: `${has.length} / ${has.includes('depot') ? has.length : room}` });
    if (has.length < room && !has.includes('depot')) rows.push(...plansFor(sim, b).filter(k => k !== w?.what).map(k => { const u = UPGRADES[k], why = blocked(sim, b, k); return { label: `${u.name} · ${money(u.cost)}`, note: `${u.note}. ${listGoods(u.needs)}, ${hours(u.hours)}${why && !w ? `. ${why}` : ''}`, off: !!why, run: () => startUpgrade(sim, b, k) }; }));
    else rows.push({ p: has.includes('depot') ? 'The whole place is given over to storage.' : 'No room for more. Take one out to make space.' });
    const kinds = [...new Set(sim.furnIn(lot).filter(f => skillFor(f.kind)).map(f => f.kind))];
    if (kinds.length) {
      rows.push({ h: 'Better machines', tone: 'you' }, { p: `An improved machine turns out ${BUILD.better * 100}% more from the same supplies. You need to have learned how.` });
      for (const k of kinds) rows.push(machine(g, lot, k));
    }
    if (has.length) rows.push({ h: 'In place', tone: 'plain' }, ...has.map(k => ({ label: UPGRADES[k].name, tone: 'bad' as const, note: `${UPGRADES[k].note}. Press to tear it out`, run: () => tearOut(sim, b, k) })));
    return { title: 'Workbench', tone: 'goal', sub: `${sim.lotName(lot)} · You have ${money(sim.state.dirty)} cash`, rows };
  });
}
function machine(g: Game, lot: number, k: FurnKind): Row {
  const { sim } = g, all = sim.furnIn(lot).filter(f => f.kind === k), next = all.find(f => !f.better), id = skillFor(k)!, p = improvement(k), name = FURN[k].name.toLowerCase(), done = `${all.filter(f => f.better).length} of ${all.length} improved`;
  if (!next) return { p: `${FURN[k].name}: ${done}.` };
  if (!knows(sim, id)) return { label: `Improve the ${name}`, note: `First learn "${skill(id).name}" from somebody who runs a ${teachers(id)}`, off: true, run: () => {} };
  return { label: `Improve the ${name} · ${money(p.cost)}`, note: `${listGoods(p.needs)}, ${hours(p.hours)}. ${done}`, off: !!cantImprove(sim, next), run: () => improve(sim, next) };
}

/** Building materials, upgrades, and goods that shops make on the side. */
export const upgradesScreen: Screen = {
  shop(g, b) {
    const { sim } = g, line = sideOf(sim, b), rows: Row[] = [];
    if (!owning(sim, b)) return line && b.faction <= 0 ? [{ p: `In your hands it would also turn out ${listGoods(sideRound(sim, b))} every ${line.days} days.` }] : [];
    if (line) {
      const s = siteAt(sim, b.lot), left = s?.due ? s.due - sim.state.day : line.days, full = (s?.rounds ?? 0) >= BUILD.waits;
      rows.push({ h: 'Side goods', tone: 'goal' }, { p: `This shop turns out ${listGoods(sideRound(sim, b))} every ${line.days} days. ${full ? 'It has stopped until you clear what is waiting.' : left <= 1 ? 'More tomorrow morning.' : `More in ${left} days.`} With room on a rack here it goes there by itself.` }, ...waitingRows(g, b));
    }
    if (!sim.has(b.lot, 'workbench')) rows.push({ p: 'A workbench in here lets you build upgrades. Order one on your computer.' });
    return rows;
  },
  page: {
    Empire(g) {
      const { sim } = g, rows: Row[] = [], go = (b: Biz) => () => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(b.lot)], 0), label: sim.lotName(b.lot) }; return 'Marked on your map.'; };
      for (const b of sim.owned()) {
        const s = siteAt(sim, b.lot); if (!s) continue; const { work: w } = s, name = sim.lotName(b.lot);
        if (w) rows.push({ label: `${workName(sim, w)} at ${name}`, note: count(w.need as Goods) ? `Needs ${listGoods(w.need)}` : `${hours(hoursLeft(sim, b.lot))} left`, run: go(b) });
        if (count(s.waiting)) rows.push({ label: `Pick up at ${name}`, note: listGoods(s.waiting), run: go(b) });
      }
      return rows.length ? [{ h: 'Building and side goods', tone: 'goal' }, ...rows] : [];
    },
  },
};

const W = 520, H = 230;
/** Driving nails: a weight swings over the nail, and the mouse button brings the hammer down. */
export class NailView implements MiniGame {
  private g!: CanvasRenderingContext2D; private note!: HTMLElement; private end = 0; private quit = false;
  constructor(readonly job: Nail, private title: string, private play: (n: Sfx, v?: number) => void) {}
  mount(el: HTMLElement) {
    el.innerHTML = '<div class="craft"><div class="ui-title"></div><div class="ui-hint"></div><canvas role="img" aria-label="Hammering nails"></canvas><div class="ui-hint keys"><kbd>Click</kbd> or <kbd>Space</kbd> strike <kbd>E</kbd> leave it</div></div>';
    el.querySelector('.ui-title')!.textContent = this.title; this.note = el.querySelector('.ui-hint')!;
    const cv = el.querySelector('canvas')!, k = Math.min(2, devicePixelRatio || 1); cv.width = W * k; cv.height = H * k; this.g = cv.getContext('2d')!; this.g.scale(k, k); this.draw();
  }
  key(code: string, down: boolean) { if (code === 'KeyE') this.quit ||= down; else if (code === 'Space' || code === 'Mouse0') this.job.press(down); }
  move() { /* the swing decides, not the hand */ }
  step(dt: number): Outcome | null {
    const { job } = this; job.step(dt); for (const s of job.sounds.splice(0)) this.play(s); this.draw();
    if (this.quit && !job.done) return 'quit'; return job.done && (this.end += dt) > 0.8 ? 'won' : null;
  }
  private box(c: string, x: number, y: number, w: number, h: number) { this.g.fillStyle = c; this.g.fillRect(x, y, w, h); }
  private draw() {
    const { g, job: j } = this, X = (i: number) => 70 + i * 95, top = 168, nx = X(j.at), tall = 46;
    const text = j.done ? `${Math.round(j.score * 100)}%${j.score > 0.85 ? ', perfect' : ''}` : `Strike when the marker crosses the middle. ${this.job.depth.length - j.at} to go`; if (this.note.textContent !== text) { this.note.textContent = text; this.note.className = `ui-hint${j.done ? ` says ${j.score > 0.3 ? 'cash' : 'bad'}` : ''}`; }
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1b1d22'); bg.addColorStop(1, '#0d0e11'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    this.box('#a87b50', 0, top, W, 40); this.box('#c89a68', 0, top, W, 5); this.box('#7a5636', 0, top + 40, W, 22); for (let i = 0; i < 9; i++) this.box('rgba(70,40,18,.35)', (i * 67) % W, top + 11 + ((i * 13) % 24), 60, 2);
    j.depth.forEach((d, i) => { const y = top - tall * (1 - d); this.box('#c8ccd2', X(i) - 3, y, 6, top - y); this.box('#eef1f4', X(i) - 10, y - 5, 20, 6); });
    // The band around the middle is hatched and edged, so that it reads without its colour.
    const bx = 60, bw = 400, by = 26, half = j.half * 1.4 * (bw / 2), mid = bx + bw / 2; this.box('#08090b', bx, by, bw, 22);
    g.save(); g.beginPath(); g.rect(mid - half, by, half * 2, 22); g.clip(); g.globalAlpha = 0.55; g.strokeStyle = TONES.cash; g.lineWidth = 2; for (let i = -22; i < half * 2 + 22; i += 8) { g.beginPath(); g.moveTo(mid - half + i, by + 22); g.lineTo(mid - half + i + 22, by); g.stroke(); } g.restore();
    this.box(TONES.cash, mid - half, by - 3, 2, 28); this.box(TONES.cash, mid + half - 2, by - 3, 2, 28); this.box('#fff', mid - 1, by + 4, 2, 14); if (!j.done) this.box(TONES.goal, mid + (j.swing * bw) / 2 - 3, by - 6, 6, 34);
    // The hammer comes down on the nail and lifts again.
    const since = j.time - j.struck, down = since < 0.22 ? 1 - since / 0.22 : 0, y = top - tall * (1 - j.depth[j.at]) - 6 - (1 - down) * 58; g.save(); g.translate(nx, y); g.rotate(-0.42 * (1 - down)); this.box('#8a5a34', 14, -20, 118, 11); this.box('#5c626c', -13, -30, 32, 30); this.box('#8b939e', -13, -4, 26, 5); this.box('#5c626c', 18, -26, 16, 10); g.restore();
    if (since < 0.5) { g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'center'; g.fillStyle = j.last > 0.3 ? TONES.cash : TONES.bad; g.fillText(j.last > 0.9 ? 'Square on' : j.last > 0.3 ? 'Good' : 'Missed', mid, 74); }
    for (let i = 0; i < 14; i++) this.box(i < j.blows ? 'rgba(255,255,255,.18)' : '#fff', 486, 200 - i * 12, 14, 7);
  }
}
