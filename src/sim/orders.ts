import { money } from '../core/money';
import { laidUp } from './crew';
import type { Feature } from './features';
import { errandOf } from './fronts';
import { COFFEE, HAIRCUT, WASH, dish, type DishId } from './needs';
import { onRoad } from './routes';
import type { Person, Role, Sim } from './sim';
import { answerRaise, bodyOf, buyCoffee, buyMeal, cleanUp, kitchens, mealOf, nightOff, resting } from './wellbeing';

/**
 * Standing orders: what gets done for crew without the player asking each time. One order covers the whole crew, and any
 * line of work can have its own instead. Everything is carried out by the hour with the same calls as the buttons on a
 * crew card, so it costs the same and does the same.
 */
export type Section = Exclude<Role, 'idle'>;
export interface Order {
  food: 'none' | 'coffee' | 'meals';
  /** Energy at or below which somebody is sent home for the night, or 0 for never. */ rest: 0 | 25 | 35;
  /** What to say to somebody who wants more pay. */ pay: 'ask' | 'pay' | 'off' | 'no';
  /** Send them for a wash and a haircut when their clothes need it. */ looks: boolean;
}
export interface Orders {
  all: Order; own: Partial<Record<Section, Order>>;
  /** Most to spend in a day, or 0 for no limit. */ limit: number;
  /** Since this morning. */ spent: number; nights: number; /** Whether the player has been told today that something couldn't be paid for. */ told: boolean;
}

export const ORDERS = {
  /** Crew on the payroll before the page is offered. */ from: 3,
  /** Energy at or below which food or coffee is brought, and at which a coffee has stopped being worth it. */ hungry: 50, cups: 3,
  limits: [50, 200, 600, 0],
};
export const SECTIONS: Record<Section, string> = { operator: 'Operators', runner: 'Runners', guard: 'Guards', manager: 'Managers', hacker: 'Hackers' };
export const SECTION_KEYS = Object.keys(SECTIONS) as Section[];
/** The meal whose boost helps with the job. */
export const DISH_FOR: Record<Section, DishId> = { operator: 'noodles', runner: 'pancakes', guard: 'steak', manager: 'pie', hacker: 'noodles' };

const none = (): Order => ({ food: 'none', rest: 0, pay: 'ask', looks: false });
export const ordersOf = (sim: Sim): Orders => sim.state.x.orders;
/** The order somebody comes under. */
export const orderFor = (sim: Sim, p: Person): Readonly<Order> => { const o = ordersOf(sim); return (p.crew && p.crew !== 'idle' && o.own[p.crew]) || o.all; };
/** Whether anything at all is done for them. */
export const covered = (sim: Sim, p: Person) => { const o = orderFor(sim, p); return o.food !== 'none' || !!o.rest || o.pay !== 'ask' || o.looks; };
/** Changes the whole crew's order, or one line of work's. */
export function setOrder(sim: Sim, section: Section | null, change: Partial<Order>) { const o = ordersOf(sim); Object.assign(section ? (o.own[section] ??= { ...o.all }) : o.all, change); }
/** Gives a line of work an order of its own, starting from the whole crew's, or puts it back under that. */
export function setOwn(sim: Sim, section: Section, own: boolean) { const o = ordersOf(sim); if (own) o.own[section] ??= { ...o.all }; else delete o.own[section]; }

/** Somebody doing the same job in the same place is already home, so this one waits their turn and the work goes on. */
const covering = (sim: Sim, p: Person) => !sim.crew().some(q => q !== p && q.post === p.post && q.crew === p.crew && resting(sim, q));

function serve(sim: Sim, p: Person) {
  const o = orderFor(sim, p), O = ordersOf(sim);
  const sendHome = () => { if (!covering(sim, p) || !nightOff(sim, p).ok) return false; O.nights++; return true; };
  /** Spends on them if the day's limit and the cash allow. */
  const spend = (cost: number, buy: () => unknown) => {
    if ((O.limit && O.spent + cost > O.limit) || sim.state.dirty < cost) {
      if (!O.told) { O.told = true; sim.say(sim.state.dirty < cost ? 'Standing orders: not enough cash to look after everybody' : `Standing orders: today's ${money(O.limit)} is spent`, 'bad'); }
      return;
    }
    const was = sim.state.dirty; buy(); O.spent += was - sim.state.dirty;
  };
  if (bodyOf(sim, p).waiting) {
    if (o.pay === 'off') sendHome();
    else if (o.pay !== 'ask') answerRaise(sim, p, o.pay === 'pay');
  }
  if (resting(sim, p)) return;
  if (o.rest && bodyOf(sim, p).energy <= o.rest && sendHome()) return;
  if (o.food !== 'none' && kitchens(sim) && bodyOf(sim, p).energy <= ORDERS.hungry) {
    if (o.food === 'coffee') { if (bodyOf(sim, p).cups < ORDERS.cups) spend(COFFEE, () => buyCoffee(sim, p)); }
    else if (!mealOf(sim, p)) { const id = DISH_FOR[p.crew as Section]; spend(dish(id).cost, () => buyMeal(sim, p, id)); }
  }
  if (o.looks && bodyOf(sim, p).clean < 0.6) spend(WASH + HAIRCUT, () => cleanUp(sim, p));
}

export const orders = {
  fresh: (): Orders => ({ all: none(), own: {}, limit: 200, spent: 0, nights: 0, told: false }),
  hour(sim) {
    const due = sim.crew().filter(p => p.crew !== 'idle' && covered(sim, p) && !laidUp(sim, p) && !onRoad(sim, p) && !errandOf(sim, p));
    // The most tired first, so they get what money and turns there are.
    for (const p of due.sort((a, b) => bodyOf(sim, a).energy - bodyOf(sim, b).energy)) serve(sim, p);
  },
  day(sim) {
    const O = ordersOf(sim);
    if (O.spent || O.nights) sim.say(`Standing orders: ${money(O.spent)} spent on your crew and ${O.nights} ${O.nights === 1 ? 'night' : 'nights'} off since yesterday`, 'info');
    O.spent = O.nights = 0; O.told = false;
  },
} satisfies Feature<Orders>;
