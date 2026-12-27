/** Work on cars at the player's own garage: taking one apart, customers' cars at the kerb and the jobs on them. Rules are in src/sim/carwork.ts. */
import { money } from '../core/money';
import { dist2 } from '../core/rng';
import { ITEMS } from '../sim/data';
import { CARWORK, deliverOrder, finishRework, of, orderText, ours, partName, startRework, stripped, yieldOf, type Order } from '../sim/carwork';
import { dexterity, tire } from '../sim/needs';
import type { Biz } from '../sim/sim';
import { PAINTS } from '../sim/tune';
import { MendView } from '../ui/mend';
import { BreakerView } from '../ui/strip';
import { KIND } from '../render/vehicles';
import { BenchView } from '../ui/tune';
import { SIDEWALK, lotFrame, lotOf, lotPoint, outwardYaw } from '../world/city';
import { SPECS, type CarKind } from './carPhysics';
import { gone, place } from './exporter';
import type { Play } from './features';
import type { Game } from './game';
import { Dents, Wheel } from './gear';
import { noteTheft } from '../sim/hotcar';
import { paid } from './juice';
import { Strip } from './strip';
import type { Car } from './traffic';
import { Spray, Timing, leaveBay } from './tune';

const css = (i: number) => `#${PAINTS[i].hex.toString(16).padStart(6, '0')}`, BUSY = 5;
const lookAt = (g: Game, c: Car | null) => { if (!c) return; g.bay = { car: c, lot: -1, out: Math.atan2(g.player.x - c.x, g.player.z - c.z), t: 0, garage: true }; g.traffic.shown = c; };
/** A job by hand on this car, and its window. */
export function breaker(g: Game, b: Biz, c: Car): BreakerView {
  const s = SPECS[c.kind], doors = KIND[c.kind].parts.filter(p => p.row !== undefined).length, job = new Strip(s.bike, dexterity(g.sim), Math.random, { doors, trunk: KIND[c.kind].parts.length > doors });
  const y = yieldOf(c.kind, c.damage, 1), yard = !ours(g.sim, b), n = y.n - (yard ? Math.ceil(y.n * CARWORK.yard) : 0), part = y.good?.part;
  const good = y.good ? { section: part === 'engine' ? 'Engine' : part === 'sound' || part === 'scanner' ? 'Stereo' : part === 'armor' ? 'Doors' : 'Wheels', name: partName(y.good) } : undefined;
  return new BreakerView(job, { kind: c.kind, color: c.color, tune: c.tune, harm: c.harm }, { full: Math.max(1, n) * ITEMS.carparts.price, crates: Math.max(1, n), good, yard }, (q, v) => g.sfx(q, v));
}
/** Takes the car outside apart by hand. */
export function stripIt(g: Game, b: Biz, c: Car, back: () => void) {
  const view = breaker(g, b, c);
  lookAt(g, c); g.startMini(view, o => {
    leaveBay(g); if (o !== 'won') { if (o === 'quit') back(); return; }
    const r = stripped(g.sim, b, c, view.job.score, view.job.faults.length); gone(g, c); tire(g.sim, BUSY * 2); let left = r.n; const full = ITEMS.carparts.crate, at = g.ahead(0.7);
    while (left > 0) { g.sim.give({ item: 'carparts', furn: null, n: Math.min(full, left) }, { ...at, y: at.y + (r.n - left) * 0.03 }); left -= full; }
    g.sfx('drop'); g.hooks.toast(r.text, 'good'); g.sim.advance(CARWORK.hours);
  });
}
/** The car goes in and the door comes down. */
export function hide(g: Game, b: Biz, c: Car) { const r = startRework(g.sim, b, { kind: c.kind, color: c.color, damage: c.damage, mark: { ...(c.mark ?? {}) } }); if (r.ok) { gone(g, c); g.sfx('door'); } return r; }
/** Out it comes, at the kerb, with nobody looking for it for a while. Its clock runs again after that. */
export function fetch(g: Game, b: Biz) {
  const l = g.city.lots[lotOf(b.lot)], q = lotPoint(l, -SIDEWALK - 1.3), car = finishRework(g.sim, b.lot); if (!car) return { ok: false, text: 'It is not ready.' };
  const c = g.traffic.leave(q.x, q.z, outwardYaw(l) + Math.PI / 2, car.kind as CarKind); c.color = car.color; c.damage = car.damage; g.traffic.look(c); c.mark = car.mark; if (car.mark.paint !== undefined) c.tune = { paint: car.mark.paint };
  c.hot = { since: g.sim.now() + CARWORK.holds, sprayed: true }; if (c !== g.lastCar) g.sim.state.trunk = []; g.lastCar = c; g.sfx('unlock'); return { ok: true, text: `A ${SPECS[c.kind].name} with a clean past. The papers hold for a day at most.` };
}

// ---------- customers ----------
const carFor = (g: Game, o: Order) => g.traffic.cars.find(c => c.mark?.order === o.id) ?? null;
export function workOn(g: Game, o: Order, back: () => void) {
  const c = carFor(g, o), hand = dexterity(g.sim), sound = (n: Parameters<Game['sfx']>[0], v?: number) => g.sfx(n, v), job = o.work === 'paint' ? new Spray(false, hand) : o.work === 'tune' ? new Timing(hand) : o.work === 'rims' ? new Wheel(hand) : new Dents(hand);
  lookAt(g, c); g.startMini(job instanceof Spray || job instanceof Timing ? new BenchView(job, css(o.paint ?? 0), sound) : new MendView(job, sound), e => {
    leaveBay(g); if (e === 'won') { tire(g.sim, BUSY); const r = deliverOrder(g.sim, o, job.score); if (c && r.ok) { if (o.work === 'paint') c.tune = { paint: o.paint, coat: job.score }; else if (o.work === 'rims') c.tune = { ...c.tune, rims: 1 }; else if (o.work === 'dents') { c.damage = 0; g.traffic.look(c); } } g.say(r); if (r.ok) paid(g, o.pay); } if (e === 'won' || e === 'quit') back();
  });
}
/** Taking a customer's car is still theft, and word gets round. */
export function onOrder(g: Game, c: Car) { const id = c.mark?.order; if (id === undefined) return; const x = of(g.sim), o = x.orders.find(q => q.id === id); delete c.mark!.order; if (!o) return; x.orders = x.orders.filter(q => q !== o); x.name = Math.max(0, x.name - 25); noteTheft(g.sim, g.corner().district); g.hooks.toast(`That was ${o.who}'s car. Customers will hear of it`, 'bad'); }

const next = new WeakMap<Game, number>();
export const carworkPlay: Play = {
  /** From in front of a customer's car: straight to work. */
  targets(g, near, out) {
    if (g.sim.state.hand) return;
    for (const o of of(g.sim).orders) {
      const c = o.by ? null : carFor(g, o); if (!c || c.mode !== 'parked' || !near(c.x, c.z, 5)) continue; const s = SPECS[c.kind], sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), dx = g.player.x - c.x, dz = g.player.z - c.z;
      if (dx * sn + dz * cs < -s.len / 2 + 0.2 && Math.abs(dx * cs - dz * sn) < s.wide / 2 + 1) out.push({ x: c.x - sn * (s.len / 2 - 0.3), y: c.y + 0.85, z: c.z - cs * (s.len / 2 - 0.3), reach: 2.9, label: `${orderText(o)} · ${money(o.pay)}`, act: () => workOn(g, o, () => {}) });
    }
  },
  step(g, dt) {
    const t = (next.get(g) ?? 0) - dt; next.set(g, t > 0 ? t : 1); if (t > 0) return; const { orders } = of(g.sim), p = g.player;
    for (const c of [...g.traffic.cars]) if (c.mark?.order !== undefined && !c.hot && c !== g.driving && !orders.some(o => o.id === c.mark!.order) && dist2(c.x, c.z, p.x, p.z) > 1600) g.traffic.cars = g.traffic.cars.filter(o => o !== c);
    for (const o of orders) {
      if (carFor(g, o)) continue; const l = g.city.lots[lotOf(o.lot)], f = lotFrame(l), k = orders.filter(q => q.lot === o.lot).indexOf(o), [x, z] = f.at(f.w / 2 + (k ? -8 : 8), -SIDEWALK - 1.3); if (dist2(x, z, p.x, p.z) > 8100) continue;
      const c = place(g, { x, z, yaw: outwardYaw(l) + Math.PI / 2 }, o.kind as CarKind, { order: o.id }, o.work === 'dents' ? 0.3 : 0); if (c) c.color = o.color;
    }
  },
};
