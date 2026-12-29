import { armoryClock, atHand, startVisit } from '../game/smuggling';
import { atPost } from '../game/hall';
import { ROOMS, roomFor } from '../sim/hall';
import type { Game } from '../game/game';
import { ITEMS, SMUGGLING, type Gang, type Item } from '../sim/data';
import { knownGang } from '../sim/unlocks';
import { money, type Person } from '../sim/sim';
import { ARMORY, SEASON_NAMES, VIA, armoryShut, cargo, closed, coming, contact, depots, exports, have, holder, imports, openUp, payPatrol, risk, runs, seasonOf, sendFor, sendOut, steps, swap, swapCost, type Shipment } from '../sim/smuggling';
import { hasWeapon, WEAPONS } from '../sim/arms';
import { addressOf } from '../world/address';
import { lotOf, lotPoint } from '../world/city';
import { VIAS, type Via } from '../world/landings';
import type { Screen } from './features';
import { hallRows } from './hall';
import type { Row } from './panel';

const lower = (k: Item) => ITEMS[k].name.toLowerCase(), S = SMUGGLING;
/** Where a driver takes the next shipment, by place, or -1 to fetch it yourself. */
let bringTo = -1;
export const find = (g: Game, via: Via) => { const place = roomFor(g.sim, via), at = addressOf(g.city, lotOf(place)).text; return { label: `Mark the ${ROOMS[via].toLowerCase()} on the map`, note: at, run: () => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(place)], 0), label: `${ROOMS[via]}, ${at}` }; return 'Marked on your map.'; } }; };
const status = (g: Game, h: Shipment) => { const t = g.sim.now(), hours = Math.max(1, Math.ceil((h.until || h.due) - t)), what = `${h.n} ${lower(h.item)}`; return h.until ? `${what} waiting ${VIA[h.via].at}. ${hours}h until they are cleared away` : `${what} ${h.to >= 0 ? `for ${g.sim.lotName(h.to)}` : ''} in ${hours}h`.replace('  ', ' '); };
const stepRows = (g: Game, via: Via): Row[] => steps(g.sim, via).map((s, i) => ({ p: `${i + 1}. ${s.text}${s.done ? ' (done)' : ''}` }));

/** Where to bring what is ordered next. */
function delivery(g: Game): Row[] {
  const { sim } = g, places = depots(sim); if (!places.some(b => b.lot === bringTo)) bringTo = -1;
  const pick = (lot: number, label: string, note: string) => ({ label, note, on: bringTo === lot, run: () => { bringTo = lot; } });
  return [{ h: 'Where to', tone: 'goal' }, pick(-1, 'I\'ll fetch it myself', 'Crates wait for you, and maybe officers too'), ...places.map(b => pick(b.lot, sim.lotName(b.lot), `By driver for ${money(S.driver)} more`)), ...(places.length ? [] : [{ p: 'Buy a place and put a storage rack in it, and a driver can take shipments there.' }])];
}
function importRows(g: Game, via: Via): Row[] {
  const { sim } = g, busy = coming(sim, via), list = imports(sim, via); if (!list.length) return [];
  return [{ h: 'Send for goods', tone: 'cash' }, ...list.map(o => { const cost = o.cost + (bringTo >= 0 ? S.driver : 0); return { icon: o.item, label: `${o.n} ${lower(o.item)} · ${money(cost)}`, note: `${money(o.cost / o.n)} each, usually ${money(ITEMS[o.item].price)} · ${S.hours[via]}h`, off: !!busy || sim.state.dirty < cost, run: () => sendFor(sim, via, o.item, bringTo) }; })];
}
function railRows(g: Game): Row[] {
  const { sim } = g, { season } = seasonOf(sim.state.day), rows: Row[] = [];
  if (season === 'imports') rows.push(...delivery(g), ...importRows(g, 'rail'));
  if (season === 'exports') {
    const here = atHand(g), far = depots(sim);
    rows.push({ h: 'Wanted in other cities', tone: 'cash' }, ...exports(sim).flatMap((o): Row[] => {
      const n = Math.min(o.left, have(sim, o.item, here)), from = far.map(b => ({ b, n: Math.min(o.left, have(sim, o.item, { from: b })) })).filter(q => q.n * o.price > S.driver);
      return [{ icon: o.item, label: `${ITEMS[o.item].name}${n ? ` × ${n} · ${money(n * o.price)}` : ''}`, note: `${money(o.price)} each · room for ${o.left} today`, off: !n, run: () => { const r = sendOut(sim, o.item, here); if (r.ok) g.sfx('cash'); return r; } },
        ...from.map(q => ({ icon: o.item, label: `Send ${q.n} from ${sim.lotName(q.b.lot)} · ${money(q.n * o.price - S.driver)}`, note: `After ${money(S.driver)} for the driver`, run: () => { const r = sendOut(sim, o.item, { from: q.b }); if (r.ok) g.sfx('cash'); return r; } }))];
    }), { p: 'What you carry counts, and so does your car if it is parked close by.' });
  }
  if (season === 'guns') {
    const why = armoryShut(sim), more = ARMORY.filter(k => !hasWeapon(sim, k)).slice(0, 3).map(k => WEAPONS[k].name.toLowerCase());
    rows.push({ h: 'The police lockers', tone: 'bad' }, { p: `The patrol takes a walk for ${S.armory.time} seconds from when you are up there. Take one gun and as many rounds as you have time for, then be off the platform before they are back.` }, { p: more.length ? `In there now: ${more.join(', ')}.` : `Cases of ${S.armory.guns} handguns to sell on.` },
      { label: `Pay the patrol · ${money(S.armory.cost)}`, main: true, note: why || 'The gate is by the station stairs', off: !!why || sim.state.dirty < S.armory.cost, run: () => { const r = payPatrol(sim); if (r.ok) startVisit(g); return r; } });
  }
  return rows;
}
function seaRows(g: Game): Row[] {
  const { sim } = g, here = atHand(g), busy = coming(sim, 'sea'), x = sim.state.x.smuggling;
  return [...delivery(g), { h: 'Trade up', tone: 'goal' }, ...S.swaps.flatMap((w, i): Row[] => {
    const cost = swapCost(sim) + (bringTo >= 0 ? S.driver : 0), n = have(sim, w.give, here), from = depots(sim).filter(b => have(sim, w.give, { from: b }) >= w.n);
    return [{ icon: w.get, label: `${w.n} ${lower(w.give)} for ${w.m} ${lower(w.get)}`, note: `And ${money(cost)} · you have ${n} with you`, off: !!busy || n < w.n || sim.state.dirty < cost, run: () => swap(sim, i, here, bringTo) },
      ...from.map(b => ({ icon: w.get, label: `The same, from ${sim.lotName(b.lot)}`, note: `And ${money(cost + S.driver)}, driver included`, off: !!busy || sim.state.dirty < cost + S.driver, run: () => swap(sim, i, { from: b }, bringTo) }))];
  }), ...(x.swaps ? importRows(g, 'sea') : [{ p: 'Trade something up once, and the dockmaster will send for goods from abroad too.' }])];
}

/** Smuggling: the calendar on the phone, and the two people who run the station and the docks. */
export const smugglingScreen: Screen = {
  tab: {
    name: 'Smuggling', tone: 'goal',
    rows(g) {
      const { sim } = g, day = sim.state.day, now = seasonOf(day), rows: Row[] = [];
      rows.push({ h: SEASON_NAMES[now.season].name, tone: 'goal', n: `${now.left} ${now.left === 1 ? 'day' : 'days'} left` }, { chips: [{ text: `Next: ${SEASON_NAMES[now.next].name.toLowerCase()}` }] }, { tip: `${SEASON_NAMES[now.season].rail}. The docks trade all year.` });
      for (const via of VIAS) {
        const x = sim.state.x.smuggling, p = contact(sim, via), h = coming(sim, via), who = holder(sim, via), open = x.open[via];
        rows.push({ h: via === 'rail' ? 'The station' : 'The docks', tone: open ? 'cash' : 'plain', n: open ? 'open' : 'closed' });
        rows.push({ chips: [{ text: `${VIA[via].title}: ${open || p.met ? sim.name(p) : 'Unknown contact'}` }, { text: ROOMS[via] }, who === 0 ? { text: 'Your turf', tone: 'cash' } : who > 0 ? { text: `${knownGang(sim, who as Gang) ? sim.factionName(who as 1 | 2) : 'Rival turf'} +${Math.round((S.theirs - 1) * 100)}%`, tone: 'bad' } : { text: "Nobody's turf" }, ...(open && via === 'sea' ? [{ text: `Today: ${lower(cargo(day))}` }, { text: `Tomorrow: ${lower(cargo(day + 1))}` }] : [])] });
        if (!open) {
          rows.push(...steps(sim, via).map((q, i): Row => ({ mem: [q.done ? '✓' : `${i + 1}`, q.text] })));
          if (p.rel < sim.trustFor('deal', p)) rows.push({ tip: `Who can vouch for you: ${p.links.filter(l => l.good).slice(0, 4).map(l => { const q = sim.state.people[l.id]; return `${sim.name(q)} (${sim.lotName(q.lot)})`; }).join(', ')}.` });
        } else { const chance = Math.round(risk(sim, via) * 100); rows.push({ p: h ? `${status(g, h)}.` : 'Nothing on the way.' }, { meters: [{ label: 'Police risk', n: chance, of: 100, value: `${chance}%`, tone: chance >= 30 ? 'bad' : 'goal' }] }, { tip: 'Low heat and a paid officer bring the police risk down.' }); }
        rows.push({ tip: who === 0 ? `On your turf: ${Math.round((1 - S.mine) * 100)}% better prices${via === 'rail' ? ', and room for one more in your crew' : ''}.` : who > 0 ? `A rival holds this corner and takes ${Math.round((S.theirs - 1) * 100)}% on top.` : `Hold this corner for better prices${via === 'rail' ? ' and one more in your crew' : ''}.` }, find(g, via));
      }
      return [...rows, ...hallRows(g)];
    },
  },
  talk(g, p: Person, a) {
    const { sim } = g, via = runs(sim, p); if (!via) return [];
    if (!sim.state.x.smuggling.open[via]) return [{ h: VIA[via].title, tone: 'goal' }, ...stepRows(g, via), { label: 'Get me into the business', main: true, note: `${money(S.entry)} for the transit police`, off: steps(sim, via).slice(0, 2).some(s => !s.done) || sim.state.dirty < S.entry, run: () => openUp(sim, via) }];
    const why = closed(sim, via) || (atPost(g, a) ? '' : `Not out here. Come and see me at the ${ROOMS[via].toLowerCase()}.`), h = coming(sim, via), now = seasonOf(sim.state.day);
    return [{ h: via === 'rail' ? SEASON_NAMES[now.season].name : VIA[via].title, tone: 'goal', ...(via === 'rail' ? { n: `${now.left} ${now.left === 1 ? 'day' : 'days'} left` } : {}) }, ...(why ? [{ p: why }] : [...(h ? [{ p: `${status(g, h)}. One shipment at a time.` }] : []), ...(via === 'rail' ? railRows(g) : seaRows(g))])];
  },
  hud(g) {
    const t = armoryClock(g), wait = g.sim.state.x.smuggling.ships.filter(h => h.until);
    return [...(t !== null ? [{ text: t.up ? `The patrol is back in ${Math.ceil(t.left)}s` : `The patrol is off the platform. Get up there within ${Math.ceil(t.wait)}s`, tone: 'bad' as const }] : []), ...wait.map(h => ({ text: `${h.n} ${lower(h.item)} ${VIA[h.via].at}, ${Math.max(1, Math.ceil(h.until - g.sim.now()))}h left`, tone: 'goal' as const }))];
  },
};
