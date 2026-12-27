import { Rng } from '../core/rng';
import { noteSold, OWN } from './tally';
import { working } from './schedule';
import { money } from '../core/money';
import { hotelsOf } from '../world/hotels';
import { CREW, learn } from './crew';
import { ITEMS, type Item } from './data';
import { apart, newcomer } from './missions';
import type { Person, Result, Sim } from './sim';
import { eventSellPriceMult } from './scenarioEvents';
import { hotelAppetite } from './tied';

/** Standing orders from the city's two hotels, after City of Gangsters' exclusive hotel deals: a lot of one good product, every three days, for more than any shop pays. */
export interface HotelDeal { item: Item; n: number; got: number; /** The hour this order closes, when the next one opens. */ due: number; /** Orders filled, and missed in a row. */ filled: number; missed: number; /** Runners bring it from the racks at their post. */ runners: boolean }
export interface HotelDesk { lot: number; /** The manager. */ who: number; deal: HotelDeal | null }
export const HOTEL = { trust: 15, every: 72, /** What an order comes to at street price, how much it grows with each one filled, and the most. */ worth: 450, grows: 70, most: 900, pays: 1.25, runnersCut: 0.12, /** What a runner carries in an hour. */ load: 6, strikes: 2 };
/** The end of a chain, or close to it. Each hotel has three it would take. */
const TASTES: Item[] = ['topshelf', 'jars', 'vapes', 'edibles', 'chains', 'knockoffs'];
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

/** Every hotel has a manager, who knows two shopkeepers nearby. */
export function readyHotels(sim: Sim) {
  const list = sim.state.x.missions.hotels;
  for (const { lot } of hotelsOf(sim.city)) if (!list.some(h => h.lot === lot)) list.push({ lot, who: appoint(sim, lot, 0).id, deal: null });
}
function appoint(sim: Sim, lot: number, turn: number): Person {
  const s = sim.state, p = newcomer(sim, new Rng(s.seed ^ Math.imul(lot + 3, 0x5bd1e995) ^ turn), lot);
  for (const b of s.biz.filter(q => q.owner >= 0 && q.faction <= 0 && sim.kind(q) !== 'bank').sort((a, c) => apart(sim, a.lot, lot) - apart(sim, c.lot, lot)).slice(0, 2)) { p.links.push({ id: b.owner, good: true }); s.people[b.owner].links.push({ id: p.id, good: true }); }
  return p;
}
export const deskOf = (sim: Sim, p: Person) => sim.state.x.missions.hotels.find(h => h.who === p.id);
export const tastesOf = (sim: Sim, h: HotelDesk) => new Rng(sim.state.seed ^ Math.imul(h.lot + 9, 0x2545f491)).shuffle([...TASTES]).slice(0, 3);
const size = (item: Item, filled: number, times = 1) => Math.round((Math.min(HOTEL.most, HOTEL.worth + HOTEL.grows * filled) * times) / ITEMS[item].price);
/** What the hotel pays for one. */
export const hotelPrice = (sim: Sim, h: HotelDesk, item: Item) => Math.round(ITEMS[item].price * HOTEL.pays * sim.bend('price', sim.state.people[h.who], h.lot) * eventSellPriceMult(sim, item, h.lot));
export const orderSize = (h: HotelDesk, item: Item) => size(item, h.deal?.filled ?? 0);
export function signHotel(sim: Sim, h: HotelDesk, item: Item): Result {
  const p = sim.state.people[h.who]; if (h.deal) return no('You already have a deal.'); if (p.rel < HOTEL.trust) return no(`${p.first} needs to trust you more.`); if (!tastesOf(sim, h).includes(item)) return no("The guests don't want that.");
  h.deal = { item, n: size(item, 0), got: 0, due: sim.now() + HOTEL.every, filled: 0, missed: 0, runners: false };
  return ok(`${h.deal.n} ${ITEMS[item].name.toLowerCase()} every three days, by the service door at the back. ${money(hotelPrice(sim, h, item))} each.`);
}
export function quitHotel(sim: Sim, h: HotelDesk): Result { if (!h.deal) return no('There is no deal.'); h.deal = null; sim.feel(sim.state.people[h.who], -5, 'You called off the deal'); return ok('The deal is off.'); }
function take(sim: Sim, h: HotelDesk, n: number, cut = 0) {
  const d = h.deal!, pay = Math.round(n * hotelPrice(sim, h, d.item) * (1 - cut)), p = sim.state.people[h.who]; d.got += n; sim.state.dirty += pay; sim.bump(`sold:${d.item}`, n); sim.bump('sales'); sim.bump('earned', pay); sim.crime(sim.district(h.lot), 1, p);
  if (d.got >= d.n) { d.filled++; d.missed = 0; sim.bump('hotels'); sim.feel(p, 4, 'You filled the hotel order'); sim.say(`${sim.lotName(h.lot)} has everything it ordered. The next order opens in ${Math.max(1, Math.round(d.due - sim.now()))} hours.`, 'good'); }
  return pay;
}
/** At the service door, from pockets and hands. */
export function supply(sim: Sim, h: HotelDesk): Result {
  const d = h.deal; if (!d) return no('Nobody here is expecting anything.'); if (d.got >= d.n) return no('They are fully stocked. Come back when the next order opens.');
  const n = Math.min(d.n - d.got, sim.carrying(d.item)); if (n < 1) return no(`They want ${ITEMS[d.item].name.toLowerCase()}.`);
  sim.spend(d.item, n); const pay = take(sim, h, n); noteSold(sim, OWN, d.item, n, pay); return ok(`${n} handed over for ${money(pay)}.${d.got < d.n ? ` ${d.n - d.got} to go.` : ''}`);
}
export function hourlyHotels(sim: Sim) {
  const s = sim.state;
  for (const h of s.x.missions.hotels) {
    // Managers move on: somebody takes a shop, and the hotel finds another.
    const p = s.people[h.who]; if (p.job !== 'street' || p.crew) { h.who = appoint(sim, h.lot, s.day).id; h.deal = null; continue; }
    const d = h.deal; if (!d) continue;
    if (d.runners && d.got < d.n) for (const r of s.people) {
      if (r.crew !== 'runner' || !working(sim, r) || d.got >= d.n) continue; const b = sim.bizAt(r.post), n = b ? Math.min(Math.round(HOTEL.load * sim.bend('work', r, r.post)), b.store[d.item], d.n - d.got) : 0; if (n < 1) continue;
      b!.store[d.item] -= n; noteSold(sim, b!.lot, d.item, n, take(sim, h, n, HOTEL.runnersCut)); learn(sim, r, CREW.learn.sale, 'sales');
    }
    if (sim.now() < d.due) continue;
    if (d.got < d.n && ++d.missed >= HOTEL.strikes) { sim.feel(p, -10, 'You kept their guests waiting'); sim.say(`${sim.lotName(h.lot)} has found another supplier.`, 'bad'); h.deal = null; continue; }
    if (d.missed) { sim.feel(p, -4, 'You came up short on an order'); sim.say(`${sim.lotName(h.lot)} came up short. Miss the next order too and the deal is off.`, 'bad'); }
    d.n = size(d.item, d.filled, hotelAppetite(sim, h)); d.got = 0; d.due = sim.now() + HOTEL.every;
  }
}
