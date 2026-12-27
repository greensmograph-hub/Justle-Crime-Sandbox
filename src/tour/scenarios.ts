import { aftermath, standing, warNow } from '../sim/war';
import { afterTheWar } from './afterwar';
/**
 * Bite-sized games on the test tour: a set start, one goal and the ordinary rules. The tasks along the way are tour checks
 * that tick themselves off, and you mark each as working or broken. To add one for the next chain, add it to SCENARIOS.
 */
import { forSale } from '../sim/landlord';
import { cleanersAt, dirtAt, dirtWord, hasTool, setDirt } from '../sim/dirt';
import { pestsAt } from '../sim/pests';
import { standOne } from '../game/dolly';
import { loadOf } from '../sim/dolly';
import { money } from '../core/money';
import { LEVELS, flash } from '../sim/flash';
import { isStraight } from '../sim/straight';
import type { Sim } from '../sim/sim';
import { EXPORT, introduce, keeper, yardOf } from '../sim/exporter';
import { lotPoint, outwardYaw } from '../world/city';
import { add } from '../sim/bicycles';
import { goodsOf, lookOf, openCorner, pitchAt, worked } from '../sim/corners';
import { pushIn } from '../sim/pressure';
import { back, backed, bossOfCrew, riseOf, stageName, stageUp } from '../sim/rise';
import { borders } from '../sim/rivals';
import { giveWeapon } from '../sim/arms';
import { GANGS, JEWELRY } from '../sim/data';
import { seeCrew } from '../sim/unlocks';
import { nameWord } from '../sim/racing';
import { atHome, byCorner, byCrew, byRaces, raceNight, type Check, type Jump } from './checks';
import { face, front, furnish, home, own, owner, shop, shops, stand, standBy } from './stage';
import type { Marks } from './store';

export interface Task extends Check { done(sim: Sim): boolean }
export interface Scenario {
  id: string; title: string; brief: string;
  /** What you begin with, as the player reads it. */ kit: string;
  goal: { text: string; want: number; have(sim: Sim): number; show(n: number): string; /** Days a run that is going well should take. Not a limit. */ par: number };
  start: Jump; tasks: Task[];
  /** The numbers to judge the balance by. */ numbers(sim: Sim): [string, string][];
}

const stat = (sim: Sim, k: string) => sim.state.stats[k] ?? 0;
const planters = (sim: Sim) => sim.state.furn.filter(f => f.kind === 'planter' && sim.bizAt(f.lot)?.faction === 0);
const covered = (sim: Sim) => planters(sim).some(p => sim.has(p.lot, 'fan') && (sim.has(p.lot, 'filter') || sim.has(p.lot, 'camera')));
const task = (scenario: string, id: string, title: string, todo: string, expect: string, done: Task['done']): Task => ({ id: `${scenario}.${id}`, group: 'Scenario', title, todo, expect, done });

const FLASH_GOAL = 500, show = (id: string, title: string, todo: string, expect: string, done: Task['done']) => task('flash', id, title, todo, expect, done);
const reno = (id: string, title: string, todo: string, expect: string, done: Task['done']) => task('reno', id, title, todo, expect, done);
const RENT_GOAL = 1000, land = (id: string, title: string, todo: string, expect: string, done: Task['done']) => task('land', id, title, todo, expect, done);
const WEED_GOAL = 5000, weed = (id: string, title: string, todo: string, expect: string, done: Task['done']) => task('weed', id, title, todo, expect, done);
const SHINE_GOAL = 3000, shine = (id: string, title: string, todo: string, expect: string, done: Task['done']) => task('shine', id, title, todo, expect, done);
/** The place of the player's that the still stands in. */
const stillLot = (sim: Sim) => sim.state.furn.find(f => f.kind === 'still' && sim.bizAt(f.lot)?.faction === 0)?.lot ?? -1;
const CORNER_GOAL = 3000, corner = (id: string, title: string, todo: string, expect: string, done: Task['done']) => task('corner', id, title, todo, expect, done);
const RACE_GOAL = 1000, race = (id: string, title: string, todo: string, expect: string, done: Task['done']) => task('race', id, title, todo, expect, done);
const crew = (id: string, title: string, todo: string, expect: string, done: Task['done']): Task => task('crew', id, title, todo, expect, done);
const order = (id: string, title: string, todo: string, expect: string, done: Task['done']): Task => task('order', id, title, todo, expect, done);
const clean = (id: string, title: string, todo: string, expect: string, done: Task['done']): Task => task('clean', id, title, todo, expect, done);
const dirtyShopOf = (s: Sim) => s.state.biz.find(b => b.faction === 0 && b.status === 'owned' && b.lot !== s.city.home && b.lot < 1000);
/** How far the furthest street crew the player backs has got: 0 for a corner crew, 2 for a small gang. */
const furthest = (s: Sim) => backed(s).reduce((n, { c, r }) => (c.hustle ? n : Math.max(n, r.stage)), 0);
const war = (id: string, title: string, todo: string, expect: string, done: Task['done']): Task => task('war', id, title, todo, expect, done);
const after = (id: string, title: string, todo: string, expect: string, done: Task['done']): Task => task('after', id, title, todo, expect, done);
export const SCENARIOS: Scenario[] = [
  {
    id: 'weed', title: 'Grow house',
    brief: `One planter at home, a little cash and a few people who will deal with you. Turn it into a grow that sells ${money(WEED_GOAL)} of weed, any way you like. The tasks walk the whole chain, in whatever order suits you.`,
    kit: '$800 in your pocket, a half-grown planter, a bagging table, supplies for the next crop, a hand truck by the door, an old bicycle with a basket outside, three shops that will buy (your cousin\'s bar is one) and two people ready to work for you, and taxis you can wave down or call from the phone\'s Map. Rival gangs are calm. Police, mold, pests and thieves behave as usual.',
    goal: { text: `Sell ${money(WEED_GOAL)} of weed`, want: WEED_GOAL, have: s => stat(s, 'weedCash'), show: money, par: 20 },
    start: {
      locked: true, options: { rivals: 0, cash: 800 },
      sim: s => {
        // The place starts clean. Pests can still turn up after a few days, as anywhere.
        s.state.x.pests.clear[s.city.home] = s.state.day + 4;
        furnish(s, s.city.home, 'bagger');
        // Two more shops near home that take weed, on top of the cousin's bar.
        for (const b of shops(s, (b, k) => ['corner', 'laundry', 'barber', 'diner'].includes(k) && b.status === 'free' && !isStraight(s, b) && owner(s, b).rel < 8).slice(0, 2)) { const p = owner(s, b); p.rel = s.trustFor('deal', p) + 2; p.met = true; }
        const at = lotPoint(home(s), 0), gap = (lot: number) => { const q = lotPoint(s.city.lots[lot], 0); return (q.x - at.x) ** 2 + (q.z - at.z) ** 2; };
        for (const p of s.state.people.filter(q => q.job === 'street' && !q.crew && q.lot < 1000).sort((a, b) => gap(a.lot) - gap(b.lot)).slice(0, 2)) { p.rel = s.trustFor('hire', p) + 2; p.met = true; }
      },
      place: g => {
        atHome(g); face(g, g.furnPoint(g.sim.state.furn.find(f => f.kind === 'planter' && f.lot === g.city.home)!));
        const p = g.player, side = 1.2, out = 2.2, c = Math.cos(p.yaw), n = Math.sin(p.yaw); standOne(g, p.x + c * side - n * out, p.z - n * side - c * out, p.y, p.yaw + 0.5);
        const kerb = front(home(g.sim), 2.6, 3); add(g.sim, { grade: 0, x: kerb.x, z: kerb.z, yaw: outwardYaw(home(g.sim)) + Math.PI / 2, fit: { frame: 5, basket: true } });
        const garden = shops(g.sim, (_, k) => k === 'garden')[0];
        if (garden) g.waypoint = { ...lotPoint(g.sim.lot(garden), 0), label: 'Garden supply: soil, seeds, water' };
      },
    },
    tasks: [
      weed('plant', 'Plant a crop', 'Empty your planter when it is ready, then load it with soil, seeds and water. Plant by hand if you like.', 'The planting game runs, the plant shows as growing with hours left, and the grow light comes on.', s => stat(s, 'sown') > 0),
      weed('spray', 'Spray a plant', 'Buy fertilizer spray at the garden supply, then look at a growing plant and press Z: pump the bottle and mist the leaves.', 'The mist game runs and takes hours off the crop. The plant says "Sprayed today", and a second spray that day burns it.', s => stat(s, 'sprayed') > 0),
      weed('wheels', 'Fetch supplies on the hand truck', 'Push the hand truck by your door to the garden supply (it is marked) and buy two or more crates.', 'What you buy goes straight on it, and one trip brings home what took four.', s => s.state.x.dolly.list.some(t => loadOf(s, t).length > 1)),
      weed('taxi', 'Take a taxi', 'Wave down one with a lit roof sign, or call one on the phone (Tab, Map). Pick a place on the map and ride or skip there.', 'You see the fare before you agree. A loaded hand truck or a crate in your arms won\'t go in, but what is in your pockets will. Tip well if the driver notices it.', s => stat(s, 'taxiRides') > 0),
      weed('harvest', 'Harvest and trim', 'Keep the soil watered, sleep the days away, then trim and collect.', 'You get about 26 weed a planter, more for good work, less if it went dry or moldy. The light bill shows each morning.', s => stat(s, 'picked') > 0),
      weed('bag', 'Bag it up', 'Put 8 weed in the bagging table. Bag it by hand if you like, then collect.', 'An hour later you have 8 bags of bagged weed, marked Noticed. Bags pay more than loose bud, and people on the street buy them.', s => stat(s, 'weedBagged') > 0),
      weed('shop', 'Sell to a shop', 'Take weed to your cousin\'s bar, or another shop that knows you, and sell it.', 'They take what they have room for, pay cash, and want more again a day or two later.', s => stat(s, 'weedShop') > 0),
      weed('street', 'Sell on the street', 'Talk to somebody out on the pavement and sell them a bag or two. Try loose bud on somebody too.', 'The offer says how showy the product is and how risky the sale. Loose bud is mostly turned down. They take one to three bags, once a day each, at street price. If somebody watching calls the police you get a warning and time to walk away. An officer who sees it wants you at once.', s => stat(s, 'weedStreet') > 0),
      weed('expand', 'Grow to four planters', 'Order more planters on your computer at home and get all four going. Rent a backroom if you want room.', 'Deliveries arrive by drone, place where there is room, and each new planter adds its own light bill.', s => planters(s).length >= 4),
      weed('protect', 'Protect the grow', 'Look under Empire (Tab) at what the place is open to. Put a fan in, plus a carbon filter or a camera.', 'The page names smell, mold, thieves and the power bill, and each drops off the list once it is covered.', covered),
      weed('operator', 'Put an operator on it', 'Hire one of the people who know you (Tab, People) and make them the operator where the planters are.', 'They water, harvest onto the racks and replant from stock, for a daily wage.', s => s.crew().some(p => p.crew === 'operator')),
      weed('runner', 'Let a runner sell', 'Put bagged weed on the racks and hire a runner to that place.', 'They carry weed to shops that trust you, bring back the cash less their cut, and can be stopped or robbed.', s => stat(s, 'weedRun') > 0),
      weed('goal', `Sell ${money(WEED_GOAL)} of weed`, 'Keep the grow running until the sales add up. Watch what it costs and what you lose.', 'The goal ticks over, and the Scenarios tab shows days taken, money in and out, and losses.', s => stat(s, 'weedCash') >= WEED_GOAL),
    ],
    numbers: s => {
      const costs = [['Supplies', 'paidSupplies'], ['Equipment', 'paidGear'], ['Grow lights', 'paidLights'], ['Wages and hiring', 'paidWages'], ['Taxis', 'paidTaxi'], ['Fines', 'paidFines']] as const, spent = costs.reduce((n, [, k]) => n + stat(s, k), 0);
      return [
        ['Weed grown', `${stat(s, 'weedGrown')}`], ['Fertilizer sprays', `${stat(s, 'sprayed')}`], ['Weed sold', `${stat(s, 'weedSold')} for ${money(stat(s, 'weedCash'))}`],
        ...costs.map(([label, k]): [string, string] => [label, money(stat(s, k))]),
        ['Sales less costs', money(stat(s, 'weedCash') - spent)], ['Cash and bank now', money(s.state.dirty + s.state.bank)],
        ['Lost to mold, pests and dry soil', `${stat(s, 'weedSpoiled')} weed`], ['Plants cut by thieves', `${stat(s, 'plantsStolen')}`], ['Taken by police', `${stat(s, 'weedSeized')} weed`],
      ];
    },
  },
  {
    id: 'reno', title: 'Fixer-upper',
    brief: 'You have a shop of your own and your flat, and both look tired. Give each a new look, any way you like. The tasks walk the whole job: materials, the work by hand, the work by crew.',
    kit: '$1,500 in your pocket, a shop that is yours, your flat, and one person ready to work for you. Rival gangs are calm.',
    goal: { text: 'Finish two renovations', want: 2, have: s => stat(s, 'renovated'), show: n => `${n}`, par: 3 },
    start: {
      locked: true, options: { rivals: 0, cash: 1500 },
      sim: s => {
        const b = own(s, shops(s, (_, k) => ['corner', 'laundry', 'video', 'diner'].includes(k))[0]);
        b.closedUntil = 0;
        const at = lotPoint(home(s), 0), gap = (lot: number) => { const q = lotPoint(s.city.lots[lot], 0); return (q.x - at.x) ** 2 + (q.z - at.z) ** 2; };
        const p = s.state.people.filter(q => q.job === 'street' && !q.crew && q.lot < 1000).sort((a, c) => gap(a.lot) - gap(c.lot))[0];
        p.rel = s.trustFor('hire', p) + 30; p.met = true;
        s.state.hour = 10;
      },
      place: g => {
        atHome(g);
        const garden = shops(g.sim, (_, k) => k === 'garden')[0];
        if (garden) g.waypoint = { ...lotPoint(g.sim.lot(garden), 0), label: 'Garden supply: paint, tiles, lumber, bricks' };
      },
    },
    tasks: [
      reno('plan', 'Plan a new look', 'Open the phone (Tab), Empire, and under "Walls and floors" pick your shop or your flat, then a look.', 'The page lists what the job takes and where to get it. Nothing on the walls changes yet.', s => stat(s, 'renoPlanned') > 0),
      reno('materials', 'Get the materials in', 'Buy crates at the garden supply and carry them to the ladder, have them sent round from the phone, or lift some off a building site.', 'The job counts them off and says when it has everything.', s => stat(s, 'renoStocked') > 0),
      reno('hand', 'Do a wall yourself', 'Go to the ladder and press E. Paint it, or lay it piece by piece.', 'One wall changes, the coat takes a few hours to set, and the place is closed until the job is done.', s => stat(s, 'renoByHand') > 0),
      reno('crew', 'Put somebody on it', 'Hire the person who knows you (Tab, People) and post them at a place with work planned. Sleep a while.', 'The walls go up one at a time without you, over about a day, and the floor last.', s => stat(s, 'renoByCrew') > 0),
      reno('goal', 'Finish two renovations', 'Do up both places. Watch what it costs, and what the shop loses while it is closed.', 'Both wear their new looks, and the shop earns again the next morning.', s => stat(s, 'renovated') >= 2),
    ],
    numbers: s => [
      ['Places done up', `${stat(s, 'renovated')}`], ['Walls and floors by hand', `${stat(s, 'renoByHand')}`], ['By crew', `${stat(s, 'renoByCrew')}`],
      ['Supplies', money(stat(s, 'paidSupplies'))], ['Wages and hiring', money(stat(s, 'paidWages'))], ['Deliveries sent round', `${stat(s, 'renoSent')}`], ['Lifted off sites', `${stat(s, 'renoLifted')}`],
      ['Cash and bank now', money(s.state.dirty + s.state.bank)],
      ],
    },
  {
    id: 'land', title: 'Landlord',
    brief: 'You have money in the bank and nothing that earns while you sleep. Walk round a run-down building, buy it, put right what is broken by hand or with your own people, pick who moves in, and collect the rent.',
    kit: '$11,000 in the bank, $1,500 in your pocket, materials for the first repairs on your racks at home, and two people ready to work for you, one for superintendent and one to put on the repairs. Rival gangs are calm. Pipes burst and tenants behave as they will.',
    goal: { text: `Take ${money(RENT_GOAL)} in rent`, want: RENT_GOAL, have: s => stat(s, 'rentIn'), show: money, par: 9 },
    start: {
      locked: true, options: { rivals: 0, cash: 1500 },
      sim: s => {
        s.state.bank = 11000; s.state.hour = 10;
        const at = lotPoint(home(s), 0), gap = (lot: number) => { const q = lotPoint(s.city.lots[lot], 0); return (q.x - at.x) ** 2 + (q.z - at.z) ** 2; };
        for (const p of s.state.people.filter(q => q.job === 'street' && !q.crew && q.lot < 1000).sort((a, c) => gap(a.lot) - gap(c.lot)).slice(0, 2)) { p.rel = s.trustFor('hire', p) + 2; p.met = true; }
        Object.assign(s.bizAt(s.city.home)!.store, { lumber: 12, bricks: 8, pipes: 10, sheet: 6 });
      },
      place: g => { atHome(g); const lot = forSale(g.sim)[0]; if (lot !== undefined) g.waypoint = { ...lotPoint(g.city.lots[lot], 0.8), label: 'A building for sale' }; },
    },
    tasks: [
      land('walk', 'Walk round before you buy', 'Open the phone (Tab), Empire, and under "Run-down buildings for sale" borrow the keys. Look in the flats, the basement and on the roof.', 'You can see what is broken, and the price is lower for it.', s => stat(s, 'viewed') > 0),
      land('buy', 'Buy a building', 'Open the phone (Tab), Empire, and under "Run-down buildings for sale" buy one.', 'It costs clean money from the bank, and every flat in it needs work.', s => stat(s, 'buildings') > 0),
      land('mop', 'Clean the halls', 'Buy a broom or mop at a corner store or garden supply, then in your building’s halls or basement press B to take it out, hold the left button and wipe. Press B again for the sprayer.', 'Dirt comes away where the head passes. A filthy building costs rent and draws complaints.', s => stat(s, 'buildings') > 0 && stat(s, 'cleanedSpots') > 0),
      land('mend', 'Fix something by hand', 'Walk up to something broken and press E. Each kind of damage has its own game.', 'It is put right, and the better you play the longer it holds.', s => stat(s, 'mendedByHand') > 0),
      land('crew', 'Put somebody on the repairs', 'Hire a second person, then open the Building page (Tab, Empire) and put them on the repairs. Go and watch, or go elsewhere.', 'They walk from job to job in the order you chose, and materials come off your racks.', s => stat(s, 'mendedByCrew') > 0),
      land('whole', 'Leave nothing broken', 'Use "Fix everything in order" on the Building page, and keep materials or money coming.', 'Every flat, the halls, the basement and the roof are put right.', s => stat(s, 'wholeBuilding') > 0),
      land('repair', 'Repair a flat', 'Pick a flat on the Empire page and plan the repairs. Have the materials sent round or carry them in, then work at the ladder.', 'Four walls and the floor, and the flat is clean and fit to live in.', s => stat(s, 'repaired') > 0),
      land('super', 'Make somebody superintendent', 'Hire the person who knows you (Tab, People) and, on their card, make them superintendent.', 'They repair the other flats once the materials are there, spray pests and notice things.', s => !!s.state.x.landlord && s.state.x.landlord.super >= 0),
      land('check', 'Look into somebody', 'On a repaired flat, pay to look into one of the people asking.', 'You learn whether they pay on time, break things or want the flat for a grow.', s => stat(s, 'checked') > 0),
      land('let', 'Let a flat', 'Give somebody the keys.', 'They live there. Knock and they answer.', s => stat(s, 'lettings') > 0),
      land('goal', `Take ${money(RENT_GOAL)} in rent`, 'Fill the building and keep it in repair. Ask late payers at the door, and put out whoever will not pay.', 'Rent arrives each morning, less upkeep.', s => stat(s, 'rentIn') >= RENT_GOAL),
    ],
    numbers: s => [
      ['Rent taken', money(stat(s, 'rentIn'))], ['Upkeep and insurance', money(stat(s, 'paidUpkeep'))], ['Materials sent round', money(stat(s, 'paidSupplies'))], ['Paid for the building', money(stat(s, 'paidProperty'))],
      ['Flats repaired', `${stat(s, 'repaired')}`], ['Lettings', `${stat(s, 'lettings')}`], ['Breakages', `${stat(s, 'breakages')}, grows busted ${stat(s, 'growBusts')}`], ['Cash and bank now', money(s.state.dirty + s.state.bank)],
    ],
  },
  {
    id: 'corner', title: 'Two corners',
    brief: 'You hold two corners. One is running, but a gang sells right next to your seller and the money looks light. The other one is empty. Sort out the first, open the second, and take $3,000 in the street.',
    kit: '$900 in your pocket, a corner store of yours with weed, vapes and Brick chips on the shelf, one runner already selling, and three people ready to work for you. Gangs are calm, apart from the one on your corner. Police behave as usual.',
    goal: { text: `Take ${money(CORNER_GOAL)} on your corners`, want: CORNER_GOAL, have: s => stat(s, 'cornerCash'), show: money, par: 6 },
    start: {
      locked: true, options: { rivals: 0, cash: 900 },
      sim: s => {
        const b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')), at = s.lot(b).corner, crew = s.state.people.filter(p => p.job === 'street' && !p.crew && p.lot < 1000).slice(0, 4), [seller, ...rest] = crew;
        furnish(s, b.lot, 'shelf'); Object.assign(b.store, { baggies: 70, vapes: 40, chip: 70 }); s.state.hour = 15; s.assign(seller, 'runner', b.lot); seller.met = true; seller.rel = 14;
        for (const p of rest) { p.rel = s.trustFor('hire', p) + 2; p.met = true; }
        // The shop's own corner, and the one beside it, which its name reaches.
        for (const c of [at, s.city.corners[at].adj[0]]) s.state.influence[c] = s.state.influence[c].map((_, f) => (f ? 0 : 9));
        openCorner(s, at, seller, 'weed'); pushIn(s, at, 1); pitchAt(s, at)!.skim = { on: true, kept: 160, day: s.state.day - 3, told: true, caught: false };
      },
      place: g => byCorner(g, worked(g.sim)[0]),
    },
    tasks: [
      corner('count', 'Check the count', 'Open your corner on the phone (Tab, Empire) and check the count. Then decide what to do about your seller.', 'You learn how much is missing. A warning brings half of it back and keeps them honest for a while. Letting them go frees the corner.', s => stat(s, 'counts') > 0),
      corner('rivals', 'Get the gang off your corner', 'Knock their seller down, post a guard, or agree to the sit-down they want and make a deal.', 'Their seller is gone, a message says why, and your seller gets the whole trade back.', s => stat(s, 'seenOff') > 0),
      corner('lookout', 'Post a lookout', 'Hire one of the people who know you (Tab, People), make them a guard, and post them on the corner.', 'They stand on the corner in their hours. When police sweep it you get a message, and hear a whistle if you are near.', s => Object.keys(s.state.x.corners.looks).length > 0),
      corner('second', 'Open your second corner', 'Hire another runner, post them at your shop, and put them on the corner next door. Pick what suits the area.', 'Both corners show under Empire with what they took today, and both sellers stand in the street.', s => worked(s).length > 1),
      corner('both', 'Sell two products on one corner', 'Pick something to sell beside the first product, and change it.', 'Customers for both turn up, and the card shows what is left of each. The corner buys no more in all, but each price falls more slowly.', s => worked(s).some(c => goodsOf(pitchAt(s, c)!).length > 1)),
      corner('turn', 'Turn a corner', 'Keep selling for a few days until a corner turns relaxed, trendy or rough. Then walk round it.', 'A message says what it is becoming. New paper is on the walls, or windows are boarded up, more people stand about, and the shops there gain or lose.', s => worked(s).some(c => lookOf(s, c))),
      corner('goal', `Take ${money(CORNER_GOAL)} on your corners`, 'Keep both corners supplied and staffed until the money adds up. Watch what police, rivals and your own people cost you.', 'The goal ticks over, and the Scenarios tab shows days taken, money in, and losses.', s => stat(s, 'cornerCash') >= CORNER_GOAL),
    ],
    numbers: s => [
      ['Sold on corners', `${stat(s, 'cornerSales')} for ${money(stat(s, 'cornerCash'))}`], ['Wages and hiring', money(stat(s, 'paidWages'))], ['Cash and bank now', money(s.state.dirty + s.state.bank)],
      ['Kept by sellers', money(stat(s, 'skimmed'))], ['Police sweeps', `${stat(s, 'sweeps')}, ${stat(s, 'dodged')} of them seen coming`], ['Taken in sweeps', `${stat(s, 'sweptGoods')} goods`], ['Gangs that pushed in', `${stat(s, 'pushed')}, ${stat(s, 'seenOff')} gone again`],
    ],
  },
  {
    id: 'shine', title: 'Moonshine run',
    brief: `A still and two mash barrels in a place of yours, and a few shops that will take a crate. Turn it into a run that sells ${money(SHINE_GOAL)} of liquor. It is slow and it can burn, so plan ahead.`,
    kit: '$900 in your pocket and a place of yours with a ready barrel of mash, a second one half fermented, a still, a bottling table and a rack with sugar, water, propane, empty bottles and labels. Your cousin\'s bar and two more shops will buy, and two people are ready to work for you. Rival gangs are calm. Police and fire behave as usual.',
    goal: { text: `Sell ${money(SHINE_GOAL)} of liquor`, want: SHINE_GOAL, have: s => stat(s, 'shineCash'), show: money, par: 14 },
    start: {
      locked: true, options: { rivals: 0, cash: 900 },
      sim: s => {
        const b = own(s, shop(s, 'laundry', 'diner', 'corner', 'video'));
        const ready = furnish(s, b.lot, 'mashbarrel'), working = furnish(s, b.lot, 'mashbarrel');
        furnish(s, b.lot, 'still'); furnish(s, b.lot, 'bottler'); furnish(s, b.lot, 'shelf');
        if (ready) ready.done = 1;
        if (working) working.left = 24;
        Object.assign(b.store, { sugar: 24, water: 12, propane: 4, empties: 48, labels: 4 });
        for (const q of shops(s, (q, k) => ['liquor', 'bar', 'corner'].includes(k) && q.status === 'free' && !isStraight(s, q) && owner(s, q).rel < 8).slice(0, 2)) { const p = owner(s, q); p.rel = s.trustFor('deal', p) + 2; p.met = true; }
        for (const p of s.state.people.filter(q => q.job === 'street' && !q.crew && q.lot < 1000).slice(0, 2)) { p.rel = s.trustFor('hire', p) + 2; p.met = true; }
        s.state.hour = 9;
      },
      place: g => {
        const still = g.sim.state.furn.find(f => f.kind === 'still' && f.lot === stillLot(g.sim))!, at = g.furnPoint(still);
        stand(g, at); standBy(g, { ...at, y: at.y + 0.8 }, t => t.label.length > 0, at.y);
        const garden = shops(g.sim, (_, k) => k === 'garden')[0];
        if (garden) g.waypoint = { ...lotPoint(g.sim.lot(garden), 0), label: 'Garden supply: propane, empty bottles, water' };
      },
    },
    tasks: [
      shine('mash', 'Set a barrel of mash', 'Collect the ready barrel, then fill a mash barrel with 8 sugar and 4 water.', 'It bubbles for two days, then hands you one crate of mash.', s => stat(s, 'mashed') > 0 && stat(s, 'started') > 0),
      shine('run', 'Run the still and pour off the first jar', 'Load the still with mash, propane and 16 empty bottles. While it runs, pour off the first jar by hand.', 'The pouring game runs. Six hours later there are 16 bottles. Skip the jar and some batches come out rough.', s => stat(s, 'jarsPoured') > 0),
      shine('sell', 'Sell a crate', 'Carry a crate of moonshine to your cousin\'s bar, a liquor store or a Corner of yours.', 'Liquor moves by the crate, not in pockets. Bars want more of it at the weekend.', s => stat(s, 'shineSold') > 0),
      shine('label', 'Dress it up as top shelf', 'Buy labels at the print shop and put 8 moonshine and 1 label in the bottling table.', 'You get fake top shelf, worth more. Upscale places can spot it.', s => stat(s, 'shineBottled') > 0),
      shine('age', 'Age a barrel in oak', 'Order an oak barrel on your computer and fill it with 16 moonshine.', 'Five days later it is aged liquor at about three times the price.', s => stat(s, 'shineAged') > 0),
      shine('protect', 'Make it safe from fire', 'Put a vent and an extinguisher in with the still.', 'A still can catch fire and take what stands next to it. Both lower the chance.', s => s.has(stillLot(s), 'vent') && s.has(stillLot(s), 'extinguisher')),
      shine('operator', 'Put an operator on it', 'Hire one of the people who know you (Tab, People) and make them the operator where the still is.', 'They tend the barrels and the still and pour off the first jar, better with experience.', s => s.crew().some(p => p.crew === 'operator')),
      shine('goal', `Sell ${money(SHINE_GOAL)} of liquor`, 'Keep the barrels full and the still running until the sales add up.', 'The goal ticks over, and the Scenarios tab shows days taken and the numbers.', s => stat(s, 'shineCash') >= SHINE_GOAL),
    ],
    numbers: s => [
      ['Liquor sold', `${stat(s, 'shineSold')} for ${money(stat(s, 'shineCash'))}`], ['Rough batches', `${stat(s, 'roughBatches')}`], ['Fakes spotted', `${stat(s, 'fakesSpotted')}`],
      ['Supplies', money(stat(s, 'paidSupplies'))], ['Equipment', money(stat(s, 'paidGear'))], ['Wages and hiring', money(stat(s, 'paidWages'))], ['Cash and bank now', money(s.state.dirty + s.state.bank)],
    ],
  },
  {
    id: 'crew', title: 'From one corner',
    brief: 'A crew of a few people stands on one corner, and its leader has started to trust you. Get behind them and help them along until they are a small gang. They decide for themselves, and they can turn on you.',
    kit: '$900 in your pocket, a corner store of yours with weed on the shelf, a planter and what it needs, a pistol and a bat, and two people ready to work for you. Other gangs live next door to the crew, and behave as usual.',
    goal: { text: 'Raise a crew to a small gang', want: 2, have: furthest, show: n => ['Corner crew', 'Known crew', 'Small gang'][n], par: 21 },
    start: {
      locked: true, options: { rivals: 1, cash: 900 },
      sim: s => {
        const all = s.state.x.rivals.crews.filter(c => !c.hustle && c.state === 'here'), c = all.find(q => GANGS.some(f => borders(s, q.corner, f))) ?? all[0], p = bossOfCrew(s, c), b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video'));
        seeCrew(s, c.corner); p.met = true; p.rel = 12; furnish(s, b.lot, 'shelf'); b.store.weed = 60; s.state.hour = 15; giveWeapon(s, 'bat'); giveWeapon(s, 'pistol', 36);
        for (const q of s.state.people.filter(o => o.job === 'street' && !o.crew && o.lot < 1000).slice(0, 2)) { q.rel = s.trustFor('hire', q) + 2; q.met = true; }
      },
      place: g => { const c = g.sim.state.x.rivals.crews.find(q => !q.hustle && bossOfCrew(g.sim, q).met)!; byCrew(g, c); },
    },
    tasks: [
      crew('back', 'Get behind them', 'Talk to the leader and choose "I want to help you grow".', 'They keep running things their way, and you get a tenth of what they make. They show up under Rivals on the phone (Tab).', s => stat(s, 'backed') > 0),
      crew('supply', 'Sell them what they sell on', 'On the phone, under Rivals, pick what they collect every morning and from which place of yours. Then sleep.', 'The goods leave your shelf each morning and money comes in. Run out two mornings in a row and they take it badly.', s => stat(s, 'crewSupply') > 0),
      crew('gear', 'Lend them a weapon', 'Give them your pistol or your bat.', 'Their Muscle goes up, and they hold their ground more often. You can ask for it back, and they mind.', s => stat(s, 'crewGear') > 0),
      crew('advice', 'Give advice', 'Tell them to lie low, save, or push for the next corner. You can do it every other day.', 'They listen more often the more they think of you. Sense goes up either way.', s => stat(s, 'crewAdvice') > 0),
      crew('known', 'See them get a name', 'Keep tipping, supplying and helping for about a week and a half.', 'A message says what they are called. They have a second corner, more people and clothes that match, and their own color on the map.', s => furthest(s) > 0),
      crew('help', 'Be there when it counts', 'When a gang leans on them, send guards or money from the phone, or go there and tell the gang to leave.', 'They hold more often with help, and think more of you even if they lose. Do nothing and it is the other way round.', s => stat(s, 'crewHelped') > 0),
      crew('goal', 'Raise them to a small gang', 'Keep at it until they have three corners. Watch your cut: over 20% wears them down.', 'They become a small gang with a seat when gangs sit down. Gangs ask a little less of you from then on.', s => furthest(s) > 1),
    ],
    numbers: s => { const [b] = backed(s); return [
      ['Crew now', b ? `${stageName(b.c, b.r)}, loyalty ${Math.round(b.r.loyalty)}` : 'none'], ['Paid to you as your cut', money(stat(s, 'crewPay'))], ['Goods they bought', money(stat(s, 'crewSupply'))], ['Cash and bank now', money(s.state.dirty + s.state.bank)],
      ['Times a gang leaned on them', `${stat(s, 'crewTrouble')}, helped ${stat(s, 'crewHelped')}`], ['Broken promises', `${stat(s, 'crewPromises')}`], ['Turned on you', `${stat(s, 'crewTurned')}`],
    ]; },
  },
  {
    id: 'war', title: 'The war for the city',
    brief: 'The crew you raised is a small gang now, armed and loyal. Go after whoever you like. Each boss in town decides for themselves what that makes you, and the city is yours once none of them will stand against you.',
    kit: '$6,000 in your pocket, a small gang that follows you, two guards at home, a pistol and a bat. The other gangs are as they always are.',
    goal: { text: 'Take one boss out of the running', want: 1, have: s => 4 - standing(s).length, show: n => (n ? 'One fewer against you' : 'Not yet'), par: 6 },
    start: {
      locked: true, options: { rivals: 1, cash: 6000 },
      sim: s => {
        const all = s.state.x.rivals.crews.filter(c => !c.hustle && c.state === 'here'), c = all.find(q => GANGS.some(f => borders(s, q.corner, f))) ?? all[0], p = bossOfCrew(s, c);
        seeCrew(s, c.corner); p.met = true; p.rel = 20; back(s, c); const r = riseOf(s, c)!; stageUp(s, c, r); stageUp(s, c, r); Object.assign(r, { loyalty: 82, care: 8 }); r.shape.muscle = 45;
        giveWeapon(s, 'bat'); giveWeapon(s, 'pistol', 72); s.state.hour = 15;
        for (const q of s.state.people.filter(o => o.job === 'street' && !o.crew && o.lot < 1000).slice(0, 2)) { q.met = true; q.rel = s.trustFor('hire', q) + 2; s.assign(q, 'guard', s.city.home); }
      },
      place: g => { const c = g.sim.state.x.rivals.crews.find(q => !q.hustle && bossOfCrew(g.sim, q).met)!; byCrew(g, c); g.weapon = 1; },
    },
    tasks: [
      war('start', 'Make your move', 'On the phone (Tab), under Rivals, send your crew after a gang, or hit one yourself.', 'A line says every boss is deciding what you are, and The city shows at the top of Rivals.', s => stat(s, 'cityWars') > 0),
      war('flash', 'Fight at a flashpoint', 'With your crew out, mark today\'s fight on your map from Rivals, go there and put the three of them down.', 'The gang loses a shop and the flashpoint is gone until tomorrow.', s => stat(s, 'cityFlash') > 0),
      war('guns', 'Back your side', 'Buy them guns or send your guards from Rivals.', 'The odds shown for the next fight go up.', s => stat(s, 'cityBacked') > 0),
      war('end', 'Finish a gang', 'Open a gang under Rivals and see the ways to finish them. Use any one. Sleep to move the days along.', 'The gang is finished or works for you, and The city counts one boss fewer against you.', s => stat(s, 'takenOver') + stat(s, 'broughtDown') + stat(s, 'lairs') > 0),
    ],
    numbers: s => { const a = aftermath(s), w = warNow(s); return [
      ['The war', a ? a.outcome : w ? `day ${s.state.day - w.since + 1}, ${standing(s).length} bosses still against you` : 'not started'], ['Flashpoints held', `${stat(s, 'cityFlash')}`], ['Federal file', `${Math.round(s.state.x.feds.file)}`], ['Cash and bank now', money(s.state.dirty + s.state.bank)],
    ]; },
  },
  {
    id: 'after', title: 'After the war',
    brief: 'The war for the city is over and you won it. Now the federal agents have you at the top of their list, and there are four days before they ask a judge for a warrant. Decide how this ends.',
    kit: '$9,000 in your pocket and $14,000 banked, a small gang that follows you, two guards, a shop of your own, a pistol and a bat.',
    goal: { text: 'Find a way out', want: 1, have: s => stat(s, 'endings') + stat(s, 'ending:handover') + stat(s, 'ending:prison'), show: n => (n ? 'Out' : 'Still here'), par: 3 },
    start: {
      locked: true, options: { rivals: 0, cash: 9000 }, sim: afterTheWar,
      place: g => atHome(g),
    },
    // Each way out adds its own task here.
    tasks: [
      after('look', 'See where you stand', 'Open the phone (Tab) and go to Rivals.', 'It says how the war ended, how long is left, and lists the ways out.', s => stat(s, 'afterLooked') > 0),
      after('handover', 'Hand it over', 'Under Rivals, pick one of your people to take over. Read the warning, say not yet, then pick again and say yes. Look at Empire and Feds afterwards.', 'Each name says how ready they are. Nothing changes before you say yes. Then you are that person, with their hands, the federal file is at half or less, a rougher choice costs cash, goodwill and crew, and Empire says who runs it and who did before.', s => stat(s, 'ending:handover') > 0),
      after('plea', 'Take a plea', 'Under Feds, pick who looks after things. Then, under Rivals, choose "Take a plea" and then "Yes: Take a plea".', 'You come out at Central Booking to a Released card: the years counted off, then what became of your money, places, crew and the town.', s => stat(s, 'ending:prison') > 0),
      after('leave', 'Plan your way out', 'Under "Leave the country", pick a way, pay for it, order papers, choose who comes and how much cash, then set out. Sleep while the papers are made.', 'Police start looking for you, the way out is marked, two federal agents are waiting near it, and boarding means slipping past them unseen.', s => stat(s, 'leaveSetOut') > 0),
      after('gone', 'Get aboard', 'Lose the police, then go aboard at the end of the pier, or talk to the clerk or pilot at the airfield. Hold W to walk, and stand still when they look.', 'The game ends on a screen with the money, places, crew, corners, the war, and who left or stayed. You can go back to before you set out.', s => stat(s, 'ending:abroad') > 0),
    ],
    numbers: s => [['Federal file', `${Math.round(s.state.x.feds.file)}`], ['Cash and bank now', money(s.state.dirty + s.state.bank)], ['How it ended', s.state.x.endings.over?.title ?? 'not yet']],
  },
  {
    id: 'race', title: 'Quarter mile',
    brief: 'You own a slow little car and know where people race tonight. Win $1,000 at the meets, any way you like: race, bet, drive for somebody, or work on the car. There is a meet most nights, somewhere different each time.',
    kit: '$250 in your pocket, a hatchback of your own, and nobody there knows your name. A garage and a chop shop will work on the car. Police, sore losers and everything else behave as usual.',
    goal: { text: `Be ${money(RACE_GOAL)} up at the races`, want: RACE_GOAL, have: s => Math.max(0, stat(s, 'racing')), show: money, par: 7 },
    start: { locked: true, options: { rivals: 0, cash: 250 }, sim: s => { raceNight(s, { kind: 'hatch', tune: { paint: 3, parts: {} } }, () => !s.state.x.racing.meet!.trouble); }, place: g => byRaces(g, 'racehost') },
    tasks: [
      race('first', 'Win a race', 'Talk to a driver, compare the two times, and race. Respect costs nothing.', 'Good hands beat a slightly faster car. The odds are better against a quick one. The crowd gets louder all the way down the strip, with horns, and goes wild at a close finish.', s => stat(s, 'racesWon') > 0),
      race('bet', 'Bet on somebody else', 'Talk to whoever holds the money, pick a driver and watch the race.', 'You see the race from the fence, with the crowd jumping, lamps flashing and tire smoke. Favorites pay little, and long shots pay well.', s => stat(s, 'raceBets') > 0),
      race('car', 'Work on your car', 'Take it to a garage or a chop shop by day and fit an engine part.', 'Your time in the comparison goes down.', s => !!s.state.x.needs.ride?.tune?.parts?.engine),
      race('name', 'Become a face they know', 'Keep turning up and winning. Garages, chop shops, gas stations and street crews hear where the next meet is.', 'From then on you hear about meets by yourself, by 6 PM. Bigger bets open up.', s => s.state.x.racing.name >= 12),
      race('second', 'Go to a second meet', 'Find out where the next one is and race there.', 'It is in another place, with some other drivers.', s => stat(s, 'races') > 0 && s.state.day > 1 && s.state.x.racing.last > 1 && !!s.state.x.racing.meet?.raced.length),
      race('goal', 'Be $1,000 up', 'Everything won and lost at meets counts, bets and all.', 'There is only so much to win in one night, so it takes a few.', s => stat(s, 'racing') >= RACE_GOAL),
    ],
    numbers: s => [['Won and lost at the races', money(stat(s, 'racing'))], ['Races', `${stat(s, 'races')}, won ${stat(s, 'racesWon')}`], ['Bets on others', `${stat(s, 'raceBets')}`], ['Your name there', `${Math.round(s.state.x.racing.name)}, ${nameWord(s.state.x.racing.name)}`], ['Cars won and lost', `${stat(s, 'carsWon')} and ${stat(s, 'carsLost')}`], ['Driven for others', `${stat(s, 'drives')}`], ['Cash and bank now', money(s.state.dirty + s.state.bank)]],
    },
    {
    id: 'order', title: 'Made to order',
    brief: 'The Exporter has a list and you have a name to make. Find one car on it, take it without anybody noticing, and bring it to the quay without a scratch.',
    kit: '$300 in your pocket, a fob scanner, and an introduction to the Exporter. Gangs are calm. Police, trackers and owners behave as usual.',
    goal: { text: 'Deliver one listed car clean', want: 1, have: s => stat(s, 'exportClean'), show: n => `${n} car${n === 1 ? '' : 's'}`, par: 2 },
    start: {
      locked: true, options: { rivals: 0, cash: 300 },
      sim: s => { s.state.stats.cars = EXPORT.proof; s.state.x.fobs.scanner = true; s.state.hour = 9; introduce(s, s.state.people[0], true); s.state.x.unlocks.all = true; },
      place: g => { const l = home(g.sim), y = yardOf(g.city); stand(g, front(l, 1.6)); face(g, front(l, 1.6, 12)); g.waypoint = { x: y.x, z: y.z, label: 'The Exporter' }; },
    },
    tasks: [
      order('meet', 'Meet the Exporter', 'Go to the lot on the quay, marked on your map, and talk to them. The list is on your phone too (Tab, Empire).', 'They tell you how it works, and the list shows what each car is, where it might be and what it pays.', s => !!keeper(s)?.met),
      order('find', 'Find a car on the list', 'Put one on your map and go there. Stand in front of the car and look it over.', 'It is where the list says, in that color. The look tells you it is the one.', s => stat(s, 'wantSeen') > 0 || stat(s, 'wantTaken') > 0),
      order('take', 'Take it', 'Wait until nobody is looking, then break in.', 'A message says it is the one on the list.', s => stat(s, 'wantTaken') > 0),
      order('sweep', 'Look for a tracker', 'Park somewhere quiet, stand in front of the car and look for a tracker.', 'The scanner says it is clean, or you have a few seconds to find what is calling home.', s => stat(s, 'swept') > 0),
      order('goal', 'Deliver one listed car clean', 'Drive it to the lot without a chase or a scratch, within about 8 hours of taking it. Step out and talk to the Exporter.', 'They pay the full price, $1,500 or more, and stamp the list.', s => stat(s, 'exportClean') > 0),
    ],
    numbers: s => [
      ['Paid by the Exporter', `${money(stat(s, 'exportPay'))} for ${stat(s, 'exported')}`], ['Clean deliveries', `${stat(s, 'exportClean')}`], ['Listed cars taken', `${stat(s, 'wantTaken')}`], ['Trackers found', `${stat(s, 'trackers')}`], ['Cash and bank now', money(s.state.dirty + s.state.bank)],
    ],
  },
  {
    id: 'flash', title: 'Dressed to be seen',
    brief: 'You have money and nothing to show for it. Dress up, sell $500 of weed while you look Flashy, and get home with it. The better you look, the more people want what you have.',
    kit: '$2,600 in your pocket, 20 weed on you and 30 more stored at your shop, two shops near home that will buy, a shop of your own with a guard on the door, and clothes and jewelry stores on your map. Rival gangs are calm. Muggers, carjackers and police behave as usual.',
    goal: { text: `Sell ${money(FLASH_GOAL)} of weed while Flashy`, want: FLASH_GOAL, have: s => stat(s, 'flashCash'), show: money, par: 3 },
    start: {
      locked: true, options: { rivals: 0, cash: 2600 },
      sim: s => {
        const mine = own(s, shops(s, (b, k) => ['video', 'pawn', 'corner'].includes(k) && b.status === 'free')[0]);
        const who = s.state.people.filter(q => q.job === 'street' && !q.crew && q.lot < 1000)[0]; who.rel = s.trustFor('hire', who) + 20; who.met = true; s.assign(who, 'guard', mine.lot);
        for (const b of shops(s, (b, k) => ['corner', 'laundry', 'barber', 'diner', 'bar'].includes(k) && b.status === 'free' && !isStraight(s, b)).slice(0, 2)) { const p = owner(s, b); p.rel = s.trustFor('deal', p) + 2; p.met = true; }
        s.state.bag.weed = 20; mine.store.weed = 30; s.state.hour = 14;
      },
      place: g => {
        atHome(g);
        const wear = shops(g.sim, (_, k) => k === 'streetwear')[0];
        if (wear) g.waypoint = { ...lotPoint(g.sim.lot(wear), 0), label: 'Clothes store' };
      },
    },
    tasks: [
      show('dress', 'Dress up', 'Buy clothes and jewelry until the You page (Tab) says Flashy. A car of your own beside you counts too.', 'Heads turn as you go up a level. The Flash section shows how much passes where you stand.', s => flash(s) >= LEVELS[2].from),
      show('guard', 'Bring muscle', 'Look at the guard on the door of your shop and press X: "Walk with me". Go for a walk, through a door and in a car.', 'They keep up with you, ride along, and step out behind you. Robbers think twice. The shop is unguarded while they are away.', s => stat(s, 'tookAlong') > 0),
      show('sell', 'Sell while you shine', 'Sell weed to a shop or on the street while Flashy.', 'Buyers pay a little more, and the goal counts the sale.', s => stat(s, 'flashCash') > 0),
      show('down', 'Dress down', 'On the You page choose "Dress down", then walk a rough block. "Change back" puts it all on again.', 'The jewelry goes in your pockets, the Flash number drops and you fit in again.', s => stat(s, 'dressedDown') > 0),
      show('lock', 'Lock it up', 'Put a piece of jewelry in a safe or on a rack at a place of yours.', 'What is locked away cannot be taken off you.', s => s.state.furn.some(f => f.kind === 'safe' && Object.entries(f.load).some(([k, n]) => k.startsWith('j_') && n > 0)) || s.state.biz.some(b => b.faction === 0 && JEWELRY.some(k => b.store[k] > 0))),
      show('goal', `Sell ${money(FLASH_GOAL)} of weed while Flashy`, 'Watch your back on the way: somebody on foot, somebody after your car, or an officer who wants a word.', 'The goal ticks over. The Scenarios tab shows what you made and what you lost.', s => stat(s, 'flashCash') >= FLASH_GOAL),
    ],
    numbers: s => [
      ['Sold while Flashy', money(stat(s, 'flashCash'))], ['Weed sold', `${stat(s, 'weedSold')} for ${money(stat(s, 'weedCash'))}`], ['Stopped by police', `${stat(s, 'frisked')}`], ['Flash now', `${flash(s)}`], ['Cash and bank now', money(s.state.dirty + s.state.bank)],
    ],
  },
  {
    id: 'clean', title: 'Clean house',
    brief: 'Your shop has been running machines and taking customers without a single sweep. Dirt has built up by the door and machines, pests have moved in, and custom is slipping. Buy a broom or mop, clear the pests, scrub the shop clean, and put somebody on keeping it that way.',
    kit: '$400 in your pocket, an owned shop that has gone filthy with pests, two cans of pest spray, and one person ready to work for you. A corner store or garden supply nearby sells brooms and mops. Rival gangs are calm.',
    goal: { text: 'Clean the shop and keep pests away', want: 1, have: s => { const b = dirtyShopOf(s); return Number(!!b && stat(s, 'cleanedSpots') > 0 && dirtAt(s, b.lot) < 20 && !pestsAt(s, b.lot) && s.state.day >= 2); }, show: n => (n ? 'Clean and pest-free' : 'Still dirty or infested'), par: 2 },
    start: {
      locked: true, options: { rivals: 0, cash: 400 },
      sim: s => {
        const b = own(s, shop(s, 'diner', 'laundry', 'video', 'barber'));
        const p1 = furnish(s, b.lot, 'planter'); if (p1) Object.assign(p1, { left: 30, crop: true, wet: 1 });
        const o1 = furnish(s, b.lot, 'oven'); if (o1) o1.left = 2;
        setDirt(s, b.lot, 100);
        s.state.bag.bugspray = 2;
        s.state.hour = 11;
        const at = lotPoint(s.lot(b), 0), gap = (lot: number) => { const q = lotPoint(s.city.lots[lot], 0); return (q.x - at.x) ** 2 + (q.z - at.z) ** 2; };
        const helper = s.state.people.filter(q => q.job === 'street' && !q.crew && q.lot < 1000).sort((a, c) => gap(a.lot) - gap(c.lot))[0];
        if (helper) { helper.rel = s.trustFor('hire', helper) + 4; helper.met = true; }
      },
      place: g => {
        const b = dirtyShopOf(g.sim)!;
        const l = g.sim.lot(b);
        stand(g, front(l, 1.6)); face(g, front(l, -3));
        const supply = shops(g.sim, (q, k) => q.lot !== b.lot && (k === 'corner' || k === 'garden'))[0];
        if (supply) g.waypoint = { ...lotPoint(g.sim.lot(supply), 0), label: `${g.sim.lotName(supply.lot)}: broom or mop` };
      },
    },
    tasks: [
      clean('tool', 'Buy a broom or mop', 'Go to the marked corner store or garden supply and buy a broom ($10) or mop ($18).', 'It appears under Cleaning gear on your Bag page, and B indoors takes it out.', s => hasTool(s)),
      clean('spray', 'Spray the pests', 'Step inside your shop, press B until the sprayer is out, then hold the left button and fog the rats and roaches.', 'The vermin clear right away. If you leave the shop filthy, they come back within a day or two.', s => { const b = dirtyShopOf(s); return !!b && (s.state.x.pests.clear[b.lot] ?? 0) > 0; }),
      clean('scrub', 'Scrub the shop clean', 'Press B until your mop or broom is out, hold the left button and wipe the stains near the door and machines until the shop is clean. The right button shows what you missed.', 'Dirt comes away where the head passes, with a shine as each patch goes, and the brown haze in the air thins as you work.', s => { const b = dirtyShopOf(s); return !!b && stat(s, 'cleanedSpots') > 0 && dirtAt(s, b.lot) < 15; }),
      clean('crew', 'Tell a worker to keep it clean', 'Hire the person who knows you (Tab, People), post them at your shop, and on their card tell them to keep it clean.', 'They scrub the shop during their shift and get faster and more thorough with experience.', s => { const b = dirtyShopOf(s); return !!b && cleanersAt(s, b.lot).length > 0; }),
      clean('goal', 'Clean the shop and keep pests away', 'Sleep into the next day with the shop clean and cared for.', 'The shop stays clean and pest-free, and regains full shop custom.', s => { const b = dirtyShopOf(s); return !!b && stat(s, 'cleanedSpots') > 0 && dirtAt(s, b.lot) < 20 && !pestsAt(s, b.lot) && s.state.day >= 2; }),
    ],
    numbers: s => {
      const b = dirtyShopOf(s), d = b ? Math.round(dirtAt(s, b.lot)) : 0;
      return [
        ['Shop dirt now', `${d}% (${dirtWord(d)})`],
        ['Pests now', b && pestsAt(s, b.lot) ? 'Yes' : 'None'],
        ['Spots scrubbed', `${stat(s, 'cleanedSpots')}`],
        ['Crew cleaning hours', `${stat(s, 'crewCleaned')}`],
        ['Cash and bank now', money(s.state.dirty + s.state.bank)],
      ];
    },
  },
];
export const scenarioOf = (id: string) => SCENARIOS.find(s => s.id === id);
export const runOf = (sim: Sim) => scenarioOf(sim.state.x.trial.id);
export const taskOf = (id: string) => SCENARIOS.flatMap(s => s.tasks).find(t => t.id === id);

/** Makes a freshly built world into a run of this scenario. */
export function beginRun(sim: Sim, s: Scenario) { sim.state.x.trial = { id: s.id, from: sim.now(), done: {} }; }
/** Ticks off whatever has been met since the last look, and hands those back. */
export function advanceRun(sim: Sim): Task[] {
  const s = runOf(sim); if (!s) return [];
  const t = sim.state.x.trial, met = s.tasks.filter(q => t.done[q.id] === undefined && q.done(sim));
  for (const q of met) t.done[q.id] = sim.now() - t.from;
  return met;
}
const when = (hours: number) => `day ${Math.floor(hours / 24) + 1} (${Math.round(hours)} hours in)`;
/** How a run stands, in lines of plain text: the goal, when each task was met, and the numbers. */
export function runLines(sim: Sim): string[] {
  const s = runOf(sim); if (!s) return [];
  const t = sim.state.x.trial, end = t.done[`${s.id}.goal`], hours = end ?? sim.now() - t.from;
  return [
    end === undefined ? `Not finished: ${s.goal.show(s.goal.have(sim))} of ${s.goal.show(s.goal.want)} after ${when(hours)}` : `Goal reached on ${when(end)}`,
    `A good run takes about ${s.goal.par} days`,
    ...s.numbers(sim).map(([k, v]) => `${k}: ${v}`),
    ...s.tasks.map(q => `${t.done[q.id] === undefined ? 'Not yet' : 'Done, ' + when(t.done[q.id])}: ${q.title}`),
  ];
}
/** The scenario part of the report: each one that has been run or marked. */
export function scenarioReport(m: Marks): string {
  return SCENARIOS.filter(s => m.runs[s.id] || s.tasks.some(t => m.notes[t.id])).map(s => {
    const marks = s.tasks.flatMap(t => { const n = m.notes[t.id], note = n?.note?.trim(); return n?.mark || note ? [`- ${(n.mark ?? 'note').toUpperCase()}${n.v ? ` on ${n.v}` : ''}: ${t.title}${note ? `\n    ${note.replace(/\n/g, '\n    ')}` : ''}`] : []; });
    return `\nSCENARIO: ${s.title}\n${[...(m.runs[s.id] ?? []), ...marks].join('\n')}\n`;
  }).join('');
}
