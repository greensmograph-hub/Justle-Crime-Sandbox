import { beat } from '../game/posts';
import type { Game } from '../game/game';
import { crewMaySpray, letCrewSpray } from '../sim/grow';
import { chainText, giveChain, isMachine, assigned, HANDFUL, isRack, jobOf, looksAfter, onDuty, racksOf, roomForCrew, toggleStation } from '../sim/posts';
import { ASSIGN, FURN } from '../sim/data';
import type { Biz, Person, Sim } from '../sim/sim';
import type { Row } from './panel';

/** How full a place is, in words. */
export function crewThere(sim: Sim, b: Biz) {
  const n = onDuty(sim, b.lot).length, room = roomForCrew(sim, b);
  return `${n} of ${room} crew${n > room ? ', draws agents' : ''}`;
}
export function crowdNote(sim: Sim, lot: number) {
  const b = sim.bizAt(lot); return b && onDuty(sim, lot).length > roomForCrew(sim, b) ? ' That is more people than this place can hide, and the agents will notice.' : '';
}
/** On a worker's card: the line of machines, or the single machines and racks, that are theirs. */
export function workRows(g: Game, p: Person): Row[] {
  const { sim } = g; if (p.crew !== 'operator' && p.crew !== 'runner' && p.crew !== 'manager') return [];
  const here = sim.state.furn.filter(f => f.lot === p.post), counts: Record<string, number> = {};
  const stations = here.filter(f => isRack(f) || (p.crew === 'operator' && isMachine(f))).map(f => {
    const n = here.filter(o => o.kind === f.kind).length, i = (counts[f.kind] = (counts[f.kind] ?? 0) + 1);
    return { f, name: n > 1 ? `${FURN[f.kind].name} ${i}` : FURN[f.kind].name };
  });
  const rows: Row[] = [];
  if (p.crew === 'operator') {
    const j = jobOf(sim, p), chains = ASSIGN.chains.filter(c => c.id === j?.chain || c.makes.every(k => here.some(f => f.kind === k)));
    rows.push({ h: 'Works on', n: beat(g, p).work.length }, { tip: `One worker can get round to ${HANDFUL} machines.` }, { label: 'Every machine here', on: !j, run: () => { giveChain(sim, p, null); return `${p.first} looks after everything.`; } },
      ...chains.map(c => ({ label: c.name, note: chainText(c.makes), on: j?.chain === c.id, run: () => { giveChain(sim, p, c.id); return `${p.first} runs the line.`; } })));
    if (here.some(f => f.kind === 'planter')) {
      const on = crewMaySpray(sim, p.post), stock = sim.bizAt(p.post)?.store.fert ?? 0;
      rows.push({ label: 'Spray the plants from the racks', note: `one can a plant each day · ${stock} on the racks`, on, run: () => { letCrewSpray(sim, p.post, !on); return on ? 'No more spraying here.' : 'Operators here will spray from the racks.'; } });
    }
  }
  if (stations.length) {
    const racks = racksOf(sim, p), j = jobOf(sim, p), picked = (id: number) => !!j?.at?.includes(id);
    rows.push({ h: p.crew === 'operator' ? 'Or pick machines and racks' : 'Works from' },
      ...stations.map(({ f, name }) => ({ label: name, on: isRack(f) ? picked(f.id) : !!j && assigned(sim, p, f), note: isRack(f) ? (racks.includes(f) ? 'fetches and stores here' : '') : assigned(sim, p, f) && !looksAfter(sim, p, f) ? 'more than they can get round to' : f.done ? 'ready to empty' : f.left > 0 ? `running, ${Math.ceil(f.left)}h left` : 'standing idle', run: () => { toggleStation(sim, p, f.id); return 'Changed.'; } })));
    if (here.some(isRack)) rows.push({ p: 'Racks in one place share their stock. Picking one decides where they stand.' });
  }
  return rows;
}
