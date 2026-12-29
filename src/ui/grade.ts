import { WEAPONS } from '../sim/arms';
import { equip, equipFromStock, gradeOf, gradeWord, gunsInStock, kitOf, spare, takeBack, wageAs } from '../sim/grade';
import { money } from '../sim/sim';
import type { Screen } from './features';
import type { Row } from './panel';

/** How good somebody is as a guard, what that costs, and what can be put in their hands. */
export const gradeScreen: Screen = {
  crew(g, p) {
    const { sim } = g, held = kitOf(sim, p), say = (gear: typeof held) => `${gradeWord(gradeOf(sim, p, 'guard', gear))}, ${money(wageAs(sim, p, 'guard', gear))} a day`;
    if (p.crew !== 'guard') return [{ p: `As a guard they would be ${say(held)}.` }];
    const n = gradeOf(sim, p), mine = spare(sim, p), stockGuns = gunsInStock(sim, p);
    const rows: Row[] = [{ h: 'As a guard', tone: 'you', n: gradeWord(n) }, { p: `Spots about ${Math.round(n * 100)}% of police sweeps as a lookout. Rivals are slower to push in past them, and they hit harder with experience and a weapon. ${held ? `Carries your ${WEAPONS[held].name.toLowerCase()}.` : 'Carries nothing.'} Better guards want more pay.` }];
    if (stockGuns > 0 && held !== 'pistol') rows.push({ icon: 'guns', label: `Issue pistol from stock (${stockGuns} available)`, main: !held, note: say('pistol'), run: () => equipFromStock(sim, p) });
    for (const k of mine) rows.push({ label: `Hand them your ${WEAPONS[k].name.toLowerCase()}`, note: say(k), run: () => equip(sim, p, k) });
    if (!mine.length && !stockGuns) rows.push({ tip: 'You have no weapons in stock. Buy one at a pawn shop, or bring in a crate of guns from the rail armory, docks, or county bikers.' });
    if (held) rows.push({ label: `Take back the ${WEAPONS[held].name.toLowerCase()}`, run: () => takeBack(sim, p) });
    return rows;
  },
};
