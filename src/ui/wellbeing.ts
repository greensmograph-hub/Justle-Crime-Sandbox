import type { Game } from '../game/game';
import { COFFEE, DISH_KEYS, ENERGY, HAIRCUT, WASH, dish, fatigueOf, rankOf } from '../sim/needs';
import { covered } from '../sim/orders';
import { shiftOf } from '../sim/schedule';
import { money, type Person } from '../sim/sim';
import { WELLBEING, answerRaise, bodyOf, buyCoffee, buyMeal, cleanUp, hasCot, howText, kitchens, mealOf, nightOff, resting, styleFor, tiredness, treat } from '../sim/wellbeing';
import type { Screen } from './features';
import type { Row } from './panel';

/** Somebody who never goes home wants something done about it. At the top of their card. */
export function raiseRows(g: Game, p: Person): Row[] {
  const { sim } = g; if (!bodyOf(sim, p).waiting) return [];
  return [{ h: 'Wants a word', tone: 'bad' }, { p: `"I'm here day and night. Pay me for it, or let me sleep."` },
    { row: [{ label: `Pay ${Math.round(WELLBEING.raise * 100)}% more`, run: () => answerRaise(sim, p, true) }, { label: 'Night off', run: () => nightOff(sim, p) }, { label: 'No', run: () => answerRaise(sim, p, false) }] }];
}

function crewRows(g: Game, p: Person): Row[] {
  const { sim } = g, b = bodyOf(sim, p), t = fatigueOf(b.energy), f = mealOf(sim, p), cash = sim.state.dirty, all = shiftOf(sim, p) === 'all', shut = !kitchens(sim), look = styleFor(sim, p);
  return [{ h: 'Energy and style', tone: 'you' },
    { meters: [{ label: ['Rested', 'Tired', 'Worn out'][t], n: b.energy, of: 100, value: `${Math.round(b.energy)}`, tone: t === 2 ? 'bad' : t ? 'goal' : 'you' }] },
    { chips: [f ? { text: `${dish(f.id).boost} ${Math.ceil(f.left)}h`, tone: 'cash' } : { text: 'No meal boost' }, { text: `Style ${look} · ${rankOf(look).name}` }, { text: `Clothes ${Math.round(b.clean * 100)}% clean`, tone: b.clean < 0.6 ? 'bad' : undefined }, ...(b.raise ? [{ text: `Paid ${Math.round(WELLBEING.raise * 100)}% extra`, tone: 'goal' as const }] : [])] },
    { tip: `Below ${ENERGY.tired} energy they work slower, spoil part of a batch, fight worse and draw more heat. ${all ? (hasCot(sim, p) ? 'There is a bed or sofa for them at work, so they get enough sleep.' : 'Around the clock wears them out in about three days. A bed or sofa where they work, or a night off, puts it right. One bed is enough for one person, and yours at home doesn\'t count.') : 'They sleep between shifts.'}` },
    ...(covered(sim, p) ? [{ chips: [{ text: 'On standing orders', tone: 'you' as const }] }] : []),
    ...(resting(sim, p) ? [] : [{ label: 'Give them a night off', note: b.energy > 85 ? 'They are not tired' : `${WELLBEING.off} hours of sleep, and nobody does their work`, off: b.energy > 85, run: () => nightOff(sim, p) }]),
    { label: 'Bring them a coffee', note: shut ? 'Nowhere is open' : `${money(COFFEE)} · energy +${Math.round(ENERGY.coffee * ENERGY.wear ** b.cups)}`, off: shut || cash < COFFEE || b.energy > 95, run: () => buyCoffee(sim, p) },
    { row: DISH_KEYS.map(id => ({ label: dish(id).name, note: `${money(dish(id).cost)} · ${dish(id).boost}`, off: shut || cash < dish(id).cost, run: () => buyMeal(sim, p, id) })) },
    { tip: `Each meal does for them what it does for you, for a few hours. ${DISH_KEYS.map(id => `${dish(id).boost}: ${dish(id).does}`).join('. ')}.` },
    { label: 'Send them for a wash and a haircut', note: `${money(WASH + HAIRCUT)} · a runner who looks sharp gets ${Math.round(WELLBEING.sharp * 100)}% more, a filthy one ${Math.round(WELLBEING.scruffy * 100)}% less`, off: cash < WASH + HAIRCUT, run: () => cleanUp(sim, p) }];
}

const coffee = (g: Game, p: Person): Row => { const { sim } = g, had = sim.state.x.wellbeing.treats[p.id] === sim.state.day, shut = !kitchens(sim); return { label: 'Buy them a coffee', note: had ? 'They have had one today' : shut ? 'Nowhere is open' : `${money(COFFEE)} · Trust +${tiredness(sim, p) ? WELLBEING.needed : WELLBEING.coffee}`, off: had || shut || sim.state.dirty < COFFEE, run: () => treat(sim, p) }; };

/** The player's needs, for everybody else. */
export const wellbeingScreen: Screen = {
  crew: (g, p) => crewRows(g, p),
  about: (g, p) => (p.crew ? [] : [{ h: 'How they are', tone: 'you' }, { p: howText(g.sim, p) }]),
  talk: (g, p) => (p.crew ? [] : [coffee(g, p)]),
  shop: (g, b, p) => (b.faction === -1 ? [coffee(g, p)] : []),
};
