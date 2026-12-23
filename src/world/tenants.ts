/**
 * The firms that rent the offices. Like addresses they are worked out from the city and never stored. A building with
 * several of them has no one sign: a board by the street door says who is in which suite.
 */
import { isWhole, lotOf, own, shopLevel, type City, type Lot } from './city';
import { planOf, unitOf } from './interior';

export interface Tenant { place: number; suite: string; name: string }

const TRADES = ['& Co, Attorneys', 'Dental', 'Accounting', 'Insurance', 'Travel', 'Architects', 'Talent Agency', 'Imports', 'Optometry', 'Realty', 'Staffing', 'Photography', 'Investigations', 'Consulting', 'Tax Service', 'Music Management', 'Freight', 'Design Studio'];
const SURNAMES = ['Okafor', 'Delgado', 'Petrov', 'Moretti', 'Nguyen', 'Brooks', 'Haddad', 'Kowalski', 'Reyes', 'Coleman', 'Silva', 'Chen', 'Baptiste', 'Murphy', 'Ellis', 'Santos', 'Abdi', 'Grant', 'Romano', 'Park', 'Mensah', 'Vega', 'Doyle', 'Khan', 'Pierce', 'Osei', 'Novak', 'Tran', 'Costa', 'Walsh', 'Diaz', 'Webb', 'Bell'];
/** How many offices are let. The rest stand empty, and can be bought. */
const LET = 0.75;

/** Who rents this office, or null if it is empty or is not an office. */
export function tenantOf(city: City, place: number): Tenant | null {
  if (place < 1000) return null;
  const l = city.lots[lotOf(place)], u = unitOf(city, place);
  if (u?.kind !== 'office' || l.mark || l.civic || isWhole(l) || own(l, place) >= LET) return null;
  const pick = (list: string[], n: number) => list[Math.floor(own(l, place + n) * list.length)];
  return { place, suite: u.name, name: `${pick(SURNAMES, 1)} ${pick(TRADES, 2)}` };
}
/** The office tenants of a building, lowest suite first. */
export const officeTenants = (city: City, l: Lot): Tenant[] => [...planOf(city, l.id).units.values()].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)).flatMap(u => tenantOf(city, u.place) ?? []);
/** What the board by the door lists: the offices, and a business up a floor beside them. Empty where one sign will do. */
export function directory(city: City, l: Lot): { suite: string; name: string }[] {
  const offices = officeTenants(city, l); if (!offices.length) return [];
  return l.biz && shopLevel(l) ? [{ suite: '2', name: l.name }, ...offices] : offices;
}
/** Whether a business has its sign on the front of the building. One upstairs that shares with offices is on the board instead. */
export const ownSign = (city: City, l: Lot) => !!l.biz && !(shopLevel(l) && officeTenants(city, l).length);
