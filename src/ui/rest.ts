import type { Game } from '../game/game';
import { REST, me, restedAfter, untilMorning, type RestSpot } from '../sim/needs';
import { clock } from '../sim/schedule';
import type { Panel, Row } from './panel';

/** 7:30 PM, from an hour of the day that may run past midnight. */
const time = (at: number) => { const h = Math.floor(at % 24 + 1e-6), min = Math.floor((at % 1) * 60 + 1e-6); return clock(h).replace(' ', `:${String(min).padStart(2, '0')} `); };

/** The little menu on a bed or a sofa: how long, and how you will get up. */
export function openRest(g: Game, panel: Panel, spot: RestSpot) {
  const { sim } = g, bed = spot === 'bed', morning = untilMorning(sim.state.hour);
  // At night a bed offers to sleep through to morning. A sofa starts at an hour.
  let hours = !bed ? 1 : morning <= REST.bed.most ? morning : 8;
  panel.open(() => {
    const s = sim.state, was = me(sim).energy, up = restedAfter(was, s.health, spot, hours), most = REST[spot].most, at = s.hour + hours;
    const pick = (n: number) => () => { hours = n; };
    const meter = (label: string, from: number, to: number, tone: 'you' | 'cash') => ({ label, n: to, of: 100, value: `${Math.round(from)} → ${Math.round(to)}`, tone });
    const rows: Row[] = [
      { total: time(at) },
      { seg: [...(bed ? [1, 2, 4, 8] : [1, 2, 4, 6]).map(n => ({ label: `${n}h`, on: hours === n, run: pick(n) })), ...(bed ? [{ label: 'Till 7 AM', on: hours === morning, run: pick(morning) }] : [])] },
      { row: [{ label: '− 1 hour', off: hours <= 1, run: pick(Math.max(1, Math.ceil(hours) - 1)) }, { label: '+ 1 hour', off: hours >= most, run: pick(Math.min(most, Math.floor(hours) + 1)) }] },
      { meters: [meter('Energy', was, up.energy, 'you'), meter('Health', s.health, up.health, 'cash')] },
      { label: bed ? 'Sleep' : 'Rest', note: `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h · wake ${time(at)}${at >= 24 ? ' tomorrow' : ''}`, main: true, run: () => { panel.close(); g.sleep(spot, hours); } },
    ];
    return { title: bed ? 'Bed' : 'Sofa', sub: `It is ${time(s.hour)}`, tone: 'you', single: true, rows };
  });
}
