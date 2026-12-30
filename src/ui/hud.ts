import { skyName, weatherNow } from '../sim/weather';
import { tagged } from '../sim/packaging';
import { rideKeys } from '../game/taxi';
import { runOf } from '../tour/scenarios';
import { scenarioGoal } from '../game/scenarios';
import { SPECS } from '../game/carPhysics';
import { powerShort } from '../sim/power';
import { clamp } from '../core/rng';
import type { Game } from '../game/game';
import { ITEMS, ITEM_KEYS } from '../sim/data';
import { money } from '../sim/sim';
import { lotOf } from '../world/city';
import { addressOf, buildingAt, streetAt } from '../world/address';
import { WEAPONS, inSlot } from '../sim/arms';
import { icon, type Icon } from './icons';
import { SCREENS } from './features';
import { fatigue, me, rank, style } from '../sim/needs';
import { CREW_TURF, sideTone } from './tone';
import { activeDispatch } from '../game/dispatch';
import { crewAt, crewName } from '../sim/rivals';
import type { CityMap } from './map';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Everything written over the street view: clock, money, goal, health, prompts and the small map. */
export class Hud {
  private slots = ''; private notes = ''; private had: number | null = null; private dpTick = 0; private dpModsKey = '';
  constructor(private map: CityMap) {}
  private set(id: string, t: string) { const e = $(id); if (e.textContent !== t) e.textContent = t; }
  private tone(id: string, t: string) { const e = $(id); if (e.className !== t) e.className = t; }
  /** Refreshed ten times a second. */
  update(g: Game) {
    const s = g.sim.state, c = g.corner(), f = g.sim.control(c.id), h = Math.floor(s.hour), min = Math.floor((s.hour % 1) * 6) * 10, date = new Date(Date.UTC(1999, 9, 7 + s.day));
    this.set('clock', `${date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}, ${h % 12 || 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} · ${skyName(weatherNow(g.sim))}`);
    this.set('street', streetAt(g.city, g.player.x, g.player.z));
    const here = buildingAt(g.city, g.player.x, g.player.z); this.set('place', `${here ? addressOf(g.city, here.id).text : c.name}, ${g.city.districts[c.district].name}`);
    const crew = f < 0 ? crewAt(g.sim, c.id) : undefined;
    this.set('turf', f === 0 ? 'Your corner' : f >= 0 ? `${g.sim.factionName(f)} turf` : crew ? `${crewName(g.sim, crew)} corner` : 'Open turf');
    this.tone('turf', f >= 0 ? sideTone(f) : crew ? sideTone(CREW_TURF) : 'plain');
    this.set('dirty', money(s.dirty));
    if (this.had !== null && s.dirty > this.had) { const b = $('dirty'); b.classList.remove('gain'); void b.offsetWidth; b.classList.add('gain'); }
    this.had = s.dirty; this.set('bank', `${money(s.bank)} in the bank`);
    // A scenario, on the test tour or from the new game steps, puts its own goal where the game's usually stands.
    const run = runOf(g.sim), goal = run ? { text: run.goal.text, hint: `${run.goal.show(run.goal.have(g.sim))} so far` } : scenarioGoal(g.sim) ?? g.sim.goals[s.goal]; this.set('goalText', goal?.text ?? ''); this.set('goalHint', goal?.hint ?? '');
    ($('health').firstElementChild as HTMLElement).style.width = `${g.fallen ? 0 : clamp(s.health, 0, 100)}%`; this.tone('health', s.health > 60 ? 'cash' : s.health > 30 ? 'bank' : 'bad');
    const self = me(g.sim), worn = fatigue(g.sim), look = rank(g.sim); ($('energy').firstElementChild as HTMLElement).style.width = `${self.energy}%`; this.tone('energy', ['you', 'goal', 'bad'][worn]);
    this.set('tired', ['Energy', 'Tired', 'Worn out'][worn]); this.set('style', `${style(g.sim)} · ${look.name}`); this.tone('style', look.gain > 1 ? 'cash' : look.gain < 1 ? 'bad' : 'plain');
    // Three weapon squares, then whatever is in the pockets.
    const cell = (k: Icon, corner: string, label: string, on = false, hot = false) => `<div class="slot${on ? ' on' : ''}${hot ? ' bad' : ''}" title="${label}"><img src="${icon(k)}" alt="${label}">${corner}</div>`, one = inSlot(g.sim, 1), two = inSlot(g.sim, 2);
    const loose = ITEM_KEYS.filter(k => s.bag[k] > 0), shown = loose.length > 6 ? loose.slice(0, 5) : loose;
    const slots = cell('fist', '<small>1</small>', 'Fists', !g.weapon) + (one ? cell(one, '<small>2</small>', WEAPONS[one].name, g.weapon === 1) : '') + (two ? cell(two, `<small>3</small><b>${s.weapons.ammo}</b>`, WEAPONS[two].name, g.weapon === 2) : '')
      + (loose.length ? '<hr>' : '') + shown.map(k => cell(k, `<b>${s.bag[k]}</b>`, tagged(k, ITEMS[k].name), false, ITEMS[k].illegal)).join('') + (loose.length > shown.length ? `<div class="slot"><b>+${loose.length - shown.length}</b></div>` : '');
    if (slots !== this.slots) $('slots').innerHTML = this.slots = slots;
    this.set('held', s.hand ? `Carrying ${s.hand.item ? tagged(s.hand.item, g.sim.heldName(s.hand)) : g.sim.heldName(s.hand)}${s.hand.item === 'brick' ? ' · Cut into chips at a cutting table' : s.hand.item && ITEMS[s.hand.item].pocket ? ' · V to pocket' : ''}` : '');
    const heat = g.localHeat(); this.set('law', g.cuffing > 0.1 ? 'Being cuffed. Break away!' : g.wanted ? `Wanted ${'★'.repeat(g.wanted)}` : heat > 35 ? `Police heat is ${heat > 65 ? 'very high' : 'high'} here` : '');
    this.tone('law', g.cuffing > 0.1 || g.wanted ? 'bad' : 'goal');
    // Animated & audible police dispatch countdown banner.
    const dp = activeDispatch(g), box = $('dispatch');
    if (box) {
      if (dp) {
        box.hidden = false;
        const crit = dp.left <= 5, warn = !crit && dp.left <= 10;
        box.className = crit ? 'crit' : warn ? 'warn' : '';
        this.set('dpLabel', dp.label);
        this.set('dpTime', `${dp.left.toFixed(1)}s`);
        this.set('dpSub', dp.sub);
        ($('dpFill') as HTMLElement).style.width = `${clamp((dp.left / Math.max(1, dp.total)) * 100, 0, 100)}%`;
        const mk = dp.mods.map(m => `${m.good ? '+' : '-'}${m.label}`).join('|');
        if (mk !== this.dpModsKey) {
          this.dpModsKey = mk;
          $('dpMods').innerHTML = dp.mods.map(m => `<span class="dp-mod ${m.good ? 'good' : 'bad'}">${m.label.replace(/[&<>]/g, x => `&#${x.charCodeAt(0)};`)}</span>`).join('');
        }
        // Accelerating audible countdown ticks: 1 Hz (>10s) -> 2 Hz (<=10s) -> 4 Hz + alert pulse (<=5s).
        const nowMs = performance.now(), gap = crit ? 250 : warn ? 500 : 1000;
        if (nowMs - this.dpTick >= gap) {
          this.dpTick = nowMs;
          g.sfx('tick', crit ? 0.85 : warn ? 0.6 : 0.35);
          if (crit && Math.floor(dp.left) !== Math.floor(dp.left + 0.25)) g.sfx('alert', 0.45);
        }
      } else if (!box.hidden) {
        box.hidden = true;
        box.className = '';
        this.dpModsKey = '';
      }
    }
    const notes = SCREENS.flatMap(f => f.hud?.(g) ?? []).map(n => `<span class="${n.tone ?? 'plain'}">${n.text.replace(/[&<>]/g, x => `&#${x.charCodeAt(0)};`)}</span>`).join(''); if (notes !== this.notes) $('notes').innerHTML = this.notes = notes;
    const w = s.raid ? { ...g.city.corners[g.city.lots[lotOf(s.raid.biz)].corner], label: `Raid at ${g.sim.lotName(s.raid.biz)}${s.raid.active ? '' : `, ${Math.ceil(s.raid.eta)}h`}` } : g.waypoint;
    this.set('way', w ? `${w.label}, ${Math.round(Math.hypot(w.x - g.player.x, w.z - g.player.z))} m` : ''); this.tone('way', s.raid ? 'bad' : 'goal');
    this.map.mini($<HTMLCanvasElement>('mini'), g);
    document.body.classList.toggle('at-wheel', (!!g.driving || !!g.riding) && !g.drone.on);
    const key = (k: string, t: string) => `<kbd>${k}</kbd>${t.replace(/[&<>]/g, x => `&#${x.charCodeAt(0)};`)}`;
    const t: { label: string; alt?: { label: string }; extra?: { label: string } } | null | undefined = g.riding ? rideKeys(g) : g.target, html = g.mini ? '' : g.drone.on ? `${key('F', 'Recall')} Battery ${Math.round(g.drone.power * 100)}%` : g.driving ? (Math.abs(g.driving.speed) < 2 ? key('E', SPECS[g.driving.kind].bike ? 'Get off' : 'Get out') : '')
      : g.ghost ? key('Click', g.ghostOk ? 'Place it here' : powerShort(g.sim, g.ghost.lot, g.ghost.kind) ? 'Not enough power here' : 'No room here') + `<small>${key('R', 'Turn it')}</small>` : t ? key('E', t.label) + (t.alt ? `<small>${key('X', t.alt.label)}</small>` : '') + (t.extra ? `<small>${key('Z', t.extra.label)}</small>` : '') : s.hand ? key('G', 'Put down') + `<small>${key('Click', s.hand.furn ? 'Take it inside a place you own' : 'Throw')}</small>` : '';
    if ($('prompt').innerHTML !== html) $('prompt').innerHTML = html;
  }
}
