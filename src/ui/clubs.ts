import type { Game } from '../game/game';
import { capacity, clubLots, clubPrice, draw, emptyTill, expand, hallAt, holds, menu, missing, respectOf, searchRisk, titleOf, warned, whyQuiet } from '../sim/clubs';
import { CLUB, CLUB_SIZES, DOOR_PRICES, ITEMS, ITEM_KEYS, VENUES, type DoorPrice, type Item, type Venue } from '../sim/data';
import { knackOf, managerOf, nameWord, skillOf, tablesIn } from '../sim/gambling';
import { money } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import { openHouse } from './gambling';
import type { Panel, Row, View } from './panel';

const KNACK = { eye: 'sells more to each guest', host: 'brings in a bigger crowd', quiet: 'draws less police heat' };
const percent = (n: number) => `${Math.round(n * 100)}%`, sum = (o: Partial<Record<Item, number>>) => Object.values(o).reduce((a, b) => a + b, 0);
const profit = (n: number) => `${n < 0 ? 'lost' : 'made'} ${money(Math.abs(n))}`;

/** What it would take to grow, with a button once everything is in place. */
function growth(g: Game, lot: number): Row[] {
  const { sim } = g, h = hallAt(sim, lot), next = CLUB_SIZES[h.size + 1], rows: Row[] = [];
  if (h.work) return [{ h: 'Grow', tone: 'goal' }, { p: `The builders finish the ${(h.work.venue ? VENUES[h.work.venue].name : CLUB_SIZES[h.work.size].name).toLowerCase()} in ${Math.max(1, Math.ceil(h.work.until - sim.now()))}h. You can stay open.` }];
  if (!next) return rows;
  const last = h.size + 1 === CLUB_SIZES.length - 1, fresh = next.sells.filter(k => !menu(sim, lot).includes(k)).map(k => ITEMS[k].name.toLowerCase());
  rows.push({ h: 'Grow', tone: 'goal' }, { p: `${last ? 'A big venue' : `A ${next.name.toLowerCase()}`} takes up to ${next.cap} guests${fresh.length ? `, also sells ${fresh.join(' and ')}` : ''}, and earns more respect. ${money(next.upkeep)} a night to run.` });
  for (const v of last ? (Object.keys(VENUES) as Venue[]) : [null]) {
    const lack = missing(sim, lot, h.size + 1, v); rows.push({ label: `Turn it into a ${(v ? VENUES[v].name : next.name).toLowerCase()}`, note: [v ? VENUES[v].note : '', lack.length ? `needs ${lack.join(', ')}` : `${money(next.cost)} cash, ${next.days === 1 ? 'a day' : `${next.days} days`}`].filter(Boolean).join(' · '), off: lack.length > 0 || sim.state.dirty < next.cost, run: () => expand(sim, lot, v) });
  }
  return rows;
}

export function openClub(g: Game, panel: Panel, lot: number) {
  const { sim } = g, s = sim.state;
  panel.open((): View => {
    const h = hallAt(sim, lot), b = sim.bizAt(lot)!, why = whyQuiet(sim, lot), m = managerOf(sim, lot), raid = s.x.clubs.raid, risk = searchRisk(sim, lot), room = capacity(sim, lot), rows: Row[] = [];
    if (!clubLots(sim).includes(lot)) return { title: 'Club', sub: sim.lotName(lot), rows: [{ p: 'It needs a club bar first. Order one on your computer.' }] };
    if (raid?.lot === lot && warned(sim, b)) rows.push({ p: `Police will be here in ${Math.max(1, Math.ceil(raid.eta * 20))} seconds. Close the doors and they find nothing.` });
    const [own, beside] = respectOf(sim, lot), want = Math.round(draw(sim, lot));
    rows.push({ h: 'Tonight', tone: 'goal' }, { p: why ? `${why}.` : `Open. ${h.crowd} inside, ${sum(h.tonight)} sold so far.` },
      { p: `Room for ${room} at once${!m && room >= CLUB.alone ? ', the most you can serve without a manager' : holds(sim, lot) * 1.5 < CLUB_SIZES[h.size].cap ? '. More furniture makes more room' : ''}. ${want > room ? `About ${want} would come if they could.` : `About ${want} people want to come.`} ${nameWord(h.name)}.` },
      { p: `Heat here is ${Math.round(s.heat[sim.district(lot)])}, ${risk ? `a ${percent(risk)} chance of a police raid each night` : 'too low for the police to care'}. ${sim.guards(b).length ? 'Your guard keeps the peace.' : 'Post a guard here to stop fights.'}` },
      { row: [{ label: 'Doors open', on: h.open, run: () => { h.open = !h.open; if (!h.open) h.crowd = 0; return h.open ? 'Open for business.' : 'Closed. Nobody comes in.'; } }] },
      { row: (Object.keys(DOOR_PRICES) as DoorPrice[]).map(p => ({ label: DOOR_PRICES[p].label, on: h.price === p, note: `${DOOR_PRICES[p].mult} times street price`, run: () => { h.price = p; return { cheap: 'More people will come.', fair: 'Fair prices.', steep: 'Fewer people, more from each.' }[p]; } })) });
    rows.push({ h: 'Till', tone: 'cash', n: money(h.till) }, ...(h.made || sum(h.last) ? [{ p: `Last night sold ${sum(h.last)} and ${profit(h.made)}.` }] : []), { label: 'Empty the till', main: true, off: h.till < 1, run: () => { const r = emptyTill(sim, lot); if (r.ok) g.sfx('cash'); return r; } });
    rows.push({ h: 'On sale', tone: 'cash', n: `room for ${sim.storeRoom(b)} more` }, ...menu(sim, lot).map(k => { const have = sim.carrying(k); return {
      icon: k, label: `${ITEMS[k].name}: ${b.store[k] || 'none'}`, note: `${money(clubPrice(sim, lot, k))} each${h.last[k] ? ` · sold ${h.last[k]} last night` : ''}${have ? ` · add your ${have}` : ''}`, off: !have || sim.storeRoom(b) < 1,
      run: () => { const n = Math.min(have, sim.storeRoom(b)); sim.spend(k, n); b.store[k] += n; return `Stocked ${n}.`; } }; }));
    if (ITEM_KEYS.some(k => b.store[k] > 0)) rows.push({ label: 'Take the stock out', note: 'Sets all of it down by you in crates, so the bar can be packed up', run: () => { const at = g.ahead(0.7), r = sim.crateStock(b, at); if (r.ok) { g.settle(at.x, at.z); g.sfx('drop', 0.5); } return r; } });
    rows.push({ p: m ? `${m.first} brings goods over from your other racks, up to ${CLUB.par} of each.` : 'Carry goods in, or put a manager in charge to fetch them from your other racks. A runner posted here would sell the stock elsewhere.' });
    rows.push(...growth(g, lot));
    rows.push({ h: 'Respect', tone: 'you' }, { p: own ? `Last night earned ${own.toFixed(1)} on this corner${beside ? ` and ${beside.toFixed(1)} on the ones beside it` : ''}. A shop you own gives 9.` : 'A busy night earns respect on the streets around the club.' });
    rows.push({ h: 'Manager', tone: 'you' });
    if (m) rows.push({ p: `${sim.name(m)}, level ${skillOf(sim, m)}, ${KNACK[knackOf(m)]}. Sends you what is over at closing time.` }, { row: [0, 500, 2000].map(n => ({ label: n ? `Keep ${money(n)}` : 'Send it all', on: h.float === n, run: () => { h.float = n; return n ? `${m.first} leaves ${money(n)} in the till.` : `${m.first} sends you everything.`; } })) });
    else {
      rows.push({ p: `Without one you can serve ${CLUB.alone} guests, and you stock the bar and empty the till yourself.` }); if (!sim.crew().length) rows.push({ p: 'Hire somebody from the street first.' });
      for (const p of sim.crew()) rows.push({ label: `Put ${sim.name(p)} in charge`, note: `${KNACK[knackOf(p)]} · now ${p.crew === 'idle' ? 'free' : p.crew}`, run: () => { sim.assign(p, 'manager', lot); return `${p.first} runs the club now.`; } });
    }
    rows.push({ h: 'Gambling', tone: 'bank' }, tablesIn(sim, lot).length ? { label: 'Run the tables', note: 'Some of the crowd plays', run: () => openHouse(g, panel, lot) } : { p: 'Put a gambling table in here and some of the crowd will play.' });
    return { title: titleOf(h), tone: 'you', sub: `${sim.lotName(lot)} · You have ${money(s.dirty)} cash`, rows };
  });
}

/** Clubs on the phone's Empire page, and at the counter of a shop that has one. */
export const clubsScreen: Screen = {
  page: {
    Empire(g) {
      const { sim } = g, lots = clubLots(sim); if (!lots.length) return []; const rows: Row[] = [{ h: 'Clubs', tone: 'you', n: lots.length }];
      for (const lot of lots) {
        const h = hallAt(sim, lot), b = sim.bizAt(lot)!, stock = menu(sim, lot).reduce((n, k) => n + b.store[k], 0);
        rows.push({ label: `${titleOf(h)}, ${sim.lotName(lot)}`, note: `${whyQuiet(sim, lot) ?? `open, ${h.crowd} inside`} · ${stock} in stock · ${money(h.till)} in the till · last night ${profit(h.made)}`, run: () => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label: sim.lotName(lot) }; return 'Marked on your map.'; } });
      }
      return rows;
    },
  },
  shop: (g, b, _p, panel) => (b.faction === 0 && clubLots(g.sim).includes(b.lot) ? [{ label: 'Run the club', main: true, run: () => openClub(g, panel, b.lot) }] : []),
  hud(g) { const r = g.sim.state.x.clubs.raid, b = r && g.sim.bizAt(r.lot); return r && b && warned(g.sim, b) ? [{ text: `Police raid on ${g.sim.lotName(r.lot)} in ${Math.max(1, Math.ceil(r.eta * 20))}s. Close the doors`, tone: 'bad' }] : []; },
};
