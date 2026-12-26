import type { Game } from '../game/game';
import { ART, appraisalFee, buyPiece, collection, galleryAt, guestsOf, hasBar, isGallery, myGalleries, offer, offers, pieceName, theftRisk, upkeepOf } from '../sim/art';
import { washable } from '../sim/cash';
import { camerasIn, guardsAt } from '../sim/crooks';
import { money } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Panel, Row, View } from './panel';

const percent = (n: number) => `${Math.round(n * 100)}%`;

export function openGallery(g: Game, panel: Panel, lot: number) {
  const { sim } = g;
  panel.open((): View => {
    const hall = galleryAt(sim, lot), b = sim.bizAt(lot)!, rows: Row[] = [], risk = theftRisk(sim, lot);
    const want = hall.pieces.length ? guestsOf(sim, lot) : 0;
    rows.push({ h: 'The door', tone: 'goal' }, { p: !hall.pieces.length ? 'Bare walls bring nobody. Buy a piece to open the show.' : `${hall.open ? `About ${want} guests a day.` : 'Closed to guests.'}${hall.made ? ` Yesterday ${hall.guests} came and left ${money(hall.made)}.` : ''} Door money goes to your bank.` },
      { row: [{ label: 'Doors open', on: hall.open, run: () => { hall.open = !hall.open; return hall.open ? 'Open to guests.' : 'Closed. Collectors still buy.'; } }] },
      { row: ART.fees.map(([fee], i) => ({ label: fee ? money(fee) : 'Free', on: hall.fee === i, note: i ? 'a head' : 'the biggest crowd', run: () => { hall.fee = i; return fee ? `${money(fee)} at the door.` : 'Free entry.'; } })) },
      { p: hasBar(sim, lot) ? `The house bar brings more guests, who spend ${money(ART.drinks)} each on drinks.` : 'A house bar (order one on your computer) brings more guests, and sells them drinks.' });
    rows.push({ h: 'On the walls', tone: 'bank', n: `${hall.pieces.length} / ${ART.walls}` });
    for (const p of hall.pieces) rows.push({ label: pieceName(p), on: p.selling, note: `paid ${money(p.paid)} · worth about ${money(p.value)}${p.appraised ? ' · appraised' : ''} · ${p.selling ? 'on offer' : 'click to offer it to collectors'}`, run: () => offer(sim, lot, p.id) });
    if (hall.pieces.length) rows.push({ p: `A sale pays into your bank, clean, less ${percent(ART.cut)} for the agent.` });
    const cash = washable(sim, b), list = offers(sim), full = hall.pieces.length >= ART.walls;
    rows.push({ h: 'This week at the dealers', tone: 'cash', n: `${money(cash)} cash` });
    if (!list.length) rows.push({ p: 'Sold out until next week.' });
    for (const o of list) rows.push({ p: `${pieceName(o)} · ${money(o.price)}` }, { row: [
      { label: 'Buy as it is', off: full || cash < o.price, run: () => { const r = buyPiece(sim, lot, o.key, false); if (r.ok) g.sfx('cash'); return r; } },
      { label: 'Appraise, then buy', note: money(appraisalFee(o.price)), off: full || cash < o.price + appraisalFee(o.price), run: () => { const r = buyPiece(sim, lot, o.key, true); if (r.ok) g.sfx('cash'); return r; } }] });
    rows.push({ p: `Some of what is offered is forged. A fake sells for next to nothing and draws talk, unless an appraiser catches it first.` });
    const cams = camerasIn(sim, lot), watch = guardsAt(sim, lot);
    rows.push({ h: 'Security', tone: 'bad' }, { p: `${cams} ${cams === 1 ? 'camera' : 'cameras'}, ${watch} ${watch === 1 ? 'guard' : 'guards'}. ${hall.pieces.length ? `About a ${Math.max(1, Math.round(risk * 100))}% chance a day that a painting is stolen.` : 'Thieves go for paintings.'} Two of each count.` },
      { p: `Lights and insurance are ${money(upkeepOf(sim, lot))} a day${hasBar(sim, lot) ? ', with the bartender' : ''}.` });
    for (const p of sim.crew()) if (p.crew !== 'manager') { const on = p.crew === 'guard' && p.post === lot; rows.push({ label: on ? `${sim.name(p)} is on the door` : `Post ${sim.name(p)} here as a guard`, on, note: on ? 'Click to stand down' : `now ${p.crew === 'idle' ? 'free' : `${p.crew} at ${sim.lotName(p.post)}`}`, run: () => { sim.assign(p, on ? 'idle' : 'guard', lot); return on ? `${p.first} stands down.` : `${p.first} will watch the pictures.`; } }); }
    return { title: 'Art gallery', tone: 'bank', sub: `${sim.lotName(lot)} · You have ${money(sim.state.dirty)} cash`, rows };
  });
}

/** Galleries on the phone's Empire page once the player has one, and at the counter of each. */
export const artScreen: Screen = {
  page: {
    Empire(g) {
      const { sim } = g, lots = myGalleries(sim); if (!lots.length) return []; const rows: Row[] = [{ h: 'Art galleries', tone: 'bank', n: lots.length }];
      for (const lot of lots) { const h = galleryAt(sim, lot); rows.push({ label: sim.lotName(lot), note: `${h.pieces.length} on the walls, worth about ${money(collection(sim, lot))} · ${h.guests} guests yesterday`, run: () => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label: sim.lotName(lot) }; return 'Marked on your map.'; } }); }
      return rows;
    },
  },
  shop(g, b, _p, panel) {
    if (!isGallery(g.sim, b.lot)) return [];
    return b.faction === 0 ? [{ label: 'Run the gallery', main: true, run: () => openGallery(g, panel, b.lot) }] : [{ p: 'A dealer in fine art. Own a gallery and you can buy pieces with cash, hang them, and sell them on for clean money.' }];
  },
};
