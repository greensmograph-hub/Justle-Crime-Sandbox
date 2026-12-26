import { WEAPONS } from '../sim/arms';
import { equip, gradeOf, gradeWord, kitOf, spare, takeBack, wageAs } from '../sim/grade';
import { money } from '../sim/sim';
import type { Screen } from './features';
import type { Row } from './panel';

/** How good somebody is as a guard, what that costs, and what can be put in their hands. */
export const gradeScreen: Screen = {
  crew(g, p) {
    const { sim } = g, held = kitOf(sim, p), say = (gear: typeof held) => `${gradeWord(gradeOf(sim, p, 'guard', gear))}, ${money(wageAs(sim, p, 'guard', gear))} a day`;
    if (p.crew !== 'guard') return [{ p: `As a guard they would be ${say(held)}.` }];
    const n = gradeOf(sim, p), mine = spare(sim, p);
    const rows: Row[] = [{ h: 'As a guard', tone: 'you', n: gradeWord(n) }, { p: `Spots about ${Math.round(n * 100)}% of police sweeps as a lookout. Rivals are slower to push in past them, and they hit harder with experience and a weapon. ${held ? `Carries your ${WEAPONS[held].name.toLowerCase()}.` : 'Carries nothing.'} Better guards want more pay.` }];
    for (const k of mine) rows.push({ label: `Hand them your ${WEAPONS[k].name.toLowerCase()}`, note: say(k), run: () => equip(sim, p, k) });
    if (!mine.length) rows.push({ tip: 'You have no weapon to hand them. Get one first, at a pawn shop for instance, then give it to them here.' });
    if (held) rows.push({ label: `Take back the ${WEAPONS[held].name.toLowerCase()}`, run: () => takeBack(sim, p) });
    return rows;
  },
};
