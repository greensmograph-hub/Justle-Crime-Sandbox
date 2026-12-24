import type { Game } from '../game/game';
import { money } from '../core/money';
import {
  KINDS, LAND, askers, behind, buildingName, buyBuilding, cantEvict, check, collect, emptyFlat, flatAt, flatName, flats, flatsOf, forSale, giveNotice, landOf, letTo, lookRound,
  needsRepair, priceOf, rentFor, setInsured, setSuper, superOf, vouched,
} from '../sim/landlord';
import { pestsAt } from '../sim/pests';
import { REPAIR, cantPlan, jobAt, planRepair, stepOf } from '../sim/reno';
import { count } from '../sim/upgrades';
import { lotOf, lotPoint } from '../world/city';
import { jobRows, openDecor } from './decor';
import type { Screen } from './features';
import type { Panel, Row } from './panel';

/** Money the player has to have seen before the phone brings up buying a building. */
const SHOW = 3000;
const mark = (g: Game, lot: number) => () => { g.waypoint = { ...lotPoint(g.city.lots[lot], 0.8), label: buildingName(g.sim, lot) }; return 'Marked on your map.'; };
const inHours = (g: Game, hour: number) => Math.max(1, Math.ceil(hour - g.sim.now()));

/** How one flat stands, in a few words. */
function state(g: Game, place: number): { note: string; alert?: boolean } {
  const { sim } = g, f = flatAt(sim, place)!, t = f.tenant, j = jobAt(sim, place);
  const repair = j ? (count(j.need) ? 'waiting for materials' : `${j.theme === REPAIR ? 'repairs' : 'redecorating'} ${stepOf(j)} of 5`) : needsRepair(sim, place) ? 'needs repairs' : '';
  if (!t) return { note: repair || `empty, ${askers(sim, place).length} asking` };
  const who = sim.state.people[t.who].first, extra = [t.owed ? `owes ${money(t.owed)}` : '', repair, pestsAt(sim, place) ? 'pests' : '', t.notice !== undefined ? 'under notice' : ''].filter(Boolean);
  return { note: `${who} · ${money(t.rent)} a day${extra.length ? ` · ${extra.join(' · ')}` : ''}`, alert: extra.length > 0 };
}

function openFlat(g: Game, panel: Panel, place: number) {
  const { sim } = g;
  panel.open(() => {
    const f = flatAt(sim, place); if (!f) return { title: 'Flat', rows: [{ p: 'Not yours.' }] };
    const t = f.tenant, rows: Row[] = [];
    if (needsRepair(sim, place) && !jobAt(sim, place)) rows.push({ label: 'Plan the repairs', main: true, note: 'Lumber, bricks and pipes, then the work: you at the ladder, or your superintendent', run: () => planRepair(sim, place) });
    rows.push(...jobRows(g, place));
    if (t) {
      const p = sim.state.people[t.who], why = cantEvict(sim, place);
      rows.push({ h: `${sim.name(p)} lives here`, tone: 'you', n: `${money(t.rent)} a day` });
      rows.push({ p: `${t.known ? `${KINDS[t.kind].known}.` : 'You don’t really know what they are like. Knock and have a look round.'}${t.owed ? ` Owes ${money(t.owed)}, ${Math.floor(behind(t))} days. Ask them at the door.` : ''}` });
      rows.push({ label: 'Mark their door on my map', run: mark(g, lotOf(place)) });
      if (t.notice !== undefined) rows.push({ p: `Out in ${inHours(g, t.notice)} hours.` });
      else rows.push({ label: 'Give them notice', tone: 'bad', note: why ?? 'They are gone in two days, and what they owe goes with them', off: !!why, run: () => giveNotice(sim, place) });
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
          rows.push({ p: `${buildingName(sim, lot)}: ${flatsOf(sim, lot).length} flats` });
          rows.push({ row: [{ label: 'Mark on map', run: mark(g, lot) }, { label: `Buy · ${money(price)}`, off: sim.state.bank < price, run: () => { const r = buyBuilding(sim, lot); if (r.ok) { g.sfx('cash'); g.repaint(); } return r; } }] });
        }
        return rows;
      }
      const all = flats(sim), boss = superOf(sim);
      const rows: Row[] = [{ h: buildingName(sim, L.building), tone: 'bank', n: `${all.filter(p => !emptyFlat(sim, p)).length} of ${all.length} let` }];
      rows.push({ p: boss ? `${boss.first} is your superintendent.` : 'No superintendent. Make one of your people it, from their card under People.' });
      for (const place of all) rows.push({ label: flatName(sim, place), ...state(g, place), run: () => openFlat(g, panel, place) });
      rows.push({ label: 'Insurance', note: `${money(LAND.insurance)} a flat a day. Pays ${money(LAND.claim)} when a pipe bursts`, on: L.insured, run: () => setInsured(sim, !L.insured) });
      return rows;
    },
  },
  crew(g, p) {
    const { sim } = g, L = landOf(sim); if (L.building < 0) return [];
    const on = L.super === p.id;
    return [{ h: 'The building', tone: 'goal', ...(on && { n: 'superintendent' }) },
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
