import { WEAPONS } from '../sim/arms';
import { equip, gradeOf, gradeWord, kitOf, spare, takeBack, wageAs } from '../sim/grade';
import { money } from '../sim/sim';
import type { Screen } from './features';
import type { Row } from './panel';

/** What a guard can be bought: the cheapest of each sort, since another of the same sort does no better. */
const SOLD = (['melee', 'gun'] as const).map(slot => (Object.keys(WEAPONS) as (keyof typeof WEAPONS)[]).filter(k => k !== 'cutters' && WEAPONS[k].price && WEAPONS[k].slot === slot).sort((a, b) => WEAPONS[a].price - WEAPONS[b].price)[0]);

/** How good somebody is as a guard, what that costs, and what can be put in their hands. */
export const gradeScreen: Screen = {
  crew(g, p) {
    const { sim } = g, held = kitOf(sim, p), say = (gear: typeof held) => `${gradeWord(gradeOf(sim, p, 'guard', gear))}, ${money(wageAs(sim, p, 'guard', gear))} a day`;
    if (p.crew !== 'guard') return [{ p: `As a guard they would be ${say(held)}.` }];
    const n = gradeOf(sim, p), sold = SOLD.filter(k => !held || WEAPONS[k].slot !== WEAPONS[held].slot);
    const rows: Row[] = [{ h: 'As a guard', tone: 'you', n: gradeWord(n) }, { p: `Spots about ${Math.round(n * 100)}% of police sweeps as a lookout. Rivals are slower to push in past them, and they hit harder with experience and a weapon. ${held ? `Carries your ${WEAPONS[held].name.toLowerCase()}.` : 'Carries nothing.'} Better guards want more pay.` }];
    for (const k of spare(sim, p)) rows.push({ label: `Hand them your ${WEAPONS[k].name.toLowerCase()}`, note: say(k), run: () => equip(sim, p, k) });
    for (const k of sold) rows.push({ label: `Buy them a ${WEAPONS[k].name.toLowerCase()}`, note: `${money(WEAPONS[k].price)} · ${say(k)}`, off: sim.state.dirty < WEAPONS[k].price, run: () => equip(sim, p, k, true) });
    if (held) rows.push({ label: `Take back the ${WEAPONS[held].name.toLowerCase()}`, run: () => takeBack(sim, p) });
    return rows;
  },
};
