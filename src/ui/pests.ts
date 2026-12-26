import type { Game } from '../game/game';
import { vermin } from '../game/pests';
import { money } from '../core/money';
import { flatAt } from '../sim/landlord';
import { PESTS, infestedOwned, kindOfPlace, onPestDuty, opened, pestWork, pestsOf, sendPestControl, setPestDuty, takeCall } from '../sim/pests';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Row } from './panel';

const mark = (g: Game, place: number) => { const p = lotPoint(g.city.lots[lotOf(place)], 0.8); g.waypoint = { x: p.x, z: p.z, label: g.sim.lotName(place) }; };
const shown = (g: Game) => g.sim.state.x.unlocks.all || pestsOf(g.sim).seen;

/** Pest control: what needs spraying, who has called, and the crew who can go. */
export const pestsScreen: Screen = {
  page: {
    Empire(g) {
      if (!shown(g)) return [];
      const { sim } = g, P = pestsOf(sim), mine = infestedOwned(sim), cans = sim.state.bag.bugspray;
      const rows: Row[] = [{ h: 'Pest control', tone: 'goal', n: `${cans} ${cans === 1 ? 'can' : 'cans'}` }, { tip: 'Press B to take out the sprayer, hold the left button and fog the area they are in. One can does a whole place. Corner stores and garden supplies sell the spray.' }];
      for (const place of mine) rows.push({ label: sim.lotName(place), note: 'yours, has pests', run: () => { mark(g, place); return 'Marked on your map.'; } });
      for (const c of P.calls) rows.push({ label: `${c.who}, ${sim.lotName(c.place)}`, note: `${kindOfPlace(sim, c.place).toLowerCase()} · ${money(c.pay)} · ${c.taken ? 'you said yes' : 'take the job'} · ${c.due - sim.state.day + 1} ${c.due === sim.state.day ? 'day' : 'days'} left`, run: () => { mark(g, c.place); return c.taken ? 'Marked on your map.' : takeCall(sim, c.place); } });
      if (!mine.length && !P.calls.length) rows.push({ p: 'Nobody needs you today.' });
      return rows;
    },
  },
  crew(g, p) {
    if (!shown(g)) return [];
    const { sim } = g, on = onPestDuty(sim, p), out = pestsOf(sim).errands[p.id];
    const rows: Row[] = [{ h: 'Pest control', tone: 'goal', ...(on && { n: 'on the job' }) }];
    rows.push({ label: on ? 'Take them off pest control' : 'Keep them on pest control', note: on ? 'They go back to their usual work only' : `Your places first, then calls. ${PESTS.hours} hours each, a can a time`, run: () => setPestDuty(sim, p, !on) });
    if (out) rows.push({ p: `Out spraying ${sim.lotName(out.place)}.` });
    else for (const place of pestWork(sim).slice(0, 5)) rows.push({ label: `Send to ${sim.lotName(place)}`, note: sim.bizAt(place)?.faction === 0 || flatAt(sim, place) ? 'yours' : 'a paying call', run: () => sendPestControl(sim, p, place) });
    return rows;
  },
  hud(g) {
    const here = vermin(g).find(v => !v.die && g.roomAt(g.player.x, g.player.z, g.player.y)?.lot === v.place);
    return here ? [{ text: g.sim.state.bag.bugspray || opened(g.sim, here.place) ? 'Pests here. B takes out the sprayer' : 'Pests here', tone: 'goal' }] : [];
  },
};
