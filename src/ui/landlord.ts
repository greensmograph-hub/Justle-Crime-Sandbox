import type { Game } from '../game/game';
import { money } from '../core/money';
import {
  KINDS, LAND, askers, viewBuilding, behind, buildingName, buyBuilding, cantEvict, check, collect, emptyFlat, flatAt, flatName, flats, flatsOf, forSale, giveNotice, landOf, letTo, lookRound,
  needsRepair, priceOf, rentFor, setInsured, setSuper, superOf, vouched,
} from '../sim/landlord';
import { pestsAt } from '../sim/pests';
import { CELLAR, DIRT, HALLS, dirtAt, dirtWord, sharedPlaces } from '../sim/dirt';
import { ITEMS, type Item } from '../sim/data';
import { FAULTS, FIX, GROUPS, ORDER, areaName, assignHand, broken, buyTools, faultBy, faultName, faultsIn, first, fixAll, hands, hasTools, hireCost, idOf, qualityOf, queue, rentShare, shortfall, unlettable, wallsKey, workerOn, type Fault } from '../sim/repairs';
import { working } from '../sim/schedule';
import { faultAt } from '../game/landlord';
import { damageOf, type Area } from '../world/damage';
import { RENO, REPAIR, cantPlan, jobAt, planRepair, stepOf } from '../sim/reno';
import { count } from '../sim/upgrades';
import { lotOf, lotPoint } from '../world/city';
import { jobRows, openDecor } from './decor';
import type { Screen } from './features';
import type { Panel, Row } from './panel';

/** Money the player has to have seen before the phone brings up buying a building. */
const SHOW = 3000;
const mark = (g: Game, lot: number) => () => { g.waypoint = { ...lotPoint(g.city.lots[lot], 0.8), label: buildingName(g.sim, lot) }; return 'Marked on your map.'; };
const inHours = (g: Game, hour: number) => Math.max(1, Math.ceil(hour - g.sim.now()));

const percent = (n: number) => `${Math.round(n * 100)}%`;
/** Who is on a piece of work, in words. */
function onIt(g: Game, key: string, done: number) {
  const who = workerOn(g.sim, key); if (!who) return '';
  return `${who === 'hired' ? 'Hired labor' : who.first} is on it${done > 0 ? `, ${percent(done)}` : ''}`;
}
const bill = (needs: Partial<Record<Item, number>>) => (Object.keys(needs) as Item[]).map(k => `${needs[k]} ${ITEMS[k].name.toLowerCase()}`).join(' and ');
/** A kind of damage, counted: "2 broken flat doors". */
function summary(g: Game, lot: number) {
  const n = new Map<string, number>(); for (const w of damageOf(g.city, lot)) n.set(faultName(w), (n.get(faultName(w)) ?? 0) + 1);
  return [...n].map(([name, k]) => (k > 1 ? `${name.toLowerCase()} ×${k}` : name.toLowerCase())).join(', ');
}

/** One broken thing, or a flat's walls, as rows. */
function faultRows(g: Game, f: Fault): Row[] {
  const { sim } = g, id = idOf(f), { cost } = shortfall(sim, id), on = onIt(g, id, f.done), at = faultAt(g, f);
  return [{ label: faultName(f), tone: 'bad', note: [bill(FAULTS[f.kind].needs), cost ? `${money(cost)} to buy in` : 'all in stock', on || 'by hand: go there and press E'].join(' · '), run: () => { if (at) g.waypoint = { x: at.x, z: at.z, label: faultName(f) }; return 'Marked on your map. Go there and press E to do it yourself.'; } }];
}

/** Every part of the building, what is wrong with it, who is on it and what comes next. */
export function openBuilding(g: Game, panel: Panel) {
  const { sim } = g;
  panel.open(() => {
    const L = landOf(sim); if (L.building < 0) return { title: 'Building', rows: [{ p: 'You have no building.' }] };
    const waiting = queue(sim), team = hands(sim), wrong = broken(sim), rows: Row[] = [];
    const nameOf = (key: string) => (key.startsWith('walls:') ? `${flatName(sim, Number(key.slice(6)))}, walls and floor` : `${areaName(sim, faultBy(sim, key)!.area)}: ${faultName(faultBy(sim, key)!).toLowerCase()}`);
    const next = waiting.find(w => !workerOn(sim, w.key));
    rows.push({ pairs: [['Things to fix', `${waiting.length}`], ['Jobs being worked on', `${Object.keys(L.on ?? {}).length}`]] });
    if (waiting.length) {
      rows.push({ label: 'Fix everything in order', main: true, note: team.length ? 'Your people take the jobs one at a time, top of the list first' : `Nobody is posted here, so labor is hired. About ${money(hireCost(sim))} in all`, off: !!L.hired, run: () => { const r = fixAll(sim); if (r.ok) g.sfx('tick'); return r; } });
      rows.push({ p: next ? `Next up: ${nameOf(next.key)}.` : 'Somebody is on everything that is left.' });
    } else rows.push({ p: 'Nothing is broken. Keep an eye on it: cheap repairs give out sooner.' });
    rows.push({ h: 'Work on first', tone: 'goal' });
    rows.push({ seg: ORDER.map(q => ({ label: GROUPS[q], on: (L.order ?? ORDER)[0] === q, run: () => first(sim, q) })) });
    rows.push({ label: 'Workers may buy materials', note: 'What is not on your racks is paid for out of the bank, then cash', on: !!L.buys, run: () => { L.buys = !L.buys; return L.buys ? 'They buy what they need.' : 'They use what is on your racks and no more.'; } });
    rows.push({ h: 'Workers', tone: 'you', n: `${team.length}` });
    if (!team.length) rows.push({ p: 'Put an operator on it, or make somebody superintendent, from their card under People.' });
    for (const p of team) {
      const key = L.on?.[p.id];
      rows.push({ p: `${p.first}${L.super === p.id ? ', superintendent' : ''}. ${qualityOf(sim, p) < 0.45 ? 'Slow and patchy' : qualityOf(sim, p) < 0.7 ? 'Does a fair job' : 'Does fine work'}. ${key ? `On ${nameOf(key).toLowerCase()}.` : working(sim, p) ? 'Waiting for something to do.' : 'Off shift.'}` });
      if (!hasTools(sim, p)) rows.push({ label: `Buy ${p.first} a tool belt · ${money(FIX.tools)}`, note: 'Faster work that lasts longer', off: sim.state.dirty < FIX.tools, run: () => { const r = buyTools(sim, p); if (r.ok) g.sfx('cash'); return r; } });
    }
    const areas: Area[] = [...flats(sim), 'common', 'basement', 'roof'];
    for (const area of areas) {
      const here = wrong.filter(f => f.area === area), walls = typeof area === 'number' && needsRepair(sim, area), n = here.length + (walls ? 1 : 0);
      rows.push({ h: areaName(sim, area), tone: n ? 'bad' : 'cash', n: n ? `${n} to fix` : 'good' });
      for (const f of here) rows.push(...faultRows(g, f));
      const shared = area === 'common' ? HALLS : area === 'basement' ? CELLAR : undefined;
      if (shared !== undefined && sharedPlaces(sim).includes(shared)) {
        const d = Math.round(dirtAt(sim, shared));
        rows.push({ p: `${dirtWord(d)} (${d}%)${pestsAt(sim, shared) ? ', with rats or roaches' : ''}. ${d >= DIRT.filthy ? 'Tenants complain and pay less. ' : ''}${d >= DIRT.dustFrom ? 'Mop it yourself, or anyone of yours without a repair to do will.' : ''}` });
      }
      if (typeof area === 'number') {
        const j = jobAt(sim, area), on = onIt(g, wallsKey(area), j ? j.done / RENO.steps : 0);
        rows.push({ label: walls ? 'Walls and floor' : 'Open the flat', note: walls ? on || (j ? 'Planned: at the ladder, or by your people' : 'Run down') : state(g, area).note, run: () => openFlat(g, panel, area) });
      } else if (!n) rows.push({ p: 'In good order.' });
    }
    return { title: buildingName(sim, L.building), sub: `${flats(sim).length} flats`, tone: 'bank', rows };
  });
}

/** How one flat stands, in a few words. */
function state(g: Game, place: number): { note: string; alert?: boolean } {
  const { sim } = g, f = flatAt(sim, place)!, t = f.tenant, j = jobAt(sim, place);
  const repair = j ? (count(j.need) ? 'waiting for materials' : `${j.theme === REPAIR ? 'repairs' : 'redecorating'} ${stepOf(j)} of 5`) : needsRepair(sim, place) ? 'needs repairs' : '';
  if (!t) return { note: repair || unlettable(sim, place) || (faultsIn(sim, place).length ? 'needs repairs' : `empty, ${askers(sim, place).length} asking`) };
  const who = sim.state.people[t.who].first, extra = [t.owed ? `owes ${money(t.owed)}` : '', repair, pestsAt(sim, place) ? 'pests' : '', t.notice !== undefined ? 'under notice' : ''].filter(Boolean);
  const share = rentShare(sim, place); if (share < 1) extra.push(`pays ${percent(share)} until repairs`);
  return { note: `${who} · ${money(t.rent)} a day${extra.length ? ` · ${extra.join(' · ')}` : ''}`, alert: extra.length > 0 };
}

function openFlat(g: Game, panel: Panel, place: number) {
  const { sim } = g;
  panel.open(() => {
    const f = flatAt(sim, place); if (!f) return { title: 'Flat', rows: [{ p: 'Not yours.' }] };
    const t = f.tenant, rows: Row[] = [];
    for (const q of faultsIn(sim, place)) rows.push(...faultRows(g, q));
    if (needsRepair(sim, place) && !jobAt(sim, place)) rows.push({ label: 'Plan the repairs', main: true, note: 'Lumber, bricks and pipes, then the work: you at the ladder, or your superintendent', run: () => planRepair(sim, place) });
    rows.push(...jobRows(g, place));
    if (t) {
      const p = sim.state.people[t.who], why = cantEvict(sim, place);
      rows.push({ h: `${sim.name(p)} lives here`, tone: 'you', n: `${money(t.rent)} a day` });
      rows.push({ p: `${t.known ? `${KINDS[t.kind].known}.` : 'You don’t really know what they are like. Knock and have a look round.'}${t.owed ? ` Owes ${money(t.owed)}, ${Math.floor(behind(t))} days. Ask them at the door.` : ''}` });
      rows.push({ label: 'Mark their door on my map', run: mark(g, lotOf(place)) });
      if (t.notice !== undefined) rows.push({ p: `Out in ${inHours(g, t.notice)} hours.` });
      else rows.push({ label: 'Give them notice', tone: 'bad', note: why ?? 'They are gone in two days, and what they owe goes with them', off: !!why, run: () => giveNotice(sim, place) });
    } else if (f.fixed && !f.damaged && unlettable(sim, place)) {
      rows.push({ p: unlettable(sim, place)! });
    } else if (f.fixed && !f.damaged) {
      const list = askers(sim, place);
      rows.push({ h: 'Who is asking', tone: 'goal', n: `${money(rentFor(sim, place))} is the going rent` });
      for (const a of list) {
        const p = sim.state.people[a.who], sure = a.checked || vouched(sim, a.who);
        rows.push({ p: `${sim.name(p)} offers ${money(a.rent)} a day. ${sure ? `${KINDS[a.kind].known}.` : `${KINDS[a.kind].hints[a.hint]}.`}` });
        rows.push({ row: [{ label: `Give ${p.first} the keys`, run: () => { const r = letTo(sim, place, a.who); if (r.ok) { g.sfx('latch'); g.repaint(); } return r; } }, ...(sure ? [] : [{ label: `Look into them · ${money(LAND.check)}`, off: sim.state.dirty < LAND.check, run: () => check(sim, place, a.who) }])] });
      }
      if (!list.length) rows.push({ p: 'Nobody today. Ask again tomorrow.' });
      if (!cantPlan(sim, place, 'fresh') || !jobAt(sim, place)) rows.push({ label: 'Redecorate it first', note: 'A flat done up well rents for more', run: () => openDecor(g, panel, place) });
    }
    return { title: flatName(sim, place), tone: 'goal', sub: `${sim.lotName(place)} · ${state(g, place).note}`, rows };
  });
}

/** The apartment building, on the phone's Empire page. */
export const landlordScreen: Screen = {
  page: {
    Empire(g, panel) {
      const { sim } = g, L = landOf(sim);
      if (L.building < 0) {
        if (!sim.state.x.unlocks.all && sim.state.bank < SHOW) return [];
        const list = forSale(sim); if (!list.length) return [];
        const rows: Row[] = [{ h: 'Run-down buildings for sale', tone: 'bank' }, { tip: 'Buy one with money in the bank, repair each flat with lumber, bricks and pipes, choose who moves in, and collect the rent every morning.' }];
        for (const lot of list) {
          const price = priceOf(sim, lot);
          rows.push({ p: `${buildingName(sim, lot)}: ${flatsOf(sim, lot).length} flats. Every one is run down${damageOf(g.city, lot).length ? `, and there is ${summary(g, lot)}` : ''}.` });
          const seeing = L.view?.lot === lot && sim.now() < L.view.until;
          rows.push({ label: seeing ? 'You have the keys for a look round' : 'Borrow the keys for a look round', note: 'Walk every flat, the basement and the roof before you buy', off: seeing, run: () => { const r = viewBuilding(sim, lot); if (r.ok) { mark(g, lot)(); g.sfx('latch'); g.repaint(); } return r; } });
          rows.push({ row: [{ label: 'Mark on map', run: mark(g, lot) }, { label: `Buy · ${money(price)}`, off: sim.state.bank < price, run: () => { const r = buyBuilding(sim, lot); if (r.ok) { g.sfx('cash'); g.repaint(); } return r; } }] });
        }
        return rows;
      }
      const all = flats(sim), boss = superOf(sim);
      const rows: Row[] = [{ h: buildingName(sim, L.building), tone: 'bank', n: `${all.filter(p => !emptyFlat(sim, p)).length} of ${all.length} let` }];
      rows.push({ p: boss ? `${boss.first} is your superintendent.` : 'No superintendent. Make one of your people it, from their card under People.' });
      const todo = queue(sim).length; rows.push({ label: 'Building page', main: true, note: todo ? `${todo} things to fix, floor by floor` : 'Every part of it, floor by floor', run: () => openBuilding(g, panel) });
      for (const place of all) rows.push({ label: flatName(sim, place), ...state(g, place), run: () => openFlat(g, panel, place) });
      rows.push({ label: 'Insurance', note: `${money(LAND.insurance)} a flat a day. Pays ${money(LAND.claim)} when a pipe bursts`, on: L.insured, run: () => setInsured(sim, !L.insured) });
      return rows;
    },
  },
  crew(g, p) {
    const { sim } = g, L = landOf(sim); if (L.building < 0) return [];
    const on = L.super === p.id;
    const posted = p.crew === 'operator' && p.post === L.building;
    const extra: Row[] = !on && (p.crew === 'operator' || p.crew === 'idle') ? [{ label: posted ? 'Take off the building’s repairs' : 'Put on the building’s repairs', note: posted ? 'They wait at home for other work' : 'An operator’s post: they go round the damage one job at a time', run: () => assignHand(sim, p, !posted) }] : [];
    return [{ h: 'The building', tone: 'goal', ...(on && { n: 'superintendent' }), ...(posted && { n: 'on repairs' }) }, ...extra,
      { label: on ? 'Stop looking after the building' : 'Make them superintendent', note: on ? 'They go back to their usual work' : 'Instead of their usual work: repairs, pests, and an ear to the walls. Better hands work faster and notice more', run: () => setSuper(sim, on ? null : p) }];
  },
  talk(g, p) {
    const { sim } = g, place = flats(sim).find(q => flatAt(sim, q)!.tenant?.who === p.id); if (place === undefined) return [];
    const t = flatAt(sim, place)!.tenant!, why = cantEvict(sim, place);
    return [{ h: 'Your tenant', tone: 'bank', n: `${money(t.rent)} a day` },
      ...(t.owed ? [{ label: `Ask for the ${money(t.owed)} owed`, run: () => { const r = collect(sim, place); if (r.ok) g.sfx('cash'); return r; } }] : []),
      { label: 'Have a look round', run: () => lookRound(sim, place) },
      ...(why ? [] : [{ label: 'Give them notice', tone: 'bad' as const, run: () => giveNotice(sim, place) }])];
  },
};
