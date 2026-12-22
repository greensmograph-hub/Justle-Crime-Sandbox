import { clamp } from '../core/rng';
import type { Game } from '../game/game';
import { ITEMS } from '../sim/data';
import { GOALS, money } from '../sim/sim';
import { lotOf } from '../world/city';
import type { CityMap } from './map';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Everything written over the street view: clock, money, goal, health, prompts and the small map. */
export class Hud {
  constructor(private map: CityMap) {}
  private set(id: string, t: string) { const e = $(id); if (e.textContent !== t) e.textContent = t; }
  /** Refreshed ten times a second. */
  update(g: Game) {
    const s = g.sim.state, c = g.corner(), f = g.sim.control(c.id), h = Math.floor(s.hour), min = Math.floor((s.hour % 1) * 6) * 10, date = new Date(Date.UTC(1999, 9, 7 + s.day));
    this.set('clock', `${date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}, ${h % 12 || 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`);
    this.set('place', `${c.name}, ${g.city.districts[c.district].name}`); this.set('turf', f === 0 ? 'Your corner' : f < 0 ? 'Open turf' : `${g.sim.factionName(f)} turf`);
    this.set('dirty', money(s.dirty)); this.set('bank', `${money(s.bank)} in the bank`);
    const goal = GOALS[s.goal]; this.set('goalText', goal?.text ?? ''); this.set('goalHint', goal?.hint ?? '');
    ($('health').firstElementChild as HTMLElement).style.width = `${clamp(s.health, 0, 100)}%`;
    const pocket = Object.entries(s.bag).filter(e => e[1]).map(e => `${e[1]} ${ITEMS[e[0] as keyof typeof ITEMS].name.toLowerCase()}`).join(', ');
    this.set('held', [s.hand ? `Carrying ${g.sim.heldName(s.hand)}` : ['', 'Bat', `Pistol, ${s.weapons.ammo} rounds`][g.weapon], pocket && `Pockets: ${pocket}`].filter(Boolean).join(' · '));
    const heat = g.localHeat(); this.set('law', g.cuffing > 0.1 ? 'Being cuffed. Break away!' : g.wanted ? `Wanted ${'★'.repeat(g.wanted)}` : heat > 35 ? `Police heat is ${heat > 65 ? 'very high' : 'high'} here` : '');
    const w = s.raid ? { ...g.city.corners[g.city.lots[lotOf(s.raid.biz)].corner], label: `Raid at ${g.sim.lotName(s.raid.biz)}${s.raid.active ? '' : `, ${Math.ceil(s.raid.eta)}h`}` } : g.waypoint;
    this.set('way', w ? `${w.label}, ${Math.round(Math.hypot(w.x - g.player.x, w.z - g.player.z))} m` : '');
    this.map.mini($<HTMLCanvasElement>('mini'), g);
    const key = (k: string, t: string) => `<kbd>${k}</kbd>${t.replace(/[&<>]/g, x => `&#${x.charCodeAt(0)};`)}`;
    const t = g.target, html = g.picking ? `Picking the lock ${'▮'.repeat(Math.ceil(g.picking.t * 3))}` : g.drone.on ? `${key('F', 'Recall')} Battery ${Math.round(g.drone.power * 100)}%` : g.driving ? (Math.abs(g.driving.speed) < 2 ? key('E', 'Get out') : '')
      : g.ghost ? key('Click', g.ghostOk ? 'Place it here' : 'No room here') + `<small>${key('R', 'Turn it')}</small>` : t ? key('E', t.label) + (t.alt ? `<small>${key('X', t.alt.label)}</small>` : '') : s.hand ? key('G', 'Put down') + `<small>${key('Click', s.hand.furn ? 'Take it inside a place you own' : 'Throw')}</small>` : '';
    if ($('prompt').innerHTML !== html) $('prompt').innerHTML = html;
  }
}
